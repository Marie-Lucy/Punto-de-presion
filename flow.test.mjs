import test from "node:test";
import assert from "node:assert/strict";
import { EQUIPMENT, POSITION, failed, secondsLeft, clock, checkNumbers, makeReading, simulateArmError, updatePointStats } from "./flow.js";
import { GUIDE } from "./guide.js";

test("one No fails the equipment check", () => {
  const ok = Object.fromEntries(EQUIPMENT.map((e) => [e.id, true]));
  assert.deepEqual(failed(EQUIPMENT, ok), []);
  assert.deepEqual(failed(EQUIPMENT, { ...ok, battery: false }).map((e) => e.id), ["battery"]);
});
test("timers count from the clock and stop at zero", () => {
  assert.equal(secondsLeft(0, 300, 0), 300);
  assert.equal(secondsLeft(0, 300, 299_500), 1);
  assert.equal(secondsLeft(0, 60, 90_000), 0);
  assert.equal(clock(300), "5:00");
  assert.equal(clock(9), "0:09");
});
test("typing mistakes are caught", () => {
  assert.ok(checkNumbers("", "80"));
  assert.ok(checkNumbers("12.5", "80"));
  assert.ok(checkNumbers("80", "120"));
  assert.ok(checkNumbers("999", "80"));
  assert.equal(checkNumbers("120", "80"), null);
});
test("very high readings are accepted without a label", () => {
  assert.equal(checkNumbers("215", "130"), null);
  assert.deepEqual(Object.keys(makeReading("215", "130", { arm: true, back: true, legs: true }, 0)), ["top", "bottom", "at", "wrong", "repeat"]);
});
test("bad position marks Repeat and never changes the numbers", () => {
  const r = makeReading("131", "84", { arm: false, back: true, legs: true }, 0);
  assert.deepEqual([r.top, r.bottom, r.repeat, r.wrong], [131, 84, true, ["arm"]]);
  assert.equal(makeReading("131", "84", { arm: true, back: true, legs: true }, 0).repeat, false);
  assert.equal(POSITION.length, 3);
});
test("ARMS simulator projects documented mmHg shifts and threshold crossings", () => {
  const side = simulateArmError(126, 78, "side");
  assert.equal(side.sys, 132.5);
  assert.equal(side.dia, 82.4);
  assert.equal(side.crosses130, true);
  assert.equal(side.crosses140, false);
  assert.equal(simulateArmError(126, 78, "table").deltaSys, 0);
});
test("community point stats aggregate anonymously and ignore demo runs", () => {
  const readings = [
    makeReading("120", "78", { arm: true, back: true, legs: true }, 1),
    makeReading("122", "79", { arm: false, back: true, legs: true }, 2),
  ];
  const s1 = updatePointStats(null, { readings, usedCamera: true, demo: false });
  assert.equal(s1.visits, 1);
  assert.equal(s1.cleanReadings, 1);
  assert.equal(s1.totalReadings, 2);
  assert.equal(s1.cameraChecks, 1);
  const sDemo = updatePointStats(s1, { readings, usedCamera: true, demo: true });
  assert.equal(sDemo.visits, 1);
});
test("offline educational guide is complete in ES/EN and medically safe", () => {
  for (const lang of ["es", "en"]) {
    const g = GUIDE[lang];
    assert.equal(g.errors.length, 7);
    assert.equal(g.ranges.length, 5);
    assert.equal(g.myths.length, 4);
    assert.equal(g.playbook.length, 4);
    const fullText = JSON.stringify(g).toLowerCase();
    assert.ok(fullText.includes("911"), `${lang} guide must mention 911`);
    assert.ok(!/\b\d+\s?(mg|ml)\b/.test(fullText), `${lang} guide must never recommend drug doses`);
  }
});
