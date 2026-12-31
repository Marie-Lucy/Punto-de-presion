// Registers the offline copy and tells the helper whether it is ready (bilingual ES/EN).
import { COPY, detectLang } from "./i18n.js";

const box = document.getElementById("offline");
let statusKey = "";

function renderStatus() {
  if (!box) return;
  const lang = detectLang();
  box.textContent = statusKey ? (COPY[lang]?.offline?.[statusKey] || "") : "";
}
const setStatus = (key) => { statusKey = key; renderStatus(); };

document.addEventListener("langchange", renderStatus);

async function saved() {
  const files = ["index.html", "camera.html", "vendor/pose_landmarker_lite.task", "vendor/wasm/vision_wasm_internal.wasm"];
  return (await Promise.all(files.map((f) => caches.match(f)))).every(Boolean);
}

async function setUp() {
  if (!("serviceWorker" in navigator)) return setStatus("unsupported");
  const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  if (reg.waiting && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    reg.waiting.postMessage("activate");
    return;
  }
  if (await saved()) return setStatus("ready");

  const worker = reg.installing || reg.waiting;
  if (!worker) {
    // Active SW exists but cache was evicted: trigger update check or report failed instead of hanging forever.
    reg.update().catch(() => {});
    return setStatus("failed");
  }

  setStatus("saving");
  const check = async () => {
    if (await saved()) setStatus("ready");
    else if (worker.state === "redundant") setStatus("failed");
  };
  worker.addEventListener("statechange", check);
  await check();
  navigator.storage?.persist?.().catch(() => {});
}

setUp().catch(async () => {
  setStatus((await saved().catch(() => false)) ? "ready" : "failed");
});
