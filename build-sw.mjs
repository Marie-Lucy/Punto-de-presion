// Writes a fingerprint of the saved files into sw.js, so devices notice an update.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (f) => new URL(f === "./" ? "index.html" : f, import.meta.url);
export function build() {
  let text = readFileSync(at("sw.js"), "utf8");
  for (const kind of ["APP", "MODEL"]) {
    const list = text.match(new RegExp(`const ${kind}_FILES = (\\[[^\\]]*\\])`))[1];
    const hash = createHash("sha256");
    for (const [, f] of list.matchAll(/"([^"]+)"/g)) hash.update(f).update(readFileSync(at(f)));
    text = text.replace(new RegExp(`const ${kind}_VERSION = "[^"]*"`), `const ${kind}_VERSION = "${hash.digest("hex").slice(0, 12)}"`);
  }
  return text;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(at("sw.js"), build());
