import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "./build-sw.mjs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
test("sw.js matches the current files (run: node build-sw.mjs)", () => assert.equal(read("sw.js"), build()));
test("every local file the pages use is saved for offline use", () => {
  const sw = read("sw.js");
  const used = ["index.html", "camera.html", "visit.html", "app.js", "visit.js", "manifest.webmanifest"].flatMap((f) =>
    [...read(f).matchAll(/(?:src|href)="([^":]+)"|from "\.\/([^"]+)"|"?src"?: "([^"]+)"/g)].map((m) => m[1] || m[2] || m[3]));
  used.push(...["cuff", "battery", "damage", "checked", "arm", "back", "legs"].map((k) => `img/ask-${k}.webp`));
  assert.ok(used.length > 15);
  for (const f of used) assert.ok(sw.includes(`"${f}"`), `${f} is missing from sw.js`);
});
