# Punto de Presión

A guide that helps rural neighbors measure blood pressure correctly at a shared point, without internet. Open it at https://marie-lucy.github.io/Punto-de-presion/, or try the [demo](https://marie-lucy.github.io/Punto-de-presion/?demo=1) without a monitor.

## Camera test
`camera.html` is a technical test of whether a phone can tell an arm supported at heart level from an arm that is too low. It does not measure blood pressure and is not a medical validation.

## How to run the test
1. Seat a consenting adult next to a table, with their back supported.
2. Place the phone to their side, upright and still, with the shoulder, elbow and hip visible.
3. Open `camera.html` over HTTPS, tap **Open camera**, then **Start the 20 trials**.
4. A second person confirms each position. Scores appear only at the end.
5. Tap **Copy results**.

The practical target to continue is 16 of 20. "I can't see well" counts as a miss.

## How it decides
It measures how far the middle of the upper arm sits below the shoulder, divided by torso length. Above 0.24 it says "Raise your arm". That number is provisional and will be tuned with real tests.

## Offline use
The first visit saves the whole app on the device (about 20 MB). Wait for "Ready to use without internet" before going offline. On Android, Chrome can also install it from **Add to Home screen**. If the browser's site data is deleted, the app must be saved again.

Updates download in the background and start the next time the app is opened. After changing a file, run `node build-sw.mjs`; a test fails if this is forgotten.

## Illustrations
The 3D pictures are original and modeled in code: see `art/scene.js`. To render them again, install `three` and `playwright` in a separate folder and run `node art/render.mjs <that folder> <output folder>`. The results are cropped and saved as WebP in `img/`.

## Glass effect
`glass.js` bends the live page behind each panel's edge with a browser filter. The idea comes from [liquid-glass-js](https://github.com/dashersw/liquid-glass-js) by Armagan Amcalar (MIT); this is a separate, lighter implementation. Safari shows frosted glass without the bend. Slow phones and the camera screen use plain panels so body detection keeps its speed.

## Voice
`audio/lines.json` holds the text and `audio/record.py` turns it into sound with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) and the Piper voice `en_US-ljspeech-high`, trained on the public domain LJ Speech recordings. It is a synthetic voice.

## Development
Nothing to install. On a computer, run `python3 -m http.server` and open `http://localhost:8000`. Tests: `node --test`.

## Privacy
Video is processed on the device; it is not saved or sent. MediaPipe tries to send usage logs to Google; the security policy in `index.html` blocks that and every other external connection.

## Third-party components
MediaPipe Tasks Vision 1.5.0 and the Pose Landmarker lite model, by Google (Apache 2.0, see `vendor/LICENSE`). All files are served from this project.

## Guided visit
The home page guides one full visit: equipment check, five-minute rest, two readings at least one minute apart, and a sheet for the clinic. Open `?demo=1` to try it without a monitor; timers last five seconds and the sheet is marked as sample data.

- The helper confirms the position. A camera hint is built but hidden until it is tested with real people; add `?camera=1` to try it. In a check with three drawings it told a correctly placed arm to rise, so its limit is not ready.
- Recorded English prompts read each step aloud and work offline. A button turns them off.
- "Why arm position matters" compares three arm positions with averages from the ARMS trial. It is a lesson, not a correction.
- It never labels a reading as high or low. A bad position only marks the reading "Repeat"; the number is never changed.
- Readings stay in memory and are cleared when the visit ends. The device stores only whether the monitor is marked "Do not use", with the date and reason, and the bright light and voice settings.
- The safety warning is based on American Heart Association guidance and still needs review by a health professional.

Sources: [ARMS trial, JAMA Internal Medicine 2024](https://doi.org/10.1001/jamainternmed.2024.5213), [AHA, when to call 911](https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/when-to-call-911-for-high-blood-pressure) and [CDC, measuring your blood pressure](https://www.cdc.gov/high-blood-pressure/measure/index.html).
