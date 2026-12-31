import { detector, engine, loadDetector, openCamera, draw, cameraError } from "./pose.js";
import { analyze, summarize, createPlan, score, median, LIMITS } from "./rule.js";
import { detectLang, saveLang } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("overlay");

const TEXT = {
  es: {
    back: "‹ Visita",
    langToggle: "EN",
    eyebrow: "Benchmark de Visión IA en el dispositivo",
    heading: "Prueba de cámara (20 ensayos)",
    lead: "Mide con qué precisión este teléfono distingue un brazo apoyado al nivel del corazón de un brazo bajo usando MediaPipe Pose sin internet.",
    before: "Antes de empezar",
    steps: [
      "Sienta a la persona junto a una mesa, con la espalda apoyada.",
      "Coloca el teléfono de costado, frente al brazo que descansa en la mesa.",
      "Mantén el teléfono vertical y quieto para ver hombro, codo y cadera.",
      "Una segunda persona maneja el teléfono y confirma los 20 ensayos aleatorios.",
    ],
    privacy: "El video se procesa 100% en este teléfono y nunca se guarda ni se envía. Este benchmark técnico no mide presión arterial ni da consejos médicos.",
    open: "Abrir cámara",
    begin: "Iniciar los 20 ensayos",
    ready: "La persona está en posición",
    switchCam: "Cambiar cámara",
    cancel: "Cancelar prueba",
    copy: "Copiar resultados (CSV)",
    copied: "¡Copiado!",
    again: "Hacer otra prueba",
    thPos: "Posición real",
    thApp: "La app dijo",
    thDrop: "Desnivel",
    resultsNote: "Esta es una prueba técnica con 20 ensayos. No es una validación médica.",
    opening: "Abriendo cámara…",
    loading: "Cargando modelo…",
    loadingDetail: "La primera visita descarga unos 20 MB.",
    hold: "Quédate quieto…",
    measuringIn: (s) => `Midiendo en ${s} s`,
    measuring: "Midiendo…",
    trialOf: (n) => `Ensayo ${n} de 20`,
    drop: (d) => `Desnivel: ${d.toFixed(2)} (límite ≤ ${LIMITS.low})`,
    pose: { table: "Brazo en la mesa al nivel del corazón", lap: "Mano en el regazo", hanging: "Brazo colgando al costado" },
    msg: { good: "Bien", low: "Sube el brazo", high: "Baja el brazo", unclear: "No se ve claro" },
    reason: {
      person: "No se detecta persona.", hidden: "No se ve bien hombro, codo o cadera.",
      outside: "Aléjate: el cuerpo sale del cuadro.", far: "Acerca un poco el teléfono.", sideways: "Coloca el teléfono de perfil.",
    },
    titleRes: (c, t) => `${c} de ${t} correctos`,
    summaryRes: (s, ms, eng) => `${s.passed ? "Superó la meta de 16: apto para continuar con cámara." : "Debajo de 16: revisa los datos antes de decidir."} Brazo bien: ${s.goodArm}/10. Brazo bajo: ${s.lowArm}/10. Sin claridad: ${s.unclear}. Tiempo por imagen: ${ms} ms (${eng}).`,
  },
  en: {
    back: "‹ Visit",
    langToggle: "ES",
    eyebrow: "On-device Computer Vision Benchmark",
    heading: "Camera test (20 trials)",
    lead: "Measures how accurately this phone distinguishes a heart-level supported arm from a low arm using offline MediaPipe Pose.",
    before: "Before you start",
    steps: [
      "Seat the person next to a table, with their back supported.",
      "Place the phone to the person’s side, facing the arm that rests on the table.",
      "Keep the phone upright and still so the shoulder, elbow, and hip stay in frame.",
      "A second person operates the phone and confirms each of the 20 shuffled trials.",
    ],
    privacy: "Video is processed 100% on this phone and never saved or sent. This technical benchmark does not measure blood pressure or provide medical advice.",
    open: "Open camera",
    begin: "Start the 20 trials",
    ready: "The person is in position",
    switchCam: "Switch camera",
    cancel: "Cancel the test",
    copy: "Copy results (CSV)",
    copied: "Copied!",
    again: "Run another test",
    thPos: "Actual position",
    thApp: "App said",
    thDrop: "Drop",
    resultsNote: "This is a technical benchmark with 20 trials. It is not a medical validation.",
    opening: "Opening camera…",
    loading: "Loading model…",
    loadingDetail: "First visit downloads about 20 MB.",
    hold: "Hold still…",
    measuringIn: (s) => `Measuring in ${s}s`,
    measuring: "Measuring…",
    trialOf: (n) => `Trial ${n} of 20`,
    drop: (d) => `Arm drop: ${d.toFixed(2)} (limit ≤ ${LIMITS.low})`,
    pose: { table: "Arm resting on the table, at heart level", lap: "Hand on the lap", hanging: "Arm hanging at the side" },
    msg: { good: "Good", low: "Raise your arm", high: "Lower your arm", unclear: "I can’t see well" },
    reason: {
      person: "I can’t find a person.", hidden: "I can’t clearly see shoulder, elbow, or hip.",
      outside: "Move phone back: body is outside frame.", far: "Move the phone closer.", sideways: "Place phone to the person’s side.",
    },
    titleRes: (c, t) => `${c} of ${t} correct`,
    summaryRes: (s, ms, eng) => `${s.passed ? "Reached the target of 16: continue with the camera." : "Below 16: review the data before deciding."} Good arm: ${s.goodArm}/10. Low arm: ${s.lowArm}/10. Unclear: ${s.unclear}. Time per frame: ${ms} ms (${eng}).`,
  },
};

let lang = detectLang();
const c = () => TEXT[lang];

function applyLang() {
  const t = c();
  document.documentElement.lang = lang;
  $("back-link").textContent = t.back;
  $("lang-btn").textContent = t.langToggle;
  $("eyebrow").textContent = t.eyebrow;
  $("heading").textContent = t.heading;
  $("lead").textContent = t.lead;
  $("before-title").textContent = t.before;
  $("steps-list").replaceChildren(...t.steps.map((s) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = s;
    li.append(span);
    return li;
  }));
  $("privacy-note").textContent = t.privacy;
  $("open").textContent = t.open;
  $("begin").textContent = t.begin;
  $("ready").textContent = t.ready;
  $("switch").textContent = t.switchCam;
  $("cancel").textContent = t.cancel;
  $("copy").textContent = t.copy;
  $("again").textContent = t.again;
  $("th-pos").textContent = t.thPos;
  $("th-app").textContent = t.thApp;
  $("th-drop").textContent = t.thDrop;
  $("results-note").textContent = t.resultsNote;
}

$("lang-btn").onclick = () => {
  lang = lang === "es" ? "en" : "es";
  saveLang(lang);
  document.dispatchEvent(new CustomEvent("langchange", { detail: lang }));
  applyLang();
};
applyLang();

const SETTLE_MS = 3000, MEASURE_MS = 2500;
let frontCamera = false, lastTime = -1, timings = [];
let run = null;
let busy = false;
let rafId = 0;

function show(text, state = "", detail = "") {
  if ($("message").textContent !== text) $("message").textContent = text;
  $("message").dataset.state = state;
  $("detail").textContent = detail;
}

function goTo(id) {
  for (const s of ["start", "camera", "results"]) $(s).hidden = s !== id;
  if (id !== "camera" && rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

async function start() {
  if (busy) return;
  busy = true;
  goTo("camera");
  $("begin").disabled = true;
  try {
    show(c().opening);
    await openCamera(video, frontCamera);
    show(c().loading, "", c().loadingDetail);
    await loadDetector();
    $("begin").disabled = false;
    if (!rafId) rafId = requestAnimationFrame(loop);
  } catch (e) {
    show(cameraError(e), "", `${e.name || ""} ${e.message || e}`);
  } finally { busy = false; }
}

function loop() {
  if ($("camera").hidden) { rafId = 0; return; }
  rafId = requestAnimationFrame(loop);
  if (busy || video.readyState < 2 || !video.videoWidth) return;
  if (run) advance();
  if ($("camera").hidden || video.currentTime === lastTime) return;
  lastTime = video.currentTime;
  const t0 = performance.now();
  let points;
  try { points = detector.detectForVideo(video, t0).landmarks[0]; }
  catch (e) { show("Detection failed", "", String(e.message || e)); return; }
  timings.push(performance.now() - t0);
  if (timings.length > 600) timings.shift();
  const result = analyze(points, video.videoWidth, video.videoHeight);
  draw(canvas, video, points, result);
  if (!run) show(c().msg[result.state], result.state, result.reason ? c().reason[result.reason] : c().drop(result.drop));
  else if (run.phase === "measuring") run.frames.push(result);
}

function askForPose() {
  const n = run.trials.length;
  run.phase = "waiting";
  $("ready").hidden = false;
  show(c().pose[run.plan[n]], "", c().trialOf(n + 1));
}

function advance() {
  const elapsed = performance.now() - run.since;
  if (run.phase === "settling") {
    show(c().hold, "", c().measuringIn(Math.max(1, Math.ceil((SETTLE_MS - elapsed) / 1000))));
    if (elapsed >= SETTLE_MS) Object.assign(run, { phase: "measuring", since: performance.now(), frames: [] });
  } else if (run.phase === "measuring") {
    show(c().measuring);
    if (elapsed >= MEASURE_MS && (run.frames.length >= 3 || elapsed > 10000)) {
      const { state, drop } = summarize(run.frames);
      run.trials.push({ pose: run.plan[run.trials.length], state, drop, frames: run.frames.length });
      if (run.trials.length === run.plan.length) finish(); else askForPose();
    }
  }
}

function leaveRun() {
  run = null;
  $("ready").hidden = $("cancel").hidden = true;
  $("begin").hidden = $("switch").hidden = false;
}

function finish() {
  const { trials } = run, s = score(trials), ms = Math.round(median(timings) ?? 0);
  leaveRun();
  video.srcObject?.getTracks().forEach((t) => t.stop());
  $("title").textContent = c().titleRes(s.correct, s.total);
  $("summary").textContent = c().summaryRes(s, ms, engine);
  const rows = trials.map((t, n) => [n + 1, t.pose, c().msg[t.state], t.drop === null ? "-" : t.drop.toFixed(3)]);
  $("rows").replaceChildren(...rows.map((r) => {
    const tr = document.createElement("tr");
    tr.append(...r.map((v) => Object.assign(document.createElement("td"), { textContent: v })));
    return tr;
  }));
  $("text").value = [
    `Correct: ${s.correct}/${s.total} | good arm ${s.goodArm}/10 | low arm ${s.lowArm}/10 | unclear ${s.unclear}`,
    `Time per image: ${ms} ms | engine: ${engine} | video: ${video.videoWidth}x${video.videoHeight} | low limit: ${LIMITS.low}`,
    `Browser: ${navigator.userAgent}`,
    "trial,position,app,drop,frames", ...rows.map((r, n) => [...r, trials[n].frames].join(",")),
  ].join("\n");
  $("text").hidden = true;
  $("copy").textContent = c().copy;
  goTo("results");
}

$("open").onclick = start;
$("again").onclick = start;
$("switch").onclick = () => { if (!busy) { frontCamera = !frontCamera; start(); } };
$("begin").onclick = () => {
  run = { plan: createPlan(), trials: [], frames: [], phase: "waiting", since: 0 };
  timings = [];
  $("begin").hidden = $("switch").hidden = true;
  $("cancel").hidden = false;
  askForPose();
};
$("ready").onclick = () => { $("ready").hidden = true; run.phase = "settling"; run.since = performance.now(); };
$("cancel").onclick = leaveRun;
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText($("text").value); $("copy").textContent = c().copied; }
  catch { $("text").hidden = false; $("text").select(); }
};
