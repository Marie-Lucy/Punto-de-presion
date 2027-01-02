<p align="center">
  <a href="https://marie-lucy.github.io/Punto-de-presion/"><img src="docs/banner.webp" alt="Punto de Presión: a shared monitor, an old phone, and blood pressure measured right. Three phones show the app." width="100%"></a>
</p>

<h3 align="center">A phone guide that helps rural communities measure blood pressure correctly, even without internet.</h3>

<p align="center">
  <a href="https://marie-lucy.github.io/Punto-de-presion/"><b>Open the app</b></a> &nbsp;·&nbsp;
  <a href="https://marie-lucy.github.io/Punto-de-presion/?demo=1"><b>Try the demo</b></a> (no monitor needed)
</p>

<p align="center"><sub>Made in Veraguas, Panama, for HackTheCure 2026 · Healthcare Access & Equity · Disease Detection & Prevention</sub></p>

## The problem

In many rural communities the clinic is far away, and one shared monitor may be the closest option. But the way a person sits changes the number. In a [trial with 133 adults](https://doi.org/10.1001/jamainternmed.2024.5213), compared with an arm supported on a desk:

| Arm position | Top number | Bottom number |
|:--|:--:|:--:|
| Hand on the lap | **+3.9 mmHg** | **+4.0 mmHg** |
| Arm hanging | **+6.5 mmHg** | **+4.4 mmHg** |

Punto de Presión turns one arm monitor and one phone into a community point where a neighbor can help another neighbor get a more reliable reading.

## One visit, on one phone

<p align="center"><img src="docs/visit.gif" alt="Animation of a full visit: check the monitor, rest, check the posture, type two readings and take the sheet." width="300"></p>

<table>
  <tr>
    <td width="33%" align="center"><img src="docs/phone-equipment.webp" alt="Equipment check with four questions"><br><b>1. Check the monitor</b><br><sub>Cuff, battery, damage and last check. A faulty monitor is marked “Do not use”.</sub></td>
    <td width="33%" align="center"><img src="docs/phone-rest.webp" alt="Five-minute rest timer"><br><b>2. Rest</b><br><sub>Five quiet minutes. The timer moves on by itself.</sub></td>
    <td width="33%" align="center"><img src="docs/phone-position.webp" alt="Posture check"><br><b>3. Check the posture</b><br><sub>Arm, back and feet, with a way to fix each one.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/phone-measure.webp" alt="Typing the two numbers"><br><b>4. Measure twice</b><br><sub>Two readings, one minute apart, typed from the monitor.</sub></td>
    <td align="center"><img src="docs/phone-sheet.webp" alt="Blood pressure sheet with sample data"><br><b>5. Take the sheet</b><br><sub>Both readings, with the posture noted next to each one.</sub></td>
    <td align="center"><img src="docs/phone-qr.webp" alt="QR code with the visit summary"><br><b>Share it</b><br><sub>Print it, copy it, send it or scan the QR code.</sub></td>
  </tr>
</table>

<p align="center"><sub>Screens with the purple bar use demo mode: short timers and sample data.</sub></p>

## Made for the phone first

- **Works in airplane mode.** The first visit saves the whole app, about 20 MB.
- **One hand, big buttons.** The main action stays at the bottom, where the thumb is.
- **Sun mode** for reading outdoors.
- **Voice prompts** read the steps aloud. English uses recorded audio. Spanish uses the phone's own voice, so it depends on the voices installed.
- **Spanish and English**, with one tap.
- **Nothing to install.** It opens in the browser and can be added to the home screen.

<table>
  <tr>
    <td width="33%" align="center"><img src="docs/phone-es-home.webp" alt="Home screen in Spanish"><br><b>En español</b></td>
    <td width="33%" align="center"><img src="docs/phone-sun.webp" alt="Home screen in Sun mode"><br><b>Sun mode</b></td>
    <td width="33%" align="center"><img src="docs/phone-simulator.webp" alt="Arm position simulator"><br><b>Arm simulator</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/phone-calculator.webp" alt="Common errors calculator"><br><b>Common errors</b></td>
    <td align="center"><img src="docs/phone-hub.webp" alt="Community point panel"><br><b>Community panel</b></td>
    <td align="center"><img src="docs/phone-poster.webp" alt="Printable wall poster"><br><b>Wall poster with QR</b></td>
  </tr>
</table>

### Put it on your phone

1. Open **[marie-lucy.github.io/Punto-de-presion](https://marie-lucy.github.io/Punto-de-presion/)** with internet.
2. Wait until the bottom of the page says **“Ready offline”**.
3. In the browser menu, choose **Add to Home screen**.
4. Turn on airplane mode and open it again.

## Safe by design

| It does | It never does |
|:--|:--|
| Shows exactly what the monitor showed | Changes or corrects a number |
| Marks a reading “Repeat” if the posture was wrong | Gives a diagnosis or medicine advice |
| Erases the readings when the visit ends | Asks for a name or an account |
| Processes camera video on the phone | Saves or sends video |

The phone keeps only its settings, the monitor's status and anonymous counters, such as the number of visits. A security policy blocks connections to other servers.

**In an emergency, do not wait for a reading.** The home screen lists the warning signs and has a button to call 911.

## The camera check

On the posture screen, the phone can estimate whether the arm is too low. It finds the shoulder, elbow and hip with MediaPipe, on the device. It is a hint: the helper always decides.

[`camera.html`](https://marie-lucy.github.io/Punto-de-presion/camera.html) runs 20 shuffled trials to measure how often it is right. The current limit is a starting point and still has to be tuned with real people.

## Limits

- This is a prototype. It has not been clinically validated.
- The medical text still needs review by a health professional.
- It is for adults who are not pregnant.
- Good posture does not prove that a monitor is accurate.
- The simulator and the error calculator are teaching examples. The calculator adds separate averages, and real errors may not add up that way. Never use them to correct a reading.

<details>
<summary><b>For developers</b></summary>

<br>

Plain HTML, CSS and JavaScript. No server, no build step, nothing to install.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # run the tests
node build-sw.mjs             # run after changing any file the app uses
```

| File | What it does |
|:--|:--|
| `visit.js`, `flow.js` | Screens and rules of a visit |
| `i18n.js`, `guide.js` | Text in Spanish and English |
| `pose.js`, `rule.js` | Body detection and arm rule |
| `qr.js` | QR codes made on the phone |
| `sw.js`, `offline.js` | Offline use |
| `voice.js`, `audio/` | Voice prompts |

Pictures without a background are in `img/`; the `ART` list in `visit.js` chooses which one each screen uses. The pictures in this README are in `docs/`.

</details>

## Sources and credits

- Liu et al., [Arm Position and Blood Pressure Readings: The ARMS Crossover Randomized Clinical Trial](https://doi.org/10.1001/jamainternmed.2024.5213), *JAMA Internal Medicine*, 2024
- American Heart Association, [When to call 911](https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/when-to-call-911-for-high-blood-pressure)
- CDC, [Measuring your blood pressure](https://www.cdc.gov/high-blood-pressure/measure/index.html)
- [MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) Tasks Vision 1.5.0 and Pose Landmarker lite, by Google (Apache 2.0)
- Bodoni Moda and Hanken Grotesk fonts (SIL Open Font License, see `fonts/`)
- English voice: synthetic, made with the Piper voice `en_US-ljspeech-high` (see `audio/record.py`)
