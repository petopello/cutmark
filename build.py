"""Turns cutmark.js into a bookmarklet and writes the install page (index.html).
Usage: python3 build.py"""
import html, re, urllib.parse

SITE = 'https://petopello.github.io/cutmark/'
logo = open('logo.svg', encoding='utf-8').read().strip()
source = open('cutmark.js', encoding='utf-8').read()
credit = '/* cutmark (MIT) */'
code = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
code = '\n'.join(line.strip() for line in code.split('\n') if line.strip())
code = 'javascript:' + urllib.parse.quote(credit + code, safe="!()*-._~;,/?:@&=+$[]{}|")

page = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>cutmark: mark and cut web videos to MP4 from a bookmark</title>
<meta name="description" content="Mark and cut parts of a web video to MP4 with a bookmarklet. No install, no upload, no watermark. Everything runs in your browser.">
<link rel="icon" type="image/svg+xml" href="logo.svg">
<meta property="og:title" content="cutmark"><meta property="og:type" content="website"><meta property="og:url" content="%%"><meta property="og:image" content="%%social.jpg">
<meta property="og:description" content="Mark and cut parts of a web video to MP4 from a bookmark. Everything runs in your browser."><meta name="twitter:card" content="summary_large_image">
<style>
:root{--f:#fbfaf7;--t:#1d1c1a;--s:#5f5b54;--l:#dedad1;--r:#c2410c}
@media(prefers-color-scheme:dark){:root{--f:#171614;--t:#f2efe9;--s:#b0aaa0;--l:#3a3733;--r:#c2410c}}
html[lang=en] [data-l=es],html[lang=es] [data-l=en]{display:none}
body{margin:0;background:var(--f);color:var(--t);font:17px/1.6 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:24px 20px 72px}
nav{text-align:right;margin-bottom:24px}
h1{font-size:32px;line-height:1.2;margin:0 0 8px;display:flex;gap:10px;align-items:center}h1 svg{width:38px;height:38px}h2{font-size:20px;margin:40px 0 8px}
p{margin:0 0 14px}.s{color:var(--s)}a{color:inherit}
.zone{border:2px dashed var(--l);border-radius:14px;padding:28px 20px;text-align:center;margin:26px 0}
.m{display:inline-block;background:var(--t);color:var(--f);font-weight:650;text-decoration:none;padding:12px 22px;border-radius:10px;cursor:grab}
.zone p{margin:14px 0 0;font-size:15px}
ol,ul{padding-left:22px;margin:0}li{margin:0 0 8px}
button{font:600 15px system-ui,sans-serif;padding:9px 14px;border-radius:9px;border:1px solid var(--l);background:transparent;color:var(--t);cursor:pointer}
:focus-visible{outline:3px solid var(--r);outline-offset:3px}
kbd{font:14px ui-monospace,monospace;border:1px solid var(--l);border-radius:5px;padding:1px 6px}
</style></head><body><main>
<nav><button id="lang" type="button"><span data-l="en" lang="es">Español</span><span data-l="es" lang="en">English</span></button></nav>
<h1>~~cutmark</h1>
<p class="s" data-l="en">Mark and cut parts of a web video to MP4 from a bookmark, vertical and with subtitles if you want. No install, no upload, no watermark: everything runs in your browser.</p>
<p class="s" data-l="es">Guarda en MP4 un trozo de un vídeo web desde un marcador, en vertical y con subtítulos si quieres. Sin instalar nada, sin subir nada y sin marca de agua: todo ocurre en tu navegador.</p>
<div class="zone"><a class="m" id="m" href="@@">cutmark</a>
<p class="s" data-l="en">Drag this button to your bookmarks bar.<br>Can't see the bar? Press <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>B</kbd> (<kbd>⌘</kbd> <kbd>Shift</kbd> <kbd>B</kbd> on Mac).</p>
<p class="s" data-l="es">Arrastra este botón a la barra de marcadores.<br>Si no la ves pulsa <kbd>Ctrl</kbd> <kbd>Mayús</kbd> <kbd>B</kbd>.</p></div>
<div data-l="en">
<h2>How to use it</h2>
<ol><li>Open the video in Chrome or Edge on a computer and click the bookmark. Made for YouTube; it also works on other sites with a regular video player.</li>
<li>Click <b>Start here</b> and <b>End here</b> while you watch, or type the times. The <b>−</b> and <b>+</b> buttons move them by a tenth of a second.</li>
<li>To join several parts, click <b>Add clip</b> after each one. Drag them to change the order or click one to edit it.</li>
<li>For Shorts, Reels or TikTok choose <b>Vertical</b> or <b>Square</b> and drag the frame over the video. Each clip keeps its own position.</li>
<li>On YouTube you can also burn in the subtitles: plain, with the <b>current word highlighted</b> or <b>one word at a time</b>. Correct the text in the box and drag them up or down if they cover something.</li>
<li>Click <b>Preview</b> to check the part you are marking. With nothing being marked it plays all the clips one after another.</li>
<li>Click <b>Record</b>. The MP4 lands in your Downloads folder.</li></ol>
<h2>Good to know</h2>
<ul><li>It does not record your screen: notifications and other sounds never get in.</li>
<li>The size of the player does not matter. The quality set in the player does (up to 1080p).</li>
<li>You can mute the video or switch tabs while it records. If the browser skips a frame, it is added at the end.</li>
<li>Do not move the video to another point or close its tab while it records.</li>
<li><b>Copy source link</b> gives you a link to the exact moment, handy for quoting (on YouTube).</li>
<li>Subtitles come in the language chosen in the YouTube player, automatic translation included.</li>
<li>The format and the style of the subtitles are remembered for the next time.</li>
<li>One minute of video takes about one minute.</li>
<li>It does not work with protected videos such as Netflix.</li>
<li>Respect the rights of each video and the terms of each site.</li></ul>
<h2>To update</h2>
<p>The bookmark does not update itself. To get the latest version delete it and drag the button from this page again.</p>
<h2>If you cannot drag the button</h2>
<p>Copy the code, create a new bookmark and paste it in the address field.</p></div>
<div data-l="es">
<h2>Cómo se usa</h2>
<ol><li>Abre el vídeo con Chrome o Edge en un ordenador y pulsa el marcador. Pensado para YouTube y válido en otras webs que usen un reproductor normal.</li>
<li>Pulsa <b>Inicio aquí</b> y <b>Fin aquí</b> mientras lo ves. También puedes escribir los tiempos. Los botones <b>−</b> y <b>+</b> los mueven una décima de segundo.</li>
<li>Para unir varios trozos pulsa <b>Añadir tramo</b> después de cada uno. Arrástralos para cambiar el orden o pulsa uno para editarlo.</li>
<li>Para Shorts, Reels o TikTok elige <b>Vertical</b> o <b>Cuadrado</b> y arrastra el marco sobre el vídeo. Cada tramo guarda su encuadre.</li>
<li>En YouTube también puedes incrustar los subtítulos: normales, con la <b>palabra resaltada</b> o de <b>una palabra cada vez</b>. Corrige el texto en el cuadro y arrástralos arriba o abajo si tapan algo.</li>
<li>Pulsa <b>Ver</b> para revisar lo que estás marcando. Si no estás marcando nada reproduce todos los tramos seguidos.</li>
<li>Pulsa <b>Grabar</b>. El MP4 aparece en Descargas.</li></ol>
<h2>Conviene saber</h2>
<ul><li>No graba la pantalla: no se cuelan avisos ni otros sonidos.</li>
<li>El tamaño al que lo ves da igual. Cuenta la calidad elegida en el engranaje (hasta 1080p).</li>
<li>Puedes silenciar el vídeo o cambiar de pestaña mientras graba. Si el navegador se salta alguna imagen se añade al final.</li>
<li>Mientras graba no muevas el vídeo a otro punto ni cierres su pestaña.</li>
<li><b>Copiar enlace</b> te da el enlace al momento exacto para citar la fuente (en YouTube).</li>
<li>Los subtítulos salen en el idioma que elijas en el reproductor de YouTube, también con traducción automática.</li>
<li>Recuerda el formato y el estilo de subtítulos para la próxima vez.</li>
<li>Un minuto de vídeo tarda más o menos un minuto.</li>
<li>No funciona con vídeos protegidos como los de Netflix.</li>
<li>Respeta los derechos de cada vídeo y las condiciones de cada web.</li></ul>
<h2>Para actualizarlo</h2>
<p>El marcador no se actualiza solo. Para tener la última versión bórralo y vuelve a arrastrar el botón de esta página.</p>
<h2>Si no puedes arrastrarlo</h2>
<p>Copia el código, crea un marcador nuevo y pégalo en el campo de la dirección.</p></div>
<p><button id="copy" type="button"><span data-l="en">Copy the code</span><span data-l="es">Copiar el código</span></button> <span id="ok" class="s" role="status"></span></p>
<script>
const root=document.documentElement,link=document.getElementById('m'),ok=document.getElementById('ok');
const use=l=>{root.lang=l;ok.textContent=''};
use(/^es\\b/i.test(navigator.language||'')?'es':'en');
document.getElementById('lang').onclick=()=>use(root.lang==='es'?'en':'es');
link.onclick=e=>{e.preventDefault();ok.textContent='';alertText()};
const alertText=()=>{ok.textContent=root.lang==='es'?'Arrástralo a la barra de marcadores en vez de pulsarlo.':'Drag it to the bookmarks bar instead of clicking it.'};
document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(link.getAttribute('href'));ok.textContent=root.lang==='es'?'Copiado.':'Copied.'}catch(e){ok.textContent=root.lang==='es'?'No se ha podido copiar.':'Could not copy.'}};
</script>
</main></body></html>
'''
open('index.html', 'w', encoding='utf-8').write(page.replace('~~', logo.replace('<svg', '<svg aria-hidden="true"')).replace('%%', SITE).replace('@@', html.escape(code, quote=True)))
print('bookmarklet:', len(code), 'characters')
