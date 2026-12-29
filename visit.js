import {
  REST_SECONDS, GAP_SECONDS, EQUIPMENT, PREPARE, POSITION,
  LESSON, failed, secondsLeft, clock, checkNumbers, makeReading,
} from "./flow.js";
import { say, hush } from "./voice.js";

const app = document.getElementById("app");
const params = new URLSearchParams(location.search);
const demo = params.has("demo");
document.getElementById("demo").hidden = !demo;
const seconds = (s) => (demo ? 5 : s);

// The visit lives only in memory. The device remembers three things: a blocked monitor, the bright light setting and the voice setting.
let visit, timer, lock, dialog, closeCamera;
const memory = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* storage is off */ } },
};
const BLOCKED = "monitor-blocked", BRIGHT = "bright-light";
const MUTED = "voice-off";
let spoken = "";
const speak = (name) => { spoken = name; memory.get(MUTED) ? hush() : say(name); };
function voiceButton() {
  const label = () => (memory.get(MUTED) ? "Voice: off" : "Voice: on");
  const b = button(label(), () => { memory.set(MUTED, !memory.get(MUTED)); b.textContent = label(); speak(spoken); }, "plain");
  return b;
}
const setBright = (on) => { document.documentElement.classList.toggle("bright", !!on); memory.set(BRIGHT, on); };
setBright(memory.get(BRIGHT));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat(Infinity).filter((c) => c !== null));
  return node;
}
const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });
const para = (text, className = "") => el("p", { textContent: text, className });
const card = (...content) => el("div", { className: "glass card" }, content);
// Floating bar for the main action of a screen; the page scrolls behind it.
const dock = (...buttons) => el("div", { className: "dock glass clear" }, buttons);

function confirm(title, text, yes, no, action) {
  dialog?.remove();
  dialog = el("dialog", { className: "glass" }, el("h2", { textContent: title }), para(text),
    button(no, () => dialog.close()), button(yes, () => { dialog.close(); action(); }, "sec"));
  dialog.setAttribute("aria-label", title);
  document.body.append(dialog);
  dialog.showModal();
}
const endVisit = () => confirm("End this visit?", "The answers and readings on this phone will be deleted.", "End visit", "Keep going", start);

// step: 1 to 5, or 0 outside a visit. back: where Back goes, if anywhere. voice: recorded prompt to play.
function screen({ voice = "", step = 0, part = "", title, back = null, end = step > 0 }, ...content) {
  clearInterval(timer);
  lock?.release().catch(() => {}); lock = null;
  dialog?.remove(); dialog = null;
  closeCamera?.(); closeCamera = null;
  voice ? speak(voice) : hush();
  document.body.classList.toggle("quiet", title !== HOME);
  const bar = el("span", { className: "bar" }, [1, 2, 3, 4, 5].map((n) => el("i", { className: n <= step ? "on" : "" })));
  bar.setAttribute("aria-hidden", "true");
  const h1 = el("h1", { textContent: title, tabIndex: -1 });
  app.replaceChildren(...[
    back || end || voice ? el("nav", { className: "top" }, back ? button("‹ Back", back, "plain") : el("span"), voice ? voiceButton() : null, end ? button("End visit", endVisit, "plain") : null) : null,
    step ? el("div", { className: "step" }, bar, `Step ${step} of 5${part}`) : null,
    h1, ...content.flat(),
  ].filter((c) => c !== null));
  scrollTo(0, 0);
  h1.focus({ preventScroll: true });
}
const picture = (item) => el("img", { className: "ask", src: `img/ask-${item.id}.webp`, width: 780, height: 520, alt: item.alt });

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

const HOME = "Measure blood pressure the right way";
function start() {
  visit = { equipment: {}, readings: [] };
  const bright = document.documentElement.classList.contains("bright");
  screen({ title: HOME },
    para("For two people: one measured, one helping.", "lead"),
    el("figure", { className: "hero" },
      el("img", { src: "img/hero.webp", width: 1128, height: 784, alt: "An older adult sits at a table with their back supported. The cuff on their upper arm is level with the heart." }),
      el("img", { className: "float", src: "img/hero-phone.webp", width: 1128, height: 784, alt: "A phone to their side shows the arm position." }),
      el("figcaption", { textContent: "Heart level" })),
    el("div", { className: "warn glass" }, el("h2", { textContent: "Emergency? Call 911 now" }),
      para("Chest pain, shortness of breath, back pain, numbness, weakness, vision changes or trouble speaking. Do not wait for a reading.")),
    card(para("For adults 18 or older who are not pregnant. Children and pregnant people should see a health worker."),
      para("It takes about 10 minutes. No name or account needed. Readings are cleared when the visit ends. This guide does not diagnose or replace a health worker.")),
    card(button("See why arm position matters", why, "sec"),
      button(bright ? "Use the normal colors" : "Hard to see in the sun?", () => { setBright(!bright); start(); }, "sec"),
      button("Print blank paper sheets", blankSheets, "sec"),
      el("a", { href: "camera.html", className: "link", textContent: "Test this phone’s camera" })),
    dock(button("Start a visit", () => (memory.get(BLOCKED) ? stopped() : equipment(0)))));
}

function equipment(n) {
  const item = EQUIPMENT[n];
  const answer = (value) => {
    visit.equipment[item.id] = value;
    if (value) {
      if (n + 1 < EQUIPMENT.length) return equipment(n + 1);
      memory.set(BLOCKED, null);
      return rest();
    }
    // A cuff that does not fit one person is not a fault: the next person can still use the monitor.
    if (item.id === "cuff") return wrongCuff();
    memory.set(BLOCKED, { on: Date.now(), problems: [item.id] });
    stopped();
  };
  screen({ voice: item.id, step: 1, part: ` · Question ${n + 1} of ${EQUIPMENT.length}`, title: item.ask, back: n ? () => equipment(n - 1) : start, end: false },
    picture(item), para(item.help, "help"),
    dock(button("No", () => answer(false), "no"), button("Yes", () => answer(true), "yes")));
}

function wrongCuff() {
  screen({ voice: "wrong-cuff", title: "This cuff does not fit", back: () => equipment(0) },
    card(para("A cuff of the wrong size gives a wrong reading. Use a cuff made for this monitor that fits the arm, or ask a health worker where else to measure.")),
    dock(button("Back to start", start, "sec"), button("Check another cuff", () => equipment(0))));
}

function stopped() {
  const b = memory.get(BLOCKED) || { on: Date.now(), problems: failed(EQUIPMENT, visit.equipment).map((p) => p.id) };
  const text = { battery: "The battery or screen has a problem.", damage: "Something is damaged.", checked: "The last check is out of date or unknown." };
  screen({ voice: "stopped", title: "Stop here" }, el("div", { className: "stop", textContent: "DO NOT USE this monitor" }),
    card(b.problems.map((p) => el("p", {}, el("strong", { textContent: text[p] }))),
      para(`Marked on ${new Date(b.on).toLocaleDateString("en-US", { dateStyle: "medium" })}. Put a “Do not use” note on it and tell the person in charge. Ask a health worker where else to measure.`)),
    dock(button("Back to start", start, "sec"), button("Check again", () => equipment(0))));
}

function rest() {
  const box = el("div", { className: "time", role: "timer" });
  const panel = card(para("The person rests quietly for five minutes. Before that, make sure:"), el("ul", {}, PREPARE.map((t) => el("li", { textContent: t }))));
  const bar = dock(button("Start resting", () => {
    bar.remove();
    speak("resting");
    panel.replaceChildren(para("Sit back and do not talk. The screen moves on by itself."), box);
    panel.after(card(lesson()));
    countdown(seconds(REST_SECONDS), box, () => position(1, 0, {}));
  }));
  screen({ voice: "rest", step: 2, title: "Rest", back: () => equipment(EQUIPMENT.length - 1) }, panel, bar);
}

function position(n, i, answers) {
  const item = POSITION[i];
  const go = (value) => {
    answers[item.id] = value;
    i + 1 < POSITION.length ? position(n, i + 1, answers) : reading(n, answers);
  };
  const help = para("Helper: look at the person.", "help");
  const pic = picture(item);
  const camera = item.id === "arm" && params.has("camera") ? button("Look with the camera (trial)", () => armCamera(n, answers), "sec") : null;
  const bar = dock(button("No", () => {
    pic.remove(); camera?.remove();
    speak(`fix-${item.id}`);
    help.replaceWith(el("div", { className: "glass card", role: "status" }, el("h2", { textContent: "Fix it now" }), para(item.fix),
      para("If it cannot be fixed, this reading will be marked “Repeat”.")));
    bar.replaceChildren(button("Cannot fix", () => go(false), "sec"), button("Fixed", () => go(true)));
  }, "no"), button("Yes", () => go(true), "yes"));
  screen({ voice: item.id, step: n + 2, part: ` · Reading ${n}`, title: item.ask, back: i ? () => position(n, i - 1, answers) : null }, pic, help, camera, bar);
}

// Hidden until the 20 trials in camera.html are done: open ?camera=1 to try it.
// The camera only gives a hint. The helper still answers the question.
function armCamera(n, answers) {
  const video = el("video", { muted: true, playsInline: true }), canvas = el("canvas", { id: "overlay" });
  const message = el("div", { id: "message", className: "glass", textContent: "Opening the camera…" });
  message.setAttribute("role", "status");
  const detail = el("div", { id: "detail" });
  let front = false, open = true, busy = false, last = -1, recent = [], shown = "";
  const back = () => position(n, 0, answers);
  const show = (text, state = "", more = "") => { message.textContent = text; message.dataset.state = state; detail.textContent = more; };
  async function begin() {
    if (busy) return;
    busy = true;
    try {
      const pose = await import("./pose.js"), { analyze, summarize } = await import("./rule.js");
      if (!open) return;
      await pose.openCamera(video, front);
      if (!open) return stop();
      show("Loading…");
      await pose.loadDetector();
      const look = () => {
        if (!open) return;
        requestAnimationFrame(look);
        if (busy || video.readyState < 2 || !video.videoWidth || video.currentTime === last) return;
        last = video.currentTime;
        const now = performance.now();
        const points = pose.detector.detectForVideo(video, now).landmarks[0];
        const result = analyze(points, video.videoWidth, video.videoHeight);
        pose.draw(canvas, video, points, result);
        // Uses the last two seconds, so one bad image does not change the message.
        recent = [...recent.filter((f) => now - f.now < 2000), { ...result, now }];
        const { state } = summarize(recent);
        if (recent.length < 3 || state === shown) return;
        shown = state;
        show(state === "good" ? "Looks level with the heart" : pose.MESSAGE[state], state, pose.REASON[result.reason] || "");
        speak(state);
      };
      if (last < 0) { last = 0; look(); }
    } catch (e) {
      const { cameraError } = await import("./pose.js").catch(() => ({ cameraError: () => "The camera could not start" }));
      if (open) show(cameraError(e), "", "Go back and check the arm by eye.");
    } finally { busy = false; }
  }
  const stop = () => video.srcObject?.getTracks().forEach((t) => t.stop());
  screen({ voice: "camera", step: n + 2, part: ` · Reading ${n}`, title: "Look at the arm", back },
    el("section", { className: "lite" }, el("div", { id: "stage" }, video, canvas), message, detail,
      para("Trial feature, not yet tested with enough people. It can be wrong: you decide. Video is not saved or sent."),
      dock(button("Switch camera", () => { front = !front; recent = []; begin(); }, "sec"), button("Answer", back))));
  closeCamera = () => { open = false; stop(); };
  begin();
}

function lesson() {
  const img = el("img", { className: "ask", width: 780, height: 520 }), out = el("div", { className: "effect" });
  out.setAttribute("role", "status");
  const tabs = el("div", { className: "tabs" }, LESSON.map((l) => button(l.name, () => pick(l))));
  const pick = (l) => {
    [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", LESSON[i] === l));
    img.src = `img/lesson-${l.id}.webp`; img.alt = l.alt;
    out.replaceChildren(...(l.top
      ? [el("b", { textContent: `+${l.top.toFixed(1)} mmHg` }), `on the top number and +${l.bottom.toFixed(1)} on the bottom number, on average`]
      : [el("b", { textContent: "Correct" }), "The arm rests on the table, with the cuff at heart level."]));
  };
  pick(LESSON[0]);
  return [el("h2", { textContent: "Same person, different number" }), img, tabs, out,
    para("Averages from a study of 133 adults (ARMS trial, JAMA Internal Medicine, 2024). Each person is different, so never use them to correct a reading.", "small")];
}
function why() { screen({ title: "Why arm position matters", back: start }, card(lesson()), dock(button("Back to start", start))); }

function numbers(old, done) {
  const field = (text, value) => {
    const input = el("input", { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off", value });
    return [el("label", {}, text, input), input];
  };
  const [topLabel, top] = field("Top number (SYS)", old?.top ?? ""), [bottomLabel, bottom] = field("Bottom number (DIA)", old?.bottom ?? "");
  const error = el("p", { className: "error", role: "alert" });
  const form = el("form", {
    id: "reading", className: "numbers glass card", noValidate: true,
    onsubmit(e) {
      e.preventDefault();
      const problem = checkNumbers(top.value, bottom.value);
      if (problem) { error.textContent = problem; error.scrollIntoView({ block: "center" }); } else done(top.value.trim(), bottom.value.trim());
    },
  }, error, topLabel, bottomLabel);
  const save = el("button", { type: "submit", textContent: "Save reading" });
  save.setAttribute("form", "reading");
  return [form, dock(save)];
}

function reading(n, answers) {
  screen({ voice: "measure", step: n + 2, part: ` · Reading ${n}`, title: "Measure now", back: () => position(n, POSITION.length - 1, answers) },
    para("Press start on the monitor. Stay still and do not talk. Then type the numbers it shows."),
    numbers(null, (top, bottom) => {
      visit.readings.push(makeReading(top, bottom, answers, Date.now()));
      n === 1 ? gap() : sheet();
    }));
}

// Corrects a typing mistake only. The time and the position result stay as they were.
function correct(i) {
  const r = visit.readings[i];
  screen({ step: 5, title: `Correct reading ${i + 1}`, back: sheet }, para("Change this only if it was typed wrong. Copy what the monitor showed."),
    numbers(r, (top, bottom) => { Object.assign(r, { top: Number(top), bottom: Number(bottom) }); sheet(); }));
}

function gap() {
  const box = el("div", { className: "time", role: "timer" });
  screen({ voice: "gap", step: 4, title: "Wait one minute" }, card(para("Keep sitting quietly. The second reading comes next."), box));
  countdown(seconds(GAP_SECONDS), box, () => position(2, 0, {}));
}

function sheet() {
  const name = { arm: "arm", back: "back", legs: "legs or feet" };
  const rows = visit.readings.map((r, i) => el("tr", {},
    el("th", { scope: "row" }, `Reading ${i + 1}`, el("small", { textContent: new Date(r.at).toLocaleTimeString("en-US", { timeStyle: "short" }) })),
    el("td", {}, el("b", { textContent: `${r.top}/${r.bottom}` }), " mmHg", el("small", { textContent: r.repeat ? `Repeat. Position problem: ${r.wrong.map((w) => name[w]).join(", ")}` : "Position: correct" }))));
  const paper = el("section", { className: "sheet" },
    el("h2", { textContent: "Blood pressure sheet" }),
    demo ? para("SAMPLE DATA. Not a real measurement.", "sample") : null,
    para(new Date(visit.readings[0].at).toLocaleDateString("en-US", { dateStyle: "long" })),
    el("table", {}, el("tbody", {}, rows)),
    para(`Equipment check: passed. Rested before measuring: ${demo ? "demo timer" : "5 minutes"}. Position confirmed by the helper.`),
    visit.readings.some((r) => r.repeat) ? para("“Repeat” means the position was not correct. The number is exactly what the monitor showed; measure again before relying on it.") : null,
    para("Take this sheet to your next clinic visit. It is not a diagnosis. Do not change your medicine because of it."));
  const finish = () => confirm("Did you print or copy the sheet?", "This phone will delete both readings. They cannot be recovered.", "Yes, delete them", "Go back", start);
  screen({ voice: "sheet", step: 5, title: "Take your sheet", end: false }, para("Print it, or copy it by hand. This phone will not keep it."), paper,
    card(button("Correct reading 1", () => correct(0), "sec"), button("Correct reading 2", () => correct(1), "sec")),
    dock(button("Finish", finish, "sec"), button("Print sheet", () => print())));
}

function blankSheets() {
  const one = () => el("section", { className: "sheet" },
    el("h2", { textContent: "Blood pressure sheet" }), para("Date: ______________________"),
    el("table", { className: "blank" }, el("thead", {}, el("tr", {}, ["Time", "SYS/DIA", "Position: correct or repeat"].map((t) => el("th", { textContent: t })))),
      el("tbody", {}, [1, 2].map(() => el("tr", {}, el("td", { textContent: " " }), el("td"), el("td"))))),
    para("Equipment check:  ☐ passed"), para("Rested 5 minutes:  ☐ yes"),
    para("Take this sheet to your next clinic visit. It is not a diagnosis. Do not change your medicine because of it."));
  screen({ title: "Blank paper sheets", back: start }, para("Print these where there is a printer and leave them at the shared point. Fill them in by hand."),
    one(), one(), dock(button("Print sheets", () => print())));
}

// Reloading or closing the page by accident would lose the readings.
addEventListener("beforeunload", (e) => { if (visit.readings.length) e.preventDefault(); });
start();
