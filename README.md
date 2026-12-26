# Emoji Mosaic Video

Rebuilds an image, GIF, video or webcam feed out of emoji. Runs fully in the browser.

## Run
Web Workers do not load from `file://`, so serve the folder: `python3 -m http.server` then open http://localhost:8000.

## Files
- `index.html` - page layout and controls
- `style.css` - styling (responsive). Dark theme shared with [Starblast Ship Studio](https://github.com/4330cfHelioChrome/starblast-ship-studio): square panels, thin borders, IBM Plex Sans (served from `vendor/fonts/`, SIL OFL).
- `favicon.svg` - tab icon (monochrome, matches the Ship Studio theme)
- `app.js` - palette building, frame capture, drawing, recording
- `worker.js` - Web Worker: nearest-emoji matching off the main thread (early-exit distance + quantized-color cache)

## Features
- Emoji palette (~1300 glyphs) built at load; each emoji is fingerprinted by the average color of its 4 quadrants
- Input: image, GIF, video file, webcam
- Controls: tile size, output width, pause/play
- Output: live canvas, PNG snapshot, MP4 recording (WebM fallback where MP4 is unsupported, e.g. Firefox)

## Performance
Matching runs in a Web Worker so the page stays responsive. Frames are skipped while the worker is busy. Static test image at 16px tiles: ~60 fps.

## Deploy
Pushing to `main` runs `.github/workflows/pages.yml`, which publishes the site to GitHub Pages (Settings > Pages > Source: GitHub Actions).
