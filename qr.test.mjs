import test from "node:test";
import assert from "node:assert/strict";
import { encodeQR, qrSvg } from "./qr.js";

test("encodes short and medium clinic summaries into valid QR grids", () => {
  const short = encodeQR("PUNTO DE PRESION 120/78");
  assert.equal(short.version, 2);
  assert.equal(short.size, 25);
  assert.equal(short.grid.length, 25);
  // Finder pattern center (3,3) is always dark
  assert.equal(short.grid[3][3], 1);
  // Dark module at (size - 8, 8) is always 1
  assert.equal(short.grid[short.size - 8][8], 1);

  const summary = [
    "PUNTO DE PRESION (CLINIC SHEET)",
    "Date: 2026-12-30",
    "R1 10:15: 124/79 mmHg [OK]",
    "R2 10:17: 120/77 mmHg [OK]",
    "Protocol: Eq=OK Rest=5m Cam=yes",
    "Not a diagnosis.",
  ].join("\n");
  const svg = qrSvg(summary, { label: "Clinic QR" });
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes('aria-label="Clinic QR"'));
  assert.ok(svg.includes("<path d=\"M"));
});
