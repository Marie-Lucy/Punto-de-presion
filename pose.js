// Camera and body detection shared by the camera test and the guided visit.
import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { LIMITS } from "./rule.js";

export const MESSAGE = { good: "Good", low: "Raise your arm", high: "Lower your arm", unclear: "I can’t see well" };
export const REASON = {
  person: "I can’t find a person.", hidden: "I can’t clearly see the shoulder, elbow or hip.",
  outside: "Move the phone back: the body is outside the picture.", far: "Move the phone closer.",
  sideways: "Place the phone to the person’s side.",
};
const CAMERA_ERROR = {
  NotAllowedError: "Camera permission is needed", NotFoundError: "No camera found",
  NotReadableError: "Another app is using the camera", NeedsHttps: "Open this page with https",
};
export const cameraError = (e) => CAMERA_ERROR[e.name] || "This browser could not start the camera";
export let detector, engine = "";

export async function loadDetector() {
  if (detector) return;
  const files = await FilesetResolver.forVisionTasks(new URL("vendor/wasm", document.baseURI).href);
  const create = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "vendor/pose_landmarker_lite.task", delegate },
    runningMode: "VIDEO", numPoses: 1,
  });
  try { detector = await create("GPU"); engine = "GPU"; }
  catch { detector = await create("CPU"); engine = "CPU"; }
}

export async function openCamera(video, front) {
  if (!navigator.mediaDevices) throw new DOMException("", "NeedsHttps");
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: front ? "user" : "environment", width: { ideal: 640 }, height: { ideal: 480 } },
  });
  await video.play();
}

export function draw(canvas, video, points, result) {
  const ctx = canvas.getContext("2d");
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
  ctx.strokeStyle = "#ffc72c"; ctx.setLineDash([12, 12]);
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); ctx.setLineDash([]);
  const [ex, ey] = p(elbow);
  ctx.fillStyle = "#ffc72c"; ctx.beginPath();
  ctx.arc((sx + ex) / 2, (sy + ey) / 2, ctx.lineWidth * 2, 0, 7); ctx.fill();
}
