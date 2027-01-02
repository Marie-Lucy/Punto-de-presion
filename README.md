# Punto de Presión

A bilingual (**ES / EN**), **100% offline** progressive web app that helps rural and underserved communities measure blood pressure accurately at a shared point — with on-device computer vision (MediaPipe Pose), an interactive **ARMS Trial (JAMA 2024)** simulator, a **Community Point Hub**, and a **clinic-ready sheet with an offline QR code**.

Open live at https://marie-lucy.github.io/Punto-de-presion/ or tap **Demo** in the header to walk through the entire visit in seconds without a monitor.

---

## Why it matters
In rural areas where a shared cuff or community monitor is the only accessible screening option, small technique errors — especially an unsupported arm — inflate systolic readings by **+3.9 to +6.5 mmHg** on average ([ARMS Trial, *JAMA Internal Medicine* 2024](https://doi.org/10.1001/jamainternmed.2024.5213)). That error alone pushes borderline patients into false hypertension diagnoses and unnecessary medication.

## Key Features
- **Clean, clinical bilingual UI (`ES` / `EN`)** with one-tap **Sun Mode** (high contrast for outdoor use) and **Demo mode** for fast judging and training.
- **5-Step Guided Protocol (AHA / CDC)**:
  1. Equipment & cuff-size safety check (blocks faulty monitors with date/reason; allows switching cuffs without blocking the device).
  2. 5-minute quiet rest with circular countdown ring, wake-lock support, and embedded ARMS learning simulator.
  3. & 4. Posture confirmation (arm at heart level, back supported, feet flat) with **built-in on-device AI Camera arm-height check** (`MediaPipe Pose Landmarker`, calibrated drop limit `≤ 0.28`), followed by two readings 1 minute apart.
  5. **Clinic-Ready Sheet** with confirmed posture badges, printable layout, **zero-dependency offline SVG QR code** for instant clinic intake, **one-tap Share (WhatsApp / SMS)** via Web Share API (with clipboard fallback), and permanent local wipe on finish.
- **Interactive ARMS Trial Simulator**: Slide a reference systolic/diastolic reading and compare *On the table*, *On the lap*, and *Hanging* to see threshold crossings (`130` / `140 mmHg`) in real time.
- **100% Offline Community Health Guide & Stacked Error Calculator**: Built-in bilingual educational reference featuring an interactive **cumulative error calculator** (combine any of the 7 AHA/CDC/ARMS errors to see compound systolic bias live), SYS/DIA plain-language guide, AHA educational reference table, Myth vs. Fact accordions, and a 4-step Community Point deployment playbook — all working in airplane mode.
- **Community Point Panel & 1-Page Printable Wall Poster (QR)**: Shows live monitor operational status plus **anonymous** quality counters (**0 bytes** of personal health data stored), a **customizable 1-page printable wall poster** with illustrated posture rules, 911 warning signs, and an offline QR code to tape next to the shared monitor, plus blank paper backup sheets.
- **Zero-Network Privacy & Offline Reliability**: Strict `Content-Security-Policy` blocks all external requests (including MediaPipe telemetry). All code, MediaPipe WASM/model (~20 MB), fonts, illustrations, QR encoder, and voice prompts run 100% on-device (verified by **19 automated unit tests**).

## Visual Design
Fresh green, cream cards, lime primary actions and lilac accents. Large titles use Bodoni Moda; everything people must read uses Hanken Grotesk. Both fonts are bundled in `fonts/` (SIL Open Font License) so they work offline. Cloud-forest pictures (`img/deco-*.webp`) move gently and stop when the phone asks for reduced motion. The illustrations (`img/arm-*`, `img/step-*`, `img/thumb-*`) have no background, so they sit on the app colors; see the `ART` list in `visit.js`. Behind them, `img/mist-*` are pale, grainy versions of the same plants.

## Camera Benchmark (`camera.html`)
`camera.html` provides a 20-trial shuffled validation protocol (10 heart-level vs. 10 low-arm trials) with CSV export to calibrate the arm-drop threshold on real low-end Android phones.

## Development & Tests
Zero runtime dependencies and no build step required:
```bash
python3 -m http.server 8000
node --test
```
After editing any precached file, refresh the Service Worker hashes:
```bash
node build-sw.mjs
```

## Clinical Sources
- [ARMS Trial, *JAMA Internal Medicine* (2024)](https://doi.org/10.1001/jamainternmed.2024.5213)
- [American Heart Association — When to call 911](https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/when-to-call-911-for-high-blood-pressure)
- [CDC — Measuring Your Blood Pressure](https://www.cdc.gov/high-blood-pressure/measure/index.html)
- MediaPipe Tasks Vision 1.5.0 & Pose Landmarker Lite (Apache 2.0, `vendor/LICENSE`).
