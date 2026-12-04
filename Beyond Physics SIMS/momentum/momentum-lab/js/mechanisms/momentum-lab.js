/* =========================================================================
   Mechanism: AP Physics 1 & C Momentum, Impulse & Collisions 3D Lab
   Five selectable apparatus sections, closed-form from normalized time theta:
     0 : Impulse & Force Pulse    (cart + spring/damper wall load cell)
     1 : 1D Track Collisions      (elastic, partially inelastic, stick e=0)
     2 : Recoil & Explosion       (spring-plunger separation + tether lock)
     3 : 2D Glancing Collision    (air-table pucks + vector triangle + 2D stick spin)
     4 : Ballistic Pendulum       (embed stick vs bounce FRQ + witness pointer)
   Supports live toggles for Crumple Deformation / Parts Breaking & Sticking!
   ========================================================================= */
import { HUES, D2R, clamp01, INK_HEX, PAPER_HEX } from '../kit.js';

const G_ACC = 9.8;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- 1. per-section parameter definitions & classroom presets ----------
const SECTIONS = [
  {
    id: 'impulse',
    totalT: 2.2,
    presets: [
      { name: 'Soft Spring', values: { m: 2.0, v: 4.0, k: 55, e: 1.0 } },
      { name: 'Stiff Steel', values: { m: 2.0, v: 4.0, k: 480, e: 1.0 } },
      { name: 'Damped (e=0.4)', values: { m: 2.0, v: 4.0, k: 180, e: 0.4 } },
      { name: 'Latch Stick (e=0)', values: { m: 2.0, v: 4.0, k: 140, e: 0.0 } },
    ],
    params: [
      { key: 'm', label: 'Cart mass m', min: 0.5, max: 4.0, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'v', label: 'Approach speed v_i', min: 1.0, max: 5.5, step: 0.1, val: 4.0, fmt: (v) => `${v.toFixed(1)} m/s` },
      { key: 'k', label: 'Bumper stiffness k', min: 45, max: 550, step: 5, val: 120, fmt: (v) => `${Math.round(v)} N/m` },
      { key: 'e', label: 'Restitution e', min: 0.0, max: 1.0, step: 0.05, val: 1.0, fmt: (v) => v.toFixed(2) },
    ],
  },
  {
    id: 'col1d',
    totalT: 2.4,
    presets: [
      { name: 'Equal Elastic', values: { m1: 2.0, m2: 2.0, v1: 3.6, v2: 0.0, e: 1.0 } },
      { name: 'Heavy -> Light', values: { m1: 4.0, m2: 1.0, v1: 3.2, v2: 0.0, e: 1.0 } },
      { name: 'Light -> Heavy', values: { m1: 1.0, m2: 4.0, v1: 4.0, v2: 0.0, e: 1.0 } },
      { name: 'Head-On Stick', values: { m1: 2.5, m2: 2.0, v1: 3.4, v2: -2.2, e: 0.0 } },
    ],
    params: [
      { key: 'm1', label: 'Cart 1 mass m1', min: 0.5, max: 5.0, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'm2', label: 'Cart 2 mass m2', min: 0.5, max: 5.0, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'v1', label: 'Initial v1_i', min: 1.0, max: 5.0, step: 0.1, val: 3.6, fmt: (v) => `+${v.toFixed(1)} m/s` },
      { key: 'v2', label: 'Initial v2_i', min: -3.5, max: 0.8, step: 0.1, val: 0.0, fmt: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} m/s` },
      { key: 'e', label: 'Restitution e', min: 0.0, max: 1.0, step: 0.05, val: 1.0, fmt: (v) => v.toFixed(2) },
    ],
  },
  {
    id: 'explosion',
    totalT: 2.2,
    presets: [
      { name: '1:2 Mass Ratio', values: { m1: 1.5, m2: 3.0, Us: 18, v0: 0.0 } },
      { name: 'Equal 1:1', values: { m1: 2.0, m2: 2.0, Us: 18, v0: 0.0 } },
      { name: '1:4 Ratio', values: { m1: 1.0, m2: 4.0, Us: 22, v0: 0.0 } },
      { name: 'Moving Split', values: { m1: 1.5, m2: 2.5, Us: 16, v0: 1.2 } },
    ],
    params: [
      { key: 'm1', label: 'Left mass m1', min: 0.5, max: 5.0, step: 0.1, val: 1.5, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'm2', label: 'Right mass m2', min: 0.5, max: 5.0, step: 0.1, val: 3.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'Us', label: 'Spring energy U_s', min: 4, max: 36, step: 1, val: 18, fmt: (v) => `${Math.round(v)} J` },
      { key: 'v0', label: 'Initial drift v_0', min: -1.6, max: 1.6, step: 0.1, val: 0.0, fmt: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} m/s` },
    ],
  },
  {
    id: 'col2d',
    totalT: 2.3,
    presets: [
      { name: '90 deg Elastic', values: { m1: 2.0, m2: 2.0, b: 0.52, e: 1.0 } },
      { name: 'Head-On (b=0)', values: { m1: 2.0, m2: 2.0, b: 0.0, e: 1.0 } },
      { name: 'Grazing Shot', values: { m1: 2.0, m2: 2.0, b: 0.84, e: 1.0 } },
      { name: 'Glancing Stick', values: { m1: 2.2, m2: 1.8, b: 0.58, e: 0.0 } },
    ],
    params: [
      { key: 'm1', label: 'Puck 1 mass m1', min: 0.5, max: 4.0, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'm2', label: 'Puck 2 mass m2', min: 0.5, max: 4.0, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'b', label: 'Impact offset b/D', min: -0.90, max: 0.90, step: 0.02, val: 0.52, fmt: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)} D` },
      { key: 'e', label: 'Restitution e', min: 0.0, max: 1.0, step: 0.05, val: 1.0, fmt: (v) => v.toFixed(2) },
    ],
  },
  {
    id: 'pendulum',
    totalT: 2.6,
    presets: [
      { name: 'Standard Lab', values: { m: 0.25, M: 2.0, v0: 26, L: 1.85 } },
      { name: 'Fast Light Bullet', values: { m: 0.12, M: 2.4, v0: 45, L: 1.85 } },
      { name: 'Heavy Slow Slug', values: { m: 0.55, M: 1.6, v0: 15, L: 1.85 } },
    ],
    params: [
      { key: 'm', label: 'Projectile mass m', min: 0.08, max: 0.60, step: 0.02, val: 0.25, fmt: (v) => `${v.toFixed(2)} kg` },
      { key: 'M', label: 'Block mass M', min: 1.0, max: 3.6, step: 0.1, val: 2.0, fmt: (v) => `${v.toFixed(1)} kg` },
      { key: 'v0', label: 'Impact speed v_0', min: 12, max: 50, step: 1, val: 26, fmt: (v) => `${Math.round(v)} m/s` },
      { key: 'L', label: 'Rod length L', min: 1.4, max: 2.2, step: 0.05, val: 1.85, fmt: (v) => `${v.toFixed(2)} m` },
    ],
  },
];

// ---------- 2. exact closed-form physics engine ----------
function evalPhysics(sec, theta, state) {
  const T = SECTIONS[sec].totalT;
  const t = clamp01(theta / 100) * T;
  const P = state.params[sec];
  const deformOn = !!state.layers?.deform;
  const stickLayer = !!state.layers?.stick;

  // ==========================================================
  // SECTION 0: IMPULSE & FORCE PULSE (CART + BUMPER WALL)
  // ==========================================================
  if (sec === 0) {
    const { m, v, k, e } = P;
    const t1 = 0.68;
    const tc = (Math.PI / 2) * Math.sqrt(m / k);
    const dtContact = e > 0.001 ? 2 * tc : tc;
    const t2 = t1 + dtContact;
    const dMax = v * Math.sqrt(m / k);
    const dVis = Math.min(0.28, dMax);
    const Fmax = v * Math.sqrt(m * k);
    const wallX = 1.40;
    const Ki = 0.5 * m * v * v;
    const crushPeak = Math.max(0.45, 1 - 0.55 * e);
    const crushEnd = e > 0.001 ? crushPeak * (1 - 0.18 * e) : crushPeak;

    let xFront, v1, F = 0, J = 0, Us = 0, crush = 0, springComp = 0;
    if (t <= t1) {
      xFront = wallX - v * (t1 - t);
      v1 = v;
    } else if (t <= t1 + tc) {
      const s = (t - t1) / tc;
      const sn = Math.sin((Math.PI / 2) * s), cs = Math.cos((Math.PI / 2) * s);
      springComp = dVis * sn;
      crush = crushPeak * sn;
      xFront = wallX + springComp + (deformOn ? 0.24 * crush : 0);
      v1 = v * cs;
      F = Fmax * sn;
      J = m * v * (1 - cs);
      Us = Ki * sn * sn;
    } else if (e > 0.001 && t <= t2) {
      const r = (t - (t1 + tc)) / tc;
      const sn = Math.sin((Math.PI / 2) * r), cs = Math.cos((Math.PI / 2) * r);
      springComp = dVis * (1 - e + e * cs);
      crush = crushPeak * (1 - 0.18 * e * sn);
      xFront = wallX + springComp + (deformOn ? 0.24 * crush : 0);
      v1 = -e * v * sn;
      F = e * Fmax * cs;
      J = m * v * (1 + e * sn);
      Us = 0.5 * m * (e * v) ** 2 * cs * cs;
    } else {
      const vf = -e * v;
      springComp = dVis * (1 - e);
      crush = crushEnd;
      const xEnd = wallX + springComp + (deformOn ? 0.24 * crush : 0);
      xFront = xEnd + vf * (t - t2);
      v1 = vf;
      J = (1 + e) * m * v;
    }
    const xCart = clamp(xFront - 0.55, -5.15, 1.48);
    const K1 = 0.5 * m * v1 * v1;
    const Eth = Math.max(0, Ki - K1 - Us);
    const breakTau = deformOn ? Math.max(0, t - (t1 + 0.25 * tc)) : 0;
    return {
      sec, t, T, t1, tPeak: t1 + tc, t2, dtContact, Fmax,
      x1: xCart, v1, p1: m * v1,
      p2: 0, pTot: m * v1, vcm: v1, xcm: xCart,
      wallX, springComp, dMax,
      crush: deformOn ? crush : 0, breakTau, locked: e <= 0.05 && t >= t1 + tc * 0.85,
      F, J, Jtot: (1 + e) * m * v,
      K1, K2: 0, Us, Eth, Ki, Kf: 0.5 * m * (e * v) ** 2,
    };
  }

  // ==========================================================
  // SECTION 1: 1D TRACK COLLISIONS
  // ==========================================================
  if (sec === 1) {
    const { m1, m2, v1: v1i, e } = P;
    const v2i = Math.min(P.v2, v1i - 0.35);
    const Mtot = m1 + m2;
    const mu = (m1 * m2) / Mtot;
    const k = 175;
    const vRel = v1i - v2i;
    const vcm = (m1 * v1i + m2 * v2i) / Mtot;
    const t1 = 0.78;
    const tc = (Math.PI / 2) * Math.sqrt(mu / k);
    const dtContact = e > 0.001 ? 2 * tc : tc;
    const t2 = t1 + dtContact;
    const dMax = vRel * Math.sqrt(mu / k);
    const Fmax = vRel * Math.sqrt(mu * k);
    const Ki = 0.5 * m1 * v1i * v1i + 0.5 * m2 * v2i * v2i;
    const crushPeak = Math.max(0.45, 1 - 0.55 * e);
    const crushEnd = e > 0.001 ? crushPeak * (1 - 0.18 * e) : crushPeak;

    const halfW = 0.51;
    const gap0 = deformOn ? 0.085 : 0.28;
    const x1_t1 = -halfW - gap0 * 0.5;
    const x2_t1 = halfW + gap0 * 0.5;
    const xcm_t1 = (m1 * x1_t1 + m2 * x2_t1) / Mtot;
    const xcm = xcm_t1 + vcm * (t - t1);

    let sep, vRelNow, F = 0, J = 0, Us = 0, crush = 0;
    const baseSep = 2 * halfW + gap0;
    const dVis = Math.min(gap0 * 0.86, dMax);
    if (t <= t1) {
      sep = baseSep + vRel * (t1 - t);
      vRelNow = vRel;
    } else if (t <= t1 + tc) {
      const s = (t - t1) / tc;
      const sn = Math.sin((Math.PI / 2) * s), cs = Math.cos((Math.PI / 2) * s);
      crush = crushPeak * sn;
      sep = baseSep - (deformOn ? 0.48 * crush : dVis * sn);
      vRelNow = vRel * cs;
      F = Fmax * sn;
      J = mu * vRel * (1 - cs);
      Us = 0.5 * mu * vRel * vRel * sn * sn;
    } else if (e > 0.001 && t <= t2) {
      const r = (t - (t1 + tc)) / tc;
      const sn = Math.sin((Math.PI / 2) * r), cs = Math.cos((Math.PI / 2) * r);
      crush = crushPeak * (1 - 0.18 * e * sn);
      sep = baseSep - (deformOn ? 0.48 * crush : dVis * (1 - e + e * cs));
      vRelNow = -e * vRel * sn;
      F = e * Fmax * cs;
      J = mu * vRel * (1 + e * sn);
      Us = 0.5 * mu * (e * vRel) ** 2 * cs * cs;
    } else {
      crush = crushEnd;
      const sepEnd = baseSep - (deformOn ? 0.48 * crush : dVis * (1 - e));
      sep = sepEnd + e * vRel * (t - t2);
      vRelNow = -e * vRel;
      J = (1 + e) * mu * vRel;
    }

    const v1 = vcm + (m2 / Mtot) * vRelNow;
    const v2 = vcm - (m1 / Mtot) * vRelNow;
    const x1 = clamp(xcm - (m2 / Mtot) * sep, -5.25, 4.1);
    const x2 = clamp(xcm + (m1 / Mtot) * sep, -4.1, 5.25);
    const K1 = 0.5 * m1 * v1 * v1, K2 = 0.5 * m2 * v2 * v2;
    const Eth = Math.max(0, Ki - K1 - K2 - Us);
    const Kf = Ki - (1 - e * e) * 0.5 * mu * vRel * vRel;
    const breakTau = deformOn ? Math.max(0, t - (t1 + 0.25 * tc)) : 0;

    return {
      sec, t, T, t1, tPeak: t1 + tc, t2, dtContact, Fmax,
      x1, x2, xImpact: xcm_t1, v1, v2, p1: m1 * v1, p2: m2 * v2,
      pTot: m1 * v1i + m2 * v2i, vcm, xcm: clamp(xcm, -5.0, 5.0), sep, baseSep,
      crush: deformOn ? crush : 0, breakTau, locked: e <= 0.05 && t >= t1 + tc * 0.85,
      F, J, Jtot: (1 + e) * mu * vRel,
      K1, K2, Us, Eth, Ki, Kf,
    };
  }

  // ==========================================================
  // SECTION 2: RECOIL & EXPLOSION (SPRING PLUNGER + OPTIONAL TETHER LOCK)
  // ==========================================================
  if (sec === 2) {
    const { m1, m2, Us: Us0, v0 } = P;
    const Mtot = m1 + m2;
    const mu = (m1 * m2) / Mtot;
    const k = 150;
    const t1 = 0.62;
    const te = (Math.PI / 2) * Math.sqrt(mu / k);
    const t2 = t1 + te;
    const vSep = Math.sqrt((2 * Us0) / mu);
    const Fmax = Math.sqrt(2 * k * Us0);
    const xcm = v0 * (t - t1);
    const Ki = 0.5 * Mtot * v0 * v0;

    let sep, vRelNow, F = 0, J = 0, Us = 0, Eth = 0, tetherLocked = false;
    const latchedSep = 1.10;
    const freeSep = 1.40;
    const tCatch = t2 + 0.32;
    const dtCatch = 0.12;

    if (t <= t1) {
      sep = latchedSep;
      vRelNow = 0;
      Us = Us0;
    } else if (t <= t2) {
      const s = (t - t1) / te;
      const sn = Math.sin((Math.PI / 2) * s), cs = Math.cos((Math.PI / 2) * s);
      sep = latchedSep + (freeSep - latchedSep) * (1 - cs);
      vRelNow = -vSep * sn;
      F = Fmax * cs;
      J = mu * vSep * sn;
      Us = Us0 * cs * cs;
    } else if (!stickLayer || t <= tCatch) {
      sep = freeSep + vSep * (t - t2);
      vRelNow = -vSep;
      J = mu * vSep;
    } else if (t <= tCatch + dtCatch) {
      // Internal steel tether catches and arrests relative motion (p_sys still conserved!)
      const u = (t - tCatch) / dtCatch;
      const cs = Math.cos((Math.PI / 2) * u), sn = Math.sin((Math.PI / 2) * u);
      const sepCatch = freeSep + vSep * (tCatch - t2);
      sep = sepCatch + (vSep * dtCatch * (2 / Math.PI)) * sn;
      vRelNow = -vSep * cs;
      F = (mu * vSep * (Math.PI / (2 * dtCatch))) * sn;
      J = mu * vSep * cs;
      Eth = Us0 * (1 - cs * cs);
      tetherLocked = u > 0.7;
    } else {
      const sepCatch = freeSep + vSep * (tCatch - t2) + vSep * dtCatch * (2 / Math.PI);
      sep = sepCatch;
      vRelNow = 0;
      J = 0;
      Eth = Us0;
      tetherLocked = true;
    }

    const v1 = v0 + (m2 / Mtot) * vRelNow;
    const v2 = v0 - (m1 / Mtot) * vRelNow;
    const x1 = clamp(xcm - (m2 / Mtot) * sep, -5.25, 4.2);
    const x2 = clamp(xcm + (m1 / Mtot) * sep, -4.2, 5.25);
    const K1 = 0.5 * m1 * v1 * v1, K2 = 0.5 * m2 * v2 * v2;
    const breakTau = deformOn ? Math.max(0, t - t1) : 0;
    const crush = deformOn && t > t1 ? clamp01((t - t1) / Math.max(0.05, te)) * 0.45 : 0;

    return {
      sec, t, T, t1, tPeak: t1 + te * 0.35, t2, dtContact: te, Fmax,
      x1, x2, xImpact: 0, v1, v2, p1: m1 * v1, p2: m2 * v2,
      pTot: Mtot * v0, vcm: v0, xcm: clamp(xcm, -5.0, 5.0), sep, latched: t <= t1,
      crush, breakTau, locked: tetherLocked,
      F, J, Jtot: mu * vSep,
      K1, K2, Us, Eth, Ki, Kf: stickLayer ? Ki : Ki + Us0,
    };
  }

  // ==========================================================
  // SECTION 3: 2D GLANCING COLLISION (AIR TABLE PUCKS + 2D STICK SPIN)
  // ==========================================================
  if (sec === 3) {
    const { m1, m2, b: bFrac, e } = P;
    const stick2D = e <= 0.05 && stickLayer;
    const R = 0.34, D = 2 * R;
    const b = bFrac * D;
    const v1i = 3.2;
    const Mtot = m1 + m2;
    const mu = (m1 * m2) / Mtot;
    const k = 220;
    const t1 = 0.80;
    const tc = (Math.PI / 2) * Math.sqrt(mu / k);
    const dtContact = !stick2D && e > 0.001 ? 2 * tc : tc;
    const t2 = t1 + dtContact;

    const x2_0 = 0.22;
    const xc = Math.sqrt(Math.max(0.01, D * D - b * b));
    const nx = xc / D, nz = -b / D;
    const tx = -nz, tz = nx;
    const vn0 = v1i * nx;
    const vt1 = v1i * tx;
    const Fmax = vn0 * Math.sqrt(mu * k);
    const dMax = Math.min(0.11, vn0 * Math.sqrt(mu / k));
    const Ki = 0.5 * m1 * v1i * v1i;

    const x1_t1 = x2_0 - xc, z1_t1 = b;
    const x1_start = x1_t1 - v1i * t1;
    const xcm_t1 = (m1 * x1_t1 + m2 * x2_0) / Mtot;
    const zcm_t1 = (m1 * z1_t1) / Mtot;
    const vxcm = (m1 * v1i) / Mtot;
    const xcm = xcm_t1 + vxcm * (t - t1), zcm = zcm_t1;

    // 2D Perfectly Inelastic Sticking Mode (both normal & tangential lock + angular momentum spin!)
    if (stick2D) {
      const Itot = 0.5 * (m1 + m2) * R * R + mu * D * D;
      const omegaLock = -(mu * v1i * b) / Itot; // negative b -> CCW or CW in XZ plane
      const phi0 = Math.atan2(0 - z1_t1, x2_0 - x1_t1); // angle of vector (r2 - r1) at contact
      let x1, z1, x2, z2, vx1, vz1, vx2, vz2, F = 0, J = 0, Us = 0, spinAng = 0, crush = 0;

      if (t <= t1) {
        x1 = x1_t1 - v1i * (t1 - t); z1 = b;
        x2 = x2_0; z2 = 0;
        vx1 = v1i; vz1 = 0; vx2 = 0; vz2 = 0;
      } else if (t <= t2) {
        const s = (t - t1) / tc;
        const sn = Math.sin((Math.PI / 2) * s), cs = Math.cos((Math.PI / 2) * s);
        F = (mu * v1i * (Math.PI / (2 * tc))) * sn;
        J = mu * v1i * (1 - cs);
        spinAng = omegaLock * (t - t1) * 0.5;
        const sepNow = D - (deformOn ? 0.08 : 0.03) * sn;
        const angNow = phi0 + spinAng;
        const dx = Math.cos(angNow) * sepNow, dz = Math.sin(angNow) * sepNow;
        x1 = xcm - (m2 / Mtot) * dx; z1 = zcm - (m2 / Mtot) * dz;
        x2 = xcm + (m1 / Mtot) * dx; z2 = zcm + (m1 / Mtot) * dz;
        vx1 = vxcm + (v1i - vxcm) * cs; vz1 = 0;
        vx2 = vxcm * (1 - cs); vz2 = 0;
        crush = sn;
      } else {
        const dtA = t - t2;
        spinAng = omegaLock * (0.5 * tc + dtA);
        const sepNow = D - (deformOn ? 0.08 : 0.03);
        const angNow = phi0 + spinAng;
        const dx = Math.cos(angNow) * sepNow, dz = Math.sin(angNow) * sepNow;
        x1 = xcm - (m2 / Mtot) * dx; z1 = zcm - (m2 / Mtot) * dz;
        x2 = xcm + (m1 / Mtot) * dx; z2 = zcm + (m1 / Mtot) * dz;
        // Include rotational velocity around COM -> m1*v1 + m2*v2 = (m1+m2)*v_cm EXACTLY!
        const wx = -omegaLock * dz, wz = omegaLock * dx;
        vx1 = vxcm - (m2 / Mtot) * wx; vz1 = -(m2 / Mtot) * wz;
        vx2 = vxcm + (m1 / Mtot) * wx; vz2 = (m1 / Mtot) * wz;
        J = mu * v1i;
        crush = 1;
      }

      x1 = clamp(x1, -3.55, 3.55); z1 = clamp(z1, -1.95, 1.95);
      x2 = clamp(x2, -3.55, 3.55); z2 = clamp(z2, -1.95, 1.95);
      const K1 = 0.5 * m1 * (vx1 * vx1 + vz1 * vz1) + (t > t1 ? 0.25 * m1 * R * R * omegaLock * omegaLock : 0);
      const K2 = 0.5 * m2 * (vx2 * vx2 + vz2 * vz2) + (t > t1 ? 0.25 * m2 * R * R * omegaLock * omegaLock : 0);
      const Kf = 0.5 * Mtot * vxcm * vxcm + 0.5 * Itot * omegaLock * omegaLock;
      const Eth = Math.max(0, Ki - K1 - K2);
      return {
        sec, t, T, t1, tPeak: t1 + tc, t2, dtContact, Fmax: mu * v1i * (Math.PI / (2 * tc)),
        x1, z1, x2, z2, vx1, vz1, vx2, vz2,
        vx1f: vxcm, vz1f: 0, vx2f: vxcm, vz2f: 0,
        x1_t1, z1_t1, x1_start, x2_0, nx, nz, b, R,
        p1: m1 * Math.hypot(vx1, vz1), p2: m2 * Math.hypot(vx2, vz2),
        px1: m1 * vx1, pz1: m1 * vz1, px2: m2 * vx2, pz2: m2 * vz2,
        pTot: m1 * v1i, vcm: vxcm, xcm: clamp(xcm, -3.5, 3.5), zcm,
        ang1: 0, ang2: 0, openAngle: 0, spinAng,
        crush: deformOn ? crush : 0, breakTau: deformOn ? Math.max(0, t - (t1 + 0.25 * tc)) : 0,
        locked: t >= t1 + tc * 0.8,
        F, J, Jtot: mu * v1i, K1, K2, Us, Eth, Ki, Kf,
      };
    }

    let vn1, vn2, F = 0, J = 0, Us = 0, x1, z1, x2, z2, crush = 0;
    if (t <= t1) {
      vn1 = vn0; vn2 = 0;
      x1 = x1_t1 - v1i * (t1 - t); z1 = b;
      x2 = x2_0; z2 = 0;
    } else if (t <= t1 + tc) {
      const s = (t - t1) / tc;
      const sn = Math.sin((Math.PI / 2) * s), cs = Math.cos((Math.PI / 2) * s);
      J = mu * vn0 * (1 - cs);
      vn1 = vn0 - J / m1;
      vn2 = J / m2;
      F = Fmax * sn;
      Us = 0.5 * mu * vn0 * vn0 * sn * sn;
      const dtLoc = t - t1;
      const sepN = D - dMax * sn;
      const rx = -nx * sepN + tx * vt1 * dtLoc;
      const rz = -nz * sepN + tz * vt1 * dtLoc;
      x1 = xcm + (m2 / Mtot) * rx; z1 = zcm + (m2 / Mtot) * rz;
      x2 = xcm - (m1 / Mtot) * rx; z2 = zcm - (m1 / Mtot) * rz;
      crush = (1 - e * 0.65) * sn;
    } else if (e > 0.001 && t <= t2) {
      const r = (t - (t1 + tc)) / tc;
      const sn = Math.sin((Math.PI / 2) * r), cs = Math.cos((Math.PI / 2) * r);
      J = mu * vn0 * (1 + e * sn);
      vn1 = vn0 - J / m1;
      vn2 = J / m2;
      F = e * Fmax * cs;
      Us = 0.5 * mu * (e * vn0) ** 2 * cs * cs;
      const dtLoc = t - t1;
      const sepN = D - dMax * (1 - e + e * cs);
      const rx = -nx * sepN + tx * vt1 * dtLoc;
      const rz = -nz * sepN + tz * vt1 * dtLoc;
      x1 = xcm + (m2 / Mtot) * rx; z1 = zcm + (m2 / Mtot) * rz;
      x2 = xcm - (m1 / Mtot) * rx; z2 = zcm - (m1 / Mtot) * rz;
      crush = (1 - e * 0.65) * (1 - 0.2 * e * sn);
    } else {
      J = (1 + e) * mu * vn0;
      vn1 = vn0 - J / m1;
      vn2 = J / m2;
      const vx1f = vn1 * nx + vt1 * tx, vz1f = vn1 * nz + vt1 * tz;
      const vx2f = vn2 * nx, vz2f = vn2 * nz;
      const sepEnd = D - dMax * (1 - e);
      const dtContactActual = t2 - t1;
      const rxEnd = -nx * sepEnd + tx * vt1 * dtContactActual;
      const rzEnd = -nz * sepEnd + tz * vt1 * dtContactActual;
      const xcm_t2 = xcm_t1 + vxcm * dtContactActual;
      const x1_t2 = xcm_t2 + (m2 / Mtot) * rxEnd, z1_t2 = zcm + (m2 / Mtot) * rzEnd;
      const x2_t2 = xcm_t2 - (m1 / Mtot) * rxEnd, z2_t2 = zcm - (m1 / Mtot) * rzEnd;
      const dtAfter = t - t2;
      x1 = x1_t2 + vx1f * dtAfter; z1 = z1_t2 + vz1f * dtAfter;
      x2 = x2_t2 + vx2f * dtAfter; z2 = z2_t2 + vz2f * dtAfter;
      crush = Math.max(0.18, 1 - e);
    }

    x1 = clamp(x1, -3.55, 3.55); z1 = clamp(z1, -1.95, 1.95);
    x2 = clamp(x2, -3.55, 3.55); z2 = clamp(z2, -1.95, 1.95);

    const vx1 = vn1 * nx + vt1 * tx, vz1 = vn1 * nz + vt1 * tz;
    const vx2 = vn2 * nx, vz2 = vn2 * nz;
    const Jtot = (1 + e) * mu * vn0;
    const vx1f = (vn0 - Jtot / m1) * nx + vt1 * tx, vz1f = (vn0 - Jtot / m1) * nz + vt1 * tz;
    const vx2f = (Jtot / m2) * nx, vz2f = (Jtot / m2) * nz;
    const ang1 = Math.atan2(-vz1f, vx1f) / D2R;
    const ang2 = Math.atan2(-vz2f, vx2f) / D2R;
    const openAngle = Math.abs(ang1 - ang2);
    const K1 = 0.5 * m1 * (vx1 * vx1 + vz1 * vz1);
    const K2 = 0.5 * m2 * (vx2 * vx2 + vz2 * vz2);
    const Eth = Math.max(0, Ki - K1 - K2 - Us);

    return {
      sec, t, T, t1, tPeak: t1 + tc, t2, dtContact, Fmax,
      x1, z1, x2, z2, vx1, vz1, vx2, vz2,
      vx1f, vz1f, vx2f, vz2f, x1_t1, z1_t1, x1_start, x2_0, nx, nz, b, R,
      p1: m1 * Math.hypot(vx1, vz1), p2: m2 * Math.hypot(vx2, vz2),
      px1: m1 * vx1, pz1: m1 * vz1, px2: m2 * vx2, pz2: m2 * vz2,
      pTot: m1 * v1i, vcm: vxcm, xcm: clamp(xcm, -3.5, 3.5), zcm,
      ang1, ang2, openAngle, spinAng: 0,
      crush: deformOn ? crush : 0, breakTau: deformOn ? Math.max(0, t - (t1 + 0.25 * tc)) : 0,
      locked: false,
      F, J, Jtot, K1, K2, Us, Eth, Ki, Kf: Ki - (1 - e * e) * 0.5 * mu * vn0 * vn0,
    };
  }

  // ==========================================================
  // SECTION 4: BALLISTIC PENDULUM (EMBED STICK vs BOUNCING SLUG FRQ!)
  // ==========================================================
  const { m, M, v0, L } = P;
  const pendStick = state.mech?.pendStick !== undefined ? state.mech.pendStick : true;
  const ePend = pendStick ? 0.0 : 0.78;
  const Mtot = m + M;
  const Jtot = (1 + ePend) * ((m * M) / Mtot) * v0;
  const Vafter = Jtot / M;
  const vBulAfter = v0 - Jtot / m;
  const swingMass = pendStick ? Mtot : M;

  const Ki = 0.5 * m * v0 * v0;
  const KblkAfter = 0.5 * swingMass * Vafter * Vafter;
  const KbulAfter = pendStick ? 0 : 0.5 * m * vBulAfter * vBulAfter;
  const Kafter = KblkAfter + KbulAfter;
  const Elost = Math.max(0, Ki - Kafter);

  const hMaxRaw = (Vafter * Vafter) / (2 * G_ACC);
  const ratio = Math.min(0.95, hMaxRaw / L);
  const thetaMax = Math.acos(1 - ratio);
  const hMax = L * (1 - Math.cos(thetaMax));
  const omega = Math.sqrt(G_ACC / L);

  const t1 = 0.52;
  const dtEmbed = 0.16;
  const t2 = t1 + dtEmbed;
  const Fmax = (Math.PI / 2) * (Jtot / dtEmbed);

  const muzzleX = -1.52;
  const contactX = -0.40;
  const vVis = (contactX - muzzleX) / t1;
  let bx, by, ang = 0, witnessAng = 0, pBullet, pBlock, F = 0, J = 0, K1 = 0, K2 = 0, Ug = 0, Eth = 0;

  if (t <= t1) {
    bx = muzzleX + vVis * t;
    by = 0;
    pBullet = m * v0;
    pBlock = 0;
    K1 = Ki;
  } else if (t <= t2) {
    const s = (t - t1) / dtEmbed;
    const progress = 0.5 * (1 - Math.cos(Math.PI * s));
    F = Fmax * Math.sin(Math.PI * s);
    J = Jtot * progress;
    const vBul = v0 - J / m;
    const vBlk = J / M;
    pBullet = m * vBul;
    pBlock = M * vBlk;
    bx = pendStick ? (contactX + 0.38 * Math.sin((Math.PI / 2) * s)) : (contactX - 0.08 * Math.sin(Math.PI * s));
    by = 0;
    K1 = 0.5 * m * vBul * vBul;
    K2 = 0.5 * M * vBlk * vBlk;
    Eth = Math.max(0, Ki - K1 - K2);
  } else {
    const ts = t - t2;
    const swingPhase = Math.min(Math.PI, omega * ts);
    ang = thetaMax * Math.sin(swingPhase);
    witnessAng = swingPhase >= Math.PI / 2 ? thetaMax : ang;
    const vTang = Vafter * Math.cos(swingPhase);
    const hNow = L * (1 - Math.cos(ang));
    Ug = KblkAfter * Math.sin(swingPhase) ** 2;
    const KswingNow = KblkAfter - Ug;
    const vxNow = vTang * Math.cos(ang);
    if (pendStick) {
      K1 = (m / Mtot) * KswingNow;
      K2 = (M / Mtot) * KswingNow;
      pBullet = m * vxNow;
      pBlock = M * vxNow;
      bx = L * Math.sin(ang);
      by = hNow;
    } else {
      // Bounced slug arcs backward and settles on the bench baseplate!
      K1 = KbulAfter;
      K2 = KswingNow;
      pBullet = m * vBulAfter;
      pBlock = M * vxNow;
      const vxVis = clamp(vBulAfter * 0.14, -1.65, 1.4);
      const yFloorBul = -0.228;
      const tHit = Math.sqrt((2 * Math.abs(yFloorBul)) / 2.6);
      if (ts <= tHit) {
        bx = clamp(contactX + vxVis * ts, -2.2, 2.5);
        by = -0.5 * 2.6 * ts * ts;
      } else {
        const dtB = ts - tHit;
        const vyB = 2.6 * tHit * 0.28;
        const tBounceEnd = (2 * vyB) / 2.6;
        if (dtB <= tBounceEnd) {
          bx = clamp(contactX + vxVis * (tHit + dtB * 0.65), -2.2, 2.5);
          by = yFloorBul + vyB * dtB - 0.5 * 2.6 * dtB * dtB;
        } else {
          const skid = Math.min(0.12, (dtB - tBounceEnd) * 0.25);
          bx = clamp(contactX + vxVis * (tHit + tBounceEnd * 0.65 + skid), -2.2, 2.5);
          by = yFloorBul;
        }
      }
    }
    Eth = Elost;
  }

  const xcm = L * Math.sin(ang);
  return {
    sec, t, T, t1, tPeak: t1 + dtEmbed * 0.5, t2, dtContact: dtEmbed, Fmax,
    bx, by, ang, witnessAng, thetaMax, hMax, L, Vafter, pendStick,
    crush: deformOn && t > t1 ? Math.min(1, (t - t1) / dtEmbed) : 0,
    breakTau: deformOn ? Math.max(0, t - (t1 + 0.03)) : 0,
    locked: pendStick && t >= t1 + dtEmbed * 0.6,
    p1: pBullet, p2: pBlock, pTot: pBullet + pBlock,
    vcm: (pBullet + pBlock) / Mtot, xcm,
    F, J: t > t2 ? Jtot : J, Jtot,
    K1, K2, Us: Ug, Eth, Ki, Kf: Kafter,
    tApex: Math.min(T, t2 + (Math.PI / 2) / omega),
  };
}

// ---------- 3. mechanism export ----------
export default {
  id: 'momentum-lab',
  labMode: true,
  sections: SECTIONS,
  meta: {
    pageTitle: 'How Momentum & Collisions Work · AP Physics 1 & C by Mr. F',
    fig: 'Fig. 04',
    caption: 'AP Physics 1 & C · Impulse, Momentum & Collisions · by Mr. F',
    title: 'How <em>momentum</em> survives every crash <span style="font:600 11px/1 var(--mono);color:var(--ink-3);letter-spacing:.04em;white-space:nowrap;">by Mr. F</span>',
    lede: 'Five interactive 3D experiments: scrub millisecond by millisecond into the contact window, toggle crumple fracture or sticking, and inspect impulse and energy.',
    titleBlock: { title: 'Momentum & Impulse', dwg: 'AP-MECH-004' },
    alt: 'Interactive 3D AP Physics momentum and collisions laboratory',
    layout: 'sheet',
  },
  cycle: 100,
  start: 0,
  initialSection: 1,
  speeds: [20, 5, 1],
  speed: 5,

  phases: [
    {
      name: 'Impulse & Bumper', nick: 'J = Δp', list: 'Impulse', short: 'IMPULSE', color: HUES.blue,
      text: 'A cart strikes an instrumented spring bumper. Raising stiffness k spikes peak force F_max and shrinks contact time Δt, yet the shaded impulse area ∫F(t)dt equals the exact same Δp.',
    },
    {
      name: '1D Collisions', nick: 'elastic -> stick', list: '1D Crash', short: '1D CRASH', color: HUES.red,
      text: 'Two carts collide on a precision 12 m track. Toggle Deform / Break to see crumple zones crush and parts shear off, or Stick Together to lock couplers at constant v_cm.',
    },
    {
      name: 'Recoil & Explosion', nick: 'p_sys = const', list: 'Explosion', short: 'EXPLODE', color: HUES.ochre,
      text: 'Releasing a cocked spring plunger fires two carts apart with equal and opposite impulses. Toggle Stick Together to engage an internal arrestor cable and watch both carts stop back at v_cm!',
    },
    {
      name: '2D Glancing Pucks', nick: 'vector p', list: '2D Pucks', short: '2D PUCKS', color: HUES.blue,
      text: 'Drag Puck 1 up or down on the air table to set impact offset b. Toggle Stick Together on an off-center shot to see the locked pair spin while their COM glides straight!',
    },
    {
      name: 'Ballistic Pendulum', nick: 'embed vs bounce FRQ', list: 'Pendulum', short: 'PENDULUM', color: HUES.grey,
      text: 'Stage 1: momentum is conserved during impact. Stage 2: mechanical energy sets h_max. Toggle Stick Together OFF to compare a bouncing rubber slug against an embedding slug!',
    },
  ],
  instances: { count: 1, label: 'Experiment', short: 'Lab', offset: [0] },
  driver: { inputLabel: 'Time', input: 0.5, start: 1, target: () => 1, degPerSec: () => 40 },

  layers: [
    { key: 'pVec', label: 'Momentum (p)', on: true },
    { key: 'vVec', label: 'Velocity (v)', on: false },
    { key: 'fVec', label: '3rd-Law Force (F)', on: true },
    { key: 'com', label: 'Center of Mass', on: true },
    { key: 'comFrame', label: 'COM Frame', on: false },
    { key: 'calc', label: 'AP C Calculus', on: false },
  ],

  view: {
    target: [0, 0.24, 0],
    dir: [0.35, 2.35, 6.2],
    radius: 3.1,
    minDist: 4,
    maxDist: 38,
    box: [[-2.7, -0.55, -1.3], [2.7, 1.85, 1.3]],
  },
  compactCallouts: [1, 2, 3, 4],

  totalTime: (s) => SECTIONS[s.section ?? 0].totalT,
  sectionRadius: (s) => ([3.0, 3.15, 3.15, 3.05, 2.75][s.section ?? 0]),
  sectionSpan: (s) => ([
    [3.55, 1.55],
    [3.70, 1.62],
    [3.70, 1.62],
    [3.45, 1.72],
    [2.75, 1.48],
  ][s.section ?? 0]),
  sectionBox: (s) => ([
    [[-2.5, -0.55, -1.1], [2.4, 1.75, 1.1]],
    [[-2.6, -0.55, -1.1], [2.6, 1.80, 1.1]],
    [[-2.6, -0.55, -1.1], [2.6, 1.80, 1.1]],
    [[-2.9, -0.35, -1.85], [2.9, 1.35, 1.85]],
    [[-2.0, -0.45, -0.8], [2.2, 2.05, 0.8]],
  ][s.section ?? 0]),

  peakTheta: (s) => {
    const ph = evalPhysics(s.section ?? 0, 0, s);
    return (ph.tPeak / ph.T) * 100;
  },
  afterTheta: (s) => {
    const ph = evalPhysics(s.section ?? 0, 0, s);
    if (s.section === 4) return (ph.tApex / ph.T) * 100;
    return Math.min(92, ((ph.t2 + 0.35) / ph.T) * 100);
  },

  timelineStages(state) {
    const sec = state.section ?? 0;
    const ph = evalPhysics(sec, state.theta, state);
    const u1 = (ph.t1 / ph.T) * 100;
    const u2 = Math.min(96, (ph.t2 / ph.T) * 100);
    if (sec === 4) {
      return [
        { label: '1. FLIGHT', from: 0, to: u1, color: HUES.blue },
        { label: ph.pendStick ? '2. EMBED (p ONLY)' : '2. BOUNCE Δt', from: u1, to: u2, color: HUES.red },
        { label: '3. SWING (E_MECH ONLY)', from: u2, to: 100, color: HUES.ochre },
      ];
    }
    if (sec === 2) {
      return [
        { label: 'LATCHED', from: 0, to: u1, color: HUES.grey },
        { label: 'SPRING PUSH Δt', from: u1, to: u2, color: HUES.red },
        { label: state.layers?.stick ? 'RECOIL -> TETHER LOCK' : 'FREE RECOIL', from: u2, to: 100, color: HUES.blue },
      ];
    }
    return [
      { label: 'BEFORE', from: 0, to: u1, color: HUES.blue },
      { label: `CONTACT Δt (${(ph.dtContact * 1000).toFixed(0)} ms)`, from: u1, to: u2, color: HUES.red },
      { label: ph.locked ? 'LOCKED / STUCK' : 'AFTER', from: u2, to: 100, color: HUES.ochre },
    ];
  },

  timelineStatus(state) {
    const sec = state.section ?? 0;
    const ph = evalPhysics(sec, state.theta, state);
    if (sec === 4) {
      const modeTxt = ph.pendStick ? 'Stick/Embed mode' : 'Bounce/Rebound mode (greater J -> higher swing!)';
      const stage = ph.t <= ph.t1 ? `Stage 1: Flight (${modeTxt})`
        : ph.t <= ph.t2 ? `Stage 2: Impact (${modeTxt})`
        : `Stage 3: Swing -> h_max = ${(ph.hMax * 100).toFixed(1)} cm (${modeTxt})`;
      return `t = ${ph.t.toFixed(2)} s · ${stage}`;
    }
    if (sec === 3) {
      const extra = ph.locked ? 'Locked pair spinning about straight-line COM!' : `${ph.openAngle.toFixed(1)} deg separation`;
      return `t = ${ph.t.toFixed(2)} s · Drag Puck 1 vertically to aim offset b (${extra}).`;
    }
    const inContact = ph.t > ph.t1 && ph.t < ph.t2;
    return `t = ${ph.t.toFixed(2)} s · ${inContact ? `IN CONTACT: F = ${ph.F.toFixed(1)} N, Impulse J(t) = ${ph.J.toFixed(2)} N·s` : `Total momentum p_sys = ${ph.pTot >= 0 ? '+' : ''}${ph.pTot.toFixed(2)} kg·m/s (conserved)`}`;
  },

  // ---------- 4. 3-mode scientific graph renderer ----------
  drawCustomPlot(ctx, W, H, state) {
    ctx.clearRect(0, 0, W, H);
    const sec = state.section ?? 0;
    const mode = state.plotMode || 'force';
    const cur = evalPhysics(sec, state.theta, state);
    const padL = 62, padR = 16, padT = 22, padB = 38;
    const pw = W - padL - padR, ph = H - padT - padB;

    ctx.font = '500 17px Geist Mono';

    if (mode === 'force') {
      const yMax = Math.max(20, cur.Fmax * 1.18);
      const win0 = Math.max(0, cur.t1 - 0.12);
      const win1 = Math.min(cur.T, cur.t2 + 0.18);
      const X = (t) => padL + pw * clamp01((t - win0) / Math.max(0.1, win1 - win0));
      const Y = (f) => padT + ph * (1 - clamp01(f / yMax));

      ctx.strokeStyle = 'rgba(22,27,38,.12)'; ctx.lineWidth = 1;
      for (let k = 0; k <= 3; k++) {
        const y = padT + (ph * k) / 3;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }

      if (cur.t > cur.t1) {
        const tEnd = Math.min(cur.t, cur.t2);
        ctx.fillStyle = 'rgba(229, 72, 47, 0.22)';
        ctx.beginPath();
        ctx.moveTo(X(cur.t1), Y(0));
        const N = 60;
        for (let k = 0; k <= N; k++) {
          const tk = cur.t1 + ((tEnd - cur.t1) * k) / N;
          const pk = evalPhysics(sec, (tk / cur.T) * 100, state);
          ctx.lineTo(X(tk), Y(pk.F));
        }
        ctx.lineTo(X(tEnd), Y(0));
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = HUES.red; ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let k = 0; k <= 100; k++) {
        const tk = win0 + ((win1 - win0) * k) / 100;
        const pk = evalPhysics(sec, (tk / cur.T) * 100, state);
        const x = X(tk), y = Y(pk.F);
        k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(W - padR, padT + ph); ctx.stroke();

      ctx.fillStyle = 'rgba(22,27,38,.65)';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(yMax)}`, padL - 7, padT + 8);
      ctx.fillText('0', padL - 7, padT + ph + 4);
      ctx.save(); ctx.translate(18, padT + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('F (N)', 0, 0); ctx.restore();

      ctx.textAlign = 'left'; ctx.fillText(`${win0.toFixed(2)}s`, padL, H - 10);
      ctx.textAlign = 'right'; ctx.fillText(`${win1.toFixed(2)}s`, W - padR, H - 10);
      ctx.textAlign = 'center';
      ctx.fillStyle = HUES.red;
      ctx.fillText(
        state.layers.calc
          ? `∫F(t)dt = ${cur.J.toFixed(2)} N·s (F_max = ${cur.Fmax.toFixed(0)} N)`
          : `Area J = ${cur.J.toFixed(2)} N·s`,
        padL + pw * 0.52,
        padT + 15
      );

      const dx = X(cur.t), dy = Y(cur.F);
      ctx.fillStyle = PAPER_HEX; ctx.strokeStyle = INK_HEX; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(dx, dy, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }

    if (mode === 'momentum') {
      let maxAbs = 2;
      const samples = [];
      for (let k = 0; k <= 80; k++) {
        const pk = evalPhysics(sec, (k / 80) * 100, state);
        const p1 = sec === 3 ? pk.px1 : pk.p1;
        const p2 = sec === 3 ? pk.px2 : pk.p2;
        const pt = p1 + p2;
        maxAbs = Math.max(maxAbs, Math.abs(p1), Math.abs(p2), Math.abs(pt));
        samples.push({ u: k / 80, p1, p2, pt });
      }
      maxAbs *= 1.34;
      const X = (u) => padL + pw * u;
      const Y = (p) => padT + ph * (0.5 - 0.5 * (p / maxAbs));

      ctx.strokeStyle = 'rgba(22,27,38,.28)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke();

      ctx.save();
      ctx.setLineDash([8, 5]);
      ctx.strokeStyle = INK_HEX; ctx.lineWidth = 3;
      ctx.beginPath();
      samples.forEach((s, k) => (k === 0 ? ctx.moveTo(X(s.u), Y(s.pt)) : ctx.lineTo(X(s.u), Y(s.pt))));
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = HUES.blue; ctx.lineWidth = 2.8;
      ctx.beginPath();
      samples.forEach((s, k) => (k === 0 ? ctx.moveTo(X(s.u), Y(s.p1)) : ctx.lineTo(X(s.u), Y(s.p1))));
      ctx.stroke();

      if (sec !== 0) {
        ctx.strokeStyle = HUES.red; ctx.lineWidth = 2.8;
        ctx.beginPath();
        samples.forEach((s, k) => (k === 0 ? ctx.moveTo(X(s.u), Y(s.p2)) : ctx.lineTo(X(s.u), Y(s.p2))));
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(W - padR, padT + ph); ctx.stroke();
      ctx.fillStyle = 'rgba(22,27,38,.65)';
      ctx.textAlign = 'right';
      ctx.fillText(`+${maxAbs.toFixed(0)}`, padL - 6, padT + 8);
      ctx.fillText('0', padL - 6, Y(0) + 5);
      ctx.fillText(`-${maxAbs.toFixed(0)}`, padL - 6, padT + ph + 2);

      const uNow = clamp01(state.theta / 100);
      ctx.strokeStyle = 'rgba(22,27,38,.4)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(uNow), padT); ctx.lineTo(X(uNow), padT + ph); ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = HUES.blue; ctx.fillText('p1', padL + 8, padT + 14);
      if (sec !== 0) { ctx.fillStyle = HUES.red; ctx.fillText('p2', padL + 48, padT + 14); }
      ctx.fillStyle = INK_HEX; ctx.fillText('p_sys (dashed)', padL + (sec !== 0 ? 92 : 48), padT + 14);
      ctx.fillStyle = 'rgba(22,27,38,.55)';
      ctx.textAlign = 'center'; ctx.fillText(sec === 3 ? 'x-momentum vs time' : 'momentum (kg·m/s) vs time', padL + pw / 2, H - 10);
      return;
    }

    const Emax = Math.max(1, cur.Ki, cur.Kf) * 1.15;
    const bars = [
      { label: sec === 4 ? 'K_proj' : 'K1', val: cur.K1, col: HUES.blue },
      { label: sec === 4 ? 'K_blk' : 'K2', val: cur.K2, col: HUES.ochre },
      { label: sec === 4 ? 'U_grav' : 'U_spr', val: cur.Us, col: '#0b8770' },
      { label: 'E_therm', val: cur.Eth, col: HUES.red },
    ];
    ctx.strokeStyle = 'rgba(22,27,38,.14)'; ctx.lineWidth = 1;
    for (let k = 0; k <= 3; k++) {
      const y = padT + (ph * k) / 3;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }
    const bw = (pw - 48) / 4;
    bars.forEach((b, i) => {
      const bx = padL + 10 + i * (bw + 10);
      const bh = clamp01(b.val / Emax) * ph;
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, padT + ph - bh, bw, bh);
      ctx.strokeStyle = INK_HEX; ctx.lineWidth = 1.4;
      ctx.strokeRect(bx, padT + ph - bh, bw, bh);
      ctx.fillStyle = INK_HEX; ctx.textAlign = 'center';
      ctx.fillText(b.val >= 10 ? `${Math.round(b.val)}J` : `${b.val.toFixed(1)}J`, bx + bw / 2, Math.max(padT + 14, padT + ph - bh - 6));
      ctx.fillStyle = 'rgba(22,27,38,.7)';
      ctx.fillText(b.label, bx + bw / 2, H - 10);
    });
    ctx.strokeStyle = 'rgba(22,27,38,.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(W - padR, padT + ph); ctx.stroke();
    ctx.fillStyle = 'rgba(22,27,38,.65)'; ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(Emax)}J`, padL - 6, padT + 8);
    ctx.fillText('0', padL - 6, padT + ph + 4);
  },

  // ---------- 5. build all five 3D apparatuses ----------
  build(kit, api) {
    const { state } = api;
    const { THREE, part, ghost, toon, M, lineMat, markLine, springGeometry, renderer, scene, camera, INK } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const canvas = renderer.domElement;
    const vtagBox = document.getElementById('vtags');

    state.mech.topView = false;
    state.mech.pendStick = true;
    state.layers.deform = false;
    state.layers.stick = false;
    const savedE = [1.0, 1.0, 1.0, 1.0, 0.0];
    const savedDeformE = [1.0, 1.0, 1.0, 1.0, 0.0];

    const UP = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();
    const tmpPos = new THREE.Vector3();

    const matBlue = toon('#3b82e0');
    const matRed = toon('#e5482f');
    const matOchre = toon('#e09b1b');
    const matTeal = toon('#12947c');
    const matWood = toon('#e2c9a6');
    const matCrumple = toon('#deb870');
    const crumpleCool = new THREE.Color('#deb870');
    const crumpleHot = new THREE.Color('#e5482f');
    const woodWarmColor = new THREE.Color('#e2c9a6');
    const woodHotColor = new THREE.Color('#e55338');

    // Helper: 3D Vector Arrow
    function makeVectorArrow(hex, radius = 0.032, headR = 0.082, headH = 0.23) {
      const m = toon(hex);
      const g = new THREE.Group();
      const shaft = part(new THREE.CylinderGeometry(radius, radius, 1, 14).translate(0, 0.5, 0), m, { edges: false });
      const head = part(new THREE.ConeGeometry(headR, headH, 16).translate(0, headH * 0.5, 0), m, { edges: 35 });
      g.add(shaft, head);
      return {
        group: g,
        set(origin, dx, dy, dz, lenScale = 1) {
          const mag = Math.hypot(dx, dy, dz) * lenScale;
          if (mag < 0.04) { g.visible = false; return; }
          g.visible = true;
          const len = Math.min(2.4, 0.14 + mag);
          tmpDir.set(dx, dy, dz).normalize();
          g.position.copy(origin);
          g.quaternion.setFromUnitVectors(UP, tmpDir);
          shaft.scale.y = len;
          head.position.y = len;
        },
        tip(out) {
          if (!g.visible) return out.copy(g.position);
          tmpDir.set(0, 1, 0).applyQuaternion(g.quaternion);
          return out.copy(g.position).addScaledVector(tmpDir, shaft.scale.y + headH);
        },
      };
    }

    // Helper: Deterministic Closed-Form 3D Fracture / Breaking Parts Burst (grounded with 1-bounce)!
    function makeShardBurst(parent, count, bounds, palette) {
      const shardDefs = [
        { geo: new THREE.BoxGeometry(0.14, 0.032, 0.10), halfH: 0.016, pin: false },
        { geo: new THREE.BoxGeometry(0.11, 0.044, 0.075), halfH: 0.022, pin: false },
        { geo: new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), halfH: 0.022, pin: true },
        { geo: new THREE.BoxGeometry(0.09, 0.036, 0.09), halfH: 0.018, pin: false },
      ];
      const clampReflect = (val, lo, hi) => {
        if (val < lo) return lo + Math.min(0.18, (lo - val) * 0.35);
        if (val > hi) return hi - Math.min(0.18, (val - hi) * 0.35);
        return val;
      };
      const shards = Array.from({ length: count }, (_, i) => {
        const def = shardDefs[i % shardDefs.length];
        const mesh = part(def.geo, palette[i % palette.length], { edges: 35 });
        mesh.visible = false;
        parent.add(mesh);
        const az = ((i / count) * Math.PI * 2) + (i % 2 ? 0.28 : -0.19);
        const spd = 0.72 + (i % 4) * 0.26;
        return {
          mesh,
          halfH: def.halfH,
          pin: def.pin,
          ux: Math.cos(az) * spd * 0.92,
          uy: 1.15 + (i % 3) * 0.42,
          uz: Math.sin(az) * spd * 0.38,
          wx: (i % 2 ? 1 : -1) * (4.8 + i * 0.6),
          wy: (i % 3 - 1) * 5.2,
          wz: (i % 2 ? -1 : 1) * (4.2 + i * 0.5),
          yaw: az + i * 0.7,
        };
      });

      return {
        update(tau, ox, oy, oz, biasX = 0) {
          shards.forEach((sh) => {
            if (tau <= 0) {
              sh.mesh.visible = false;
              return;
            }
            sh.mesh.visible = true;
            const vx = sh.ux + biasX;
            const yRest = bounds.yFloor + sh.halfH;
            const dy0 = Math.max(0.01, oy - yRest);
            const vyImpact = Math.sqrt(sh.uy * sh.uy + 2 * G_ACC * dy0);
            const tLand1 = (sh.uy + vyImpact) / G_ACC;
            const vy1 = 0.28 * vyImpact;
            const tBounce = (2 * vy1) / G_ACC;
            const tLand2 = tLand1 + tBounce;

            if (tau < tLand1) {
              sh.mesh.position.set(
                clampReflect(ox + vx * tau, bounds.xMin, bounds.xMax),
                oy + sh.uy * tau - 0.5 * G_ACC * tau * tau,
                clampReflect(oz + sh.uz * tau, bounds.zMin, bounds.zMax)
              );
              sh.mesh.rotation.set(sh.wx * tau, sh.wy * tau, sh.wz * tau);
            } else if (tau < tLand2) {
              const dt1 = tau - tLand1;
              const tHoriz = tLand1 + dt1 * 0.55;
              sh.mesh.position.set(
                clampReflect(ox + vx * tHoriz, bounds.xMin, bounds.xMax),
                yRest + vy1 * dt1 - 0.5 * G_ACC * dt1 * dt1,
                clampReflect(oz + sh.uz * tHoriz, bounds.zMin, bounds.zMax)
              );
              sh.mesh.rotation.set(
                sh.wx * tLand1 * (1 - dt1 / Math.max(0.01, tBounce)),
                sh.yaw,
                sh.pin ? Math.PI * 0.5 : sh.wz * tLand1 * (1 - dt1 / Math.max(0.01, tBounce))
              );
            } else {
              const skid = Math.min(0.10, (tau - tLand2) * 0.28);
              const tHoriz = tLand1 + tBounce * 0.55 + skid;
              sh.mesh.position.set(
                clampReflect(ox + vx * tHoriz, bounds.xMin, bounds.xMax),
                yRest,
                clampReflect(oz + sh.uz * tHoriz, bounds.zMin, bounds.zMax)
              );
              sh.mesh.rotation.set(0, sh.yaw, sh.pin ? Math.PI * 0.5 : 0);
            }
          });
        },
      };
    }

    // Helper: Strobe Motion Trail Dots
    function makeStrobeDots(parent, count, hex, zLane = 0) {
      const m = toon(hex);
      const geo = new THREE.CylinderGeometry(0.046, 0.046, 0.018, 14);
      const dots = Array.from({ length: count }, () => {
        const d = part(geo, m, { outline: false, edges: 45 });
        d.visible = false;
        parent.add(d);
        return d;
      });
      return {
        update1D(tNow, T, evalX) {
          const dtStep = 0.14;
          dots.forEach((d, idx) => {
            const tk = idx * dtStep;
            if (tk > tNow + 1e-4 || tk > T) { d.visible = false; return; }
            d.visible = true;
            d.position.set(evalX(tk), 0.012, zLane);
          });
        },
        update2D(tNow, T, evalXZ) {
          const dtStep = 0.14;
          dots.forEach((d, idx) => {
            const tk = idx * dtStep;
            if (tk > tNow + 1e-4 || tk > T) { d.visible = false; return; }
            d.visible = true;
            const [x, z] = evalXZ(tk);
            d.position.set(x, 0.012, z);
          });
        },
      };
    }

    // Helper: Precision Machined Dynamics Cart with Real Mesh Crumple Deformation, Axles & Jaw Coupler!
    function makeCart(accentMat, faceDir = 1) {
      const g = new THREE.Group();
      const chassisMat = M.alloy.clone();
      const stripeMat = accentMat.clone();
      const baseAlloyColor = M.alloy.color.clone();
      const heatTint = new THREE.Color('#f0825b');

      const chassisGeo = new THREE.BoxGeometry(1.02, 0.27, 0.66, 14, 4, 6).translate(0, 0.27, 0);
      const stripeGeo = new THREE.BoxGeometry(1.032, 0.085, 0.674, 14, 2, 4).translate(0, 0.275, 0);
      const railLGeo = new THREE.BoxGeometry(0.92, 0.04, 0.04, 12, 1, 1).translate(0, 0.425, -0.28);
      const railRGeo = new THREE.BoxGeometry(0.92, 0.04, 0.04, 12, 1, 1).translate(0, 0.425, 0.28);
      const bumperGeo = new THREE.BoxGeometry(0.055, 0.17, 0.44, 2, 3, 6).translate(faceDir * 0.525, 0.265, 0);

      const chassis = part(chassisGeo, chassisMat, { edges: false, outline: true });
      const stripe = part(stripeGeo, stripeMat, { edges: false, outline: false });
      const railL = part(railLGeo, M.steel, { edges: false, outline: false });
      const railR = part(railRGeo, M.steel, { edges: false, outline: false });
      const bumperMesh = part(bumperGeo, M.dark, { edges: false, outline: true });
      g.add(chassis, stripe, railL, railR, bumperMesh);

      // Standard rigid bumper nose (used when Deform / Break and Stick are OFF)
      const nose = part(new THREE.BoxGeometry(0.06, 0.15, 0.34), M.dark, { outline: false });
      nose.position.set(faceDir * 0.52, 0.265, 0);
      g.add(nose);

      // Live deforming Inkworks box feature edges + front crumple accordion crease lines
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
      for (const y of [0.135, 0.405]) for (const z of [-0.33, 0.33]) pushSegs(edgePts, -0.51, y, z, 0.51, y, z, 14);
      for (const x of [-0.51, 0.51]) for (const z of [-0.33, 0.33]) pushSegs(edgePts, x, 0.135, z, x, 0.405, z, 4);
      for (const x of [-0.51, 0.51]) for (const y of [0.135, 0.405]) pushSegs(edgePts, x, y, -0.33, x, y, 0.33, 6);
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
      const edgeBase = new Float32Array(edgePts);
      const edgeLine = new THREE.LineSegments(edgeGeo, lineMat);
      g.add(edgeLine);

      const creasePts = [];
      for (const u of [0.38, 0.65, 0.88]) {
        const cx = faceDir * (-0.08 + u * 0.59);
        pushSegs(creasePts, cx, 0.405, -0.33, cx, 0.405, 0.33, 6);
        pushSegs(creasePts, cx, 0.135, -0.33, cx, 0.405, -0.33, 4);
        pushSegs(creasePts, cx, 0.135, 0.33, cx, 0.405, 0.33, 4);
      }
      const creaseGeo = new THREE.BufferGeometry();
      creaseGeo.setAttribute('position', new THREE.Float32BufferAttribute(creasePts, 3));
      const creaseBase = new Float32Array(creasePts);
      const creaseLine = new THREE.LineSegments(creaseGeo, lineMat);
      creaseLine.visible = false;
      g.add(creaseLine);

      const deformTargets = [chassisGeo, stripeGeo, railLGeo, railRGeo, bumperGeo].map((geo) => ({
        geo,
        base: new Float32Array(geo.attributes.position.array),
        recomputeNormals: true,
      }));
      deformTargets.push(
        { geo: edgeGeo, base: edgeBase, recomputeNormals: false },
        { geo: creaseGeo, base: creaseBase, recomputeNormals: false }
      );

      function deformCartPt(x, y, z, c, out, idx) {
        if (c <= 0.001) {
          out[idx] = x; out[idx + 1] = y; out[idx + 2] = z;
          return;
        }
        const u = clamp01((faceDir * x + 0.08) / 0.59);
        if (u <= 0) {
          out[idx] = x; out[idx + 1] = y; out[idx + 2] = z;
          return;
        }
        const zFrac = Math.min(1, Math.abs(z) / 0.33);
        const yNorm = clamp01((y - 0.135) / 0.27);
        const axial = 0.24 * c * (u * u * (0.45 + 0.55 * u)) * (1 + 0.16 * (1 - zFrac * zFrac));
        const wave = Math.sin(u * Math.PI);
        const pleat = Math.sin(u * Math.PI * 3.0);
        const lift = c * (0.125 * wave * (0.18 + 0.82 * yNorm) + 0.024 * u * yNorm * pleat);
        const sgnZ = z > 0.001 ? 1 : z < -0.001 ? -1 : 0;
        const bulge = sgnZ * c * (0.095 * wave * (0.55 + 0.45 * zFrac) + 0.022 * Math.sin(u * Math.PI * 4.0) * u);
        out[idx] = x - faceDir * axial;
        out[idx + 1] = Math.max(0.135, y + lift);
        out[idx + 2] = z + bulge;
      }

      // Breakaway flush corner fender guards (visible when Deform / Break is ON before fracture)
      const breakTabs = new THREE.Group();
      for (const bz of [-0.352, 0.352]) {
        const wing = part(new THREE.BoxGeometry(0.18, 0.11, 0.042), accentMat);
        wing.position.set(faceDir * 0.42, 0.275, bz);
        breakTabs.add(wing);
      }
      g.add(breakTabs);

      // Mechanical Interlocking Jaw Coupler (visible when Stick Together is ON!)
      const jawGroup = new THREE.Group();
      jawGroup.position.set(faceDir * 0.53, 0.26, 0);
      const jawBase = part(new THREE.BoxGeometry(0.09, 0.14, 0.24), M.copper);
      jawGroup.add(jawBase);
      const jawHook = part(new THREE.BoxGeometry(0.22, 0.05, 0.14).translate(faceDir * 0.09, 0, 0), M.dark);
      jawHook.position.y = 0.07;
      jawGroup.add(jawHook);
      g.add(jawGroup);

      // Flush stacked mass plates seated directly on the rear/mid deck (0.405 + halfH 0.045 = 0.450)
      const weights = [0, 1, 2].map((k) => {
        const w = part(new THREE.BoxGeometry(0.64, 0.09, 0.46), M.steel);
        w.position.set(-faceDir * 0.06, 0.450 + k * 0.090, 0);
        g.add(w);
        return w;
      });

      // Solid wheel axles, chassis hanger blocks & rolling wheels seated on y = 0 track
      const axleAssemblies = [];
      const wGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.065, 24).rotateX(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.072, 16).rotateX(Math.PI / 2);
      const axleShaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.72, 12).rotateX(Math.PI / 2);
      const hangerGeo = new THREE.BoxGeometry(0.11, 0.07, 0.08);
      for (const wx of [-0.32, 0.32]) {
        const ag = new THREE.Group();
        ag.position.x = wx;
        const shaft = part(axleShaftGeo, M.steel, { outline: false });
        shaft.position.y = 0.135;
        ag.add(shaft);
        for (const hz of [-0.24, 0.24]) {
          const hanger = part(hangerGeo, M.dark, { outline: false });
          hanger.position.set(0, 0.15, hz);
          ag.add(hanger);
        }
        const pairWheels = [];
        for (const wz of [-0.34, 0.34]) {
          const wg = new THREE.Group();
          wg.position.set(0, 0.135, wz);
          wg.add(part(wGeo, M.rubber));
          wg.add(part(hubGeo, M.valve, { outline: false }));
          const mk1 = markLine(0.10, 0.02);
          mk1.position.z = wz > 0 ? 0.038 : -0.038;
          const mk2 = markLine(0.08, -0.10, 0x161b26);
          mk2.position.z = wz > 0 ? 0.038 : -0.038;
          wg.add(mk1, mk2);
          ag.add(wg);
          pairWheels.push({ wg, wz });
        }
        g.add(ag);
        axleAssemblies.push({ ag, wx, isFront: wx * faceDir > 0, pairWheels });
      }

      let lastCrush = -1;
      return {
        group: g,
        setPose(x, mass, { sticky = false, locked = false, deform = false, crush = 0, broken = false } = {}) {
          g.position.x = x;
          const c = deform ? clamp01(crush) : 0;

          if (Math.abs(c - lastCrush) > 0.004) {
            lastCrush = c;
            for (const t of deformTargets) {
              const arr = t.geo.attributes.position.array;
              const base = t.base;
              for (let k = 0; k < base.length; k += 3) {
                deformCartPt(base[k], base[k + 1], base[k + 2], c, arr, k);
              }
              t.geo.attributes.position.needsUpdate = true;
              if (t.recomputeNormals) t.geo.computeVertexNormals();
            }
          }

          chassisMat.color.copy(baseAlloyColor).lerp(heatTint, c * 0.24);
          creaseLine.visible = deform && c > 0.06;

          axleAssemblies.forEach((a) => {
            a.ag.position.x = a.wx - (a.isFront ? faceDir * 0.07 * c : 0);
            a.pairWheels.forEach(({ wg, wz }) => {
              wg.rotation.z = -x / 0.135;
              wg.rotation.x = a.isFront ? (wz > 0 ? 1 : -1) * 0.14 * c : 0;
            });
          });

          weights[0].visible = mass >= 1.6;
          weights[1].visible = mass >= 2.8;
          weights[2].visible = mass >= 4.0;

          nose.visible = !deform && !sticky;
          bumperMesh.visible = deform && !sticky;
          breakTabs.visible = deform && !broken;

          jawGroup.visible = sticky;
          if (sticky) {
            jawGroup.position.x = faceDir * (0.53 - 0.22 * c);
            jawHook.rotation.z = locked ? 0 : faceDir * 0.48;
          }
        },
      };
    }

    // Helper: Heavy-Duty Extruded Aluminum Laboratory Dynamics Track with Pedestals & Ruler
    function makeTrack(parent, xMin = -6.0, xMax = 6.0, { rightStop = true } = {}) {
      const len = xMax - xMin, mid = 0.5 * (xMin + xMax);
      const tg = new THREE.Group();

      const bed = part(new THREE.BoxGeometry(len, 0.22, 1.06), M.alloy);
      bed.position.set(mid, -0.11, 0);
      tg.add(bed);

      const railGeo = new THREE.BoxGeometry(len, 0.065, 0.085);
      for (const rz of [-0.488, 0.488]) {
        const rail = part(railGeo, M.steel);
        rail.position.set(mid, 0.032, rz);
        tg.add(rail);
      }

      const centerSlot = part(new THREE.BoxGeometry(len - 0.12, 0.012, 0.16), M.dark, { outline: false, edges: false });
      centerSlot.position.set(mid, 0.002, 0);
      const underRib = part(new THREE.BoxGeometry(len - 0.1, 0.08, 0.52), M.steel, { outline: false });
      underRib.position.set(mid, -0.26, 0);
      tg.add(centerSlot, underRib);

      const stopXs = rightStop ? [[xMin + 0.07, 1], [xMax - 0.07, -1]] : [[xMin + 0.07, 1]];
      stopXs.forEach(([sx, dir]) => {
        const brk = part(new THREE.BoxGeometry(0.14, 0.40, 1.08), M.dark);
        brk.position.set(sx, 0.12, 0);
        tg.add(brk);
        for (const bz of [-0.24, 0.24]) {
          const pad = part(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16).rotateZ(Math.PI / 2), M.rubber, { outline: false });
          pad.position.set(sx + dir * 0.10, 0.24, bz);
          tg.add(pad);
        }
      });

      const nLegs = 4;
      for (let i = 0; i < nLegs; i++) {
        const lx = (xMin + 0.85) + ((len - 1.7) * i) / (nLegs - 1);
        const leg = part(new THREE.BoxGeometry(0.18, 0.28, 0.62), M.steel);
        leg.position.set(lx, -0.38, 0);
        const footBar = part(new THREE.BoxGeometry(0.34, 0.055, 1.16), M.dark);
        footBar.position.set(lx, -0.54, 0);
        tg.add(leg, footBar);
        for (const fz of [-0.46, 0.46]) {
          const pad = part(new THREE.CylinderGeometry(0.085, 0.10, 0.05, 16), M.rubber, { outline: false });
          pad.position.set(lx, -0.59, fz);
          tg.add(pad);
        }
      }

      const ticks = [];
      for (let x = Math.ceil(xMin * 4) / 4; x <= xMax - 0.05; x += 0.25) {
        const isMeter = Math.abs(x - Math.round(x)) < 1e-4;
        const isHalf = Math.abs(x * 2 - Math.round(x * 2)) < 1e-4;
        const zIn = isMeter ? 0.18 : isHalf ? 0.28 : 0.36;
        ticks.push(new THREE.Vector3(x, 0.004, 0.44), new THREE.Vector3(x, 0.004, zIn));
        if (isHalf) {
          ticks.push(new THREE.Vector3(x, 0.06, 0.532), new THREE.Vector3(x, isMeter ? -0.16 : -0.06, 0.532));
        }
      }
      tg.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), lineMat));

      if (xMin < 0 && xMax > 0) {
        const zeroDatum = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0.006, -0.44),
            new THREE.Vector3(0, 0.006, 0.44),
          ]),
          new THREE.LineBasicMaterial({ color: HUES.ochre })
        );
        tg.add(zeroDatum);
      }

      parent.add(tg);
      return tg;
    }

    function makeComMarker(parent) {
      const g = new THREE.Group();
      const cone = part(new THREE.ConeGeometry(0.11, 0.22, 16).rotateX(Math.PI), matOchre);
      cone.position.y = 1.28;
      g.add(cone);
      const deckDisc = part(new THREE.CylinderGeometry(0.09, 0.09, 0.016, 18), matOchre, { outline: false });
      deckDisc.position.y = 0.012;
      g.add(deckDisc);
      const stem = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, 1.16, 0)]),
        new THREE.LineDashedMaterial({ color: HUES.ochre, dashSize: 0.08, gapSize: 0.06 })
      );
      stem.computeLineDistances();
      g.add(stem);
      const vcmArrow = makeVectorArrow(HUES.ochre, 0.025, 0.068, 0.19);
      g.add(vcmArrow.group);
      parent.add(g);
      return { group: g, vcmArrow };
    }

    const secGroups = [0, 1, 2, 3, 4].map(() => {
      const g = new THREE.Group();
      root.add(g);
      return g;
    });

    const tags = [];
    function addTag(sec, color, posFn, textFn, showFn = () => true) {
      let el = null;
      if (vtagBox) {
        el = document.createElement('div');
        el.className = 'vtag';
        el.style.color = color;
        vtagBox.appendChild(el);
      }
      tags.push({ sec, el, posFn, textFn, showFn });
    }

    // ==========================================================
    // BUILD SECTION 0: IMPULSE & FORCE PULSE
    // ==========================================================
    const S0 = (() => {
      const g = secGroups[0];
      makeTrack(g, -5.8, 2.65, { rightStop: false });
      const cart = makeCart(matBlue, 1);
      g.add(cart.group);
      const dots1 = makeStrobeDots(g, 16, HUES.blue, 0);
      const shards = makeShardBurst(g, 10, { yFloor: 0.0, xMin: -5.5, xMax: 1.85, zMin: -0.40, zMax: 0.40 }, [matBlue, matCrumple, M.steel, matRed]);

      const wall = part(new THREE.BoxGeometry(0.52, 0.96, 1.06), M.dark);
      wall.position.set(2.22, 0.46, 0);
      g.add(wall);
      for (const gz of [-0.38, 0.38]) {
        const gusset = part(new THREE.BoxGeometry(0.26, 0.56, 0.09), M.steel, { outline: false });
        gusset.position.set(2.48, 0.26, gz);
        g.add(gusset);
      }
      const sensorBlock = part(new THREE.BoxGeometry(0.18, 0.40, 0.52), matRed);
      sensorBlock.position.set(1.90, 0.30, 0);
      g.add(sensorBlock);

      // Coil spring extends -X from sensorBlock (x = 1.81) to pad (x = 1.81 - springLen)
      const spring = new THREE.Mesh(springGeometry(0.105, 8, 0.016).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK }));
      spring.position.set(1.81, 0.30, 0);
      g.add(spring);
      const guideRod = part(new THREE.CylinderGeometry(0.022, 0.022, 1, 12).rotateZ(Math.PI / 2).translate(0.5, 0, 0), M.steel, { outline: false });
      guideRod.position.set(1.45, 0.30, 0);
      g.add(guideRod);
      const pad = part(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24).rotateZ(Math.PI / 2), M.steel);
      pad.position.set(1.425, 0.30, 0);
      g.add(pad);
      const impactFlash = kit.flash(0.001);
      impactFlash.visible = false;
      g.add(impactFlash);

      const p1Arr = makeVectorArrow(HUES.blue);
      const v1Arr = makeVectorArrow('#0b8770', 0.024, 0.064, 0.18);
      const fCartArr = makeVectorArrow(HUES.red, 0.036, 0.092, 0.25);
      const fWallArr = makeVectorArrow(HUES.red, 0.036, 0.092, 0.25);
      g.add(p1Arr.group, v1Arr.group, fCartArr.group, fWallArr.group);

      addTag(0, HUES.blue, (ph) => tmpPos.set(ph.x1 - 0.16, 0.94, 0), (ph) => `p = ${ph.p1 >= 0 ? '+' : ''}${ph.p1.toFixed(1)} N·s`, (_, s) => s.layers.pVec !== false);
      addTag(0, HUES.red, () => tmpPos.set(1.68, 1.28, 0), (ph) => `F = ${ph.F.toFixed(0)} N`, (ph, s) => s.layers.fVec !== false && ph.F > 1);

      return { g, cart, dots1, shards, spring, guideRod, pad, impactFlash, p1Arr, v1Arr, fCartArr, fWallArr };
    })();

    // ==========================================================
    // BUILD SECTION 1: 1D TRACK COLLISIONS
    // ==========================================================
    const S1 = (() => {
      const g = secGroups[1];
      makeTrack(g, -6.0, 6.0);
      const cart1 = makeCart(matBlue, 1);
      const cart2 = makeCart(matRed, -1);
      g.add(cart1.group, cart2.group);
      const dots1 = makeStrobeDots(g, 18, HUES.blue, -0.14);
      const dots2 = makeStrobeDots(g, 18, HUES.red, 0.14);
      const shards = makeShardBurst(g, 10, { yFloor: 0.0, xMin: -5.6, xMax: 5.6, zMin: -0.40, zMax: 0.40 }, [matBlue, matRed, matCrumple, M.steel]);

      // Spring extends +X from Cart 1 front bumper to bumperCap
      const spring = new THREE.Mesh(springGeometry(0.088, 6, 0.014).rotateZ(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK }));
      const bumperCap = part(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 18).rotateZ(Math.PI / 2), M.steel, { outline: false });
      const impactFlash = kit.flash(0.001);
      impactFlash.visible = false;
      g.add(spring, bumperCap, impactFlash);

      const com = makeComMarker(g);
      const p1Arr = makeVectorArrow(HUES.blue);
      const p2Arr = makeVectorArrow(HUES.red);
      const v1Arr = makeVectorArrow('#0b8770', 0.024, 0.064, 0.18);
      const v2Arr = makeVectorArrow('#0b8770', 0.024, 0.064, 0.18);
      const f12Arr = makeVectorArrow(HUES.red, 0.034, 0.086, 0.23);
      const f21Arr = makeVectorArrow(HUES.red, 0.034, 0.086, 0.23);
      g.add(p1Arr.group, p2Arr.group, v1Arr.group, v2Arr.group, f12Arr.group, f21Arr.group);

      addTag(1, HUES.blue, (ph) => tmpPos.set(ph.x1, 0.96, 0), (ph) => `p1 = ${ph.p1 >= 0 ? '+' : ''}${ph.p1.toFixed(1)}`, (_, s) => s.layers.pVec !== false);
      addTag(1, HUES.red, (ph) => tmpPos.set(ph.x2, 0.96, 0), (ph) => `p2 = ${ph.p2 >= 0 ? '+' : ''}${ph.p2.toFixed(1)}`, (_, s) => s.layers.pVec !== false);
      addTag(1, HUES.ochre, (ph) => tmpPos.set(ph.xcm, 1.54, 0), (ph) => `COM v = ${ph.vcm >= 0 ? '+' : ''}${ph.vcm.toFixed(2)} m/s`, (_, s) => s.layers.com !== false);

      return { g, cart1, cart2, dots1, dots2, shards, spring, bumperCap, impactFlash, com, p1Arr, p2Arr, v1Arr, v2Arr, f12Arr, f21Arr };
    })();

    // ==========================================================
    // BUILD SECTION 2: RECOIL & EXPLOSION
    // ==========================================================
    const S2 = (() => {
      const g = secGroups[2];
      makeTrack(g, -6.0, 6.0);
      const cart1 = makeCart(matBlue, 1);
      const cart2 = makeCart(matRed, -1);
      g.add(cart1.group, cart2.group);
      const dots1 = makeStrobeDots(g, 16, HUES.blue, -0.14);
      const dots2 = makeStrobeDots(g, 16, HUES.red, 0.14);
      const shards = makeShardBurst(g, 10, { yFloor: 0.0, xMin: -5.6, xMax: 5.6, zMin: -0.40, zMax: 0.40 }, [matRed, M.copper, M.steel, matOchre]);

      const plungerSleeve = part(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 18).rotateZ(Math.PI / 2), M.steel, { outline: false });
      g.add(plungerSleeve);
      const shearCollar = part(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 16).rotateZ(Math.PI / 2), matCrumple);
      g.add(shearCollar);
      const tetherBar = part(new THREE.CylinderGeometry(0.025, 0.025, 1, 10).rotateZ(Math.PI / 2), M.dark, { outline: false });
      g.add(tetherBar);

      const spring = new THREE.Mesh(springGeometry(0.092, 7, 0.015).rotateZ(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK }));
      g.add(spring);
      const latchCollar = part(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 16), M.dark, { outline: false });
      g.add(latchCollar);
      const latchPin = part(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 16), matRed);
      const latchRing = part(new THREE.TorusGeometry(0.072, 0.018, 10, 20), matRed, { outline: false });
      latchPin.add(latchRing);
      latchRing.position.y = 0.20;
      g.add(latchPin);

      const com = makeComMarker(g);
      const p1Arr = makeVectorArrow(HUES.blue);
      const p2Arr = makeVectorArrow(HUES.red);
      const v1Arr = makeVectorArrow('#0b8770', 0.024, 0.064, 0.18);
      const v2Arr = makeVectorArrow('#0b8770', 0.024, 0.064, 0.18);
      const f12Arr = makeVectorArrow(HUES.red, 0.034, 0.086, 0.23);
      const f21Arr = makeVectorArrow(HUES.red, 0.034, 0.086, 0.23);
      g.add(p1Arr.group, p2Arr.group, v1Arr.group, v2Arr.group, f12Arr.group, f21Arr.group);

      addTag(2, HUES.blue, (ph) => tmpPos.set(ph.x1, 0.96, 0), (ph) => `p1 = ${ph.p1.toFixed(1)} · K1 = ${ph.K1.toFixed(1)}J`, (_, s) => s.layers.pVec !== false);
      addTag(2, HUES.red, (ph) => tmpPos.set(ph.x2, 0.96, 0), (ph) => `p2 = ${ph.p2 >= 0 ? '+' : ''}${ph.p2.toFixed(1)} · K2 = ${ph.K2.toFixed(1)}J`, (_, s) => s.layers.pVec !== false);
      addTag(2, HUES.ochre, (ph) => tmpPos.set(ph.xcm, 1.54, 0), (ph) => `COM v = ${ph.vcm.toFixed(2)} m/s`, (_, s) => s.layers.com !== false);

      return { g, cart1, cart2, dots1, dots2, shards, plungerSleeve, shearCollar, tetherBar, spring, latchCollar, latchPin, com, p1Arr, p2Arr, v1Arr, v2Arr, f12Arr, f21Arr };
    })();

    // ==========================================================
    // BUILD SECTION 3: 2D GLANCING COLLISION (MACHINED AIR TABLE)
    // ==========================================================
    const S3 = (() => {
      const g = secGroups[3];
      const W_TAB = 8.0, D_TAB = 4.6;

      const deck = part(new THREE.BoxGeometry(W_TAB, 0.16, D_TAB), M.alloy);
      deck.position.set(0, -0.08, 0);
      g.add(deck);

      const railTB = new THREE.BoxGeometry(W_TAB + 0.20, 0.22, 0.12);
      for (const rz of [-D_TAB / 2 - 0.05, D_TAB / 2 + 0.05]) {
        const r = part(railTB, M.steel);
        r.position.set(0, 0.03, rz);
        g.add(r);
      }
      const railLR = new THREE.BoxGeometry(0.12, 0.22, D_TAB);
      for (const rx of [-W_TAB / 2 - 0.05, W_TAB / 2 + 0.05]) {
        const r = part(railLR, M.steel);
        r.position.set(rx, 0.03, 0);
        g.add(r);
      }
      for (const cx of [-W_TAB / 2 + 0.25, W_TAB / 2 - 0.25]) {
        for (const cz of [-D_TAB / 2 + 0.25, D_TAB / 2 - 0.25]) {
          const leg = part(new THREE.CylinderGeometry(0.11, 0.13, 0.54, 16), M.dark);
          leg.position.set(cx, -0.43, cz);
          g.add(leg);
        }
      }

      const gPts = [];
      for (let x = -3.5; x <= 3.5; x += 0.5) gPts.push(new THREE.Vector3(x, 0.003, -2.15), new THREE.Vector3(x, 0.003, 2.15));
      for (let z = -2.0; z <= 2.0; z += 0.5) gPts.push(new THREE.Vector3(-3.85, 0.003, z), new THREE.Vector3(3.85, 0.003, z));
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gPts), new THREE.LineBasicMaterial({ color: 0x8f9cb0, transparent: true, opacity: 0.32 })));

      const axisLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.85, 0.005, 0), new THREE.Vector3(3.85, 0.005, 0)]),
        new THREE.LineDashedMaterial({ color: 0x6c778a, dashSize: 0.12, gapSize: 0.08 })
      );
      axisLine.computeLineDistances();
      g.add(axisLine);

      function makePuck(mat) {
        const pg = new THREE.Group();
        const bodyGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.16, 40, 3).translate(0, 0.08, 0);
        const bodyBase = new Float32Array(bodyGeo.attributes.position.array);
        const body = part(bodyGeo, mat, { edges: false, outline: true });
        const topRingGeo = new THREE.LineLoop(new THREE.BufferGeometry(), lineMat);
        const rimPts = [];
        for (let k = 0; k < 40; k++) {
          const a = (k / 40) * Math.PI * 2;
          rimPts.push(Math.cos(a) * 0.34, 0.16, Math.sin(a) * 0.34);
        }
        topRingGeo.geometry.setAttribute('position', new THREE.Float32BufferAttribute(rimPts, 3));
        const rimBase = new Float32Array(rimPts);

        const boss = part(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 24), M.alloy, { outline: false });
        boss.position.y = 0.175;
        const spoke = part(new THREE.BoxGeometry(0.28, 0.02, 0.035), M.dark, { outline: false });
        spoke.position.set(0.12, 0.17, 0);
        pg.add(body, topRingGeo, boss, spoke);

        let lastState = '';
        return {
          group: pg,
          setDent(nxW, nzW, crush) {
            const c = clamp01(crush);
            const rotY = pg.rotation.y;
            const key = `${c.toFixed(3)}|${nxW.toFixed(2)}|${nzW.toFixed(2)}|${rotY.toFixed(2)}`;
            if (key === lastState) return;
            lastState = key;
            const cs = Math.cos(rotY), sn = Math.sin(rotY);
            const lx = nxW * cs - nzW * sn;
            const lz = nxW * sn + nzW * cs;
            const tx = -lz, tz = lx;
            const applyDent = (geo, base, recompute) => {
              const arr = geo.attributes.position.array;
              for (let k = 0; k < base.length; k += 3) {
                const x = base[k], y = base[k + 1], z = base[k + 2];
                if (c <= 0.001) {
                  arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
                  continue;
                }
                const proj = (x * lx + z * lz) / 0.34;
                if (proj > 0.35) {
                  const w = clamp01((proj - 0.35) / 0.65);
                  const side = x * tx + z * tz;
                  const sgnT = side > 0.001 ? 1 : side < -0.001 ? -1 : 0;
                  const push = 0.085 * c * w * w;
                  const flare = sgnT * 0.030 * c * w;
                  arr[k] = x - lx * push + tx * flare;
                  arr[k + 1] = y + (y > 0.08 ? 0.022 * c * w : 0);
                  arr[k + 2] = z - lz * push + tz * flare;
                } else {
                  arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
                }
              }
              geo.attributes.position.needsUpdate = true;
              if (recompute) geo.computeVertexNormals();
            };
            applyDent(bodyGeo, bodyBase, true);
            applyDent(topRingGeo.geometry, rimBase, false);
          },
        };
      }
      const puck1 = makePuck(matBlue);
      const puck2 = makePuck(matRed);
      g.add(puck1.group, puck2.group);

      // 2D Coupling Lock Clamp Bar between stuck pucks
      const lockClamp = part(new THREE.BoxGeometry(0.68, 0.06, 0.14), M.copper);
      lockClamp.visible = false;
      g.add(lockClamp);

      const shards = makeShardBurst(g, 10, { yFloor: 0.0, xMin: -3.75, xMax: 3.75, zMin: -2.05, zMax: 2.05 }, [matBlue, matRed, matCrumple, M.steel]);
      const dots1 = makeStrobeDots(g, 16, HUES.blue, 0);
      const dots2 = makeStrobeDots(g, 16, HUES.red, 0);

      const bCaliper = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: HUES.ochre }));
      g.add(bCaliper);

      const dashBlue = new THREE.LineDashedMaterial({ color: HUES.blue, dashSize: 0.11, gapSize: 0.07 });
      const dashRed = new THREE.LineDashedMaterial({ color: HUES.red, dashSize: 0.11, gapSize: 0.07 });
      const trajIn = new THREE.Line(new THREE.BufferGeometry(), dashBlue);
      const trajOut1 = new THREE.Line(new THREE.BufferGeometry(), dashBlue);
      const trajOut2 = new THREE.Line(new THREE.BufferGeometry(), dashRed);
      const rightAng = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#0b8770' }));
      g.add(trajIn, trajOut1, trajOut2, rightAng);

      const com = makeComMarker(g);
      const p1Arr = makeVectorArrow(HUES.blue, 0.028, 0.072, 0.20);
      const p2Arr = makeVectorArrow(HUES.red, 0.028, 0.072, 0.20);
      const f12Arr = makeVectorArrow(HUES.red, 0.032, 0.080, 0.21);
      const f21Arr = makeVectorArrow(HUES.red, 0.032, 0.080, 0.21);
      g.add(p1Arr.group, p2Arr.group, f12Arr.group, f21Arr.group);

      const triOrigin = new THREE.Vector3(-3.35, 0.04, -1.75);
      const triOriginDisc = part(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 16), M.dark, { outline: false });
      triOriginDisc.position.set(-3.35, 0.006, -1.75);
      const triP1 = makeVectorArrow(HUES.blue, 0.024, 0.062, 0.16);
      const triP2 = makeVectorArrow(HUES.red, 0.024, 0.062, 0.16);
      const triTot = makeVectorArrow(INK_HEX, 0.024, 0.062, 0.16);
      g.add(triOriginDisc, triP1.group, triP2.group, triTot.group);

      addTag(3, '#0b8770', (ph) => tmpPos.set(ph.x2_0 + 0.62, 0.12, 0), (ph) => (ph.locked ? 'Locked pair spinning around COM!' : `θ1 + |θ2| = ${ph.openAngle.toFixed(1)} deg`), (ph) => Math.abs(ph.b) > 0.04 || ph.locked);
      addTag(3, INK_HEX, () => tmpPos.set(-2.70, 0.20, -2.02), () => 'Vector sum: p1 + p2 = p_tot', (_, s) => s.layers.pVec !== false);

      return { g, puck1, puck2, lockClamp, shards, dots1, dots2, bCaliper, trajIn, trajOut1, trajOut2, rightAng, com, p1Arr, p2Arr, f12Arr, f21Arr, triOrigin, triOriginDisc, triP1, triP2, triTot };
    })();

    // ==========================================================
    // BUILD SECTION 4: BALLISTIC PENDULUM BENCH & LAUNCHER
    // ==========================================================
    const S4 = (() => {
      const g = secGroups[4];

      const base = part(new THREE.BoxGeometry(5.4, 0.20, 1.44), M.alloy);
      base.position.set(0.30, -0.38, 0);
      g.add(base);
      const baseSlot = part(new THREE.BoxGeometry(5.1, 0.015, 0.18), M.dark, { outline: false, edges: false });
      baseSlot.position.set(0.30, -0.274, 0);
      g.add(baseSlot);
      for (const fx of [-2.05, 0.30, 2.65]) {
        for (const fz of [-0.56, 0.56]) {
          const foot = part(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 16), M.rubber, { outline: false });
          foot.position.set(fx, -0.52, fz);
          g.add(foot);
        }
      }

      const bTicks = [];
      for (let x = -2.0; x <= 2.75; x += 0.25) {
        const major = Math.abs(x * 2 - Math.round(x * 2)) < 1e-4;
        bTicks.push(new THREE.Vector3(x, -0.276, 0.68), new THREE.Vector3(x, -0.276, major ? 0.50 : 0.58));
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(bTicks), lineMat));

      const colGeo = new THREE.BoxGeometry(0.13, 1, 0.13).translate(0, 0.5, 0);
      const colL = part(colGeo, M.steel);
      colL.position.set(-0.68, -0.28, -0.46);
      const colR = part(colGeo, M.steel);
      colR.position.set(-0.68, -0.28, 0.46);
      const braceL = part(new THREE.BoxGeometry(0.10, 1.15, 0.09), M.steel, { outline: false });
      braceL.position.set(-1.02, 0.22, -0.46); braceL.rotation.z = -0.52;
      const braceR = part(new THREE.BoxGeometry(0.10, 1.15, 0.09), M.steel, { outline: false });
      braceR.position.set(-1.02, 0.22, 0.46); braceR.rotation.z = -0.52;
      g.add(colL, colR, braceL, braceR);

      const frameTop = part(new THREE.BoxGeometry(1.56, 0.13, 1.08), M.dark);
      const axleBoss = part(new THREE.CylinderGeometry(0.075, 0.075, 0.72, 18).rotateX(Math.PI / 2), M.steel);
      g.add(frameTop, axleBoss);

      const protPts = [];
      const protR = 0.52;
      for (let deg = -2; deg <= 72; deg += 2) {
        const a = deg * D2R;
        protPts.push(new THREE.Vector3(protR * Math.sin(a), -protR * Math.cos(a), 0.30));
      }
      const protArc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(protPts), lineMat);
      const protTicks = [];
      for (let deg = 0; deg <= 70; deg += 10) {
        const a = deg * D2R;
        const r0 = deg % 30 === 0 ? protR - 0.08 : protR - 0.045;
        protTicks.push(
          new THREE.Vector3(r0 * Math.sin(a), -r0 * Math.cos(a), 0.30),
          new THREE.Vector3(protR * Math.sin(a), -protR * Math.cos(a), 0.30)
        );
      }
      const protGroup = new THREE.Group();
      protGroup.add(protArc, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(protTicks), lineMat));
      g.add(protGroup);

      const witnessArm = new THREE.Group();
      const wNeedle = part(new THREE.BoxGeometry(0.026, protR + 0.06, 0.02).translate(0, -(protR + 0.06) / 2, 0), matTeal, { outline: false });
      wNeedle.position.z = 0.31;
      witnessArm.add(wNeedle);
      g.add(witnessArm);

      const launcherPed = part(new THREE.BoxGeometry(0.46, 0.28, 0.42), M.dark);
      launcherPed.position.set(-1.98, -0.14, 0);
      const launcherBarrel = ghost(new THREE.CylinderGeometry(0.115, 0.115, 0.78, 20).rotateZ(Math.PI / 2));
      launcherBarrel.position.set(-1.92, 0, 0);
      const muzzleRing = part(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 20).rotateZ(Math.PI / 2), M.steel);
      muzzleRing.position.set(-1.53, 0, 0);
      const breechCap = part(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20).rotateZ(Math.PI / 2), M.steel);
      breechCap.position.set(-2.31, 0, 0);
      const launchSpring = new THREE.Mesh(springGeometry(0.072, 6, 0.012).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK }));
      launchSpring.position.set(-2.26, 0, 0);
      g.add(launcherPed, launcherBarrel, muzzleRing, breechCap, launchSpring);

      const pivotGroup = new THREE.Group();
      g.add(pivotGroup);

      const rodGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 12).translate(0, -0.5, 0);
      const rodF = part(rodGeo, M.steel, { outline: false }); rodF.position.z = 0.26;
      const rodB = part(rodGeo, M.steel, { outline: false }); rodB.position.z = -0.26;
      pivotGroup.add(rodF, rodB);

      const blockGroup = new THREE.Group();
      pivotGroup.add(blockGroup);
      const blockShell = ghost(new THREE.BoxGeometry(0.82, 0.50, 0.58));
      const blockCoreGeo = new THREE.BoxGeometry(0.76, 0.42, 0.30, 10, 6, 5);
      const blockCoreBase = new Float32Array(blockCoreGeo.attributes.position.array);
      const blockCore = part(blockCoreGeo, matWood);
      const topClamp = part(new THREE.BoxGeometry(0.46, 0.06, 0.60), M.dark, { outline: false });
      topClamp.position.y = 0.27;
      // Bouncing-mode steel anvil striker plate on left face of block
      const bouncePlate = part(new THREE.BoxGeometry(0.06, 0.44, 0.48), M.steel);
      bouncePlate.position.x = -0.43;
      // Frangible wood faceplate (shatters into splinters when Deform / Break is ON!)
      const splinterFace = part(new THREE.BoxGeometry(0.05, 0.38, 0.44), matCrumple);
      splinterFace.position.x = -0.42;
      blockGroup.add(blockShell, blockCore, topClamp, bouncePlate, splinterFace);

      const shards = makeShardBurst(g, 10, { yFloor: -0.28, xMin: -2.25, xMax: 2.85, zMin: -0.60, zMax: 0.60 }, [matWood, matCrumple, M.copper]);
      const bullet = part(new THREE.CylinderGeometry(0.052, 0.052, 0.24, 18).rotateZ(Math.PI / 2), M.copper);
      g.add(bullet);

      const gaugeStand = part(new THREE.CylinderGeometry(0.024, 0.024, 2.43, 12), M.steel, { outline: false });
      gaugeStand.position.set(2.25, 0.935, 0);
      const gaugeFlange = part(new THREE.CylinderGeometry(0.10, 0.11, 0.04, 16), M.dark, { outline: false });
      gaugeFlange.position.set(2.25, -0.26, 0);
      const gaugeSlider = part(new THREE.BoxGeometry(0.22, 0.045, 0.12), matTeal, { outline: false });
      g.add(gaugeStand, gaugeFlange, gaugeSlider);

      const hLine = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineDashedMaterial({ color: '#0b8770', dashSize: 0.10, gapSize: 0.06 })
      );
      g.add(hLine);

      const pBulArr = makeVectorArrow(HUES.blue, 0.028, 0.072, 0.19);
      const pBlkArr = makeVectorArrow(HUES.ochre, 0.030, 0.076, 0.21);
      const f12Arr = makeVectorArrow(HUES.red, 0.030, 0.076, 0.20);
      const f21Arr = makeVectorArrow(HUES.red, 0.030, 0.076, 0.20);
      g.add(pBulArr.group, pBlkArr.group, f12Arr.group, f21Arr.group);

      addTag(4, '#0b8770', (ph) => tmpPos.set(1.55, ph.hMax + 0.30, 0), (ph) => `h_max = ${(ph.hMax * 100).toFixed(1)} cm (${(ph.thetaMax / D2R).toFixed(1)} deg)`, () => true);
      addTag(4, HUES.red, () => tmpPos.set(-0.52, 0.84, 0), (ph) => (ph.pendStick ? `Stick: ${((1 - ph.Kf / ph.Ki) * 100).toFixed(0)}% K_i -> heat` : `Bounce! J = ${ph.Jtot.toFixed(1)} N·s`), (ph) => ph.t >= ph.t1);

      let lastBlockCrush = -1;
      function updateBlockCrater(c) {
        if (Math.abs(c - lastBlockCrush) <= 0.004) return;
        lastBlockCrush = c;
        const arr = blockCoreGeo.attributes.position.array;
        for (let k = 0; k < blockCoreBase.length; k += 3) {
          const x = blockCoreBase[k], y = blockCoreBase[k + 1], z = blockCoreBase[k + 2];
          if (c > 0.001 && x < -0.18) {
            const r = Math.hypot(y, z);
            const depthW = clamp01((-0.18 - x) / 0.20);
            if (r < 0.095) {
              const crater = Math.cos((r / 0.095) * (Math.PI / 2));
              arr[k] = x + 0.11 * c * crater * depthW;
              arr[k + 1] = y;
              arr[k + 2] = z;
            } else if (r < 0.165) {
              const rim = Math.sin(((r - 0.095) / 0.07) * Math.PI);
              const invR = 1 / Math.max(1e-4, r);
              arr[k] = x - 0.025 * c * rim * depthW;
              arr[k + 1] = y + (y * invR) * 0.022 * c * rim * depthW;
              arr[k + 2] = z + (z * invR) * 0.022 * c * rim * depthW;
            } else {
              arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
            }
          } else {
            arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
          }
        }
        blockCoreGeo.attributes.position.needsUpdate = true;
        blockCoreGeo.computeVertexNormals();
      }

      return {
        g, colL, colR, frameTop, axleBoss, protGroup, witnessArm, launchSpring,
        pivotGroup, rodF, rodB, blockGroup, blockCore, updateBlockCrater, bouncePlate, splinterFace, shards, bullet, gaugeSlider, hLine,
        pBulArr, pBlkArr, f12Arr, f21Arr,
      };
    })();

    // ==========================================================
    // INTERACTIVE 2D PUCKS DRAG: DRAG PUCK 1 OFFSET b ON AIR TABLE!
    // ==========================================================
    const raycaster = new THREE.Raycaster();
    const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    let draggingAim = false;

    function screenToTable(cx, cy) {
      const r = canvas.getBoundingClientRect();
      ndc.x = ((cx - r.left) / r.width) * 2 - 1;
      ndc.y = -((cy - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      return raycaster.ray.intersectPlane(tablePlane, hit) ? hit : null;
    }

    canvas.addEventListener('pointerdown', (e) => {
      if ((state.section ?? 0) !== 3 || e.button !== 0) return;
      const pt = screenToTable(e.clientX, e.clientY);
      if (!pt) return;
      if (pt.x < 0.15 && Math.abs(pt.z) < 1.6) {
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        draggingAim = true;
        api.setPlaying(false);
        state.params[3].b = Math.max(-0.90, Math.min(0.90, Math.round((pt.z / 0.68) * 50) / 50));
        api.syncParamDom?.();
      }
    }, { capture: true });

    canvas.addEventListener('pointermove', (e) => {
      if (!draggingAim) return;
      e.stopImmediatePropagation();
      const pt = screenToTable(e.clientX, e.clientY);
      if (!pt) return;
      state.params[3].b = Math.max(-0.90, Math.min(0.90, Math.round((pt.z / 0.68) * 50) / 50));
      api.syncParamDom?.();
    }, { capture: true });

    const endAim = (e) => {
      if (!draggingAim) return;
      e.stopImmediatePropagation();
      draggingAim = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
    };
    canvas.addEventListener('pointerup', endAim, { capture: true });
    canvas.addEventListener('pointercancel', endAim, { capture: true });

    function applyCameraForSection(sec, topView) {
      if (sec === 3) {
        if (topView) api.setCameraPose?.(0, 0, 0, 0, 7.5, 0.02);
        else api.setCameraPose?.(0, 0, 0, 0.2, 5.2, 3.8);
      } else if (sec === 4) {
        if (topView) api.setCameraPose?.(0.25, 0.68, 0, 0, 0.2, 7.5);
        else api.setCameraPose?.(0.25, 0.68, 0, 1.15, 1.75, 6.2);
      } else if (sec === 0) {
        if (topView) api.setCameraPose?.(-0.45, 0.24, 0, 0, 0.3, 7.5);
        else api.setCameraPose?.(-0.45, 0.24, 0, 0.35, 2.35, 6.2);
      } else {
        if (topView) api.setCameraPose?.(0, 0.24, 0, 0, 0.3, 7.5);
        else api.setCameraPose?.(0, 0.24, 0, 0.35, 2.35, 6.2);
      }
    }

    // ---------- 6. pose(theta, dt, state) ----------
    let lastSec = -1;
    let curPh = null;

    function pose(theta, dt, s) {
      const sec = s.section ?? 0;
      if (sec !== lastSec) {
        lastSec = sec;
        secGroups.forEach((g, idx) => { g.visible = idx === sec; });
        canvas.classList.toggle('aim-mode', sec === 3);
      }

      const ph = evalPhysics(sec, theta, s);
      curPh = ph;
      const showP = s.layers.pVec !== false;
      const showV = !!s.layers.vVec;
      const showF = s.layers.fVec !== false;
      const showCom = s.layers.com !== false;
      const deform = !!s.layers.deform;
      const shiftX = s.layers.comFrame && sec !== 4 ? -ph.xcm : 0;

      // Warm sacrificial crumple material toward hot red as plastic deformation rises
      matCrumple.color.copy(crumpleCool).lerp(crumpleHot, clamp01((ph.crush ?? 0) * 0.85));

      // ---- POSE SECTION 0: IMPULSE ----
      if (sec === 0) {
        S0.g.position.x = shiftX;
        const sticky = s.params[0].e <= 0.05;
        S0.cart.setPose(ph.x1, s.params[0].m, {
          sticky, locked: ph.locked, deform, crush: ph.crush, broken: ph.breakTau > 0,
        });
        S0.dots1.update1D(ph.t, ph.T, (tk) => evalPhysics(0, (tk / ph.T) * 100, s).x1);
        S0.shards.update(ph.breakTau, 1.38, 0.30, 0, -0.55);

        const springLen = Math.max(0.06, 0.36 - ph.springComp);
        const kScale = 0.85 + 0.45 * ((s.params[0].k - 45) / 505);
        S0.spring.scale.set(springLen, kScale, kScale);
        const padX = 1.81 - springLen - 0.025;
        S0.pad.position.x = padX;
        S0.guideRod.position.x = padX;
        S0.guideRod.scale.x = Math.max(0.05, 1.90 - padX);

        const flashWin = deform && ph.t >= ph.t1 && ph.t <= ph.tPeak + 0.06;
        S0.impactFlash.visible = flashWin;
        if (flashWin) {
          const fu = 1 - Math.abs(ph.t - (ph.t1 + 0.05)) / Math.max(0.06, ph.tPeak - ph.t1 + 0.06);
          S0.impactFlash.position.set(padX - 0.025, 0.28, 0.08);
          S0.impactFlash.scale.setScalar(0.15 + 0.55 * clamp01(fu));
        }

        S0.p1Arr.group.visible = showP;
        if (showP) S0.p1Arr.set(tmpPos.set(ph.x1, 0.72, 0), ph.p1, 0, 0, 0.14);
        S0.v1Arr.group.visible = showV;
        if (showV) S0.v1Arr.set(tmpPos.set(ph.x1, 0.88, 0), ph.v1, 0, 0, 0.22);

        const fOn = showF && ph.F > 0.5;
        S0.fCartArr.group.visible = fOn;
        S0.fWallArr.group.visible = fOn;
        if (fOn) {
          const cx = padX - 0.025;
          S0.fCartArr.set(tmpPos.set(cx, 0.36, 0.20), -ph.F, 0, 0, 0.008);
          S0.fWallArr.set(tmpPos.set(cx, 0.36, -0.20), ph.F, 0, 0, 0.008);
        }
      }

      // ---- POSE SECTION 1: 1D COLLISIONS ----
      else if (sec === 1) {
        S1.g.position.x = shiftX;
        const sticky = s.params[1].e <= 0.05;
        const broken = ph.breakTau > 0;
        S1.cart1.setPose(ph.x1, s.params[1].m1, { sticky, locked: ph.locked, deform, crush: ph.crush, broken });
        S1.cart2.setPose(ph.x2, s.params[1].m2, { sticky, locked: ph.locked, deform, crush: ph.crush, broken });
        S1.dots1.update1D(ph.t, ph.T, (tk) => evalPhysics(1, (tk / ph.T) * 100, s).x1);
        S1.dots2.update1D(ph.t, ph.T, (tk) => evalPhysics(1, (tk / ph.T) * 100, s).x2);
        S1.shards.update(ph.breakTau, ph.xImpact, 0.30, 0, ph.vcm * 0.45);

        const gap = Math.max(0.05, (ph.x2 - 0.51) - (ph.x1 + 0.51));
        const showSpring = !sticky && !deform && gap < 0.36;
        S1.spring.visible = showSpring;
        S1.bumperCap.visible = showSpring;
        if (showSpring) {
          const springLen = Math.max(0.04, Math.min(0.24, gap - 0.04));
          S1.spring.position.set(ph.x1 + 0.51, 0.27, 0);
          S1.spring.scale.x = springLen;
          S1.bumperCap.position.set(ph.x1 + 0.51 + springLen + 0.018, 0.27, 0);
        }

        const flashWin = deform && ph.t >= ph.t1 && ph.t <= ph.tPeak + 0.06;
        S1.impactFlash.visible = flashWin;
        if (flashWin) {
          const fu = 1 - Math.abs(ph.t - (ph.t1 + 0.05)) / Math.max(0.06, ph.tPeak - ph.t1 + 0.06);
          S1.impactFlash.position.set(0.5 * (ph.x1 + ph.x2), 0.29, 0.10);
          S1.impactFlash.scale.setScalar(0.15 + 0.55 * clamp01(fu));
        }

        S1.com.group.visible = showCom;
        S1.com.group.position.set(ph.xcm, 0, 0);
        S1.com.vcmArrow.set(tmpPos.set(0, 1.28, 0), ph.vcm, 0, 0, 0.22);

        S1.p1Arr.group.visible = showP;
        S1.p2Arr.group.visible = showP;
        if (showP) {
          S1.p1Arr.set(tmpPos.set(ph.x1, 0.72, 0), ph.p1, 0, 0, 0.14);
          S1.p2Arr.set(tmpPos.set(ph.x2, 0.72, 0), ph.p2, 0, 0, 0.14);
        }
        S1.v1Arr.group.visible = showV;
        S1.v2Arr.group.visible = showV;
        if (showV) {
          S1.v1Arr.set(tmpPos.set(ph.x1, 0.90, 0), ph.v1, 0, 0, 0.22);
          S1.v2Arr.set(tmpPos.set(ph.x2, 0.90, 0), ph.v2, 0, 0, 0.22);
        }
        const fOn = showF && ph.F > 0.5;
        S1.f12Arr.group.visible = fOn;
        S1.f21Arr.group.visible = fOn;
        if (fOn) {
          const mid = 0.5 * (ph.x1 + ph.x2);
          S1.f12Arr.set(tmpPos.set(mid, 0.34, 0.18), -ph.F, 0, 0, 0.008);
          S1.f21Arr.set(tmpPos.set(mid, 0.34, -0.18), ph.F, 0, 0, 0.008);
        }
      }

      // ---- POSE SECTION 2: RECOIL & EXPLOSION ----
      else if (sec === 2) {
        S2.g.position.x = shiftX;
        const broken = ph.breakTau > 0;
        S2.cart1.setPose(ph.x1, s.params[2].m1, { sticky: false, deform, crush: ph.crush, broken });
        S2.cart2.setPose(ph.x2, s.params[2].m2, { sticky: false, deform, crush: ph.crush, broken });
        S2.dots1.update1D(ph.t, ph.T, (tk) => evalPhysics(2, (tk / ph.T) * 100, s).x1);
        S2.dots2.update1D(ph.t, ph.T, (tk) => evalPhysics(2, (tk / ph.T) * 100, s).x2);
        S2.shards.update(ph.breakTau, ph.xcm, 0.32, 0, s.params[2].v0 * 0.5);

        const gap = Math.max(0.06, (ph.x2 - 0.51) - (ph.x1 + 0.51));
        S2.plungerSleeve.position.set(ph.x1 + 0.48, 0.27, 0);
        S2.shearCollar.visible = deform && ph.latched;
        S2.shearCollar.position.set(0.5 * (ph.x1 + ph.x2), 0.27, 0);

        S2.tetherBar.visible = !!s.layers.stick;
        if (S2.tetherBar.visible) {
          S2.tetherBar.position.set(0.5 * (ph.x1 + ph.x2), 0.22, 0);
          S2.tetherBar.scale.x = Math.max(0.1, ph.x2 - ph.x1 - 0.96);
        }

        const springLen = Math.max(0.06, Math.min(0.36, gap));
        S2.spring.visible = gap < 0.52;
        S2.spring.position.set(ph.x1 + 0.51, 0.27, 0);
        S2.spring.scale.x = springLen;

        S2.latchCollar.position.set(ph.x1 + 0.44, 0.425, 0);
        S2.latchPin.position.set(ph.x1 + 0.44, ph.latched ? 0.44 : 0.58, 0);

        S2.com.group.visible = showCom;
        S2.com.group.position.set(ph.xcm, 0, 0);
        S2.com.vcmArrow.set(tmpPos.set(0, 1.28, 0), ph.vcm, 0, 0, 0.22);

        S2.p1Arr.group.visible = showP;
        S2.p2Arr.group.visible = showP;
        if (showP) {
          S2.p1Arr.set(tmpPos.set(ph.x1, 0.72, 0), ph.p1, 0, 0, 0.14);
          S2.p2Arr.set(tmpPos.set(ph.x2, 0.72, 0), ph.p2, 0, 0, 0.14);
        }
        S2.v1Arr.group.visible = showV;
        S2.v2Arr.group.visible = showV;
        if (showV) {
          S2.v1Arr.set(tmpPos.set(ph.x1, 0.90, 0), ph.v1, 0, 0, 0.22);
          S2.v2Arr.set(tmpPos.set(ph.x2, 0.90, 0), ph.v2, 0, 0, 0.22);
        }
        const fOn = showF && ph.F > 0.5;
        S2.f12Arr.group.visible = fOn;
        S2.f21Arr.group.visible = fOn;
        if (fOn) {
          S2.f12Arr.set(tmpPos.set(ph.xcm, 0.34, 0.18), -ph.F, 0, 0, 0.008);
          S2.f21Arr.set(tmpPos.set(ph.xcm, 0.34, -0.18), ph.F, 0, 0, 0.008);
        }
      }

      // ---- POSE SECTION 3: 2D GLANCING PUCKS ----
      else if (sec === 3) {
        S3.g.position.x = shiftX;
        const h1 = 0.75 + 0.22 * s.params[3].m1, h2 = 0.75 + 0.22 * s.params[3].m2;
        S3.puck1.group.scale.set(1, h1, 1);
        S3.puck1.group.position.set(ph.x1, 0, ph.z1);
        S3.puck1.group.rotation.y = -(ph.spinAng || 0);
        S3.puck1.setDent(ph.nx, ph.nz, deform ? ph.crush : 0);

        S3.puck2.group.scale.set(1, h2, 1);
        S3.puck2.group.position.set(ph.x2, 0, ph.z2);
        S3.puck2.group.rotation.y = Math.PI - (ph.spinAng || 0);
        S3.puck2.setDent(-ph.nx, -ph.nz, deform ? ph.crush : 0);

        S3.lockClamp.visible = !!ph.locked;
        if (ph.locked) {
          S3.lockClamp.position.set(0.5 * (ph.x1 + ph.x2), 0.16 * Math.min(h1, h2) + 0.025, 0.5 * (ph.z1 + ph.z2));
          S3.lockClamp.rotation.y = -Math.atan2(ph.z2 - ph.z1, ph.x2 - ph.x1);
        }

        S3.shards.update(ph.breakTau, 0.5 * (ph.x1_t1 + ph.x2_0), 0.14, 0.5 * ph.z1_t1, ph.vcm * 0.5);
        S3.dots1.update2D(ph.t, ph.T, (tk) => { const p = evalPhysics(3, (tk / ph.T) * 100, s); return [p.x1, p.z1]; });
        S3.dots2.update2D(ph.t, ph.T, (tk) => { const p = evalPhysics(3, (tk / ph.T) * 100, s); return [p.x2, p.z2]; });

        S3.bCaliper.visible = Math.abs(ph.b) > 0.03;
        if (S3.bCaliper.visible) {
          const cx = ph.x1_start - 0.45;
          S3.bCaliper.geometry.setFromPoints([
            new THREE.Vector3(cx, 0.015, 0), new THREE.Vector3(cx, 0.015, ph.b),
            new THREE.Vector3(cx - 0.10, 0.015, 0), new THREE.Vector3(cx + 0.10, 0.015, 0),
            new THREE.Vector3(cx - 0.10, 0.015, ph.b), new THREE.Vector3(cx + 0.10, 0.015, ph.b),
          ]);
        }

        S3.trajIn.geometry.setFromPoints([new THREE.Vector3(-3.65, 0.01, ph.b), new THREE.Vector3(ph.x1_t1, 0.01, ph.z1_t1)]);
        S3.trajIn.computeLineDistances();
        S3.trajOut1.visible = !ph.locked;
        S3.trajOut2.visible = !ph.locked;
        if (!ph.locked) {
          S3.trajOut1.geometry.setFromPoints([
            new THREE.Vector3(ph.x1_t1, 0.01, ph.z1_t1),
            new THREE.Vector3(clamp(ph.x1_t1 + ph.vx1f * 1.65, -3.75, 3.75), 0.01, clamp(ph.z1_t1 + ph.vz1f * 1.65, -2.1, 2.1)),
          ]);
          S3.trajOut1.computeLineDistances();
          S3.trajOut2.geometry.setFromPoints([
            new THREE.Vector3(ph.x2_0, 0.01, 0),
            new THREE.Vector3(clamp(ph.x2_0 + ph.vx2f * 1.65, -3.75, 3.75), 0.01, clamp(ph.vz2f * 1.65, -2.1, 2.1)),
          ]);
          S3.trajOut2.computeLineDistances();
        }

        const is90 = !ph.locked && Math.abs(ph.openAngle - 90) < 1.8 && Math.abs(ph.b) > 0.05;
        S3.rightAng.visible = is90;
        if (is90) {
          const u1 = new THREE.Vector2(ph.vx1f, ph.vz1f).normalize().multiplyScalar(0.22);
          const u2 = new THREE.Vector2(ph.vx2f, ph.vz2f).normalize().multiplyScalar(0.22);
          const cx = ph.x2_0, cz = 0;
          S3.rightAng.geometry.setFromPoints([
            new THREE.Vector3(cx + u1.x, 0.02, cz + u1.y),
            new THREE.Vector3(cx + u1.x + u2.x, 0.02, cz + u1.y + u2.y),
            new THREE.Vector3(cx + u2.x, 0.02, cz + u2.y),
          ]);
        }

        S3.com.group.visible = showCom;
        S3.com.group.position.set(ph.xcm, 0, ph.zcm);
        S3.com.vcmArrow.set(tmpPos.set(0, 1.28, 0), ph.vcm, 0, 0, 0.22);

        S3.p1Arr.group.visible = showP;
        S3.p2Arr.group.visible = showP;
        if (showP) {
          S3.p1Arr.set(tmpPos.set(ph.x1, 0.26, ph.z1), ph.px1, 0, ph.pz1, 0.14);
          S3.p2Arr.set(tmpPos.set(ph.x2, 0.26, ph.z2), ph.px2, 0, ph.pz2, 0.14);
        }

        S3.triP1.group.visible = showP;
        S3.triP2.group.visible = showP;
        S3.triTot.group.visible = showP;
        S3.triOriginDisc.visible = showP;
        if (showP) {
          const sc = 0.15;
          S3.triP1.set(S3.triOrigin, ph.px1, 0, ph.pz1, sc);
          const tip1 = S3.triP1.tip(new THREE.Vector3());
          S3.triP2.set(tip1, ph.px2, 0, ph.pz2, sc);
          S3.triTot.set(S3.triOrigin, ph.pTot, 0, 0, sc);
        }

        const fOn = showF && ph.F > 0.5;
        S3.f12Arr.group.visible = fOn;
        S3.f21Arr.group.visible = fOn;
        if (fOn) {
          const midX = 0.5 * (ph.x1 + ph.x2), midZ = 0.5 * (ph.z1 + ph.z2);
          S3.f12Arr.set(tmpPos.set(midX, 0.24, midZ), -ph.F * ph.nx, 0, -ph.F * ph.nz, 0.006);
          S3.f21Arr.set(tmpPos.set(midX, 0.24, midZ), ph.F * ph.nx, 0, ph.F * ph.nz, 0.006);
        }
      }

      // ---- POSE SECTION 4: BALLISTIC PENDULUM ----
      else {
        const L = ph.L;
        S4.colL.scale.y = L + 0.28;
        S4.colR.scale.y = L + 0.28;
        S4.frameTop.position.set(-0.22, L + 0.065, 0);
        S4.axleBoss.position.set(0, L, 0);
        S4.protGroup.position.set(0, L, 0);
        S4.witnessArm.position.set(0, L, 0);
        S4.witnessArm.rotation.z = ph.witnessAng;

        S4.pivotGroup.position.set(0, L, 0);
        S4.pivotGroup.rotation.z = ph.ang;
        S4.rodF.scale.y = L;
        S4.rodB.scale.y = L;
        S4.blockGroup.position.set(0, -L, 0);

        S4.bouncePlate.visible = !ph.pendStick;
        S4.splinterFace.visible = deform && ph.breakTau <= 0;
        S4.updateBlockCrater(deform ? ph.crush : 0);
        S4.shards.update(ph.breakTau, -0.44, 0.04, 0, -0.55);

        const launchStretch = ph.t <= 0.12 ? 0.28 + 0.38 * (ph.t / 0.12) : 0.66;
        S4.launchSpring.scale.x = -launchStretch;

        const heatFrac = clamp01(ph.Eth / Math.max(1, ph.Ki));
        matWood.color.copy(woodWarmColor).lerp(woodHotColor, heatFrac * 0.78);

        if (ph.t <= ph.t2 || !ph.pendStick) {
          S4.bullet.position.set(ph.bx, ph.by, 0);
          S4.bullet.rotation.z = !ph.pendStick && ph.t > ph.t2 ? (ph.t - ph.t2) * 5.0 : 0;
        } else {
          S4.bullet.position.set(L * Math.sin(ph.ang), L - L * Math.cos(ph.ang), 0);
          S4.bullet.rotation.z = ph.ang;
        }

        S4.gaugeSlider.position.set(2.25, ph.hMax, 0);
        S4.hLine.geometry.setFromPoints([
          new THREE.Vector3(-0.35, ph.hMax, 0),
          new THREE.Vector3(2.25, ph.hMax, 0),
        ]);
        S4.hLine.computeLineDistances();

        S4.pBulArr.group.visible = showP && (ph.t <= ph.t2 || !ph.pendStick);
        S4.pBlkArr.group.visible = showP;
        if (showP) {
          if (ph.t <= ph.t2 || !ph.pendStick) S4.pBulArr.set(tmpPos.set(ph.bx, ph.by + 0.30, 0), ph.p1, 0, 0, 0.11);
          const bxNow = L * Math.sin(ph.ang), byNow = L - L * Math.cos(ph.ang);
          const pSwing = ph.pendStick ? ph.pTot : ph.p2;
          S4.pBlkArr.set(tmpPos.set(bxNow, byNow + 0.38, 0), ph.t > ph.t2 ? pSwing * Math.cos(ph.ang) : ph.p2, ph.t > ph.t2 ? pSwing * Math.sin(ph.ang) : 0, 0, 0.11);
        }

        const fOn = showF && ph.F > 1;
        S4.f12Arr.group.visible = fOn;
        S4.f21Arr.group.visible = fOn;
        if (fOn) {
          S4.f12Arr.set(tmpPos.set(ph.bx, 0.18, 0.16), -ph.F, 0, 0, 0.002);
          S4.f21Arr.set(tmpPos.set(ph.bx, 0.18, -0.16), ph.F, 0, 0, 0.002);
        }
      }
    }

    function afterRender(vw, vh, s) {
      if (!curPh) return;
      const sec = s.section ?? 0;
      const shiftX = s.layers.comFrame && sec !== 4 ? -curPh.xcm : 0;
      tags.forEach((tg) => {
        if (!tg.el) return;
        if (tg.sec !== sec || !tg.showFn(curPh, s)) {
          tg.el.style.display = 'none';
          return;
        }
        const p = tg.posFn(curPh, s);
        tmpPos.set(p.x + shiftX, p.y, p.z).project(camera);
        if (tmpPos.z >= 1) { tg.el.style.display = 'none'; return; }
        const sx = (tmpPos.x * 0.5 + 0.5) * vw;
        const sy = (-tmpPos.y * 0.5 + 0.5) * vh;
        tg.el.textContent = tg.textFn(curPh, s);
        tg.el.style.display = 'block';
        tg.el.style.left = `${sx.toFixed(1)}px`;
        tg.el.style.top = `${sy.toFixed(1)}px`;
      });
    }

    const hideCallout = (v) => v.copy(camera.position).addScaledVector(camera.getWorldDirection(tmpPos), -5);

    return {
      root,
      pose,
      afterRender,
      sectionChanged(newSec, s, a) {
        if (newSec === 0 || newSec === 1 || newSec === 3) {
          if (s.layers.deform && s.params[newSec].e > 0.65) {
            savedDeformE[newSec] = s.params[newSec].e;
            s.params[newSec].e = 0.35;
            a?.syncParamDom?.();
          }
          s.layers.stick = s.params[newSec].e <= 0.05;
        } else if (newSec === 4) {
          s.layers.stick = s.mech.pendStick !== false;
        }
        a?.syncModeButtons?.();
        applyCameraForSection(newSec, !!s.mech.topView);
      },
      paramsChanged(sec, s, a) {
        if (sec === 0 || sec === 1 || sec === 3) {
          const eNow = s.params[sec].e;
          if (eNow > 0.05) savedE[sec] = eNow;
          s.layers.stick = eNow <= 0.05;
          a?.syncModeButtons?.();
        }
      },
      impactModeChanged(kind, isOn, s, a) {
        const sec = s.section ?? 0;
        if (kind === 'stick') {
          if (sec === 0 || sec === 1 || sec === 3) {
            if (isOn) {
              if (s.params[sec].e > 0.05) savedE[sec] = s.params[sec].e;
              s.params[sec].e = 0.0;
            } else {
              s.params[sec].e = savedE[sec] > 0.05 ? savedE[sec] : (s.layers.deform ? 0.35 : 1.0);
            }
            a?.syncParamDom?.();
          } else if (sec === 4) {
            s.mech.pendStick = isOn;
          }
        } else if (kind === 'deform') {
          if (sec === 0 || sec === 1 || sec === 3) {
            if (isOn && s.params[sec].e > 0.65) {
              savedDeformE[sec] = s.params[sec].e;
              s.params[sec].e = 0.35;
              a?.syncParamDom?.();
            } else if (!isOn && !s.layers.stick && Math.abs(s.params[sec].e - 0.35) < 0.02) {
              s.params[sec].e = savedDeformE[sec] || 1.0;
              a?.syncParamDom?.();
            }
          }
        }
      },
      toggleCamera(s) {
        s.mech.topView = !s.mech.topView;
        applyCameraForSection(s.section ?? 0, s.mech.topView);
      },
      callouts: [
        {
          n: 1, name: 'Object 1 (m1)',
          nameFn: (s) => (['Cart (m)', 'Cart 1 (m1)', 'Left cart (m1)', 'Puck 1 (drag b!)', 'Launcher & slug (m)'][s.section ?? 0]),
          at: (v, s) => {
            if (!curPh) return hideCallout(v);
            const sh = s.layers.comFrame && curPh.sec !== 4 ? -curPh.xcm : 0;
            if (curPh.sec === 3) return v.set(curPh.x1 + sh, 0.16, curPh.z1);
            if (curPh.sec === 4) return v.set(curPh.t <= curPh.t1 ? curPh.bx : -1.85, 0.04, 0);
            return v.set(curPh.x1 + sh, 0.27, 0.30);
          },
        },
        {
          n: 2, name: 'Target / m2',
          nameFn: (s) => (['Force sensor pier', 'Cart 2 (m2)', 'Right cart (m2)', 'Puck 2 (m2)', 'Cutaway block (M)'][s.section ?? 0]),
          at: (v, s) => {
            if (!curPh) return hideCallout(v);
            const sh = s.layers.comFrame && curPh.sec !== 4 ? -curPh.xcm : 0;
            if (curPh.sec === 0) return v.set(2.22 + sh, 0.58, 0);
            if (curPh.sec === 3) return v.set(curPh.x2 + sh, 0.16, curPh.z2);
            if (curPh.sec === 4) return v.set(curPh.L * Math.sin(curPh.ang), curPh.L - curPh.L * Math.cos(curPh.ang) - 0.18, 0.26);
            return v.set(curPh.x2 + sh, 0.27, 0.30);
          },
        },
        {
          n: 3, name: 'Spring bumper',
          nameFn: (s) => {
            const sec = s.section ?? 0;
            if (s.layers.deform && sec <= 1) return 'Crumple zone & shards';
            if (s.layers.stick && sec === 1) return 'Locked jaw coupler';
            if (s.layers.stick && sec === 2) return 'Arrestor tether bar';
            return ['Spring bumper (k)', 'Contact bumper', 'Plunger & pin', 'Vector sum triangle', 'Witness arm & h_max'][sec];
          },
          at: (v, s) => {
            if (!curPh) return hideCallout(v);
            const sh = s.layers.comFrame && curPh.sec !== 4 ? -curPh.xcm : 0;
            if (curPh.sec === 0) return v.set(1.62 + sh, 0.30, 0);
            if (curPh.sec === 3) return s.layers.pVec !== false ? v.set(-2.90 + sh, 0.14, -1.75) : hideCallout(v);
            if (curPh.sec === 4) return v.set(2.25, curPh.hMax, 0);
            return v.set(0.5 * (curPh.x1 + curPh.x2) + sh, 0.28, 0);
          },
        },
        {
          n: 4, name: 'Center of mass',
          at: (v, s) => {
            if (!curPh || !s.layers.com || curPh.sec === 0 || curPh.sec === 4) return hideCallout(v);
            const sh = s.layers.comFrame ? -curPh.xcm : 0;
            return v.set(curPh.xcm + sh, 1.28, curPh.zcm ?? 0);
          },
        },
      ],
      readouts: [
        {
          key: 'r1', label: 'Momentum p1',
          labelFn: ({ s }) => (s.section === 4 ? 'Projectile p' : 'Object 1 p1'),
          value: ({ s }) => {
            const ph = evalPhysics(s.section ?? 0, s.theta, s);
            return { text: `${ph.p1 >= 0 ? '+' : ''}${ph.p1.toFixed(2)} kg·m/s`, cls: 'on' };
          },
        },
        {
          key: 'r2', label: 'Momentum p2',
          labelFn: ({ s }) => (['Wall impulse J(t)', 'Object 2 p2', 'Right cart p2', 'Puck 2 |p2|', 'Block p'][s.section ?? 0]),
          value: ({ s }) => {
            const ph = evalPhysics(s.section ?? 0, s.theta, s);
            if (ph.sec === 0) return { text: `${ph.J.toFixed(2)} N·s`, cls: 'hot' };
            return `${ph.p2 >= 0 && ph.sec !== 3 ? '+' : ''}${ph.p2.toFixed(2)} kg·m/s`;
          },
        },
        {
          key: 'r3', label: 'System p_tot',
          value: ({ s }) => {
            const ph = evalPhysics(s.section ?? 0, s.theta, s);
            return `${ph.pTot >= 0 && ph.sec !== 3 ? '+' : ''}${ph.pTot.toFixed(2)} kg·m/s`;
          },
        },
        {
          key: 'r4', label: 'COM velocity',
          labelFn: ({ s }) => (s.section === 0 ? 'Peak force F_max' : s.section === 4 ? 'Post-impact V' : 'COM velocity v_cm'),
          value: ({ s }) => {
            const ph = evalPhysics(s.section ?? 0, s.theta, s);
            if (ph.sec === 0) return { text: `${ph.Fmax.toFixed(0)} N (Δt = ${(ph.dtContact * 1000).toFixed(0)} ms)`, cls: 'hot' };
            if (ph.sec === 4) return `${ph.Vafter.toFixed(2)} m/s (${ph.pendStick ? 'stick' : 'bounce'})`;
            return `${ph.vcm >= 0 ? '+' : ''}${ph.vcm.toFixed(2)} m/s`;
          },
        },
        {
          key: 'r5', label: 'Impulse / Energy',
          labelFn: ({ s }) => (s.layers.calc ? 'AP C Integral ∫F dt' : s.section === 4 ? 'Max height h_max' : 'KE retained'),
          value: ({ s }) => {
            const ph = evalPhysics(s.section ?? 0, s.theta, s);
            if (s.layers.calc) {
              return { text: `(2/π)·${ph.Fmax.toFixed(0)}N·${ph.dtContact.toFixed(2)}s = ${ph.Jtot.toFixed(2)} N·s`, cls: 'hot' };
            }
            if (ph.sec === 4) return { text: `${(ph.hMax * 100).toFixed(1)} cm (${((ph.Kf / ph.Ki) * 100).toFixed(1)}% K kept)`, cls: 'on' };
            if (ph.sec === 2) return s.layers.stick ? `Tether lock: E_th = ${ph.Eth.toFixed(1)}J` : `U_s -> K1 (${ph.K1.toFixed(1)}J) + K2 (${ph.K2.toFixed(1)}J)`;
            const pct = ph.Ki > 0 ? ((ph.Kf / ph.Ki) * 100).toFixed(0) : '100';
            return { text: `${pct}% (J = ${ph.Jtot.toFixed(2)} N·s)`, cls: +pct < 99 ? 'hot' : 'on' };
          },
        },
      ],
    };
  },
};
