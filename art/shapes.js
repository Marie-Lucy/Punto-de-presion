// Smooth clay-like shapes: each part is a distance function turned into a mesh (surface nets).
import * as THREE from "three";

const len = Math.hypot;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
export const ball = (c, r) => (p) => len(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
export const egg = (c, r) => (p) => {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const a = len(x / r[0], y / r[1], z / r[2]), b = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return b ? (a * (a - 1)) / b : -Math.min(...r);
};
// Limb from a to b, with radius ra at a and rb at b.
export const limb = (a, b, ra, rb = ra) => {
  const d = b.map((v, i) => v - a[i]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (p) => {
    const q = p.map((v, i) => v - a[i]);
    const t = Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / dd));
    return len(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - (ra + (rb - ra) * t);
  };
};
export const blend = (k, ...f) => (p) => f.reduce((d, g) => smin(d, g(p), k), 1e3);
export const cut = (f, g, k = 0.018) => (p) => -smin(-f(p), g(p), k);

export function mesh(f, min, max, material, step = 0.009) {
  const n = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1);
  const at = (i, j, k) => [min[0] + i * step, min[1] + j * step, min[2] + k * step];
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[id(i, j, k)] = f(at(i, j, k));
  const cell = new Int32Array(v.length).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0; const s = [0, 0, 0];
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, a = [0, 0, 0];
      a[(ax + 1) % 3] = u; a[(ax + 2) % 3] = w;
      const b = [...a]; b[ax] = 1;
      const va = v[id(i + a[0], j + a[1], k + a[2])], vb = v[id(i + b[0], j + b[1], k + b[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb); c++;
      for (let q = 0; q < 3; q++) s[q] += a[q] + (b[q] - a[q]) * t;
    }
    if (!c) continue;
    const p = [i, j, k].map((g, q) => min[q] + (g + s[q] / c) * step), h = 0.002;
    const g = [0, 1, 2].map((q) => { const x = [...p], y = [...p]; x[q] += h; y[q] -= h; return f(x) - f(y); }), l = len(...g) || 1;
    cell[id(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...g.map((x) => x / l));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let ax = 0; ax < 3; ax++) {
    const o = [i, j, k], e = [...o]; e[ax]++;
    const a = v[id(...o)] < 0, b = v[id(...e)] < 0;
    if (a === b) continue;
    const q = (du, dw) => { const c = [...o]; c[(ax + 1) % 3] -= du; c[(ax + 2) % 3] -= dw; return cell[id(...c)]; };
    const [A, B, C, D] = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)];
    a ? idx.push(A, B, C, A, C, D) : idx.push(A, C, B, A, D, C);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true;
  return m;
}
