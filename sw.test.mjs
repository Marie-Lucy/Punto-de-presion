import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "./build-sw.mjs";
import { EQUIPMENT, POSITION } from "./flow.js";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
test("sw.js matches the current files (run: node build-sw.mjs)", () => assert.equal(read("sw.js"), build()));
test("every local file the pages use is saved for offline use", () => {
  const sw = read("sw.js");
  const used = ["index.html", "camera.html", "visit.html", "app.js", "visit.js", "pose.js", "manifest.webmanifest"].flatMap((f) =>
    [...read(f).matchAll(/(?:src|href)="([^":]+)"|from "\.\/([^"]+)"|"?src"?: "([^"]+)"/g)].map((m) => m[1] || m[2] || m[3]));
  used.push(...["cuff", "battery", "damage", "checked", "arm", "back", "legs"].map((k) => `img/ask-${k}.webp`));
  used.push(...["table", "lap", "side"].map((k) => `img/lesson-${k}.webp`), ...Object.keys(JSON.parse(read("audio/lines.json"))).map((k) => `audio/${k}.mp3`));
  assert.ok(used.length > 40);
  for (const f of used) assert.ok(sw.includes(`"${f}"`), `${f} is missing from sw.js`);
});
test("the recorded voice says what the screen says", () => {
  const lines = JSON.parse(read("audio/lines.json")), plain = (t) => t.replace("’", "'");
  for (const q of EQUIPMENT) assert.equal(lines[q.id].replace("low battery", "low-battery"), plain(`${q.ask} ${q.help}`));
  for (const q of POSITION) { assert.equal(lines[q.id], plain(q.ask)); assert.equal(lines[`fix-${q.id}`], plain(q.fix)); }
});
