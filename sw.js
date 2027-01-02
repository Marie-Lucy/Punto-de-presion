// Saves the whole app on the device so it works without internet.
// The two version lines are written by build-sw.mjs. Run it after changing any file listed here.
const APP_VERSION = "56f84f0ac9e2";
const MODEL_VERSION = "07e66adcdfcb";

const APP_FILES = [
  "./", "index.html", "camera.html", "app.js", "rule.js", "pose.js", "voice.js",
  "visit.html", "moved.js", "visit.js", "flow.js", "i18n.js", "guide.js", "qr.js", "brand.css",
  "offline.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "audio/cuff.mp3", "audio/battery.mp3", "audio/damage.mp3", "audio/checked.mp3", "audio/wrong-cuff.mp3",
  "audio/stopped.mp3", "audio/rest.mp3", "audio/resting.mp3", "audio/arm.mp3", "audio/back.mp3",
  "audio/legs.mp3", "audio/fix-arm.mp3", "audio/fix-back.mp3", "audio/fix-legs.mp3", "audio/measure.mp3",
  "audio/gap.mp3", "audio/sheet.mp3", "audio/camera.mp3", "audio/low.mp3", "audio/high.mp3",
  "audio/good.mp3", "audio/unclear.mp3",
  "img/arm-lap.webp",
  "img/arm-side.webp",
  "img/arm-table.webp",
  "img/mist-fern.webp",
  "img/mist-frog.webp",
  "img/mist-heliconia.webp",
  "img/mist-orchid.webp",
  "img/step-arm.webp",
  "img/step-battery.webp",
  "img/step-cuff.webp",
  "img/step-damage.webp",
  "img/thumb-arm.webp",
  "img/thumb-back.webp",
  "img/thumb-battery.webp",
  "img/thumb-checked.webp",
  "img/thumb-cuff.webp",
  "img/thumb-damage.webp",
  "img/thumb-legs.webp",
  "img/deco-fern.webp",
  "img/deco-frog.webp",
  "img/deco-heliconia.webp",
  "img/deco-orchid-branch.webp",
  "img/deco-orchid-lilac.webp",
  "img/deco-orchid-white.webp",
  "img/deco-quetzal-tail.webp",
  "img/deco-quetzal.webp",
  "fonts/bodoni-moda-latin-opsz-italic.woff2",
  "fonts/bodoni-moda-latin-opsz-normal.woff2",
  "fonts/hanken-grotesk-latin-wght-normal.woff2",
];
// Kept apart because they are about 20 MB: an app update does not download them again.
const MODEL_FILES = [
  "vendor/vision_bundle.mjs", "vendor/pose_landmarker_lite.task",
  "vendor/wasm/vision_wasm_internal.js", "vendor/wasm/vision_wasm_internal.wasm",
];
const PREFIX = "punto-de-presion-";
const APP_CACHE = `${PREFIX}app-${APP_VERSION}`;
const MODEL_CACHE = `${PREFIX}model-${MODEL_VERSION}`;

async function save(name, files, concurrency = 1) {
  const cache = await caches.open(name);
  const queue = [...files];
  async function worker() {
    while (queue.length) {
      const file = queue.shift();
      if (await cache.match(file)) continue;
      const response = await fetch(new Request(file, { cache: "reload" }));
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      await cache.put(file, response);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
}
self.addEventListener("install", (e) => {
  e.waitUntil(save(APP_CACHE, APP_FILES, 6).then(() => save(MODEL_CACHE, MODEL_FILES, 1)));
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
