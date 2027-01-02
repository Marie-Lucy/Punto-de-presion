// Rules for one visit. No screen code, so they can be tested on their own.
export const REST_SECONDS = 5 * 60;
export const GAP_SECONDS = 60;

export const EQUIPMENT = [
  { id: "cuff", ask: "Does the cuff fit?", help: "Wrap it on the bare upper arm. The marks on the cuff show the right size.", alt: "A cuff wrapped around the middle of the upper arm." },
  { id: "battery", ask: "Does the monitor turn on with enough battery?", help: "Look for a low-battery sign on the screen.", alt: "A monitor turned on, with a full battery sign." },
  { id: "damage", ask: "Is everything in good shape?", help: "Look at the cuff, tube and screen: no cracks, leaks or loose parts.", alt: "The cuff, tube and monitor side by side." },
  { id: "checked", ask: "Is the monitor’s last check still valid?", help: "Look for the date on its label. If nobody knows, answer No.", alt: "A monitor next to a calendar with a check mark." },
];
export const PREPARE = [
  "Use the toilet if you need to.",
  "No food, drinks, coffee, exercise or smoking in the last 30 minutes.",
  "Take clothing off the upper arm where the cuff goes.",
];
export const POSITION = [
  { id: "arm", ask: "Is the arm on the table, with the cuff at chest height?", alt: "An arm resting on a table. A line shows the cuff level with the heart.", fix: "Raise the arm with a folded towel or book until the cuff is at chest height." },
  { id: "back", ask: "Is the back against the chair?", alt: "A person sitting with their back against the chair.", fix: "Sit all the way back in the chair." },
  { id: "legs", ask: "Are both feet flat, and the legs not crossed?", alt: "Two feet flat on the floor, side by side.", fix: "Do not cross the legs. Put a box under the feet if they do not reach the floor." },
];

// Average rise with the arm in a wrong position, compared with the arm on a desk, in mmHg.
// ARMS trial, 133 adults, JAMA Internal Medicine 2024, doi 10.1001/jamainternmed.2024.5213
export const LESSON = [
  { id: "table", name: "On the table", top: 0, bottom: 0, alt: "The arm rests on a table." },
  { id: "lap", name: "On the lap", top: 3.9, bottom: 4.0, alt: "The hand rests on the lap." },
  { id: "side", name: "Hanging", top: 6.5, bottom: 4.4, alt: "The arm hangs at the side." },
];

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

export function checkNumbersCode(top, bottom) {
  if (![top, bottom].every((v) => /^\d{2,3}$/.test(String(v).trim()))) return "format";
  const t = Number(top), b = Number(bottom);
  if (t < 40 || t > 300 || b < 20 || b > 200) return "range";
  if (t <= b) return "order";
  return null;
}

// A reading keeps its exact numbers. Bad technique only adds the word "Repeat".
export function makeReading(top, bottom, position, at) {
  const wrong = failed(POSITION, position).map((p) => p.id);
  return { top: Number(top), bottom: Number(bottom), at, wrong, repeat: wrong.length > 0 };
}

// Educational ARMS trial projection (never used to alter a real measurement).
export function simulateArmError(baseSys, baseDia, poseId) {
  const item = LESSON.find((l) => l.id === poseId) || LESSON[0];
  return {
    sys: +(baseSys + item.top).toFixed(1),
    dia: +(baseDia + item.bottom).toFixed(1),
    deltaSys: item.top,
    deltaDia: item.bottom,
    crosses130: baseSys < 130 && baseSys + item.top >= 130,
    crosses140: baseSys < 140 && baseSys + item.top >= 140,
  };
}

// Anonymous aggregate stats for the shared community point (zero personal data or readings).
export function updatePointStats(prev, { readings, usedCamera = false, demo = false }) {
  const base = {
    visits: prev?.visits || 0,
    cleanReadings: prev?.cleanReadings || 0,
    totalReadings: prev?.totalReadings || 0,
    cameraChecks: prev?.cameraChecks || 0,
    lastVisitAt: prev?.lastVisitAt || null,
  };
  if (demo || !readings?.length) return base;
  return {
    visits: base.visits + 1,
    cleanReadings: base.cleanReadings + readings.filter((r) => !r.repeat).length,
    totalReadings: base.totalReadings + readings.length,
    cameraChecks: base.cameraChecks + (usedCamera ? 1 : 0),
    lastVisitAt: Date.now(),
  };
}

// Documented systolic bias ranges (mmHg) from AHA, CDC, and ARMS Trial (JAMA Intern Med 2024).
// Educational illustration only: never used to modify or correct real patient readings.
export const ERROR_FACTORS = [
  { id: "bladder", min: 10, max: 15 },
  { id: "talking", min: 10, max: 10 },
  { id: "clothes", min: 5, max: 50 },
  { id: "arm_side", min: 6.5, max: 6.5, group: "arm" },
  { id: "back_feet", min: 6.5, max: 6.5 },
  { id: "arm_lap", min: 3.9, max: 3.9, group: "arm" },
  { id: "crossed_legs", min: 2, max: 8 },
];

export function calculateCumulativeErrors(baseSys, baseDia, selectedIds = []) {
  const seenGroups = new Set();
  const active = [];
  for (const id of selectedIds) {
    const f = ERROR_FACTORS.find((item) => item.id === id);
    if (!f) continue;
    if (f.group) {
      if (seenGroups.has(f.group)) continue;
      seenGroups.add(f.group);
    }
    if (!active.some((a) => a.id === f.id)) active.push(f);
  }
  const minDelta = +active.reduce((sum, f) => sum + f.min, 0).toFixed(1);
  const maxDelta = +active.reduce((sum, f) => sum + f.max, 0).toFixed(1);
  const projMinSys = +(baseSys + minDelta).toFixed(1);
  const projMaxSys = +(baseSys + maxDelta).toFixed(1);
  return {
    count: active.length,
    ids: active.map((a) => a.id),
    minDelta,
    maxDelta,
    projMinSys,
    projMaxSys,
    baseSys,
    baseDia,
    crosses130: baseSys < 130 && projMinSys >= 130,
    crosses140: baseSys < 140 && projMinSys >= 140,
  };
}

