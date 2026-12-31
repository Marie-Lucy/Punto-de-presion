// Arm position rule. No camera or screen code, so it can be tested on its own.
// The thresholds are starting points and must be tuned with real people.
export const LIMITS = {
  low: 0.28,         // above this: arm too low (anatomical heart-level drop is ~0.25-0.26)
  high: 0.02,        // below this: arm too high
  visible: 0.6,      // minimum confidence for shoulder, elbow and hip
  sideways: 0.45,    // maximum gap between shoulders (in torso lengths) to count as a side view
};
const SIDES = [
  { shoulder: 11, elbow: 13, hip: 23, wrist: 15 },
  { shoulder: 12, elbow: 14, hip: 24, wrist: 16 },
];

// points: 33 MediaPipe points (x and y from 0 to 1). width and height: video size.
// "drop" = how far the middle of the upper arm sits below the shoulder, in torso lengths.
export function analyze(points, width, height) {
  const unclear = (reason) => ({ state: "unclear", reason, drop: null, side: null });
  if (!points || points.length < 33) return unclear("person");
  const confidence = (s) => Math.min(...[s.shoulder, s.elbow, s.hip].map((i) => points[i].visibility ?? 0));
  const side = confidence(SIDES[0]) >= confidence(SIDES[1]) ? SIDES[0] : SIDES[1];
  if (confidence(side) < LIMITS.visible) return unclear("hidden");
  const px = (i) => ({ x: points[i].x * width, y: points[i].y * height });
  if ([side.shoulder, side.elbow, side.hip].some((i) => {
    const p = points[i];
    return p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1;
  })) return unclear("outside");
  const shoulder = px(side.shoulder), elbow = px(side.elbow), hip = px(side.hip);
  const torso = Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y);
  if (torso < height * 0.08) return unclear("far");
  if (Math.abs(px(11).x - px(12).x) / torso > LIMITS.sideways) return unclear("sideways");
  const drop = ((shoulder.y + elbow.y) / 2 - shoulder.y) / torso;
  return { state: classify(drop), reason: null, drop, side };
}

export function classify(drop) {
  if (drop > LIMITS.low) return "low";
  if (drop < LIMITS.high) return "high";
  return "good";
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Combines all frames of one trial. If fewer than half are clear, it does not guess.
export function summarize(frames) {
  const clear = frames.filter((f) => f.drop !== null);
  if (frames.length < 3 || clear.length < frames.length / 2) return { state: "unclear", drop: null };
  const drop = median(clear.map((f) => f.drop));
  return { state: classify(drop), drop };
}

// 10 trials with a good arm position and 10 with a low arm (5 on the lap, 5 hanging), shuffled.
export function createPlan(random = Math.random) {
  const plan = [...Array(10).fill("table"), ...Array(5).fill("lap"), ...Array(5).fill("hanging")];
  for (let i = plan.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [plan[i], plan[j]] = [plan[j], plan[i]];
  }
  return plan;
}
export const expected = (pose) => (pose === "table" ? "good" : "low");

export function score(trials) {
  const count = (f) => trials.filter(f).length;
  const correct = (t) => t.state === expected(t.pose);
  return {
    total: trials.length,
    correct: count(correct),
    goodArm: count((t) => t.pose === "table" && correct(t)),
    lowArm: count((t) => t.pose !== "table" && correct(t)),
    unclear: count((t) => t.state === "unclear"),
    passed: trials.length === 20 && count(correct) >= 16,
  };
}
