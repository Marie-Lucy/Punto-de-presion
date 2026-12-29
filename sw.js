// Saves the whole app on the device so it works without internet.
// The two version lines are written by build-sw.mjs. Run it after changing any file listed here.
const APP_VERSION = "a41e43fa14b6";
const MODEL_VERSION = "07e66adcdfcb";

const APP_FILES = [
  "./", "index.html", "camera.html", "app.js", "rule.js", "pose.js", "voice.js",
  "visit.html", "moved.js", "visit.js", "flow.js", "brand.css",
  "offline.js", "glass.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "img/land-tall.webp", "img/land-wide.webp", "img/hero.webp", "img/hero-phone.webp", "img/ask-cuff.webp", "img/ask-battery.webp", "img/ask-damage.webp", "img/ask-checked.webp",
  "img/ask-arm.webp", "img/ask-back.webp", "img/ask-legs.webp",
  "img/lesson-table.webp", "img/lesson-lap.webp", "img/lesson-side.webp",
  "audio/cuff.mp3", "audio/battery.mp3", "audio/damage.mp3", "audio/checked.mp3", "audio/wrong-cuff.mp3",
  "audio/stopped.mp3", "audio/rest.mp3", "audio/resting.mp3", "audio/arm.mp3", "audio/back.mp3",
  "audio/legs.mp3", "audio/fix-arm.mp3", "audio/fix-back.mp3", "audio/fix-legs.mp3", "audio/measure.mp3",
  "audio/gap.mp3", "audio/sheet.mp3", "audio/camera.mp3", "audio/low.mp3", "audio/high.mp3",
  "audio/good.mp3", "audio/unclear.mp3",
  "img/step-seat.webp", "img/step-phone.webp", "img/step-frame.webp", "img/step-two.webp",
];
// Kept apart because they are about 20 MB: an app update does not download them again.
const MODEL_FILES = [
  "vendor/vision_bundle.mjs", "vendor/pose_landmarker_lite.task",
  "vendor/wasm/vision_wasm_internal.js", "vendor/wasm/vision_wasm_internal.wasm",
];
const PREFIX = "punto-de-presion-";
const APP_CACHE = `${PREFIX}app-${APP_VERSION}`;
const MODEL_CACHE = `${PREFIX}model-${MODEL_VERSION}`;

async function save(name, files) {
  const cache = await caches.open(name);
  for (const file of files) {
    if (await cache.match(file)) continue;
    const response = await fetch(new Request(file, { cache: "reload" }));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    await cache.put(file, response);
  }
}
self.addEventListener("install", (e) => {
  e.waitUntil(save(APP_CACHE, APP_FILES).then(() => save(MODEL_CACHE, MODEL_FILES)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== APP_CACHE && k !== MODEL_CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    for (const name of [APP_CACHE, MODEL_CACHE]) {
      const hit = await (await caches.open(name)).match(e.request, { ignoreSearch: true });
      if (hit) return hit;
    }
    return fetch(e.request);
  })());
});
