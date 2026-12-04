/* =========================================================================
   Mechanism: Interactive 3D Electric Field & Superposition Sandbox
   - Pull/click +q or -q from charge pool, or stamp Line, Triangle, Square, Ring
   - Edit individual charge magnitude (1..6 uC), flip sign, drag, or delete
   - Dotted measurement lines r_i + component vectors E_i + net E_net + Force F
   - Draw equipotentials live (Draw V at P, Click-to-V, Auto V Map)
   - Toggle 3D Potential Hills & Wells (y ~ V) and release test charge q0 on Play
   ========================================================================= */
import { HUES, D2R, clamp01, INK_HEX, PAPER_HEX } from '../kit.js';

const K_E = 8.99;          // 1/(4*pi*eps0) scaled so 1 uC at 1 m -> 8.99 kN/C, 8.99 kV
const X_LIM = 4.85;
const Z_LIM = 3.35;
const R_SOFT = 0.22;       // field softening radius near charge centers
const R_CHARGE = 0.21;
const MIN_CHARGE_SEP = 0.44;
const M_Q0 = 2.0;          // test charge inertia (g) so K = 0.5*M_Q0*v^2 and a = q0*E/M_Q0 conserve E_tot
const MAX_CHARGES = 24;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snapVal = (v, step = 0.25) => Math.round(v / step) * step;
const chargeRadius = (c) => R_CHARGE * (0.88 + 0.07 * Math.abs(c.q));

// ---------- 1. Stampers (exact symmetry coordinates, un-snapped) ----------
const STAMPERS = [
  {
    key: 'dipole',
    name: 'Dipole',
    probe: { x: 0, z: 1.25 },
    charges: () => [
      { x: -1.5, z: 0, q: 2 },
      { x: 1.5, z: 0, q: -2 },
    ],
  },
  {
    key: 'line',
    name: 'Line (3)',
    probe: { x: 0, z: 1.25 },
    charges: () => [
      { x: -2.0, z: 0, q: 1 },
      { x: 0.0, z: 0, q: -2 },
      { x: 2.0, z: 0, q: 1 },
    ],
  },
  {
    key: 'triangle',
    name: 'Triangle (3)',
    probe: { x: 0, z: 0 },
    charges: () => {
      const R = 2.0;
      return [0, 1, 2].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
        return { x: R * Math.cos(a), z: R * Math.sin(a), q: 2 };
      });
    },
  },
  {
    key: 'square',
    name: 'Square (4)',
    probe: { x: 0, z: 0 },
    charges: () => [
      { x: -1.5, z: -1.5, q: 2 },
      { x: 1.5, z: -1.5, q: 2 },
      { x: 1.5, z: 1.5, q: 2 },
      { x: -1.5, z: 1.5, q: 2 },
    ],
  },
  {
    key: 'ring6',
    name: 'Ring (6)',
    probe: { x: 0, z: 0 },
    charges: () => {
      const R = 2.0;
      return Array.from({ length: 6 }, (_, k) => {
        const a = (k * Math.PI * 2) / 6;
        return { x: R * Math.cos(a), z: R * Math.sin(a), q: 1 };
      });
    },
  },
  {
    key: 'ring8',
    name: 'Ring (8)',
    probe: { x: 0, z: 0 },
    charges: () => {
      const R = 2.25;
      return Array.from({ length: 8 }, (_, k) => {
        const a = (k * Math.PI * 2) / 8;
        return { x: R * Math.cos(a), z: R * Math.sin(a), q: 1 };
      });
    },
  },
  {
    key: 'zeroe',
    name: 'Zero-E (1 vs 4)',
    probe: { x: -0.5, z: 0 },
    charges: () => [
      { x: -1.5, z: 0, q: 1 },
      { x: 1.5, z: 0, q: 4 },
    ],
  },
];

// ---------- 2. Exact Coulomb superposition & potential (3D) ----------
function evalElectrostatics(charges, x, y, z) {
  let ex = 0, ey = 0, ez = 0, V = 0;
  const contribs = [];
  for (let i = 0; i < charges.length; i++) {
    const c = charges[i];
    const dx = x - c.x;
    const dy = y;
    const dz = z - c.z;
    const rTrue = Math.hypot(dx, dy, dz);
    const r = Math.max(R_SOFT, rTrue);
    const ux = rTrue > 1e-6 ? dx / rTrue : 1;
    const uy = rTrue > 1e-6 ? dy / rTrue : 0;
    const uz = rTrue > 1e-6 ? dz / rTrue : 0;
    const mag = (K_E * Math.abs(c.q)) / (r * r);
    const sgn = c.q >= 0 ? 1 : -1;
    const exi = mag * sgn * ux;
    const eyi = mag * sgn * uy;
    const ezi = mag * sgn * uz;
    const Vi = (K_E * c.q) / r;
    ex += exi;
    ey += eyi;
    ez += ezi;
    V += Vi;
    contribs.push({ id: c.id, q: c.q, x: c.x, z: c.z, rTrue, r, Ei: mag, exi, eyi, ezi, Vi });
  }
  const Emag = Math.hypot(ex, ey, ez);
  return { ex, ey, ez, Emag, V, contribs };
}

function evalFast(charges, x, y, z) {
  let ex = 0, ey = 0, ez = 0, V = 0;
  for (let i = 0; i < charges.length; i++) {
    const c = charges[i];
    const dx = x - c.x;
    const dy = y;
    const dz = z - c.z;
    const rTrue = Math.hypot(dx, dy, dz);
    const r = rTrue < R_SOFT ? R_SOFT : rTrue;
    const invR = 1 / r;
    const f = (K_E * c.q) * invR * invR;
    const ux = rTrue > 1e-6 ? dx / rTrue : 1;
    const uy = rTrue > 1e-6 ? dy / rTrue : 0;
    const uz = rTrue > 1e-6 ? dz / rTrue : 0;
    ex += f * ux;
    ey += f * uy;
    ez += f * uz;
    V += (K_E * c.q) * invR;
  }
  return { ex, ey, ez, Emag: Math.hypot(ex, ey, ez), V };
}

// ---------- 3. Stitched Marching Squares for equipotential contours ----------
const MS_TABLE = {
  0: [], 15: [],
  1: [[3, 0]], 14: [[3, 0]],
  2: [[0, 1]], 13: [[0, 1]],
  3: [[3, 1]], 12: [[3, 1]],
  4: [[1, 2]], 11: [[1, 2]],
  6: [[0, 2]], 9: [[0, 2]],
  7: [[3, 2]], 8: [[3, 2]],
};

function marchingContours2D(vFn, level, xMin, xMax, zMin, zMax, nx, nz) {
  const dx = (xMax - xMin) / nx;
  const dz = (zMax - zMin) / nz;
  const cols = nx + 1;
  const grid = new Float64Array(cols * (nz + 1));
  for (let iz = 0; iz <= nz; iz++) {
    const z = zMin + iz * dz;
    for (let ix = 0; ix <= nx; ix++) grid[iz * cols + ix] = vFn(xMin + ix * dx, z);
  }
  const frac = (a, b) => (Math.abs(b - a) < 1e-9 ? 0.5 : clamp01((level - a) / (b - a)));
  const edges = [];

  for (let iz = 0; iz < nz; iz++) {
    const z0 = zMin + iz * dz, z1 = z0 + dz;
    for (let ix = 0; ix < nx; ix++) {
      const x0 = xMin + ix * dx, x1 = x0 + dx;
      const v0 = grid[iz * cols + ix];
      const v1 = grid[iz * cols + ix + 1];
      const v2 = grid[(iz + 1) * cols + ix + 1];
      const v3 = grid[(iz + 1) * cols + ix];
      const code = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (code === 0 || code === 15) continue;

      let pairs = MS_TABLE[code];
      if (!pairs) {
        const vc = vFn(0.5 * (x0 + x1), 0.5 * (z0 + z1));
        if (code === 5) pairs = vc >= level ? [[3, 2], [0, 1]] : [[3, 0], [1, 2]];
        else pairs = vc >= level ? [[0, 3], [2, 1]] : [[0, 1], [3, 2]];
      }
      const edgePt = (e) => {
        if (e === 0) return [x0 + dx * frac(v0, v1), z0];
        if (e === 1) return [x1, z0 + dz * frac(v1, v2)];
        if (e === 2) return [x0 + dx * frac(v3, v2), z1];
        return [x0, z0 + dz * frac(v0, v3)];
      };
      for (const [ea, eb] of pairs) {
        const a = edgePt(ea), b = edgePt(eb);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 1e-6) edges.push([a, b]);
      }
    }
  }

  const keyOf = (p) => `${Math.round(p[0] * 5000)},${Math.round(p[1] * 5000)}`;
  const nodes = new Map();
  const adj = new Map();
  edges.forEach(([a, b], idx) => {
    const ka = keyOf(a), kb = keyOf(b);
    if (ka === kb) return;
    if (!nodes.has(ka)) nodes.set(ka, a);
    if (!nodes.has(kb)) nodes.set(kb, b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka).push({ idx, to: kb });
    adj.get(kb).push({ idx, to: ka });
  });

  const used = new Uint8Array(edges.length);
  const chains = [];
  function walk(start) {
    const ch = [nodes.get(start)];
    let cur = start;
    while (true) {
      const next = (adj.get(cur) || []).find((e) => !used[e.idx]);
      if (!next) break;
      used[next.idx] = 1;
      cur = next.to;
      ch.push(nodes.get(cur));
    }
    if (ch.length >= 2) chains.push(ch);
  }
  for (const [k, list] of adj.entries()) {
    if (list.length === 1 && list.some((e) => !used[e.idx])) walk(k);
  }
  for (const [k, list] of adj.entries()) {
    while (list.some((e) => !used[e.idx])) walk(k);
  }
  return chains;
}

// ---------- 4. Slice geometry helper for graphs ----------
function getSliceSpec(state) {
  const m = state.mech;
  const px = m.px ?? 0, pz = m.pz ?? 1.25;
  const mode = state.sliceMode || 'x';
  if (mode === 'z') {
    return {
      x0: px, z0: -Z_LIM, x1: px, z1: Z_LIM,
      ux: 0, uz: 1, len: 2 * Z_LIM, sMin: -Z_LIM, sMax: Z_LIM,
      uProbe: clamp01((pz + Z_LIM) / (2 * Z_LIM)),
      axisLabel: `z along x = ${px.toFixed(2)} m`,
    };
  }
  if (mode === 'p') {
    const d = Math.hypot(px, pz);
    const ux = d > 0.05 ? px / d : 1;
    const uz = d > 0.05 ? pz / d : 0;
    const halfSpan = 4.6;
    const sProj = px * ux + pz * uz;
    return {
      x0: -ux * halfSpan, z0: -uz * halfSpan, x1: ux * halfSpan, z1: uz * halfSpan,
      ux, uz, len: 2 * halfSpan, sMin: -halfSpan, sMax: halfSpan,
      uProbe: clamp01((sProj + halfSpan) / (2 * halfSpan)),
      axisLabel: 's along O -> P line (m)',
    };
  }
  return {
    x0: -X_LIM, z0: pz, x1: X_LIM, z1: pz,
    ux: 1, uz: 0, len: 2 * X_LIM, sMin: -X_LIM, sMax: X_LIM,
    uProbe: clamp01((px + X_LIM) / (2 * X_LIM)),
    axisLabel: `x along z = ${pz.toFixed(2)} m`,
  };
}

// ---------- 5. Mechanism export ----------
export default {
  id: 'electric-field-lab',
  stampers: STAMPERS,
  meta: {
    pageTitle: 'Electric Field & Superposition Sandbox · AP Physics 2 & C by Mr. F',
    fig: 'Fig. 05',
    caption: 'AP 2 & C · Superposition & 3D Field Lab · by Mr. F',
    title: 'Explore <em>electric fields</em> in 3D space <span style="font:600 11px/1 var(--mono);color:var(--ink-3);letter-spacing:.04em;white-space:nowrap;">by Mr. F</span>',
    lede: 'Drag +q or -q from the pool, stamp lines, triangles, or rings, measure dotted distances r_i to point P, draw equipotentials, and release q0.',
    titleBlock: { title: 'Electric Field Sandbox', dwg: 'AP-EM-005' },
    alt: 'Interactive 3D electrostatics and superposition sandbox',
    layout: 'sheet',
  },
  speeds: [4, 1, 0.5],
  speed: 1,

  layers: [
    { key: 'fieldGrid', label: 'Field Grid (E)', on: true },
    { key: 'fieldLines', label: 'Field Lines', on: false },
    { key: 'field3d', label: '3D Field', on: false },
    { key: 'eNet', label: 'Net Field (E_net)', on: true },
    { key: 'eComp', label: 'Components (E_i)', on: true },
    { key: 'fVec', label: 'Force (F)', on: true },
    { key: 'distLines', label: 'Distances (r_i)', on: true },
    { key: 'snap', label: 'Snap Grid', on: true },
  ],

  view: {
    target: [0, 0.0, 0],
    dir: [0, 8.6, 1.35],
    span: [5.35, 3.85],
    minDist: 4,
    maxDist: 36,
    box: [[-5.0, -0.2, -3.5], [5.0, 1.3, 3.5]],
  },
  compactCallouts: [1, 2, 3],

  timelineStatus(state) {
    const m = state.mech;
    const ev = m.lastEval || { Emag: 0, V: 0, ex: 0, ez: 0 };
    const q0 = state.q0Sign * state.q0Mag;
    if (state.playing || (m.q0Time ?? 0) > 0.001) {
      return `q0 = ${q0 >= 0 ? '+' : ''}${q0.toFixed(1)} μC · t = ${(m.q0Time ?? 0).toFixed(2)} s · |v| = ${(m.q0Speed ?? 0).toFixed(2)} m/s · K = ${(m.q0K ?? 0).toFixed(2)} mJ`;
    }
    const nullHint = ev.Emag < 0.02 && (m.charges?.length ?? 0) > 0 ? ' (Null point E ≈ 0!)' : '';
    return `Click/drag charges or P · Right-drag: orbit 3D · V = ${ev.V >= 0 ? '+' : ''}${ev.V.toFixed(2)} kV · |E_net| = ${ev.Emag.toFixed(2)} kN/C${nullHint}`;
  },

  // ---------- 6. 3-mode scientific graph renderer ----------
  drawCustomPlot(ctx, W, H, state) {
    ctx.clearRect(0, 0, W, H);
    const m = state.mech;
    const charges = m.charges || [];
    const mode = state.plotMode || 'field';
    const padL = 62, padR = 16, padT = 24, padB = 38;
    const pw = W - padL - padR, ph = H - padT - padB;
    ctx.font = '500 17px Geist Mono';

    if (mode === 'energy') {
      const K = m.q0K ?? 0;
      const U = m.q0U ?? 0;
      const Etot = K + U;
      const maxAbs = Math.max(8, Math.abs(K), Math.abs(U), Math.abs(Etot)) * 1.38;
      const Y = (val) => padT + ph * (0.5 - 0.5 * clamp(val / maxAbs, -1, 1));
      const yZero = Y(0);

      ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
      for (const y of [padT, padT + ph * 0.25, padT + ph * 0.75, padT + ph]) {
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(22,27,38,.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(W - padR, yZero); ctx.stroke();

      const bars = [
        { label: 'K (q0)', val: K, col: HUES.blue },
        { label: 'U_E = q0·V', val: U, col: U >= 0 ? HUES.red : '#0b8770' },
        { label: 'E_tot', val: Etot, col: INK_HEX },
      ];
      const bw = (pw - 44) / 3;
      bars.forEach((b, i) => {
        const bx = padL + 12 + i * (bw + 12);
        const yv = Y(b.val);
        const top = Math.min(yZero, yv);
        const bh = Math.max(2, Math.abs(yZero - yv));
        ctx.fillStyle = b.col;
        ctx.fillRect(bx, top, bw, bh);
        ctx.strokeStyle = INK_HEX; ctx.lineWidth = 1.4;
        ctx.strokeRect(bx, top, bw, bh);
        ctx.fillStyle = INK_HEX; ctx.textAlign = 'center';
        const txt = `${b.val >= 0 ? '+' : ''}${b.val.toFixed(1)} mJ`;
        const lblY = b.val >= 0 ? Math.max(padT + 14, top - 6) : Math.min(padT + ph - 6, top + bh + 15);
        ctx.fillText(txt, bx + bw / 2, lblY);
        ctx.fillStyle = 'rgba(22,27,38,.7)';
        ctx.fillText(b.label, bx + bw / 2, H - 10);
      });

      ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.stroke();
      ctx.fillStyle = 'rgba(22,27,38,.65)'; ctx.textAlign = 'right';
      ctx.fillText(`+${maxAbs.toFixed(0)}`, padL - 6, padT + 10);
      ctx.fillText('0', padL - 6, yZero + 5);
      ctx.fillText(`-${maxAbs.toFixed(0)}`, padL - 6, padT + ph + 2);
      return;
    }

    const sl = getSliceSpec(state);
    const pySlice = state.layers?.field3d ? (m.py ?? 0) : 0;
    const N = 110;
    const pts = [];
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const x = sl.x0 + (sl.x1 - sl.x0) * u;
      const z = sl.z0 + (sl.z1 - sl.z0) * u;
      const ev = evalFast(charges, x, pySlice, z);
      const ePar = ev.ex * sl.ux + ev.ez * sl.uz;
      pts.push({ u, Emag: ev.Emag, ePar, V: ev.V });
    }

    if (mode === 'field') {
      let maxE = 10;
      pts.forEach((p) => { maxE = Math.max(maxE, Math.min(80, p.Emag)); });
      maxE = Math.min(85, maxE * 1.12);
      const X = (u) => padL + pw * u;
      const Y = (val) => padT + ph * (0.5 - 0.48 * clamp(val / maxE, -1, 1));
      const yZero = Y(0);

      ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
      for (const y of [padT, padT + ph * 0.25, padT + ph * 0.75, padT + ph]) {
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(22,27,38,.36)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(W - padR, yZero); ctx.stroke();

      // Signed parallel component E_parallel (dashed ink)
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = INK_HEX; ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((p, k) => (k === 0 ? ctx.moveTo(X(p.u), Y(p.ePar)) : ctx.lineTo(X(p.u), Y(p.ePar))));
      ctx.stroke();
      ctx.restore();

      // Magnitude |E| (solid blue)
      ctx.strokeStyle = HUES.blue; ctx.lineWidth = 2.8;
      ctx.beginPath();
      pts.forEach((p, k) => (k === 0 ? ctx.moveTo(X(p.u), Y(p.Emag)) : ctx.lineTo(X(p.u), Y(p.Emag))));
      ctx.stroke();

      const evP = m.lastEval || { Emag: 0 };
      ctx.strokeStyle = 'rgba(22,27,38,.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(X(sl.uProbe), padT); ctx.lineTo(X(sl.uProbe), padT + ph); ctx.stroke();
      ctx.fillStyle = PAPER_HEX; ctx.strokeStyle = HUES.blue; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(X(sl.uProbe), Y(Math.min(maxE, evP.Emag)), 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(W - padR, padT + ph); ctx.stroke();
      ctx.fillStyle = 'rgba(22,27,38,.65)'; ctx.textAlign = 'right';
      ctx.fillText(`+${maxE.toFixed(0)}`, padL - 6, padT + 10);
      ctx.fillText('0', padL - 6, yZero + 5);
      ctx.fillText(`-${maxE.toFixed(0)}`, padL - 6, padT + ph + 2);
      ctx.textAlign = 'left';
      ctx.fillStyle = HUES.blue; ctx.fillText('|E|', padL + 8, padT + 13);
      ctx.fillStyle = INK_HEX; ctx.fillText('E_s (dashed)', padL + 50, padT + 13);
      ctx.fillStyle = 'rgba(22,27,38,.55)'; ctx.textAlign = 'center';
      ctx.fillText(sl.axisLabel, padL + pw / 2, H - 10);
      return;
    }

    // mode === 'potential'
    let maxV = 12;
    pts.forEach((p) => { maxV = Math.max(maxV, Math.min(80, Math.abs(p.V))); });
    maxV = Math.min(85, maxV * 1.15);
    const X = (u) => padL + pw * u;
    const Y = (val) => padT + ph * (0.5 - 0.48 * clamp(val / maxV, -1, 1));
    const yZero = Y(0);

    ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
    for (const y of [padT, padT + ph * 0.25, padT + ph * 0.75, padT + ph]) {
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(22,27,38,.45)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(W - padR, yZero); ctx.stroke();

    ctx.strokeStyle = HUES.red; ctx.lineWidth = 2.8;
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(X(p.u), Y(p.V)) : ctx.lineTo(X(p.u), Y(p.V))));
    ctx.stroke();

    const evP = m.lastEval || { V: 0 };
    ctx.strokeStyle = 'rgba(22,27,38,.45)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(X(sl.uProbe), padT); ctx.lineTo(X(sl.uProbe), padT + ph); ctx.stroke();
    ctx.fillStyle = PAPER_HEX; ctx.strokeStyle = HUES.red; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(X(sl.uProbe), Y(evP.V), 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(W - padR, padT + ph); ctx.stroke();
    ctx.fillStyle = 'rgba(22,27,38,.65)'; ctx.textAlign = 'right';
    ctx.fillText(`+${maxV.toFixed(0)}kV`, padL - 5, padT + 10);
    ctx.fillText('0', padL - 6, yZero + 5);
    ctx.fillText(`-${maxV.toFixed(0)}kV`, padL - 5, padT + ph + 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = HUES.red; ctx.fillText('V(s) (E_s = -dV/ds)', padL + 8, padT + 13);
    ctx.fillStyle = 'rgba(22,27,38,.55)'; ctx.textAlign = 'center';
    ctx.fillText(sl.axisLabel, padL + pw / 2, H - 10);
  },

  // ---------- 7. Build 3D sandbox stage & interactive controllers ----------
  build(kit, api) {
    const { state } = api;
    const { THREE, part, toon, M, lineMat, renderer, scene, camera, controls, INK } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const canvas = renderer.domElement;
    const vtagBox = document.getElementById('vtags');

    const UP = new THREE.Vector3(0, 1, 0);
    const FWD_Z = new THREE.Vector3(0, 0, 1);
    const tmpDir = new THREE.Vector3();
    const tmpPos = new THREE.Vector3();

    const matPos = toon('#e5482f');
    const matNeg = toon('#2f7de1');
    const matQ0Pos = toon('#d98e04');
    const matQ0Neg = toon('#0ea5e9');
    const matEm = toon('#0b8770');

    // Sandbox state stored in state.mech
    const m = state.mech;
    m.charges = [];
    m.nextId = 1;
    m.selectedId = null;
    m.px = 0.0;
    m.py = 0.0;
    m.pz = 1.25;
    m.q0x = m.px;
    m.q0y = m.py;
    m.q0z = m.pz;
    m.q0vx = 0;
    m.q0vy = 0;
    m.q0vz = 0;
    m.q0Time = 0;
    m.q0Speed = 0;
    m.q0K = 0;
    m.q0U = 0;
    m.q0Trail = [[m.px, m.py, m.pz]];
    m.hillsOn = false;
    m.hillBlend = 0;
    m.topView = true;
    m.clickVMode = false;
    m.autoV = false;
    m.userToggledFieldLines = false;
    m.stampedLevels = []; // { V, color }
    m.lastEval = { ex: 0, ey: 0, ez: 0, Emag: 0, V: 0, contribs: [] };

    let fieldDirty = true;
    let linesDirty = true;
    let cage3dDirty = true;
    let contoursDirty = true;
    let hillsDirty = true;
    let superDirty = true;

    function surfaceHeight(x, z, blend = m.hillBlend) {
      if (blend <= 0.001 || m.charges.length === 0) return 0;
      const ev = evalFast(m.charges, x, 0, z);
      return Math.tanh(ev.V / 28) * 1.35 * blend;
    }

    // ---- Helper: 3D Vector Arrow ----
    function makeVectorArrow(hex, radius = 0.026, headR = 0.070, headH = 0.20) {
      const mat = toon(hex);
      const g = new THREE.Group();
      const shaft = part(new THREE.CylinderGeometry(radius, radius, 1, 12).translate(0, 0.5, 0), mat, { edges: false });
      const head = part(new THREE.ConeGeometry(headR, headH, 14).translate(0, headH * 0.5, 0), mat, { edges: 35 });
      g.add(shaft, head);
      return {
        group: g,
        mat,
        set(origin, dx, dy, dz, len) {
          if (len < 0.02) { g.visible = false; return; }
          const mLen = Math.hypot(dx, dy, dz);
          if (mLen < 1e-6) { g.visible = false; return; }
          g.visible = true;
          tmpDir.set(dx / mLen, dy / mLen, dz / mLen);
          g.position.copy(origin);
          g.quaternion.setFromUnitVectors(UP, tmpDir);
          const sLen = Math.max(0.05, len - headH * 0.55);
          shaft.scale.y = sLen;
          head.position.y = sLen;
        },
      };
    }

    const vecLen = (mag) => (mag < 0.015 ? 0 : Math.min(1.75, 0.26 * Math.log1p(mag * 0.72)));

    // ---- Grounded Dielectric Coordinate Table ----
    const W_TAB = 10.4, D_TAB = 7.4;
    const tableGroup = new THREE.Group();
    const deck = part(new THREE.BoxGeometry(W_TAB, 0.16, D_TAB), M.alloy);
    deck.position.set(0, -0.08, 0);
    tableGroup.add(deck);

    const railTB = new THREE.BoxGeometry(W_TAB + 0.20, 0.20, 0.12);
    for (const rz of [-D_TAB / 2 - 0.05, D_TAB / 2 + 0.05]) {
      const r = part(railTB, M.steel);
      r.position.set(0, 0.02, rz);
      tableGroup.add(r);
    }
    const railLR = new THREE.BoxGeometry(0.12, 0.20, D_TAB);
    for (const rx of [-W_TAB / 2 - 0.05, W_TAB / 2 + 0.05]) {
      const r = part(railLR, M.steel);
      r.position.set(rx, 0.02, 0);
      tableGroup.add(r);
    }
    for (const cx of [-W_TAB / 2 + 0.32, W_TAB / 2 - 0.32]) {
      for (const cz of [-D_TAB / 2 + 0.32, D_TAB / 2 - 0.32]) {
        const leg = part(new THREE.CylinderGeometry(0.11, 0.13, 0.52, 16), M.dark);
        leg.position.set(cx, -0.42, cz);
        tableGroup.add(leg);
      }
    }

    // Minor (0.25m) & Major (1.0m) coordinate grid lines on table top
    const minorPts = [];
    for (let x = -4.75; x <= 4.75 + 1e-4; x += 0.25) {
      if (Math.abs(x - Math.round(x)) > 1e-3) minorPts.push(new THREE.Vector3(x, 0.002, -3.5), new THREE.Vector3(x, 0.002, 3.5));
    }
    for (let z = -3.25; z <= 3.25 + 1e-4; z += 0.25) {
      if (Math.abs(z - Math.round(z)) > 1e-3) minorPts.push(new THREE.Vector3(-5.0, 0.002, z), new THREE.Vector3(5.0, 0.002, z));
    }
    tableGroup.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(minorPts),
      new THREE.LineBasicMaterial({ color: 0x9aa6b8, transparent: true, opacity: 0.24 })
    ));

    const majorPts = [];
    for (let x = -5; x <= 5; x += 1) majorPts.push(new THREE.Vector3(x, 0.003, -3.5), new THREE.Vector3(x, 0.003, 3.5));
    for (let z = -3; z <= 3; z += 1) majorPts.push(new THREE.Vector3(-5.0, 0.003, z), new THREE.Vector3(5.0, 0.003, z));
    tableGroup.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(majorPts),
      new THREE.LineBasicMaterial({ color: 0x738096, transparent: true, opacity: 0.45 })
    ));

    // Origin axes
    const axisPts = [
      new THREE.Vector3(-5.0, 0.004, 0), new THREE.Vector3(5.0, 0.004, 0),
      new THREE.Vector3(0, 0.004, -3.5), new THREE.Vector3(0, 0.004, 3.5),
    ];
    tableGroup.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(axisPts),
      new THREE.LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: 0.42 })
    ));
    root.add(tableGroup);

    // ---- 3D Potential Hills & Wells Surface ----
    const NX_S = 84, NZ_S = 58;
    const surfGeo = new THREE.PlaneGeometry(10.0, 7.0, NX_S, NZ_S);
    surfGeo.rotateX(-Math.PI / 2);
    const surfBase = new Float32Array(surfGeo.attributes.position.array);
    const surfColors = new Float32Array((NX_S + 1) * (NZ_S + 1) * 3);
    surfGeo.setAttribute('color', new THREE.BufferAttribute(surfColors, 3));
    const surfMat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.78, side: THREE.DoubleSide,
    });
    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.visible = false;

    const surfWireMat = new THREE.MeshBasicMaterial({
      color: 0x475569, wireframe: true, transparent: true, opacity: 0.16,
    });
    const surfWire = new THREE.Mesh(surfGeo, surfWireMat);
    surfWire.visible = false;
    root.add(surfMesh, surfWire);

    function updatePotentialSurface() {
      const blend = m.hillBlend;
      const show = blend > 0.01;
      surfMesh.visible = show;
      surfWire.visible = show;
      if (!show) return;
      const pos = surfGeo.attributes.position.array;
      const col = surfGeo.attributes.color.array;
      for (let i = 0, vi = 0; i < surfBase.length; i += 3, vi++) {
        const x = surfBase[i], z = surfBase[i + 2];
        const ev = m.charges.length ? evalFast(m.charges, x, 0, z) : { V: 0 };
        const norm = Math.tanh(ev.V / 28);
        pos[i] = x;
        pos[i + 1] = norm * 1.35 * blend + 0.008;
        pos[i + 2] = z;

        // Smooth paper -> crimson (+V) / cobalt (-V) vertex coloring
        const a = Math.abs(norm);
        if (norm >= 0) {
          col[i] = 0.97 - a * 0.07;
          col[i + 1] = 0.98 - a * 0.54;
          col[i + 2] = 0.98 - a * 0.68;
        } else {
          col[i] = 0.97 - a * 0.68;
          col[i + 1] = 0.98 - a * 0.36;
          col[i + 2] = 0.98 - a * 0.06;
        }
      }
      surfGeo.attributes.position.needsUpdate = true;
      surfGeo.attributes.color.needsUpdate = true;
    }

    // ---- Charge Sprite Texture Cache ----
    const badgeCache = new Map();
    function getChargeBadgeTex(q) {
      const key = String(q);
      if (badgeCache.has(key)) return badgeCache.get(key);
      const cv = document.createElement('canvas');
      cv.width = 128; cv.height = 128;
      const c = cv.getContext('2d');
      c.clearRect(0, 0, 128, 128);
      c.font = '700 54px "Geist Mono", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 10;
      c.strokeStyle = 'rgba(22, 27, 38, 0.82)';
      const txt = `${q > 0 ? '+' : '−'}${Math.abs(q)}`;
      c.strokeText(txt, 64, 66);
      c.fillStyle = '#ffffff';
      c.fillText(txt, 64, 66);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      badgeCache.set(key, tex);
      return tex;
    }

    // ---- Charge Mesh Pool (24 max) ----
    const puckGeo = new THREE.CylinderGeometry(0.20, 0.22, 0.036, 22).translate(0, 0.018, 0);
    const sphGeo = new THREE.SphereGeometry(R_CHARGE, 26, 20);
    const colGeo = new THREE.CylinderGeometry(0.032, 0.038, 1, 10).translate(0, 0.5, 0);
    const selRingGeo = new THREE.RingGeometry(0.27, 0.32, 32).rotateX(-Math.PI / 2);
    const selRingMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });

    const chargePool = Array.from({ length: MAX_CHARGES }, () => {
      const g = new THREE.Group();
      const post = part(colGeo, M.dark, { edges: false, outline: false });
      post.visible = false;
      const bodyGroup = new THREE.Group();
      const puck = part(puckGeo, M.steel, { outline: false });
      const sphPos = part(sphGeo, matPos);
      sphPos.position.y = R_CHARGE + 0.028;
      const sphNeg = part(sphGeo, matNeg);
      sphNeg.position.y = R_CHARGE + 0.028;
      const selRing = new THREE.Mesh(selRingGeo, selRingMat);
      selRing.position.y = 0.008;
      selRing.visible = false;
      const sprMat = new THREE.SpriteMaterial({ map: getChargeBadgeTex(1), depthTest: false, transparent: true });
      const sprite = new THREE.Sprite(sprMat);
      sprite.position.y = R_CHARGE + 0.028;
      sprite.scale.set(0.36, 0.36, 1);
      sprite.renderOrder = 6;
      bodyGroup.add(puck, sphPos, sphNeg, selRing, sprite);
      g.add(post, bodyGroup);
      g.visible = false;
      root.add(g);
      return { g, post, bodyGroup, sphPos, sphNeg, selRing, sprite, sprMat, lastQ: null };
    });

    // ---- Dotted Measurement Lines r_i + Midpoint Labels + Component Vectors E_i ----
    const distDashMat = new THREE.LineDashedMaterial({ color: 0x394253, dashSize: 0.11, gapSize: 0.07 });
    const distPool = Array.from({ length: MAX_CHARGES }, () => {
      const line = new THREE.Line(new THREE.BufferGeometry(), distDashMat);
      line.visible = false;
      root.add(line);
      let el = null;
      if (vtagBox) {
        el = document.createElement('div');
        el.className = 'vtag rtag';
        el.style.color = '#394253';
        el.style.display = 'none';
        vtagBox.appendChild(el);
      }
      return { line, el };
    });

    const compPool = Array.from({ length: MAX_CHARGES }, () => {
      const aPos = makeVectorArrow(HUES.red, 0.017, 0.052, 0.14);
      const aNeg = makeVectorArrow(HUES.blue, 0.017, 0.052, 0.14);
      aPos.group.visible = false;
      aNeg.group.visible = false;
      root.add(aPos.group, aNeg.group);
      return { aPos, aNeg };
    });

    // ---- Target Point P (+q Positive Test Charge), Net E_net, Test Charge q0 & Force F ----
    const testBadgeCache = new Map();
    function getTestChargeBadgeTex(sign) {
      const key = sign > 0 ? '+' : '-';
      if (testBadgeCache.has(key)) return testBadgeCache.get(key);
      const cv = document.createElement('canvas');
      cv.width = 128; cv.height = 128;
      const c = cv.getContext('2d');
      c.clearRect(0, 0, 128, 128);
      c.font = '700 76px "Geist Mono", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 14;
      if (sign > 0) {
        c.strokeStyle = 'rgba(248, 249, 251, 0.96)';
        c.strokeText('+', 64, 65);
        c.fillStyle = '#161b26';
        c.fillText('+', 64, 65);
      } else {
        c.strokeStyle = 'rgba(22, 27, 38, 0.88)';
        c.strokeText('−', 64, 65);
        c.fillStyle = '#ffffff';
        c.fillText('−', 64, 65);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      testBadgeCache.set(key, tex);
      return tex;
    }

    const pGroup = new THREE.Group();
    const pOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.19, 0.24, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#0b8770', side: THREE.DoubleSide })
    );
    const pNegHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.30, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9', side: THREE.DoubleSide })
    );
    pNegHalo.visible = false;
    const pCrossPts = [
      new THREE.Vector3(-0.29, 0.005, 0), new THREE.Vector3(0.29, 0.005, 0),
      new THREE.Vector3(0, 0.005, -0.29), new THREE.Vector3(0, 0.005, 0.29),
    ];
    const pCross = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(pCrossPts),
      new THREE.LineBasicMaterial({ color: '#0b8770' })
    );
    const pTestSphere = part(new THREE.SphereGeometry(0.15, 24, 18), matQ0Pos);
    pTestSphere.position.y = 0.155;
    const pTestSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getTestChargeBadgeTex(1), depthTest: false, transparent: true })
    );
    pTestSprite.position.y = 0.155;
    pTestSprite.scale.set(0.26, 0.26, 1);
    pTestSprite.renderOrder = 7;
    pGroup.add(pOuterRing, pNegHalo, pCross, pTestSphere, pTestSprite);
    root.add(pGroup);

    // Plumb line + ground shadow ring when y_P != 0 in 3D mode
    const pPlumbLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: '#0b8770', dashSize: 0.09, gapSize: 0.06 })
    );
    pPlumbLine.visible = false;
    const pShadowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.14, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#0b8770', transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    pShadowRing.visible = false;
    root.add(pPlumbLine, pShadowRing);

    const eNetArr = makeVectorArrow('#0b8770', 0.032, 0.084, 0.23);
    const fArr = makeVectorArrow('#7c3aed', 0.028, 0.074, 0.21);
    root.add(eNetArr.group, fArr.group);

    // Moving test charge q0 sphere + badge + trail (visible once launched during Play)
    const q0Group = new THREE.Group();
    const q0Puck = part(new THREE.CylinderGeometry(0.12, 0.13, 0.024, 18).translate(0, 0.012, 0), M.dark, { outline: false });
    const q0SphPos = part(new THREE.SphereGeometry(0.12, 22, 16), matQ0Pos);
    q0SphPos.position.y = 0.135;
    const q0SphNeg = part(new THREE.SphereGeometry(0.12, 22, 16), matQ0Neg);
    q0SphNeg.position.y = 0.135;
    const q0SprMat = new THREE.SpriteMaterial({ map: getTestChargeBadgeTex(1), depthTest: false, transparent: true });
    const q0Sprite = new THREE.Sprite(q0SprMat);
    q0Sprite.position.y = 0.135;
    q0Sprite.scale.set(0.24, 0.24, 1);
    q0Sprite.renderOrder = 8;
    q0Group.add(q0Puck, q0SphPos, q0SphNeg, q0Sprite);
    q0Group.visible = false;
    root.add(q0Group);
    let lastQ0Sign = 1;

    const trailLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#d98e04', transparent: true, opacity: 0.85 })
    );
    root.add(trailLine);

    // Graph Slice Dotted Line across the table
    const sliceLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: '#d98e04', dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.65 })
    );
    root.add(sliceLine);

    // Floating P (+q) & E_net tags
    const pTagEl = vtagBox ? (() => {
      const el = document.createElement('div');
      el.className = 'vtag ptag';
      el.style.color = '#0b8770';
      el.textContent = 'P (+q)';
      vtagBox.appendChild(el);
      return el;
    })() : null;
    const eNetTagEl = vtagBox ? (() => {
      const el = document.createElement('div');
      el.className = 'vtag epill';
      el.style.color = '#0b8770';
      vtagBox.appendChild(el);
      return el;
    })() : null;

    // ---- 13 x 9 Vector Field Grid + 3D Upper/Lower Layers ----
    const gridGroup = new THREE.Group();
    const grid3DGroup = new THREE.Group();
    root.add(gridGroup, grid3DGroup);
    const gridMat = new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.72 });
    const grid3DMat = new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.56 });
    const gridShaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6).rotateX(Math.PI / 2).translate(0, 0, 0.14);
    const gridHeadGeo = new THREE.ConeGeometry(0.040, 0.11, 8).rotateX(Math.PI / 2).translate(0, 0, 0.33);
    const gridCells = [];
    for (let x = -4.5; x <= 4.5 + 1e-4; x += 0.75) {
      for (let z = -3.0; z <= 3.0 + 1e-4; z += 0.75) {
        const cell = new THREE.Group();
        cell.add(new THREE.Mesh(gridShaftGeo, gridMat), new THREE.Mesh(gridHeadGeo, gridMat));
        cell.position.set(x, 0.025, z);
        gridGroup.add(cell);
        gridCells.push({ x, z, cell });
      }
    }
    const grid3DCells = [];
    for (const y of [-1.15, 1.15]) {
      for (let x = -4.5; x <= 4.5 + 1e-4; x += 1.5) {
        for (let z = -3.0; z <= 3.0 + 1e-4; z += 1.5) {
          const cell = new THREE.Group();
          cell.add(new THREE.Mesh(gridShaftGeo, grid3DMat), new THREE.Mesh(gridHeadGeo, grid3DMat));
          cell.position.set(x, y, z);
          grid3DGroup.add(cell);
          grid3DCells.push({ x, y, z, cell });
        }
      }
    }

    function updateFieldGrid() {
      const show = state.layers.fieldGrid !== false && m.charges.length > 0;
      const is3D = !!state.layers.field3d;
      gridGroup.visible = show;
      grid3DGroup.visible = show && is3D;
      if (!show) return;

      for (let i = 0; i < gridCells.length; i++) {
        const c = gridCells[i];
        let near = false;
        for (let j = 0; j < m.charges.length; j++) {
          if (Math.hypot(c.x - m.charges[j].x, c.z - m.charges[j].z) < 0.42) { near = true; break; }
        }
        if (near) { c.cell.visible = false; continue; }
        const ev = evalFast(m.charges, c.x, 0, c.z);
        if (ev.Emag < 0.04) { c.cell.visible = false; continue; }
        c.cell.visible = true;
        c.cell.position.y = is3D ? 0.02 : (surfaceHeight(c.x, c.z) + 0.028);
        tmpDir.set(ev.ex / ev.Emag, is3D ? (ev.ey / ev.Emag) : 0, ev.ez / ev.Emag).normalize();
        c.cell.quaternion.setFromUnitVectors(FWD_Z, tmpDir);
        const sc = clamp(0.45 + 0.35 * Math.log1p(ev.Emag * 0.4), 0.45, 1.35);
        c.cell.scale.set(1, 1, sc);
      }

      if (is3D) {
        for (let i = 0; i < grid3DCells.length; i++) {
          const c = grid3DCells[i];
          const ev = evalFast(m.charges, c.x, c.y, c.z);
          if (ev.Emag < 0.04) { c.cell.visible = false; continue; }
          c.cell.visible = true;
          tmpDir.set(ev.ex / ev.Emag, ev.ey / ev.Emag, ev.ez / ev.Emag).normalize();
          c.cell.quaternion.setFromUnitVectors(FWD_Z, tmpDir);
          const sc = clamp(0.45 + 0.35 * Math.log1p(ev.Emag * 0.4), 0.45, 1.25);
          c.cell.scale.set(1, 1, sc);
        }
      }
    }

    // ---- Optional 2D Field Streamlines & Volumetric 3D Field Tubes ----
    const linesGroup = new THREE.Group();
    const fields3DGroup = new THREE.Group();
    root.add(linesGroup, fields3DGroup);
    const stream2DMat = new THREE.MeshBasicMaterial({ color: 0x243247, transparent: true, opacity: 0.84 });
    const tube3DMat = new THREE.MeshBasicMaterial({ color: 0x2b394e, transparent: true, opacity: 0.78 });
    const cone3DMat = new THREE.MeshBasicMaterial({ color: 0x162032 });
    const cone3DGeo = new THREE.ConeGeometry(0.044, 0.145, 10);

    function unitDir2D(x, z, dirSign) {
      const ev = evalFast(m.charges, x, 0, z);
      if (ev.Emag < 0.015) return null;
      return [dirSign * (ev.ex / ev.Emag), dirSign * (ev.ez / ev.Emag)];
    }

    function traceFieldLine(x0, z0, dirSign, startId) {
      const pts = [];
      let x = x0, z = z0;
      const ds = 0.055;
      let hitCharge = null;
      let arrivalAngle = 0;

      for (let step = 0; step < 320; step++) {
        pts.push(new THREE.Vector3(x, surfaceHeight(x, z) + 0.022, z));
        const k1 = unitDir2D(x, z, dirSign);
        if (!k1) break;
        const k2 = unitDir2D(x + 0.5 * ds * k1[0], z + 0.5 * ds * k1[1], dirSign) || k1;
        const k3 = unitDir2D(x + 0.5 * ds * k2[0], z + 0.5 * ds * k2[1], dirSign) || k2;
        const k4 = unitDir2D(x + ds * k3[0], z + ds * k3[1], dirSign) || k3;
        const vx = (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;
        const vz = (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
        const vLen = Math.hypot(vx, vz);
        if (vLen < 1e-4) break;
        const nx = x + (vx / vLen) * ds;
        const nz = z + (vz / vLen) * ds;

        if (Math.abs(nx) > X_LIM || Math.abs(nz) > Z_LIM) {
          let lo = 0, hi = 1;
          for (let bi = 0; bi < 8; bi++) {
            const mid = 0.5 * (lo + hi);
            const mx = x + (nx - x) * mid, mz = z + (nz - z) * mid;
            if (Math.abs(mx) > X_LIM || Math.abs(mz) > Z_LIM) hi = mid; else lo = mid;
          }
          const cx = clamp(x + (nx - x) * lo, -X_LIM, X_LIM);
          const cz = clamp(z + (nz - z) * lo, -Z_LIM, Z_LIM);
          pts.push(new THREE.Vector3(cx, surfaceHeight(cx, cz) + 0.022, cz));
          break;
        }

        let captured = null;
        for (let i = 0; i < m.charges.length; i++) {
          const ch = m.charges[i];
          if (ch.id === startId && step < 4) continue;
          const rHit = chargeRadius(ch) + 0.012;
          if (Math.hypot(nx - ch.x, nz - ch.z) <= rHit) {
            let lo = 0, hi = 1;
            for (let bi = 0; bi < 8; bi++) {
              const mid = 0.5 * (lo + hi);
              const mx = x + (nx - x) * mid, mz = z + (nz - z) * mid;
              if (Math.hypot(mx - ch.x, mz - ch.z) <= rHit) hi = mid; else lo = mid;
            }
            const cx = x + (nx - x) * hi;
            const cz = z + (nz - z) * hi;
            pts.push(new THREE.Vector3(cx, surfaceHeight(cx, cz) + 0.022, cz));
            captured = ch;
            arrivalAngle = Math.atan2(cz - ch.z, cx - ch.x);
            break;
          }
        }
        if (captured) {
          hitCharge = captured;
          break;
        }

        if (pts.length >= 10) {
          const prev = pts[pts.length - 8];
          if (Math.hypot(nx - prev.x, nz - prev.z) < ds * 1.1) break;
        }
        x = nx; z = nz;
      }

      if (dirSign < 0) pts.reverse();
      return { pts, hitCharge, arrivalAngle };
    }

    function addStreamTube(group, pts, mat, radius, arrowScale = 1, shortLen = 2.2) {
      if (pts.length < 3) return false;
      const curve = new THREE.CatmullRomCurve3(pts);
      const len = curve.getLength();
      if (len < 0.16) return false;
      const segs = Math.min(64, Math.max(12, Math.round(len * 10)));
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 6, false), mat));
      const coneStops = len >= shortLen ? [0.34, 0.68] : len >= 0.32 ? [0.52] : [];
      for (const u of coneStops) {
        const pt = curve.getPointAt(u);
        const tang = curve.getTangentAt(u).normalize();
        const cone = new THREE.Mesh(cone3DGeo, cone3DMat);
        cone.position.copy(pt);
        cone.quaternion.setFromUnitVectors(UP, tang);
        if (arrowScale !== 1) cone.scale.setScalar(arrowScale);
        group.add(cone);
      }
      return true;
    }

    function rebuildFieldLines() {
      while (linesGroup.children.length) {
        const ch = linesGroup.children.pop();
        if (ch.geometry && ch.geometry !== cone3DGeo) ch.geometry.dispose();
      }
      if (!state.layers.fieldLines || state.layers.field3d || m.charges.length === 0) {
        linesGroup.visible = false;
        return;
      }
      linesGroup.visible = true;

      const sumAbsQ = m.charges.reduce((acc, c) => acc + Math.abs(c.q), 0);
      const raysPerUnit = sumAbsQ <= 10 ? 6 : sumAbsQ <= 18 ? 4 : Math.max(2, Math.floor(72 / sumAbsQ));
      const nRaysFor = (c) => Math.max(2, Math.round(raysPerUnit * Math.abs(c.q)));
      const arrivalsByNeg = new Map();
      let totalTubes = 0;

      // Pass 1: Trace +E forward from every positive charge (proportional to |q|)
      for (const c of m.charges) {
        if (c.q <= 0) continue;
        const nR = nRaysFor(c);
        const rStart = chargeRadius(c) + 0.028;
        for (let k = 0; k < nR && totalTubes < 90; k++) {
          const a = ((k + 0.5) / nR) * Math.PI * 2;
          const res = traceFieldLine(c.x + Math.cos(a) * rStart, c.z + Math.sin(a) * rStart, 1, c.id);
          if (addStreamTube(linesGroup, res.pts, stream2DMat, 0.014, 0.92, 2.2)) totalTubes++;
          if (res.hitCharge && res.hitCharge.q < 0) {
            if (!arrivalsByNeg.has(res.hitCharge.id)) arrivalsByNeg.set(res.hitCharge.id, []);
            arrivalsByNeg.get(res.hitCharge.id).push(res.arrivalAngle);
          }
        }
      }

      // Pass 2: Fill unoccupied angular sectors on negative charges backward (Gauss's Law balance)
      const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      for (const c of m.charges) {
        if (c.q >= 0) continue;
        const nR = nRaysFor(c);
        const rStart = chargeRadius(c) + 0.028;
        const arr = (arrivalsByNeg.get(c.id) || []).slice();
        const hadIncoming = arr.length > 0;
        const needed = hadIncoming ? Math.max(0, nR - arr.length) : nR;
        if (needed === 0) continue;

        const minSep = (0.38 * Math.PI * 2) / nR;
        const candidates = [];
        for (let k = 0; k < nR; k++) {
          const a = ((k + 0.5) / nR) * Math.PI * 2;
          const minD = arr.length ? Math.min(...arr.map((x) => angDist(a, x))) : Math.PI;
          if (!arr.length || minD >= minSep) candidates.push({ a, minD });
        }
        candidates.sort((u, v) => v.minD - u.minD);

        let addedNeg = 0;
        for (const cand of candidates) {
          if (totalTubes >= 90 || (hadIncoming && addedNeg >= needed)) break;
          const res = traceFieldLine(c.x + Math.cos(cand.a) * rStart, c.z + Math.sin(cand.a) * rStart, -1, c.id);
          if (res.hitCharge && res.hitCharge.q > 0) continue;
          if (addStreamTube(linesGroup, res.pts, stream2DMat, 0.014, 0.92, 2.2)) {
            totalTubes++;
            arr.push(cand.a);
            addedNeg++;
          }
        }
      }
    }

    function unitDir3D(x, y, z, dirSign) {
      const ev = evalFast(m.charges, x, y, z);
      if (ev.Emag < 0.015) return null;
      return [dirSign * (ev.ex / ev.Emag), dirSign * (ev.ey / ev.Emag), dirSign * (ev.ez / ev.Emag)];
    }

    function out3DBounds(x, y, z) {
      return (x / 4.85) ** 2 + (y / 2.75) ** 2 + (z / 3.35) ** 2 >= 1;
    }

    function traceFieldLine3D(x0, y0, z0, dirSign, startId) {
      const pts = [new THREE.Vector3(x0, y0, z0)];
      let x = x0, y = y0, z = z0;
      const ds = 0.075;
      let hitCharge = null;
      let arrivalDir = null;

      for (let step = 0; step < 140; step++) {
        const k1 = unitDir3D(x, y, z, dirSign);
        if (!k1) break;
        const k2 = unitDir3D(x + 0.5 * ds * k1[0], y + 0.5 * ds * k1[1], z + 0.5 * ds * k1[2], dirSign) || k1;
        const k3 = unitDir3D(x + 0.5 * ds * k2[0], y + 0.5 * ds * k2[1], z + 0.5 * ds * k2[2], dirSign) || k2;
        const k4 = unitDir3D(x + ds * k3[0], y + ds * k3[1], z + ds * k3[2], dirSign) || k3;
        const vx = (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;
        const vy = (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
        const vz = (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) / 6;
        const vLen = Math.hypot(vx, vy, vz);
        if (vLen < 1e-4) break;
        const nx = x + (vx / vLen) * ds;
        const ny = y + (vy / vLen) * ds;
        const nz = z + (vz / vLen) * ds;

        if (out3DBounds(nx, ny, nz)) {
          let lo = 0, hi = 1;
          for (let bi = 0; bi < 7; bi++) {
            const mid = 0.5 * (lo + hi);
            if (out3DBounds(x + (nx - x) * mid, y + (ny - y) * mid, z + (nz - z) * mid)) hi = mid; else lo = mid;
          }
          pts.push(new THREE.Vector3(x + (nx - x) * lo, y + (ny - y) * lo, z + (nz - z) * lo));
          break;
        }

        let captured = null;
        for (let i = 0; i < m.charges.length; i++) {
          const ch = m.charges[i];
          if (ch.id === startId && step < 4) continue;
          const rHit = chargeRadius(ch) + 0.015;
          if (Math.hypot(nx - ch.x, ny, nz - ch.z) <= rHit) {
            let lo = 0, hi = 1;
            for (let bi = 0; bi < 7; bi++) {
              const mid = 0.5 * (lo + hi);
              if (Math.hypot(x + (nx - x) * mid - ch.x, y + (ny - y) * mid, z + (nz - z) * mid - ch.z) <= rHit) hi = mid; else lo = mid;
            }
            const cx = x + (nx - x) * hi;
            const cy = y + (ny - y) * hi;
            const cz = z + (nz - z) * hi;
            pts.push(new THREE.Vector3(cx, cy, cz));
            const dm = Math.hypot(cx - ch.x, cy, cz - ch.z) || 1;
            arrivalDir = [(cx - ch.x) / dm, cy / dm, (cz - ch.z) / dm];
            captured = ch;
            break;
          }
        }
        if (captured) {
          hitCharge = captured;
          break;
        }
        x = nx; y = ny; z = nz;
        pts.push(new THREE.Vector3(x, y, z));
      }

      if (dirSign < 0) pts.reverse();
      return { pts, hitCharge, arrivalDir };
    }

    function rebuildFields3D() {
      while (fields3DGroup.children.length) {
        const ch = fields3DGroup.children.pop();
        if (ch.geometry && ch.geometry !== cone3DGeo) ch.geometry.dispose();
      }
      if (!state.layers.field3d || !state.layers.fieldLines || m.charges.length === 0) {
        fields3DGroup.visible = false;
        return;
      }
      fields3DGroup.visible = true;

      const sumAbsQ = m.charges.reduce((acc, c) => acc + Math.abs(c.q), 0);
      const elevs = m.charges.length <= 4 ? [-54, -20, 20, 54] : [-38, 38];
      const baseAz = sumAbsQ <= 8 ? 2 : 1;
      const nAzFor = (c) => clamp(Math.round(baseAz * Math.abs(c.q)), 2, 8);
      const arrivalsByNeg = new Map();
      let totalTubes = 0;

      const makeSeeds3D = (c) => {
        const seeds = [];
        const nAz = nAzFor(c);
        for (const elDeg of elevs) {
          const el = elDeg * D2R;
          const ce = Math.cos(el), se = Math.sin(el);
          for (let k = 0; k < nAz; k++) {
            const az = (k / nAz) * Math.PI * 2 + (elDeg > 0 ? 0.18 : -0.18);
            seeds.push([ce * Math.cos(az), se, ce * Math.sin(az)]);
          }
        }
        if (m.charges.length <= 4) {
          seeds.push([0.04, 0.999, 0], [0.04, -0.999, 0]);
        }
        return seeds;
      };

      // Pass 1: Positive charge spherical seeds
      for (const c of m.charges) {
        if (c.q <= 0) continue;
        const rStart = chargeRadius(c) + 0.032;
        for (const [ux, uy, uz] of makeSeeds3D(c)) {
          if (totalTubes >= 80) break;
          const res = traceFieldLine3D(c.x + rStart * ux, rStart * uy, c.z + rStart * uz, 1, c.id);
          if (addStreamTube(fields3DGroup, res.pts, tube3DMat, 0.013, 1, 2.5)) totalTubes++;
          if (res.hitCharge && res.hitCharge.q < 0 && res.arrivalDir) {
            if (!arrivalsByNeg.has(res.hitCharge.id)) arrivalsByNeg.set(res.hitCharge.id, []);
            arrivalsByNeg.get(res.hitCharge.id).push(res.arrivalDir);
          }
        }
      }

      // Pass 2: Negative charge inward seeds on unoccupied 3D solid-angle directions
      const minAngDot = Math.cos(0.42);
      for (const c of m.charges) {
        if (c.q >= 0) continue;
        const rStart = chargeRadius(c) + 0.032;
        const arr = (arrivalsByNeg.get(c.id) || []).slice();
        const rawSeeds = makeSeeds3D(c);
        const candidates = rawSeeds
          .map((d) => {
            const maxDot = arr.length ? Math.max(...arr.map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2])) : -1;
            return { d, maxDot };
          })
          .filter((item) => item.maxDot < minAngDot)
          .sort((u, v) => u.maxDot - v.maxDot);
        const targetNeg = Math.max(0, rawSeeds.length - arr.length);
        let addedNeg = 0;

        for (const item of candidates) {
          if (totalTubes >= 80 || (arr.length > 0 && addedNeg >= targetNeg)) break;
          const [ux, uy, uz] = item.d;
          const res = traceFieldLine3D(c.x + rStart * ux, rStart * uy, c.z + rStart * uz, -1, c.id);
          if (res.hitCharge && res.hitCharge.q > 0) continue;
          if (addStreamTube(fields3DGroup, res.pts, tube3DMat, 0.013, 1, 2.5)) {
            totalTubes++;
            arr.push(item.d);
            addedNeg++;
          }
        }
      }
    }

    // ---- Equipotential Contours + 90 deg perpendicular marker ----
    const contoursGroup = new THREE.Group();
    root.add(contoursGroup);
    const vPills = [];
    const rightAngleLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: HUES.red })
    );
    rightAngleLine.visible = false;
    root.add(rightAngleLine);

    function clearVTags() {
      while (vPills.length) {
        const p = vPills.pop();
        p.el?.remove();
      }
    }

    function rebuildContours() {
      while (contoursGroup.children.length) {
        const ch = contoursGroup.children.pop();
        ch.geometry?.dispose();
        ch.material?.dispose();
      }
      clearVTags();
      if (m.charges.length === 0) return;

      const specs = [];
      if (m.autoV) {
        const maxQ = m.charges.reduce((mx, c) => Math.max(mx, Math.abs(c.q)), 1);
        const absRef = clamp(K_E * maxQ * 1.15, 10, 36);
        const hasPos = m.charges.some((c) => c.q > 0);
        const hasNeg = m.charges.some((c) => c.q < 0);
        const levels = hasPos && hasNeg
          ? [-0.9, -0.45, -0.18, 0, 0.18, 0.45, 0.9].map((f) => f * absRef)
          : (hasPos ? [0.22, 0.45, 0.75, 1.15, 1.7] : [-0.22, -0.45, -0.75, -1.15, -1.7]).map((f) => f * absRef);
        levels.forEach((lv) => specs.push({ V: lv, color: lv > 0.05 ? HUES.red : lv < -0.05 ? HUES.blue : '#0b8770', label: false }));
      }
      m.stampedLevels.forEach((s) => specs.push({ V: s.V, color: '#0b8770', label: true }));

      if (specs.length === 0) return;
      const vFnXZ = (x, z) => evalFast(m.charges, x, 0, z).V;
      const is3D = !!state.layers.field3d;
      const vFnXY = is3D ? (x, y) => evalFast(m.charges, x, y, m.pz).V : null;
      const vFnZY = is3D ? (z, y) => evalFast(m.charges, m.px, y, z).V : null;

      specs.forEach((sp) => {
        const chains = marchingContours2D(vFnXZ, sp.V, -X_LIM, X_LIM, -Z_LIM, Z_LIM, 84, 58);
        const mat = new THREE.LineDashedMaterial({ color: sp.color, dashSize: 0.13, gapSize: 0.08, transparent: true, opacity: sp.label ? 0.95 : 0.65 });
        let labeled = false;
        const attachTag = (ch, toPt3) => {
          if (!sp.label || labeled || ch.length < 6 || !vtagBox) return;
          labeled = true;
          const samples = [];
          const nSamp = Math.min(10, ch.length);
          for (let k = 0; k < nSamp; k++) {
            const idx = Math.min(ch.length - 1, Math.floor(((k + 0.5) / nSamp) * ch.length));
            samples.push(toPt3(ch[idx]));
          }
          const el = document.createElement('div');
          el.className = 'vtag vpill';
          el.style.color = sp.color;
          const vDisp = Math.abs(sp.V) < 0.05 ? 0 : sp.V;
          el.textContent = `${vDisp > 0 ? '+' : ''}${vDisp.toFixed(1)} kV`;
          vtagBox.appendChild(el);
          vPills.push({ el, samples });
        };

        chains.forEach((ch) => {
          const pts3 = ch.map(([x, z]) => new THREE.Vector3(x, surfaceHeight(x, z) + 0.022, z));
          const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts3), mat);
          ln.computeLineDistances();
          contoursGroup.add(ln);
          attachTag(ch, ([x, z]) => [x, 0, z]);
        });

        if (is3D) {
          const matShell = new THREE.LineDashedMaterial({ color: sp.color, dashSize: 0.11, gapSize: 0.07, transparent: true, opacity: sp.label ? 0.72 : 0.42 });
          marchingContours2D(vFnXY, sp.V, -4.8, 4.8, -2.6, 2.6, 64, 40).forEach((ch) => {
            const pts3 = ch.map(([x, y]) => new THREE.Vector3(x, y, m.pz));
            const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts3), matShell);
            ln.computeLineDistances();
            contoursGroup.add(ln);
            attachTag(ch, ([x, y]) => [x, y, m.pz]);
          });
          marchingContours2D(vFnZY, sp.V, -3.3, 3.3, -2.6, 2.6, 52, 40).forEach((ch) => {
            const pts3 = ch.map(([z, y]) => new THREE.Vector3(m.px, y, z));
            const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts3), matShell);
            ln.computeLineDistances();
            contoursGroup.add(ln);
            attachTag(ch, ([z, y]) => [m.px, y, z]);
          });
        }
      });
    }

    // ---- Sync UI helpers (Selected Inspector & Block C Superposition Strip) ----
    const selTitle = document.getElementById('selTitle');
    const selCoords = document.getElementById('selCoords');
    const selHint = document.getElementById('selHint');
    const selBtns = document.getElementById('selBtns');
    const superStrip = document.getElementById('superStrip');

    function syncSelectionUi() {
      if (!selTitle || !selBtns || !selHint) return;
      const idx = m.charges.findIndex((c) => c.id === m.selectedId);
      if (idx < 0) {
        selTitle.textContent = 'No charge selected';
        if (selCoords) selCoords.textContent = '';
        selHint.hidden = false;
        selBtns.hidden = true;
      } else {
        const c = m.charges[idx];
        selTitle.textContent = `Q${idx + 1}: ${c.q > 0 ? '+' : '−'}${Math.abs(c.q)} μC`;
        selTitle.style.color = c.q > 0 ? HUES.red : HUES.blue;
        if (selCoords) selCoords.textContent = `(${c.x.toFixed(2)}, ${c.z.toFixed(2)}) m`;
        selHint.hidden = true;
        selBtns.hidden = false;
      }
    }

    function syncSuperStrip() {
      if (!superStrip) return;
      const ev = m.lastEval;
      if (!ev || m.charges.length === 0) {
        superStrip.innerHTML = '<div class="sup-chip">No charges placed. Click or drag <b>+q</b> / <b>&minus;q</b> onto the grid or pick a symmetry preset.</div>';
        return;
      }
      const is3D = !!state.layers.field3d;
      const chips = ev.contribs.map((c, idx) => {
        const sel = c.id === m.selectedId ? ' sel' : '';
        const cls = c.q >= 0 ? 'qpos' : 'qneg';
        const qTxt = `${c.q > 0 ? '+' : '−'}${Math.abs(c.q)}μC`;
        const cmpTxt = is3D
          ? `Ex:${c.exi >= 0 ? '+' : ''}${c.exi.toFixed(1)}, Ey:${c.eyi >= 0 ? '+' : ''}${c.eyi.toFixed(1)}, Ez:${c.ezi >= 0 ? '+' : ''}${c.ezi.toFixed(1)}`
          : `Ex:${c.exi >= 0 ? '+' : ''}${c.exi.toFixed(2)}, Ez:${c.ezi >= 0 ? '+' : ''}${c.ezi.toFixed(2)}`;
        return `<button type="button" class="sup-chip${sel}" data-pick-id="${c.id}">
          <div><b>Q${idx + 1}</b> <span class="${cls}">${qTxt}</span> · r=${c.rTrue.toFixed(2)}m</div>
          <div>E=${c.Ei.toFixed(2)} (${cmpTxt})</div>
        </button>`;
      }).join('');
      const netTxt = ev.Emag < 0.015 ? '0.00 kN/C (Null!)' : `${ev.Emag.toFixed(2)} kN/C`;
      const netCmp = is3D
        ? `Ex:${ev.ex >= 0 ? '+' : ''}${ev.ex.toFixed(2)}, Ey:${ev.ey >= 0 ? '+' : ''}${ev.ey.toFixed(2)}, Ez:${ev.ez >= 0 ? '+' : ''}${ev.ez.toFixed(2)}`
        : `Ex:${ev.ex >= 0 ? '+' : ''}${ev.ex.toFixed(2)}, Ez:${ev.ez >= 0 ? '+' : ''}${ev.ez.toFixed(2)}`;
      const netBox = `<div class="sup-net">
        <div>&Sigma;E_net = ${netTxt}</div>
        <div>${netCmp} · V:${ev.V >= 0 ? '+' : ''}${ev.V.toFixed(2)}kV</div>
      </div>`;
      superStrip.innerHTML = chips + netBox;
      superStrip.querySelectorAll('[data-pick-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          m.selectedId = +btn.dataset.pickId;
          syncSelectionUi();
          superDirty = true;
        });
      });
    }

    // ---- Charge mutations ----
    function markAllDirty() {
      fieldDirty = true;
      linesDirty = true;
      cage3dDirty = true;
      contoursDirty = true;
      hillsDirty = true;
      superDirty = true;
    }

    function resetSim(s) {
      m.q0x = m.px;
      m.q0y = s.layers?.field3d ? m.py : 0;
      m.q0z = m.pz;
      m.q0vx = 0;
      m.q0vy = 0;
      m.q0vz = 0;
      m.q0Time = 0;
      m.q0Speed = 0;
      m.q0Trail = [[m.q0x, m.q0y, m.q0z]];
      const ev = evalFast(m.charges, m.q0x, m.q0y, m.q0z);
      const q0 = s.q0Sign * s.q0Mag;
      m.q0K = 0;
      m.q0U = q0 * ev.V;
    }

    function applyStamper(key, s) {
      const st = STAMPERS.find((x) => x.key === key) || STAMPERS[0];
      m.charges = st.charges().map((c) => ({ id: m.nextId++, x: c.x, z: c.z, q: c.q }));
      m.selectedId = m.charges[0]?.id ?? null;
      m.px = st.probe.x;
      m.pz = st.probe.z;
      m.stampedLevels = [];
      rightAngleLine.visible = false;
      resetSim(s);
      syncSelectionUi();
      markAllDirty();
    }

    function clearCharges(s) {
      m.charges = [];
      m.selectedId = null;
      m.stampedLevels = [];
      rightAngleLine.visible = false;
      resetSim(s);
      syncSelectionUi();
      markAllDirty();
    }

    function findOpenSlot() {
      const candidates = [[0, 0], [-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5], [-1.5, -1.5], [1.5, 1.5], [-2.5, 0], [2.5, 0]];
      for (const [cx, cz] of candidates) {
        if (m.charges.every((c) => Math.hypot(c.x - cx, c.z - cz) > 0.55) && Math.hypot(m.px - cx, m.pz - cz) > 0.4) {
          return [cx, cz];
        }
      }
      return [clamp(snapVal((Math.random() - 0.5) * 4, 0.5), -4, 4), clamp(snapVal((Math.random() - 0.5) * 3, 0.5), -2.5, 2.5)];
    }

    function resolveChargePos(x, z, excludeId = null, snapped = false) {
      let tx = clamp(x, -X_LIM, X_LIM);
      let tz = clamp(z, -Z_LIM, Z_LIM);
      const tooClose = (ax, az) => m.charges.some((c) => c.id !== excludeId && Math.hypot(c.x - ax, c.z - az) < MIN_CHARGE_SEP);
      if (!tooClose(tx, tz)) return { x: tx, z: tz };

      if (snapped) {
        const bx = clamp(snapVal(tx, 0.25), -X_LIM, X_LIM);
        const bz = clamp(snapVal(tz, 0.25), -Z_LIM, Z_LIM);
        const cands = [];
        for (let ix = -6; ix <= 6; ix++) {
          for (let iz = -6; iz <= 6; iz++) {
            const gx = clamp(bx + ix * 0.25, -X_LIM, X_LIM);
            const gz = clamp(bz + iz * 0.25, -Z_LIM, Z_LIM);
            if (!tooClose(gx, gz)) cands.push({ x: gx, z: gz, d: Math.hypot(gx - x, gz - z) });
          }
        }
        if (cands.length) {
          cands.sort((u, v) => u.d - v.d);
          return { x: cands[0].x, z: cands[0].z };
        }
      }

      for (let iter = 0; iter < 4; iter++) {
        for (let i = 0; i < m.charges.length; i++) {
          const other = m.charges[i];
          if (other.id === excludeId) continue;
          const dx = tx - other.x;
          const dz = tz - other.z;
          const d = Math.hypot(dx, dz);
          if (d < MIN_CHARGE_SEP) {
            const ang = d > 1e-4 ? Math.atan2(dz, dx) : 0;
            tx = clamp(other.x + Math.cos(ang) * MIN_CHARGE_SEP, -X_LIM, X_LIM);
            tz = clamp(other.z + Math.sin(ang) * MIN_CHARGE_SEP, -Z_LIM, Z_LIM);
          }
        }
      }
      return { x: tx, z: tz };
    }

    function addCharge(x, z, q, s) {
      if (m.charges.length >= MAX_CHARGES) return null;
      const pos = resolveChargePos(x, z, null, !!s.layers?.snap);
      const c = { id: m.nextId++, x: pos.x, z: pos.z, q };
      m.charges.push(c);
      m.selectedId = c.id;
      api.clearStamperActive?.();
      syncSelectionUi();
      markAllDirty();
      if (!s.playing) resetSim(s);
      return c;
    }

    function editSelected(action, s) {
      const idx = m.charges.findIndex((c) => c.id === m.selectedId);
      if (idx < 0) return;
      const c = m.charges[idx];
      if (action === 'del') {
        m.charges.splice(idx, 1);
        m.selectedId = m.charges[Math.max(0, idx - 1)]?.id ?? null;
      } else if (action === 'flip') {
        c.q = -c.q;
      } else if (action === 'inc') {
        const mag = Math.min(6, Math.abs(c.q) + 1);
        c.q = (c.q >= 0 ? 1 : -1) * mag;
      } else if (action === 'dec') {
        const mag = Math.max(1, Math.abs(c.q) - 1);
        c.q = (c.q >= 0 ? 1 : -1) * mag;
      }
      api.clearStamperActive?.();
      syncSelectionUi();
      markAllDirty();
      if (!s.playing) resetSim(s);
    }

    // ---- Camera presets, 3D Field & 3D Hills ----
    function applyCamera(s) {
      if (m.hillsOn) {
        api.setCameraPose?.(0, 0.25, 0, 0.85, 5.1, 5.5);
      } else if (s.layers.field3d || !m.topView) {
        api.setCameraPose?.(0, 0.15, 0, 0.75, 5.2, 5.4);
      } else {
        api.setCameraPose?.(0, 0, 0, 0, 8.6, 1.35);
      }
    }

    function toggleCamera(s) {
      m.topView = !m.topView;
      const btn = document.getElementById('viewBtn');
      if (btn) btn.textContent = m.topView ? 'View: Top 2D' : 'View: 3D Tilt';
      applyCamera(s);
    }

    function syncHillsButton() {
      const btn = document.getElementById('hillsBtn');
      if (btn) {
        btn.textContent = `3D Hills: ${m.hillsOn ? 'ON' : 'OFF'}`;
        btn.classList.toggle('on', m.hillsOn);
        btn.setAttribute('aria-pressed', String(m.hillsOn));
      }
    }

    function toggleHills(s) {
      m.hillsOn = !m.hillsOn;
      if (m.hillsOn && s.layers.field3d) {
        s.layers.field3d = false;
        document.querySelectorAll('.tog[data-layer="field3d"]').forEach((b) => {
          b.classList.remove('on');
          b.setAttribute('aria-pressed', 'false');
        });
        m.py = 0;
        api.syncPySlider?.(0);
        api.sync3DControls?.();
      }
      if (m.hillsOn && m.topView) {
        m.topView = false;
        const vbtn = document.getElementById('viewBtn');
        if (vbtn) vbtn.textContent = 'View: 3D Tilt';
      } else if (!m.hillsOn && !s.layers.field3d && !m.topView) {
        m.topView = true;
        const vbtn = document.getElementById('viewBtn');
        if (vbtn) vbtn.textContent = 'View: Top 2D';
      }
      syncHillsButton();
      hillsDirty = true;
      fieldDirty = true;
      cage3dDirty = true;
      contoursDirty = true;
      superDirty = true;
      applyCamera(s);
    }

    function setField3D(on, s) {
      if (on && m.hillsOn) {
        m.hillsOn = false;
        m.hillBlend = 0;
        syncHillsButton();
        hillsDirty = true;
      }
      if (!m.userToggledFieldLines) {
        s.layers.fieldLines = !!on;
        document.querySelectorAll('.tog[data-layer="fieldLines"]').forEach((b) => {
          b.classList.toggle('on', !!on);
          b.setAttribute('aria-pressed', String(!!on));
        });
      }
      if (on) {
        m.topView = false;
        const vbtn = document.getElementById('viewBtn');
        if (vbtn) vbtn.textContent = 'View: 3D Tilt';
      } else {
        m.py = 0;
        api.syncPySlider?.(0);
        if (!m.hillsOn) {
          m.topView = true;
          const vbtn = document.getElementById('viewBtn');
          if (vbtn) vbtn.textContent = 'View: Top 2D';
        }
      }
      if (!s.playing) resetSim(s);
      fieldDirty = true;
      linesDirty = true;
      cage3dDirty = true;
      contoursDirty = true;
      superDirty = true;
      applyCamera(s);
    }

    function setProbeY(val, s) {
      m.py = clamp(val, -2.5, 2.5);
      if (!s.playing) resetSim(s);
      contoursDirty = true;
      superDirty = true;
    }

    function drawVoltageAt(vx, vy, vz, showOrtho = true) {
      if (m.charges.length === 0) return;
      const ev = evalFast(m.charges, vx, vy, vz);
      if (!m.stampedLevels.some((st) => Math.abs(st.V - ev.V) < 0.03)) {
        if (m.stampedLevels.length >= 12) m.stampedLevels.shift();
        m.stampedLevels.push({ V: ev.V });
        contoursDirty = true;
      }

      if (showOrtho && ev.Emag > 0.08) {
        const ux = ev.ex / ev.Emag, uy = ev.ey / ev.Emag, uz = ev.ez / ev.Emag;
        const hMag = Math.hypot(ux, uz);
        const tx = hMag > 0.1 ? -uz / hMag : 1;
        const tz = hMag > 0.1 ? ux / hMag : 0;
        const d = 0.22;
        const yP = (state.layers.field3d ? vy : surfaceHeight(vx, vz)) + 0.028;
        rightAngleLine.geometry.setFromPoints([
          new THREE.Vector3(vx + ux * d, yP + uy * d, vz + uz * d),
          new THREE.Vector3(vx + (ux + tx) * d, yP + uy * d, vz + (uz + tz) * d),
          new THREE.Vector3(vx + tx * d, yP, vz + tz * d),
        ]);
        rightAngleLine.visible = true;
      }
    }

    function drawVoltageAtP() {
      drawVoltageAt(m.px, state.layers.field3d ? m.py : 0, m.pz, true);
    }

    function toggleClickV() {
      m.clickVMode = !m.clickVMode;
      const btn = document.getElementById('clickVBtn');
      if (btn) {
        btn.textContent = `Click-to-V: ${m.clickVMode ? 'ON' : 'OFF'}`;
        btn.classList.toggle('on', m.clickVMode);
        btn.setAttribute('aria-pressed', String(m.clickVMode));
      }
    }

    function toggleAutoV() {
      m.autoV = !m.autoV;
      const btn = document.getElementById('autoVBtn');
      if (btn) {
        btn.textContent = `Auto V Map: ${m.autoV ? 'ON' : 'OFF'}`;
        btn.classList.toggle('on', m.autoV);
        btn.setAttribute('aria-pressed', String(m.autoV));
      }
      contoursDirty = true;
    }

    function clearContours() {
      m.stampedLevels = [];
      rightAngleLine.visible = false;
      contoursDirty = true;
    }

    function centerProbe(s) {
      m.px = 0; m.py = 0; m.pz = 0;
      api.syncPySlider?.(0);
      resetSim(s);
      contoursDirty = true;
      superDirty = true;
    }

    function findNullNearP(s) {
      if (m.charges.length < 2) return;
      let bx = m.px, bz = m.pz;
      const yScan = s.layers.field3d ? m.py : 0;
      let bestE = evalFast(m.charges, bx, yScan, bz).Emag;
      // Coarse sample near P and around origin to catch nearby saddle/null points
      for (let ix = -12; ix <= 12; ix++) {
        for (let iz = -8; iz <= 8; iz++) {
          const tx = clamp(ix * 0.35, -X_LIM + 0.2, X_LIM - 0.2);
          const tz = clamp(iz * 0.35, -Z_LIM + 0.2, Z_LIM - 0.2);
          if (m.charges.some((c) => Math.hypot(c.x - tx, yScan, c.z - tz) < 0.32)) continue;
          const e = evalFast(m.charges, tx, yScan, tz).Emag;
          if (e < bestE) { bestE = e; bx = tx; bz = tz; }
        }
      }
      // Fine Nelder/coordinate polish
      let step = 0.25;
      for (let it = 0; it < 26; it++) {
        let improved = false;
        for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const tx = clamp(bx + dx, -X_LIM + 0.1, X_LIM - 0.1);
          const tz = clamp(bz + dz, -Z_LIM + 0.1, Z_LIM - 0.1);
          if (m.charges.some((c) => Math.hypot(c.x - tx, yScan, c.z - tz) < 0.26)) continue;
          const e = evalFast(m.charges, tx, yScan, tz).Emag;
          if (e < bestE) { bestE = e; bx = tx; bz = tz; improved = true; }
        }
        if (!improved) step *= 0.55;
      }
      if (bestE < 0.25) {
        m.px = Math.abs(bx) < 0.01 ? 0 : bx;
        m.pz = Math.abs(bz) < 0.01 ? 0 : bz;
        resetSim(s);
        superDirty = true;
      }
    }

    // ---- Test charge q0 integration on Play (Symplectic Velocity-Verlet, 2D or 3D) ----
    function stepSim(dtSim, s, a) {
      if (m.charges.length === 0) { a.setPlaying(false); return; }
      const q0 = s.q0Sign * s.q0Mag;
      const is3D = !!s.layers.field3d;
      const subSteps = 16;
      const h = dtSim / subSteps;

      for (let k = 0; k < subSteps; k++) {
        const y0 = is3D ? m.q0y : 0;
        const ev0 = evalFast(m.charges, m.q0x, y0, m.q0z);
        const ax0 = (q0 * ev0.ex) / M_Q0;
        const ay0 = is3D ? (q0 * ev0.ey) / M_Q0 : 0;
        const az0 = (q0 * ev0.ez) / M_Q0;

        const nx = m.q0x + m.q0vx * h + 0.5 * ax0 * h * h;
        const ny = is3D ? (m.q0y + m.q0vy * h + 0.5 * ay0 * h * h) : 0;
        const nz = m.q0z + m.q0vz * h + 0.5 * az0 * h * h;

        if (Math.abs(nx) >= X_LIM || Math.abs(nz) >= Z_LIM || (is3D && Math.abs(ny) >= 2.7)) {
          a.setPlaying(false);
          break;
        }
        if (m.charges.some((c) => Math.hypot(nx - c.x, ny, nz - c.z) <= Math.max(R_SOFT + 0.04, chargeRadius(c) + 0.05))) {
          a.setPlaying(false);
          break;
        }

        const ev1 = evalFast(m.charges, nx, ny, nz);
        const ax1 = (q0 * ev1.ex) / M_Q0;
        const ay1 = is3D ? (q0 * ev1.ey) / M_Q0 : 0;
        const az1 = (q0 * ev1.ez) / M_Q0;

        m.q0vx += 0.5 * (ax0 + ax1) * h;
        m.q0vy = is3D ? (m.q0vy + 0.5 * (ay0 + ay1) * h) : 0;
        m.q0vz += 0.5 * (az0 + az1) * h;
        m.q0x = nx;
        m.q0y = ny;
        m.q0z = nz;
        m.q0Time += h;
      }

      const last = m.q0Trail[m.q0Trail.length - 1];
      if (!last || Math.hypot(m.q0x - last[0], m.q0y - last[1], m.q0z - last[2]) > 0.06) {
        m.q0Trail.push([m.q0x, m.q0y, m.q0z]);
        if (m.q0Trail.length > 360) m.q0Trail.shift();
      }
      const evNow = evalFast(m.charges, m.q0x, is3D ? m.q0y : 0, m.q0z);
      m.q0Speed = Math.hypot(m.q0vx, m.q0vy, m.q0vz);
      m.q0K = 0.5 * M_Q0 * m.q0Speed * m.q0Speed;
      m.q0U = q0 * evNow.V;
    }

    // ---- Pointer Interaction (Pool Drag, Charge Drag, Probe Drag, Click-to-V) ----
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2();
    const hitPt = new THREE.Vector3();

    function screenToXZ(cx, cy, yPlane = 0) {
      const r = canvas.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      ndc.x = ((cx - r.left) / r.width) * 2 - 1;
      ndc.y = -((cy - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (yPlane === 0 && m.hillBlend > 0.15) {
        const hits = raycaster.intersectObject(surfMesh, false);
        if (hits.length > 0) return { x: hits[0].point.x, z: hits[0].point.z };
      }
      groundPlane.constant = -yPlane;
      return raycaster.ray.intersectPlane(groundPlane, hitPt) ? { x: hitPt.x, z: hitPt.z } : null;
    }

    const trashDrop = document.getElementById('trashDrop');
    let dragMode = null; // null | 'charge' | 'probe' | 'spawn'
    let dragChargeId = null;
    let downScreen = null;
    let dragMoved = false;
    let poolSpawnSign = 1;
    let poolSpawnMoved = false;
    let poolSpawnAdded = false;

    function maybeSnap(pt, shiftKey) {
      if (state.layers.snap && !shiftKey) {
        return {
          x: clamp(snapVal(pt.x, 0.25), -X_LIM, X_LIM),
          z: clamp(snapVal(pt.z, 0.25), -Z_LIM, Z_LIM),
        };
      }
      return { x: clamp(pt.x, -X_LIM, X_LIM), z: clamp(pt.z, -Z_LIM, Z_LIM) };
    }

    function overTrash(cx, cy) {
      if (!trashDrop || trashDrop.hidden) return false;
      const r = trashDrop.getBoundingClientRect();
      return cx >= r.left - 12 && cx <= r.right + 12 && cy >= r.top - 12 && cy <= r.bottom + 12;
    }

    function beginPoolSpawn(sign, downEvent) {
      dragMode = 'spawn';
      poolSpawnSign = sign;
      poolSpawnMoved = false;
      poolSpawnAdded = false;
      downScreen = { x: downEvent.clientX, y: downEvent.clientY };

      const onMove = (e) => {
        if (!poolSpawnMoved && Math.hypot(e.clientX - downScreen.x, e.clientY - downScreen.y) > 8) {
          poolSpawnMoved = true;
          if (trashDrop) trashDrop.hidden = false;
        }
        if (!poolSpawnMoved) return;
        const pt = screenToXZ(e.clientX, e.clientY);
        const isTrash = overTrash(e.clientX, e.clientY);
        trashDrop?.classList.toggle('hot', isTrash);
        if (pt && !isTrash) {
          const sp = maybeSnap(pt, e.shiftKey);
          if (!poolSpawnAdded) {
            const c = addCharge(sp.x, sp.z, poolSpawnSign, state);
            if (c) { dragChargeId = c.id; poolSpawnAdded = true; }
          } else {
            const c = m.charges.find((q) => q.id === dragChargeId);
            if (c) {
              const pos = resolveChargePos(sp.x, sp.z, c.id, !!state.layers.snap && !e.shiftKey);
              c.x = pos.x; c.z = pos.z;
              markAllDirty();
              if (!state.playing) resetSim(state);
            }
          }
        }
      };

      const onUp = (e) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (trashDrop) { trashDrop.hidden = true; trashDrop.classList.remove('hot'); }
        if (!poolSpawnMoved) {
          const [sx, sz] = findOpenSlot();
          addCharge(sx, sz, poolSpawnSign, state);
        } else if (poolSpawnAdded && (overTrash(e.clientX, e.clientY) || !screenToXZ(e.clientX, e.clientY))) {
          m.charges = m.charges.filter((c) => c.id !== dragChargeId);
          m.selectedId = m.charges[0]?.id ?? null;
          syncSelectionUi();
          markAllDirty();
        }
        dragMode = null;
        dragChargeId = null;
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const pt = screenToXZ(e.clientX, e.clientY);
      if (!pt) return;
      downScreen = { x: e.clientX, y: e.clientY };
      dragMoved = false;

      // Check charge hit
      let bestC = null, bestD = 0.36;
      for (const c of m.charges) {
        const d = Math.hypot(pt.x - c.x, pt.z - c.z);
        if (d < bestD) { bestD = d; bestC = c; }
      }
      if (bestC) {
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add('dragging');
        dragMode = 'charge';
        dragChargeId = bestC.id;
        m.selectedId = bestC.id;
        syncSelectionUi();
        superDirty = true;
        if (trashDrop) trashDrop.hidden = false;
        return;
      }

      // Check probe P hit (supports elevated y_P in 3D mode)
      const ptProbe = screenToXZ(e.clientX, e.clientY, state.layers.field3d ? m.py : 0);
      if (ptProbe && Math.hypot(ptProbe.x - m.px, ptProbe.z - m.pz) < 0.36) {
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add('dragging');
        dragMode = 'probe';
        return;
      }

      // In flat Top 2D view (when not clicking to stamp V), allow direct click-or-drag probe placement!
      if (m.topView && !m.hillsOn && !m.clickVMode) {
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        dragMode = 'probe';
        const sp = maybeSnap(pt, e.shiftKey);
        m.px = sp.x; m.pz = sp.z;
        if (!state.playing) resetSim(state);
        superDirty = true;
      }
    }, { capture: true });

    canvas.addEventListener('pointermove', (e) => {
      if (!dragMode || dragMode === 'spawn') return;
      e.stopImmediatePropagation();
      if (downScreen && Math.hypot(e.clientX - downScreen.x, e.clientY - downScreen.y) >= 6) {
        dragMoved = true;
      }
      if (dragMode === 'charge') {
        const isTrash = overTrash(e.clientX, e.clientY);
        trashDrop?.classList.toggle('hot', isTrash);
        const pt = screenToXZ(e.clientX, e.clientY);
        if (pt && !isTrash) {
          const sp = maybeSnap(pt, e.shiftKey);
          const c = m.charges.find((q) => q.id === dragChargeId);
          if (c) {
            const pos = resolveChargePos(sp.x, sp.z, c.id, !!state.layers.snap && !e.shiftKey);
            c.x = pos.x; c.z = pos.z;
            api.clearStamperActive?.();
            syncSelectionUi();
            markAllDirty();
            if (!state.playing) resetSim(state);
          }
        }
      } else if (dragMode === 'probe') {
        const pt = screenToXZ(e.clientX, e.clientY, state.layers.field3d ? m.py : 0);
        if (pt) {
          const sp = maybeSnap(pt, e.shiftKey);
          m.px = sp.x; m.pz = sp.z;
          if (!state.playing) resetSim(state);
          contoursDirty = !!state.layers.field3d || contoursDirty;
          superDirty = true;
        }
      }
    }, { capture: true });

    const endCanvasPointer = (e) => {
      if (dragMode === 'charge' || dragMode === 'probe') {
        e.stopImmediatePropagation();
        canvas.classList.remove('dragging');
        try { canvas.releasePointerCapture(e.pointerId); } catch {}
        if (dragMode === 'charge' && overTrash(e.clientX, e.clientY)) {
          m.charges = m.charges.filter((c) => c.id !== dragChargeId);
          m.selectedId = m.charges[0]?.id ?? null;
          syncSelectionUi();
          markAllDirty();
        } else if (dragMode === 'probe' && !dragMoved && m.clickVMode) {
          drawVoltageAtP();
        }
        if (trashDrop) { trashDrop.hidden = true; trashDrop.classList.remove('hot'); }
        dragMode = null;
        dragChargeId = null;
        downScreen = null;
        return;
      }

      // Click on empty stage in Click-to-V mode (stamp V at click without moving P) or 3D view (place P)
      if (downScreen && e.button === 0 && Math.hypot(e.clientX - downScreen.x, e.clientY - downScreen.y) < 6) {
        const pt = screenToXZ(e.clientX, e.clientY, state.layers.field3d ? m.py : 0);
        if (pt) {
          if (m.clickVMode) {
            drawVoltageAt(pt.x, state.layers.field3d ? m.py : 0, pt.z, true);
          } else {
            const sp = maybeSnap(pt, e.shiftKey);
            m.px = sp.x; m.pz = sp.z;
            if (!state.playing) resetSim(state);
            contoursDirty = !!state.layers.field3d || contoursDirty;
            superDirty = true;
          }
        }
      }
      downScreen = null;
    };
    canvas.addEventListener('pointerup', endCanvasPointer, { capture: true });
    canvas.addEventListener('pointercancel', endCanvasPointer, { capture: true });

    // Initialize default Dipole preset
    applyStamper('dipole', state);

    // ---------- 8. Frame Pose ----------
    function pose(_, dt, s) {
      const is3D = !!s.layers.field3d;
      deck.visible = !is3D && !m.hillsOn && m.hillBlend < 0.02;

      // Smoothly transition 3D Potential Hills height
      const targetBlend = m.hillsOn ? 1 : 0;
      if (Math.abs(m.hillBlend - targetBlend) > 0.002) {
        const step = dt > 0 ? Math.min(1, dt * 6.5) : 1;
        m.hillBlend += (targetBlend - m.hillBlend) * step;
        if (Math.abs(m.hillBlend - targetBlend) <= 0.004) m.hillBlend = targetBlend;
        hillsDirty = true;
        fieldDirty = true;
        linesDirty = true;
        contoursDirty = true;
      }

      if (hillsDirty) {
        hillsDirty = false;
        updatePotentialSurface();
      }
      if (fieldDirty) {
        fieldDirty = false;
        updateFieldGrid();
      }
      if (linesDirty) {
        linesDirty = false;
        rebuildFieldLines();
      }
      linesGroup.visible = !is3D && !!s.layers.fieldLines && m.charges.length > 0;
      if (cage3dDirty) {
        cage3dDirty = false;
        rebuildFields3D();
      }
      fields3DGroup.visible = is3D && !!s.layers.fieldLines && m.charges.length > 0;
      if (contoursDirty) {
        contoursDirty = false;
        rebuildContours();
      }

      // Update placed source charge meshes
      for (let i = 0; i < MAX_CHARGES; i++) {
        const slot = chargePool[i];
        if (i >= m.charges.length) {
          slot.g.visible = false;
          continue;
        }
        const c = m.charges[i];
        slot.g.visible = true;
        const ySurf = is3D ? 0 : surfaceHeight(c.x, c.z);
        slot.g.position.set(c.x, 0, c.z);
        slot.bodyGroup.position.y = ySurf;
        slot.post.visible = Math.abs(ySurf) > 0.025;
        if (slot.post.visible) {
          slot.post.position.y = Math.min(0, ySurf);
          slot.post.scale.y = Math.abs(ySurf);
        }
        const sc = 0.88 + 0.07 * Math.abs(c.q);
        slot.sphPos.visible = c.q > 0;
        slot.sphNeg.visible = c.q < 0;
        slot.sphPos.scale.setScalar(sc);
        slot.sphNeg.scale.setScalar(sc);
        slot.selRing.visible = c.id === m.selectedId;
        if (slot.lastQ !== c.q) {
          slot.lastQ = c.q;
          slot.sprMat.map = getChargeBadgeTex(c.q);
          slot.sprMat.needsUpdate = true;
        }
      }

      // Evaluate exact electrostatics at P(x, y_P, z)
      const yEval = is3D ? m.py : 0;
      const evP = evalElectrostatics(m.charges, m.px, yEval, m.pz);
      m.lastEval = evP;
      if (!s.playing && (m.q0Time ?? 0) < 0.001) {
        m.q0U = (s.q0Sign * s.q0Mag) * evP.V;
      }

      const yP = is3D ? m.py : surfaceHeight(m.px, m.pz);
      pGroup.position.set(m.px, yP + 0.006, m.pz);
      const showPlumb = is3D && Math.abs(m.py) > 0.01;
      pPlumbLine.visible = showPlumb;
      pShadowRing.visible = showPlumb;
      if (showPlumb) {
        pPlumbLine.geometry.setFromPoints([
          new THREE.Vector3(m.px, 0.004, m.pz),
          new THREE.Vector3(m.px, m.py, m.pz),
        ]);
        pPlumbLine.computeLineDistances();
        pShadowRing.position.set(m.px, 0.005, m.pz);
      }

      // Dotted measurement lines r_i & component vectors E_i
      const showDist = s.layers.distLines !== false;
      const showComp = s.layers.eComp !== false;
      for (let i = 0; i < MAX_CHARGES; i++) {
        const dSlot = distPool[i];
        const cSlot = compPool[i];
        if (i >= evP.contribs.length) {
          dSlot.line.visible = false;
          cSlot.aPos.group.visible = false;
          cSlot.aNeg.group.visible = false;
          continue;
        }
        const ct = evP.contribs[i];

        dSlot.line.visible = showDist;
        if (showDist) {
          const pts = [];
          if (is3D) {
            pts.push(new THREE.Vector3(ct.x, 0.02, ct.z), new THREE.Vector3(m.px, yP + 0.016, m.pz));
          } else {
            const segs = m.hillBlend > 0.05 ? 18 : 2;
            for (let k = 0; k <= segs; k++) {
              const u = k / segs;
              const lx = ct.x + (m.px - ct.x) * u;
              const lz = ct.z + (m.pz - ct.z) * u;
              pts.push(new THREE.Vector3(lx, surfaceHeight(lx, lz) + 0.016, lz));
            }
          }
          dSlot.line.geometry.setFromPoints(pts);
          dSlot.line.computeLineDistances();
        }

        const cLen = showComp ? vecLen(ct.Ei) : 0;
        const cyDir = is3D ? ct.eyi : 0;
        if (ct.q >= 0) {
          cSlot.aNeg.group.visible = false;
          cSlot.aPos.set(tmpPos.set(m.px, yP + 0.05, m.pz), ct.exi, cyDir, ct.ezi, cLen);
        } else {
          cSlot.aPos.group.visible = false;
          cSlot.aNeg.set(tmpPos.set(m.px, yP + 0.05, m.pz), ct.exi, cyDir, ct.ezi, cLen);
        }
      }

      // Net E arrow at P
      const showENet = s.layers.eNet !== false && m.charges.length > 0;
      if (showENet) {
        eNetArr.set(tmpPos.set(m.px, yP + 0.09, m.pz), evP.ex, is3D ? evP.ey : 0, evP.ez, vecLen(evP.Emag));
      } else {
        eNetArr.group.visible = false;
      }

      // Test charge q0 & Force F = q0 * E(q0)
      const q0Moving = s.playing || (m.q0Time ?? 0) >= 0.001;
      const yQ0 = is3D ? m.q0y : surfaceHeight(m.q0x, m.q0z);
      q0Group.visible = q0Moving;
      q0Group.position.set(m.q0x, yQ0 + 0.004, m.q0z);
      q0SphPos.visible = s.q0Sign > 0;
      q0SphNeg.visible = s.q0Sign < 0;
      if (q0Moving && lastQ0Sign !== s.q0Sign) {
        lastQ0Sign = s.q0Sign;
        q0SprMat.map = getTestChargeBadgeTex(s.q0Sign);
        q0SprMat.needsUpdate = true;
      }

      pTestSphere.scale.setScalar(q0Moving ? 0.76 : 1.0);
      pTestSprite.scale.setScalar(q0Moving ? 0.21 : 0.26);
      pNegHalo.visible = !q0Moving && s.q0Sign < 0;

      const evQ0 = (m.q0x === m.px && m.q0y === yEval && m.q0z === m.pz)
        ? evP
        : evalFast(m.charges, m.q0x, is3D ? m.q0y : 0, m.q0z);
      const q0Val = s.q0Sign * s.q0Mag;
      const showF = s.layers.fVec !== false && m.charges.length > 0;
      if (showF) {
        const fx = q0Val * evQ0.ex;
        const fy = is3D ? q0Val * evQ0.ey : 0;
        const fz = q0Val * evQ0.ez;
        fArr.set(tmpPos.set(m.q0x, yQ0 + 0.14, m.q0z), fx, fy, fz, vecLen(Math.hypot(fx, fy, fz) * 0.85));
      } else {
        fArr.group.visible = false;
      }

      if (m.q0Trail.length >= 2) {
        trailLine.visible = true;
        trailLine.geometry.setFromPoints(
          m.q0Trail.map(([tx, ty, tz]) => new THREE.Vector3(tx, is3D ? ty : (surfaceHeight(tx, tz) + 0.025), tz))
        );
      } else {
        trailLine.visible = false;
      }

      // Slice line indicator
      const sl = getSliceSpec(s);
      const slPts = [];
      const slSegs = m.hillBlend > 0.05 ? 24 : 2;
      for (let k = 0; k <= slSegs; k++) {
        const u = k / slSegs;
        const sx = sl.x0 + (sl.x1 - sl.x0) * u;
        const sz = sl.z0 + (sl.z1 - sl.z0) * u;
        slPts.push(new THREE.Vector3(sx, is3D ? (m.py + 0.012) : (surfaceHeight(sx, sz) + 0.012), sz));
      }
      sliceLine.geometry.setFromPoints(slPts);
      sliceLine.computeLineDistances();

      if (superDirty) {
        superDirty = false;
        syncSuperStrip();
      }
    }

    // ---- Floating HTML Labels with Screen-Space Anti-Overlap Solver ----
    const dockEl = document.getElementById('stageChargeDock');
    const overlapArea = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    const projPt = (x, y, z, vw, vh) => {
      tmpPos.set(x, y, z).project(camera);
      if (tmpPos.z >= 1) return null;
      return [(tmpPos.x * 0.5 + 0.5) * vw, (-tmpPos.y * 0.5 + 0.5) * vh];
    };

    function afterRender(vw, vh, s) {
      const showLabels = s.layers.callouts !== false;
      if (!showLabels) {
        if (pTagEl) pTagEl.style.display = 'none';
        if (eNetTagEl) eNetTagEl.style.display = 'none';
        for (let i = 0; i < MAX_CHARGES; i++) {
          if (distPool[i].el) distPool[i].el.style.display = 'none';
        }
        for (const vp of vPills) {
          if (vp.el) vp.el.style.display = 'none';
        }
        return;
      }

      const evP = m.lastEval;
      const is3D = !!s.layers.field3d;
      const yP = is3D ? m.py : surfaceHeight(m.px, m.pz);
      const q0Moving = s.playing || (m.q0Time ?? 0) >= 0.001;
      const free = api.getFreeRect ? api.getFreeRect() : { x: 38, y: 56, w: Math.max(220, vw - 360), h: Math.max(200, vh - 160) };
      const safe = { x0: free.x + 6, y0: free.y + 6, x1: free.x + free.w - 6, y1: free.y + free.h - 6 };

      const obstacles = [];
      if (dockEl) {
        const dr = dockEl.getBoundingClientRect();
        if (dr.width > 0 && dr.height > 0) {
          obstacles.push({ x0: dr.left - 6, y0: dr.top - 6, x1: dr.right + 6, y1: dr.bottom + 6 });
        }
      }
      for (const c of m.charges) {
        const sc = projPt(c.x, (is3D ? 0 : surfaceHeight(c.x, c.z)) + 0.18, c.z, vw, vh);
        if (sc) obstacles.push({ x0: sc[0] - 27, y0: sc[1] - 27, x1: sc[0] + 27, y1: sc[1] + 27 });
      }
      const pSc = projPt(m.px, yP + 0.15, m.pz, vw, vh);
      if (pSc) obstacles.push({ x0: pSc[0] - 26, y0: pSc[1] - 26, x1: pSc[0] + 26, y1: pSc[1] + 26 });
      if (q0Moving) {
        const yQ0 = is3D ? m.q0y : surfaceHeight(m.q0x, m.q0z);
        const qSc = projPt(m.q0x, yQ0 + 0.14, m.q0z, vw, vh);
        if (qSc) obstacles.push({ x0: qSc[0] - 20, y0: qSc[1] - 20, x1: qSc[0] + 20, y1: qSc[1] + 20 });
      }

      // Vector arrow shaft & tip obstacles
      const elen = vecLen(evP.Emag);
      let eTipSc = null;
      let eDirSc = [1, 0];
      if (s.layers.eNet !== false && m.charges.length > 0 && elen > 0.02 && evP.Emag >= 0.015) {
        const ux = evP.ex / evP.Emag, uy = is3D ? (evP.ey / evP.Emag) : 0, uz = evP.ez / evP.Emag;
        for (const f of [0.4, 0.72, 1.0]) {
          const pt = projPt(m.px + ux * elen * f, yP + 0.09 + uy * elen * f, m.pz + uz * elen * f, vw, vh);
          if (pt) {
            obstacles.push({ x0: pt[0] - 12, y0: pt[1] - 12, x1: pt[0] + 12, y1: pt[1] + 12 });
            if (f === 1.0) eTipSc = pt;
          }
        }
        if (pSc && eTipSc) {
          const dm = Math.hypot(eTipSc[0] - pSc[0], eTipSc[1] - pSc[1]);
          if (dm > 2) eDirSc = [(eTipSc[0] - pSc[0]) / dm, (eTipSc[1] - pSc[1]) / dm];
        }
      }
      if (s.layers.fVec !== false && m.charges.length > 0) {
        const yQ0 = is3D ? m.q0y : surfaceHeight(m.q0x, m.q0z);
        const evQ0 = (m.q0x === m.px && m.q0y === (is3D ? m.py : 0) && m.q0z === m.pz)
          ? evP
          : evalFast(m.charges, m.q0x, is3D ? m.q0y : 0, m.q0z);
        const q0Val = s.q0Sign * s.q0Mag;
        const fx = q0Val * evQ0.ex, fy = is3D ? q0Val * evQ0.ey : 0, fz = q0Val * evQ0.ez;
        const fMag = Math.hypot(fx, fy, fz);
        const fLen = vecLen(fMag * 0.85);
        if (fLen > 0.02 && fMag > 1e-4) {
          for (const f of [0.45, 0.85, 1.0]) {
            const pt = projPt(m.q0x + (fx / fMag) * fLen * f, yQ0 + 0.14 + (fy / fMag) * fLen * f, m.q0z + (fz / fMag) * fLen * f, vw, vh);
            if (pt) obstacles.push({ x0: pt[0] - 12, y0: pt[1] - 12, x1: pt[0] + 12, y1: pt[1] + 12 });
          }
        }
      }

      const placed = [];
      function placeTag(el, text, candidates, mustShow = false) {
        if (!el) return;
        if (!candidates.length) { el.style.display = 'none'; return; }
        el.textContent = text;
        el.style.display = 'block';
        const w = el.offsetWidth || (text.length * 6.6 + 14);
        const h = el.offsetHeight || 20;
        const hw = w * 0.5 + 3, hh = h * 0.5 + 2;

        let best = null;
        let bestScore = Infinity;
        for (const [cx, cy] of candidates) {
          const rect = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
          const out = rect.x0 < safe.x0 || rect.x1 > safe.x1 || rect.y0 < safe.y0 || rect.y1 > safe.y1;
          let ov = 0;
          for (let k = 0; k < obstacles.length; k++) ov += overlapArea(rect, obstacles[k]);
          for (let k = 0; k < placed.length; k++) ov += overlapArea(rect, placed[k]);
          if (!out && ov === 0) {
            placed.push(rect);
            el.style.left = `${cx.toFixed(1)}px`;
            el.style.top = `${cy.toFixed(1)}px`;
            return;
          }
          const score = ov + (out ? 100000 : 0);
          if (score < bestScore) { bestScore = score; best = { cx, cy }; }
        }

        if (mustShow && best) {
          const cx = clamp(best.cx, safe.x0 + hw, Math.max(safe.x0 + hw, safe.x1 - hw));
          const cy = clamp(best.cy, safe.y0 + hh, Math.max(safe.y0 + hh, safe.y1 - hh));
          placed.push({ x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh });
          el.style.left = `${cx.toFixed(1)}px`;
          el.style.top = `${cy.toFixed(1)}px`;
        } else {
          el.style.display = 'none';
        }
      }

      // 1. Place P (+q) pill furthest in angle from E_net direction
      if (pTagEl) {
        if (!pSc) {
          pTagEl.style.display = 'none';
        } else {
          const eAng = Math.atan2(eDirSc[1], eDirSc[0]);
          const angles = [];
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            const dAng = Math.abs(Math.atan2(Math.sin(a - eAng), Math.cos(a - eAng)));
            angles.push({ a, dAng });
          }
          angles.sort((a, b) => b.dAng - a.dAng);
          const pCands = [];
          for (const rad of [38, 54]) {
            for (const { a } of angles) pCands.push([pSc[0] + Math.cos(a) * rad, pSc[1] + Math.sin(a) * rad]);
          }
          placeTag(pTagEl, 'P (+q)', pCands, true);
        }
      }

      // 2. Place E_net pill ahead/beside E_net tip
      if (eNetTagEl) {
        if (s.layers.eNet === false || m.charges.length === 0 || !pSc) {
          eNetTagEl.style.display = 'none';
        } else {
          const txt = evP.Emag < 0.015 ? 'E_net = 0 (Null!)' : `E_net = ${evP.Emag.toFixed(2)} kN/C`;
          const eCands = [];
          if (eTipSc) {
            const [ux, uy] = eDirSc;
            const nx = -uy, ny = ux;
            eCands.push(
              [eTipSc[0] + ux * 30, eTipSc[1] + uy * 24],
              [eTipSc[0] + ux * 46, eTipSc[1] + uy * 36],
              [eTipSc[0] + nx * 28, eTipSc[1] + ny * 26],
              [eTipSc[0] - nx * 28, eTipSc[1] - ny * 26]
            );
          }
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            eCands.push([pSc[0] + Math.cos(a) * 52, pSc[1] + Math.sin(a) * 48]);
          }
          placeTag(eNetTagEl, txt, eCands, true);
        }
      }

      // 3. Place stamped voltage contour pills cleanly along their contour samples
      for (const vp of vPills) {
        if (!vp.el) continue;
        const cands = [];
        for (const [sx, sy, sz] of vp.samples || []) {
          const pt = projPt(sx, is3D ? sy : (surfaceHeight(sx, sz) + 0.05), sz, vw, vh);
          if (pt) cands.push(pt, [pt[0], pt[1] - 16], [pt[0], pt[1] + 16]);
        }
        placeTag(vp.el, vp.el.textContent, cands, false);
      }

      // 4. Place dotted distance r_i labels without overlapping charges, P, vectors, or pills
      const showDist = s.layers.distLines !== false;
      for (let i = 0; i < MAX_CHARGES; i++) {
        const dSlot = distPool[i];
        if (!dSlot.el) continue;
        if (!showDist || i >= evP.contribs.length || !pSc) {
          dSlot.el.style.display = 'none';
          continue;
        }
        const ct = evP.contribs[i];
        const cSc = projPt(ct.x, is3D ? 0.02 : (surfaceHeight(ct.x, ct.z) + 0.02), ct.z, vw, vh);
        if (!cSc) { dSlot.el.style.display = 'none'; continue; }
        const segLen = Math.hypot(pSc[0] - cSc[0], pSc[1] - cSc[1]);
        if (segLen < 68 || ct.rTrue < 0.45) { dSlot.el.style.display = 'none'; continue; }
        const nx = -(pSc[1] - cSc[1]) / segLen;
        const ny = (pSc[0] - cSc[0]) / segLen;
        const rCands = [];
        for (const t of [0.50, 0.38, 0.62, 0.30, 0.70]) {
          const bx = cSc[0] + (pSc[0] - cSc[0]) * t;
          const by = cSc[1] + (pSc[1] - cSc[1]) * t;
          for (const off of [16, -16, 26, -26]) {
            rCands.push([bx + nx * off, by + ny * off]);
          }
        }
        placeTag(dSlot.el, `r${i + 1}=${ct.rTrue.toFixed(2)}m`, rCands, false);
      }
    }

    return {
      root,
      pose,
      afterRender,
      stepSim,
      resetSim,
      applyStamper,
      clearCharges,
      beginPoolSpawn,
      editSelected,
      drawVoltageAtP,
      toggleClickV,
      toggleAutoV,
      clearContours,
      toggleHills,
      setField3D,
      setProbeY,
      toggleCamera,
      centerProbe,
      findNullNearP,
      q0Changed(s) {
        if (!s.playing) resetSim(s);
        superDirty = true;
      },
      sliceChanged() { superDirty = true; },
      setLayer(k) {
        if (k === 'fieldGrid') fieldDirty = true;
        if (k === 'fieldLines') { linesDirty = true; cage3dDirty = true; }
        if (k === 'field3d') { fieldDirty = true; linesDirty = true; cage3dDirty = true; contoursDirty = true; }
      },
      callouts: [],
      readouts: [
        {
          key: 'ppos', label: 'Target point P',
          value: ({ s }) => (s.layers.field3d
            ? `(${m.px.toFixed(2)}, ${m.py.toFixed(2)}, ${m.pz.toFixed(2)}) m`
            : `(${m.px.toFixed(2)}, ${m.pz.toFixed(2)}) m`),
        },
        {
          key: 'enet', label: 'Net field |E_net|',
          value: ({ s }) => {
            const ev = m.lastEval;
            if (!m.charges.length) return '0.00 kN/C';
            if (ev.Emag < 0.015) return { text: '0.00 kN/C (Null!)', cls: 'em' };
            if (s.layers.field3d) return { text: `${ev.Emag.toFixed(2)} kN/C (3D)`, cls: 'em' };
            const ang = (Math.atan2(-ev.ez, ev.ex) / D2R).toFixed(0);
            return { text: `${ev.Emag.toFixed(2)} kN/C @ ${ang}°`, cls: 'em' };
          },
        },
        {
          key: 'ecmp', label: 'Field components',
          labelFn: ({ s }) => (s.layers.field3d ? 'Field (Ex, Ey, Ez)' : 'Field (Ex, Ez)'),
          value: ({ s }) => {
            const ev = m.lastEval;
            if (s.layers.field3d) {
              return `(${ev.ex >= 0 ? '+' : ''}${ev.ex.toFixed(1)}, ${ev.ey >= 0 ? '+' : ''}${ev.ey.toFixed(1)}, ${ev.ez >= 0 ? '+' : ''}${ev.ez.toFixed(1)})`;
            }
            return `(${ev.ex >= 0 ? '+' : ''}${ev.ex.toFixed(2)}, ${ev.ez >= 0 ? '+' : ''}${ev.ez.toFixed(2)})`;
          },
        },
        {
          key: 'fvec', label: 'Force |F| on q0',
          value: ({ s }) => {
            const q0 = s.q0Sign * s.q0Mag;
            const ev = evalFast(m.charges, m.q0x, s.layers.field3d ? m.q0y : 0, m.q0z);
            const F = Math.abs(q0) * ev.Emag;
            return { text: `${F.toFixed(2)} mN (${q0 > 0 ? '+q0' : '-q0'})`, cls: 'hot' };
          },
        },
        {
          key: 'vpot', label: 'Potential V at P',
          value: () => {
            const v = Math.abs(m.lastEval.V) < 0.005 ? 0 : m.lastEval.V;
            return { text: `${v > 0 ? '+' : ''}${v.toFixed(2)} kV`, cls: v >= 0 ? 'hot' : 'on' };
          },
        },
        {
          key: 'qcnt', label: 'Placed charges',
          value: () => {
            const tot = m.charges.reduce((acc, c) => acc + c.q, 0);
            return `${m.charges.length} (Σq = ${tot > 0 ? '+' : ''}${tot} μC)`;
          },
        },
      ],
    };
  },
};
