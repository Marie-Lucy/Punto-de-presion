// Renders the 3D pictures. Usage: node art/render.mjs <folder with node_modules/three> <output folder>
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const [three, out] = process.argv.slice(2).map((p) => resolve(p)), art = import.meta.dirname;
const only = process.argv[4];
const page = `<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body style="margin:0">`;
const server = createServer((q, s) => {
  if (q.url === "/") return s.setHeader("content-type", "text/html").end(page);
  const f = q.url.startsWith("/three/") ? join(three, "node_modules", q.url) : join(art, q.url);
  try { s.setHeader("content-type", "text/javascript").end(readFileSync(f)); } catch { s.writeHead(404).end(); }
}).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage(); p.on("pageerror", (e) => console.log(e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
await p.goto(`http://localhost:${server.address().port}/`);
const save = (name, url) => writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(",")[1], "base64"));
if (!only || only === "hero") {
  const h = await p.evaluate(async () => (await import("/scene.js")).hero());
  save("hero", h.base); save("hero-phone", h.phone); console.log("line starts at", h.line.map((v) => (v * 100).toFixed(1) + "%").join(", "));
}
if (!only || only === "icons") for (const k of ["seat", "phone", "frame", "two"]) save(`step-${k}`, await p.evaluate(async (n) => (await import("/scene.js")).icon(n), k));
if (!only || only === "land") for (const [n, w, h] of [["land-tall", 900, 1950], ["land-wide", 1920, 1200]]) save(n, await p.evaluate(async ([w, h]) => (await import("/scene.js")).landscape(w, h), [w, h]));
if (!only || only === "ask") for (const k of ["cuff", "battery", "damage", "checked", "arm", "back", "legs"]) save(`ask-${k}`, await p.evaluate(async (n) => (await import("/scene.js")).question(n), k));
if (!only || only === "lesson") for (const k of ["table", "lap", "side"]) save(`lesson-${k}`, await p.evaluate(async (n) => (await import("/scene.js")).question("arm", n), k));
await b.close(); server.close();
