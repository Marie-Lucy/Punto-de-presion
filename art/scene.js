// Punto de Presión illustrations, modeled in code. Units are meters; the person faces +x.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ball, egg, limb, blend, cut, mesh } from "./shapes.js";

const HEART = 0.905; // height of the heart, and of the middle of the cuff
const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, ...o });
const M = {
  skin: mat("#b9774d"), shirt: mat("#3fae78"), pants: mat("#2c4a6e"), hair: mat("#d9dcda", { roughness: 0.75 }),
  shoe: mat("#ffc72c"), sole: mat("#ffffff"), wood: mat("#d9a066"), dark: mat("#1c1512", { roughness: 0.25 }),
  cuff: mat("#f4f7f5"), frame: mat("#0b2a1b", { metalness: 0.4, roughness: 0.3 }), white: mat("#ffffff"), sun: mat("#ffc72c"), mint: mat("#8fe3b8"),
};
const glow = (o = 1, color = "#ffd65c") => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
const add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const box = (g, w, h, d, m, x, y, z, r = 0.018) => add(g, new RoundedBoxGeometry(w, h, d, 5, r), m, x, y, z);

const SHOULDER = [0, 1.03, 0.185], ELBOW = [0.2, 0.79, 0.235], HAND = [0.46, 0.785, 0.2];
const MID = SHOULDER.map((v, i) => (v + ELBOW[i]) / 2);

export function head(g, [x, y, z] = [0.035, 1.285, 0], hair = M.hair, skin = M.skin, bun = true) {
  const o = new THREE.Group(); o.position.set(x, y, z);
  const face = blend(0.05, egg([0, 0, 0], [0.145, 0.158, 0.14]), egg([0.03, -0.065, 0], [0.115, 0.095, 0.112]), ball([0.152, -0.018, 0], 0.021),
    egg([-0.012, -0.015, 0.142], [0.024, 0.036, 0.018]), egg([-0.012, -0.015, -0.142], [0.024, 0.036, 0.018]));
  o.add(mesh(face, [-0.18, -0.2, -0.19], [0.2, 0.19, 0.19], skin, 0.006));
  const cap = cut(blend(0.03, egg([-0.018, 0.026, 0], [0.162, 0.165, 0.157])), blend(0.05, egg([0.13, -0.045, 0], [0.15, 0.13, 0.17]), egg([0.03, -0.17, 0], [0.2, 0.13, 0.25])));
  o.add(mesh(cap, [-0.21, -0.16, -0.19], [0.18, 0.22, 0.19], hair, 0.0045));
  if (bun) { add(o, new THREE.SphereGeometry(0.066, 32, 24), hair, -0.15, 0.13, 0); add(o, new THREE.TorusGeometry(0.043, 0.012, 12, 32), M.sun, -0.112, 0.098, 0).rotation.set(0, Math.PI / 2, 0.85, "ZYX"); }
  for (const s of [-1, 1]) {
    const eye = add(o, new THREE.SphereGeometry(0.0165, 24, 16), M.dark, 0.133, 0.006, s * 0.053); eye.scale.set(0.6, 1.25, 1);
    add(o, new THREE.SphereGeometry(0.005, 12, 8), M.white, 0.1445, 0.014, s * 0.053 + 0.004);
    o.add(mesh(limb([0.139, 0.052, s * 0.034], [0.127, 0.046, s * 0.074], 0.006), [0.1, 0.02, -0.1], [0.16, 0.07, 0.1], hair, 0.003));
  }
  const smile = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((t) => new THREE.Vector3(0.1505 - 0.013 * t * t, -0.078 + 0.017 * t * t, t * 0.042)));
  add(o, new THREE.TubeGeometry(smile, 24, 0.0055, 8), mat("#7a3b2a"), 0, 0, 0);
  g.add(o); return o;
}

// Arm positions compared in the ARMS trial: on a table, hand on the lap, hanging at the side.
const ARMS = { table: [ELBOW, HAND], lap: [[0.06, 0.722, 0.225], [0.3, 0.655, 0.125]], side: [[-0.02, 0.716, 0.262], [0.02, 0.45, 0.275]] };

function person(g, { cuff = true, arm: pose = "table" } = {}) {
  const [elbow, palm] = ARMS[pose], mid = SHOULDER.map((v, i) => (v + elbow[i]) / 2);
  const torso = blend(0.1, egg([0, 0.68, 0], [0.13, 0.17, 0.17]), egg([0.005, 0.88, 0], [0.12, 0.2, 0.165]), limb([0, 1.03, -0.13], [0, 1.03, 0.13], 0.066));
  const near = limb([0, 1.03, 0.15], SHOULDER.map((v, i) => v + (elbow[i] - v) * 0.27), 0.066, pose === "table" ? 0.063 : 0.074), far1 = limb([-0.01, 1.03, -0.13], [0.012, 0.9, -0.2], 0.06, 0.056);
  g.add(mesh(blend(0.07, torso, near, far1), [-0.2, 0.46, -0.32], [0.22, 1.16, 0.32], M.shirt));
  const leg = (s) => blend(0.05, limb([0.0, 0.55, s * 0.085], [0.42, 0.55, s * 0.095], 0.085, 0.07), limb([0.42, 0.55, s * 0.095], [0.42, 0.14, s * 0.095], 0.069, 0.055));
  g.add(mesh(blend(0.04, egg([0, 0.56, 0], [0.135, 0.1, 0.17]), leg(1), leg(-1)), [-0.18, 0.05, -0.22], [0.54, 0.7, 0.22], M.pants));
  const hand = (s, H) => blend(0.02, egg(H, [0.05, 0.026, 0.036]), limb([H[0] - 0.005, H[1] + 0.004, H[2] - s * 0.03], [H[0] + 0.03, H[1], H[2] - s * 0.052], 0.012),
    ...[-0.024, -0.008, 0.008, 0.024].map((d) => limb([H[0] + 0.03, H[1], H[2] + d], [H[0] + 0.08 - Math.abs(d) * 0.5, H[1] - 0.008, H[2] + d * 1.1], 0.0105)));
  const down = ([x, y, z]) => blend(0.02, egg([x, y, z], [0.036, 0.05, 0.026]), limb([x + 0.03, y + 0.01, z], [x + 0.052, y - 0.03, z], 0.012),
    ...[-0.024, -0.008, 0.008, 0.024].map((d) => limb([x + d, y - 0.03, z], [x + d * 1.1, y - 0.08 + Math.abs(d) * 0.5, z], 0.0105)));
  const arm = blend(0.035, limb([pose === "table" ? 0.02 : 0, 1.0, pose === "table" ? 0.19 : 0.18], elbow, 0.046, 0.043), limb(elbow, palm, 0.042, 0.029), pose === "side" ? down(palm) : hand(1, palm));
  g.add(mesh(arm, [-0.1, Math.min(0.7, palm[1] - 0.12), 0.05], [0.6, 1.1, 0.32], M.skin, 0.006));
  const F = [0.36, 0.655, -0.12], far = blend(0.035, limb([0.02, 1.0, -0.19], [0.06, 0.76, -0.23], 0.046, 0.042), limb([0.06, 0.76, -0.23], F, 0.041, 0.029), hand(-1, F));
  g.add(mesh(far, [-0.06, 0.6, -0.32], [0.5, 1.1, -0.02], M.skin, 0.007));
  g.add(mesh(limb([0, 1.05, 0], [0.012, 1.2, 0], 0.056, 0.05), [-0.1, 0.95, -0.1], [0.1, 1.28, 0.1], M.skin));
  for (const s of [-1, 1]) {
    const z = s * 0.095, shoe = blend(0.05, egg([0.42, 0.075, z], [0.075, 0.055, 0.053]), egg([0.5, 0.055, z], [0.085, 0.04, 0.052]));
    g.add(mesh((p) => Math.max(shoe(p), 0.028 - p[1]), [0.32, 0.01, z - 0.08], [0.6, 0.15, z + 0.08], M.shoe, 0.006));
    g.add(mesh((p) => Math.max(shoe(p) - 0.005, p[1] - 0.034, 0.008 - p[1]), [0.32, 0, z - 0.08], [0.61, 0.06, z + 0.08], M.sole, 0.005));
  }
  head(g).rotation.y = -0.55;
  if (cuff) {
    const d = new THREE.Vector3(...elbow).sub(new THREE.Vector3(...SHOULDER)).normalize();
    const c = add(g, new THREE.LatheGeometry([[0.05, -0.062], [0.061, -0.062], [0.066, -0.055], [0.068, 0], [0.066, 0.055], [0.061, 0.062], [0.05, 0.062]].map((p) => new THREE.Vector2(...p)), 48), M.cuff, ...mid);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
    const band = add(g, new THREE.CylinderGeometry(0.0695, 0.0695, 0.014, 48, 1, true), M.sun, ...mid); band.quaternion.copy(c.quaternion);
  }
}
function chair(g) {
  box(g, 0.42, 0.045, 0.44, M.wood, 0.0, 0.435, 0);
  for (const [x, z] of [[-0.18, 0.18], [-0.18, -0.18], [0.17, 0.18], [0.17, -0.18]]) add(g, new THREE.CylinderGeometry(0.02, 0.015, 0.43, 20), M.wood, x, 0.215, z);
  for (const z of [0.18, -0.18]) { const r = add(g, new THREE.CylinderGeometry(0.018, 0.02, 0.56, 20), M.wood, -0.195, 0.71, z); r.rotation.z = 0.05; }
  const back = box(g, 0.035, 0.2, 0.44, M.wood, -0.2, 0.89, 0); back.rotation.z = 0.05;
}
function table(g) {
  box(g, 0.78, 0.04, 0.72, M.wood, 0.6, 0.725, 0.02);
  for (const [x, z] of [[0.3, -0.27], [0.93, 0.31], [0.93, -0.27], [0.3, 0.31]]) add(g, new THREE.CylinderGeometry(0.022, 0.016, 0.7, 20), M.wood, x, 0.355, z);
  // Monitor on the table, joined to the cuff by its tube.
  const m = new THREE.Group(); m.position.set(0.74, 0.79, 0.0); m.rotation.y = 0.5;
  box(m, 0.2, 0.085, 0.16, M.white, 0, 0, 0, 0.03);
  const s = box(m, 0.13, 0.006, 0.085, M.frame, -0.012, 0.043, -0.012, 0.003); s.castShadow = false;
  add(m, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 32), M.sun, 0.035, 0.046, 0.055);
  g.add(m);
  const tube = new THREE.CatmullRomCurve3([[0.13, 0.86, 0.17], [0.22, 0.8, 0.1], [0.4, 0.76, 0.05], [0.56, 0.758, 0.1], [0.66, 0.775, 0.05]].map((p) => new THREE.Vector3(...p)));
  add(g, new THREE.TubeGeometry(tube, 60, 0.008, 10), M.frame, 0, 0, 0);
}
function phone(g, texture) {
  box(g, 0.44, 0.88, 0.045, M.frame, 0, 0, 0, 0.022);
  const w = 0.405, h = 0.845, r = 0.045, s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ShapeGeometry(s, 16), uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })); o.position.z = 0.0235; g.add(o);
}
export function setup(w, h) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(w, h); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.95;
  document.body.replaceChildren(r.domElement);
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight("#fff3dc", 2.1); key.position.set(1.6, 3.2, 2.6); key.target.position.set(0.4, 0.6, 0); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4 }); key.shadow.radius = 6; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012;
  const rim = new THREE.DirectionalLight("#7df0b4", 1.8); rim.position.set(-2.5, 2, -2);
  scene.add(key, key.target, rim);
  return { r, scene };
}
const floor = (scene) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.38 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f); return f; };

// What the phone sees: the same scene from the side, with the app's lines drawn on top.
function phoneView(r, scene) {
  const W = 480, H = 1000, cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 20); cam.position.set(0.2, 0.86, 3.5); cam.lookAt(0.2, 0.86, 0);
  const size = r.getSize(new THREE.Vector2()); r.setSize(W, H); scene.background = new THREE.Color("#1d7a4f"); r.render(scene, cam);
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d"); x.drawImage(r.domElement, 0, 0);
  scene.background = null; r.setSize(size.x, size.y);
  const at = (p) => { const v = new THREE.Vector3(...p).project(cam); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; };
  const line = (...ps) => { x.beginPath(); ps.forEach((p, i) => x[i ? "lineTo" : "moveTo"](...at(p))); x.stroke(); };
  x.lineCap = x.lineJoin = "round"; x.strokeStyle = "#ffc72c"; x.lineWidth = 5; x.setLineDash([16, 14]); line([-1, HEART, 0.2], [2, HEART, 0.2]); x.setLineDash([]);
  const hip = [0, 0.57, 0.17]; x.strokeStyle = "#ffffff"; x.lineWidth = 9; line(hip, SHOULDER, ELBOW, HAND);
  x.fillStyle = "#ffc72c"; for (const p of [hip, SHOULDER, MID, ELBOW]) { x.beginPath(); x.arc(...at(p), 13, 0, 7); x.fill(); }
  x.strokeStyle = "#ffffff"; x.lineWidth = 9; const [a, b, d, e, q] = [50, 190, W - 50, H - 230, 56];
  for (const [px, py, sx, sy] of [[a, b, 1, 1], [d, b, -1, 1], [a, e, 1, -1], [d, e, -1, -1]]) { x.beginPath(); x.moveTo(px + sx * q, py); x.lineTo(px, py); x.lineTo(px, py + sy * q); x.stroke(); }
  x.fillStyle = "#08341e"; x.beginPath(); x.roundRect(W / 2 - 62, 22, 124, 30, 15); x.fill();
  x.fillStyle = "#ffffff"; x.beginPath(); x.arc(W / 2, H - 100, 48, 0, 7); x.fill(); x.fillStyle = "#ffc72c"; x.beginPath(); x.arc(W / 2, H - 100, 37, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const shot = (r, scene, cam) => { r.setClearColor(0, 0); r.render(scene, cam); return r.domElement.toDataURL("image/png"); };

export function hero() {
  const W = 1800, H = 1160, { r, scene } = setup(W, H);
  const people = new THREE.Group(); chair(people); table(people); person(people); scene.add(people);
  const texture = phoneView(r, scene);
  const ground = floor(scene);
  const beam = new THREE.Group();
  for (const [radius, o] of [[0.004, 1], [0.011, 0.28], [0.022, 0.1]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 2.0, 12), glow(o)); c.rotation.z = Math.PI / 2; c.position.set(0.45, HEART, 0.31); beam.add(c); }
  scene.add(beam);
  const ph = new THREE.Group(); phone(ph, texture); ph.position.set(1.33, 0.95, 0.42); ph.rotation.set(-0.02, -0.2, -0.13); scene.add(ph);
  const cam = new THREE.PerspectiveCamera(21, W / H, 0.1, 30); cam.position.set(1.7, 1.35, 5.1); cam.lookAt(0.6, 0.735, 0.05);
  ph.visible = false; const base = shot(r, scene, cam);
  ph.visible = true; people.visible = ground.visible = beam.visible = false; const front = shot(r, scene, cam);
  const v = new THREE.Vector3(-0.55, HEART, 0.31).project(cam);
  return { base, phone: front, line: [(v.x + 1) / 2, (1 - v.y) / 2] };
}
export function icon(kind) {
  const { r, scene } = setup(480, 480), g = new THREE.Group(); scene.add(g);
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 30);
  if (kind === "seat") { chair(g); person(g, { cuff: false }); cam.fov = 13; cam.position.set(-1.9, 1.5, 4.4); cam.lookAt(-0.02, 0.9, 0); cam.updateProjectionMatrix(); }
  if (kind === "phone") { const h = new THREE.Group(); chair(h); table(h); person(h); scene.add(h); const t = phoneView(r, scene); scene.remove(h); phone(g, t); g.rotation.set(0, -0.35, -0.1); cam.position.set(0, 0, 3.05); cam.lookAt(0, 0, 0); }
  if (kind === "frame") {
    chair(g); person(g);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(g, 0.14, 0.03, 0.03, M.sun, 0.1 + sx * 0.27, 0.8 + sy * 0.37, 0.4); box(g, 0.03, 0.14, 0.03, M.sun, 0.1 + sx * 0.325, 0.8 + sy * 0.315, 0.4); }
    for (const p of [SHOULDER, ELBOW, [0, 0.57, 0.17]]) { const d = add(g, new THREE.SphereGeometry(0.032, 24, 16), glow(1, "#ffc72c"), p[0], p[1], p[2] + 0.09); d.castShadow = false; }
    cam.fov = 12; cam.position.set(0.5, 0.9, 4.6); cam.lookAt(0.1, 0.8, 0.2); cam.updateProjectionMatrix();
  }
  if (kind === "two") {
    const bust = (x, z, turn, shirt, hair, bun, skin) => { const b = new THREE.Group(); head(b, [0, 0.36, 0], hair, skin, bun);
      b.add(mesh(limb([0, 0.05, 0], [0, 0.26, 0], 0.056, 0.05), [-0.1, -0.05, -0.1], [0.1, 0.34, 0.1], skin));
      const s = blend(0.09, limb([0, 0.06, -0.13], [0, 0.06, 0.13], 0.075), egg([0, -0.1, 0], [0.13, 0.2, 0.2])); b.add(mesh((p) => Math.max(s(p), -0.2 - p[1]), [-0.2, -0.24, -0.3], [0.2, 0.2, 0.3], shirt)); b.position.set(x, 0, z); b.rotation.y = turn; g.add(b); };
    bust(-0.2, 0.05, -0.95, M.shirt, M.hair, true, M.skin); bust(0.22, -0.2, -1.95, M.sun, mat("#2b1b14", { roughness: 0.7 }), false, mat("#8d5535"));
    cam.position.set(0, 0.35, 3.05); cam.lookAt(0, 0.165, 0);
  }
  return shot(r, scene, cam);
}

// Rural hills behind the app. The glass panels bend this picture, so it needs clear shapes and color.
export function landscape(w, h) {
  const { r, scene } = setup(w, h), tall = h > w;
  scene.environmentIntensity = 0.3;
  scene.traverse((o) => { if (o.isDirectionalLight) o.intensity *= 0.55; });
  const sky = Object.assign(document.createElement("canvas"), { width: 8, height: 512 }), x = sky.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 512);
  for (const [t, c] of [[0, "#07331d"], [0.2, "#0c4a2b"], [0.36, "#1f7a4c"], [0.46, "#86b765"], [0.52, "#d9c07a"]]) g.addColorStop(t, c);
  x.fillStyle = g; x.fillRect(0, 0, 8, 512);
  scene.background = new THREE.CanvasTexture(sky); scene.background.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.5, 48, 32), new THREE.MeshBasicMaterial({ color: "#efd48c", toneMapped: false })); sun.position.set(tall ? 2.6 : 7, 3.5, -26); scene.add(sun);
  for (const [s, o] of [[2.1, 0.16], [3.0, 0.1], [4.2, 0.06]]) { const a = new THREE.Mesh(new THREE.CircleGeometry(s, 64), glow(o, "#ffdf7a")); a.position.copy(sun.position); a.position.z -= 2; scene.add(a); }
  const key = new THREE.DirectionalLight("#ffe2a0", 1.9); key.position.set(9, 7, -7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.002; key.shadow.normalBias = 0.05; key.shadow.radius = 8;
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 }); scene.add(key);
  const layers = [[-22, 2.6, "#4f9c62", 1.7, 0.4], [-16, 1.75, "#2f8a56", 1.5, 1.9], [-11, 0.95, "#1f7747", 1.15, 3.4], [-6.5, 0.25, "#17663c", 0.8, 5.2], [-2, -0.45, "#11532f", 0.35, 7.7]];
  const top = ([z, y, , a, s], px) => y + a * (0.55 * Math.sin(px * 0.42 + s) + 0.3 * Math.sin(px * 0.93 + s * 2.1) + 0.1 * Math.sin(px * 2.1 + s));
  const hill = (L) => { const [z, , color] = L, geo = new THREE.PlaneGeometry(46, 1, 320, 24), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), t = 0.5 - p.getY(i), y = top(L, px); p.setXYZ(i, px, y - 0.9 * (1 - Math.cos(t * 1.57)) * 1.2 - t * t * 2.2, z + Math.sin(t * 1.57) * 6); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat(color, { roughness: 0.85, clearcoat: 0, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m); };
  layers.forEach(hill);
  const tree = (L, px, s, c) => { const y = top(layers[L], px) - 0.05, z = layers[L][0] + 0.7, t = new THREE.Group();
    add(t, new THREE.CylinderGeometry(0.05, 0.07, 0.5, 12), M.wood, 0, 0.15, 0);
    t.add(mesh(blend(0.18, ball([0, 0.62, 0], 0.32), ball([0.24, 0.5, 0.05], 0.22), ball([-0.24, 0.5, 0], 0.23), ball([0.05, 0.88, 0], 0.22)), [-0.6, 0.1, -0.5], [0.6, 1.25, 0.5], mat(c, { roughness: 0.8, clearcoat: 0 }), 0.03)); t.position.set(px, y, z); t.scale.setScalar(s); scene.add(t); };
  for (const [L, px, s, c] of [[1, -2.3, 1.3, "#3c9a5f"], [1, 4.6, 1.2, "#3c9a5f"], [2, -3.6, 1.2, "#2f8a52"], [2, -2.7, 0.85, "#3f9f62"], [2, 1.7, 1.0, "#3f9f62"], [3, 2.1, 1.0, "#2b8450"], [3, -1.9, 0.8, "#2b8450"], [2, 7.2, 1.3, "#2f8a52"], [1, 9.4, 1.4, "#3c9a5f"], [2, -8.2, 1.4, "#3f9f62"], [1, -9.7, 1.3, "#3c9a5f"], [3, 5.6, 1.1, "#2b8450"], [3, -6.2, 1.2, "#2f8a52"]]) tree(L, px, s, c);
  // The nearest house, small and far away.
  const H = new THREE.Group(); box(H, 0.9, 0.55, 0.7, mat("#f3ead6"), 0, 0.27, 0, 0.03);
  const roof = add(H, new THREE.CylinderGeometry(0.001, 0.78, 0.45, 4), mat("#c98f58"), 0, 0.76, 0); roof.rotation.y = Math.PI / 4;
  box(H, 0.17, 0.33, 0.03, mat("#11603c"), -0.18, 0.17, 0.36, 0.01); box(H, 0.18, 0.17, 0.03, new THREE.MeshBasicMaterial({ color: "#ffe28a" }), 0.19, 0.3, 0.36, 0.01);
  const [hl, hx] = tall ? [3, 0.75] : [2, -0.2]; H.position.set(hx, top(layers[hl], hx) - 0.08, layers[hl][0] + 1); H.rotation.y = 0.35; scene.add(H);
  for (const [px, py, z, s] of [[-3, 7.2, -24, 1.1], [4.2, 9.4, -25, 0.9], [-9, 6.6, -24, 1.2], [11, 8.2, -25, 1.3]]) {
    const c = mesh(blend(0.35, ball([0, 0, 0], 0.62), ball([0.75, -0.12, 0], 0.46), ball([-0.75, -0.14, 0], 0.42), ball([0.32, 0.3, 0], 0.42)), [-1.4, -0.9, -0.9], [1.5, 0.95, 0.9], mat("#7fc39a", { roughness: 0.9, clearcoat: 0, transparent: true, opacity: 0.55 }), 0.06);
    c.castShadow = false; c.position.set(px, py, z); c.scale.set(s, s * 0.62, s); scene.add(c); }
  const cam = new THREE.PerspectiveCamera(tall ? 44 : 34, w / h, 0.1, 80); cam.position.set(0, 2.3, 7); cam.lookAt(0, tall ? 0.9 : 1.6, -10);
  return shot(r, scene, cam);
}

// One picture per question in the guided visit.
function monitor(g, message) {
  box(g, 1.1, 0.62, 0.3, M.white, 0, 0, 0, 0.11);
  const c = Object.assign(document.createElement("canvas"), { width: 640, height: 400 }), x = c.getContext("2d");
  x.fillStyle = "#cfe8d8"; x.fillRect(0, 0, 640, 400); x.fillStyle = "#08341e"; x.font = "700 52px sans-serif";
  if (message === "on") {
    x.fillText("SYS", 40, 110); x.fillText("DIA", 40, 230); x.font = "700 96px sans-serif"; x.fillText("– – –", 190, 124); x.fillText("– – –", 190, 246);
    x.lineWidth = 9; x.strokeStyle = "#08341e"; x.strokeRect(428, 300, 140, 66); x.fillRect(570, 318, 14, 30); for (const q of [0, 1, 2]) x.fillRect(441 + q * 41, 313, 32, 40);
  } else { x.font = "700 96px sans-serif"; x.fillText("– – –", 190, 160); x.fillText("– – –", 190, 300); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  box(g, 0.66, 0.43, 0.02, M.frame, -0.14, 0.02, 0.15, 0.01);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.375), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); s.position.set(-0.14, 0.02, 0.1615); g.add(s);
  const b = add(g, new THREE.CylinderGeometry(0.085, 0.085, 0.05, 40), M.sun, 0.37, 0.07, 0.155); b.rotation.x = Math.PI / 2;
  const b2 = add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 40), M.shirt, 0.37, -0.12, 0.155); b2.rotation.x = Math.PI / 2;
}
const band = (g, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z);
  add(o, new THREE.LatheGeometry([[0.27, -0.24], [0.33, -0.24], [0.36, -0.2], [0.37, 0], [0.36, 0.2], [0.33, 0.24], [0.27, 0.24], [0.26, 0], [0.27, -0.24]].map((p) => new THREE.Vector2(...p)), 64), M.cuff, 0, 0, 0);
  add(o, new THREE.CylinderGeometry(0.373, 0.373, 0.05, 64, 1, true), M.sun, 0, 0, 0); g.add(o); return o; };
const tube = (g, ...ps) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ps.map((p) => new THREE.Vector3(...p))), 80, 0.028, 12), M.frame, 0, 0, 0);

export function question(kind, arm = "table") {
  const { r, scene } = setup(1080, 720), g = new THREE.Group(); scene.add(g);
  const cam = new THREE.PerspectiveCamera(20, 1.5, 0.1, 30), look = (p, t) => { cam.position.set(...p); cam.lookAt(...t); };
  const beam = (a, b, z) => { for (const [q, o] of [[0.004, 1], [0.011, 0.3], [0.022, 0.1]]) { const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], 0), m = new THREE.Mesh(new THREE.CylinderGeometry(q, q, v.length(), 12), glow(o)); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); g.add(m); } };
  const ground = (y) => { floor(scene).position.y = y; };
  if (["battery", "damage", "checked"].includes(kind)) {
    const key = scene.children.find((o) => o.isDirectionalLight && o.castShadow); key.position.set(1.4, 3, 3); key.target.position.set(0, 0, 0);
    const m = new THREE.Group(); g.add(m); ground(-0.32); monitor(m, kind === "battery" ? "on" : "");
    if (kind === "battery") { m.rotation.y = -0.22; look([0.3, 0.75, 4.5], [0, -0.02, 0]); }
    if (kind === "damage") { m.position.x = 0.5; m.rotation.y = -0.25; const b = band(g, -0.72, -0.06, 0.1); b.rotation.z = 0.12; tube(g, [-0.36, -0.12, 0.25], [-0.2, -0.27, 0.5], [0.05, -0.28, 0.55], [0.1, -0.2, 0.3], [0.02, -0.08, 0.1]); look([0.3, 1.1, 5.4], [-0.08, -0.03, 0]); }
    if (kind === "checked") { m.position.x = -0.36; m.rotation.y = 0.2;
      const c = new THREE.Group(); box(c, 0.66, 0.68, 0.09, M.white, 0, 0, 0, 0.04); box(c, 0.66, 0.17, 0.1, M.shirt, 0, 0.27, 0.002, 0.04);
      for (const q of [-0.17, 0.17]) add(c, new THREE.CylinderGeometry(0.022, 0.022, 0.15, 16), M.frame, q, 0.36, 0.03);
      c.add(mesh(blend(0.02, limb([-0.15, -0.07, 0.07], [-0.04, -0.19, 0.07], 0.038), limb([-0.04, -0.19, 0.07], [0.17, 0.08, 0.07], 0.038)), [-0.25, -0.28, 0], [0.27, 0.18, 0.14], M.sun, 0.01));
      c.position.set(0.68, 0.03, 0.12); c.rotation.y = -0.3; g.add(c); look([0.1, 0.8, 5.2], [0.12, 0.02, 0]); }
  } else {
    chair(g); if (arm === "table" && (kind === "arm" || kind === "cuff")) table(g); person(g, { arm }); ground(0);
    if (kind === "cuff") look([1.0, 1.3, 2.5], [0.13, 0.9, 0.12]);
    if (kind === "arm") { beam([-0.42, HEART], [0.95, HEART], 0.3); look([0.9, 1.25, 3.5], [0.26, 0.93, 0.05]); }
    if (kind === "back") { beam([-0.165, 0.5], [-0.15, 1.16], 0.26); look([-1.0, 1.15, 3.4], [0.02, 0.84, 0]); }
    if (kind === "legs") { beam([0.2, 0.012], [0.72, 0.012], 0.24); look([1.5, 0.85, 3.2], [0.26, 0.31, 0]); }
  }
  return shot(r, scene, cam);
}
