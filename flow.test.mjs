import test from "node:test";
import assert from "node:assert/strict";
import { EQUIPMENT, POSITION, allAnswered, failed, secondsLeft, clock, checkNumbers, makeReading } from "./flow.js";

test("every equipment question must be answered, and one No fails the check", () => {
  const ok = Object.fromEntries(EQUIPMENT.map((e) => [e.id, true]));
  assert.equal(allAnswered(EQUIPMENT, { cuff: true }), false);
  assert.equal(allAnswered(EQUIPMENT, ok), true);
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
