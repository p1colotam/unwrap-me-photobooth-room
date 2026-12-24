# unwrap me — photobooth room edition

Cloned from https://unwrap-me-by-stella-zhu.netlify.app/ (by Stella Zhu)
on 22 Dec 2026. These are all the static files the browser downloads when
opening the page: HTML, CSS, 21 JavaScript modules in `src/` (not bundled
or minified, readable and editable as-is), MediaPipe in `vendor/`, the two
hand/face landmark models in `models/`, and the favicon + OG image in
`assets/`.

## Run it locally

The page uses ES modules, WebAssembly and the camera, so **do not open
`index.html` directly** (file://). Run the bundled server in this folder:

```bash
cd unwrap-me-photobooth-room
python serve.py
```

(On Windows you can also double-click `run.bat`.)

Then open http://localhost:8000 and click "turn on camera"; the browser
will ask for camera permission (the microphone is used to blow the tissue
away). The camera only works on `localhost` or HTTPS.

Windows note: `python -m http.server` serves the original MediaPipe bundle
(`vision_bundle.mjs`) with a `text/plain` Content-Type, Chrome blocks that
module, and the whole app never runs — only the plain dotted-cream
background shows, with no wrapping paper or bow, and the "turn on camera"
button does nothing. This clone renames that file to
`vendor/mediapipe/vision_bundle.js` to avoid the problem, and `serve.py`
forces the correct MIME types for `.js`/`.wasm`. After switching servers
or renaming files, hard-reload with `Ctrl+Shift+R` to drop the old cache.

No camera, or just testing? Open http://localhost:8000/?fake (a fake
camera — this mode deliberately never asks for camera permission). Other
parameters already in the code: `?nomic` (no microphone), `?debug`,
`?frame=tall` (9:16), `?font=hand|classic|serif|script`.

## Differences from the original on Netlify

1. Absolute paths (`/src/app.js`, `/models/...`) were made relative, so
   the clone runs from any sub-folder, not only a domain root.
2. Google Fonts were downloaded into `assets/fonts/` + `assets/fonts.css`
   so it runs offline with no CDN calls.
3. The author's usage-tracking script
   (`stella-demo-usage.netlify.app/t.js`) was removed from `index.html`.
   The MediaPipe library in `vendor/` is unchanged.
4. The `og:url` / `og:image` tags still point at the author's original
   page — change them if you deploy your own copy.
5. `vendor/mediapipe/vision_bundle.mjs` was renamed to `vision_bundle.js`
   (contents unchanged) because Python's server on Windows serves `.mjs`
   with the wrong MIME type and Chrome blocks the module. `serve.py` +
   `run.bat` are included to serve the correct MIME types locally.
6. Features added on request (22 Dec 2026), not in the original:
   - Unwrapping counts as done at 80% with the bow untied: once four
     fifths of the wrapping paper is gone AND the bow has been untied by
     hand (pinch its tail and pull — ripping the paper open does not
     count, the tied bow stays until you untie it) the ta-da fires and
     the peek strip follows, with any remaining paper, bubble wrap or
     tissue crumbling away. (The original waited until only 5% of the
     paper was left, with the bubbles popped and most of the tissue
     blown away.)
   - Hand sensitivity for tearing the paper was raised (lower MediaPipe
     hand-detection/presence/tracking confidences, pinch/bunch recognised
     at a wider fingertip gap, pointing/open-hand poses recognised with
     less-straight fingers, a slower flat-hand swipe already rips), but
     each gesture only removes a moderate patch: a fingertip tear line,
     a narrow flat-hand rip strip, a palm-sized pinch scrap, and pulling
     both hands apart tears one patch off instead of the whole sheet.
     The bow only unties to a proper fingertip pinch (thumb tip on a
     fingertip, closed) pulling its tail — a bunched handful, a loose
     pinch or a swipe cannot pull it.
   - When the present is fully unwrapped, the last (bottom) photo of the
     peek strip is no longer taken immediately: a 10-second countdown
     runs first (big numbers on screen, with a "shoot now" button), then
     the photo is taken, the strip prints, and it can be saved via
     photo → peek strip → save the strip.
   - A "photobooth" button on the dock, in three steps: 1) how many
     photos (1, 2, 3, 4 or 6), 2) a layout for that count (single,
     side by side / stacked pair, strip or row of 3, strip or grid of 4,
     grid or wide grid of 6 — like the black "may" templates), 3) one of
     8 decorative frame styles (classic cream, christmas red, nordic
     pine, candy pink, red gingham, pastel bubbles, party confetti, black
     film) with animated borders. Click "take N photos · 10s each": each
     photo is taken big and full-screen (the largest stage crop with the
     cell's shape, centred on your face) with its own 10-second
     countdown, while a mini preview of the layout in the corner shows
     the shots so far and which cell is next. Only when all shots are
     done are they shrunk into their cells and composed into the finished
     sheet, which can be saved as one PNG, retaken, or redone with
     another layout/frame. Choices are remembered.
   - A "gallery" button (on the dock and the start screen): every photo,
     peek strip, photobooth shot and video is stored automatically in
     one place (IndexedDB in this browser, on this device only). Open
     the gallery to tick items (or select all), download the selection —
     one file directly, several packed into a single zip — view any item
     big, or delete selected items. The dock button shows how many items
     are stored. Clearing the browser's site data empties the gallery.
   - A "room" button: photobooth rooms. The host creates a room and
     shares the 6-letter code or the invite link (?room=CODE); guests
     open the same page (their own local copy works too), turn on their
     camera and join with the code. The host picks one shared background
     for everyone (6 presets, or an uploaded photo) and a frame; guests
     see themselves live, cut out onto that background, in the preview.
     When the host presses "shoot", everyone gets the same 10-second
     countdown to pose full-body; at zero each browser cuts its own
     person out with MediaPipe selfie segmentation
     (models/selfie_segmenter.tflite, low mask threshold + dilation +
     feathering so hair, hands and the whole body stay in) and sends the
     cut-out peer-to-peer to the host, who composes everyone side by side
     onto the shared background (1920x1080), shows it, saves it to the
     gallery, and sends it back to every guest. Rooms connect through
     the public PeerJS broker (vendor/peerjs.min.js) only to introduce
     the browsers — photos travel directly between them, so an internet
     connection is needed for rooms, and a localhost invite link only
     opens on a machine running this same page (guests elsewhere can run
     their own copy and type the code, or use a hosted HTTPS copy).

Note: the dev helper `window.__uw.save()` in `src/app.js` POSTs to
`/__shot`, which only works with the author's dev server; it does not
affect normal play.

## Layout

```
index.html          the page
styles.css          the UI
src/app.js          main logic: camera + MediaPipe + effects
src/render.js       WebGL renderer
src/paper.js        wrapping paper, tearing
src/ribbon.js       bow and ribbon bands
src/bow3d.js        3D-look bow/ribbon drawing on canvas
src/prints.js       paper prints (candy, gingerbread, gingham...)
src/fx.js           paper scraps, bubble wrap
src/bubbles.js      tissue / bubbles blown away
src/stickers.js     stickers
src/puffy.js        the puffy sticker sheet
src/booth.js        peek strip (the 4 photos taken while unwrapping)
src/photobooth.js   decorative photobooth frames + framed photo capture
src/gallery.js      gallery storage (IndexedDB) + zip download
src/room.js         photobooth rooms: PeerJS, shared backgrounds, person cut-out, group compose
src/hands.js        hand gesture recognition
src/synth.js        synthetic hand for ?fake mode
src/fakecam.js      fake camera
src/audio.js        synthesized sound + blow detection
src/music.js        background music player (assets/music.mp3, 20 min, looped)
src/recorder.js     video recording
src/fonts.js        font set picker (?font=)
vendor/mediapipe/   MediaPipe Tasks Vision library + WASM
models/             hand_landmarker.task, face_landmarker.task
assets/             favicon.svg, og.jpg, fonts.css + fonts/
```

All imagery and sound effects are drawn/synthesized in code (canvas +
WebAudio); the one recorded file is the background music, assets/music.mp3.

## Deployed copy (GitHub Pages)

This repository is the deployed copy: the large binary assets (MediaPipe
WASM, hand/face/selfie-segmentation models, fonts) load from their official
CDNs (jsDelivr, Google storage, Google Fonts) instead of being committed,
so the repo stays small and text-only. Everything else — including the
photobooth rooms, which connect peer-to-peer through the PeerJS broker —
works the same. GitHub Pages deploys from the `main` branch root.
