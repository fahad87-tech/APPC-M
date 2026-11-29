/* =========================================================================
   Inkworks Shell (AP Physics 1 & C Momentum Lab edition)
   Supports 5 independent experiment sections, per-section parameter sliders
   & presets, 3-mode scientific graphs (F(t) impulse, p(t), Energy), and a
   scrubbable 3-stage collision timeline with contact-window zoom.
   ========================================================================= */
import { makeKit, THREE, D2R, mod, clamp01, INK_HEX, PAPER_HEX, HUES } from './kit.js';

const $ = (id) => document.getElementById(id);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = {
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M19 5 9 12l10 7z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M5 5l10 7-10 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" class="i-pause" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24" class="i-play" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>',
  chevLeft: '<svg viewBox="0 0 24 24" class="chev-ico" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
};
const speedLabel = (s) => (s === 1 ? '1x' : `1/${s}x`);

export function createSheet(mech, { layout: forcedLayout } = {}) {
  const q = new URLSearchParams(location.search);
  const layoutName = forcedLayout || q.get('layout') || document.body.dataset.layout || mech.meta.layout || 'sheet';
  document.body.dataset.layout = layoutName;
  const figure = layoutName === 'figure';
  const lab = !!mech.labMode;
  const N = mech.instances.count;
  const CYCLE = mech.cycle;
  const P = mech.phases;
  document.documentElement.style.setProperty('--n-phases', P.length);
  P.forEach((p, k) => document.documentElement.setProperty?.(`--ph${k}`, p.color) || document.documentElement.style.setProperty(`--ph${k}`, p.color));
  if (mech.meta.pageTitle) document.title = mech.meta.pageTitle;

  buildDom(mech, figure);

  /* ---------------- state ---------------- */
  const layers = { callouts: true, orbit: false };
  (mech.layers || []).forEach((l) => { layers[l.key] = l.on !== false; });
  const secParam = q.get('section');
  const initialSec = secParam !== null && /^[0-9]+$/.test(secParam) ? Math.min(P.length - 1, +secParam) : (mech.initialSection ?? 0);

  const params = (mech.sections || []).map((sec) => {
    const obj = {};
    (sec.params || []).forEach((p) => { obj[p.key] = p.val; });
    return obj;
  });

  const state = {
    theta: mech.start ?? 0,
    playing: lab ? false : !matchMedia('(prefers-reduced-motion: reduce)').matches,
    loopRun: false,
    section: initialSec,
    plotMode: 'force',
    params,
    input: mech.driver?.input ?? 0.5,
    rate: mech.driver?.start ?? 1,
    slow: mech.speed ?? mech.speeds[1] ?? mech.speeds[0],
    focus: 0,
    tween: null,
    scrubbing: false,
    phi: new Array(N).fill(0),
    layers,
    mech: {},
  };

  const bounds = () => (mech.bounds ? mech.bounds(state) : P.map((_, k) => (k * CYCLE) / P.length));
  const phaseOf = (phi, b = bounds()) => (lab ? state.section : (() => { let k = 0; for (let j = 0; j < b.length; j++) if (phi >= b[j]) k = j; return k; })());
  const phiOf = (i, theta = state.theta) => (lab ? Math.max(0, Math.min(CYCLE, theta)) : mod(theta - (mech.instances.offset?.[i] ?? 0), CYCLE));
  const api = { state, phaseOf, phiOf, bounds, cycle: CYCLE };

  /* ---------------- 3D ---------------- */
  const stageEl = $('stage');
  const kit = makeKit($('gl'));
  const { renderer, scene, camera, controls } = kit;
  const V = mech.view;
  const TARGET = new THREE.Vector3(...V.target);
  const VIEW_DIR = new THREE.Vector3(...V.dir).normalize();
  controls.target.copy(TARGET);
  controls.minDistance = V.minDist ?? 4;
  controls.maxDistance = V.maxDist ?? 45;

  const model = mech.build(kit, api);
  if (model.root && !model.root.parent) scene.add(model.root);
  for (let i = 0; i < N; i++) state.phi[i] = phiOf(i);
  model.pose(state.theta, 0, state);

  /* ---------------- controls ---------------- */
  const playBtn = $('playBtn');
  function setPlaying(p) {
    state.playing = p;
    if (playBtn) {
      playBtn.classList.toggle('paused', !p);
      playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play');
    }
  }
  api.setPlaying = setPlaying;
  setPlaying(state.playing);

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      state.tween = null;
      if (!state.playing && lab && state.theta >= CYCLE - 0.2) state.theta = 0;
      setPlaying(!state.playing);
    });
  }

  function rebuildSectionControls() {
    if (!lab) return;
    const secDef = mech.sections?.[state.section];
    if (!secDef) return;
    const pRow = $('presetRow');
    const pList = $('paramList');
    if (pRow) {
      pRow.innerHTML = (secDef.presets || []).map((pr, k) => `<button type="button" class="preset-btn${k === 0 ? ' on' : ''}" data-pr="${k}">${esc(pr.name)}</button>`).join('');
      pRow.querySelectorAll('.preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pr = secDef.presets[+btn.dataset.pr];
          Object.assign(state.params[state.section], pr.values);
          pRow.querySelectorAll('.preset-btn').forEach((x) => x.classList.toggle('on', x === btn));
          syncParamDom();
          model.paramsChanged?.(state.section, state, api);
        });
      });
    }
    if (pList) {
      pList.innerHTML = (secDef.params || []).map((p) => `
        <div class="p-ctrl">
          <div class="p-row"><label for="pm_${esc(p.key)}">${esc(p.label)}</label><span id="pmv_${esc(p.key)}"></span></div>
          <input type="range" id="pm_${esc(p.key)}" min="${p.min}" max="${p.max}" step="${p.step}">
        </div>`).join('');
      (secDef.params || []).forEach((p) => {
        const inp = $(`pm_${p.key}`);
        if (!inp) return;
        inp.addEventListener('input', () => {
          state.params[state.section][p.key] = +inp.value;
          if (pRow) pRow.querySelectorAll('.preset-btn').forEach((x) => x.classList.remove('on'));
          syncParamDom();
          model.paramsChanged?.(state.section, state, api);
        });
      });
      syncParamDom();
    }
  }

  function syncParamDom() {
    if (!lab) return;
    const secDef = mech.sections?.[state.section];
    if (!secDef) return;
    (secDef.params || []).forEach((p) => {
      const v = state.params[state.section][p.key];
      const inp = $(`pm_${p.key}`);
      const lbl = $(`pmv_${p.key}`);
      if (inp) {
        inp.value = v;
        const pct = ((v - p.min) / ((p.max - p.min) || 1)) * 100;
        inp.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      }
      if (lbl) lbl.textContent = p.fmt ? p.fmt(v) : String(v);
    });
  }
  api.syncParamDom = syncParamDom;

  function setSection(s) {
    state.section = mod(s, P.length);
    state.tween = null;
    state.theta = 0;
    setPlaying(false);
    shownPhase = -1;
    rebuildSectionControls();
    model.sectionChanged?.(state.section, state, api);
  }
  api.setSection = setSection;

  const resetBtn = $('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.tween = null;
      state.theta = 0;
      setPlaying(false);
    });
  }
  const peakBtn = $('peakBtn');
  if (peakBtn) {
    peakBtn.addEventListener('click', () => {
      state.tween = null;
      setPlaying(false);
      state.theta = mech.peakTheta ? mech.peakTheta(state) : 45;
    });
  }
  const viewBtn = $('viewBtn');
  if (viewBtn) {
    viewBtn.addEventListener('click', () => {
      model.toggleCamera?.(state, api);
      if (viewBtn) viewBtn.textContent = state.mech.topView ? '3D View' : 'Top / Front';
    });
  }
  const loopBtn = $('loopBtn');
  if (loopBtn) {
    loopBtn.addEventListener('click', () => {
      state.loopRun = !state.loopRun;
      loopBtn.classList.toggle('on', state.loopRun);
    });
  }

  document.querySelectorAll('.plot-tabs button').forEach((b) => {
    b.addEventListener('click', () => {
      state.plotMode = b.dataset.pm;
      document.querySelectorAll('.plot-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    });
  });

  document.querySelectorAll('.stage-jump').forEach((b) => {
    b.addEventListener('click', () => {
      state.tween = null;
      setPlaying(false);
      const kind = b.dataset.jump;
      if (kind === 'start') state.theta = 0;
      else if (kind === 'peak') state.theta = mech.peakTheta ? mech.peakTheta(state) : 45;
      else state.theta = mech.afterTheta ? mech.afterTheta(state) : 82;
    });
  });

  const secBtnEls = [...document.querySelectorAll('[data-sec]')];
  secBtnEls.forEach((b) => b.addEventListener('click', () => setSection(+b.dataset.sec)));

  const leftDrawer = $('leftDrawer');
  const collapseLeftBtn = $('collapseLeftBtn');
  const compactSecBar = $('compactSecBar');
  let leftCollapsed = q.get('panel') === 'collapsed';

  function setLeftCollapsed(collapsed) {
    leftCollapsed = !!collapsed;
    const activeCollapse = leftCollapsed && innerWidth > 960;
    document.body.classList.toggle('left-collapsed', activeCollapse);
    if (leftDrawer) leftDrawer.hidden = activeCollapse;
    if (compactSecBar) compactSecBar.hidden = !activeCollapse;
    if (collapseLeftBtn) collapseLeftBtn.setAttribute('aria-expanded', String(!activeCollapse));
    layout();
  }
  api.setLeftCollapsed = setLeftCollapsed;
  if (collapseLeftBtn) {
    collapseLeftBtn.addEventListener('click', () => setLeftCollapsed(!leftCollapsed));
  }

  document.querySelectorAll('#slowSeg button').forEach((b) => b.addEventListener('click', () => {
    state.slow = +b.dataset.s;
    document.querySelectorAll('#slowSeg button').forEach((x) => x.classList.toggle('on', x === b));
    const sv = $('slowVal'); if (sv) sv.textContent = `${speedLabel(state.slow)} speed`;
  }));

  function setLayerValue(k, val) {
    layers[k] = val;
    document.querySelectorAll(`.tog[data-layer="${k}"]`).forEach((b) => {
      b.classList.toggle('on', layers[k]);
      b.setAttribute('aria-pressed', String(layers[k]));
    });
    applyLayers();
  }
  api.setLayerValue = setLayerValue;

  document.querySelectorAll('.tog').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.layer;
    setLayerValue(k, !layers[k]);
  }));
  function syncModeButtons() {
    document.querySelectorAll('[data-imode="deform"]').forEach((b) => {
      const on = !!layers.deform;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-imode="stick"]').forEach((b) => {
      const on = !!layers.stick;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  api.syncModeButtons = syncModeButtons;

  document.querySelectorAll('[data-imode]').forEach((b) => {
    b.addEventListener('click', () => {
      const kind = b.dataset.imode;
      layers[kind] = !layers[kind];
      model.impactModeChanged?.(kind, layers[kind], state, api);
      syncModeButtons();
    });
  });

  function applyLayers() {
    for (const l of mech.layers || []) model.setLayer?.(l.key, layers[l.key]);
    stageEl.classList.toggle('no-callouts', !layers.callouts);
    controls.autoRotate = !!layers.orbit;
    syncModeButtons();
  }
  applyLayers();
  rebuildSectionControls();

  addEventListener('keydown', (e) => {
    if (e.target.closest('input, button, [tabindex]')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!state.playing && lab && state.theta >= CYCLE - 0.2) state.theta = 0;
      setPlaying(!state.playing);
    }
    if (e.key === 'r' || e.key === 'R') { state.theta = 0; setPlaying(false); }
    if (e.key === '[') setLeftCollapsed(!leftCollapsed);
    if (e.key >= '1' && e.key <= String(P.length)) setSection(+e.key - 1);
  });

  /* ---------------- phase panel / readouts ---------------- */
  let shownPhase = -1;
  const roBox = $('readout');
  const readoutEls = (model.readouts || []).map((r) => {
    if (!roBox) return null;
    const row = h(`<div><dt id="rdt_${esc(r.key || r.label)}">${esc(r.label)}</dt><dd></dd></div>`);
    roBox.appendChild(row);
    return { dt: row.firstChild, dd: row.lastChild };
  });

  function updatePanel() {
    const i = state.focus, phi = state.phi[i], s = phaseOf(phi);
    if (s !== shownPhase) {
      shownPhase = s;
      const d = P[s];
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set('phaseNum', String(s + 1).padStart(2, '0'));
      set('phaseName', d.name);
      set('phaseNick', `"${d.nick}"`);
      set('phaseText', d.text);
      set('chipPhase', d.name);
      document.body.style.setProperty('--accent', d.color);
      secBtnEls.forEach((btn) => btn.classList.toggle('on', +btn.dataset.sec === s));
    }
    const ctx = { phi, i, s: state, phase: s, api };
    (model.readouts || []).forEach((r, k) => {
      const pair = readoutEls[k]; if (!pair) return;
      if (r.labelFn) {
        const lbl = r.labelFn(ctx);
        if (pair.dt.textContent !== lbl) pair.dt.textContent = lbl;
      }
      const v = r.value(ctx);
      const text = typeof v === 'string' ? v : v.text;
      if (pair.dd.textContent !== text) pair.dd.textContent = text;
      pair.dd.className = (typeof v === 'object' && v.cls) || '';
    });
    const st = $('statusSpeed');
    if (st) {
      st.textContent = `Shown at ${speedLabel(state.slow)} speed`;
      $('statusPlay').textContent = state.scrubbing ? 'scrubbing' : state.playing ? 'running' : 'paused';
    }
    const cNote = $('chartNote');
    if (cNote && mech.timelineStatus) {
      const txt = mech.timelineStatus(state);
      if (cNote.textContent !== txt) cNote.textContent = txt;
    }
  }

  /* ---------------- timeline chart & scientific plot ---------------- */
  const chart = $('chart');
  const cctx = chart?.getContext('2d');
  const plot = $('plot');
  const pctx = plot?.getContext('2d');
  let chartW = 0, chartH = 0;

  function sizeCharts() {
    if (chart) {
      const r = chart.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio, 2);
      chartW = r.width; chartH = r.height;
      chart.width = Math.round(r.width * dpr); chart.height = Math.round(r.height * dpr);
      cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (plot) {
      const pr = plot.getBoundingClientRect();
      if (pr.width) { plot.width = Math.round(pr.width * 2); plot.height = Math.round(pr.height * 2); }
    }
  }

  const GUT = 44;
  function drawChart() {
    const W = chartW, H = chartH, ctx = cctx;
    if (!W || !ctx) return;
    ctx.clearRect(0, 0, W, H);
    const top = 3, axisH = 15, rowH = H - top - axisH;
    const xOf = (u) => GUT + (W - GUT - 8) * clamp01(u / CYCLE);

    ctx.font = '500 9.5px Geist Mono';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK_HEX;
    ctx.fillText('TIME', 4, top + rowH / 2);

    const stages = mech.timelineStages ? mech.timelineStages(state) : [{ label: 'RUN', from: 0, to: CYCLE, color: HUES.blue }];
    stages.forEach((st) => {
      const x0 = xOf(st.from), x1 = xOf(st.to);
      if (x1 <= x0 + 1) return;
      ctx.fillStyle = st.color;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(x0 + 0.8, top + 2, Math.max(1, x1 - x0 - 1.6), rowH - 4);
      ctx.globalAlpha = 1;
      const tw = ctx.measureText(st.label).width;
      if (x1 - x0 > tw + 10) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(st.label, x0 + 6, top + rowH / 2 + 0.5);
      }
    });

    const tMax = mech.totalTime ? mech.totalTime(state) : 2.4;
    ctx.strokeStyle = 'rgba(22,27,38,.4)'; ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(22,27,38,.55)';
    ctx.textAlign = 'center';
    for (let k = 0; k <= 6; k++) {
      const u = (k / 6) * CYCLE;
      const x = xOf(u);
      ctx.beginPath(); ctx.moveTo(x, H - axisH); ctx.lineTo(x, H - axisH + 4); ctx.stroke();
      const tSec = ((k / 6) * tMax).toFixed(2);
      ctx.fillText(`${tSec}s`, Math.min(Math.max(x, GUT + 14), W - 18), H - 5);
    }
    ctx.textAlign = 'left';

    const px = xOf(state.theta);
    ctx.strokeStyle = INK_HEX; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H - axisH + 2); ctx.stroke();
    ctx.fillStyle = INK_HEX;
    ctx.beginPath(); ctx.moveTo(px - 5, 0); ctx.lineTo(px + 5, 0); ctx.lineTo(px, 6.5); ctx.fill();
  }

  let scrubWasPlaying = false;
  function scrubAt(e) {
    const r = chart.getBoundingClientRect();
    state.theta = clamp01((e.clientX - r.left - GUT) / Math.max(1, r.width - GUT - 8)) * CYCLE;
  }
  if (chart) {
    chart.addEventListener('pointerdown', (e) => {
      chart.setPointerCapture(e.pointerId);
      state.scrubbing = true; state.tween = null;
      scrubWasPlaying = state.playing; setPlaying(false);
      scrubAt(e);
    });
    chart.addEventListener('pointermove', (e) => { if (state.scrubbing) scrubAt(e); });
    const endScrub = () => { if (!state.scrubbing) return; state.scrubbing = false; if (scrubWasPlaying) setPlaying(true); };
    chart.addEventListener('pointerup', endScrub);
    chart.addEventListener('pointercancel', endScrub);
  }

  function drawPlot() {
    if (!pctx || !plot) return;
    if (mech.drawCustomPlot) {
      mech.drawCustomPlot(pctx, plot.width, plot.height, state);
    }
  }

  /* ---------------- callouts ---------------- */
  const CALLOUTS = model.callouts || [];
  const calloutLayer = $('callouts');
  const leaderSvg = $('leaders');
  const SVGNS = 'http://www.w3.org/2000/svg';
  CALLOUTS.forEach((c) => {
    c.el = h(`<div class="callout"><span class="bn">${c.n}</span><span class="nm">${esc(c.name)}</span></div>`);
    calloutLayer.appendChild(c.el);
    c.line = document.createElementNS(SVGNS, 'polyline');
    c.line.setAttribute('fill', 'none');
    c.line.setAttribute('stroke', 'rgba(22,27,38,.62)');
    c.line.setAttribute('stroke-width', '1');
    leaderSvg.appendChild(c.line);
    c.dot = document.createElementNS(SVGNS, 'circle');
    c.dot.setAttribute('r', '2.4');
    c.dot.setAttribute('fill', INK_HEX);
    leaderSvg.appendChild(c.dot);
  });
  const cv3 = new THREE.Vector3();
  const BOX = Array.from({ length: 8 }, () => new THREE.Vector3());
  const toScreen = (v, W, H) => [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H];
  function footprint(W, H) {
    const [bmin, bmax] = mech.sectionBox ? mech.sectionBox(state) : V.box;
    let idx = 0;
    for (const x of [bmin[0], bmax[0]]) for (const y of [bmin[1], bmax[1]]) for (const z of [bmin[2], bmax[2]]) BOX[idx++].set(x, y, z);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    BOX.forEach((p) => { cv3.copy(p).project(camera); const [x, y] = toScreen(cv3, W, H); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
    return { minX, maxX, minY, maxY };
  }
  function placeCallouts(W, H) {
    if (!layers.callouts) return;
    const { minX, maxX, minY, maxY } = footprint(W, H);
    const compact = W < 700;
    const items = CALLOUTS.filter((c) => !compact || !mech.compactCallouts || mech.compactCallouts.includes(c.n));
    CALLOUTS.forEach((c) => { c.el.style.opacity = 0; c.line.style.opacity = 0; c.dot.style.opacity = 0; });
    const shown = [];
    items.forEach((c) => {
      if (c.nameFn) {
        const nm = c.nameFn(state);
        if (c.el.lastChild.textContent !== nm) c.el.lastChild.textContent = nm;
      }
      c.at(cv3, state); cv3.project(camera);
      if (cv3.z >= 1) return;
      [c.ax, c.ay] = toScreen(cv3, W, H);
      shown.push(c);
    });
    shown.sort((a, b) => a.ax - b.ax);
    const half = Math.ceil(shown.length / 2);
    const sides = { L: shown.slice(0, half), R: shown.slice(half) };
    const gap = compact ? 22 : 26;
    const wL = Math.max(0, ...sides.L.map((c) => c.el.offsetWidth));
    const wR = Math.max(0, ...sides.R.map((c) => c.el.offsetWidth));
    const fL = compact ? 4 : free.x, fR = compact ? W - 4 : free.x + free.w;
    const reach = figure ? 60 : 32;
    const colL = Math.max(fL + wL + 4, minX - (compact ? 4 : reach));
    const colR = Math.min(fR - wR - 4, maxX + (compact ? 4 : reach));
    const yTop = free.y + 8, yBot = free.y + free.h - 8;
    for (const [key, list] of Object.entries(sides)) {
      list.sort((a, b) => a.ay - b.ay);
      let y = -Infinity;
      list.forEach((c) => { c.ly = Math.max(c.ay, y + gap, yTop); y = c.ly; });
      const over = y - Math.min(yBot, Math.max(maxY, minY + list.length * gap) + 10);
      if (over > 0) list.forEach((c) => { c.ly -= over; });
      for (let k = list.length - 2; k >= 0; k--) list[k].ly = Math.min(list[k].ly, list[k + 1].ly - gap);
      list.forEach((c) => {
        const left = key === 'L';
        const colX = left ? colL : colR;
        c.el.classList.toggle('left', left);
        const ex = left ? colX - c.el.offsetWidth : colX;
        c.el.style.transform = `translate(${ex.toFixed(1)}px, ${(c.ly - 10).toFixed(1)}px)`;
        const elbow = left ? colX + 8 : colX - 8;
        c.line.setAttribute('points', `${c.ax.toFixed(1)},${c.ay.toFixed(1)} ${elbow.toFixed(1)},${c.ly.toFixed(1)} ${colX.toFixed(1)},${c.ly.toFixed(1)}`);
        c.dot.setAttribute('cx', c.ax.toFixed(1)); c.dot.setAttribute('cy', c.ay.toFixed(1));
        c.el.style.opacity = 1; c.line.style.opacity = 1; c.dot.style.opacity = 1;
      });
    }
  }

  /* ---------------- layout: centre the model in the free region ---------------- */
  let vw = 0, vh = 0, fitDist = 15;
  const free = { x: 0, y: 0, w: 0, h: 0 };
  function layout() {
    const r = stageEl.getBoundingClientRect();
    vw = r.width; vh = r.height;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    const activeCollapse = leftCollapsed && innerWidth > 960;
    document.body.classList.toggle('left-collapsed', activeCollapse);
    if (leftDrawer) leftDrawer.hidden = activeCollapse;
    if (compactSecBar) compactSecBar.hidden = !activeCollapse;
    if (collapseLeftBtn) collapseLeftBtn.setAttribute('aria-expanded', String(!activeCollapse));

    let fx = 0, fy = 0, fw = vw, fh = vh;
    const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    if (figure) {
      const card = rect('.card'), head = rect('.fig-head'), foot = rect('.fig-foot');
      fx = card.left - r.left + 12; fw = card.width - 24;
      fy = (head ? head.bottom : card.top) - r.top + 8;
      fh = (foot ? foot.top : card.bottom) - r.top - 8 - fy;
    } else if (innerWidth > 960) {
      const left = rect('#leftDrawer'), right = rect('.instr-panel'), head = rect('.topbar'), foot = rect('.chart-panel');
      fx = activeCollapse || !left || left.width < 5 ? 38 : (left.right + 30);
      fw = right.left - 12 - fx;
      const cBar = activeCollapse ? rect('#compactSecBar') : null;
      fy = (cBar && cBar.height ? cBar.bottom + 8 : head.bottom + 4);
      fh = foot.top - 8 - fy;
    }
    Object.assign(free, { x: fx, y: fy, w: fw, h: fh });
    const offX = (fx + fw / 2) - vw / 2, offY = (fy + fh / 2) - vh / 2;
    camera.setViewOffset(vw, vh, -offX, -offY, vw, vh);
    camera.updateProjectionMatrix();
    const vFov = camera.fov * D2R;
    const tanV = Math.tan(vFov / 2) * (fh / vh);
    const tanH = Math.tan(vFov / 2) * camera.aspect * (fw / vw);
    if (mech.sectionSpan) {
      const [rx0, ry0] = mech.sectionSpan(state);
      const scale = innerWidth < 700 ? 1.24 : figure ? 0.94 : 1.0;
      fitDist = Math.max((rx0 * scale) / Math.max(0.08, tanH), (ry0 * scale) / Math.max(0.08, tanV));
    } else {
      const baseRad = mech.sectionRadius ? mech.sectionRadius(state) : V.radius;
      const radius = innerWidth < 700 ? baseRad * 1.28 : figure ? baseRad * 0.96 : baseRad;
      fitDist = radius / Math.min(tanV, tanH);
    }
    fitDist = Math.min(Math.max(fitDist, controls.minDistance + 0.5), controls.maxDistance);
    kit.outlineMat.uniforms.uPx.value = (2 * Math.tan(vFov / 2) / vh) * 1.4;
    sizeCharts();
  }
  addEventListener('resize', layout);
  if (document.fonts) document.fonts.ready.then(layout);

  /* ---------------- loop ---------------- */
  const clock = new THREE.Clock();
  layout();
  camera.position.copy(TARGET).addScaledVector(VIEW_DIR, fitDist);
  let lastFit = fitDist;
  const tmpV = new THREE.Vector3();

  api.setCameraPose = (tx, ty, tz, dx, dy, dz) => {
    layout();
    lastFit = fitDist;
    controls.target.set(tx, ty, tz);
    tmpV.set(dx, dy, dz).normalize();
    camera.position.copy(controls.target).addScaledVector(tmpV, fitDist);
    controls.update();
  };

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (state.playing) {
      const tMax = mech.totalTime ? mech.totalTime(state) : 2.4;
      const unitsPerSec = CYCLE / tMax;
      state.theta += (unitsPerSec / state.slow) * dt;
      if (state.theta >= CYCLE) {
        if (state.loopRun) state.theta = mod(state.theta, CYCLE);
        else { state.theta = CYCLE; setPlaying(false); }
      }
    }
    for (let i = 0; i < N; i++) state.phi[i] = phiOf(i);
    model.pose(state.theta, dt, state);

    if (Math.abs(fitDist - lastFit) > 0.01) {
      tmpV.copy(camera.position).sub(controls.target).multiplyScalar(fitDist / lastFit);
      camera.position.copy(controls.target).add(tmpV);
      lastFit = fitDist;
    }
    controls.update();
    renderer.render(scene, camera);

    placeCallouts(vw, vh);
    model.afterRender?.(vw, vh, state);
    updatePanel();
    if (chart) drawChart();
    drawPlot();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__sheet = { state, model, mech, kit, api, setSection, setPlaying, layout };
  return window.__sheet;
}

/* =========================================================================
   DOM Builder
   ========================================================================= */
function buildDom(mech, figure) {
  const m = mech.meta, P = mech.phases;
  const layerBtns = [...(mech.layers || []), { key: 'callouts', label: 'Labels', on: true }]
    .map((l) => `<button class="tog${l.on !== false ? ' on' : ''}" data-layer="${l.key}" aria-pressed="${l.on !== false}">${esc(l.label)}</button>`).join('');
  const speeds = mech.speeds.map((s) => `<button data-s="${s}"${s === (mech.speed ?? mech.speeds[1] ?? mech.speeds[0]) ? ' class="on"' : ''}>${speedLabel(s)}</button>`).join('');

  const transport = `<div class="transport">
      <button class="tbtn" id="resetBtn" title="Reset to t = 0 (shortcut: R)" aria-label="Reset">${ICON.reset}</button>
      <button class="tbtn play paused" id="playBtn" title="Play / Pause experiment (Space)" aria-label="Play">${ICON.pause}${ICON.play}</button>
    </div>`;

  const stage = `<div class="stage" id="stage"><canvas id="gl" aria-label="${esc(m.alt || 'Interactive 3D model')}"></canvas><svg class="leaders" id="leaders"></svg><div class="callouts" id="callouts"></div><div class="vtags" id="vtags"></div></div>`;

  if (figure) {
    const figSecs = `<div class="seg" role="group" aria-label="Experiment">${P.map((p, k) => `<button type="button" data-sec="${k}"${k === 0 ? ' class="on"' : ''}>${esc(p.list)}</button>`).join('')}</div>`;
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="card" aria-hidden="true"></div>
      ${stage}
      <main class="fig">
        <header class="fig-head">
          <div class="status">
            <div><b id="statusSpeed">Shown at ${speedLabel(mech.speed ?? mech.speeds[0])} speed</b> &middot; <span id="statusPlay">paused</span></div>
            <div class="chip"><b id="chipPhase">${esc(P[0].name)}</b></div>
          </div>
          <div class="fig-title"><h1>${m.title}</h1><div class="toggles" role="group" aria-label="Layers">${layerBtns}</div></div>
        </header>
        <footer class="fig-foot">
          ${figSecs}
          ${transport}
          <div class="seg" id="slowSeg" role="group" aria-label="Speed">${speeds}</div>
          <div class="mini-acts">
            <button class="act sm" data-imode="deform" type="button" aria-pressed="false">Deform / Break</button>
            <button class="act sm" data-imode="stick" type="button" aria-pressed="false">Stick Together</button>
            <button class="act sm" id="peakBtn" type="button">Peak Δt</button>
            <button class="act sm" id="viewBtn" type="button">Top / Front</button>
            <button class="act sm" id="loopBtn" type="button">Loop</button>
          </div>
          <span class="orbit-hint">Drag to orbit 3D &middot; Scroll to zoom</span>
        </footer>
      </main>`);
    return;
  }

  const zones = (n, l) => Array.from({ length: n }, (_, i) => `<span>${l ? String.fromCharCode(65 + i) : i + 1}</span>`).join('');
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="sheet" aria-hidden="true">
      <div class="zones zones-top">${zones(8)}</div><div class="zones zones-bottom">${zones(8)}</div>
      <div class="zones zones-left">${zones(5, 1)}</div><div class="zones zones-right">${zones(5, 1)}</div>
    </div>
    ${stage}
    <button type="button" class="left-collapse-btn" id="collapseLeftBtn" aria-expanded="true" aria-controls="leftDrawer" aria-label="Experiment panel" title="Hide or show left panel (shortcut: [)">
      ${ICON.chevLeft}
      <span class="collapse-tag" aria-hidden="true">Panel</span>
    </button>
    <div class="compact-sec-bar" id="compactSecBar" hidden>
      <span class="lbl">Experiment</span>
      <div class="seg" role="group" aria-label="Choose experiment">
        ${P.map((p, k) => `<button type="button" data-sec="${k}">0${k + 1} &middot; ${esc(p.list)}</button>`).join('')}
      </div>
    </div>
    <main class="layout">
      <header class="topbar">
        <div class="fig-tag"><b>${esc(m.fig)}</b><span>${esc(m.caption)}</span></div>
        <div class="toggles" role="group" aria-label="Layers"><span class="lbl">Show</span>${layerBtns}</div>
      </header>
      <aside class="left-col" id="leftDrawer" aria-label="Experiment details">
        <section class="masthead"><h1>${m.title}</h1><p class="lede">${esc(m.lede)}</p></section>
        <section class="block phase-panel" aria-live="polite">
          <div class="block-head"><span class="ph-n">A</span><span>Choose experiment (1 - 5)</span></div>
          <ol class="phase-list" id="phaseList" role="list" style="grid-template-columns: repeat(${P.length}, 1fr)">
            ${P.map((p, k) => `<li><button type="button" class="phase-tab" data-sec="${k}" title="${esc(p.name)}"><i style="background:${p.color}" aria-hidden="true"></i><span>${esc(p.list)}</span></button></li>`).join('')}
          </ol>
          <div class="phase-now">
            <div class="phase-num" id="phaseNum">01</div>
            <div><div class="phase-name" id="phaseName">${esc(P[0].name)}</div><div class="phase-nick" id="phaseNick"></div></div>
          </div>
          <p class="phase-text" id="phaseText"></p>
          <dl class="readout" id="readout"></dl>
        </section>
      </aside>
      <section class="block instr-panel">
        <div class="block-head"><span class="ph-n">B</span><span>Parameters &amp; Live Graphs</span></div>
        <div class="mode-strip" role="group" aria-label="Collision behavior">
          <button type="button" class="mode-btn deform-btn" data-imode="deform" aria-pressed="false" title="Toggle crumple-zone deformation and parts breaking on impact">
            <span class="m-dot" aria-hidden="true"></span><span>Deform / Break</span>
          </button>
          <button type="button" class="mode-btn stick-btn" data-imode="stick" aria-pressed="false" title="Toggle objects locking and sticking together on impact">
            <span class="m-dot" aria-hidden="true"></span><span>Stick Together</span>
          </button>
        </div>
        <div class="preset-row" id="presetRow"></div>
        <div class="param-list" id="paramList"></div>
        <div class="plot-box">
          <div class="plot-bar">
            <div class="plot-tabs" role="group" aria-label="Graph mode">
              <button type="button" class="on" data-pm="force">F(t) Impulse</button>
              <button type="button" data-pm="momentum">p(t) Graph</button>
              <button type="button" data-pm="energy">Energy Bars</button>
            </div>
          </div>
          <canvas id="plot" width="560" height="260"></canvas>
        </div>
        <div class="lab-transport">
          ${transport}
          <div class="mini-acts">
            <button class="act sm" id="peakBtn" type="button" title="Jump directly to peak compression / mid-impact">Peak Δt</button>
            <button class="act sm" id="viewBtn" type="button" title="Toggle between 3D view and flat 2D projection">Top / Front</button>
            <button class="act sm" id="loopBtn" type="button" title="Loop the active experiment continuously">Loop</button>
          </div>
        </div>
        <div class="slow-row">
          <div class="seg" id="slowSeg" role="group" aria-label="Slow motion">${speeds}</div>
        </div>
        <div class="title-block" aria-label="Drawing information">
          <div class="tb-main"><span>Title</span><b>${esc(m.titleBlock.title)}</b></div>
          <div class="tb-grid">
            <div><span>Dwg no.</span><b>${esc(m.titleBlock.dwg)}</b></div>
            <div><span>Course</span><b>AP 1 &amp; C</b></div>
            <div><span>Sheet</span><b>1 / 1</b></div>
          </div>
        </div>
      </section>
      <section class="block chart-panel">
        <div class="block-head"><span class="ph-n">C</span><span>Scrubbable collision timeline</span>
          <div class="stage-jumps">
            <button type="button" class="stage-jump" data-jump="start">t = 0 (Before)</button>
            <button type="button" class="stage-jump" data-jump="peak">Mid-Contact (Δt)</button>
            <button type="button" class="stage-jump" data-jump="after">After</button>
          </div>
        </div>
        <canvas id="chart"></canvas>
        <p class="chart-note" id="chartNote"></p>
      </section>
    </main>`);
}
