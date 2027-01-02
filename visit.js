import {
  REST_SECONDS, GAP_SECONDS, EQUIPMENT, POSITION, LESSON,
  failed, secondsLeft, clock, checkNumbersCode, makeReading,
  simulateArmError, updatePointStats, calculateCumulativeErrors,
} from "./flow.js";
import { COPY, detectLang, saveLang, localeFor } from "./i18n.js";
import { GUIDE } from "./guide.js";
import { qrSvg } from "./qr.js";
import { say, hush } from "./voice.js";

const app = document.getElementById("app");
const headerEl = document.getElementById("header");
const demoBannerEl = document.getElementById("demo");

const params = new URLSearchParams(location.search);
let demo = params.has("demo");
let lang = detectLang();
let activeHomeTab = "guide";

const seconds = (s) => (demo ? 5 : s);
const t = () => COPY[lang];

// Patient readings stay strictly in RAM and are wiped on finish.
let visit, timer, lock, lockWanted = false, dialog, closeCamera;
let currentRerender = null, inVisit = false;
let spoken = { name: "", text: "" };

const memory = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v !== null && v !== undefined && v !== false ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* storage off */ } },
};
const BLOCKED = "monitor-blocked";
const BRIGHT = "bright-light";
const MUTED = "voice-off";
const STATS = "point-stats";

function speak(name, text = "") {
  spoken = { name, text };
  if (!name || memory.get(MUTED)) return hush();
  say(name, { lang, text });
}

function setBright(on) {
  document.documentElement.classList.toggle("bright", !!on);
  memory.set(BRIGHT, on ? true : null);
}
setBright(memory.get(BRIGHT));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const button = (text, onclick, className = "", pressed = null) => {
  const node = el("button", { type: "button", textContent: text, onclick, className });
  if (pressed !== null) node.setAttribute("aria-pressed", String(pressed));
  return node;
};
const para = (text, className = "") => el("p", { textContent: text, className });
// Answering a question redraws its list; this returns keyboard focus to the same button.
function keepFocus(list) {
  const original = list.replaceChildren.bind(list);
  list.replaceChildren = (...rows) => {
    const at = [...list.querySelectorAll("button")].indexOf(document.activeElement);
    original(...rows);
    if (at >= 0) list.querySelectorAll("button")[at]?.focus({ preventScroll: true });
  };
}
const card = (...content) => el("div", { className: "card" }, content);
const dock = (...buttons) => el("div", { className: "dock" }, buttons);

function svgNode(markup, className = "") {
  const wrap = document.createElement("div");
  if (className) wrap.className = className;
  wrap.innerHTML = markup;
  return wrap;
}

// Cut-out pictures, so the app's own colors are the background. To change one, replace the file or the path here,
// keep the same path in APP_FILES in sw.js, then run: node build-sw.mjs
const ART = {
  table: "img/arm-table.webp", lap: "img/arm-lap.webp", side: "img/arm-side.webp", // arm positions, one shared frame
  cuff: "img/step-cuff.webp", arm: "img/step-arm.webp", // people: they rest on the bottom edge
  battery: "img/step-battery.webp", damage: "img/step-damage.webp", // objects: they float
};
const thumb = (name) => el("img", { src: `img/thumb-${name}.webp`, alt: "", className: "thumb" });
const picture = (name, alt = "", className = "") => (ART[name] ? el("img", { src: ART[name], alt, className }) : null);

// Cloud-forest pictures. They only decorate, so screen readers skip them; the movement is in brand.css.
const nature = (name, className = "") => {
  const img = el("img", { src: `img/deco-${name}.webp`, alt: "", className: `deco ${className}`, draggable: false });
  img.setAttribute("aria-hidden", "true");
  return img;
};
// The same plants, pale and grainy, as a backdrop for the illustrations.
const MIST = { cuff: ["orchid", "heliconia"], arm: ["heliconia", "orchid"], battery: ["frog", "heliconia"], damage: ["orchid", "frog"] };
const mist = (name, side) => {
  const img = el("img", { src: `img/mist-${name}.webp`, alt: "", className: `mist ${side}`, draggable: false });
  img.setAttribute("aria-hidden", "true");
  return img;
};
const quetzal = () => el("div", { className: "quetzal" }, nature("quetzal-tail", "tail"), nature("quetzal"), el("i", { className: "blink" }));
const tile = (name) => el("div", { className: "nature-tile" }, nature(name, name));
const intro = (name, ...text) => el("div", { className: "intro" }, el("div", {}, text), tile(name));

// Lilac star and lime stamp: small paper-sticker accents.
function burst(big, small) {
  const pts = Array.from({ length: 36 }, (_, i) => {
    const a = (i * Math.PI) / 18, q = i % 2 ? 41 : 50;
    return `${(50 + q * Math.sin(a)).toFixed(1)},${(50 - q * Math.cos(a)).toFixed(1)}`;
  }).join(" ");
  const node = svgNode(`<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${pts}"/></svg>`, "burst");
  node.append(el("span", {}, el("b", { textContent: big }), el("small", { textContent: small })));
  return node;
}
function stamp(text) {
  const node = svgNode(`<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="59"/><path id="stamp-ring" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1 -90 0" fill="none"/><text textLength="276"><textPath></textPath></text></svg><svg class="stamp-heart" viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M8 11.5h2l1.2-2 1.6 4 1-2H16"/></svg>`, "stamp");
  node.querySelector("textPath").setAttribute("href", "#stamp-ring");
  node.querySelector("textPath").textContent = text;
  node.setAttribute("aria-hidden", "true");
  return node;
}

function renderHeader() {
  const c = t();
  document.documentElement.lang = lang;
  demoBannerEl.hidden = !demo;
  demoBannerEl.textContent = c.demoBanner;

  const isBright = document.documentElement.classList.contains("bright");
  const isMuted = !!memory.get(MUTED);

  const logoSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M9 11h2l1-2 1.5 4 1-2h1.5"/></svg>`;
  const brandBtn = el("button", {
    type: "button",
    className: "brand-mark",
    onclick: () => (inVisit || visit?.readings?.length ? endVisit() : start()),
  }, svgNode(logoSvg, "brand-icon"), el("span", { className: "brand-name", textContent: c.brand }));

  const demoBtn = el("button", {
    type: "button",
    className: `chip-btn demo-chip${demo ? " active" : ""}`,
    onclick: () => { demo = !demo; if (demo) visit.demo = true; renderHeader(); currentRerender?.(); },
  }, el("span", { className: "hide-xs", textContent: demo ? c.demoOn : c.demoOff }),
     el("span", { className: "only-xs", textContent: "Demo" }));
  demoBtn.setAttribute("aria-label", demo ? c.demoOn : c.demoOff);

  const voiceIcon = isMuted
    ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`
    : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
  const voiceBtn = el("button", {
    type: "button",
    className: "chip-btn icon-chip",
    onclick: () => {
      memory.set(MUTED, isMuted ? null : true);
      renderHeader();
      if (!memory.get(MUTED) && spoken.name) speak(spoken.name, spoken.text);
      else hush();
    },
  }, svgNode(voiceIcon, "chip-ico"), el("span", { className: "hide-xs", textContent: isMuted ? c.voiceOff : c.voiceOn }));
  voiceBtn.setAttribute("aria-label", isMuted ? c.voiceOff : c.voiceOn);

  const sunIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
  const brightBtn = el("button", {
    type: "button",
    className: `chip-btn icon-chip${isBright ? " active" : ""}`,
    onclick: () => { setBright(!isBright); renderHeader(); },
  }, svgNode(sunIcon, "chip-ico"), el("span", { className: "hide-xs", textContent: isBright ? c.brightOn : c.brightOff }));
  brightBtn.setAttribute("aria-label", isBright ? c.brightOn : c.brightOff);

  const langBtn = button(c.langToggle, () => {
    lang = lang === "es" ? "en" : "es";
    saveLang(lang);
    document.dispatchEvent(new CustomEvent("langchange", { detail: lang }));
    renderHeader();
    currentRerender?.();
  }, "chip-btn");
  langBtn.setAttribute("aria-label", c.langLabel);

  const nav = el("nav", { className: "header-nav" },
    [["simulator", c.home.tabSimulator], ["guide", c.home.tabGuide], ["hub", c.home.tabHub], ["evidence", c.home.tabEvidence]]
      .map(([id, label]) => button(label, () => goTo(id), "nav-link")));
  nav.setAttribute("aria-label", c.home.nav);

  headerEl.replaceChildren(
    el("div", { className: "header-inner" },
      nav,
      brandBtn,
      el("div", { className: "header-tools" }, demoBtn, voiceBtn, brightBtn, langBtn)));
}

// Home sections reached from the header.
function goTo(id) {
  if (id !== "simulator") { activeHomeTab = id; document.dispatchEvent(new Event("hometab")); }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id === "simulator" ? "posture" : "learn")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

function confirmModal(title, text, yes, no, action) {
  dialog?.remove();
  dialog = el("dialog", { onclose: () => { dialog?.remove(); dialog = null; } },
    el("h2", { textContent: title }),
    para(text),
    el("div", { className: "row-actions", style: "margin-top:16px" },
      button(no, () => dialog.close(), "sec"),
      button(yes, () => { dialog.close(); action(); })));
  dialog.setAttribute("aria-label", title);
  document.body.append(dialog);
  dialog.showModal();
}

const endVisit = () => {
  const c = t().endConfirm;
  confirmModal(c.title, c.body, c.yes, c.no, start);
};

async function acquireLock() {
  lockWanted = true;
  if (!navigator.wakeLock) return;
  try {
    const l = await navigator.wakeLock.request("screen");
    if (!lockWanted) { l.release().catch(() => {}); return; }
    lock = l;
  } catch { /* unsupported */ }
}

function releaseLock() {
  lockWanted = false;
  lock?.release().catch(() => {});
  lock = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && lockWanted && !lock) acquireLock();
});

function screen({ voice = "", voiceText = "", step = 0, part = "", title = "", back = null, end = step > 0, wide = false, art = "", calm = "", rerender = null }, ...content) {
  clearInterval(timer);
  releaseLock();
  dialog?.remove(); dialog = null;
  closeCamera?.(); closeCamera = null;
  currentRerender = rerender;
  voice ? speak(voice, voiceText) : hush();

  inVisit = step > 0;
  document.body.classList.toggle("quiet", !wide);
  document.body.classList.toggle("home", wide);

  const bar = el("span", { className: "bar" }, [1, 2, 3, 4, 5].map((n) => el("i", { className: n <= step ? "on" : "" })));
  bar.setAttribute("aria-hidden", "true");
  const c = t();
  const h1 = title ? el("h1", { textContent: title, tabIndex: -1 }) : null;

  const parts = [
    back || end ? el("nav", { className: "step-nav" },
      back ? button(c.back, back, "plain") : el("span"),
      end ? button(c.endVisit, endVisit, "plain") : null) : null,
    step ? el("div", { className: "progress" }, bar, el("p", { className: "step-label", textContent: c.stepOf(step, part) })) : null,
    h1,
    ...content.flat(),
  ].filter(Boolean);
  if (wide) app.replaceChildren(...parts);
  else app.replaceChildren(el("div", { className: `visit${ART[art] ? " has-art" : ""}${calm ? " calm" : ""}` },
    ART[art]
      ? el("div", { className: "backdrop" }, mist(MIST[art][0], "left"), mist(MIST[art][1], "right"))
      : nature(calm || "frog", "visit-deco"),
    ART[art] ? el("div", { className: `visit-art art-${art}`, ariaHidden: "true" }, picture(art)) : null,
    el("div", { className: "panel" }, parts)));

  scrollTo(0, 0);
  h1?.focus({ preventScroll: true });
}

function countdown(total, box, arcEl, done, from = Date.now()) {
  const circumference = 2 * Math.PI * 86;
  if (arcEl) {
    arcEl.style.strokeDasharray = String(circumference);
    arcEl.style.strokeDashoffset = "0";
  }
  acquireLock();
  const tick = () => {
    const elapsedMs = Date.now() - from;
    const left = secondsLeft(from, total, Date.now());
    box.textContent = clock(left);
    if (arcEl) {
      const ratio = Math.min(1, Math.max(0, elapsedMs / (total * 1000)));
      arcEl.style.strokeDashoffset = String(circumference * ratio);
    }
    if (!left) { clearInterval(timer); done(); }
  };
  tick();
  timer = setInterval(tick, 200);
}

function timerRing(initialText) {
  const box = el("div", { className: "time", role: "timer", textContent: initialText });
  const wrap = document.createElement("div");
  wrap.className = "timer-wrap";
  wrap.innerHTML = `<div class="timer-glow" aria-hidden="true"></div><svg class="timer-svg" viewBox="0 0 200 200" aria-hidden="true"><circle class="timer-track" cx="100" cy="100" r="86"/><circle class="timer-arc" cx="100" cy="100" r="86"/></svg>`;
  wrap.append(box);
  return { wrap, box, arc: wrap.querySelector(".timer-arc") };
}

// Arm positions compared in the ARMS trial (JAMA Internal Medicine 2024), with example values to move.
function armsSimulator({ heading = true } = {}) {
  const s = t().simulator;
  let baseSys = 126, baseDia = 78, pose = "side";

  // The three pictures share one frame, so stacking them lets only the arm seem to move.
  const pictures = LESSON.map((l) => picture(l.id, s.positions[l.id].name));
  const stage = el("div", { className: "sim-stage" }, mist("fern", "left"), mist("fern", "right"), pictures);
  const bubble = el("div", { className: "sim-bubble" });
  const sysOut = el("output"), diaOut = el("output");
  const sysInput = el("input", { type: "range", min: 95, max: 165, value: baseSys });
  const diaInput = el("input", { type: "range", min: 60, max: 105, value: baseDia });
  const name = el("h3", { className: "sim-name" });
  const detail = para("", "sim-detail");
  const reading = el("p", { className: "sim-reading" });
  const note = para("", "sim-note");
  const star = burst("", s.burstLabel);

  const tabs = el("div", { className: "pills" },
    LESSON.map((l) => button(s.positions[l.id].name, () => { pose = l.id; update(); })));

  function update() {
    [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", String(LESSON[i].id === pose)));
    const proj = simulateArmError(baseSys, baseDia, pose);
    const copy = s.positions[pose];
    pictures.forEach((img, i) => {
      const on = LESSON[i].id === pose;
      img.classList.toggle("on", on);
      img.setAttribute("aria-hidden", String(!on));
    });
    name.textContent = copy.name;
    detail.textContent = copy.detail;
    sysOut.textContent = baseSys;
    diaOut.textContent = baseDia;
    bubble.replaceChildren(el("b", { textContent: proj.deltaSys ? `+${proj.deltaSys}` : "0" }), el("small", { textContent: "mmHg" }));
    bubble.dataset.pose = pose;
    reading.replaceChildren(
      el("small", { textContent: s.measuredTitle }),
      el("b", { textContent: `${Math.round(proj.sys)}/${Math.round(proj.dia)}` }), " mmHg");
    const crossed = proj.crosses140 ? s.thresholdWarn140 : proj.crosses130 ? s.thresholdWarn130 : "";
    note.textContent = crossed ? `${crossed} ${s.thresholdSafe}` : s.thresholdSafe;
  }

  sysInput.oninput = () => { baseSys = Number(sysInput.value); if (baseDia >= baseSys - 15) { baseDia = Math.max(60, baseSys - 20); diaInput.value = baseDia; } update(); };
  diaInput.oninput = () => { baseDia = Number(diaInput.value); if (baseSys <= baseDia + 15) { baseSys = Math.min(165, baseDia + 20); sysInput.value = baseSys; } update(); };
  update();
  star.querySelector("b").textContent = `+${LESSON[2].top}`;

  return el("div", { className: "sim" },
    heading ? el("h2", { className: "display" },
      el("em", { textContent: s.titleA }), star, el("span", { textContent: s.titleB }), el("em", { textContent: s.titleC })) : null,
    tabs,
    el("div", { className: "sim-layout" },
      el("div", { className: "sim-picture" }, stage, bubble),
      el("div", { className: "sim-text" },
        name, detail, reading,
        el("fieldset", { className: "sim-controls" },
          el("legend", { textContent: s.tryIt }),
          el("label", {}, el("span", {}, s.sys, sysOut), sysInput),
          el("label", {}, el("span", {}, s.dia, diaOut), diaInput)),
        note,
        para(s.subtitle, "sim-source"))));
}

function communityHub() {
  const h = t().hub;
  const blocked = memory.get(BLOCKED);
  const stats = memory.get(STATS) || { visits: 0, cleanReadings: 0, totalReadings: 0, cameraChecks: 0 };
  const cleanPct = stats.totalReadings ? `${Math.round((stats.cleanReadings / stats.totalReadings) * 100)}%` : "—";
  const dateFmt = (ts) => new Date(ts).toLocaleDateString(localeFor(lang), { dateStyle: "medium" });

  const statusBanner = el("div", { className: `status-banner${blocked ? " blocked" : ""}` },
    el("div", {},
      el("span", { className: "status-pill", textContent: blocked ? h.statusBlocked : h.statusOk }),
      para(blocked ? h.statusBlockedSub(dateFmt(blocked.on)) : h.statusOkSub, "small")),
    blocked ? button(h.clearBlock, equipmentCheck, "sec") : null);

  const kpis = el("div", { className: "kpi-grid" },
    el("div", { className: "kpi-card" }, el("strong", { textContent: String(stats.visits) }), el("span", { textContent: h.kpiVisits })),
    el("div", { className: "kpi-card" }, el("strong", { textContent: cleanPct }), el("span", { textContent: h.kpiClean })),
    el("div", { className: "kpi-card" }, el("strong", { textContent: String(stats.cameraChecks) }), el("span", { textContent: h.kpiCamera })),
    el("div", { className: "kpi-card" }, el("strong", { textContent: h.kpiPrivacyVal }), el("span", { textContent: h.kpiPrivacy })));

  const tools = el("div", {},
    el("h3", { textContent: h.toolsTitle, style: "margin-top:16px" }),
    el("div", { className: "tool-links" },
      button(h.wallPoster, () => wallPoster()),
      button(t().home.blankSheets, blankSheets, "sec"),
      el("a", { href: "camera.html", className: "btn sec", textContent: t().home.cameraBench }),
      stats.visits > 0 ? button(h.resetStats, () => { memory.set(STATS, null); start(); }, "plain") : null));

  return el("div", {}, intro("frog", el("h2", { textContent: h.title }), para(h.subtitle)), statusBanner, kpis, tools);
}

function evidencePanel() {
  const e = t().evidence;
  return el("div", {},
    intro("orchid-branch", el("h2", { textContent: e.title })),
    el("div", { className: "evidence-grid" },
      e.cards.map((item) => el("div", { className: "evidence-card" },
        el("h3", { textContent: item.title }),
        para(item.body)))));
}

// 100% Offline Educational Health Guide (errors + stacked calculator, SYS/DIA, AHA ranges, myths, playbook)
function offlineGuidePanel() {
  const g = GUIDE[lang];

  // Interactive cumulative error calculator (pure educational math from flow.js)
  const presets = [[118, 76], [122, 78], [128, 82]];
  let baseIdx = 1;
  let picked = ["arm_side", "talking"];

  const chipWrap = el("div", { className: "calc-chips" });
  const presetWrap = el("div", { className: "calc-presets" });
  const deltaOut = el("span", { className: "calc-delta" });
  const readingOut = el("b", { className: "calc-reading" });
  const warnOut = para("", "calc-warn");
  const clearBtn = button(g.calcClear, () => { picked = []; renderCalc(); }, "plain calc-clear");

  function toggleFactor(id) {
    if (picked.includes(id)) {
      picked = picked.filter((x) => x !== id);
    } else {
      // Arm hanging and arm on lap cannot occur simultaneously.
      if (id === "arm_side") picked = picked.filter((x) => x !== "arm_lap");
      if (id === "arm_lap") picked = picked.filter((x) => x !== "arm_side");
      picked = [...picked, id];
    }
    renderCalc();
  }

  function renderCalc() {
    const [bSys, bDia] = presets[baseIdx];
    const res = calculateCumulativeErrors(bSys, bDia, picked);

    presetWrap.replaceChildren(
      el("span", { className: "calc-base-label", textContent: g.calcBaseLabel }),
      ...presets.map(([s, d], i) => button(`${s}/${d}`, () => { baseIdx = i; renderCalc(); }, "calc-preset", i === baseIdx)));

    chipWrap.replaceChildren(...g.errors.map((item) => {
      const on = res.ids.includes(item.id);
      const b = el("button", { type: "button", className: "calc-chip", onclick: () => toggleFactor(item.id) },
        el("span", { textContent: item.factor }),
        el("small", { textContent: item.impact }));
      b.setAttribute("aria-pressed", String(on));
      return b;
    }));

    if (res.count === 0) {
      deltaOut.textContent = g.calcNone;
      deltaOut.dataset.level = "ok";
      readingOut.textContent = `${bSys}/${bDia} mmHg`;
      warnOut.textContent = g.calcSafe;
    } else {
      deltaOut.textContent = g.calcShift(res.minDelta, res.maxDelta);
      deltaOut.dataset.level = res.crosses140 ? "high" : "warn";
      const lo = Math.round(res.projMinSys), hi = Math.round(res.projMaxSys);
      readingOut.textContent = lo === hi ? `${lo}/${bDia}+ mmHg` : `${lo}–${hi}/${bDia}+ mmHg`;
      const warn = res.crosses140 ? g.calcWarn140 : res.crosses130 ? g.calcWarn130 : "";
      warnOut.textContent = warn ? `${warn} ${g.calcSafe}` : g.calcSafe;
    }
    clearBtn.hidden = res.count === 0;
  }
  renderCalc();

  const calcBox = el("div", { className: "forest calc-box" },
    el("div", { className: "calc-head" },
      el("div", {}, el("h4", { textContent: g.calcTitle }), para(g.calcSub, "small")),
      presetWrap),
    chipWrap,
    el("div", { className: "calc-result" },
      el("div", { className: "calc-result-main" },
        el("small", { textContent: g.calcShownLabel }),
        readingOut,
        deltaOut),
      el("div", { className: "calc-result-foot" }, warnOut, clearBtn)));

  const errorCards = el("div", { className: "guide-errors" },
    g.errors.map((item) => el("details", { className: "guide-err-card" },
      el("summary", {},
        el("span", { className: "guide-err-name", textContent: item.factor }),
        el("span", { className: "guide-err-badge", textContent: item.impact })),
      para(item.tip, "guide-err-tip"))));

  const understandCards = el("div", { className: "guide-duo" },
    el("div", { className: "guide-mini coral" }, el("h3", { textContent: g.sysTitle }), para(g.sysBody, "small")),
    el("div", { className: "guide-mini sage" }, el("h3", { textContent: g.diaTitle }), para(g.diaBody, "small")),
    el("div", { className: "guide-mini ai" }, el("h3", { textContent: g.twoTitle }), para(g.twoBody, "small")));

  const rangesList = el("div", { className: "range-list" },
    g.ranges.map((r) => el("div", { className: `range-row ${r.tone}` },
      el("div", { className: "range-top" },
        el("strong", { textContent: r.label }),
        el("span", { className: "range-pill", textContent: `${r.range} mmHg` })),
      para(r.action, "small"))));

  const mythList = el("div", { className: "myth-list" },
    g.myths.map((m, idx) => el("details", { className: "myth-item", open: idx === 0 },
      el("summary", { textContent: m.myth }),
      para(m.fact, "myth-fact"))));

  const playbookGrid = el("div", { className: "playbook-grid" },
    g.playbook.map((p) => el("div", { className: "playbook-card" },
      el("h3", { textContent: p.step }),
      para(p.desc, "small"))));

  return el("div", { className: "guide-wrap" },
    intro("heliconia", el("h2", { textContent: g.title }), para(g.subtitle)),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secErrors }),
      para(g.secErrorsSub, "small"),
      calcBox,
      errorCards),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secUnderstand }),
      understandCards),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secRanges }),
      para(g.rangesNote, "small"),
      rangesList),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secMyths }),
      mythList),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secPlaybook }),
      para(g.playbookSub, "small"),
      playbookGrid),

    para(g.disclaimer, "small guide-disclaimer"));
}

let drawHomeTab = null;
document.addEventListener("hometab", () => drawHomeTab?.());

function start() {
  visit = { equipment: {}, readings: [], usedCamera: false, demo };
  const h = t().home;

  const beginVisit = () => (memory.get(BLOCKED) ? stopped() : equipmentCheck());
  const startDemoVisit = () => {
    demo = visit.demo = true;
    renderHeader();
    equipmentCheck();
  };

  const need = (label, value) => el("div", { className: "need" }, el("dt", { textContent: label }), el("dd", { textContent: value }));
  const startBtn = el("button", { type: "button", className: "split", onclick: beginVisit },
    el("span", { textContent: h.ctaTime }), el("span", { textContent: h.ctaStart }));

  const heroSection = el("section", { className: "hero" },
    el("div", { className: "hero-picture" }, quetzal()),
    nature("fern", "hero-fern"),
    el("div", { className: "hero-card" },
      stamp(h.stamp),
      el("h1", { tabIndex: -1 }, h.titleTop, " ", el("em", { textContent: h.titleMain }), " ", el("span", { textContent: h.titleEnd })),
      para(h.lead, "lead"),
      el("dl", { className: "needs" }, need(h.needTime, h.needTimeVal), need(h.needKit, h.needKitVal)),
      startBtn,
      button(h.ctaDemo, startDemoVisit, "text-link"),
      para(h.scopeNote, "scope")));

  const emergency = el("section", { className: "emergency" },
    el("div", {}, el("h2", { textContent: h.emergencyTitle }), para(h.emergencyBody)),
    el("a", { className: "btn", href: "tel:911", textContent: h.emergencyCall }));

  const posture = el("section", { className: "band forest", id: "posture" },
    el("div", { className: "wrap" },
      armsSimulator(),
      button(h.hwBtn, () => armCamera(1, {}, { standalone: true }), "line")),
    nature("orchid-white", "stem left"), nature("orchid-lilac", "stem right"));

  const tabContent = el("div", {});
  const tabDefs = [
    ["guide", h.tabGuide],
    ["hub", h.tabHub],
    ["evidence", h.tabEvidence],
  ];
  const tabBar = el("div", { className: "pills" },
    tabDefs.map(([id, label]) => button(label, () => { activeHomeTab = id; drawTab(); })));

  function drawTab() {
    [...tabBar.children].forEach((b, i) => b.setAttribute("aria-pressed", String(tabDefs[i][0] === activeHomeTab)));
    if (activeHomeTab === "guide") tabContent.replaceChildren(offlineGuidePanel());
    else if (activeHomeTab === "hub") tabContent.replaceChildren(communityHub());
    else tabContent.replaceChildren(evidencePanel());
  }
  drawTab();
  drawHomeTab = drawTab;

  screen({ wide: true, rerender: start },
    heroSection,
    emergency,
    posture,
    el("section", { className: "band cream", id: "learn" },
      el("div", { className: "wrap" },
        el("h2", { className: "display" }, el("span", { textContent: h.learnA }), el("em", { textContent: h.learnB })),
        tabBar, tabContent)));
}

// Step 1: Fast 1-screen equipment checklist (5 seconds instead of 4 slow screens)
function equipmentCheck() {
  const eq = t().equipment;
  const list = el("div", { className: "check-list" });
  const nextBtn = button(eq.continueBtn, () => {
    if (!visit.demo) memory.set(BLOCKED, null); // a demo never changes the real monitor status
    rest();
  });

  function renderRows() {
    const allOk = EQUIPMENT.every((item) => visit.equipment[item.id] === true);
    nextBtn.disabled = !allOk;
    nextBtn.textContent = allOk ? eq.continueBtn : eq.progress(EQUIPMENT.filter((i) => visit.equipment[i.id] === true).length, EQUIPMENT.length);

    list.replaceChildren(...EQUIPMENT.map((item) => {
      const copy = eq.items[item.id];
      const isOk = visit.equipment[item.id] === true;
      return el("div", { className: `check-row${isOk ? " ok" : ""}` },
        el("div", { className: "check-head" },
          thumb(item.id), el("div", {}, el("h3", { textContent: copy.ask }), para(copy.help))),
        el("div", { className: "check-controls" },
          button(eq.okBtn, () => { visit.equipment[item.id] = true; renderRows(); }, "pick-ok", isOk),
          button(item.id === "cuff" ? eq.cuffFailBtn : eq.failBtn, () => {
            visit.equipment[item.id] = false;
            if (item.id === "cuff") return wrongCuff();
            if (!visit.demo) memory.set(BLOCKED, { on: Date.now(), problems: [item.id] });
            stopped();
          }, "pick-no", visit.equipment[item.id] === false)));
    }));
  }
  keepFocus(list);
  renderRows();

  const demoAll = demo
    ? button(eq.demoCheckAll, () => {
      for (const item of EQUIPMENT) visit.equipment[item.id] = true;
      renderRows();
    }, "sec")
    : null;

  screen({
    voice: "cuff",
    voiceText: eq.lead,
    step: 1,
    part: eq.part,
    title: eq.title,
    art: "cuff",
    back: start,
    end: false,
    rerender: equipmentCheck,
  },
  para(eq.lead),
  list,
  dock(demoAll, nextBtn));
}

function wrongCuff() {
  const eq = t().equipment;
  screen({
    voice: "wrong-cuff",
    voiceText: `${eq.wrongCuffTitle}. ${eq.wrongCuffBody}`,
    title: eq.wrongCuffTitle,
    art: "cuff",
    back: equipmentCheck,
    rerender: wrongCuff,
  },
  card(para(eq.wrongCuffBody)),
  dock(button(eq.backToStart, start, "sec"), button(eq.checkAnotherCuff, equipmentCheck)));
}

function stopped() {
  const eq = t().equipment;
  const b = (!visit.demo && memory.get(BLOCKED)) || { on: Date.now(), problems: failed(EQUIPMENT, visit.equipment).map((p) => p.id) };
  const dateStr = new Date(b.on).toLocaleDateString(localeFor(lang), { dateStyle: "medium" });
  screen({
    voice: "stopped",
    voiceText: `${eq.stoppedTitle}. ${eq.stoppedBanner}.`,
    title: eq.stoppedTitle,
    art: "damage",
    rerender: stopped,
  },
  el("div", { className: "stop", textContent: eq.stoppedBanner }),
  card(
    b.problems.map((p) => el("p", {}, el("strong", { textContent: eq.stoppedReasons[p] || p }))),
    para(eq.stoppedMeta(dateStr))),
  dock(button(eq.backToStart, start, "sec"), button(eq.checkAgain, equipmentCheck)));
}

// Step 2: Calm Headspace-style breathing countdown + ARMS simulator
function rest(startedAt = 0) {
  const r = t().rest;
  const safeBack = () => (startedAt
    ? confirmModal(r.leaveTitle, r.leaveBody, r.leaveYes, r.leaveNo, equipmentCheck)
    : equipmentCheck());

  if (!startedAt) {
    return screen({
      voice: "rest", voiceText: [r.intro, ...r.prepare].join(" "), step: 2, title: r.title, calm: "orchid-branch", back: safeBack, rerender: () => rest(),
    },
    para(r.intro),
    el("ul", { className: "prep" }, r.prepare.map((line) => el("li", { textContent: line }))),
    dock(button(r.startBtn, () => rest(Date.now()))));
  }

  // The start time is passed along, so changing the language does not restart the rest.
  const ring = timerRing("");
  screen({
    voice: "resting", voiceText: r.restingLead, step: 2, title: r.title, calm: "orchid-branch", back: safeBack, rerender: () => rest(startedAt),
  },
  para(r.restingLead),
  ring.wrap,
  el("section", { className: "forest inset" }, el("h2", { textContent: r.learnWhile }), armsSimulator({ heading: false })));
  countdown(seconds(REST_SECONDS), ring.box, ring.arc, () => positionCheck(1, {}), startedAt);
}

// Step 3 & 4: Unified Posture + Prominent On-Device AI Camera Card
function positionCheck(n, answers) {
  const pos = t().position;
  const list = el("div", { className: "check-list" });
  const nextBtn = button(pos.continueBtn, () => reading(n, answers), "sage");

  function renderRows() {
    const allAnswered = POSITION.every((item) => answers[item.id] === true || answers[item.id] === false);
    nextBtn.disabled = !allAnswered;
    nextBtn.textContent = allAnswered ? pos.continueBtn : pos.progress(POSITION.filter((i) => typeof answers[i.id] === "boolean").length, POSITION.length);

    list.replaceChildren(...POSITION.map((item) => {
      const copy = pos.items[item.id];
      const val = answers[item.id];
      const cls = val === true ? " ok" : val === false ? " issue" : "";
      return el("div", { className: `check-row${cls}` },
        el("div", { className: "check-head" },
          thumb(item.id), el("div", {}, el("h3", { textContent: copy.ask }), para(copy.fix))),
        el("div", { className: "check-controls" },
          button(pos.okBtn, () => { answers[item.id] = true; renderRows(); }, "pick-ok", val === true),
          button(pos.issueBtn, () => {
            answers[item.id] = false;
            speak(`fix-${item.id}`, copy.fix);
            renderRows();
          }, "pick-no", val === false)),
        val === false ? para(pos.repeatHint, "fix-note") : null);
    }));
  }
  keepFocus(list);
  renderRows();

  const aiCard = el("button", {
    type: "button",
    className: "ai-cta",
    onclick: () => armCamera(n, answers),
  }, el("span", { textContent: pos.aiBtn }), el("small", { textContent: pos.aiSub }));

  const demoAll = demo
    ? button(pos.demoConfirm, () => {
      for (const item of POSITION) answers[item.id] = true;
      renderRows();
    }, "sec")
    : null;

  screen({
    voice: "arm",
    voiceText: pos.lead,
    step: n + 2,
    part: pos.part(n),
    title: pos.title(n),
    art: "arm",
    rerender: () => positionCheck(n, answers),
  },
  para(pos.lead),
  aiCard,
  list,
  dock(demoAll, nextBtn));
}

// On-device MediaPipe arm height guide
function armCamera(n, answers, { standalone = false } = {}) {
  const cam = t().camera;
  const video = el("video", { muted: true, playsInline: true });
  const canvas = el("canvas", { id: "overlay" });
  const message = el("div", { id: "message", textContent: cam.opening });
  message.setAttribute("role", "status");
  const detail = el("div", { id: "detail" });

  let front = false, open = true, busy = false, last = -1, recent = [], shown = "";
  const back = () => (standalone ? start() : positionCheck(n, answers));
  const show = (text, state = "", more = "") => {
    message.textContent = text;
    message.dataset.state = state;
    detail.textContent = more;
  };
  const stop = () => video.srcObject?.getTracks().forEach((tr) => tr.stop());

  async function begin() {
    if (busy) return;
    busy = true;
    try {
      const pose = await import("./pose.js");
      const { analyze, summarize } = await import("./rule.js");
      if (!open) return;
      await pose.openCamera(video, front);
      if (!open) return stop();
      show(cam.loading);
      await pose.loadDetector();
      if (!open) return stop();

      const look = () => {
        if (!open) return;
        requestAnimationFrame(look);
        if (busy || video.readyState < 2 || !video.videoWidth || video.currentTime === last) return;
        last = video.currentTime;
        const now = performance.now();
        let points;
        try {
          points = pose.detector.detectForVideo(video, now).landmarks[0];
        } catch (err) {
          show(cam.detectErr, "", String(err?.message || err));
          return;
        }
        const result = analyze(points, video.videoWidth, video.videoHeight);
        pose.draw(canvas, video, points, result);
        recent = [...recent.filter((f) => now - f.now < 2000), { ...result, now }];
        const summary = summarize(recent);
        if (recent.length < 3) return;

        let more = "";
        if (summary.state === "unclear") {
          const lastUnclear = [...recent].reverse().find((f) => f.reason);
          more = lastUnclear ? (cam.reasons[lastUnclear.reason] || "") : "";
        } else if (summary.drop !== null) {
          more = cam.dropLabel(summary.drop);
        }

        if (summary.state !== shown) {
          shown = summary.state;
          if (shown === "good") visit.usedCamera = true;
          const spokenLabel = cam[summary.state] || cam.unclear;
          show(spokenLabel, summary.state, more);
          speak(summary.state, spokenLabel);
        } else {
          detail.textContent = more;
        }
      };
      if (last < 0) { last = 0; look(); }
    } catch (e) {
      const msg = cam.errors[e?.name] || cam.errors.generic;
      if (open) show(msg, "", cam.fallbackHint);
    } finally {
      busy = false;
    }
  }

  screen({
    voice: "camera",
    voiceText: cam.reasons.sideways,
    step: standalone ? 0 : n + 2,
    part: standalone ? "" : t().position.part(n),
    title: cam.title,
    back,
    end: !standalone,
    rerender: () => armCamera(n, answers, { standalone }),
  },
  el("section", {},
    el("div", { id: "stage" }, video, canvas),
    message,
    detail,
    para(cam.disclaimer, "small"),
    dock(
      button(cam.switchCam, () => {
        if (busy) return;
        front = !front;
        recent = [];
        shown = "";
        begin();
      }, "sec"),
      button(standalone ? t().equipment.backToStart : cam.confirmBtn, back))));

  closeCamera = () => { open = false; stop(); };
  begin();
}

function numbers(draft, done, { sampleIndex = 1 } = {}) {
  const m = t().measure;
  const field = (text, value) => {
    const input = el("input", { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off", value });
    return [el("label", {}, text, input), input];
  };
  const [topLabel, top] = field(m.sysLabel, draft.top);
  const [bottomLabel, bottom] = field(m.diaLabel, draft.bottom);
  const error = el("p", { className: "error", role: "alert" });
  top.oninput = () => { draft.top = top.value; };
  bottom.oninput = () => { draft.bottom = bottom.value; };

  const demoFill = demo
    ? button(m.fillSample, () => {
      top.value = sampleIndex === 1 ? "124" : "120";
      bottom.value = sampleIndex === 1 ? "79" : "77";
      Object.assign(draft, { top: top.value, bottom: bottom.value });
      error.textContent = "";
    }, "sec")
    : null;

  const form = el("form", {
    id: "reading",
    className: "numbers",
    noValidate: true,
    onsubmit(e) {
      e.preventDefault();
      const code = checkNumbersCode(top.value, bottom.value);
      if (code) {
        error.textContent = m.errors[code];
        error.scrollIntoView({ block: "center" });
      } else {
        done(top.value.trim(), bottom.value.trim());
      }
    },
  }, error, el("div", { className: "pair" }, topLabel, bottomLabel), demoFill);

  const save = el("button", { type: "submit", textContent: m.save });
  save.setAttribute("form", "reading");
  return [form, dock(save)];
}

function reading(n, answers, draft = { top: "", bottom: "" }) {
  const m = t().measure;
  screen({
    voice: "measure",
    voiceText: m.lead,
    step: n + 2,
    part: t().position.part(n),
    title: m.title,
    art: "battery",
    back: () => positionCheck(n, answers),
    rerender: () => reading(n, answers, draft),
  },
  para(m.lead),
  numbers(draft, (top, bottom) => {
    visit.readings.push(makeReading(top, bottom, answers, Date.now()));
    n === 1 ? gap() : sheet();
  }, { sampleIndex: n }));
}

function correct(i, draft = { top: visit.readings[i].top, bottom: visit.readings[i].bottom }) {
  const m = t().measure;
  const r = visit.readings[i];
  screen({
    step: 5,
    title: m.correctTitle(i + 1),
    art: "battery",
    back: sheet,
    rerender: () => correct(i, draft),
  },
  para(m.correctLead),
  numbers(draft, (top, bottom) => {
    Object.assign(r, { top: Number(top), bottom: Number(bottom) });
    sheet();
  }, { sampleIndex: i + 1 }));
}

function gap(startedAt = Date.now()) {
  const g = t().gap;
  const ring = timerRing("");
  screen({
    voice: "gap",
    voiceText: g.lead,
    step: 4,
    title: g.title,
    calm: "heliconia",
    rerender: () => gap(startedAt),
  }, para(g.lead), ring.wrap);
  countdown(seconds(GAP_SECONDS), ring.box, ring.arc, () => positionCheck(2, {}), startedAt);
}

function buildPlainSummary() {
  const d = new Date(visit.readings[0].at), two = (v) => String(v).padStart(2, "0");
  const dateIso = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; // local day, not UTC
  const allClean = visit.readings.length === 2 && visit.readings.every((r) => !r.repeat);
  const avgLine = allClean
    ? `Avg: ${Math.round((visit.readings[0].top + visit.readings[1].top) / 2)}/${Math.round((visit.readings[0].bottom + visit.readings[1].bottom) / 2)} mmHg`
    : null;
  return [
    `PUNTO DE PRESION (${visit.demo ? "DEMO" : "CLINIC SHEET"})`,
    `Date: ${dateIso}`,
    ...visit.readings.map((r, i) => {
      const time = new Date(r.at).toTimeString().slice(0, 5);
      return `R${i + 1} ${time}: ${r.top}/${r.bottom} mmHg [${r.repeat ? "REPEAT:" + r.wrong.join("+") : "OK"}]`;
    }),
    avgLine,
    `Protocol: Eq=OK Rest=${visit.demo ? "demo" : "5m"} Cam=${visit.usedCamera ? "yes" : "no"}`,
    "Not a diagnosis.",
  ].filter(Boolean).join("\n");
}

function showQr(text) {
  const s = t().sheet;
  dialog?.remove();
  dialog = el("dialog", { className: "qr-dialog", onclose: () => { dialog?.remove(); dialog = null; } },
    el("h2", { textContent: s.qrTitle }), svgNode(qrSvg(text, { label: s.qrTitle }), "qr-large"), para(s.qrHint),
    button(s.qrClose, () => dialog.close()));
  dialog.setAttribute("aria-label", s.qrTitle);
  document.body.append(dialog);
  dialog.showModal();
}

function sheet() {
  const s = t().sheet;
  const loc = localeFor(lang);
  const allClean = visit.readings.length === 2 && visit.readings.every((r) => !r.repeat);
  const avgSys = allClean ? Math.round((visit.readings[0].top + visit.readings[1].top) / 2) : null;
  const avgDia = allClean ? Math.round((visit.readings[0].bottom + visit.readings[1].bottom) / 2) : null;

  const rows = visit.readings.map((r, i) => el("tr", {},
    el("th", { scope: "row" },
      s.readingLabel(i + 1),
      el("small", { textContent: new Date(r.at).toLocaleTimeString(loc, { timeStyle: "short" }) })),
    el("td", {},
      el("b", { textContent: `${r.top}/${r.bottom}` }), " mmHg",
      el("div", {}, el("span", {
        className: r.repeat ? "badge-repeat" : "badge-ok",
        textContent: r.repeat ? s.posRepeat(r.wrong.map((w) => s.partNames[w]).join(", ")) : s.posOk,
      })))));

  if (allClean) {
    rows.push(el("tr", {},
      el("th", { scope: "row" }, s.averageLabel, el("small", { textContent: s.averageNote })),
      el("td", {}, el("b", { textContent: `${avgSys}/${avgDia}` }), " mmHg")));
  }

  const summaryText = buildPlainSummary();
  const qrWrap = el("button", { type: "button", className: "qr-box", onclick: () => showQr(summaryText) });
  qrWrap.innerHTML = qrSvg(summaryText, { label: s.qrTitle });
  qrWrap.setAttribute("aria-label", s.qrOpen);
  qrWrap.append(el("span", { textContent: s.qrTitle }), el("small", { textContent: s.qrSub }));

  const paper = el("section", { className: "sheet" },
    el("div", { className: "sheet-header" },
      el("div", {},
        el("h2", { textContent: s.sheetTitle }),
        para(new Date(visit.readings[0].at).toLocaleDateString(loc, { dateStyle: "long" }), "sheet-date")),
      visit.demo ? el("span", { className: "sample-badge", textContent: s.sampleBadge }) : null),
    el("table", {}, el("tbody", {}, rows)),
    el("div", { className: "sheet-footer" },
      el("div", {},
        para(s.protocolLine(visit.demo, visit.usedCamera), "small"),
        visit.readings.some((r) => r.repeat) ? para(s.repeatExplain, "small") : null,
        para(s.disclaimer, "small")),
      qrWrap));

  const shareBtn = button(s.shareBtn, async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: s.sheetTitle, text: summaryText });
        shareBtn.textContent = s.shared;
        setTimeout(() => { shareBtn.textContent = s.shareBtn; }, 2200);
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(summaryText);
      shareBtn.textContent = s.shareFallback;
      setTimeout(() => { shareBtn.textContent = s.shareBtn; }, 2600);
    } catch { shareBtn.textContent = s.copyFailed; }
  }, "sage");

  const copyBtn = button(s.copyBtn, async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      copyBtn.textContent = s.copied;
      setTimeout(() => { copyBtn.textContent = s.copyBtn; }, 2200);
    } catch { copyBtn.textContent = s.copyFailed; }
  }, "sec");

  const finish = () => confirmModal(s.finishTitle, s.finishBody, s.finishYes, s.finishNo, () => {
    memory.set(STATS, updatePointStats(memory.get(STATS), {
      readings: visit.readings,
      usedCamera: visit.usedCamera,
      demo: visit.demo,
    }));
    start();
  });

  screen({
    voice: "sheet",
    voiceText: s.lead,
    step: 5,
    title: s.title,
    end: false,
    rerender: sheet,
  },
  para(s.lead),
  paper,
  el("div", { className: "row-actions" },
    shareBtn,
    copyBtn,
    button(s.correct1, () => correct(0), "sec"),
    button(s.correct2, () => correct(1), "sec")),
  dock(button(s.finish, finish, "sec"), button(s.print, () => print())));
}

function blankSheets() {
  const b = t().blank;
  const s = t().sheet;
  const one = () => el("section", { className: "sheet" },
    el("h2", { textContent: s.sheetTitle }),
    para(b.date),
    el("table", { className: "blank" },
      el("thead", {}, el("tr", {}, b.cols.map((col) => el("th", { textContent: col })))),
      el("tbody", {}, [1, 2].map(() => el("tr", {}, el("td", { textContent: " " }), el("td"), el("td"))))),
    para(b.eq),
    para(b.rest),
    para(s.disclaimer, "small"));

  screen({
    title: b.title,
    back: start,
    rerender: blankSheets,
  }, para(b.lead), one(), one(), dock(button(b.printBtn, () => print())));
}

function wallPoster(placeName = "") {
  const p = t().poster;
  const liveUrl = location.protocol === "https:"
    ? new URL("./", location.href).href
    : "https://marie-lucy.github.io/Punto-de-presion/";

  const placeEl = el("p", { className: "poster-place", textContent: placeName.trim() || p.defaultPlace });
  const placeInput = el("input", {
    type: "text",
    value: placeName,
    maxLength: 70,
    placeholder: p.placePlaceholder,
    oninput() {
      placeName = placeInput.value;
      placeEl.textContent = placeName.trim() || p.defaultPlace;
    },
  });

  const qrSvgWrap = svgNode(qrSvg(liveUrl, { label: p.qrTitle }), "poster-qr-svg");

  const poster = el("section", { className: "sheet poster-sheet" },
    el("header", { className: "poster-head" },
      el("div", { className: "poster-kicker" },
        el("span", { className: "poster-brand", textContent: t().brand }),
        placeEl),
      el("h2", { textContent: p.heading }),
      para(p.subheading, "poster-sub")),
    el("div", { className: "poster-grid" },
      p.rules.map((r) => el("div", { className: "poster-rule" },
        thumb(r.img),
        el("div", {},
          el("span", { className: "poster-num", textContent: r.num }),
          el("h3", { textContent: r.title }),
          para(r.desc, "small"))))),
    el("div", { className: "poster-911" },
      el("strong", { textContent: p.emergencyTitle }),
      para(p.emergencyBody, "small")),
    el("div", { className: "poster-qr" },
      qrSvgWrap,
      el("div", {},
        el("h3", { textContent: p.qrTitle }),
        para(p.qrDesc, "small"),
        el("p", { className: "poster-url", textContent: liveUrl.replace(/^https?:\/\//, "").replace(/\/$/, "") }))),
    para(p.footer, "small poster-foot"));

  const controls = el("div", { className: "poster-controls" },
    el("label", {}, p.placeLabel, placeInput));

  screen({
    title: p.title,
    back: () => { activeHomeTab = "hub"; start(); },
    rerender: () => wallPoster(placeName),
  }, para(p.lead), controls, poster, dock(button(p.printBtn, () => print())));
}

addEventListener("beforeunload", (e) => { if (visit?.readings?.length) e.preventDefault(); });
renderHeader();
start();
