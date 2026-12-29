import test from "node:test";
import assert from "node:assert/strict";
import { analyze, summarize, createPlan, score, expected } from "./rule.js";

// Side view: shoulder at (300,200), 200 px torso, 120 px upper arm at the given angle.
function person(degrees, { width = 640, height = 480, vis = 0.95, otherShoulder = 300 } = {}) {
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const put = (i, x, y, v = vis) => (p[i] = { x: x / width, y: y / height, visibility: v });
  const a = (degrees * Math.PI) / 180;
  put(11, 300, 200); put(12, otherShoulder, 200, 0.3); put(23, 300, 400);
  put(13, 300 + 120 * Math.sin(a), 200 + 120 * Math.cos(a));
  return [p, width, height];
}
test("hanging arm is low", () => assert.equal(analyze(...person(0)).state, "low"));
test("arm forward on a table is good", () => assert.equal(analyze(...person(55)).state, "good"));
test("arm above the shoulder is high", () => assert.equal(analyze(...person(110)).state, "high"));
test("image shape does not change the measurement", () => {
  const a = analyze(...person(30)).drop, b = analyze(...person(30, { width: 480, height: 640 })).drop;
  assert.ok(Math.abs(a - b) < 1e-9);
});
test("it does not guess when the view is unclear", () => {
  assert.equal(analyze(undefined, 640, 480).state, "unclear");
  assert.equal(analyze(...person(0, { vis: 0.4 })).reason, "hidden");
  assert.equal(analyze(...person(0, { otherShoulder: 420 })).reason, "sideways");
  assert.equal(summarize([{ drop: 0.3 }, { drop: null }, { drop: null }]).state, "unclear");
});
test("the plan is 10 and 10, and a constant answer cannot pass", () => {
  const plan = createPlan();
  assert.equal(plan.filter((p) => p === "table").length, 10);
  assert.equal(plan.length, 20);
  assert.equal(score(plan.map((pose) => ({ pose, state: "good" }))).passed, false);
  assert.equal(score(plan.map((pose) => ({ pose, state: expected(pose) }))).correct, 20);
});
