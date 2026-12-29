<img src="logo.svg" width="72" alt="">

# cutmark

Mark and cut parts of a web video to MP4 from a bookmark, vertical and with subtitles if you want. No install, no upload, no watermark: everything runs in your browser.

![cutmark open on YouTube: a vertical frame on the person speaking, subtitles with the current word highlighted and three clips ready to record](screenshot.png)

## Install

1. Open **[petopello.github.io/cutmark](https://petopello.github.io/cutmark/)** in Chrome or Edge on a computer.
2. Drag the **cutmark** button to your bookmarks bar.

## Use

1. Open the video and click the bookmark.
2. Click **Start here** and **End here** while you watch, or type the times. The **−** and **+** buttons move them by a tenth of a second.
3. To join several parts, click **Add clip** after each one. Drag them to change the order or click one to edit it.
4. For Shorts, Reels or TikTok choose **Vertical** or **Square** and drag the frame over the video. Each clip keeps its own position.
5. To burn in the subtitles choose **Plain subtitles**, **Highlighted word** or **One word at a time**. The text of the clip appears in a box: correct it there and the timing adjusts itself. Drag the subtitles up or down on the video if they cover something.
6. Click **Preview** to check the part you are marking. With nothing being marked it plays all the clips one after another.
7. Click **Record**. The MP4 lands in your Downloads folder.

**Copy source link** gives you a link to the exact moment of the original (on YouTube).

The format and the style of the subtitles are remembered for the next time. The panel is in English, or in Spanish if your browser is in Spanish.

## Update

The bookmark does not update itself. To get the latest version delete it and drag the button again from the [install page](https://petopello.github.io/cutmark/).

## How it works

It does not record your screen. It reads every frame from the player with its exact timestamp and every audio sample, encodes them in the browser with WebCodecs (H.264 and AAC) and builds the MP4 on your computer.

- Notifications and sounds from other programs never get in.
- The size of the player does not matter. The quality set in the player does.
- You can mute the video or switch tabs while it records.
- It keeps the original frame rate. Browsers skip frames when they are busy or the tab is hidden: those frames are fetched one by one at the end. If any still cannot be read, it tells you.

## Limits

- One minute of video takes about one minute.
- The maximum quality is 1080p. Vertical clips are 1080×1920, taken from the 1440p version if there is one.
- If an ad starts, the recording is cancelled.
- Subtitles come from the YouTube player, in the language chosen there (automatic translation included). The time of each word is exact with automatic subtitles and approximate with the others, which only have the time of each phrase. In English and Spanish automatic subtitles the "uh" and "eh" are left out.
- It does not work with DRM-protected videos or on sites that block capture.
- Chrome and Edge only. Sites change, so it may break at any time.

## Use it responsibly

Respect the rights of each video and the terms of each site. It is meant for short clips, not for copying whole videos or publishing other people's work without permission or a legal basis such as quotation or fair use.

This project is not affiliated with YouTube or Google.

## Development

Edit `cutmark.js` and run `python3 build.py` to rebuild `index.html`. There are no dependencies.

## Credits

The original idea comes from [trapple/yt-clip](https://github.com/trapple/yt-clip), also under the MIT license.

The screenshot shows *Tears of Steel*, (CC) Blender Foundation | [mango.blender.org](https://mango.blender.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

## License

MIT
