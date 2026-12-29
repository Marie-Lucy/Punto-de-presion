import {
  REST_SECONDS, GAP_SECONDS, EQUIPMENT, PREPARE, POSITION,
  allAnswered, failed, secondsLeft, clock, checkNumbers, makeReading,
} from "./flow.js";

const app = document.getElementById("app");
const demo = new URLSearchParams(location.search).has("demo");
document.getElementById("demo").hidden = !demo;
const seconds = (s) => (demo ? 5 : s);

// The visit lives only in memory. The device remembers one thing: whether the monitor is blocked.
let visit, timer, lock;
const STORE = "monitor-blocked";
const blocked = {
  get() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem(STORE, JSON.stringify(v)) : localStorage.removeItem(STORE); } catch { /* storage is off */ } },
};

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter((c) => c !== null));
  return node;
}
const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });
const para = (text, className = "") => el("p", { textContent: text, className });

function progress(step) {
  const now = Number(step.match(/\d/)[0]);
  const bar = el("span", { className: "bar" }, [1, 2, 3, 4, 5].map((n) => el("i", { className: n <= now ? "on" : "" })));
  bar.setAttribute("aria-hidden", "true");
  return el("div", { className: "step" }, bar, step);
}

function screen(step, title, ...content) {
  clearInterval(timer);
  lock?.release().catch(() => {}); lock = null;
  const h1 = el("h1", { textContent: title, tabIndex: -1 });
  app.replaceChildren(...(step ? [progress(step)] : []), h1, ...content.flat().filter((c) => c !== null));
  scrollTo(0, 0);
  h1.focus({ preventScroll: true });
}
const cancel = () => button("End visit", start, "sec");
// Floating bar for the actions of a screen; the page scrolls behind it.
const dock = (...buttons) => el("div", { className: "dock glass clear" }, buttons);
const card = (...content) => el("div", { className: "glass card" }, content);

function questions(items, answers, hint, onChange) {
  return items.map((item) => {
    const fix = el("p", { className: "fix", hidden: true, textContent: item.fix || "" });
    const option = (text, value) => el("label", {}, el("input", {
      type: "radio", name: item.id,
      onchange() { answers[item.id] = value; fix.hidden = value || !item.fix; onChange(); },
    }), text);
    return el("fieldset", { className: "glass" }, el("legend", { textContent: item.ask }), hint(item) ? para(hint(item)) : null,
      el("div", { className: "pair" }, option("Yes", true), option("No", false)), fix);
  });
}

function countdown(total, box, done) {
  const from = Date.now();
  navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
  const tick = () => {
    const left = secondsLeft(from, total, Date.now());
    box.textContent = clock(left);
    if (!left) { clearInterval(timer); done(); }
  };
  tick();
  timer = setInterval(tick, 250);
}

function start() {
  visit = { equipment: {}, readings: [] };
  const warning = el("div", { className: "warn glass" },
    el("h2", { textContent: "Do not wait for a reading" }),
    para("Call 911 or your local emergency number now if there is chest pain, shortness of breath, back pain, numbness, weakness, a change in vision or trouble speaking."));
  const hero = el("figure", { className: "hero" },
    el("img", { src: "img/hero.webp", width: 1128, height: 784, alt: "An older adult sits at a table with their back supported. The cuff on their upper arm is level with the heart." }),
    el("img", { className: "float", src: "img/hero-phone.webp", width: 1128, height: 784, alt: "A phone to their side shows the arm position." }),
    el("figcaption", { textContent: "Heart level" }));
  screen("", "Measure blood pressure the right way",
    para("For two people: the person being measured and a helper. It takes about 10 minutes."),
    hero, warning,
    card(para("For adults 18 or older who are not pregnant. Children and pregnant people should see a health worker."),
      para("No name or account needed. Readings are cleared when the visit ends. This guide does not diagnose or replace a health worker.", "note"),
      button("Print blank paper sheets", blankSheets, "sec")),
    dock(button("Start a visit", () => (blocked.get() ? stopped() : equipment()))));
}

function equipment() {
  visit.equipment = {};
  const next = button("Continue", () => {
    const problems = failed(EQUIPMENT, visit.equipment);
    if (!problems.length) { blocked.set(null); return rest(); }
    // A cuff that does not fit one person is not a fault: the next person can still use the monitor.
    const faults = problems.map((p) => p.id).filter((id) => id !== "cuff");
    if (!faults.length) { blocked.set(null); return wrongCuff(); }
    blocked.set({ on: Date.now(), problems: faults });
    stopped();
  });
  next.disabled = true;
  screen("Step 1 of 5", "Check the monitor",
    questions(EQUIPMENT, visit.equipment, (i) => i.help, () => { next.disabled = !allAnswered(EQUIPMENT, visit.equipment); }),
    dock(cancel(), next));
}

function wrongCuff() {
  screen("", "Stop here", el("div", { className: "stop", textContent: "This cuff does not fit" }),
    card(para("A cuff of the wrong size gives a wrong reading. Use a cuff made for this monitor that fits the arm, or ask a health worker where else to measure.")),
    dock(button("Back to start", start, "sec"), button("Check another cuff", equipment)));
}

function stopped() {
  const b = blocked.get() || { on: Date.now(), problems: failed(EQUIPMENT, visit.equipment).map((p) => p.id).filter((id) => id !== "cuff") };
  const text = {
    battery: "The battery or screen has a problem.",
    damage: "There is visible damage.", checked: "The accuracy check is out of date or unknown.",
  };
  screen("", "Stop here", el("div", { className: "stop", textContent: "DO NOT USE this monitor" }),
    card(el("ul", {}, b.problems.map((p) => el("li", { textContent: text[p] }))),
    para(`Marked on ${new Date(b.on).toLocaleDateString("en-US", { dateStyle: "medium" })}. Put a “Do not use” note on it and tell the person in charge. Ask a health worker where else to measure.`)),
    dock(button("Back to start", start, "sec"), button("Check again", equipment)));
}

function rest() {
  const box = el("div", { className: "time", role: "timer" });
  const panel = card(para("The person rests quietly for five minutes. Before that, make sure:"), el("ul", {}, PREPARE.map((t) => el("li", { textContent: t }))));
  const begin = button("Start resting", () => {
    begin.remove();
    panel.replaceChildren(para("Sit back and do not talk. The screen moves on by itself."), box,
      para("Why arm height matters: when the cuff sits below the heart, the monitor reads higher. When it sits above, it reads lower."));
    countdown(seconds(REST_SECONDS), box, () => position(1));
  });
  screen("Step 2 of 5", "Rest", panel, dock(cancel(), begin));
}

function position(n) {
  const answers = {};
  const note = para("", "error");
  const next = button("Continue", () => reading(n, answers));
  next.disabled = true;
  screen(`Step ${n + 2} of 5`, `Reading ${n}: check the position`, para("Helper: look at the person and answer. If you fix something, change the answer to Yes."),
    questions(POSITION, answers, () => "", () => {
      next.disabled = !allAnswered(POSITION, answers);
      note.textContent = failed(POSITION, answers).length ? "If it cannot be fixed, this reading will be marked “Repeat”." : "";
    }), note, dock(cancel(), next));
}

function reading(n, answers) {
  const field = (text) => {
    const input = el("input", { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off" });
    return [el("label", {}, text, input), input];
  };
  const [topLabel, top] = field("Top number (SYS)"), [bottomLabel, bottom] = field("Bottom number (DIA)");
  const error = el("p", { className: "error", role: "alert" });
  const form = el("form", {
    id: "reading", className: "numbers glass card", noValidate: true,
    onsubmit(e) {
      e.preventDefault();
      const problem = checkNumbers(top.value, bottom.value);
      if (problem) { error.textContent = problem; return; }
      visit.readings.push(makeReading(top.value.trim(), bottom.value.trim(), answers, Date.now()));
      n === 1 ? gap() : sheet();
    },
  }, topLabel, bottomLabel, error);
  const save = el("button", { type: "submit", textContent: "Save reading" });
  save.setAttribute("form", "reading");
  screen(`Step ${n + 2} of 5`, `Reading ${n}: measure`,
    para("Press start on the monitor. Stay still and do not talk. When it finishes, type the numbers it shows."), form, dock(cancel(), save));
}

function gap() {
  const box = el("div", { className: "time", role: "timer" });
  screen("Step 4 of 5", "Wait one minute", card(para("Keep sitting quietly. The second reading comes next."), box), dock(cancel()));
  countdown(seconds(GAP_SECONDS), box, () => position(2));
}

function sheet() {
  const time = (t) => new Date(t).toLocaleTimeString("en-US", { timeStyle: "short" });
  const name = { arm: "arm", back: "back", legs: "legs or feet" };
  const rows = visit.readings.map((r, i) => el("tr", {},
    el("td", {}, `${i + 1}`, el("br"), time(r.at)),
    el("td", { className: "big", textContent: `${r.top}/${r.bottom}` }),
    el("td", { textContent: r.repeat ? `Repeat. Problem: ${r.wrong.map((w) => name[w]).join(", ")}` : "Correct" })));
  const again = visit.readings.some((r) => r.repeat);
  const paper = el("section", { className: "sheet" },
    el("h2", { textContent: "Blood pressure sheet" }),
    demo ? para("SAMPLE DATA. Not a real measurement.", "sample") : null,
    para(new Date(visit.readings[0].at).toLocaleDateString("en-US", { dateStyle: "long" })),
    el("table", {}, el("thead", {}, el("tr", {}, ["Reading", "SYS/DIA (mmHg)", "Position"].map((t) => el("th", { textContent: t })))), el("tbody", {}, rows)),
    para(`Equipment check: passed. Rested before measuring: ${demo ? "demo timer" : "5 minutes"}. Position confirmed by the helper.`),
    again ? para("“Repeat” means the position was not correct. The number is exactly what the monitor showed; measure again before relying on it.") : null,
    para("Take this sheet to your next clinic visit. It is not a diagnosis. Do not change your medicine because of it."));
  screen("Step 5 of 5", "Take your sheet", para("Print it, or copy it onto a paper sheet, before you finish. This phone will not keep it."),
    paper, dock(button("Print", () => print(), "sec"), button("Finish and clear", start)));
}

function blankSheets() {
  const one = () => el("section", { className: "sheet" },
    el("h2", { textContent: "Blood pressure sheet" }), para("Date: ______________________"),
    el("table", { className: "blank" }, el("thead", {}, el("tr", {}, ["Time", "SYS/DIA (mmHg)", "Position: correct or repeat"].map((t) => el("th", { textContent: t })))),
      el("tbody", {}, [1, 2].map(() => el("tr", {}, el("td", { textContent: " " }), el("td"), el("td"))))),
    para("Equipment check:  ☐ passed     Rested 5 minutes:  ☐ yes"),
    para("Take this sheet to your next clinic visit. It is not a diagnosis. Do not change your medicine because of it."));
  screen("", "Blank paper sheets", para("Print these where there is a printer and leave them at the shared point. Fill them in by hand."),
    one(), one(), dock(button("Back to start", start, "sec"), button("Print", () => print())));
}

start();
