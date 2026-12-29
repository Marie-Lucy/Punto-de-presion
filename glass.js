// Liquid glass: panels bend the live page behind their edges, like a thick lens.
// The edge falloff follows the idea in liquid-glass-js by Armagan Amcalar (MIT). That library draws
// a still picture of the page with WebGL; this version uses the browser's own live backdrop instead.
// Browsers without this feature, such as Safari, show frosted glass from brand.css.
const SVG = "http://www.w3.org/2000/svg";
const chromium = !!navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium");
const calm = document.documentElement.classList.contains("bright") || matchMedia("(prefers-reduced-transparency: reduce)").matches || matchMedia("(prefers-contrast: more)").matches;
const slow = (navigator.deviceMemory && navigator.deviceMemory <= 2) || navigator.hardwareConcurrency <= 2;
const EDGE = 26;      // how far the bend reaches into the panel, in pixels
const STRENGTH = 60;  // largest shift, in pixels
let defs, count = 0;

// Red stores the horizontal shift and green the vertical one. 128 means no shift.
function lens(w, h, radius) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
  const img = x.createImageData(w, h), d = img.data, r = Math.min(radius, w / 2, h / 2);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) {
    const px = k + 0.5 - w / 2, py = j + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    let nx = 0, ny = 0, inside;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); inside = r - l; nx = (qx / l) * Math.sign(px); ny = (qy / l) * Math.sign(py); }
    else if (qx > qy) { inside = r - qx; nx = Math.sign(px); } else { inside = r - qy; ny = Math.sign(py); }
    const t = Math.max(0, 1 - Math.max(0, inside) / EDGE), bend = t * t * (0.55 + 0.45 * t);
    d[i] = 128 - nx * bend * 127; d[i + 1] = 128 - ny * bend * 127; d[i + 2] = 128; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}

function node(name, attributes, ...children) {
  const n = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v);
  n.append(...children); return n;
}

function shape(panel) {
  const w = Math.round(panel.offsetWidth), h = Math.round(panel.offsetHeight);
  if (!w || !h || panel.dataset.lens === `${w}x${h}`) return;
  panel.dataset.lens = `${w}x${h}`;
  const id = panel.dataset.lensId ||= `lens-${++count}`, size = { x: 0, y: 0, width: w, height: h };
  defs.querySelector(`#${id}`)?.remove();
  defs.append(node("filter", { id, ...size, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" },
    node("feImage", { href: lens(w, h, parseFloat(getComputedStyle(panel).borderTopLeftRadius)), ...size, preserveAspectRatio: "none", result: "lens" }),
    node("feGaussianBlur", { in: "SourceGraphic", stdDeviation: panel.classList.contains("clear") ? 2.5 : 4, result: "soft" }),
    node("feDisplacementMap", { in: "soft", in2: "lens", scale: STRENGTH, xChannelSelector: "R", yChannelSelector: "G" })));
  panel.style.backdropFilter = `url(#${id}) saturate(1.35)`;
}

export function startGlass() {
  if (slow) document.documentElement.classList.add("lite");
  if (!chromium || calm || slow) return;
  const holder = node("svg", { width: 0, height: 0, "aria-hidden": "true", style: "" }); holder.style.position = "absolute";
  defs = node("defs", {}); holder.append(defs); document.body.append(holder);
  const sizes = new ResizeObserver((list) => list.forEach((e) => shape(e.target)));
  const seen = new Set();
  const scan = () => {
    for (const p of seen) if (!p.isConnected) { sizes.unobserve(p); seen.delete(p); defs.querySelector(`#${p.dataset.lensId}`)?.remove(); }
    // Panels in a .lite area stay simple: near the live camera, speed matters more.
    for (const p of document.querySelectorAll(".glass")) if (!seen.has(p) && !p.closest(".lite")) { seen.add(p); sizes.observe(p); }
  };
  scan();
  new MutationObserver(scan).observe(document.querySelector("main"), { childList: true, subtree: true });
}
startGlass();
