# Punto de Presión: camera test

A technical test of whether a phone can tell an arm supported at heart level from an arm that is too low. It does not measure blood pressure and is not a medical validation.

## How to run the test
1. Seat a consenting adult next to a table, with their back supported.
2. Place the phone to their side, upright and still, with the shoulder, elbow and hip visible.
3. Open the page over HTTPS, tap **Open camera**, then **Start the 20 trials**.
4. A second person confirms each position. Scores appear only at the end.
5. Tap **Copy results**.

The practical target to continue is 16 of 20. "I can't see well" counts as a miss.

## How it decides
It measures how far the middle of the upper arm sits below the shoulder, divided by torso length. Above 0.24 it says "Raise your arm". That number is provisional and will be tuned with real tests.

## Development
Nothing to install. On a computer, run `python3 -m http.server` and open `http://localhost:8000`. Tests: `node --test`.

## Privacy
Video is processed on the device; it is not saved or sent. MediaPipe tries to send usage logs to Google; the security policy in `index.html` blocks that and every other external connection.

## Third-party components
MediaPipe Tasks Vision 1.5.0 and the Pose Landmarker lite model, by Google (Apache 2.0, see `vendor/LICENSE`). All files are served from this project.
