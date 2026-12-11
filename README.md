# AutoSwipe

A Chrome extension that automatically advances to the next video when a YouTube Short, Instagram Reel, or TikTok ends.

## Features

- Separate on/off switch and settings for each platform
- Adjustable post-video delay (instant to 5 seconds)
- Optional active-tab-only mode
- Optional on-screen swipe confirmation
- Handles both normal `ended` events and looping videos
- Settings sync across Chrome profiles signed into the same browser account

## Install

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select this folder (`AutoSwipe Extension`).
5. Pin AutoSwipe from Chrome's Extensions menu for quick access.

## Use

1. Click the AutoSwipe toolbar icon.
2. Choose **Shorts**, **Reels**, or **TikTok**.
3. Turn on **Auto-swipe** and adjust the options.
4. Open the selected platform and play a video. AutoSwipe advances after it ends.

Each platform has its own independent switch, so enabling Shorts does not enable Reels or TikTok.

## Supported pages

- `youtube.com/shorts/*`
- `instagram.com/reels/*` and `instagram.com/reel/*`
- `tiktok.com/*`

If a platform was already open before installation, refresh that tab once so Chrome can load the content script.
