// Registers the offline copy and tells the helper whether it is ready.
const box = document.getElementById("offline");
const say = (text) => { box.textContent = text; };

async function saved() {
  const files = ["index.html", "camera.html", "vendor/pose_landmarker_lite.task", "vendor/wasm/vision_wasm_internal.wasm"];
  return (await Promise.all(files.map((f) => caches.match(f)))).every(Boolean);
}

async function setUp() {
  if (!("serviceWorker" in navigator)) return say("This browser cannot save the app. It needs internet to open.");
  const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  // A newer version was saved earlier: switch to it now, before a visit begins.
  if (reg.waiting && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    reg.waiting.postMessage("activate");
    return;
  }
  if (await saved()) return say("Ready to use without internet.");
  say("Saving the app for use without internet (about 20 MB). Keep this page open.");
  const worker = reg.installing || reg.waiting || reg.active;
  const check = async () => {
    if (await saved()) say("Ready to use without internet.");
    else if (worker.state === "redundant") say("Not saved for use without internet yet. Connect and reload this page to try again.");
  };
  worker.addEventListener("statechange", check);
  await check();
  navigator.storage?.persist?.().catch(() => {});
}
setUp().catch(async () => {
  say((await saved().catch(() => false)) ? "Ready to use without internet." : "Not saved for use without internet yet. Connect and reload this page to try again.");
});
