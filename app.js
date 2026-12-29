import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { analyze, summarize, createPlan, score, median, LIMITS } from "./rule.js";

const $ = (id) => document.getElementById(id);
const video = $("video"), canvas = $("overlay"), ctx = canvas.getContext("2d");
const MESSAGE = { good: "Good", low: "Raise your arm", high: "Lower your arm", unclear: "I can’t see well" };
const REASON = {
  person: "I can’t find a person.", hidden: "I can’t clearly see the shoulder, elbow or hip.",
  outside: "Move the phone back: the body is outside the picture.", far: "Move the phone closer.",
  sideways: "Place the phone to the person’s side.",
};
const POSE = {
  table: "Arm resting on the table, at heart level",
  lap: "Hand on the lap", hanging: "Arm hanging at the side",
};
const SETTLE_MS = 3000, MEASURE_MS = 2500;
let detector, engine = "", frontCamera = false, stream, lastTime = -1, timings = [];
let run = null; // { plan, trials, phase: "waiting"|"settling"|"measuring", since, frames }
let busy = false;

function show(text, state = "", detail = "") {
  if ($("message").textContent !== text) $("message").textContent = text;
  $("message").dataset.state = state;
  $("detail").textContent = detail;
}
function goTo(id) {
  for (const s of ["start", "camera", "results"]) $(s).hidden = s !== id;
}

async function loadDetector() {
  if (detector) return;
  const files = await FilesetResolver.forVisionTasks(new URL("vendor/wasm", document.baseURI).href);
  const create = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "vendor/pose_landmarker_lite.task", delegate },
    runningMode: "VIDEO", numPoses: 1,
  });
  try { detector = await create("GPU"); engine = "GPU"; }
  catch { detector = await create("CPU"); engine = "CPU"; }
}

async function openCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: frontCamera ? "user" : "environment", width: { ideal: 640 }, height: { ideal: 480 } },
  });
  video.srcObject = stream;
  await video.play();
}

async function start() {
  if (busy) return;
  busy = true;
  goTo("camera");
  $("begin").disabled = true;
  try {
    if (!navigator.mediaDevices) throw new DOMException("", "NeedsHttps");
    show("Opening the camera…");
    await openCamera();
    show("Loading…", "", "The first visit downloads about 20 MB.");
    const firstLoad = !detector;
    await loadDetector();
    $("begin").disabled = false;
    if (firstLoad) requestAnimationFrame(loop);
  } catch (e) {
    const text = {
      NotAllowedError: "Camera permission is needed", NotFoundError: "No camera found",
      NotReadableError: "Another app is using the camera", NeedsHttps: "Open this page with https",
    }[e.name] || "This browser could not start the test";
    show(text, "", `Details: ${e.name || ""} ${e.message || e}. Update Chrome and reload the page.`);
  } finally { busy = false; }
}

function draw(points, result) {
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  if (!result.side) return;
  const p = (i) => [points[i].x * canvas.width, points[i].y * canvas.height];
  const { shoulder, elbow, hip, wrist } = result.side;
  ctx.lineWidth = Math.max(4, canvas.width / 110); ctx.lineCap = "round";
  ctx.strokeStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(...p(hip)); ctx.lineTo(...p(shoulder)); ctx.lineTo(...p(elbow)); ctx.lineTo(...p(wrist)); ctx.stroke();
  // Guide line: below it, the app says "Raise your arm".
  const [sx, sy] = p(shoulder), [hx, hy] = p(hip);
  const y = sy + LIMITS.low * Math.hypot(hx - sx, hy - sy);
  ctx.strokeStyle = "#ffc233"; ctx.setLineDash([12, 12]);
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); ctx.setLineDash([]);
  const [ex, ey] = p(elbow);
  ctx.fillStyle = "#ffc233"; ctx.beginPath();
  ctx.arc((sx + ex) / 2, (sy + ey) / 2, ctx.lineWidth * 2, 0, 7); ctx.fill();
}

function loop() {
  requestAnimationFrame(loop);
  if ($("camera").hidden || busy || video.readyState < 2 || !video.videoWidth) return;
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
  draw(points, result);
  if (!run) show(MESSAGE[result.state], result.state, result.reason ? REASON[result.reason] : `Arm drop: ${result.drop.toFixed(2)}`);
  else if (run.phase === "measuring") run.frames.push(result);
}

function askForPose() {
  const n = run.trials.length;
  run.phase = "waiting";
  $("ready").hidden = false;
  show(POSE[run.plan[n]], "", `Trial ${n + 1} of 20`);
}

function advance() {
  const elapsed = performance.now() - run.since;
  if (run.phase === "settling") {
    show("Hold still…", "", `Measuring in ${Math.max(1, Math.ceil((SETTLE_MS - elapsed) / 1000))}`);
    if (elapsed >= SETTLE_MS) Object.assign(run, { phase: "measuring", since: performance.now(), frames: [] });
  } else if (run.phase === "measuring") {
    show("Measuring…");
    // A slow phone gets more time to collect 3 frames, up to 10 seconds.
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
  const { trials } = run, s = score(trials), ms = Math.round(median(timings));
  leaveRun();
  stream.getTracks().forEach((t) => t.stop());
  $("title").textContent = `${s.correct} of ${s.total} correct`;
  $("summary").textContent = `${s.passed ? "Reached the target of 16: continue with the camera." : "Below 16: review the data before deciding."} ` +
    `Good arm position: ${s.goodArm} of 10. Low arm: ${s.lowArm} of 10. Unclear: ${s.unclear}. Time per image: ${ms} ms (${engine}).`;
  const rows = trials.map((t, n) => [n + 1, t.pose, MESSAGE[t.state], t.drop === null ? "-" : t.drop.toFixed(3)]);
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
  $("copy").textContent = "Copy results";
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
  try { await navigator.clipboard.writeText($("text").value); $("copy").textContent = "Copied"; }
  catch { $("text").hidden = false; $("text").select(); }
};
