import {
  REST_SECONDS, GAP_SECONDS, EQUIPMENT, POSITION, LESSON,
  failed, secondsLeft, clock, checkNumbersCode, makeReading,
  simulateArmError, updatePointStats,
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
let activeHomeTab = "simulator";

const seconds = (s) => (demo ? 5 : s);
const t = () => COPY[lang];

// Patient readings stay strictly in RAM and are wiped on finish.
let visit, timer, lock, lockWanted = false, dialog, closeCamera;
let currentRerender = null;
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
const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });
const para = (text, className = "") => el("p", { textContent: text, className });
const card = (...content) => el("div", { className: "card" }, content);
const dock = (...buttons) => el("div", { className: "dock" }, buttons);

function svgNode(markup, className = "") {
  const wrap = document.createElement("div");
  if (className) wrap.className = className;
  wrap.innerHTML = markup;
  return wrap;
}

// Editorial minimalist arm-angle visualizer (Clue / Headspace aesthetic — zero clay cartoons)
function armAngleSvg(pose = "table") {
  const cfg = {
    table: { elbow: [152, 114], wrist: [226, 112], cuff: [130, 95], rot: -34, accent: "#257a5e", pill: "0 mmHg", tableOp: 1 },
    lap:   { elbow: [136, 136], wrist: [204, 150], cuff: [122, 106], rot: -15, accent: "#d97706", pill: "+3.9 mmHg", tableOp: 0.2 },
    side:  { elbow: [110, 146], wrist: [110, 198], cuff: [109, 111], rot: 0,   accent: "#e55b46", pill: "+6.5 mmHg", tableOp: 0.2 },
  }[pose] || {};
  const heartY = 95;
  return `<svg viewBox="0 0 320 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${pose}">
    <!-- Soft organic backdrop blobs -->
    <circle cx="88" cy="112" r="76" fill="#ffffff" opacity="0.72"/>
    <circle cx="242" cy="84" r="52" fill="${cfg.accent}" opacity="0.09"/>
    <!-- Heart level dashed reference -->
    <line x1="34" y1="${heartY}" x2="294" y2="${heartY}" stroke="${cfg.accent}" stroke-width="2" stroke-dasharray="5 5" opacity="0.8"/>
    <g transform="translate(26, ${heartY - 12})">
      <circle cx="12" cy="12" r="11" fill="#ffffff" stroke="${cfg.accent}" stroke-width="1.8"/>
      <path d="M12 16.4S7.2 13.3 7.2 10.2c0-1.6 1.2-2.6 2.6-2.6 1 0 1.8.5 2.2 1.3.4-.8 1.2-1.3 2.2-1.3 1.4 0 2.6 1 2.6 2.6 0 3.1-4.8 6.2-4.8 6.2z" fill="${cfg.accent}"/>
    </g>
    <!-- Minimalist table line -->
    <g opacity="${cfg.tableOp}">
      <line x1="176" y1="124" x2="286" y2="124" stroke="#c8bdb0" stroke-width="6" stroke-linecap="round"/>
      <rect x="234" y="101" width="38" height="20" rx="6" fill="#ffffff" stroke="#1e1916" stroke-width="2"/>
      <circle cx="261" cy="111" r="3.2" fill="#e55b46"/>
    </g>
    <!-- Editorial silhouette: head + torso -->
    <circle cx="108" cy="40" r="19" fill="#e5c7b2"/>
    <path d="M84 74 C84 62 132 62 132 74 L132 160 C132 172 84 172 84 160 Z" fill="#1e1916"/>
    <!-- Arm line (shoulder -> elbow -> wrist) -->
    <path d="M108 78 L${cfg.elbow[0]} ${cfg.elbow[1]} L${cfg.wrist[0]} ${cfg.wrist[1]}" fill="none" stroke="#e5c7b2" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Cuff band -->
    <g transform="translate(${cfg.cuff[0]}, ${cfg.cuff[1]}) rotate(${cfg.rot})">
      <rect x="-11" y="-13" width="22" height="26" rx="6" fill="#ffffff" stroke="${cfg.accent}" stroke-width="2.5"/>
      <line x1="-11" y1="0" x2="11" y2="0" stroke="${cfg.accent}" stroke-width="3"/>
    </g>
    <!-- Pose joint nodes (MediaPipe cue) -->
    <circle cx="108" cy="78" r="4" fill="#6849b8"/>
    <circle cx="${cfg.elbow[0]}" cy="${cfg.elbow[1]}" r="4" fill="#6849b8"/>
    <circle cx="108" cy="156" r="4" fill="#6849b8"/>
    <!-- Delta pill -->
    <g transform="translate(198, 22)">
      <rect width="98" height="28" rx="14" fill="${cfg.accent}"/>
      <text x="49" y="18.5" text-anchor="middle" fill="#ffffff" font-family="-apple-system,sans-serif" font-size="12" font-weight="700">${cfg.pill}</text>
    </g>
  </svg>`;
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
    onclick: () => (visit?.readings?.length ? endVisit() : start()),
  }, svgNode(logoSvg, "brand-icon"), el("span", { className: "brand-name", textContent: c.brand }));

  const demoBtn = el("button", {
    type: "button",
    className: `chip-btn demo-chip${demo ? " active" : ""}`,
    onclick: () => { demo = !demo; renderHeader(); currentRerender?.(); },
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

  headerEl.replaceChildren(
    el("div", { className: "header-inner" },
      brandBtn,
      el("div", { className: "header-tools" }, demoBtn, voiceBtn, brightBtn, langBtn)));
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

function screen({ voice = "", voiceText = "", step = 0, part = "", title = "", back = null, end = step > 0, wide = false, rerender = null }, ...content) {
  clearInterval(timer);
  releaseLock();
  dialog?.remove(); dialog = null;
  closeCamera?.(); closeCamera = null;
  currentRerender = rerender;
  voice ? speak(voice, voiceText) : hush();

  document.body.classList.toggle("quiet", step > 0);
  app.classList.toggle("narrow", !wide);

  const bar = el("span", { className: "bar" }, [1, 2, 3, 4, 5].map((n) => el("i", { className: n <= step ? "on" : "" })));
  bar.setAttribute("aria-hidden", "true");
  const c = t();
  const h1 = title ? el("h1", { textContent: title, tabIndex: -1 }) : null;

  app.replaceChildren(...[
    back || end ? el("nav", { className: "step-nav" },
      back ? button(c.back, back, "plain") : el("span"),
      end ? button(c.endVisit, endVisit, "plain") : null) : null,
    step ? el("div", {}, bar, el("p", { className: "step-label", textContent: c.stepOf(step, part) })) : null,
    h1,
    ...content.flat(),
  ].filter(Boolean));

  scrollTo(0, 0);
  h1?.focus({ preventScroll: true });
}

function countdown(total, box, arcEl, done) {
  const from = Date.now();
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

// Interactive Hero Widget (live posture preview right above the fold)
function heroWidget() {
  const h = t().home;
  const s = t().simulator;
  let pose = "table";

  const visual = el("div", { className: "hw-visual" });
  const readout = el("div", { className: "hw-readout" });
  const pills = el("div", { className: "hw-pills" },
    LESSON.map((l) => button(s.positions[l.id].name, () => { pose = l.id; sync(); })));

  function sync() {
    [...pills.children].forEach((b, i) => b.setAttribute("aria-pressed", String(LESSON[i].id === pose)));
    visual.innerHTML = armAngleSvg(pose);
    const proj = simulateArmError(124, 78, pose);
    readout.className = `hw-readout${pose === "side" ? " danger" : pose === "lap" ? " warn" : ""}`;
    readout.replaceChildren(
      el("span", { className: "hw-bp", textContent: `${proj.sys.toFixed(0)}/${proj.dia.toFixed(0)} mmHg` }),
      el("span", { className: "hw-shift", textContent: s.positions[pose].tag }));
  }
  sync();

  return el("div", { className: "hero-widget" },
    el("div", { className: "hw-top" },
      el("span", { className: "hw-tag", textContent: h.hwTag }),
      el("span", { className: "hw-live", textContent: h.hwLive })),
    el("h3", { textContent: h.hwTitle, style: "margin-bottom:10px" }),
    visual,
    pills,
    readout,
    button(h.hwBtn, () => armCamera(1, {}, { standalone: true }), "ai-cta"));
}

// Interactive ARMS Trial Simulator (JAMA Internal Medicine 2024)
function armsSimulator() {
  const s = t().simulator;
  let baseSys = 126, baseDia = 78, pose = "table";

  const stage = el("div", { className: "sim-stage" });
  const sysOut = el("output", { textContent: `${baseSys} mmHg` });
  const diaOut = el("output", { textContent: `${baseDia} mmHg` });
  const sysInput = el("input", { type: "range", min: 95, max: 165, value: baseSys });
  const diaInput = el("input", { type: "range", min: 60, max: 105, value: baseDia });

  const readout = el("div", { className: "sim-readout" });
  const detailText = para("", "small");
  const warnText = para("", "small");
  const chart = el("div", { className: "bar-chart" });

  const poseTabs = el("div", { className: "seg-tabs", style: "margin:0 0 12px" },
    LESSON.map((l) => button(s.positions[l.id].name, () => { pose = l.id; update(); })));

  function update() {
    [...poseTabs.children].forEach((b, i) => b.setAttribute("aria-pressed", String(LESSON[i].id === pose)));
    const proj = simulateArmError(baseSys, baseDia, pose);
    const pCopy = s.positions[pose];

    stage.innerHTML = armAngleSvg(pose);
    sysOut.textContent = `${baseSys} mmHg`;
    diaOut.textContent = `${baseDia} mmHg`;

    readout.className = `sim-readout${pose === "side" ? " danger" : pose === "lap" ? " warn" : ""}`;
    readout.replaceChildren(
      el("div", {},
        el("small", { textContent: s.measuredTitle, style: "display:block;font-weight:700;color:var(--ink-muted)" }),
        el("span", { className: "sim-big", textContent: `${proj.sys.toFixed(0)}/${proj.dia.toFixed(0)} mmHg` })),
      el("span", { className: "sim-delta", textContent: pCopy.tag }));

    detailText.textContent = pCopy.detail;
    if (proj.crosses140) warnText.textContent = s.thresholdWarn140;
    else if (proj.crosses130) warnText.textContent = s.thresholdWarn130;
    else warnText.textContent = s.thresholdSafe;
    warnText.style.color = (proj.crosses140 || proj.crosses130) ? "var(--danger)" : "var(--ink-muted)";
    warnText.style.fontWeight = (proj.crosses140 || proj.crosses130) ? "700" : "400";

    const sysPct = Math.min(100, Math.max(15, ((proj.sys - 80) / 110) * 100));
    const diaPct = Math.min(100, Math.max(15, ((proj.dia - 40) / 80) * 100));
    const cls = pose === "side" ? "danger" : pose === "lap" ? "warn" : "";
    chart.replaceChildren(
      el("div", { className: "bar-row" },
        el("span", { textContent: "SYS" }),
        el("div", { className: "bar-track" }, el("div", { className: `bar-fill ${cls}`, style: `width:${sysPct}%` })),
        el("span", { textContent: `${proj.sys.toFixed(1)}` })),
      el("div", { className: "bar-row" },
        el("span", { textContent: "DIA" }),
        el("div", { className: "bar-track" }, el("div", { className: `bar-fill ${cls}`, style: `width:${diaPct}%` })),
        el("span", { textContent: `${proj.dia.toFixed(1)}` })));
  }

  sysInput.oninput = () => { baseSys = Number(sysInput.value); if (baseDia >= baseSys - 15) { baseDia = Math.max(60, baseSys - 20); diaInput.value = baseDia; } update(); };
  diaInput.oninput = () => { baseDia = Number(diaInput.value); if (baseSys <= baseDia + 15) { baseSys = Math.min(165, baseDia + 20); sysInput.value = baseSys; } update(); };
  update();

  return el("div", {},
    el("h2", { textContent: s.title }),
    para(s.subtitle, "small"),
    el("div", { className: "sim-layout" },
      stage,
      el("div", {},
        poseTabs,
        readout,
        chart,
        el("div", { className: "sim-controls" },
          el("label", {}, s.sys, sysOut, sysInput),
          el("label", {}, s.dia, diaOut, diaInput)),
        detailText,
        warnText)));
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
      button(t().home.blankSheets, blankSheets, "sec"),
      el("a", { href: "camera.html", className: "btn sec", textContent: t().home.cameraBench }),
      stats.visits > 0 ? button(h.resetStats, () => { memory.set(STATS, null); start(); }, "plain") : null));

  return el("div", {}, el("h2", { textContent: h.title }), para(h.subtitle, "small"), statusBanner, kpis, tools);
}

function evidencePanel() {
  const e = t().evidence;
  return el("div", {},
    el("h2", { textContent: e.title }),
    el("div", { className: "evidence-grid" },
      e.cards.map((item) => el("div", { className: "evidence-card" },
        el("h3", { textContent: item.title }),
        para(item.body)))));
}

// 100% Offline Educational Health Guide (errors, SYS/DIA, AHA reference ranges, myths, playbook)
function offlineGuidePanel() {
  const g = GUIDE[lang];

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
    el("h2", { textContent: g.title }),
    para(g.subtitle, "small"),

    el("section", { className: "guide-section" },
      el("h3", { className: "guide-h", textContent: g.secErrors }),
      para(g.secErrorsSub, "small"),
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

function start() {
  visit = { equipment: {}, readings: [], usedCamera: false };
  const h = t().home;

  const beginVisit = () => (memory.get(BLOCKED) ? stopped() : equipmentCheck());
  const startDemoVisit = () => {
    demo = true;
    renderHeader();
    equipmentCheck();
  };

  const heroSection = el("section", { className: "hero-grid" },
    el("div", {},
      para(h.eyebrow, "eyebrow"),
      el("h1", { textContent: h.title, tabIndex: -1 }),
      para(h.lead, "lead"),
      el("div", { className: "hero-actions" },
        button(h.ctaStart, beginVisit),
        button(h.ctaDemo, startDemoVisit, "sec"))),
    heroWidget());

  const impactStrip = el("section", { className: "impact-strip" },
    el("div", { className: "impact-item coral" },
      el("div", { className: "impact-num" }, h.stat1Num, el("span", { textContent: h.stat1Unit })),
      para(h.stat1Desc)),
    el("div", { className: "impact-item ai" },
      el("div", { className: "impact-num" }, h.stat2Num, el("span", { textContent: h.stat2Unit })),
      para(h.stat2Desc)),
    el("div", { className: "impact-item sage" },
      el("div", { className: "impact-num" }, h.stat3Num, el("span", { textContent: h.stat3Unit })),
      para(h.stat3Desc)));

  const emergency = el("section", { className: "warn-banner", role: "note" },
    el("div", { className: "warn-icon", textContent: "!", "aria-hidden": "true" }),
    el("div", {}, el("h2", { textContent: h.emergencyTitle }), para(h.emergencyBody)));

  const tabContent = el("div", {});
  const tabDefs = [
    ["simulator", h.tabSimulator],
    ["guide", GUIDE[lang].tabLabel],
    ["hub", h.tabHub],
    ["evidence", h.tabEvidence],
  ];
  const tabBar = el("div", { className: "seg-tabs four-tabs" },
    tabDefs.map(([id, label]) => button(label, () => { activeHomeTab = id; drawTab(); })));

  function drawTab() {
    [...tabBar.children].forEach((b, i) => b.setAttribute("aria-pressed", String(tabDefs[i][0] === activeHomeTab)));
    if (activeHomeTab === "simulator") tabContent.replaceChildren(armsSimulator());
    else if (activeHomeTab === "guide") tabContent.replaceChildren(offlineGuidePanel());
    else if (activeHomeTab === "hub") tabContent.replaceChildren(communityHub());
    else tabContent.replaceChildren(evidencePanel());
  }
  drawTab();

  screen({ wide: true, rerender: start },
    heroSection,
    impactStrip,
    emergency,
    card(tabBar, tabContent),
    para(h.scopeNote, "small"));
}

// Step 1: Fast 1-screen equipment checklist (5 seconds instead of 4 slow screens)
function equipmentCheck() {
  const eq = t().equipment;
  const list = el("div", { className: "check-list" });
  const nextBtn = button(eq.continueBtn, () => {
    memory.set(BLOCKED, null);
    rest();
  });

  function renderRows() {
    const allOk = EQUIPMENT.every((item) => visit.equipment[item.id] === true);
    nextBtn.disabled = !allOk;

    list.replaceChildren(...EQUIPMENT.map((item) => {
      const copy = eq.items[item.id];
      const isOk = visit.equipment[item.id] === true;
      return el("div", { className: `check-row${isOk ? " ok" : ""}` },
        el("div", { className: "check-head" },
          el("div", {}, el("h3", { textContent: copy.ask }), para(copy.help))),
        el("div", { className: "check-controls" },
          button(eq.okBtn, () => { visit.equipment[item.id] = true; renderRows(); }, "pick-ok"),
          button(item.id === "cuff" ? eq.cuffFailBtn : eq.failBtn, () => {
            visit.equipment[item.id] = false;
            if (item.id === "cuff") return wrongCuff();
            memory.set(BLOCKED, { on: Date.now(), problems: [item.id] });
            stopped();
          }, "pick-no")));
    }));
  }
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
    back: start,
    end: false,
    rerender: equipmentCheck,
  },
  para(eq.lead),
  card(list),
  dock(demoAll, nextBtn));
}

function wrongCuff() {
  const eq = t().equipment;
  screen({
    voice: "wrong-cuff",
    voiceText: `${eq.wrongCuffTitle}. ${eq.wrongCuffBody}`,
    title: eq.wrongCuffTitle,
    back: equipmentCheck,
    rerender: wrongCuff,
  },
  card(para(eq.wrongCuffBody)),
  dock(button(eq.backToStart, start, "sec"), button(eq.checkAnotherCuff, equipmentCheck)));
}

function stopped() {
  const eq = t().equipment;
  const b = memory.get(BLOCKED) || { on: Date.now(), problems: failed(EQUIPMENT, visit.equipment).map((p) => p.id) };
  const dateStr = new Date(b.on).toLocaleDateString(localeFor(lang), { dateStyle: "medium" });
  screen({
    voice: "stopped",
    voiceText: `${eq.stoppedTitle}. ${eq.stoppedBanner}.`,
    title: eq.stoppedTitle,
    rerender: stopped,
  },
  el("div", { className: "stop", textContent: eq.stoppedBanner }),
  card(
    b.problems.map((p) => el("p", {}, el("strong", { textContent: eq.stoppedReasons[p] || p }))),
    para(eq.stoppedMeta(dateStr))),
  dock(button(eq.backToStart, start, "sec"), button(eq.checkAgain, equipmentCheck)));
}

// Step 2: Calm Headspace-style breathing countdown + ARMS simulator
function rest() {
  const r = t().rest;
  let running = false;
  const pills = el("div", { className: "prep-pills" }, r.prepare.map((line) => el("span", { className: "prep-pill", textContent: `✓ ${line}` })));
  const panel = card(para(r.intro), pills);
  const bar = dock(button(r.startBtn, () => {
    running = true;
    bar.remove();
    speak("resting", r.restingLead);
    const ring = timerRing(clock(seconds(REST_SECONDS)));
    panel.replaceChildren(para(r.restingLead), ring.wrap);
    panel.after(card(armsSimulator()));
    countdown(seconds(REST_SECONDS), ring.box, ring.arc, () => positionCheck(1, {}));
  }));

  const safeBack = () => {
    if (!running) return equipmentCheck();
    confirmModal(r.leaveTitle, r.leaveBody, r.leaveYes, r.leaveNo, equipmentCheck);
  };

  screen({
    voice: "rest",
    voiceText: r.intro,
    step: 2,
    title: r.title,
    back: safeBack,
    rerender: rest,
  }, panel, bar);
}

// Step 3 & 4: Unified Posture + Prominent On-Device AI Camera Card
function positionCheck(n, answers) {
  const pos = t().position;
  const list = el("div", { className: "check-list" });
  const nextBtn = button(pos.continueBtn, () => reading(n, answers), "sage");

  function renderRows() {
    const allAnswered = POSITION.every((item) => answers[item.id] === true || answers[item.id] === false);
    nextBtn.disabled = !allAnswered;

    list.replaceChildren(...POSITION.map((item) => {
      const copy = pos.items[item.id];
      const val = answers[item.id];
      const cls = val === true ? " ok" : val === false ? " issue" : "";
      return el("div", { className: `check-row${cls}` },
        el("div", { className: "check-head" },
          el("div", {}, el("h3", { textContent: copy.ask }), para(copy.fix))),
        el("div", { className: "check-controls" },
          button(pos.okBtn, () => { answers[item.id] = true; renderRows(); }, "pick-ok"),
          button(pos.issueBtn, () => {
            answers[item.id] = false;
            speak(`fix-${item.id}`, copy.fix);
            renderRows();
          }, "pick-no")),
        val === false ? para(pos.repeatHint, "fix-note") : null);
    }));
  }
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
    rerender: () => positionCheck(n, answers),
  },
  para(pos.lead),
  aiCard,
  card(list),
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
      visit.usedCamera = true;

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
  },
  el("section", {},
    el("div", { id: "stage" }, video, canvas),
    message,
    detail,
    card(para(cam.disclaimer, "small")),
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

function numbers(old, done, { sampleIndex = 1 } = {}) {
  const m = t().measure;
  const field = (text, value) => {
    const input = el("input", { type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off", value });
    return [el("label", {}, text, input), input];
  };
  const [topLabel, top] = field(m.sysLabel, old?.top ?? "");
  const [bottomLabel, bottom] = field(m.diaLabel, old?.bottom ?? "");
  const error = el("p", { className: "error", role: "alert" });

  const demoFill = demo
    ? button(m.fillSample, () => {
      top.value = sampleIndex === 1 ? "124" : "120";
      bottom.value = sampleIndex === 1 ? "79" : "77";
      error.textContent = "";
    }, "sec")
    : null;

  const form = el("form", {
    id: "reading",
    className: "numbers card",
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
  }, error, topLabel, bottomLabel, demoFill);

  const save = el("button", { type: "submit", textContent: m.save });
  save.setAttribute("form", "reading");
  return [form, dock(save)];
}

function reading(n, answers) {
  const m = t().measure;
  screen({
    voice: "measure",
    voiceText: m.lead,
    step: n + 2,
    part: t().position.part(n),
    title: m.title,
    back: () => positionCheck(n, answers),
    rerender: () => reading(n, answers),
  },
  para(m.lead),
  numbers(null, (top, bottom) => {
    visit.readings.push(makeReading(top, bottom, answers, Date.now()));
    n === 1 ? gap() : sheet();
  }, { sampleIndex: n }));
}

function correct(i) {
  const m = t().measure;
  const r = visit.readings[i];
  screen({
    step: 5,
    title: m.correctTitle(i + 1),
    back: sheet,
    rerender: () => correct(i),
  },
  para(m.correctLead),
  numbers(r, (top, bottom) => {
    Object.assign(r, { top: Number(top), bottom: Number(bottom) });
    sheet();
  }, { sampleIndex: i + 1 }));
}

function gap() {
  const g = t().gap;
  const ring = timerRing(clock(seconds(GAP_SECONDS)));
  screen({
    voice: "gap",
    voiceText: g.lead,
    step: 4,
    title: g.title,
    rerender: gap,
  }, card(para(g.lead), ring.wrap));
  countdown(seconds(GAP_SECONDS), ring.box, ring.arc, () => positionCheck(2, {}));
}

function buildPlainSummary() {
  const dateIso = new Date(visit.readings[0].at).toISOString().slice(0, 10);
  return [
    `PUNTO DE PRESION (${demo ? "DEMO" : "CLINIC SHEET"})`,
    `Date: ${dateIso}`,
    ...visit.readings.map((r, i) => {
      const time = new Date(r.at).toTimeString().slice(0, 5);
      return `R${i + 1} ${time}: ${r.top}/${r.bottom} mmHg [${r.repeat ? "REPEAT:" + r.wrong.join("+") : "OK"}]`;
    }),
    `Protocol: Eq=OK Rest=${demo ? "demo" : "5m"} Cam=${visit.usedCamera ? "yes" : "no"}`,
    "Not a diagnosis.",
  ].join("\n");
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
  const qrWrap = el("div", { className: "qr-box" });
  qrWrap.innerHTML = qrSvg(summaryText, { label: s.qrTitle });
  qrWrap.append(el("span", { textContent: s.qrTitle }), el("small", { textContent: s.qrSub }));

  const paper = el("section", { className: "sheet" },
    el("div", { className: "sheet-header" },
      el("div", {},
        el("h2", { textContent: s.sheetTitle }),
        para(new Date(visit.readings[0].at).toLocaleDateString(loc, { dateStyle: "long" }), "sheet-date")),
      demo ? el("span", { className: "sample-badge", textContent: s.sampleBadge }) : null),
    el("table", {}, el("tbody", {}, rows)),
    el("div", { className: "sheet-footer" },
      el("div", {},
        para(s.protocolLine(demo, visit.usedCamera), "small"),
        visit.readings.some((r) => r.repeat) ? para(s.repeatExplain, "small") : null,
        para(s.disclaimer, "small")),
      qrWrap));

  const copyBtn = button(s.copyBtn, async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      copyBtn.textContent = s.copied;
      setTimeout(() => { copyBtn.textContent = s.copyBtn; }, 2200);
    } catch { /* ignore */ }
  }, "sec");

  const finish = () => confirmModal(s.finishTitle, s.finishBody, s.finishYes, s.finishNo, () => {
    memory.set(STATS, updatePointStats(memory.get(STATS), {
      readings: visit.readings,
      usedCamera: visit.usedCamera,
      demo,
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
  card(el("div", { className: "row-actions" },
    button(s.correct1, () => correct(0), "sec"),
    button(s.correct2, () => correct(1), "sec"),
    copyBtn)),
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

addEventListener("beforeunload", (e) => { if (visit?.readings?.length) e.preventDefault(); });
renderHeader();
start();
