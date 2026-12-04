/* =========================================================================
   Mechanism: Elastic, Inelastic & Perfectly Inelastic Collisions (3D MagLev Lab)
   - Side-by-side 3-Lane Race (Elastic e=1, Inelastic 0<e<1, Stick e=0) + Focus View
   - Modern MagLev gliders with modular dorsal weights, rotary optical encoders,
     and transparent glass cutaway spring / dashpot / deforming-latch chambers
   - Analytical two-phase contact physics conserving p_tot & K + Us + Eth
   - 5 Graphs: v(t) Swap, K(t) Energy Transfer, p(t) Momentum, F(t) Impulse, F(dx) Loop
   ========================================================================= */
import { THREE, HUES, D2R, clamp01, INK_HEX, PAPER_HEX } from '../kit.js';

const T_TOTAL = 2.00;
const T0 = 0.76;
const TAU = 0.22;
const T_PEAK = T0 + TAU;        // 0.98 s
const T1 = T0 + 2 * TAU;        // 1.20 s
const TRACK_LEN = 14.0;
const HALF_TRACK = 6.95;
const WORLD_SCALE = 0.65;       // world units per meter
const GLIDER_LEN = 1.05;        // exact bumper-to-bumper length in world units (2 * 0.525)
const NOMINAL_SEP_M = GLIDER_LEN / WORLD_SCALE;
const ENC_R = 0.11;             // rotary optical encoder wheel radius seated on rail deck
const LANE_ZS = [-1.72, 0.0, 1.72];
const G_ACC = 9.8;

const LANES = [
  {
    idx: 0,
    num: '01',
    short: 'Elastic',
    title: 'Elastic (e = 1.00)',
    subtitle: 'e = 1 -> zero heat, full rebound',
    color: HUES.in,
    eMode: 'fixed1',
    body: 'Rebound impulse equals compression impulse (Jr = Jc). Kinetic energy converts briefly into spring potential Us at v1 = v2 = v_cm, then 100% returns cleanly. Equal masses swap velocities identically.',
  },
  {
    idx: 1,
    num: '02',
    short: 'Inelastic',
    title: 'Partially Inelastic (0 < e < 1)',
    subtitle: '0 < e < 1 -> sheared damping loss',
    color: HUES.co,
    eMode: 'var',
    body: 'Momentum p_tot stays conserved, while internal damping reduces restitution impulse to Jr = e·Jc. Fraction (1 - e^2) of relative kinetic energy turns into heat E_th inside the damper.',
  },
  {
    idx: 2,
    num: '03',
    short: 'Stick',
    title: 'Perfectly Inelastic (e = 0.00)',
    subtitle: 'e = 0 -> max energy loss, locked at v_cm',
    color: HUES.pw,
    eMode: 'fixed0',
    body: 'Restitution impulse is zero (Jr = 0). Both gliders lock nose-to-nose at peak compression, traveling together at v_cm with the maximum fraction of relative kinetic energy lost to deformation heat.',
  },
];

const PRESETS = [
  { key: 'equalSwap', label: 'Equal-Mass Swap', focusLane: 0, params: { m1: 2.0, m2: 2.0, v1i: 4.0, v2i: 0.0, e: 0.55 }, hint: 'm1 = m2 hitting stationary target -> exact velocity swap in Elastic lane' },
  { key: 'headOn', label: 'Head-On Equal', focusLane: 0, params: { m1: 2.0, m2: 2.0, v1i: 3.5, v2i: -2.0, e: 0.60 }, hint: 'Equal masses colliding head-on -> velocities cross symmetrically around v_cm' },
  { key: 'heavyLight', label: 'Heavy -> Light', focusLane: 0, params: { m1: 5.0, m2: 1.0, v1i: 3.5, v2i: 0.0, e: 0.65 }, hint: 'Massive glider ploughs forward while light target shoots ahead faster' },
  { key: 'lightHeavy', label: 'Light -> Heavy', focusLane: 0, params: { m1: 1.0, m2: 5.0, v1i: 5.0, v2i: 0.0, e: 0.60 }, hint: 'Light glider rebounds backward off massive target; tiny KE fraction transfers' },
  { key: 'rearChase', label: 'Rear-End Chase', focusLane: 1, params: { m1: 2.5, m2: 1.5, v1i: 5.0, v2i: 2.0, e: 0.50 }, hint: 'Faster rear glider overtakes slower front glider moving in same direction' },
  { key: 'zeroCm', label: 'Zero COM Drift', focusLane: 2, params: { m1: 3.0, m2: 1.5, v1i: 2.0, v2i: -4.0, e: 0.55 }, hint: 'p_tot = 0 -> Stick lane comes to a dead stop right at x = 0' },
];

const PARAM_SPECS = [
  { key: 'm1', label: 'Glider 1 mass m₁', min: 0.5, max: 6.0, step: 0.5, fmt: (v) => `${v.toFixed(1)} kg` },
  { key: 'm2', label: 'Glider 2 mass m₂', min: 0.5, max: 6.0, step: 0.5, fmt: (v) => `${v.toFixed(1)} kg` },
  { key: 'v1i', label: 'Initial v₁ᵢ', min: 0.0, max: 6.0, step: 0.5, fmt: (v) => `+${v.toFixed(1)} m/s` },
  { key: 'v2i', label: 'Initial v₂ᵢ', min: -5.0, max: 4.0, step: 0.5, fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} m/s` },
  { key: 'e', label: 'Inelastic restitution e', min: 0.05, max: 0.95, step: 0.05, fmt: (v) => v.toFixed(2) },
];

const PLOT_NOTES = {
  vel: 'Notice compression pinches both speeds to v_cm at t_peak; for m1 = m2 & e = 1, rebound mirrors across v_cm for a 100% velocity swap.',
  ke: 'Total energy K1 + K2 + U_s + E_th stays constant. Only Elastic returns 100% of stored U_s to kinetic energy; Inelastic/Stick lose (1 - e^2)K_rel.',
  mom: 'Because forces are purely internal (F12 = -F21), system momentum p_tot = m1*v1 + m2*v2 stays flat across all three collision types.',
  force: 'Impulse split: ochre area J_c compresses to v_cm; blue area J_r = e * J_c rebounds. Their ratio J_r / J_c equals e.',
  hyst: 'Loading goes up F = k*dx; unloading drops by e. Enclosed red loop area equals exact mechanical energy converted to heat E_th.',
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let u = 0;
  if (lenSq > 1e-8) {
    u = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  }
  const x = x1 + u * dx;
  const y = y1 + u * dy;
  const ddx = px - x;
  const ddy = py - y;
  return { distSq: ddx * ddx + ddy * ddy, x, y, u };
}

function buildPlotLayout(W, H, state) {
  const p = state.params;
  const ln = LANES[state.section] || LANES[0];
  const e = ln.eMode === 'fixed1' ? 1.0 : ln.eMode === 'fixed0' ? 0.0 : p.e;
  const tCur = (state.theta / (Math.PI * 2)) * T_TOTAL;
  const cur = evalCollision(p.m1, p.m2, p.v1i, p.v2i, e, tCur);
  const mode = state.plotMode || 'vel';

  const vis = state.plotSeries?.[mode] || {};
  const show = (k) => vis[k] !== false;
  const padL = 56, padR = 16, padT = 26, padB = mode === 'ke' && show('bar') ? 52 : 34;
  const pw = W - padL - padR, ph = H - padT - padB;
  const N = 160;
  const samp = [];
  for (let i = 0; i <= N; i++) samp.push(evalCollision(p.m1, p.m2, p.v1i, p.v2i, e, (i / N) * T_TOTAL));

  if (mode === 'vel') {
    const yMin = Math.min(0, p.v1i, p.v2i, cur.v1f, cur.v2f) - 0.8;
    const yMax = Math.max(1, p.v1i, p.v2i, cur.v1f, cur.v2f) + 0.8;
    const X = (t) => padL + (t / T_TOTAL) * pw;
    const Y = (val) => padT + ph * (1 - clamp01((val - yMin) / Math.max(1e-5, yMax - yMin)));
    const series = [
      show('v1') ? { key: 'v1', label: 'v₁', color: HUES.red, unit: 'm/s', signed: true, fn: (s) => s.v1 } : null,
      show('v2') ? { key: 'v2', label: 'v₂', color: HUES.blue, unit: 'm/s', signed: true, fn: (s) => s.v2 } : null,
      show('vcm') ? { key: 'vcm', label: 'v_cm', color: '#0b8770', unit: 'm/s', signed: true, fn: (s) => s.vcm } : null,
    ].filter(Boolean);
    return { p, e, tCur, cur, mode, vis, show, padL, padR, padT, padB, pw, ph, samp, yMin, yMax, X, Y, series };
  }

  if (mode === 'ke') {
    const yMin = 0;
    const yMax = Math.max(4, cur.Ki * 1.15);
    const X = (t) => padL + (t / T_TOTAL) * pw;
    const Y = (val) => padT + ph * (1 - clamp01((val - yMin) / Math.max(1e-5, yMax - yMin)));
    const series = [
      show('K1') ? { key: 'K1', label: 'K₁', color: HUES.red, unit: 'J', signed: false, fn: (s) => s.K1 } : null,
      show('K2') ? { key: 'K2', label: 'K₂', color: HUES.blue, unit: 'J', signed: false, fn: (s) => s.K2 } : null,
      show('Ktot') ? { key: 'Ktot', label: 'ΣK', color: INK_HEX, unit: 'J', signed: false, fn: (s) => s.Ktot } : null,
      show('Us') ? { key: 'Us', label: 'U_s', color: HUES.co, unit: 'J', signed: false, fn: (s) => s.Us } : null,
      show('Eth') ? { key: 'Eth', label: 'E_th', color: '#9f1239', unit: 'J', signed: false, fn: (s) => s.Eth } : null,
    ].filter(Boolean);
    return { p, e, tCur, cur, mode, vis, show, padL, padR, padT, padB, pw, ph, samp, yMin, yMax, X, Y, series };
  }

  if (mode === 'mom') {
    const vals = samp.flatMap((s) => [s.p1, s.p2, s.ptot]);
    const yMin = Math.min(0, ...vals) - 1.0;
    const yMax = Math.max(1, ...vals) + 1.0;
    const X = (t) => padL + (t / T_TOTAL) * pw;
    const Y = (val) => padT + ph * (1 - clamp01((val - yMin) / Math.max(1e-5, yMax - yMin)));
    const series = [
      show('p1') ? { key: 'p1', label: 'p₁', color: HUES.red, unit: 'kg·m/s', signed: true, fn: (s) => s.p1 } : null,
      show('p2') ? { key: 'p2', label: 'p₂', color: HUES.blue, unit: 'kg·m/s', signed: true, fn: (s) => s.p2 } : null,
      show('ptot') ? { key: 'ptot', label: 'p_tot', color: INK_HEX, unit: 'kg·m/s', signed: true, fn: (s) => s.ptot } : null,
    ].filter(Boolean);
    return { p, e, tCur, cur, mode, vis, show, padL, padR, padT, padB, pw, ph, samp, yMin, yMax, X, Y, series };
  }

  if (mode === 'force') {
    const yMin = 0;
    const yMax = Math.max(10, cur.Fmax * 1.18);
    const X = (t) => padL + (t / T_TOTAL) * pw;
    const Y = (val) => padT + ph * (1 - clamp01((val - yMin) / Math.max(1e-5, yMax - yMin)));
    const series = (show('F') || show('Jc') || show('Jr'))
      ? [{ key: 'F', label: 'F(t)', color: INK_HEX, unit: 'N', signed: false, fn: (s) => s.F }]
      : [];
    return { p, e, tCur, cur, mode, vis, show, padL, padR, padT, padB, pw, ph, samp, yMin, yMax, X, Y, series };
  }

  const xMax = Math.max(0.15, cur.xmax * 1.12);
  const fMax = Math.max(10, cur.Fmax * 1.18);
  const X = (d) => padL + clamp01(d / xMax) * pw;
  const Y = (f) => padT + ph * (1 - clamp01(f / fMax));
  const series = [];
  if (cur.collides) {
    if (show('load')) {
      series.push({
        key: 'load',
        label: 'Load F',
        color: HUES.co,
        segments: [{ dx0: 0, f0: 0, dx1: cur.xmax, f1: cur.Fmax }],
      });
    }
    if (show('unload')) {
      const segs = e > 0.001
        ? [
            { dx0: cur.xmax, f0: cur.Fmax, dx1: cur.xmax, f1: e * cur.Fmax },
            { dx0: cur.xmax, f0: e * cur.Fmax, dx1: cur.dxPerm, f1: 0 },
          ]
        : [{ dx0: cur.xmax, f0: cur.Fmax, dx1: cur.dxPerm, f1: 0 }];
      series.push({
        key: 'unload',
        label: 'Unload F',
        color: e > 0.001 ? HUES.blue : HUES.red,
        segments: segs,
      });
    }
  }
  return { p, e, tCur, cur, mode: 'hyst', vis, show, padL, padR, padT, padB, pw, ph, samp, xMax, fMax, X, Y, series };
}

function drawPlotProbe(ctx, W, H, layout, state) {
  const probe = state.plotProbe;
  if (!probe || probe.mode !== layout.mode) return;
  const spec = layout.series.find((s) => s.key === probe.seriesKey);
  if (!spec) return;

  let px = 0, py = 0, line1 = '', line2 = '';
  if (layout.mode === 'hyst') {
    const seg = spec.segments[probe.segIdx];
    if (!seg) return;
    const u = clamp01(probe.segU ?? 0);
    const dxVal = seg.dx0 + u * (seg.dx1 - seg.dx0);
    const fVal = seg.f0 + u * (seg.f1 - seg.f0);
    px = layout.X(dxVal);
    py = layout.Y(fVal);
    line1 = `${spec.label} = ${fVal.toFixed(2)} N`;
    line2 = `Δx = ${(dxVal * 100).toFixed(1)} cm`;
  } else {
    const tVal = clamp(probe.t ?? 0, 0, T_TOTAL);
    const ev = evalCollision(layout.p.m1, layout.p.m2, layout.p.v1i, layout.p.v2i, layout.e, tVal);
    const val = spec.fn(ev);
    px = layout.X(tVal);
    py = layout.Y(val);
    const prefix = spec.signed && val >= 0 ? '+' : '';
    line1 = `${spec.label} = ${prefix}${val.toFixed(2)} ${spec.unit}`;
    line2 = `t = ${tVal.toFixed(2)} s`;
  }

  probe.lastPx = px;
  probe.lastPy = py;

  const { padL, padT, pw, ph } = layout;
  ctx.save();

  // Crosshair guides
  ctx.strokeStyle = spec.color;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(px, py); ctx.lineTo(px, padT + ph);
  ctx.moveTo(px, py); ctx.lineTo(padL, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Point marker
  const rDot = clamp(Math.round(H * 0.017), 5, 8);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(px, py, rDot + 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = spec.color;
  ctx.beginPath();
  ctx.arc(px, py, rDot, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK_HEX;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Callout box
  const fs1 = clamp(Math.round(H * 0.046), 12, 19);
  const fs2 = clamp(Math.round(H * 0.040), 11, 16);
  const padX = Math.round(fs1 * 0.68);
  const padY = Math.round(fs1 * 0.45);
  const gapY = Math.round(fs1 * 0.30);

  ctx.font = `600 ${fs1}px Geist Mono`;
  const w1 = ctx.measureText(line1).width;
  ctx.font = `500 ${fs2}px Geist Mono`;
  const w2 = ctx.measureText(line2).width;

  const stripeW = 4;
  const boxW = Math.ceil(Math.max(w1, w2) + padX * 2 + stripeW);
  const boxH = Math.ceil(fs1 + fs2 + gapY + padY * 2);
  const offset = rDot + 10;

  let bx = px + offset;
  if (bx + boxW > padL + pw - 4) bx = px - offset - boxW;
  let by = py - boxH - offset * 0.5;
  if (by < padT + 4) by = py + offset * 0.8;

  bx = clamp(bx, padL + 4, Math.max(padL + 4, padL + pw - boxW - 4));
  by = clamp(by, padT + 4, Math.max(padT + 4, padT + ph - boxH - 4));

  ctx.shadowColor = 'rgba(22, 27, 38, 0.16)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = spec.color;
  ctx.fillRect(bx, by, stripeW, boxH);

  ctx.strokeStyle = INK_HEX;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx, by, boxW, boxH);

  const textX = bx + stripeW + padX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${fs1}px Geist Mono`;
  ctx.fillStyle = spec.color;
  ctx.fillText(line1, textX, by + padY);

  ctx.font = `500 ${fs2}px Geist Mono`;
  ctx.fillStyle = 'rgba(22, 27, 38, 0.72)';
  ctx.fillText(line2, textX, by + padY + fs1 + gapY);

  ctx.restore();
}

// ---------- Closed-Form Two-Phase Collision Physics ----------
function evalCollision(m1, m2, v1i, v2i, e, tRaw) {
  const t = clamp(tRaw, 0, T_TOTAL);
  const M = m1 + m2;
  const mu = (m1 * m2) / M;
  const vcm = (m1 * v1i + m2 * v2i) / M;
  const vRel0 = v1i - v2i;
  const collides = vRel0 > 0.02;

  const p1i = m1 * v1i, p2i = m2 * v2i, ptot = p1i + p2i;
  const K1i = 0.5 * m1 * v1i * v1i;
  const K2i = 0.5 * m2 * v2i * v2i;
  const Ki = K1i + K2i;
  const Krel0 = collides ? 0.5 * mu * vRel0 * vRel0 : 0;

  const v1f = collides ? (m1 - e * m2) / M * v1i + ((1 + e) * m2) / M * v2i : v1i;
  const v2f = collides ? ((1 + e) * m1) / M * v1i + (m2 - e * m1) / M * v2i : v2i;
  const K1f = 0.5 * m1 * v1f * v1f;
  const K2f = 0.5 * m2 * v2f * v2f;
  const Kf = K1f + K2f;
  const EthFinal = collides ? (1 - e * e) * Krel0 : 0;

  const xmax = collides ? (2 * TAU / Math.PI) * vRel0 : 0;
  const Fmax = collides ? mu * vRel0 * (Math.PI / (2 * TAU)) : 0;
  const Jc = collides ? mu * vRel0 : 0;
  const Jr = e * Jc;
  const dxPerm = (1 - e) * xmax;

  let vRel = vRel0;
  let F = 0;
  let dx = 0;
  let Us = 0;
  let Eth = 0;
  let phase = 0; // 0 Approach, 1 Compress, 2 Rebound/Lock, 3 After
  let sepM = NOMINAL_SEP_M + vRel0 * (T0 - t);

  // Bounded visual bumper crush (elastic keeps rigid metal hull with 0.20 max elastomer squish; inelastic crushes up to 0.30)
  const dxVisMax = collides ? Math.min(e > 0.98 ? 0.20 : 0.30, xmax * WORLD_SCALE) : 0;
  let sepW = GLIDER_LEN + vRel0 * (T0 - t) * WORLD_SCALE;

  if (collides) {
    if (t < T0) {
      phase = 0;
      vRel = vRel0;
      sepM = NOMINAL_SEP_M + vRel0 * (T0 - t);
      sepW = GLIDER_LEN + vRel0 * (T0 - t) * WORLD_SCALE;
    } else if (t <= T_PEAK) {
      phase = 1;
      const phi = (Math.PI / 2) * ((t - T0) / TAU);
      vRel = vRel0 * Math.cos(phi);
      F = Fmax * Math.sin(phi);
      dx = xmax * Math.sin(phi);
      Us = e * e * Krel0 * Math.sin(phi) ** 2;
      Eth = (1 - e * e) * Krel0 * Math.sin(phi) ** 2;
      sepM = NOMINAL_SEP_M - dx;
      sepW = GLIDER_LEN - dxVisMax * Math.sin(phi);
    } else if (t <= T1 && e > 0.001) {
      phase = 2;
      const psi = (Math.PI / 2) * ((t - T_PEAK) / TAU);
      vRel = -e * vRel0 * Math.sin(psi);
      F = e * Fmax * Math.cos(psi);
      dx = dxPerm + e * xmax * Math.cos(psi);
      Us = e * e * Krel0 * Math.cos(psi) ** 2;
      Eth = EthFinal;
      sepM = NOMINAL_SEP_M - dx;
      sepW = GLIDER_LEN - dxVisMax * (1 - e + e * Math.cos(psi));
    } else {
      phase = 3;
      const tEnd = e > 0.001 ? T1 : T_PEAK;
      vRel = -e * vRel0;
      F = 0;
      dx = dxPerm;
      Us = 0;
      Eth = EthFinal;
      sepM = NOMINAL_SEP_M - dxPerm + e * vRel0 * (t - tEnd);
      sepW = GLIDER_LEN - dxVisMax * (1 - e) + e * vRel0 * (t - tEnd) * WORLD_SCALE;
    }
  }

  const v1 = vcm + (m2 / M) * vRel;
  const v2 = vcm - (m1 / M) * vRel;
  const xcmM = vcm * (t - T_PEAK);
  const x1M = xcmM - (m2 / M) * sepM;
  const x2M = xcmM + (m1 / M) * sepM;
  const xcmW = xcmM * WORLD_SCALE;
  const x1W = xcmW - (m2 / M) * sepW;
  const x2W = xcmW + (m1 / M) * sepW;

  const sep0W = GLIDER_LEN + vRel0 * T0 * WORLD_SCALE;
  const x1W0 = vcm * (-T_PEAK) * WORLD_SCALE - (m2 / M) * sep0W;
  const x2W0 = vcm * (-T_PEAK) * WORLD_SCALE + (m1 / M) * sep0W;

  const p1 = m1 * v1, p2 = m2 * v2;
  const K1 = 0.5 * m1 * v1 * v1, K2 = 0.5 * m2 * v2 * v2, Ktot = K1 + K2;
  const maxDxScale = Math.max(0.01, xmax);
  const compressNorm = clamp01(dx / maxDxScale);
  const dxVis = Math.max(0, GLIDER_LEN - sepW);
  const breakTau = collides && e < 0.98 ? Math.max(0, t - (T0 + 0.22 * TAU)) : 0;
  const shockFrac = collides && t >= T0 && t <= T0 + 0.16 ? (t - T0) / 0.16 : -1;
  const equalSwap = collides && Math.abs(e - 1) < 0.01 && Math.abs(m1 - m2) < 0.01;
  const keLostPct = Ki > 1e-5 ? (EthFinal / Ki) * 100 : 0;
  const keSwapPct = K1i > 1e-5 ? ((K2f - K2i) / K1i) * 100 : 0;

  return {
    t, M, mu, vcm, vRel0, collides, e,
    v1i, v2i, v1f, v2f, v1, v2,
    p1i, p2i, ptot, p1, p2,
    K1i, K2i, Ki, K1f, K2f, Kf, K1, K2, Ktot, Us, Eth, EthFinal, Krel0,
    F, Fmax, dx, xmax, dxPerm, Jc, Jr, compressNorm, dxVis, dxVisMax, breakTau, shockFrac,
    xcmM, x1M, x2M,
    rot1: -(x1W - x1W0) / ENC_R,
    rot2: -(x2W - x2W0) / ENC_R,
    xcmW,
    x1W,
    x2W,
    latched: collides && e <= 0.001 && t >= T_PEAK,
    phase, equalSwap, keLostPct, keSwapPct,
  };
}

const PLOT_LEGEND_DEFS = {
  vel: [
    { key: 'v1', label: 'v1 (m1)', color: HUES.red, style: 'solid' },
    { key: 'v2', label: 'v2 (m2)', color: HUES.blue, style: 'solid' },
    { key: 'vcm', label: 'v_cm', color: '#0b8770', style: 'dash' },
    { key: 'band', label: 'Δt window', color: HUES.co, style: 'fill' },
  ],
  ke: [
    { key: 'K1', label: 'K1 (m1)', color: HUES.red, style: 'solid' },
    { key: 'K2', label: 'K2 (m2)', color: HUES.blue, style: 'solid' },
    { key: 'Ktot', label: 'ΣK_mech', color: INK_HEX, style: 'solid' },
    { key: 'Us', label: 'U_s (spring)', color: HUES.co, style: 'dash' },
    { key: 'Eth', label: 'E_th (heat)', color: '#9f1239', style: 'dash' },
    { key: 'bar', label: '% bar', color: INK_HEX, style: 'fill' },
  ],
  mom: [
    { key: 'p1', label: 'p1 (m1)', color: HUES.red, style: 'solid' },
    { key: 'p2', label: 'p2 (m2)', color: HUES.blue, style: 'solid' },
    { key: 'ptot', label: 'p_tot', color: INK_HEX, style: 'solid' },
  ],
  force: [
    { key: 'F', label: 'F(t)', color: INK_HEX, style: 'solid' },
    { key: 'Jc', label: 'J_c (comp.)', color: HUES.co, style: 'fill' },
    { key: 'Jr', label: 'J_r (reb.)', color: HUES.blue, style: 'fill' },
  ],
  hyst: [
    { key: 'load', label: 'Load', color: HUES.co, style: 'solid' },
    { key: 'unload', label: 'Unload', color: HUES.blue, style: 'solid' },
    { key: 'area', label: 'Loss = E_th', color: HUES.red, style: 'fill' },
  ],
};

// Sleek aerodynamic wedge profile for ghost strobe wireframes (outer contact face at +0.525)
function makeGhostHullGeo(dirSign) {
  const s = new THREE.Shape();
  s.moveTo(-0.48, 0.11);
  s.lineTo(0.49, 0.11);
  s.lineTo(0.51, 0.22);
  s.lineTo(0.40, 0.33);
  s.lineTo(-0.42, 0.35);
  s.lineTo(-0.48, 0.24);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.54, bevelEnabled: false });
  geo.translate(0, 0, -0.27);
  if (dirSign < 0) geo.rotateY(Math.PI);
  return geo;
}

export default {
  id: 'collisions-lab',
  lanes: LANES,
  presets: PRESETS,
  paramSpecs: PARAM_SPECS,
  plotNotes: PLOT_NOTES,
  plotLegendDefs: PLOT_LEGEND_DEFS,
  defaultPreset: 'equalSwap',
  defaultParams: { m1: 2.0, m2: 2.0, v1i: 4.0, v2i: 0.0, e: 0.55 },
  meta: {
    pageTitle: 'Elastic, Inelastic & Perfectly Inelastic Collisions · 3D MagLev Lab by Mr. F',
    fig: 'Fig. 06',
    caption: 'AP Physics 1 & C · Three-Regime MagLev Collision Bench · by Mr. F',
    title: 'Compare <em>elastic &amp; inelastic</em> collisions in 3D <span style="font:600 11px/1 var(--mono);color:var(--ink-3);letter-spacing:.04em;white-space:nowrap;">by Mr. F</span>',
    lede: 'Race Elastic (e = 1), Partially Inelastic (0 < e < 1), and Perfectly Inelastic (e = 0) gliders side-by-side to see why equal masses swap velocities and where energy goes.',
    titleBlock: { title: 'MagLev Collision Bench', dwg: 'AP-MECH-006', course: 'AP 1 & C' },
    alt: 'Interactive 3D MagLev collisions simulation comparing elastic, inelastic, and perfectly inelastic regimes',
    layout: 'sheet',
  },
  speeds: [20, 5, 1],
  speed: 5,

  layers: [
    { key: 'compare3', label: 'Compare 3', on: true },
    { key: 'vectors', label: 'v Vectors', on: true },
    { key: 'forceVec', label: 'Force Pair', on: true },
    { key: 'comRail', label: 'COM Rail', on: true },
    { key: 'comFrame', label: 'COM Frame', on: false },
    { key: 'strobe', label: 'Ghost Strobe', on: false },
    { key: 'sound', label: 'Audio Cues', on: false },
  ],

  view: {
    target: [0, 0.25, 0],
    dir: [0.35, 3.6, 5.2],
    span: [7.6, 3.55],
    minDist: 4.2,
    maxDist: 38,
  },

  timelineStatus(state) {
    const p = state.params;
    const ln = LANES[state.section] || LANES[0];
    const eVal = ln.eMode === 'fixed1' ? 1.0 : ln.eMode === 'fixed0' ? 0.0 : p.e;
    const t = (state.theta / (Math.PI * 2)) * T_TOTAL;
    const ev = evalCollision(p.m1, p.m2, p.v1i, p.v2i, eVal, t);
    return `t = ${t.toFixed(2)} s · v1 = ${ev.v1 >= 0 ? '+' : ''}${ev.v1.toFixed(2)}, v2 = ${ev.v2 >= 0 ? '+' : ''}${ev.v2.toFixed(2)} m/s · Eth = ${ev.Eth.toFixed(2)} J`;
  },

  // ---------- 5 Interactive Scientific Graphs ----------
  pickPlotPoint(cx, cy, W, H, state) {
    const layout = buildPlotLayout(W, H, state);
    const { padL, padT, pw, ph, X, Y, samp, mode, series } = layout;
    if (cx < padL - 14 || cx > padL + pw + 14 || cy < padT - 14 || cy > padT + ph + 14) {
      return null;
    }

    let best = null;
    let bestDistSq = Infinity;

    if (mode === 'hyst') {
      for (const spec of series) {
        for (let si = 0; si < spec.segments.length; si++) {
          const seg = spec.segments[si];
          const hit = closestPointOnSegment(cx, cy, X(seg.dx0), Y(seg.f0), X(seg.dx1), Y(seg.f1));
          if (hit.distSq < bestDistSq) {
            bestDistSq = hit.distSq;
            best = { mode, seriesKey: spec.key, segIdx: si, segU: hit.u, px: hit.x, py: hit.y, lastPx: hit.x, lastPy: hit.y };
          }
        }
      }
      return best;
    }

    for (const spec of series) {
      for (let i = 0; i < samp.length - 1; i++) {
        const s0 = samp[i], s1 = samp[i + 1];
        const hit = closestPointOnSegment(cx, cy, X(s0.t), Y(spec.fn(s0)), X(s1.t), Y(spec.fn(s1)));
        if (hit.distSq < bestDistSq) {
          bestDistSq = hit.distSq;
          const tVal = clamp(s0.t + hit.u * (s1.t - s0.t), 0, T_TOTAL);
          const ev = evalCollision(layout.p.m1, layout.p.m2, layout.p.v1i, layout.p.v2i, layout.e, tVal);
          const px = X(tVal), py = Y(spec.fn(ev));
          best = { mode, seriesKey: spec.key, t: tVal, px, py, lastPx: px, lastPy: py };
        }
      }
    }
    return best;
  },

  drawCustomPlot(ctx, W, H, state) {
    ctx.clearRect(0, 0, W, H);
    const layout = buildPlotLayout(W, H, state);
    const { p, e, tCur, cur, mode, show, padL, padR, padT, ph, pw, samp } = layout;

    const fsMain = clamp(Math.round(H * 0.052), 13, 21);
    const fsHead = clamp(Math.round(H * 0.044), 12, 18);
    ctx.font = `500 ${fsMain}px Geist Mono`;

    // Shared grid & axis frame helper for time-domain charts
    const drawTimeAxes = (yMin, yMax, unit, showBand = true) => {
      const { X, Y } = layout;

      if (cur.collides && showBand) {
        ctx.fillStyle = 'rgba(217, 142, 4, .11)';
        ctx.fillRect(X(T0), padT, X(e > 0.001 ? T1 : T_PEAK) - X(T0), ph);
        ctx.strokeStyle = 'rgba(217, 142, 4, .5)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(X(T_PEAK), padT);
        ctx.lineTo(X(T_PEAK), padT + ph);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        const y = padT + ph * f;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }
      if (yMin < 0 && yMax > 0) {
        const y0 = Y(0);
        ctx.strokeStyle = 'rgba(22,27,38,.45)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(W - padR, y0); ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(22,27,38,.25)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(padL, padT, pw, ph);
      ctx.strokeStyle = INK_HEX; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(X(tCur), padT); ctx.lineTo(X(tCur), padT + ph); ctx.stroke();

      ctx.fillStyle = 'rgba(22,27,38,.62)';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(`${yMax.toFixed(1)}`, padL - 6, padT + 2);
      ctx.fillText(`${((yMin + yMax) * 0.5).toFixed(1)}`, padL - 6, padT + ph * 0.5);
      ctx.fillText(`${yMin.toFixed(1)} ${unit}`, padL - 6, padT + ph - 2);

      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('0', X(0) + 4, padT + ph + 5);
      ctx.fillText('Δt', X(T_PEAK), padT + ph + 5);
      ctx.fillText('2.0s', X(T_TOTAL) - 12, padT + ph + 5);
      return { X, Y };
    };

    const plotCurve = (X, Y, fn, col, lw = 2.5, dash = null) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      samp.forEach((s, i) => {
        const x = X(s.t), y = Y(fn(s));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };

    if (mode === 'vel') {
      const { X, Y } = drawTimeAxes(layout.yMin, layout.yMax, 'm/s', show('band'));
      if (show('vcm')) plotCurve(X, Y, () => cur.vcm, '#0b8770', 1.9, [6, 5]);
      if (show('v1')) {
        plotCurve(X, Y, (s) => s.v1, HUES.red, 2.8);
        ctx.fillStyle = HUES.red; ctx.beginPath(); ctx.arc(X(tCur), Y(cur.v1), 5, 0, Math.PI * 2); ctx.fill();
      }
      if (show('v2')) {
        plotCurve(X, Y, (s) => s.v2, HUES.blue, 2.8);
        ctx.fillStyle = HUES.blue; ctx.beginPath(); ctx.arc(X(tCur), Y(cur.v2), 5, 0, Math.PI * 2); ctx.fill();
      }

      ctx.font = `500 ${fsHead}px Geist Mono`;
      ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      const vals = [];
      if (show('v1')) vals.push({ txt: `v1=${cur.v1.toFixed(2)}`, col: HUES.red });
      if (show('v2')) vals.push({ txt: `v2=${cur.v2.toFixed(2)}`, col: HUES.blue });
      if (show('vcm')) vals.push({ txt: `vcm=${cur.vcm.toFixed(2)}`, col: '#0b8770' });
      const stepX = Math.round(pw * 0.23);
      vals.forEach((it, idx) => {
        ctx.fillStyle = it.col;
        ctx.fillText(it.txt, padL + 4 + idx * stepX, padT - 5);
      });
      if (cur.equalSwap) {
        ctx.textAlign = 'right'; ctx.fillStyle = '#0b8770';
        ctx.fillText('100% SWAP', W - padR, padT - 5);
      }
      drawPlotProbe(ctx, W, H, layout, state);
      return;
    }

    if (mode === 'ke') {
      const { X, Y } = drawTimeAxes(0, layout.yMax, 'J', true);
      if (show('Ktot')) plotCurve(X, Y, (s) => s.Ktot, INK_HEX, 2.5);
      if (show('K1')) plotCurve(X, Y, (s) => s.K1, HUES.red, 2.5);
      if (show('K2')) plotCurve(X, Y, (s) => s.K2, HUES.blue, 2.5);
      if (show('Us')) plotCurve(X, Y, (s) => s.Us, HUES.co, 2.1, [5, 4]);
      if (show('Eth')) plotCurve(X, Y, (s) => s.Eth, '#9f1239', 2.1, [3, 4]);

      ctx.font = `500 ${fsHead}px Geist Mono`;
      ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      const vals = [];
      if (show('K1')) vals.push({ txt: `K1:${cur.K1.toFixed(1)}`, col: HUES.red });
      if (show('K2')) vals.push({ txt: `K2:${cur.K2.toFixed(1)}`, col: HUES.blue });
      if (show('Us')) vals.push({ txt: `Us:${cur.Us.toFixed(1)}`, col: HUES.co });
      if (show('Eth')) vals.push({ txt: `Eth:${cur.Eth.toFixed(1)}`, col: '#9f1239' });
      const kStep = Math.round(pw * 0.185);
      vals.forEach((it, idx) => {
        ctx.fillStyle = it.col;
        ctx.fillText(it.txt, padL + 2 + idx * kStep, padT - 5);
      });
      ctx.textAlign = 'right'; ctx.fillStyle = INK_HEX;
      ctx.fillText(`Σ=${(cur.Ktot + cur.Us + cur.Eth).toFixed(1)}J`, W - padR, padT - 5);

      if (show('bar')) {
        const bh = clamp(Math.round(H * 0.042), 13, 22);
        const by = H - bh - 5;
        const tot = Math.max(1e-5, cur.Ki);
        const parts = [
          show('K1') ? { v: cur.K1, col: HUES.red } : null,
          show('K2') ? { v: cur.K2, col: HUES.blue } : null,
          show('Us') ? { v: cur.Us, col: HUES.co } : null,
          show('Eth') ? { v: cur.Eth, col: '#9f1239' } : null,
        ].filter(Boolean);
        let bx = padL;
        parts.forEach((pt) => {
          const w = (pt.v / tot) * pw;
          if (w > 1) {
            ctx.fillStyle = pt.col;
            ctx.fillRect(bx, by, w, bh);
            if (w > 34) {
              ctx.fillStyle = '#fff';
              ctx.font = '600 11.5px Geist Mono';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText(`${Math.round((pt.v / tot) * 100)}%`, bx + w / 2, by + bh / 2);
            }
            bx += w;
          }
        });
        ctx.strokeStyle = INK_HEX; ctx.lineWidth = 1;
        ctx.strokeRect(padL, by, pw, bh);
      }
      drawPlotProbe(ctx, W, H, layout, state);
      return;
    }

    if (mode === 'mom') {
      const { X, Y } = drawTimeAxes(layout.yMin, layout.yMax, 'kg·m/s', true);
      if (show('ptot')) plotCurve(X, Y, (s) => s.ptot, INK_HEX, 3.0);
      if (show('p1')) plotCurve(X, Y, (s) => s.p1, HUES.red, 2.5);
      if (show('p2')) plotCurve(X, Y, (s) => s.p2, HUES.blue, 2.5);
      ctx.font = `500 ${fsHead}px Geist Mono`;
      ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      const pStep = Math.round(pw * 0.25);
      if (show('p1')) { ctx.fillStyle = HUES.red; ctx.fillText(`p1=${cur.p1.toFixed(1)}`, padL + 4, padT - 5); }
      if (show('p2')) { ctx.fillStyle = HUES.blue; ctx.fillText(`p2=${cur.p2.toFixed(1)}`, padL + pStep, padT - 5); }
      if (show('ptot')) { ctx.fillStyle = INK_HEX; ctx.fillText(`p_tot=${cur.ptot.toFixed(2)}`, padL + pStep * 2, padT - 5); }
      drawPlotProbe(ctx, W, H, layout, state);
      return;
    }

    if (mode === 'force') {
      const { X, Y } = drawTimeAxes(0, layout.yMax, 'N', false);
      const y0 = Y(0);

      if (show('Jc')) {
        ctx.fillStyle = 'rgba(217, 142, 4, .28)';
        ctx.beginPath();
        ctx.moveTo(X(T0), y0);
        samp.filter((s) => s.t >= T0 && s.t <= T_PEAK).forEach((s) => ctx.lineTo(X(s.t), Y(s.F)));
        ctx.lineTo(X(T_PEAK), y0); ctx.closePath(); ctx.fill();
      }
      if (show('Jr') && e > 0.001) {
        ctx.fillStyle = 'rgba(47, 125, 225, .28)';
        ctx.beginPath();
        ctx.moveTo(X(T_PEAK), y0);
        samp.filter((s) => s.t >= T_PEAK && s.t <= T1).forEach((s) => ctx.lineTo(X(s.t), Y(s.F)));
        ctx.lineTo(X(T1), y0); ctx.closePath(); ctx.fill();
      }
      if (show('F')) plotCurve(X, Y, (s) => s.F, INK_HEX, 2.6);

      ctx.font = `500 ${fsHead}px Geist Mono`;
      ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
      if (show('Jc')) { ctx.fillStyle = HUES.co; ctx.fillText(`Jc=${cur.Jc.toFixed(1)} N·s`, padL + 4, padT - 5); }
      if (show('Jr')) { ctx.fillStyle = HUES.blue; ctx.fillText(`Jr=${cur.Jr.toFixed(1)} (e=${e.toFixed(2)})`, padL + Math.round(pw * 0.30), padT - 5); }
      ctx.textAlign = 'right'; ctx.fillStyle = INK_HEX;
      ctx.fillText(`Fmax=${cur.Fmax.toFixed(0)}N`, W - padR, padT - 5);
      drawPlotProbe(ctx, W, H, layout, state);
      return;
    }

    // mode === 'hyst' : F vs Compression dx Loop
    const { fMax, X, Y } = layout;

    ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const y = padT + ph * f;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(22,27,38,.25)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(padL, padT, pw, ph);

    if (cur.collides) {
      if (show('area')) {
        ctx.fillStyle = e < 0.99 ? 'rgba(229, 72, 47, .22)' : 'rgba(47, 125, 225, .10)';
        ctx.beginPath();
        ctx.moveTo(X(0), Y(0));
        ctx.lineTo(X(cur.xmax), Y(cur.Fmax));
        if (e > 0.001) {
          ctx.lineTo(X(cur.xmax), Y(e * cur.Fmax));
          ctx.lineTo(X(cur.dxPerm), Y(0));
        } else {
          ctx.lineTo(X(cur.xmax), Y(0));
        }
        ctx.closePath();
        ctx.fill();
      }
      if (show('load')) {
        ctx.strokeStyle = HUES.co; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(cur.xmax), Y(cur.Fmax)); ctx.stroke();
      }
      if (show('unload')) {
        ctx.strokeStyle = e > 0.001 ? HUES.blue : HUES.red; ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(X(cur.xmax), Y(cur.Fmax));
        if (e > 0.001) {
          ctx.lineTo(X(cur.xmax), Y(e * cur.Fmax));
          ctx.lineTo(X(cur.dxPerm), Y(0));
        } else {
          ctx.lineTo(X(cur.xmax), Y(0));
        }
        ctx.stroke();
      }
      ctx.fillStyle = INK_HEX;
      ctx.beginPath(); ctx.arc(X(cur.dx), Y(cur.F), 5.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = 'rgba(22,27,38,.62)';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(`${fMax.toFixed(0)} N`, padL - 6, padT + 4);
    ctx.fillText('0 N', padL - 6, padT + ph - 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`0 cm`, padL + 10, padT + ph + 5);
    ctx.fillText(`Δx_max = ${(cur.xmax * 100).toFixed(1)} cm`, padL + pw * 0.68, padT + ph + 5);

    ctx.font = `500 ${fsHead}px Geist Mono`;
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
    ctx.fillStyle = HUES.red; ctx.fillText(`Loop Area = Eth = ${cur.EthFinal.toFixed(2)} J`, padL + 4, padT - 5);
    ctx.textAlign = 'right'; ctx.fillStyle = HUES.co;
    ctx.fillText(`perm ${(cur.dxPerm * 100).toFixed(1)} cm`, W - padR, padT - 5);
    drawPlotProbe(ctx, W, H, layout, state);
  },

  drawTimeline(ctx, W, H, state) {
    ctx.clearRect(0, 0, W, H);
    const padL = 10, padR = 10, padT = 8, ph = H - 28;
    const pw = W - padL - padR;
    const X = (t) => padL + (t / T_TOTAL) * pw;
    const tCur = (state.theta / (Math.PI * 2)) * T_TOTAL;
    const p = state.params;
    const ln = LANES[state.section] || LANES[0];
    const e = ln.eMode === 'fixed1' ? 1.0 : ln.eMode === 'fixed0' ? 0.0 : p.e;

    const bands = e > 0.001
      ? [
          { t0: 0, t1: T0, col: 'rgba(123,132,148,.16)', name: 'Approach' },
          { t0: T0, t1: T_PEAK, col: 'rgba(217,142,4,.28)', name: 'Compress' },
          { t0: T_PEAK, t1: T1, col: 'rgba(47,125,225,.28)', name: 'Rebound' },
          { t0: T1, t1: T_TOTAL, col: 'rgba(11,135,112,.14)', name: 'After' },
        ]
      : [
          { t0: 0, t1: T0, col: 'rgba(123,132,148,.16)', name: 'Approach' },
          { t0: T0, t1: T_PEAK, col: 'rgba(217,142,4,.28)', name: 'Compress' },
          { t0: T_PEAK, t1: T_TOTAL, col: 'rgba(229,72,47,.16)', name: 'Locked (v_cm)' },
        ];

    ctx.font = '500 13px Geist Mono';
    for (const b of bands) {
      const x0 = X(b.t0), w = X(b.t1) - x0;
      ctx.fillStyle = b.col;
      ctx.fillRect(x0, padT, w, ph);
      ctx.strokeStyle = 'rgba(22,27,38,.22)'; ctx.lineWidth = 1;
      ctx.strokeRect(x0, padT, w, ph);
      if (w > 54) {
        ctx.fillStyle = INK_HEX;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(b.name, x0 + w / 2, padT + ph / 2);
      }
    }

    // Axis ticks
    ctx.fillStyle = 'rgba(22,27,38,.6)';
    ctx.textBaseline = 'top';
    for (let t = 0; t <= T_TOTAL + 1e-4; t += 0.5) {
      const x = X(t);
      ctx.beginPath(); ctx.moveTo(x, padT + ph); ctx.lineTo(x, padT + ph + 4); ctx.stroke();
      ctx.textAlign = t === 0 ? 'left' : t >= T_TOTAL - 0.01 ? 'right' : 'center';
      ctx.fillText(`${t.toFixed(1)}s`, x, padT + ph + 5);
    }

    // Playhead needle
    const px = X(tCur);
    ctx.strokeStyle = INK_HEX; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(px, padT - 4); ctx.lineTo(px, padT + ph + 4); ctx.stroke();
    ctx.fillStyle = HUES.red;
    ctx.beginPath();
    ctx.moveTo(px - 6, padT - 5); ctx.lineTo(px + 6, padT - 5); ctx.lineTo(px, padT + 3); ctx.closePath();
    ctx.fill();
  },

  // ---------- Build 3D MagLev Bench & Gliders ----------
  build(kit, api, state) {
    const { THREE, part, toon, ghost, markLine, M, renderer, scene, camera } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const vtagBox = document.getElementById('vtags');

    const UP = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();
    const tmpPos = new THREE.Vector3();

    const matRed = toon(HUES.red);
    const matBlue = toon(HUES.blue);
    const matOchre = toon(HUES.ochre);
    const matEmerald = toon('#0b8770');

    const laneMeshes = [];
    const worldGroup = new THREE.Group();
    root.add(worldGroup);

    // Unified Architectural Bench Plinth under all 3 tracks (solid, grounded, zero floating!)
    const benchBase = part(new THREE.BoxGeometry(TRACK_LEN + 0.7, 0.24, 5.2), M.alloy);
    benchBase.position.set(0, -0.56, 0);
    worldGroup.add(benchBase);

    const benchApron = part(new THREE.BoxGeometry(TRACK_LEN + 0.5, 0.14, 4.9), M.dark);
    benchApron.position.set(0, -0.75, 0);
    worldGroup.add(benchApron);

    // Build realistic dynamics pod:
    // - `bogieGroup` stays level at y=0 so wheels NEVER clip rails
    // - `bodyGroup` holds sculpted aluminum hull, dorsal clamped weights, & regime bumper
    //   Elastic keeps 100% rigid hood + reversible elastomer pad; Inelastic/Stick physically crumple!
    function makePod(accentHex, dirSign, regimeIdx) {
      const g = new THREE.Group();
      const bogieGroup = new THREE.Group();
      const bodyGroup = new THREE.Group();
      g.add(bogieGroup, bodyGroup);

      const chassisMat = M.alloy.clone();
      const stripeMat = toon(accentHex);
      const baseAlloyColor = M.alloy.color.clone();
      const heatTint = new THREE.Color('#f0825b');
      const rubberRest = new THREE.Color('#475569');
      const rubberUs = new THREE.Color(HUES.ochre);

      const isElastic = regimeIdx === 0;
      // Elastic metal hull stops at dirSign*0.375; elastomer spans 0.395..0.525.
      // Inelastic/Stick metal hull runs full length -0.49..+0.495 with bumper face at dirSign*0.525.
      const hullLen = isElastic ? 0.865 : 0.98;
      const hullCx = isElastic ? -dirSign * 0.057 : 0;
      const hullGeo = new THREE.BoxGeometry(hullLen, 0.23, 0.54, isElastic ? 4 : 14, 4, 6).translate(hullCx, 0.235, 0);
      if (!isElastic) {
        const hArr = hullGeo.attributes.position.array;
        for (let i = 0; i < hArr.length; i += 3) {
          const hx = hArr[i], hy = hArr[i + 1], hz = hArr[i + 2];
          const fx = dirSign * hx;
          if (fx > 0.20 && hy > 0.25) {
            const slope = (fx - 0.20) / 0.29;
            hArr[i + 1] = hy - slope * 0.042;
            hArr[i + 2] = hz * (1 - slope * 0.06);
          }
        }
        hullGeo.computeVertexNormals();
      }

      const stripeGeo = new THREE.BoxGeometry(hullLen + 0.008, 0.066, 0.556, isElastic ? 2 : 14, 2, 4).translate(hullCx, 0.228, 0);
      const railLen = isElastic ? 0.74 : 0.84;
      const railCx = isElastic ? -dirSign * 0.06 : -dirSign * 0.02;
      const railLGeo = new THREE.BoxGeometry(railLen, 0.034, 0.034, isElastic ? 2 : 12, 1, 1).translate(railCx, 0.365, -0.22);
      const railRGeo = new THREE.BoxGeometry(railLen, 0.034, 0.034, isElastic ? 2 : 12, 1, 1).translate(railCx, 0.365, 0.22);

      const chassis = part(hullGeo, chassisMat, { edges: isElastic ? 30 : false, outline: true });
      const stripe = part(stripeGeo, stripeMat, { edges: false, outline: false });
      const railL = part(railLGeo, M.steel, { edges: isElastic ? 30 : false, outline: false });
      const railR = part(railRGeo, M.steel, { edges: isElastic ? 30 : false, outline: false });
      bodyGroup.add(chassis, stripe, railL, railR);

      // Flush front impact assembly
      let elastomerPad = null, elMat = null;
      let bumperGeo = null;
      if (isElastic) {
        // Steel mounting collar (0.375..0.395) + flush reversible elastomer cushion block (0.395..0.525)
        const collar = part(new THREE.BoxGeometry(0.024, 0.19, 0.48), M.steel);
        collar.position.set(dirSign * 0.385, 0.225, 0);
        elMat = toon('#475569');
        const elPivot = new THREE.Group();
        elPivot.position.set(dirSign * 0.395, 0.225, 0);
        // Box extends 0.130 from back face (0) to dirSign * 0.130 -> outer tip at dirSign * 0.525!
        const elGeo = new THREE.BoxGeometry(0.130, 0.16, 0.42).translate(dirSign * 0.065, 0, 0);
        elastomerPad = part(elGeo, elMat);
        elPivot.add(elastomerPad);
        bodyGroup.add(collar, elPivot);
      } else {
        bumperGeo = new THREE.BoxGeometry(0.06, 0.17, 0.44, 2, 3, 6).translate(dirSign * 0.495, 0.225, 0);
        const bumperMesh = part(bumperGeo, M.dark, { edges: false, outline: true });
        bodyGroup.add(bumperMesh);
      }

      // Live deforming Inkworks edges & accordion fold creases (Inelastic & Stick only!)
      let edgeLine = null, creaseLine = null, deformTargets = [];
      if (!isElastic) {
        const pushSegs = (arr, x0, y0, z0, x1, y1, z1, segs) => {
          for (let k = 0; k < segs; k++) {
            const a = k / segs, b = (k + 1) / segs;
            arr.push(
              x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, z0 + (z1 - z0) * a,
              x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, z0 + (z1 - z0) * b
            );
          }
        };
        const edgePts = [];
        for (const y of [0.12, 0.35]) for (const z of [-0.27, 0.27]) pushSegs(edgePts, -0.49, y, z, 0.49, y, z, 14);
        for (const x of [-0.49, 0.49]) for (const z of [-0.27, 0.27]) pushSegs(edgePts, x, 0.12, z, x, 0.35, z, 4);
        for (const x of [-0.49, 0.49]) for (const y of [0.12, 0.35]) pushSegs(edgePts, x, y, -0.27, x, y, 0.27, 6);
        const edgeGeo = new THREE.BufferGeometry();
        edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
        const edgeBase = new Float32Array(edgePts);
        edgeLine = new THREE.LineSegments(edgeGeo, kit.lineMat);
        bodyGroup.add(edgeLine);

        const creasePts = [];
        for (const u of [0.36, 0.64, 0.88]) {
          const cx = dirSign * (-0.06 + u * 0.55);
          pushSegs(creasePts, cx, 0.35, -0.27, cx, 0.35, 0.27, 6);
          pushSegs(creasePts, cx, 0.12, -0.27, cx, 0.35, -0.27, 4);
          pushSegs(creasePts, cx, 0.12, 0.27, cx, 0.35, 0.27, 4);
        }
        const creaseGeo = new THREE.BufferGeometry();
        creaseGeo.setAttribute('position', new THREE.Float32BufferAttribute(creasePts, 3));
        const creaseBase = new Float32Array(creasePts);
        creaseLine = new THREE.LineSegments(creaseGeo, kit.lineMat);
        creaseLine.visible = false;
        bodyGroup.add(creaseLine);

        deformTargets = [hullGeo, stripeGeo, railLGeo, railRGeo, bumperGeo].map((geo) => ({
          geo,
          base: new Float32Array(geo.attributes.position.array),
          recomputeNormals: true,
        }));
        deformTargets.push(
          { geo: edgeGeo, base: edgeBase, recomputeNormals: false },
          { geo: creaseGeo, base: creaseBase, recomputeNormals: false }
        );
      }

      function deformPodPt(x, y, z, crushDepthW, cNorm, out, idx) {
        if (crushDepthW <= 0.001) {
          out[idx] = x; out[idx + 1] = y; out[idx + 2] = z;
          return;
        }
        const u = clamp01((dirSign * x + 0.06) / 0.585);
        if (u <= 0) {
          out[idx] = x; out[idx + 1] = y; out[idx + 2] = z;
          return;
        }
        const zFrac = Math.min(1, Math.abs(z) / 0.27);
        const yNorm = clamp01((y - 0.12) / 0.23);
        const axial = crushDepthW * (u * u * (0.45 + 0.55 * u));
        const wave = Math.sin(u * Math.PI);
        const pleat = Math.sin(u * Math.PI * 3.0);
        const lift = cNorm * (0.095 * wave * (0.18 + 0.82 * yNorm) + 0.02 * u * yNorm * pleat);
        const sgnZ = z > 0.001 ? 1 : z < -0.001 ? -1 : 0;
        const bulge = sgnZ * cNorm * (0.08 * wave * (0.55 + 0.45 * zFrac) + 0.018 * Math.sin(u * Math.PI * 4.0) * u);
        out[idx] = x - dirSign * axial;
        out[idx + 1] = Math.max(0.12, y + lift);
        out[idx + 2] = z + bulge;
      }

      // Breakaway corner fender winglets (Inelastic & Stick only!)
      let breakTabs = null;
      if (!isElastic) {
        breakTabs = new THREE.Group();
        for (const bz of [-0.292, 0.292]) {
          const wing = part(new THREE.BoxGeometry(0.17, 0.095, 0.036), stripeMat);
          wing.position.set(dirSign * 0.39, 0.225, bz);
          breakTabs.add(wing);
        }
        bodyGroup.add(breakTabs);
      }

      // Flush copper-collar + twin interlocking steel coupler hooks for Perfectly Inelastic (lane 2)
      let jawGroup = null, jawTop = null, jawBot = null;
      if (regimeIdx === 2) {
        jawGroup = new THREE.Group();
        jawGroup.position.set(dirSign * 0.50, 0.22, 0);
        const jawBase = part(new THREE.BoxGeometry(0.05, 0.13, 0.22), M.copper);
        jawTop = part(new THREE.BoxGeometry(0.18, 0.032, 0.13).translate(dirSign * 0.08, 0, 0), M.dark);
        jawTop.position.y = 0.072;
        jawBot = part(new THREE.BoxGeometry(0.18, 0.032, 0.13).translate(dirSign * 0.08, 0, 0), M.dark);
        jawBot.position.y = -0.072;
        jawGroup.add(jawBase, jawTop, jawBot);
        bodyGroup.add(jawGroup);
      }

      // Dorsal retention cradle brackets + stacked modular calibration weights seated flush on roof deck
      const cradleX = isElastic ? -dirSign * 0.16 : -dirSign * 0.14;
      for (const bOff of [-0.225, 0.225]) {
        const bracket = part(new THREE.BoxGeometry(0.03, 0.06, 0.38), M.dark);
        bracket.position.set(cradleX + bOff, 0.37, 0);
        bodyGroup.add(bracket);
      }
      const weights = [];
      for (let k = 0; k < 6; k++) {
        const wDisc = part(new THREE.BoxGeometry(0.41 - k * 0.015, 0.034, 0.35 - k * 0.01), k % 2 === 0 ? M.steel : M.copper);
        wDisc.position.set(cradleX, 0.367 + k * 0.034, 0);
        bodyGroup.add(wDisc);
        weights.push(wDisc);
      }

      // Rigid Bogie Undercarriage (never tilts in pitch) with axles, hangers & wheels flush on y = 0.00!
      const subframe = part(new THREE.BoxGeometry(0.76, 0.045, 0.38), M.dark, { outline: false });
      subframe.position.set(0, 0.115, 0);
      bogieGroup.add(subframe);

      const axleAssemblies = [];
      const wGeo = new THREE.CylinderGeometry(ENC_R, ENC_R, 0.052, 24).rotateX(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.058, 14).rotateX(Math.PI / 2);
      const axleShaftGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.62, 10).rotateX(Math.PI / 2);
      const hangerGeo = new THREE.BoxGeometry(0.09, 0.06, 0.065);
      for (const wx of [-0.30, 0.30]) {
        const ag = new THREE.Group();
        ag.position.x = wx;
        const shaft = part(axleShaftGeo, M.steel, { outline: false });
        shaft.position.y = ENC_R;
        ag.add(shaft);
        for (const hz of [-0.20, 0.20]) {
          const hanger = part(hangerGeo, M.dark, { outline: false });
          hanger.position.set(0, 0.13, hz);
          ag.add(hanger);
        }
        const pairWheels = [];
        for (const wz of [-0.295, 0.295]) {
          const wg = new THREE.Group();
          wg.position.set(0, ENC_R, wz);
          wg.add(part(wGeo, M.rubber));
          wg.add(part(hubGeo, M.valve, { outline: false }));
          const mk1 = markLine(0.085, 0.016, 0xe5482f);
          mk1.position.z = wz > 0 ? 0.030 : -0.030;
          const mk2 = markLine(0.068, -0.082, 0x161b26);
          mk2.position.z = wz > 0 ? 0.030 : -0.030;
          wg.add(mk1, mk2);
          ag.add(wg);
          pairWheels.push({ wg, wz });
        }
        bogieGroup.add(ag);
        axleAssemblies.push({ ag, wx, isFront: wx * dirSign > 0, pairWheels });
      }

      let lastDepth = -1;
      return {
        g, weights, axleAssemblies,
        setPose(x, rot, mass, { crushHalf = 0, cNorm = 0, broken = false, latched = false, heatFrac = 0, pitch = 0 } = {}) {
          g.position.x = x;
          // Suspension pitch tilts ONLY bodyGroup around the axle plane so wheels stay strictly flush on y = 0.00!
          bodyGroup.rotation.z = dirSign * pitch * 0.55;

          if (isElastic) {
            // Rigid aluminum hull stays completely undeformed; only reversible elastomer bumper compresses!
            const keep = clamp((0.130 - crushHalf) / 0.130, 0.23, 1.0);
            const bulge = 1 + 0.22 * cNorm;
            elastomerPad.scale.set(keep, bulge, bulge);
            elMat.color.copy(rubberRest).lerp(rubberUs, clamp01(cNorm * 0.95));
          } else {
            if (Math.abs(crushHalf - lastDepth) > 0.002) {
              lastDepth = crushHalf;
              for (const t of deformTargets) {
                const arr = t.geo.attributes.position.array;
                const base = t.base;
                for (let k = 0; k < base.length; k += 3) {
                  deformPodPt(base[k], base[k + 1], base[k + 2], crushHalf, cNorm, arr, k);
                }
                t.geo.attributes.position.needsUpdate = true;
                if (t.recomputeNormals) t.geo.computeVertexNormals();
              }
            }
            chassisMat.color.copy(baseAlloyColor).lerp(heatTint, clamp01(heatFrac) * 0.28);
            if (creaseLine) creaseLine.visible = cNorm > 0.08;
            if (breakTabs) breakTabs.visible = !broken;
          }

          const frontRatio = isElastic ? 0 : clamp01(crushHalf / 0.14);
          axleAssemblies.forEach((a) => {
            a.ag.position.x = a.wx - (a.isFront ? dirSign * 0.055 * frontRatio : 0);
            a.pairWheels.forEach(({ wg, wz }) => {
              wg.rotation.z = rot;
              wg.rotation.x = a.isFront && !isElastic ? (wz > 0 ? 1 : -1) * 0.13 * cNorm : 0;
            });
          });

          const discs = Math.max(1, Math.min(6, Math.round(mass)));
          weights.forEach((w, idx) => { w.visible = idx < discs; });

          if (jawGroup) {
            jawGroup.position.x = dirSign * (0.50 - crushHalf);
            jawTop.rotation.z = latched ? 0 : dirSign * 0.42;
            jawBot.rotation.z = latched ? 0 : -dirSign * 0.42;
          }
        },
      };
    }

    // Closed-form 1-bounce 3D fracture / debris burst grounded cleanly to rail or plinth!
    function makeShardBurst(parent, count, palette) {
      const shardDefs = [
        { geo: new THREE.BoxGeometry(0.12, 0.026, 0.085), halfH: 0.013, pin: false },
        { geo: new THREE.BoxGeometry(0.09, 0.036, 0.065), halfH: 0.018, pin: false },
        { geo: new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), halfH: 0.018, pin: true },
      ];
      const clampX = (val) => clamp(val, -HALF_TRACK + 0.3, HALF_TRACK - 0.3);
      const shards = Array.from({ length: count }, (_, i) => {
        const def = shardDefs[i % shardDefs.length];
        const mesh = part(def.geo, palette[i % palette.length], { edges: 35 });
        mesh.visible = false;
        parent.add(mesh);
        const az = ((i / count) * Math.PI * 2) + (i % 2 ? 0.32 : -0.22);
        const spd = 0.65 + (i % 4) * 0.24;
        return {
          mesh, halfH: def.halfH, pin: def.pin,
          ux: Math.cos(az) * spd * 0.95,
          uy: 1.05 + (i % 3) * 0.38,
          uz: Math.sin(az) * spd * 0.55,
          wx: (i % 2 ? 1 : -1) * (4.5 + i * 0.5),
          wy: (i % 3 - 1) * 4.8,
          wz: (i % 2 ? -1 : 1) * (4.0 + i * 0.4),
          yaw: az + i * 0.65,
        };
      });

      return {
        update(tau, ox, oy, oz, biasX = 0) {
          shards.forEach((sh) => {
            if (tau <= 0) { sh.mesh.visible = false; return; }
            sh.mesh.visible = true;
            const vx = sh.ux + biasX;
            // Predict resting surface: track top y = 0.00 (|z| <= 0.36) vs bench plinth y = -0.44
            const estT = (sh.uy + Math.sqrt(sh.uy * sh.uy + 2 * G_ACC * Math.max(0.05, oy))) / G_ACC;
            const zPred = clamp(oz + sh.uz * estT, -0.78, 0.78);
            const yBase = Math.abs(zPred) <= 0.35 ? 0.00 : -0.44;
            const yRest = yBase + sh.halfH;
            const dy0 = Math.max(0.02, oy - yRest);
            const vyImpact = Math.sqrt(sh.uy * sh.uy + 2 * G_ACC * dy0);
            const tLand1 = (sh.uy + vyImpact) / G_ACC;
            const vy1 = 0.26 * vyImpact;
            const tBounce = (2 * vy1) / G_ACC;
            const tLand2 = tLand1 + tBounce;

            if (tau < tLand1) {
              sh.mesh.position.set(
                clampX(ox + vx * tau),
                oy + sh.uy * tau - 0.5 * G_ACC * tau * tau,
                clamp(oz + sh.uz * tau, -0.78, 0.78)
              );
              sh.mesh.rotation.set(sh.wx * tau, sh.wy * tau, sh.wz * tau);
            } else if (tau < tLand2) {
              const dt1 = tau - tLand1;
              const tHoriz = tLand1 + dt1 * 0.55;
              sh.mesh.position.set(
                clampX(ox + vx * tHoriz),
                yRest + vy1 * dt1 - 0.5 * G_ACC * dt1 * dt1,
                clamp(oz + sh.uz * tHoriz, -0.78, 0.78)
              );
              sh.mesh.rotation.set(
                sh.wx * tLand1 * (1 - dt1 / Math.max(0.01, tBounce)),
                sh.yaw,
                sh.pin ? Math.PI * 0.5 : sh.wz * tLand1 * (1 - dt1 / Math.max(0.01, tBounce))
              );
            } else {
              const skid = Math.min(0.10, (tau - tLand2) * 0.25);
              const tHoriz = tLand1 + tBounce * 0.55 + skid;
              const zFinal = clamp(oz + sh.uz * tHoriz, -0.78, 0.78);
              const yFinal = (Math.abs(zFinal) <= 0.35 ? 0.00 : -0.44) + sh.halfH;
              sh.mesh.position.set(clampX(ox + vx * tHoriz), yFinal, zFinal);
              sh.mesh.rotation.set(0, sh.yaw, sh.pin ? Math.PI * 0.5 : 0);
            }
          });
        },
      };
    }

    // Helper: 3D Ink Vector Arrow (Velocity & Newton's 3rd Law Force Pair)
    function makeArrow(hex, rad = 0.022, headR = 0.062, headH = 0.16) {
      const mat = toon(hex);
      const g = new THREE.Group();
      const shaft = part(new THREE.CylinderGeometry(rad, rad, 1, 10).translate(0, 0.5, 0), mat, { edges: false });
      const head = part(new THREE.ConeGeometry(headR, headH, 12).translate(0, headH * 0.5, 0), mat, { edges: 35 });
      g.add(shaft, head);
      return {
        group: g,
        set(ox, oy, oz, dx, dy, dz, len) {
          if (len < 0.04) { g.visible = false; return; }
          const mLen = Math.hypot(dx, dy, dz);
          if (mLen < 1e-5) { g.visible = false; return; }
          g.visible = true;
          tmpDir.set(dx / mLen, dy / mLen, dz / mLen);
          g.position.set(ox, oy, oz);
          g.quaternion.setFromUnitVectors(UP, tmpDir);
          const sLen = Math.max(0.03, len - headH * 0.55);
          shaft.scale.y = sLen;
          head.position.y = sLen;
        },
      };
    }

    // Build all 3 MagLev lanes with tracks, plaques, COM cursors, arrows, and ghost strobes
    for (let li = 0; li < 3; li++) {
      const ln = LANES[li];
      const laneGroup = new THREE.Group();
      laneGroup.position.set(0, 0, LANE_ZS[li]);
      worldGroup.add(laneGroup);

      // Rail body + top magnetic guide ridge seated on 4 grounded stanchions
      const railBeam = part(new THREE.BoxGeometry(TRACK_LEN, 0.16, 0.72), M.steel);
      railBeam.position.set(0, -0.08, 0);
      laneGroup.add(railBeam);

      const guideRidge = part(new THREE.BoxGeometry(TRACK_LEN, 0.04, 0.22), M.dark);
      guideRidge.position.set(0, 0.02, 0);
      laneGroup.add(guideRidge);

      // Raised steel side wheel curbs along both edges of the precision rail
      for (const cz of [-0.34, 0.34]) {
        const curb = part(new THREE.BoxGeometry(TRACK_LEN, 0.032, 0.032), M.dark, { outline: false });
        curb.position.set(0, 0.016, cz);
        laneGroup.add(curb);
      }

      // End-stops with rubber buffers seated flush on rail
      for (const sx of [-HALF_TRACK - 0.04, HALF_TRACK + 0.04]) {
        const stopBlock = part(new THREE.BoxGeometry(0.18, 0.34, 0.74), M.dark);
        stopBlock.position.set(sx, 0.09, 0);
        const buf = part(new THREE.BoxGeometry(0.06, 0.22, 0.44), M.rubber);
        buf.position.set(sx - Math.sign(sx) * 0.11, 0.12, 0);
        laneGroup.add(stopBlock, buf);
      }

      // 4 grounded stanchions connecting rail underside (-0.16) to bench plinth (-0.44)
      for (const sx of [-5.2, -1.8, 1.8, 5.2]) {
        const post = part(new THREE.CylinderGeometry(0.08, 0.10, 0.28, 12), M.dark);
        post.position.set(sx, -0.30, 0);
        const flange = part(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 14), M.steel);
        flange.position.set(sx, -0.42, 0);
        laneGroup.add(post, flange);
      }

      // Moving stator ruler ticks group (shifts smoothly with COM Frame mode)
      const rulerGroup = new THREE.Group();
      const tickPts = [];
      for (let tx = -12; tx <= 12; tx += 0.5) {
        const major = Math.abs(tx - Math.round(tx)) < 0.05;
        const w = major ? 0.32 : 0.16;
        tickPts.push(new THREE.Vector3(tx, 0.005, -w), new THREE.Vector3(tx, 0.005, w));
      }
      rulerGroup.add(new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(tickPts),
        new THREE.LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: 0.42 })
      ));
      laneGroup.add(rulerGroup);

      // Colored lane end-cap indicator
      const badge = part(new THREE.BoxGeometry(0.08, 0.18, 0.62), toon(ln.color));
      badge.position.set(-HALF_TRACK + 0.04, 0.18, 0);
      laneGroup.add(badge);

      // Overhead slim COM rail & sliding emerald COM diamond cursor
      const comWire = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-HALF_TRACK, 0.72, -0.34),
          new THREE.Vector3(HALF_TRACK, 0.72, -0.34),
        ]),
        new THREE.LineBasicMaterial({ color: 0x0b8770, transparent: true, opacity: 0.48 })
      );
      const comDrop = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.04, -0.34), new THREE.Vector3(0, 0.72, -0.34)]),
        new THREE.LineDashedMaterial({ color: 0x0b8770, dashSize: 0.07, gapSize: 0.05 })
      );
      comDrop.computeLineDistances();
      const comDiamond = part(new THREE.OctahedronGeometry(0.11, 0), matEmerald);
      comDiamond.position.set(0, 0.72, -0.34);
      const comGroup = new THREE.Group();
      comGroup.add(comDrop, comDiamond);
      laneGroup.add(comWire, comGroup);

      // Sleek Aerospace MagLev Pods (Pod 1 faces +X, Pod 2 faces -X)
      const g1 = makePod(HUES.red, 1, li);
      const g2 = makePod(HUES.blue, -1, li);
      laneGroup.add(g1.g, g2.g);

      // Crisp drafting impact shock-ring at collision seam
      const shockMat = new THREE.LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: 0 });
      const shockRing = kit.inkRing(0.22, 0, shockMat, 32);
      shockRing.rotation.z = Math.PI / 2;
      shockRing.visible = false;
      laneGroup.add(shockRing);

      // Flying closed-form 1-bounce debris shards on Inelastic (6) and Stick (10)
      const shardBurst = li > 0
        ? makeShardBurst(laneGroup, li === 2 ? 10 : 6, [matRed, matBlue, M.steel, M.dark, matOchre])
        : null;

      // Velocity & Newton's 3rd Law Contact Force Arrows
      const v1Arr = makeArrow(HUES.red, 0.020, 0.055, 0.15);
      const v2Arr = makeArrow(HUES.blue, 0.020, 0.055, 0.15);
      const f12Arr = makeArrow(HUES.ochre, 0.022, 0.062, 0.16);
      const f21Arr = makeArrow(HUES.ochre, 0.022, 0.062, 0.16);
      laneGroup.add(v1Arr.group, v2Arr.group, f12Arr.group, f21Arr.group);

      // Ghost Strobe silhouettes (8 per pod)
      const ghostGeo1 = makeGhostHullGeo(1);
      const ghostGeo2 = makeGhostHullGeo(-1);
      const strobes = [];
      for (let s = 0; s < 8; s++) {
        const sg1 = ghost(ghostGeo1, 35);
        const sg2 = ghost(ghostGeo2, 35);
        sg1.visible = false; sg2.visible = false;
        laneGroup.add(sg1, sg2);
        strobes.push({ sg1, sg2, tStamp: ((s + 1) / 8) * T_TOTAL });
      }

      laneMeshes.push({
        li, ln, laneGroup, rulerGroup, comWire, comGroup,
        g1, g2, shockRing, shockMat, shardBurst, v1Arr, v2Arr, f12Arr, f21Arr, strobes,
        pillEl: null, v1El: null, v2El: null,
      });
    }

    let comTagEl = null;

    // Create floating label elements in #vtags
    function initLabels() {
      if (!vtagBox) return;
      vtagBox.innerHTML = '';
      for (const lm of laneMeshes) {
        const pill = document.createElement('div');
        pill.className = 'vtag lanetag';
        pill.style.color = lm.ln.color;
        pill.style.display = 'none';
        pill.textContent = lm.ln.short;
        vtagBox.appendChild(pill);
        lm.pillEl = pill;

        const v1 = document.createElement('div');
        v1.className = 'vtag';
        v1.style.color = HUES.red;
        v1.style.display = 'none';
        vtagBox.appendChild(v1);
        lm.v1El = v1;

        const v2 = document.createElement('div');
        v2.className = 'vtag';
        v2.style.color = HUES.blue;
        v2.style.display = 'none';
        vtagBox.appendChild(v2);
        lm.v2El = v2;
      }
      comTagEl = document.createElement('div');
      comTagEl.className = 'vtag comtag';
      comTagEl.style.display = 'none';
      comTagEl.textContent = 'COM';
      vtagBox.appendChild(comTagEl);
    }
    initLabels();

    // Synthesized Web Audio Impact Cues (optional layer)
    let audioCtx = null;
    let lastSoundT = 0;
    function maybeTriggerSound(t, playing, eFocus) {
      if (!state.layers.sound || !playing) { lastSoundT = t; return; }
      if (lastSoundT < T0 && t >= T0) {
        try {
          if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = eFocus > 0.7 ? 'triangle' : 'sine';
          const freq = 200 + eFocus * 1200;
          osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(Math.max(85, freq * 0.45), audioCtx.currentTime + 0.08 + 0.14 * eFocus);
          gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.09 + 0.16 * eFocus);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(); osc.stop(audioCtx.currentTime + 0.28);
        } catch {}
      }
      lastSoundT = t;
    }

    function updateLaneVisuals(lm, ev, t, worldXShift, visible) {
      lm.laneGroup.visible = visible;
      if (!visible) return;

      lm.comGroup.position.set(ev.xcmW + worldXShift, 0, 0);
      lm.comWire.visible = !!state.layers.comRail;
      lm.comGroup.visible = !!state.layers.comRail;
      lm.rulerGroup.position.x = ((worldXShift % 1.0) + 1.0) % 1.0 - 0.5;

      // Exact flush metal-to-metal deformation depth, accordion creases, shards, pitch recoil & jaw lock
      const crushHalf = ev.dxVis * 0.5;
      const cNorm = ev.dxVisMax > 1e-4 ? clamp01(ev.dxVis / ev.dxVisMax) : 0;
      const broken = ev.breakTau > 0.005;
      const heatFrac = ev.Krel0 > 1e-4 ? clamp01(ev.Eth / ev.Krel0) : 0;
      const forceNorm = ev.Fmax > 0.5 ? clamp01(ev.F / ev.Fmax) : 0;
      const pitch = -0.042 * forceNorm;

      lm.g1.setPose(ev.x1W + worldXShift, ev.rot1, state.params.m1, {
        crushHalf, cNorm, broken, latched: ev.latched, heatFrac, pitch,
      });
      lm.g2.setPose(ev.x2W + worldXShift, ev.rot2, state.params.m2, {
        crushHalf, cNorm, broken, latched: ev.latched, heatFrac, pitch,
      });

      const xSeam = 0.5 * (ev.x1W + ev.x2W) + worldXShift;
      if (lm.shockRing) {
        if (ev.shockFrac >= 0 && ev.shockFrac <= 1) {
          lm.shockRing.visible = true;
          lm.shockRing.position.set(xSeam, 0.22, 0);
          lm.shockRing.scale.setScalar(0.45 + 1.55 * ev.shockFrac);
          lm.shockMat.opacity = 0.72 * (1 - ev.shockFrac);
        } else {
          lm.shockRing.visible = false;
        }
      }

      if (lm.shardBurst) {
        const contactEvent = evalCollision(state.params.m1, state.params.m2, state.params.v1i, state.params.v2i, ev.e, T0);
        const ox = 0.5 * (contactEvent.x1W + contactEvent.x2W) + worldXShift;
        lm.shardBurst.update(ev.breakTau, ox, 0.24, 0, ev.vcm * WORLD_SCALE * 0.35);
      }

      // 3D Velocity Arrows (in current visual frame: subtract vcm when COM Frame is ON!)
      const showVel = !!state.layers.vectors;
      const v1Vis = state.layers.comFrame ? (ev.v1 - ev.vcm) : ev.v1;
      const v2Vis = state.layers.comFrame ? (ev.v2 - ev.vcm) : ev.v2;
      if (showVel) {
        lm.v1Arr.set(ev.x1W + worldXShift, 0.60, 0, Math.sign(v1Vis) || 1, 0, 0, Math.min(1.65, Math.abs(v1Vis) * 0.24));
        lm.v2Arr.set(ev.x2W + worldXShift, 0.60, 0, Math.sign(v2Vis) || 1, 0, 0, Math.min(1.65, Math.abs(v2Vis) * 0.24));
      } else {
        lm.v1Arr.group.visible = false;
        lm.v2Arr.group.visible = false;
      }

      // Newton's 3rd Law Force Pair F12 / F21 positioned cleanly in foreground beside the track seam
      if (state.layers.forceVec && ev.F > 0.5 && ev.Fmax > 0.5) {
        const fLen = clamp(0.28 + 0.88 * (ev.F / Math.max(10, ev.Fmax)), 0.25, 1.16);
        lm.f21Arr.set(xSeam - 0.10, 0.22, 0.44, -1, 0, 0, fLen);
        lm.f12Arr.set(xSeam + 0.10, 0.22, 0.44, 1, 0, 0, fLen);
      } else {
        lm.f21Arr.group.visible = false;
        lm.f12Arr.group.visible = false;
      }

      // Ghost Strobe Silhouettes
      const showStrobe = !!state.layers.strobe;
      for (const st of lm.strobes) {
        if (!showStrobe || st.tStamp > t + 1e-4) {
          st.sg1.visible = false; st.sg2.visible = false;
          continue;
        }
        const evS = evalCollision(state.params.m1, state.params.m2, state.params.v1i, state.params.v2i, ev.e, st.tStamp);
        const sxShift = state.layers.comFrame ? -evS.xcmW : 0;
        st.sg1.visible = true; st.sg2.visible = true;
        st.sg1.position.set(evS.x1W + sxShift, 0, 0);
        st.sg2.position.set(evS.x2W + sxShift, 0, 0);
      }
    }

    function getLaneLayout(s) {
      const vis = s.visibleLanes || [0, 1, 2].map((i) => !!s.layers.compare3 || i === s.section);
      const count = vis.filter(Boolean).length;
      const zSlots = count === 1 ? [0] : count === 2 ? [-0.92, 0.92] : LANE_ZS;
      return { vis, count, zSlots };
    }

    // Sync Block C telemetry strip (Mass 1, Mass 2, System Total + 3-lane comparisons)
    const transferStrip = document.getElementById('transferStrip');
    function syncTransferStrip(evFocus, allEvs, s) {
      if (!transferStrip) return;
      const { vis } = getLaneLayout(s);
      const dv1 = evFocus.v1 - evFocus.v1i;
      const dv2 = evFocus.v2 - evFocus.v2i;
      const laneChips = allEvs.map((eObj, idx) => {
        const on = idx === state.section;
        const dim = !vis[idx];
        return `<button type="button" class="tchip btn${on ? ' on' : ''}${dim ? ' dim' : ''}" data-pick-lane="${idx}">` +
          `<b style="color:${LANES[idx].color}">${LANES[idx].short}</b> e=${eObj.e.toFixed(2)}<br>` +
          `v1:${eObj.v1f.toFixed(1)} · v2:${eObj.v2f.toFixed(1)} · Loss:${eObj.keLostPct.toFixed(0)}%</button>`;
      }).join('');

      const m1Chip = `<div class="tchip"><b>Mass 1 (${state.params.m1.toFixed(1)}kg)</b><br>` +
        `v:${evFocus.v1i.toFixed(1)}→${evFocus.v1.toFixed(2)} (Δ${dv1 >= 0 ? '+' : ''}${dv1.toFixed(2)}) · K:${evFocus.K1.toFixed(1)}J</div>`;
      const m2Chip = `<div class="tchip"><b>Mass 2 (${state.params.m2.toFixed(1)}kg)</b><br>` +
        `v:${evFocus.v2i.toFixed(1)}→${evFocus.v2.toFixed(2)} (Δ${dv2 >= 0 ? '+' : ''}${dv2.toFixed(2)}) · K:${evFocus.K2.toFixed(1)}J</div>`;
      const sysChip = `<div class="tchip sys"><b>System (${evFocus.M.toFixed(1)}kg)</b><br>` +
        `p_tot:${evFocus.ptot.toFixed(1)} · ΣE:${(evFocus.Ktot + evFocus.Us + evFocus.Eth).toFixed(1)}J · Loss:${evFocus.keLostPct.toFixed(0)}%</div>`;

      transferStrip.innerHTML = laneChips + m1Chip + m2Chip + sysChip;
      transferStrip.querySelectorAll('[data-pick-lane]').forEach((b) => {
        b.addEventListener('click', () => api.setFocusLane?.(+b.dataset.pickLane));
      });
    }

    let lastStripSig = '';
    const lastEvals = [null, null, null];

    function applyCameraLayout(s) {
      const { count } = getLaneLayout(s);
      if (count <= 1) {
        api.setCameraPose?.(0, 0.18, 0, 0.18, 2.3, 4.9);
      } else if (count === 2) {
        api.setCameraPose?.(0, 0.16, 0, 0.28, 3.0, 5.1);
      } else {
        api.setCameraPose?.(0, 0.15, 0, 0.35, 3.6, 5.2);
      }
    }

    function pose(theta, _, s) {
      const t = (clamp01(theta / (Math.PI * 2))) * T_TOTAL;
      const p = s.params;
      const eVals = [1.0, p.e, 0.0];
      const allEvs = eVals.map((ev) => evalCollision(p.m1, p.m2, p.v1i, p.v2i, ev, t));
      const evFocus = allEvs[s.section] || allEvs[0];
      lastEvals[0] = allEvs[0]; lastEvals[1] = allEvs[1]; lastEvals[2] = allEvs[2];
      s.mech.lastEval = evFocus;

      maybeTriggerSound(t, s.playing, evFocus.e);

      const { vis, count, zSlots } = getLaneLayout(s);
      const zScale = count <= 1 ? 0.34 : count === 2 ? 0.66 : 1.0;
      benchBase.scale.z = zScale;
      benchApron.scale.z = zScale;

      let slotIdx = 0;
      for (let li = 0; li < 3; li++) {
        const show = !!vis[li];
        if (show) laneMeshes[li].laneGroup.position.z = zSlots[slotIdx++];
        const shift = s.layers.comFrame ? -allEvs[li].xcmW : 0;
        updateLaneVisuals(laneMeshes[li], allEvs[li], t, shift, show);
      }

      const sig = `${s.section}|${vis.join('')}|${t.toFixed(2)}|${p.m1}|${p.m2}|${p.v1i}|${p.v2i}|${p.e}`;
      if (sig !== lastStripSig) {
        lastStripSig = sig;
        syncTransferStrip(evFocus, allEvs, s);
      }
    }

    // Floating Stage Labels with Screen-Space Anti-Overlap Solver
    const overlapArea = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    const projPt = (x, y, z, vw, vh) => {
      tmpPos.set(x, y, z).project(camera);
      if (tmpPos.z >= 1) return null;
      return [(tmpPos.x * 0.5 + 0.5) * vw, (-tmpPos.y * 0.5 + 0.5) * vh];
    };

    function afterRender(vw, vh, s) {
      const showLabels = s.layers.callouts !== false;
      const hideAll = () => {
        for (const lm of laneMeshes) {
          for (const el of [lm.pillEl, lm.v1El, lm.v2El]) {
            if (el) el.style.display = 'none';
          }
        }
        if (comTagEl) comTagEl.style.display = 'none';
      };
      if (!showLabels) { hideAll(); return; }

      const free = api.getFreeRect ? api.getFreeRect() : { x: 38, y: 56, w: vw - 360, h: vh - 160 };
      const safe = { x0: free.x + 4, y0: free.y + 4, x1: free.x + free.w - 4, y1: free.y + free.h - 4 };
      const placed = [];

      function placeTag(el, text, cands, mustShow = false) {
        if (!el || !cands.length) { if (el) el.style.display = 'none'; return; }
        el.textContent = text;
        el.style.display = 'block';
        const w = el.offsetWidth || (text.length * 6.5 + 14);
        const h = el.offsetHeight || 20;
        const hw = w * 0.5 + 3, hh = h * 0.5 + 2;
        let best = null, bestScore = Infinity;
        for (const [cx, cy] of cands) {
          const rect = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
          const out = rect.x0 < safe.x0 || rect.x1 > safe.x1 || rect.y0 < safe.y0 || rect.y1 > safe.y1;
          let ov = 0;
          for (const p of placed) ov += overlapArea(rect, p);
          const sc = ov * 100 + (out ? 1e5 : 0);
          if (sc < bestScore) { bestScore = sc; best = { cx, cy, rect, ov }; if (sc === 0) break; }
        }
        if (!best || (!mustShow && best.ov > 1)) { el.style.display = 'none'; return; }
        el.style.left = `${best.cx.toFixed(1)}px`;
        el.style.top = `${best.cy.toFixed(1)}px`;
        placed.push(best.rect);
      }

      const { vis, count } = getLaneLayout(s);
      if (comTagEl) comTagEl.style.display = 'none';

      for (let li = 0; li < 3; li++) {
        const lm = laneMeshes[li];
        const ev = lastEvals[li];
        const visible = !!vis[li];
        if (!visible || !ev) {
          for (const el of [lm.pillEl, lm.v1El, lm.v2El]) if (el) el.style.display = 'none';
          continue;
        }
        const z = lm.laneGroup.position.z;
        const shift = s.layers.comFrame ? -ev.xcmW : 0;

        // Lane badge cleanly inboard from left end-stop
        const lp = projPt(-4.75, 0.52, z, vw, vh);
        placeTag(lm.pillEl, `${lm.ln.short} e=${ev.e.toFixed(2)}`, lp ? [lp, [lp[0] + 24, lp[1] - 14]] : [], true);

        // Glider velocity tags
        const showVelTag = count === 1 || li === s.section;
        if (showVelTag) {
          const p1 = projPt(ev.x1W + shift, 0.85, z, vw, vh);
          const p2 = projPt(ev.x2W + shift, 0.85, z, vw, vh);
          const v1D = s.layers.comFrame ? (ev.v1 - ev.vcm) : ev.v1;
          const v2D = s.layers.comFrame ? (ev.v2 - ev.vcm) : ev.v2;
          placeTag(lm.v1El, `m1: ${v1D >= 0 ? '+' : ''}${v1D.toFixed(2)} m/s`, p1 ? [p1, [p1[0] - 28, p1[1] - 18], [p1[0], p1[1] - 26]] : [], true);
          placeTag(lm.v2El, `m2: ${v2D >= 0 ? '+' : ''}${v2D.toFixed(2)} m/s`, p2 ? [p2, [p2[0] + 28, p2[1] - 18], [p2[0], p2[1] - 26]] : [], true);
        } else {
          if (lm.v1El) lm.v1El.style.display = 'none';
          if (lm.v2El) lm.v2El.style.display = 'none';
        }

        if (li === s.section && comTagEl && s.layers.comRail) {
          const pc = projPt(ev.xcmW + shift, 0.92, z - 0.34, vw, vh);
          placeTag(comTagEl, `COM ${ev.vcm.toFixed(1)}m/s`, pc ? [pc, [pc[0], pc[1] - 16]] : [], false);
        }
      }
    }

    return {
      root,
      pose,
      afterRender,
      getSpan: (s) => {
        const cnt = (s.visibleLanes || [true, true, true]).filter(Boolean).length;
        return cnt <= 1 ? [6.2, 2.25] : cnt === 2 ? [7.0, 2.85] : [7.6, 3.55];
      },
      resetRun(s) {
        lastSoundT = (s.theta / (Math.PI * 2)) * T_TOTAL;
        lastStripSig = '';
      },
      focusChanged(s) { applyCameraLayout(s); lastStripSig = ''; },
      lanesVisChanged(s) { applyCameraLayout(s); lastStripSig = ''; },
      paramsChanged() { lastStripSig = ''; },
      setCompare3(on, s) { applyCameraLayout(s); },
      setComFrame() { lastStripSig = ''; },
      setLayer() { lastStripSig = ''; },
      readouts: [
        {
          label: 'Glider 1 speed v₁',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            return ev ? { text: `${ev.v1 >= 0 ? '+' : ''}${ev.v1.toFixed(2)} m/s`, cls: 'hot' } : '0.00 m/s';
          },
        },
        {
          label: 'Glider 2 speed v₂',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            return ev ? { text: `${ev.v2 >= 0 ? '+' : ''}${ev.v2.toFixed(2)} m/s`, cls: 'on' } : '0.00 m/s';
          },
        },
        {
          label: 'COM speed v_cm',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            return ev ? { text: `${ev.vcm >= 0 ? '+' : ''}${ev.vcm.toFixed(2)} m/s`, cls: 'em' } : '0.00 m/s';
          },
        },
        {
          label: 'Kinetic K₁ / K₂ / ΣK',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            return ev ? `${ev.K1.toFixed(1)} / ${ev.K2.toFixed(1)} / ${ev.Ktot.toFixed(1)} J` : '0 J';
          },
        },
        {
          label: 'Heat E_th / Loss %',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            return ev ? { text: `${ev.Eth.toFixed(2)} J (${ev.keLostPct.toFixed(0)}%)`, cls: ev.Eth > 0.05 ? 'hot' : 'em' } : '0 J';
          },
        },
        {
          label: 'Outcome Summary',
          value: ({ s }) => {
            const ev = s.mech.lastEval;
            if (!ev || !ev.collides) return 'No approach collision';
            if (ev.equalSwap) return { text: '100% Velocity & KE Swap', cls: 'em' };
            if (ev.e <= 0.001) return { text: `Stuck @ v_cm (${ev.keLostPct.toFixed(0)}% heat)`, cls: 'hot' };
            return { text: `ΔK2/K1i: ${ev.keSwapPct.toFixed(0)}% · e=${ev.e.toFixed(2)}`, cls: 'co' };
          },
        },
      ],
    };
  },
};
