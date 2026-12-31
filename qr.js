// Zero-dependency ISO/IEC 18004 QR Code generator (Byte mode, ECC Level M, Versions 1-10).
// Renders crisp SVG 100% offline so clinics can scan a visit summary without cloud servers.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}

const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGen(deg) {
  let g = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}

function rsEncode(data, ecLen) {
  const gen = rsGen(ecLen);
  const rem = new Uint8Array(ecLen);
  for (const byte of data) {
    const f = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (f) for (let i = 0; i < ecLen; i++) rem[i] ^= mul(gen[i + 1], f);
  }
  return rem;
}

// Version table for ECC Level M: [totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCenters]
const VERSIONS = {
  1: [26, 10, 1, 16, 0, 0, []],
  2: [44, 16, 1, 28, 0, 0, [6, 18]],
  3: [70, 26, 1, 44, 0, 0, [6, 22]],
  4: [100, 18, 2, 32, 0, 0, [6, 26]],
  5: [134, 24, 2, 43, 0, 0, [6, 30]],
  6: [172, 16, 4, 27, 0, 0, [6, 34]],
  7: [196, 18, 4, 31, 0, 0, [6, 22, 38]],
  8: [242, 22, 2, 38, 2, 39, [6, 24, 42]],
  9: [292, 22, 3, 36, 2, 37, [6, 26, 46]],
  10: [346, 26, 4, 43, 1, 44, [6, 28, 50]],
};

function pickVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const [, , b1, d1, b2, d2] = VERSIONS[v];
    const dataCap = b1 * d1 + b2 * d2;
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    if (headerBits + byteLen * 8 <= dataCap * 8) return v;
  }
  throw new Error("QR payload too long");
}

function makeCodewords(bytes, ver) {
  const [, ecLen, b1, d1, b2, d2] = VERSIONS[ver];
  const totalData = b1 * d1 + b2 * d2;
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4); // Byte mode
  push(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) push(b, 8);
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  for (let p = 0; out.length < totalData; p++) out.push(p % 2 === 0 ? 0xec : 0x11);

  const dataBlocks = [], ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const blk = out.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }
  for (let i = 0; i < b2; i++) {
    const blk = out.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }
  const interleaved = [];
  const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
  for (let i = 0; i < ecLen; i++) for (const blk of ecBlocks) interleaved.push(blk[i]);
  return interleaved;
}

function formatBits(mask) {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) if ((rem >> i) & 1) rem ^= poly << (i - 10);
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function versionBits(ver) {
  let rem = ver << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) if ((rem >> i) & 1) rem ^= poly << (i - 12);
  return (ver << 12) | rem;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penalty(grid, n) {
  let score = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
      else run = 1;
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
      else run = 1;
    }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

export function encodeQR(text) {
  const bytes = new TextEncoder().encode(text);
  const ver = pickVersion(bytes.length);
  const size = ver * 4 + 17;
  const codewords = makeCodewords(bytes, ver);
  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const set = (r, c, v) => {
    if (r >= 0 && r < size && c >= 0 && c < size) { grid[r][c] = v ? 1 : 0; reserved[r][c] = 1; }
  };

  const finder = (tr, tc) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        set(tr + r, tc + c, dark);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  const centers = VERSIONS[ver][6];
  for (const r of centers) {
    for (const c of centers) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) set(6, i, i % 2 === 0);
    if (!reserved[i][6]) set(i, 6, i % 2 === 0);
  }
  set(size - 8, 8, 1); // Dark module

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
    if (i < 8) {
      if (!reserved[8][size - 1 - i]) reserved[8][size - 1 - i] = 1;
      if (!reserved[size - 1 - i][8]) reserved[size - 1 - i][8] = 1;
    }
  }
  // Reserve & write version info for >= 7
  if (ver >= 7) {
    const vb = versionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = (vb >> i) & 1;
      const r = Math.floor(i / 3), c = size - 11 + (i % 3);
      set(r, c, bit);
      set(c, r, bit);
    }
  }

  // Place data bits
  const dataBits = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) dataBits.push((cw >> i) & 1);
  let idx = 0, up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          grid[r][c] = idx < dataBits.length ? dataBits[idx++] : 0;
        }
      }
    }
    up = !up;
  }

  // Choose best mask
  let best = null, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const g = grid.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && MASKS[m](r, c)) g[r][c] ^= 1;
      }
    }
    const fmt = formatBits(m);
    const coords1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    const coords2 = [[size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8], [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> (14 - i)) & 1;
      g[coords1[i][0]][coords1[i][1]] = bit;
      g[coords2[i][0]][coords2[i][1]] = bit;
    }
    const sc = penalty(g, size);
    if (sc < bestScore) { bestScore = sc; best = g; }
  }
  return { size, grid: best, version: ver };
}

export function qrSvg(text, { label = "QR code" } = {}) {
  const { size, grid } = encodeQR(text);
  const quiet = 3;
  const total = size + quiet * 2;
  let path = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) path += `M${c + quiet},${r + quiet}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${path}" fill="#0f2922"/></svg>`;
}
