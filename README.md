# cutmark

Mark and cut parts of a web video to MP4 from a bookmark. No install, no upload, no watermark: everything runs in your browser.

![The cutmark panel with three clips and a vertical frame over the video](screenshot.png)

## Install

1. Open the install page in Chrome or Edge on a computer. The link is in the **About** section of this page. You can also download `index.html` and open it.
2. Drag the red button to your bookmarks bar.

## Use

1. Open the video and click the bookmark.
2. Click **Start here** and **End here** while you watch, or type the times. The **−** and **+** buttons move them by a tenth of a second.
3. To join several parts, click **Add clip** after each one. Drag them to change the order or click one to edit it.
4. For Shorts, Reels or TikTok choose **Vertical** or **Square** and drag the frame over the video. Each clip keeps its own position.
5. Click **Record**. The MP4 lands in your Downloads folder.

**Copy source link** gives you a link to the exact moment of the original (on YouTube).

The panel is in English, or in Spanish if your browser is in Spanish.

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
- It does not work with DRM-protected videos or on sites that block capture.
- Chrome and Edge only. Sites change, so it may break at any time.

## Use it responsibly

Respect the rights of each video and the terms of each site. It is meant for short clips, not for copying whole videos or publishing other people's work without permission or a legal basis such as quotation or fair use.

This project is not affiliated with YouTube or Google.

## Development

Edit `cutmark.js` and run `python3 build.py` to rebuild `index.html`. There are no dependencies.

## Credits

The original idea comes from [trapple/yt-clip](https://github.com/trapple/yt-clip), also under the MIT license.

## License

MIT
