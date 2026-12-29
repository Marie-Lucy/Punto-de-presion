// Rules for one visit. No screen code, so they can be tested on their own.
export const REST_SECONDS = 5 * 60;
export const GAP_SECONDS = 60;

export const EQUIPMENT = [
  { id: "cuff", ask: "Does the cuff fit?", help: "Wrap it on the bare upper arm. The size marks on the cuff show whether it fits." },
  { id: "battery", ask: "Does the monitor turn on with no low-battery sign?", help: "Turn it on and look at the screen." },
  { id: "damage", ask: "Are the cuff, tube and screen free of damage?", help: "Look for cracks, leaks, loose parts or missing numbers." },
  { id: "checked", ask: "Is the monitor’s accuracy check up to date?", help: "Look for the date on its label or in the log. If nobody knows, answer No." },
];
export const PREPARE = [
  "Use the toilet if you need to.",
  "No food, drinks, coffee, exercise or smoking in the last 30 minutes.",
  "Take clothing off the upper arm where the cuff goes.",
];
export const POSITION = [
  { id: "arm", ask: "Is the arm resting on the table, with the cuff at chest height?", fix: "Raise the arm with a folded towel or book until the cuff is at chest height." },
  { id: "back", ask: "Is the back resting against the chair?", fix: "Sit all the way back in the chair." },
  { id: "legs", ask: "Are the legs uncrossed, with both feet flat on the floor?", fix: "Uncross the legs. Put a box under the feet if they do not reach the floor." },
];

export const allAnswered = (items, answers) => items.every((i) => typeof answers[i.id] === "boolean");
export const failed = (items, answers) => items.filter((i) => answers[i.id] === false);
export const secondsLeft = (startedAt, seconds, now) => Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000));
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Catches typing mistakes only. It never judges whether a reading is healthy.
export function checkNumbers(top, bottom) {
  if (![top, bottom].every((v) => /^\d{2,3}$/.test(String(v).trim()))) return "Type both numbers exactly as the monitor shows them.";
  const t = Number(top), b = Number(bottom);
  if (t < 40 || t > 300 || b < 20 || b > 200) return "Check the numbers again. One of them does not look like a monitor reading.";
  if (t <= b) return "Check the order. The top number (SYS) is larger than the bottom number (DIA).";
  return null;
}

// A reading keeps its exact numbers. Bad technique only adds the word "Repeat".
export function makeReading(top, bottom, position, at) {
  const wrong = failed(POSITION, position).map((p) => p.id);
  return { top: Number(top), bottom: Number(bottom), at, wrong, repeat: wrong.length > 0 };
}
