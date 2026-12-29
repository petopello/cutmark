/* cutmark - mark and cut parts of a web video to MP4 from a bookmarklet.
   It reads every frame (with its exact timestamp) and every audio sample straight from the
   player, encodes them with WebCodecs and builds the MP4 locally. It does not record the
   screen and nothing is uploaded. Original idea: https://github.com/trapple/yt-clip (MIT). */
(() => {
  'use strict';
  const ID = 'cutmark';
  const running = document.getElementById(ID);
  if (running) { running.dispatchEvent(new Event(ID + '-close')); return; }

  const SPANISH = /^es\b/i.test(navigator.language || '');
  const t = (en, es) => (SPANISH ? es : en);
  const WARN = '#ffb74d', ERROR = '#ff8a80', OK = '#a5d6a7';

  /* the main player on YouTube; the biggest video on any other site */
  const area = (v) => { const r = v.getBoundingClientRect(); return r.width * r.height; };
  const findVideo = () => document.querySelector('video.html5-main-video') || [...document.querySelectorAll('video')].sort((a, b) => area(b) - area(a))[0] || null;
  const player = () => document.getElementById('movie_player');
  const adShowing = () => { const p = player(); return !!p && p.classList.contains('ad-showing'); };
  const videoId = () => new URLSearchParams(location.search).get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(location.pathname) || [])[1] || '';

  const toText = (s) => {
    const d = Math.round(s * 10), h = Math.floor(d / 36000), m = Math.floor(d / 600) % 60, r = (d % 600) / 10;
    const sec = (r < 10 ? '0' : '') + r.toFixed(1);
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
  };
  const toSeconds = (text) => {
    const p = text.trim().replace(',', '.').split(':');
    if (!p.length || p.length > 3 || p.some((x) => !/^\d+(\.\d+)?$/.test(x))) return null;
    return p.reduce((a, x) => a * 60 + parseFloat(x), 0);
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- panel ---------- */
  const el = (tag, css, text) => {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  };
  const BUTTON = 'font:600 13px system-ui,sans-serif;padding:7px 12px;border-radius:8px;border:1px solid #555;background:#2b2b2b;color:#fff;cursor:pointer;white-space:nowrap;box-sizing:border-box;height:32px;line-height:16px;';
  const button = (text, fn, extra) => { const b = el('button', BUTTON + (extra || ''), text); b.type = 'button'; b.onclick = fn; return b; };
  const row = (gap) => el('div', 'display:flex;gap:' + (gap || 8) + 'px;align-items:center;flex-wrap:wrap;');

  const panel = el('div', 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 8px 30px rgba(0,0,0,.5);font:13px system-ui,sans-serif;width:max-content;max-width:94vw;box-sizing:border-box;');
  panel.id = ID;
  const list = el('div', 'display:flex;gap:6px;flex-wrap:wrap;');
  const status = el('div', 'min-height:18px;line-height:1.4;color:#ddd;max-width:620px;');
  status.setAttribute('role', 'status');
  let said = null;
  const say = (text, color) => { if (text !== said) { status.textContent = said = text; } status.style.color = color || '#ddd'; };

  /* clips: { a, b, pos } = start, end and position of the crop (0 to 1). "selected" is the one being edited */
  let clips = [], selected = null, crop = 0.5, ratio = null, job = null, currentId = videoId();

  /* moves a time by a few tenths and shows that exact frame */
  const nudge = (i, d) => {
    const v = findVideo(); if (job || !v) return;
    const s = toSeconds(i.value), top = isFinite(v.duration) ? v.duration : Infinity;
    const x = clamp(Math.round(((s === null ? v.currentTime : s) + d) * 10) / 10, 0, top);
    i.value = toText(x); clearInterval(previewTimer); v.pause(); v.currentTime = x; changed();
  };
  /* "start here" button, field and fine-tuning buttons */
  const timeGroup = (text, name) => {
    const i = el('input', 'font:14px ui-monospace,monospace;width:84px;padding:6px 8px;border-radius:8px;border:1px solid #555;background:#111;color:#fff;box-sizing:border-box;height:32px;');
    i.placeholder = '0:00.0'; i.setAttribute('aria-label', name); i.oninput = () => changed();
    i.onkeydown = (e) => { const d = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key]; if (d) { e.preventDefault(); nudge(i, e.shiftKey ? d * 10 : d); } };
    const small = (sign, d) => { const b = button(sign, () => nudge(i, d), 'padding:7px 9px;'); b.title = name + ' ' + sign + '0.1 s'; b.setAttribute('aria-label', b.title); return b; };
    const g = row(4); g.append(button(text, () => { const v = findVideo(); if (v && !job) { i.value = toText(v.currentTime); changed(); } }), small('−', -0.1), i, small('+', 0.1));
    return [g, i];
  };
  const [startGroup, start] = timeGroup(t('Start here', 'Inicio aquí'), t('Start', 'Inicio'));
  const [endGroup, end] = timeGroup(t('End here', 'Fin aquí'), t('End', 'Fin'));
  const RECORD = '● ' + t('Record', 'Grabar'), ADD = '+ ' + t('Add clip', 'Añadir tramo');
  const bAdd = button(ADD, () => (selected ? select(selected) : add()));
  const bRecord = button(RECORD, () => (job ? job.cancel(t('Recording cancelled.', 'Grabación cancelada.')) : record()), 'background:#c4302b;border-color:#c4302b;');
  const format = el('select', BUTTON + 'padding:0 8px;');
  format.setAttribute('aria-label', t('Format', 'Formato'));
  for (const [value, text] of [['', t('Original format', 'Formato original')], [9 / 16, t('Vertical 9:16', 'Vertical 9:16')], [1, t('Square 1:1', 'Cuadrado 1:1')]]) { const o = el('option', '', text); o.value = value; format.append(o); }
  format.onchange = () => { ratio = parseFloat(format.value) || null; placeCrop(); summary(); };
  const row1 = row(), row2 = row();
  row1.append(startGroup, endGroup, button('▶ ' + t('Preview', 'Ver'), () => preview()), bAdd);
  row2.append(bRecord, format, button(t('Copy source link', 'Copiar enlace'), () => copyLink()), button(t('Close', 'Cerrar'), () => close()));
  panel.append(row1, list, row2, status);
  /* keep the site from reading what is typed in the panel as keyboard shortcuts */
  const quiet = (e) => { for (const type of ['keydown', 'keyup', 'keypress']) e.addEventListener(type, (x) => x.stopPropagation()); };
  quiet(panel);

  /* ---------- crop frame, drawn over the player when the format is not the original ---------- */
  const shade = el('div', 'position:fixed;overflow:hidden;pointer-events:none;display:none;z-index:2147483646;');
  const frameBox = el('div', 'position:absolute;box-sizing:border-box;border:2px solid #fff;border-radius:4px;box-shadow:0 0 0 9999px rgba(0,0,0,.55);');
  /* the part that can be grabbed leaves the player controls free */
  const grip = el('div', 'position:absolute;left:0;right:0;top:0;bottom:64px;cursor:move;touch-action:none;');
  frameBox.append(grip);
  frameBox.tabIndex = 0; frameBox.setAttribute('aria-label', t('Crop: drag it or use the arrow keys', 'Encuadre: arrástralo o usa las flechas'));
  shade.append(frameBox); quiet(shade);
  /* part of a w x h picture that is kept: [x, y, width, height] */
  const cropOf = (w, h, pos) => {
    if (!ratio) return [0, 0, w, h];
    if (w / h > ratio) { const k = h * ratio; return [(w - k) * pos, 0, k, h]; }
    const k = w / ratio; return [0, (h - k) * pos, w, k];
  };
  const placeCrop = () => {
    const v = findVideo(), on = !!(ratio && v && v.videoWidth); shade.style.display = on ? 'block' : 'none'; if (!on) return;
    const r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
    const [x, y, cw, ch] = cropOf(w, h, crop), px = (s, o) => { for (const n in o) s[n] = o[n] + 'px'; };
    px(shade.style, { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h });
    px(frameBox.style, { left: x, top: y, width: cw, height: ch }); grip.style.pointerEvents = job ? 'none' : 'auto';
  };
  const slack = () => { const s = shade.getBoundingClientRect(), f = frameBox.getBoundingClientRect(); return s.width - f.width > s.height - f.height ? ['clientX', s.width - f.width] : ['clientY', s.height - f.height]; };
  grip.onpointerdown = (e) => {
    if (job || e.button) return;
    e.preventDefault(); frameBox.focus(); const [axis, room] = slack(), from = e[axis], p0 = crop; if (room < 1) return;
    const onMove = (m) => { crop = clamp(p0 + (m[axis] - from) / room, 0, 1); placeCrop(); };
    const onUp = () => { removeEventListener('pointermove', onMove, true); removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true); changed(); };
    addEventListener('pointermove', onMove, true); addEventListener('pointerup', onUp, true); addEventListener('pointercancel', onUp, true);
  };
  frameBox.onkeydown = (e) => { const d = { ArrowLeft: -0.02, ArrowUp: -0.02, ArrowRight: 0.02, ArrowDown: 0.02 }[e.key]; if (d && !job) { e.preventDefault(); crop = clamp(crop + d, 0, 1); placeCrop(); changed(); } };
  const cropTimer = setInterval(placeCrop, 150);
  addEventListener('scroll', placeCrop, { capture: true, passive: true });
  document.body.append(shade, panel);

  /* ---------- clips ---------- */
  const readFields = () => {
    const a = toSeconds(start.value), b = toSeconds(end.value);
    if (a === null || b === null) return t('Set the start and the end.', 'Marca el inicio y el fin.');
    if (b - a < 0.5) return t('The end must come after the start.', 'El fin tiene que ir después del inicio.');
    const v = findVideo(), known = v && isFinite(v.duration);
    if (known && a >= v.duration) return t('The start is beyond the end of the video.', 'El inicio está fuera del vídeo.');
    return { a, b: known ? Math.min(b, v.duration - 0.05) : b, pos: crop };
  };
  const totalOf = (l) => l.reduce((s, c) => s + c.b - c.a, 0);
  const summary = () => {
    const f = readFields(), l = clips.length ? clips : f.a >= 0 ? [f] : [];
    const tips = [];
    if (selected) tips.push(t('Editing the marked clip.', 'Estás editando el tramo marcado.')); else if (clips.length > 1) tips.push(t('Drag the clips to reorder them or click one to edit it.', 'Arrastra los tramos para ordenarlos o pulsa uno para editarlo.'));
    if (ratio) tips.push(t('Drag the frame over the video to choose what is kept. Each clip has its own.', 'Arrastra el marco sobre el vídeo para elegir qué se ve. Cada tramo guarda el suyo.'));
    say((l.length ? t('Length: ', 'Duración: ') + toText(totalOf(l)) + '. ' : tips.length ? '' : t('Set the start and the end while you watch.', 'Marca el inicio y el fin mientras ves el vídeo.')) + tips.join(' '));
  };
  /* a field or the crop frame changed */
  const changed = () => {
    if (selected) { const f = readFields(); if (typeof f === 'string') { say(f, WARN); return; } Object.assign(selected, f); label(); }
    summary();
  };
  const label = () => [...list.children].forEach((chip, n) => {
    chip.firstChild.textContent = (n + 1) + '. ' + toText(clips[n].a) + ' – ' + toText(clips[n].b);
    chip.style.borderColor = clips[n] === selected ? '#fff' : '#555'; chip.setAttribute('aria-pressed', clips[n] === selected);
  });
  const fill = (c) => { start.value = c ? toText(c.a) : ''; end.value = c ? toText(c.b) : ''; if (c) crop = c.pos; };
  const select = (c) => {
    if (job) return;
    selected = c && c !== selected ? c : null; fill(selected); bAdd.textContent = selected ? '✓ ' + t('Done', 'Listo') : ADD;
    if (selected) { const v = findVideo(); if (v) { clearInterval(previewTimer); v.pause(); v.currentTime = selected.a; } }
    label(); placeCrop(); summary();
  };
  /* chips can be dragged with the mouse or moved with the arrow keys; a click or Enter selects them */
  const makeChip = (clip) => {
    const chip = el('span', 'background:#2b2b2b;border:1px solid #555;border-radius:20px;padding:4px 6px 4px 10px;display:flex;gap:6px;align-items:center;cursor:grab;touch-action:none;user-select:none;');
    chip.tabIndex = 0; chip.setAttribute('role', 'button');
    const x = el('button', 'border:0;background:none;color:#fff;cursor:pointer;font-size:14px;', '✕');
    x.setAttribute('aria-label', t('Remove clip', 'Quitar tramo'));
    const index = () => clips.indexOf(clip);
    const shift = (to) => {
      const from = index(), kids = [...list.children]; if (to < 0 || to >= kids.length || to === from) return;
      clips.splice(to, 0, clips.splice(from, 1)[0]); list.insertBefore(chip, from < to ? kids[to].nextSibling : kids[to]); label();
    };
    x.onclick = () => { if (job) return; if (clip === selected) select(null); clips.splice(index(), 1); render(); };
    chip.onkeydown = (e) => {
      if (job || e.target !== chip) return;
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); shift(index() + d); chip.focus(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(clip); }
    };
    chip.onpointerdown = (e) => {
      if (job || e.button || e.target === x) return;
      e.preventDefault(); chip.focus(); let dragging = false;
      const onMove = (m) => {
        if (!dragging && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return;
        dragging = true; chip.style.opacity = '.6'; chip.style.cursor = 'grabbing';
        const from = index(), kids = [...list.children];
        const to = kids.findIndex((c) => { const r = c.getBoundingClientRect(); return m.clientX >= r.left && m.clientX <= r.right && m.clientY >= r.top && m.clientY <= r.bottom; });
        if (to < 0 || to === from) return;
        const r = kids[to].getBoundingClientRect(), own = chip.getBoundingClientRect(), middle = r.left + r.width / 2;
        /* on the same line wait until the pointer passes the middle, so chips of different widths do not flicker */
        if (Math.abs(r.top - own.top) < 4 && (from < to ? m.clientX < middle : m.clientX > middle)) return;
        shift(to);
      };
      const onUp = (u) => {
        chip.style.opacity = ''; chip.style.cursor = 'grab';
        removeEventListener('pointermove', onMove, true); removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true);
        if (!dragging && u.type === 'pointerup') select(clip);
      };
      addEventListener('pointermove', onMove, true); addEventListener('pointerup', onUp, true); addEventListener('pointercancel', onUp, true);
    };
    chip.append(el('span'), x); return chip;
  };
  const render = () => { list.replaceChildren(...clips.map(makeChip)); label(); summary(); };
  const add = () => {
    if (job) return;
    const f = readFields(); if (typeof f === 'string') { say(f, WARN); return; }
    clips.push(f); fill(null); render();
  };
  let previewTimer = 0;
  const preview = () => {
    if (job) return;
    const f = readFields(), v = findVideo(); if (typeof f === 'string') { say(f, WARN); return; }
    clearInterval(previewTimer); v.currentTime = f.a; v.play();
    previewTimer = setInterval(() => { if (v.currentTime >= f.b || v.currentTime < f.a - 1) { clearInterval(previewTimer); if (v.currentTime >= f.b) v.pause(); } }, 40);
  };
  /* link to the exact moment on YouTube; on other sites, the address of the page */
  const copyLink = async () => {
    const f = readFields(), l = clips.length ? clips : typeof f === 'string' ? [{ a: (findVideo() || { currentTime: 0 }).currentTime }] : [f], id = videoId();
    const links = /(^|\.)youtube\.com$/.test(location.hostname) && id ? [...new Set(l.map((c) => 'https://youtu.be/' + id + '?t=' + Math.floor(c.a)))] : [location.href];
    try { await navigator.clipboard.writeText(links.join('\n')); say(t('Copied: ', 'Copiado: ') + links.join('  '), OK); } catch (e) { say(links.join('  ')); }
  };

  const waitEvent = (v, name, ms, error) => new Promise((ok, fail) => {
    const timer = setTimeout(() => { v.removeEventListener(name, f); fail(new Error(error)); }, ms);
    const f = () => { clearTimeout(timer); v.removeEventListener(name, f); ok(); };
    v.addEventListener(name, f);
  });

  /* ---------- MP4 ---------- */
  const n32 = (l) => { const b = new Uint8Array(l.length * 4), d = new DataView(b.buffer); l.forEach((x, i) => d.setUint32(i * 4, x)); return b; };
  const n16 = (...l) => l.flatMap((x) => [(x >> 8) & 255, x & 255]);
  const box = (type, ...parts) => {
    const p = parts.map((x) => (x instanceof Uint8Array ? x : Uint8Array.from(x)));
    const r = new Uint8Array(8 + p.reduce((s, x) => s + x.length, 0));
    r.set(n32([r.length])); for (let i = 0; i < 4; i++) r[4 + i] = type.charCodeAt(i);
    let o = 8; for (const x of p) { r.set(x, o); o += x.length; }
    return r;
  };
  const MATRIX = n32([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]);
  /* run-length encoding: [count, value, count, value...] */
  const runLengths = (l) => { const r = []; for (const x of l) { if (r.length && r[r.length - 1] === x) r[r.length - 2]++; else r.push(1, x); } return r; };
  /* p = { W, H, dur (seconds), vid: [{t, key, data}] in decoding order, aud: [{n, data}], avcC, asc, opus, color, transfer } */
  const buildMP4 = (p) => {
    const EV = 90000, EA = 48000, ticks = (s) => Math.round(s * EV);
    const pts = p.vid.map((f) => ticks(f.t)), dts = pts.slice().sort((x, y) => x - y);
    const durV = dts.map((x, i) => Math.max(1, (i + 1 < dts.length ? dts[i + 1] : ticks(p.dur)) - x));
    const offsets = pts.map((x, i) => x - dts[i]);
    const tracks = [
      { m: p.vid, time: dts.map((x) => x / EV), chunks: [] },
      { m: p.aud, time: [], chunks: [] }];
    let t = 0; for (const x of p.aud) { tracks[1].time.push(t / EA); t += x.n; }
    const durA = t, order = [];
    /* interleave picture and sound every half second */
    for (let k = 0.5, i = [0, 0]; i[0] < p.vid.length || i[1] < p.aud.length; k += 0.5) {
      tracks.forEach((q, j) => {
        const z = i[j]; while (i[j] < q.m.length && q.time[i[j]] < k) i[j]++;
        if (i[j] > z) { const c = { m: q.m.slice(z, i[j]), pos: 0 }; q.chunks.push(c); order.push(c); }
      });
    }
    const table = (q, entry, dur, extra) => {
      const sc = []; let prev = -1;
      q.chunks.forEach((c, i) => { if (c.m.length !== prev) { sc.push(i + 1, c.m.length, 1); prev = c.m.length; } });
      const st = runLengths(dur);
      return box('stbl', box('stsd', n32([0, 1]), entry), box('stts', n32([0, st.length / 2, ...st])), ...extra,
        box('stsc', n32([0, sc.length / 3, ...sc])), box('stsz', n32([0, 0, q.m.length]), n32(q.m.map((x) => x.data.length))),
        box('stco', n32([0, q.chunks.length]), n32(q.chunks.map((c) => c.pos))));
    };
    const track = (id, type, scale, dur, W, H, header, stbl) => box('trak',
      box('tkhd', n32([3, 0, 0, id, 0, Math.round(p.dur * 1000), 0, 0, 0, type === 'soun' ? 0x01000000 : 0]), MATRIX, n32([W * 65536, H * 65536])),
      box('mdia', box('mdhd', n32([0, 0, 0, scale, dur, 0x55c40000])),
        box('hdlr', n32([0, 0]), [...type].map((c) => c.charCodeAt(0)), n32([0, 0, 0]), [0]),
        box('minf', header, box('dinf', box('dref', n32([0, 1]), box('url ', n32([1])))), stbl)));
    const len = (d) => [...n32([d.length])].slice(3);
    const makeMoov = () => {
      const keys = p.vid.flatMap((f, i) => (f.key ? [i + 1] : []));
      const extraV = [box('stss', n32([0, keys.length, ...keys]))];
      if (offsets.some((x) => x)) { const c = runLengths(offsets); extraV.push(box('ctts', n32([0x01000000, c.length / 2, ...c]))); }
      const eV = box('avc1', n32([0, 1, 0, 0, 0, 0]), n16(p.W, p.H), n32([0x480000, 0x480000, 0]), n16(1), new Uint8Array(32), n16(24, 65535),
        box('avcC', p.avcC), ...(p.color ? [box('colr', [110, 99, 108, 120], n16(p.color, p.transfer || p.color, p.color), [0])] : []));
      const audioEntry = [n32([0, 1, 0, 0]), n16(2, 16, 0, 0), n32([EA * 65536])];
      const dsi = [5, ...len(p.asc), ...p.asc], dec = [4, 13 + dsi.length, 0x40, 0x15, 0, 0, 0, ...n32([192000, 192000]), ...dsi], es = [0, 1, 0, ...dec, 6, 1, 2];
      const eA = p.opus ? box('Opus', ...audioEntry, box('dOps', [0, 2], n16(312), n32([EA]), [0, 0, 0])) : box('mp4a', ...audioEntry, box('esds', n32([0]), [3, es.length, ...es]));
      return box('moov', box('mvhd', n32([0, 0, 0, 1000, Math.round(p.dur * 1000), 0x10000, 0x01000000, 0, 0]), MATRIX, n32([0, 0, 0, 0, 0, 0, 3])),
        track(1, 'vide', EV, ticks(p.dur), p.W, p.H, box('vmhd', n32([1, 0, 0])), table(tracks[0], eV, durV, extraV)),
        track(2, 'soun', EA, durA, 0, 0, box('smhd', n32([0, 0])), table(tracks[1], eA, p.aud.map((x) => x.n), [])));
    };
    const ftyp = box('ftyp', n32([0x69736f6d, 512, 0x69736f6d, 0x69736f32, 0x61766331, 0x6d703431]));
    let o = ftyp.length + makeMoov().length + 8;
    for (const c of order) { c.pos = o; for (const x of c.m) o += x.data.length; }
    const moov = makeMoov();
    return [ftyp, moov, n32([o - ftyp.length - moov.length]), Uint8Array.from([109, 100, 97, 116]), ...order.flatMap((c) => c.m.map((x) => x.data))];
  };

  /* ---------- recording ---------- */
  const EPS = 0.0005;
  const sorted = (l) => l.slice().sort((x, y) => x - y);
  const median = (l) => sorted(l)[l.length >> 1], quartile = (l) => sorted(l)[l.length >> 2];
  /* asks YouTube for the best quality up to "limit" lines and returns the lines to expect */
  const LEVELS = { hd1440: 1440, hd1080: 1080, hd720: 720, large: 480 };
  const setQuality = (limit) => {
    try {
      const p = player(), has = p.getAvailableQualityLevels(), best = Object.keys(LEVELS).find((q) => LEVELS[q] <= limit && has.includes(q)); if (!best) return 0;
      p.setPlaybackQualityRange(best, best); return LEVELS[best];
    } catch (e) { return 0; }
  };
  const bytesOf = (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); return b; };
  const copyOf = (d) => new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  /* H.264 parameter sets from an avcC record, ready to go in front of a key frame */
  const parameterSets = (avcC) => {
    const out = []; let o = 6;
    const take = (count) => { for (; count > 0; count--) { const n = (avcC[o] << 8) | avcC[o + 1]; out.push(0, 0, avcC[o], avcC[o + 1], ...avcC.subarray(o + 2, o + 2 + n)); o += 2 + n; } };
    take(avcC[5] & 31); const pps = avcC[o++]; take(pps); return out;
  };

  /* every AAC encoder delays the sound by a different amount: measure it with a test beep (in samples) */
  const measureDelay = async (config) => {
    try {
      const packets = [], heard = [], q = new Int16Array(24000); let dec;
      for (let i = 0; i < 200; i++) q[(6000 + i) * 2] = q[(6000 + i) * 2 + 1] = 20000 * Math.sin(i * Math.PI / 24);
      const e = new AudioEncoder({ output: (c, m) => { if (m && m.decoderConfig) dec = m.decoderConfig; packets.push(c); }, error() {} });
      const d = new AudioData({ format: 's16', sampleRate: 48000, numberOfFrames: 12000, numberOfChannels: 2, timestamp: 0, data: q });
      e.configure(config); e.encode(d); d.close(); await e.flush(); e.close();
      const x = new AudioDecoder({ output: (a) => { const f = new Float32Array(a.numberOfFrames); a.copyTo(f, { planeIndex: 0, format: 'f32-planar' }); for (const y of f) heard.push(y); a.close(); }, error() {} });
      x.configure(dec); for (const c of packets) x.decode(c); await x.flush(); x.close();
      const r = heard.findIndex((y) => Math.abs(y) > 0.3) - q.findIndex((y) => Math.abs(y) > 9830) / 2;
      return r > 0 && r < 6000 ? Math.round(r) : 0;
    } catch (e) { return 0; }
  };

  /* converts interleaved 16-bit stereo to 48 kHz, 20 seconds at a time to save memory */
  const to48k = async (q, hz) => {
    if (hz === 48000) return q;
    const dur = q.length / 2 / hz, out = new Int16Array(Math.round(dur * 48000) * 2);
    for (let s = 0; s < dur; s += 20) {
      const from = Math.max(0, s - 0.1), i0 = Math.round(from * hz), i1 = Math.min(q.length / 2, Math.round((s + 20.1) * hz));
      const ctx = new OfflineAudioContext(2, Math.ceil((i1 - i0) / hz * 48000), 48000), b = ctx.createBuffer(2, i1 - i0, hz);
      for (let c = 0; c < 2; c++) { const f = b.getChannelData(c); for (let i = i0; i < i1; i++) f[i - i0] = q[i * 2 + c] / 32767; }
      const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start();
      const z = await ctx.startRendering(), d0 = Math.round((s - from) * 48000), s0 = Math.round(s * 48000), k = Math.min(20 * 48000, out.length / 2 - s0, z.length - d0);
      for (let c = 0; c < 2; c++) { const f = z.getChannelData(c); for (let i = 0; i < k; i++) out[(s0 + i) * 2 + c] = Math.max(-1, Math.min(1, f[d0 + i])) * 32767; }
    }
    return out;
  };

  /* set when the graphics card rejects the frames as they are: they then go through a canvas */
  let viaCanvas = false;

  async function record() {
    if (selected) select(null);
    let f = readFields();
    /* whatever is marked counts, even if "add clip" was not clicked */
    if (clips.length && typeof f !== 'string') { add(); f = ''; }
    const v = findVideo(), parts = clips.length ? clips.slice() : typeof f === 'string' ? null : [f];
    if (!v || !parts) { say(v ? f : t('No video found.', 'No encuentro el vídeo.'), WARN); return; }
    if (v.mediaKeys) { say(t('This video is protected and cannot be recorded.', 'Este vídeo está protegido y no se puede grabar.'), ERROR); return; }
    if (adShowing()) { say(t('An ad is playing. Wait for it to end and try again.', 'Hay un anuncio. Espera a que termine y vuelve a probar.'), WARN); return; }
    if (!v.captureStream || !window.VideoEncoder || !window.AudioEncoder || !window.MediaStreamTrackProcessor) { say(t('This browser cannot record. Use an up-to-date Chrome or Edge on a computer.', 'Este navegador no puede grabar. Usa Chrome o Edge actualizado en un ordenador.'), ERROR); return; }

    clearInterval(previewTimer);
    const speed = v.playbackRate, closing = [], myCrop = crop;
    let reason = null, retry = false, ctx, capture, reader, ownSeek = false, moved = false;
    const cancel = (m) => { if (reason === null) reason = m; };
    const onSeeking = () => { if (!ownSeek) moved = true; };
    job = { cancel };
    bRecord.textContent = '■ ' + t('Cancel', 'Cancelar');
    /* browsers slow down normal timers in background tabs, but not the audio clock */
    const wait = (sec) => new Promise((ok) => { const o = ctx.createConstantSource(); o.onended = ok; o.start(); o.stop(ctx.currentTime + sec); });
    const tick = () => (document.hidden ? wait(0.004) : Promise.race([wait(0.004), new Promise((ok) => setTimeout(ok, 4))]));
    const seek = async (s, ms = 15000) => {
      ownSeek = true;
      try { const done = waitEvent(v, 'seeked', ms, t('The video does not reach that point. Check your connection.', 'El vídeo no llega a ese punto. Revisa la conexión.')); v.currentTime = s; await done; } finally { ownSeek = moved = false; }
    };
    const interrupted = () => {
      if (adShowing()) cancel(t('An ad started. Record again when it ends.', 'Ha saltado un anuncio. Repite la grabación cuando termine.'));
      else if (moved) cancel(t('The video jumped to another point. Record again.', 'El vídeo ha saltado a otro punto. Repite la grabación.'));
      return reason !== null;
    };
    try {
      v.pause(); v.playbackRate = 1;
      ctx = new AudioContext(); await ctx.resume();
      /* a vertical crop keeps a third of the picture, so it starts from a bigger one if there is */
      const expectedLines = setQuality(ratio && ratio < 1 ? 1440 : 1080);
      say(t('Getting ready…', 'Preparando…'));
      v.addEventListener('seeking', onSeeking); closing.push(() => v.removeEventListener('seeking', onSeeking));
      await seek(Math.max(0, parts[0].a - 0.6));
      if (v.videoHeight < expectedLines) await waitEvent(v, 'resize', 4000, '').catch(() => {});
      if (!v.videoWidth) throw new Error(t('This video has no picture to record.', 'El vídeo no tiene imagen que grabar.'));
      const source = Math.min(v.videoWidth, v.videoHeight), [, , cw, ch] = cropOf(v.videoWidth, v.videoHeight, 0.5);
      /* up to 1080 lines. Cropped formats are enlarged to 1080 pixels wide, but never more than twice */
      const scale = ratio ? Math.min(2, 1080 / cw) : Math.min(1, 1080 / source);
      const W = Math.round(cw * scale / 2) * 2, H = Math.round(ch * scale / 2) * 2, lines = Math.min(W, H);

      /* ----- encoders ----- */
      const pick = async (C, config, codecs) => { for (const codec of codecs) { const c = { ...config, codec }; try { if ((await C.isConfigSupported(c)).supported) return c; } catch (e) { /* try the next one */ } } throw new Error(t('This browser cannot create MP4 files. Use an up-to-date Chrome or Edge.', 'Este navegador no puede crear MP4. Usa Chrome o Edge actualizado.')); };
      const videoConfig = await pick(VideoEncoder, { width: W, height: H, bitrate: lines > 800 ? 10e6 : lines > 500 ? 6e6 : 3e6, framerate: 30, latencyMode: 'quality', avc: { format: 'avc' } }, ['avc1.64002a', 'avc1.640028', 'avc1.4d0028', 'avc1.42e028']);
      const audioConfig = await pick(AudioEncoder, { sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }, ['mp4a.40.2', 'opus']);
      const canvas = viaCanvas || ratio ? new OffscreenCanvas(W, H) : null, brush = canvas && canvas.getContext('2d');
      if (brush) brush.imageSmoothingQuality = 'high';
      const makeVideoEncoder = () => {
        const self = { chunks: [], avcC: null, color: {} };
        self.codec = new VideoEncoder({
          output: (c, m) => { const d = m && m.decoderConfig; if (d && d.description) { self.avcC = copyOf(d.description); self.color = d.colorSpace || {}; } self.chunks.push({ us: c.timestamp, key: c.type === 'key', data: bytesOf(c) }); },
          error: (e) => { if (!viaCanvas) viaCanvas = retry = true; cancel(t('The browser could not create the video. ', 'El navegador no ha podido crear el vídeo. ') + e.message); } });
        self.codec.configure(videoConfig); closing.push(() => self.codec.state !== 'closed' && self.codec.close());
        self.encode = (frame, timestamp, keyFrame, pos) => {
          let g; if (brush) { brush.drawImage(frame, ...cropOf(frame.displayWidth, frame.displayHeight, pos), 0, 0, W, H); g = new VideoFrame(canvas, { timestamp }); } else g = new VideoFrame(frame, { timestamp });
          if (self.codec.state === 'configured') self.codec.encode(g, { keyFrame });
          g.close();
        };
        return self;
      };
      /* "live" encodes while the video plays; "patch" encodes the frames that are recovered afterwards */
      const live = makeVideoEncoder(); let patch = null;
      const groups = [], patched = [];   /* groups: start (in us) of every run of frames that begins with a key frame */
      const aud = []; let asc = Uint8Array.from([0x11, 0x90]), color = '';
      const audioEncoder = new AudioEncoder({
        output: (c, m) => { if (m && m.decoderConfig && m.decoderConfig.description && audioConfig.codec !== 'opus') asc = copyOf(m.decoderConfig.description); aud.push({ n: Math.round((c.duration || 21333) * 0.048), data: bytesOf(c) }); },
        error: (e) => cancel(t('The browser could not create the sound. ', 'El navegador no ha podido crear el sonido. ') + e.message) });
      audioEncoder.configure(audioConfig); closing.push(() => audioEncoder.state !== 'closed' && audioEncoder.close());
      const encodeAudio = (q, sample) => { const d = new AudioData({ format: 's16', sampleRate: 48000, numberOfFrames: q.length / 2, numberOfChannels: 2, timestamp: Math.round(sample / 0.048), data: q }); if (audioEncoder.state === 'configured') audioEncoder.encode(d); d.close(); };
      /* pad the encoder delay up to whole packets, which are dropped at the end */
      const delay = audioConfig.codec === 'opus' ? 0 : await measureDelay(audioConfig), extraPackets = Math.ceil(delay / 1024), padding = extraPackets * 1024 - delay;
      if (padding) encodeAudio(new Int16Array(padding * 2), 0);

      /* ----- sound: after a seek the first sample is exactly the requested point, so counting samples is enough ----- */
      capture = v.captureStream();
      capture.getVideoTracks().forEach((p) => p.stop());
      const audioTrack = capture.getAudioTracks()[0];
      let run = null;
      if (audioTrack) {
        reader = new MediaStreamTrackProcessor({ track: audioTrack, maxBufferSize: 4000 }).readable.getReader();
        (async () => {
          for (;;) {
            const { value: d, done } = await reader.read(); if (done) return;
            const r = run, k = d.numberOfFrames, nc = d.numberOfChannels;
            if (r) {
              if (r.hz && r.hz !== d.sampleRate) cancel(t('The sound output changed. Record again.', 'Ha cambiado la salida de sonido. Repite la grabación.'));
              const c = []; for (let i = 0; i < Math.min(nc, 6); i++) { c.push(new Float32Array(k)); d.copyTo(c[i], { planeIndex: i, format: 'f32-planar' }); }
              const q = new Int16Array(k * 2), M = Math.SQRT1_2;
              for (let i = 0; i < k; i++) {
                let x = c[0][i], y = nc > 1 ? c[1][i] : x;
                if (nc === 4) { x = (x + c[2][i]) / 2; y = (y + c[3][i]) / 2; } else if (nc >= 6) { x += M * (c[2][i] + c[4][i]); y += M * (c[2][i] + c[5][i]); }
                q[i * 2] = Math.max(-1, Math.min(1, x)) * 32767; q[i * 2 + 1] = Math.max(-1, Math.min(1, y)) * 32767;
              }
              r.pcm.push({ i: r.n, q }); r.n += k; r.hz = d.sampleRate;
            }
            d.close();
          }
        })().catch(() => {});
      }

      /* ----- picture ----- */
      let shift = 0;
      const onScreen = () => { const g = new VideoFrame(v), s = g.timestamp / 1e6; g.close(); return s + shift; };
      /* seeks with the video paused and returns the time of the frame that covers that point */
      let lastSeen = -1;
      const frameAt = async (s, ms) => {
        await seek(s, ms);
        for (let i = 0; ; i++) {
          const x = onScreen();
          /* right after a seek the old frame can still be there for a moment */
          if ((x <= s + EPS && x > s - 0.5 && (x !== lastSeen || i > 5)) || i > 40) { lastSeen = x; return x; }
          await wait(0.01);
        }
      };
      /* time between frames, measured on the video itself */
      const first = parts[0].a, x0 = await frameAt(first);
      if (Math.abs(x0 - first) > 0.6) { shift = first - x0; lastSeen = -1; }   /* some streams do not start counting at zero */
      let measured = 0.04;
      for (let d = 0.008, x = await frameAt(first); d < 0.26 && reason === null; d += 0.008) { const y = await frameAt(first + d); if (y > x + EPS) { measured = y - x; break; } }
      const steps = [];
      const step = () => (steps.length > 7 ? Math.min(measured, quartile(steps.slice(-60))) : measured);

      const total = totalOf(parts); let base = 0, lost = 0, empty = 0, variable = false, frames = 0, decoded = 0;
      for (let n = 0; n < parts.length && reason === null; n++) {
        const { a, b, pos } = parts[n], part = parts.length > 1 ? t(' (clip ', ' (tramo ') + (n + 1) + t(' of ', ' de ') + parts.length + ')' : '';
        let last = -1, lastKey = -9, held = null, heldTime = 0, stalled = false, safe = a, seen = 0;
        const runs = [], gaps = [];
        crop = pos; placeCrop();
        const at = (s) => base + (s - a > 0.008 ? s - a : 0);
        /* starts playing a little before m: the first moments of sound come out broken and are dropped */
        const play = async (m) => {
          const x = Math.max(0, m - 0.6);
          run = null; v.pause(); await frameAt(x); await wait(0.08);
          if (reason !== null) return;
          const playing = waitEvent(v, 'playing', 15000, t('The video does not start.', 'El vídeo no arranca.'));
          runs.push(run = { m, x: v.currentTime, n: 0, hz: 0, pcm: [], lead: [], base: null });
          v.play(); await playing; stalled = false;
        };
        const put = (frame, p, fresh) => {
          const us = Math.round(p * 1e6), key = fresh || p - lastKey >= 2; if (key) lastKey = p; if (fresh) groups.push(us);
          live.encode(frame, us, key, pos); frames++;
        };
        /* encodes the frame on screen if it is new. Missing frames are noted down and recovered later */
        const take = () => {
          const frame = new VideoFrame(v), s = frame.timestamp / 1e6 + shift;
          if (!color) color = frame.colorSpace && frame.colorSpace.matrix;
          if (last < 0 && s < a - EPS) { if (held) { if (s > heldTime) steps.push(s - heldTime); held.close(); } held = frame; heldTime = s; return s; }
          if (s > last + EPS && s < b - EPS && (last < 0 || live.codec.encodeQueueSize < 16)) {
            const p = step(); seen++;
            if (last < 0) {
              const joined = held ? s - heldTime <= 1.6 * p : s - a < 0.6 * p;
              if (joined && held && s - a > 0.008) { put(held, base, true); put(frame, at(s), false); } else put(frame, at(s), true);
              if (!joined) gaps.push([null, s]);
              if (held) held.close(); held = null;
            } else {
              const gap = s - last > 1.6 * p; if (gap) gaps.push([last, s]);
              steps.push(s - last); put(frame, at(s), gap);
            }
            last = s;
          }
          frame.close(); return s;
        };
        try {
          await play(a);
          const countStart = v.getVideoPlaybackQuality().totalVideoFrames;
          while (!interrupted()) {
            const s = take();
            if (s >= b - EPS || v.ended) break;
            /* if the video stops or buffers, wait and then pick up at the same point */
            const still = v.paused || v.seeking || v.readyState < 3, r = runs[runs.length - 1];
            if (still) stalled = true; else if (!stalled) {
              /* the sound read is always ahead of the player clock by the same amount; a big change means it was cut */
              if (r.hz && v.currentTime > r.x + 0.3) {
                r.lead.push(r.x + r.n / r.hz - v.currentTime); if (r.lead.length > 40) r.lead.shift();
                if (r.lead.length === 40) { const e = median(r.lead); if (r.base === null) r.base = e; if (Math.abs(e - r.base) > 0.25) stalled = true; }
              }
              if (!stalled) safe = v.currentTime;
            }
            if (stalled && !still) { if (safe <= r.m) { runs.pop(); safe = r.m; } await play(safe); continue; }
            say((still ? t('Paused, waiting for the video. ', 'En espera, el vídeo está parado. Quedan ') : t('Recording… ', 'Grabando… Quedan ')) + Math.ceil(total - base - Math.max(0, v.currentTime - a)) + t(' s left', ' s') + part);
            await tick();
          }
          decoded += Math.max(0, v.getVideoPlaybackQuality().totalVideoFrames - countStart - seen);
        } finally { if (held) held.close(); }
        if (reason !== null) break;
        if (last < 0) throw new Error(t('The video could not be read. Try again.', 'No se ha podido leer el vídeo. Vuelve a probar.'));

        /* ----- sound of this clip ----- */
        const tail = runs[runs.length - 1], hz = tail.hz || 48000;
        for (let i = 0; i < 60 && audioTrack && !v.ended && tail.x + tail.n / hz < b + 0.02; i++) await wait(0.01);
        run = null; v.pause();
        const samples = Math.round((b - a) * hz), raw = new Int16Array(samples * 2);
        runs.forEach((r, i) => {
          const x = Math.max(0, Math.round((r.m - a) * hz)), z = i + 1 < runs.length ? Math.min(samples, Math.round((runs[i + 1].m - a) * hz)) : samples;
          const origin = Math.round((a - r.x) * hz);
          for (const c of r.pcm) {
            const from = Math.max(x, c.i - origin), to = Math.min(z, c.i - origin + c.q.length / 2);
            if (to > from) raw.set(c.q.subarray((from + origin - c.i) * 2, (to + origin - c.i) * 2), from * 2);
          }
          r.pcm = null;
        });
        /* 5 ms fade in and out so that clips join without a click */
        for (let k = 0; k < 240 && k < samples; k++) for (const j of [k, samples - 1 - k]) { raw[j * 2] *= k / 240; raw[j * 2 + 1] *= k / 240; }
        const s0 = Math.round(base * 48000), length = Math.round((base + b - a) * 48000) - s0, ready = await to48k(raw, hz), out = new Int16Array(length * 2);
        out.set(ready.subarray(0, Math.min(ready.length, out.length)));
        for (let i = 0; i < length; i += 4800) encodeAudio(out.slice(i * 2, (i + 4800) * 2), padding + s0 + i);

        /* ----- frames the browser did not deliver in time: go to each one with the video paused ----- */
        const p = step();
        if (last + p < b - 0.1 * p) gaps.push([last, b]);
        const expected = ([from, to]) => Math.max(1, Math.round((to - (from === null ? a : from)) / p) - (from === null ? 0 : 1));
        const pending = gaps.reduce((x, g) => x + expected(g), 0); let count = 0, failures = 0;
        for (const gap of gaps) {
          const [from, to] = gap, limit = to === b ? b - 0.1 * p : to - 0.4 * p, before = count; let previous = from === null ? -1 : from, due = from === null ? a : from + p, fresh = true;
          while (due < limit && !variable && !interrupted()) {
            say(t('Adding missing frames… ', 'Completando imágenes… ') + Math.min(++count, pending) + '/' + pending + part);
            let s = -1;
            try { s = await frameAt(Math.min(previous < 0 ? a : due + p / 2, to - 0.002, v.duration - 0.002), 5000); failures = 0; } catch (e) { lost++; if (++failures > 2) throw e; due += p; continue; }
            if (s > previous + EPS && s < to - EPS) {
              if (!patch) patch = makeVideoEncoder();
              const us = Math.round(at(s) * 1e6), frame = new VideoFrame(v);
              if (fresh) groups.push(us);
              patch.encode(frame, patched.length * 40000, fresh, pos); patched.push({ us, group: fresh ? us : patched[patched.length - 1].group });
              frame.close(); fresh = false; frames++; empty = 0; previous = s; due = s + p;
              while (patch.codec.encodeQueueSize > 6 && reason === null) await wait(0.01);
            } else {
              /* nothing there: the original has no frame at that point. After many of these it is a variable frame rate video */
              due += p; if (++empty > 12) variable = true;
            }
          }
          count = before + expected(gap);
        }
        base += b - a;
      }
      if (reason === null) {
        say(t('Saving…', 'Guardando…'));
        encodeAudio(new Int16Array(8192), padding + Math.round(total * 48000));
        await Promise.all([live.codec.flush(), audioEncoder.flush(), patch && patch.codec.flush()]).catch((e) => cancel(t('The browser could not create the file. ', 'El navegador no ha podido crear el archivo. ') + e.message));
      }
      if (reason !== null) { say(retry ? t('Getting ready again…', 'Preparando otra vez…') : reason, WARN); return; }

      /* ----- put the runs of frames in order. Each one starts with a key frame, so they can be joined ----- */
      const starts = sorted(groups);
      let g = 0; const vid = live.chunks.map((c) => { while (g + 1 < starts.length && starts[g + 1] <= c.us) g++; return { ...c, group: starts[g] }; });
      if (patch) {
        const differ = !same(patch.avcC, live.avcC), own = differ && parameterSets(patch.avcC), main = differ && parameterSets(live.avcC);
        const withSets = (c, sets) => (differ && c.key ? { ...c, data: Uint8Array.from([...sets, ...c.data]) } : c);
        for (let i = 0; i < vid.length; i++) vid[i] = withSets(vid[i], main);
        vid.push(...patch.chunks.map((c) => withSets({ ...c, ...patched[c.us / 40000] }, own)));
        vid.sort((x, y) => x.group - y.group);
      }
      for (const c of vid) c.t = c.us / 1e6;
      /* too many empty spots: compare with the frames the browser says it decoded before trusting the result */
      if (variable && decoded > frames * 0.25) lost = decoded;
      aud.splice(0, extraPackets);
      let sample = 0; const sound = aud.filter((x) => { const inside = sample < total * 48000; sample += x.n; return inside; });
      const file = new Blob(buildMP4({ W, H, dur: total, vid, aud: sound, avcC: live.avcC, asc, opus: audioConfig.codec === 'opus', color: { bt709: 1, smpte170m: 6, bt470bg: 5 }[brush ? live.color.matrix : color] || 0, transfer: brush && live.color.transfer === 'iec61966-2-1' ? 13 : 0 }), { type: 'video/mp4' });
      const h = document.querySelector('h1.ytd-watch-metadata, ytd-watch-metadata #title h1');
      const title = ((h && h.textContent.trim()) || document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, '')).trim();
      const name = title.normalize('NFC').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'clip';
      const url = URL.createObjectURL(file);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      const link = el('a'); link.href = url; link.download = name + ' ' + toText(parts[0].a).replace(/[:.]/g, '-') + '.mp4';
      document.body.append(link); link.click(); link.remove();
      say(t('Saved to Downloads: ', 'Guardado en Descargas: ') + toText(total) + ', ' + (ratio ? W + '×' + H : lines + 'p') + ', ' + Math.round(1 / step()) + ' fps, ' + (file.size / 1e6).toFixed(1) + ' MB.' +
        (lost ? t(' Missing frames: ', ' Imágenes perdidas: ') + lost + t(' of ', ' de ') + (frames + lost) + '.' : '') +
        (source < 720 ? t(' Low quality: raise it in the player settings and record again.', ' La calidad es baja: súbela en el engranaje y repite.') : ''), OK);
    } catch (e) {
      say(e.name === 'SecurityError' || e.name === 'NotSupportedError' ? t('This site does not allow recording its video.', 'Esta web no deja grabar su vídeo.') : e.message || String(e), ERROR);
    } finally {
      if (reader) reader.cancel().catch(() => {});
      for (const c of closing) c();
      if (capture) capture.getTracks().forEach((p) => p.stop());
      if (ctx) ctx.close();
      v.pause(); v.playbackRate = speed;
      job = null; crop = myCrop; placeCrop(); bRecord.textContent = RECORD;
      if (retry && panel.isConnected) Promise.resolve().then(record);
    }
  }

  const idTimer = setInterval(() => {
    if (videoId() === currentId) return;
    currentId = videoId(); if (job) job.cancel(t('You switched to another video.', 'Has cambiado de vídeo.'));
    clips = []; if (selected) select(null); fill(null); render();
  }, 500);
  const close = () => {
    if (job) job.cancel('');
    clearInterval(idTimer); clearInterval(previewTimer); clearInterval(cropTimer);
    removeEventListener('scroll', placeCrop, true); shade.remove(); panel.remove();
  };
  panel.addEventListener(ID + '-close', close);
  summary();
})();
