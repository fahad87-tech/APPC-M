/* =========================================================================
   Collisions Lab Controller: 3-Lane MagLev Sheet, Figure Card, Graphs & Scrub
   ========================================================================= */
import { makeKit, THREE, D2R, mod, clamp01, INK_HEX, PAPER_HEX, HUES } from './kit.js';

const ICON = {
  reset: '<svg viewBox="0 0 16 16"><path d="M2.5 8a5.5 5.5 0 1 1 1.6 3.9M2.5 8V4.5M2.5 8H6"/></svg>',
  stepBack: '<svg viewBox="0 0 16 16"><path d="M4 3.5v9M12.5 3.5L5.5 8l7 4.5z" fill="currentColor" stroke="none"/></svg>',
  stepFwd: '<svg viewBox="0 0 16 16"><path d="M12 3.5v9M3.5 3.5L10.5 8l-7 4.5z" fill="currentColor" stroke="none"/></svg>',
  play: '<svg class="i-play" viewBox="0 0 16 16"><path d="M4.5 3l9 5-9 5z"/></svg>',
  pause: '<svg class="i-pause" viewBox="0 0 16 16"><rect x="3.5" y="3" width="3" height="10"/><rect x="9.5" y="3" width="3" height="10"/></svg>',
  chevLeft: '<svg class="chev-ico" viewBox="0 0 16 16"><path d="M10 3.5L5.5 8 10 12.5"/></svg>',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const h = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
const speedLabel = (s) => (s === 1 ? '1x' : `1/${s}x`);

export function createSheet(mech) {
  const q = new URLSearchParams(location.search);
  const figure = (q.get('layout') || document.body.dataset.layout || mech.meta.layout || 'sheet') === 'figure';
  document.body.dataset.layout = figure ? 'figure' : 'sheet';
  document.title = mech.meta.pageTitle || document.title;

  buildDom(mech, figure);

  const stageEl = $('stage');
  const canvas = $('gl');
  const plotCanvas = $('plot');
  const chartCanvas = $('chart');
  const kit = makeKit(canvas);
  const { camera, renderer, controls, scene } = kit;

  const layers = {};
  for (const l of mech.layers || []) layers[l.key] = l.on !== false;
  layers.callouts = q.get('labels') !== '0';

  const V = mech.view || { target: [0, 0.25, 0], dir: [0.35, 3.6, 5.2], span: [7.6, 3.6], minDist: 4, maxDist: 38 };
  const TARGET = new THREE.Vector3(...V.target);
  const VIEW_DIR = new THREE.Vector3(...V.dir).normalize();
  controls.target.copy(TARGET);
  controls.minDistance = V.minDist;
  controls.maxDistance = V.maxDist;

  const state = {
    section: 0, // 0 = Elastic, 1 = Inelastic, 2 = Stick
    visibleLanes: [true, true, true],
    theta: 0,
    playing: false,
    slow: mech.speed ?? 5,
    plotMode: 'vel',
    plotProbe: null,
    plotSeries: {
      vel: { v1: true, v2: true, vcm: true, band: true },
      ke: { K1: true, K2: true, Ktot: true, Us: true, Eth: true, bar: true },
      mom: { p1: true, p2: true, ptot: true },
      force: { F: true, Jc: true, Jr: true },
      hyst: { load: true, unload: true, area: true },
    },
    presetKey: mech.defaultPreset || 'equalSwap',
    params: { ...(mech.defaultParams || { m1: 2.0, m2: 2.0, v1i: 4.0, v2i: 0.0, e: 0.55 }) },
    layers,
    mech: {},
  };

  const api = {};
  const model = mech.build(kit, api, state);

  // ---------- Stage Size & Camera Fitting ----------
  let vw = 0, vh = 0, fitDist = 18;
  const free = { x: 0, y: 0, w: 0, h: 0 };
  let leftCollapsed = q.get('panel') === 'collapsed';
  const leftDrawer = $('leftDrawer');
  const collapseLeftBtn = $('collapseLeftBtn');
  const compactSecBar = $('compactSecBar');

  function layout() {
    const r = stageEl.getBoundingClientRect();
    vw = r.width; vh = r.height;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;

    const activeCollapse = leftCollapsed && innerWidth > 960 && !figure;
    document.body.classList.toggle('left-collapsed', activeCollapse);
    if (leftDrawer) leftDrawer.hidden = activeCollapse;
    if (compactSecBar) compactSecBar.hidden = !activeCollapse;
    if (collapseLeftBtn) collapseLeftBtn.setAttribute('aria-expanded', String(!activeCollapse));

    let fx = 0, fy = 0, fw = vw, fh = vh;
    const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    if (figure) {
      const card = rect('.card'), head = rect('.fig-head'), foot = rect('.fig-foot');
      fx = card.left - r.left + 14; fw = card.width - 28;
      fy = (head ? head.bottom : card.top) - r.top + 8;
      fh = (foot ? foot.top : card.bottom) - r.top - 8 - fy;
    } else if (innerWidth > 960) {
      const left = rect('#leftDrawer'), right = rect('.instr-panel'), head = rect('.topbar'), foot = rect('.chart-panel');
      fx = activeCollapse || !left || left.width < 5 ? 38 : (left.right + 18);
      fw = right.left - 14 - fx;
      fy = head.bottom + 4;
      fh = foot.top - 8 - fy;
    }
    Object.assign(free, { x: fx, y: fy, w: fw, h: fh });
    const offX = (fx + fw / 2) - vw / 2;
    const offY = (fy + fh / 2) - vh / 2;
    camera.setViewOffset(vw, vh, -offX, -offY, vw, vh);
    camera.updateProjectionMatrix();

    const vFov = camera.fov * D2R;
    const tanV = Math.tan(vFov / 2) * (fh / vh);
    const tanH = Math.tan(vFov / 2) * camera.aspect * (fw / vw);
    const [rx0, ry0] = model.getSpan ? model.getSpan(state) : V.span;
    const scale = innerWidth < 700 ? 1.18 : figure ? 0.94 : 1.0;
    fitDist = Math.max((rx0 * scale) / Math.max(0.08, tanH), (ry0 * scale) / Math.max(0.08, tanV));
    fitDist = Math.min(Math.max(fitDist, controls.minDistance + 0.5), controls.maxDistance);
    kit.outlineMat.uniforms.uPx.value = (2 * Math.tan(vFov / 2) / vh) * 1.35;
    sizeCanvases();
  }
  api.layout = layout;
  api.getFreeRect = () => free;

  function sizeCanvases() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (plotCanvas) {
      const pr = plotCanvas.getBoundingClientRect();
      if (pr.width > 10 && pr.height > 10) {
        plotCanvas.width = Math.round(pr.width * dpr);
        plotCanvas.height = Math.round(pr.height * dpr);
      }
    }
    if (chartCanvas) {
      const cr = chartCanvas.getBoundingClientRect();
      if (cr.width > 10 && cr.height > 10) {
        chartCanvas.width = Math.round(cr.width * dpr);
        chartCanvas.height = Math.round(cr.height * dpr);
      }
    }
  }
  addEventListener('resize', layout);
  if (document.fonts) document.fonts.ready.then(layout);

  // ---------- Play / Pause / Step / Scrub ----------
  const playBtn = $('playBtn');
  function setPlaying(p) {
    if (p && state.theta >= Math.PI * 2 - 1e-4) state.theta = 0;
    state.playing = !!p;
    if (playBtn) {
      playBtn.classList.toggle('paused', !state.playing);
      playBtn.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
    }
    const sp = $('statusPlay');
    if (sp) sp.textContent = state.playing ? 'running' : 'paused';
  }
  api.setPlaying = setPlaying;

  playBtn?.addEventListener('click', () => setPlaying(!state.playing));
  $('resetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    state.theta = 0;
    model.resetRun?.(state);
  });
  $('stepBackBtn')?.addEventListener('click', () => {
    setPlaying(false);
    state.theta = Math.max(0, state.theta - (Math.PI * 2) / 40);
  });
  $('stepFwdBtn')?.addEventListener('click', () => {
    setPlaying(false);
    state.theta = Math.min(Math.PI * 2, state.theta + (Math.PI * 2) / 40);
  });

  document.querySelectorAll('.stage-jump').forEach((b) => {
    b.addEventListener('click', () => {
      setPlaying(false);
      const frac = parseFloat(b.dataset.frac);
      state.theta = clamp01(frac) * Math.PI * 2;
      model.resetRun?.(state);
    });
  });

  // Timeline drag scrubbing
  if (chartCanvas) {
    let scrubbing = false;
    const scrubAt = (e) => {
      const r = chartCanvas.getBoundingClientRect();
      const padL = 10, padR = 10;
      const u = clamp01((e.clientX - r.left - padL) / Math.max(10, r.width - padL - padR));
      state.theta = u * Math.PI * 2;
      model.resetRun?.(state);
    };
    chartCanvas.addEventListener('pointerdown', (e) => {
      scrubbing = true;
      setPlaying(false);
      chartCanvas.setPointerCapture(e.pointerId);
      scrubAt(e);
    });
    chartCanvas.addEventListener('pointermove', (e) => { if (scrubbing) scrubAt(e); });
    const stopScrub = () => { scrubbing = false; };
    chartCanvas.addEventListener('pointerup', stopScrub);
    chartCanvas.addEventListener('pointercancel', stopScrub);
  }

  // Interactive tap / drag inspection on graph canvas
  if (plotCanvas) {
    let probing = false;
    let moved = false;
    let tappedSamePin = false;
    let downX = 0, downY = 0;
    const canvasCoords = (e) => {
      const r = plotCanvas.getBoundingClientRect();
      return [
        ((e.clientX - r.left) / Math.max(1, r.width)) * plotCanvas.width,
        ((e.clientY - r.top) / Math.max(1, r.height)) * plotCanvas.height,
      ];
    };
    const pickAt = (cx, cy) => mech.pickPlotPoint?.(cx, cy, plotCanvas.width, plotCanvas.height, state) || null;
    plotCanvas.addEventListener('pointerdown', (e) => {
      const [cx, cy] = canvasCoords(e);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const prev = state.plotProbe;
      tappedSamePin = !!(prev && prev.mode === state.plotMode && prev.lastPx !== undefined && Math.hypot(cx - prev.lastPx, cy - prev.lastPy) <= 14 * dpr);
      downX = cx; downY = cy; moved = false;
      const hit = pickAt(cx, cy);
      if (hit) {
        state.plotProbe = hit;
        probing = true;
        plotCanvas.setPointerCapture(e.pointerId);
      } else {
        state.plotProbe = null;
        probing = false;
      }
    });
    plotCanvas.addEventListener('pointermove', (e) => {
      if (!probing) return;
      const [cx, cy] = canvasCoords(e);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (Math.hypot(cx - downX, cy - downY) > 6 * dpr) moved = true;
      const hit = pickAt(cx, cy);
      if (hit) state.plotProbe = hit;
    });
    const stopProbe = () => {
      if (probing && !moved && tappedSamePin) state.plotProbe = null;
      probing = false;
    };
    plotCanvas.addEventListener('pointerup', stopProbe);
    plotCanvas.addEventListener('pointercancel', stopProbe);
  }

  // ---------- Lane Focus (0 = Elastic, 1 = Inelastic, 2 = Stick) & Per-Track Toggles ----------
  function syncVisibleLaneUi() {
    const cnt = state.visibleLanes.filter(Boolean).length;
    document.querySelectorAll('[data-vis-lane]').forEach((b) => {
      const on = !!state.visibleLanes[+b.dataset.visLane];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    layers.compare3 = cnt > 1;
    document.querySelectorAll('.tog[data-layer="compare3"]').forEach((b) => {
      b.classList.toggle('on', layers.compare3);
      b.setAttribute('aria-pressed', String(layers.compare3));
    });
    const cBtn = $('compareBtn');
    if (cBtn) {
      cBtn.textContent = cnt === 3 ? 'Tracks: All 3 (3/3)' : cnt === 2 ? 'Show All 3 (2/3)' : 'Show All 3 (1/3)';
      cBtn.classList.toggle('on', cnt === 3);
      cBtn.setAttribute('aria-pressed', String(cnt === 3));
    }
  }

  function setVisibleLanes(arr) {
    const next = [!!arr[0], !!arr[1], !!arr[2]];
    if (!next.some(Boolean)) return;
    state.visibleLanes = next;
    if (!state.visibleLanes[state.section]) {
      state.section = state.visibleLanes.findIndex(Boolean);
      document.querySelectorAll('[data-lane]').forEach((b) => {
        const on = +b.dataset.lane === state.section;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      syncPhaseHeader();
    }
    syncVisibleLaneUi();
    model.lanesVisChanged?.(state, api);
    layout();
  }
  api.setVisibleLanes = setVisibleLanes;

  function toggleLaneVisible(idx) {
    const cnt = state.visibleLanes.filter(Boolean).length;
    if (state.visibleLanes[idx] && cnt <= 1) return; // keep at least 1 track visible
    const next = state.visibleLanes.slice();
    next[idx] = !next[idx];
    setVisibleLanes(next);
  }
  api.toggleLaneVisible = toggleLaneVisible;

  document.querySelectorAll('[data-vis-lane]').forEach((b) => {
    b.addEventListener('click', () => toggleLaneVisible(+b.dataset.visLane));
  });

  function setFocusLane(idx) {
    const nextIdx = Math.max(0, Math.min(2, idx | 0));
    state.section = nextIdx;
    const cnt = state.visibleLanes.filter(Boolean).length;
    if (cnt === 1) {
      // In single-track mode, keep single mode and switch which track is shown
      state.visibleLanes = [0, 1, 2].map((i) => i === nextIdx);
    } else if (!state.visibleLanes[nextIdx]) {
      // If user explicitly selects a hidden lane in 2-track mode, turn it back on
      state.visibleLanes[nextIdx] = true;
    }
    document.querySelectorAll('[data-lane]').forEach((b) => {
      const on = +b.dataset.lane === state.section;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    syncVisibleLaneUi();
    syncPhaseHeader();
    model.focusChanged?.(state, api);
    layout();
  }
  api.setFocusLane = setFocusLane;

  document.querySelectorAll('[data-lane]').forEach((b) => {
    b.addEventListener('click', () => setFocusLane(+b.dataset.lane));
  });

  function syncPhaseHeader() {
    const info = mech.lanes?.[state.section];
    if (!info) return;
    const pNum = $('phaseNum'), pName = $('phaseName'), pNick = $('phaseNick'), pText = $('phaseText');
    const cPhase = $('chipPhase');
    if (pNum) { pNum.textContent = info.num; pNum.style.setProperty('--accent', info.color); }
    if (pName) pName.textContent = info.title;
    if (pNick) { pNick.textContent = info.subtitle; pNick.style.setProperty('--accent', info.color); }
    if (pText) pText.textContent = info.body;
    if (cPhase) cPhase.textContent = info.title;
  }

  // ---------- Presets & Parameter Sliders ----------
  const presetRow = $('presetRow');
  const paramList = $('paramList');
  const sliderRefs = {};

  function buildSliders() {
    if (!paramList) return;
    paramList.innerHTML = '';
    for (const spec of mech.paramSpecs || []) {
      const val = state.params[spec.key];
      const div = h(`
        <div class="p-ctrl">
          <div class="p-row"><label for="param_${spec.key}">${esc(spec.label)}</label><span id="val_${spec.key}"></span></div>
          <input type="range" id="param_${spec.key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${val}">
        </div>`);
      paramList.appendChild(div);
      const inp = div.querySelector('input');
      const out = div.querySelector('span');
      sliderRefs[spec.key] = { inp, out, spec };
      inp.addEventListener('input', () => {
        state.params[spec.key] = +inp.value;
        state.presetKey = '';
        syncPresetButtons();
        syncSliderVisuals();
        model.paramsChanged?.(state, api);
      });
    }
    syncSliderVisuals();
  }

  function syncSliderVisuals() {
    for (const [key, ref] of Object.entries(sliderRefs)) {
      const v = state.params[key];
      ref.inp.value = v;
      const pct = ((v - +ref.inp.min) / (+ref.inp.max - +ref.inp.min)) * 100;
      ref.inp.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      ref.out.textContent = ref.spec.fmt(v);
    }
  }

  function syncPresetButtons() {
    presetRow?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.preset === state.presetKey);
    });
  }

  if (presetRow) {
    for (const p of mech.presets || []) {
      const btn = h(`<button type="button" class="preset-btn" data-preset="${esc(p.key)}" title="${esc(p.hint || p.label)}">${esc(p.label)}</button>`);
      btn.addEventListener('click', () => {
        setPlaying(false);
        state.theta = 0;
        state.presetKey = p.key;
        Object.assign(state.params, p.params);
        if (p.focusLane !== undefined) setFocusLane(p.focusLane);
        syncPresetButtons();
        syncSliderVisuals();
        model.paramsChanged?.(state, api);
      });
      presetRow.appendChild(btn);
    }
    syncPresetButtons();
  }
  buildSliders();

  // ---------- Plot Tabs, Interactive Legend Toggles, Speed & Quick Buttons ----------
  const plotLegendEl = $('plotLegend');
  function syncPlotLegend() {
    if (!plotLegendEl) return;
    const defs = mech.plotLegendDefs?.[state.plotMode] || [];
    const visMap = state.plotSeries[state.plotMode] || (state.plotSeries[state.plotMode] = {});
    plotLegendEl.innerHTML = defs.map((d) => {
      const on = visMap[d.key] !== false;
      const swCls = d.style === 'dash' ? 'sw-dash' : d.style === 'fill' ? 'sw-fill' : 'sw-solid';
      return `<button type="button" class="leg-btn${on ? '' : ' off'}" data-series="${esc(d.key)}" aria-pressed="${on}" style="color:${d.color}" title="Click to toggle ${esc(d.label)}">` +
        `<i class="${swCls}"></i><span>${esc(d.label)}</span></button>`;
    }).join('');
    plotLegendEl.querySelectorAll('[data-series]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.series;
        const activeCnt = defs.filter((x) => visMap[x.key] !== false).length;
        if (visMap[k] !== false && activeCnt <= 1) return; // never blank entire chart
        visMap[k] = visMap[k] === false;
        syncPlotLegend();
      });
    });
  }
  syncPlotLegend();

  document.querySelectorAll('.plot-tabs button').forEach((b) => {
    b.addEventListener('click', () => {
      state.plotMode = b.dataset.pm;
      state.plotProbe = null;
      document.querySelectorAll('.plot-tabs button').forEach((x) => x.classList.toggle('on', x === b));
      const note = $('plotNote');
      if (note && mech.plotNotes) note.textContent = mech.plotNotes[state.plotMode] || '';
      syncPlotLegend();
    });
  });

  document.querySelectorAll('#slowSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      state.slow = +b.dataset.s;
      document.querySelectorAll('#slowSeg button').forEach((x) => x.classList.toggle('on', x === b));
      const ss = $('statusSpeed');
      if (ss) ss.textContent = `Sim ${speedLabel(state.slow)} speed`;
    });
  });

  // ---------- Left Drawer Collapse & Layer Toggles ----------
  function setLeftCollapsed(collapsed) {
    leftCollapsed = !!collapsed;
    layout();
  }
  collapseLeftBtn?.addEventListener('click', () => setLeftCollapsed(!leftCollapsed));

  function syncQuickActions() {
    syncVisibleLaneUi();
    const fBtn = $('comFrameBtn');
    if (fBtn) {
      fBtn.textContent = `COM Frame: ${layers.comFrame ? 'ON' : 'OFF'}`;
      fBtn.classList.toggle('on', !!layers.comFrame);
      fBtn.setAttribute('aria-pressed', String(!!layers.comFrame));
    }
  }

  function applyLayers() {
    for (const l of mech.layers || []) model.setLayer?.(l.key, layers[l.key], state);
    stageEl.classList.toggle('no-callouts', !layers.callouts);
    syncQuickActions();
    layout();
  }

  function setLayerValue(k, val) {
    layers[k] = !!val;
    document.querySelectorAll(`.tog[data-layer="${k}"]`).forEach((b) => {
      b.classList.toggle('on', layers[k]);
      b.setAttribute('aria-pressed', String(layers[k]));
    });
    if (k === 'comFrame') model.setComFrame?.(layers[k], state, api);
    if (k === 'compare3') {
      state.visibleLanes = layers[k] ? [true, true, true] : [0, 1, 2].map((i) => i === state.section);
      model.lanesVisChanged?.(state, api);
    }
    applyLayers();
  }
  api.setLayerValue = setLayerValue;

  document.querySelectorAll('.tog').forEach((b) => {
    b.addEventListener('click', () => setLayerValue(b.dataset.layer, !layers[b.dataset.layer]));
  });
  $('compareBtn')?.addEventListener('click', () => {
    const cnt = state.visibleLanes.filter(Boolean).length;
    setLayerValue('compare3', cnt < 3);
  });
  $('comFrameBtn')?.addEventListener('click', () => setLayerValue('comFrame', !layers.comFrame));
  applyLayers();
  syncPhaseHeader();

  // ---------- Expand / Back to Panel Graph Toggle ----------
  let plotExpanded = false;
  const plotExpandBtn = $('plotExpandBtn');
  function setPlotExpanded(on) {
    plotExpanded = !!on;
    document.body.classList.toggle('plot-expanded', plotExpanded);
    if (plotExpandBtn) {
      plotExpandBtn.textContent = plotExpanded ? 'Back to Panel ⤡' : 'Expand ⤢';
      plotExpandBtn.setAttribute('aria-expanded', String(plotExpanded));
    }
    sizeCanvases();
    requestAnimationFrame(() => sizeCanvases());
  }
  api.setPlotExpanded = setPlotExpanded;
  plotExpandBtn?.addEventListener('click', () => setPlotExpanded(!plotExpanded));

  // Keyboard shortcuts
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, button, [tabindex]')) return;
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
    if (e.key === 'r' || e.key === 'R') { setPlaying(false); state.theta = 0; model.resetRun?.(state); }
    if (e.key === '1') setFocusLane(0);
    if (e.key === '2') setFocusLane(1);
    if (e.key === '3') setFocusLane(2);
    if (e.key === 'c' || e.key === 'C') setLayerValue('compare3', !layers.compare3);
    if (e.key === 'f' || e.key === 'F') setLayerValue('comFrame', !layers.comFrame);
    if (e.key === 'g' || e.key === 'G') setLayerValue('strobe', !layers.strobe);
    if (e.key === 'l' || e.key === 'L') setLayerValue('callouts', !layers.callouts);
    if (e.key === 'e' || e.key === 'E') setPlotExpanded(!plotExpanded);
    if (e.key === 'Escape') {
      if (plotExpanded) setPlotExpanded(false);
      else if (state.plotProbe) state.plotProbe = null;
    }
    if (e.key === '[') setLeftCollapsed(!leftCollapsed);
  });

  // ---------- Readouts & Frame Loop ----------
  const roBox = $('readout');
  const readoutEls = (model.readouts || []).map((r) => {
    if (!roBox) return null;
    const row = h(`<div><dt>${esc(r.label)}</dt><dd></dd></div>`);
    roBox.appendChild(row);
    return { dt: row.firstChild, dd: row.lastChild };
  });

  function updatePanel() {
    const ctx = { s: state, api };
    (model.readouts || []).forEach((r, k) => {
      const pair = readoutEls[k];
      if (!pair) return;
      const v = r.value(ctx);
      if (v && typeof v === 'object') {
        pair.dd.textContent = v.text;
        pair.dd.className = v.cls || '';
      } else {
        pair.dd.textContent = v;
        pair.dd.className = '';
      }
    });
    if (figure) {
      const st = $('statusLine');
      if (st && mech.timelineStatus) st.textContent = mech.timelineStatus(state);
    }
  }

  function drawPlot() {
    if (!plotCanvas) return;
    const ctx = plotCanvas.getContext('2d');
    const W = plotCanvas.width, H = plotCanvas.height;
    if (W < 10 || H < 10) return;
    mech.drawCustomPlot?.(ctx, W, H, state);
  }

  function drawTimeline() {
    if (!chartCanvas) return;
    const ctx = chartCanvas.getContext('2d');
    const W = chartCanvas.width, H = chartCanvas.height;
    if (W < 10 || H < 10) return;
    mech.drawTimeline?.(ctx, W, H, state);
  }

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
      const cycleSec = 2.0; // physical timeline length
      const dTheta = (dt / (state.slow * cycleSec)) * (Math.PI * 2);
      state.theta += dTheta;
      if (state.theta >= Math.PI * 2) {
        state.theta = Math.PI * 2;
        setPlaying(false);
      }
    }

    model.pose(state.theta, dt, state);

    if (Math.abs(fitDist - lastFit) > 0.01) {
      tmpV.copy(camera.position).sub(controls.target).multiplyScalar(fitDist / lastFit);
      camera.position.copy(controls.target).add(tmpV);
      lastFit = fitDist;
    }
    controls.update();
    renderer.render(scene, camera);

    model.afterRender?.(vw, vh, state);
    updatePanel();
    drawPlot();
    drawTimeline();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__sheet = { state, model, mech, kit, api, setPlaying, setFocusLane, layout };
  return window.__sheet;
}

/* =========================================================================
   DOM Builder
   ========================================================================= */
function buildDom(mech, figure) {
  const m = mech.meta;
  const layerBtns = [...(mech.layers || []), { key: 'callouts', label: 'Labels', on: true }]
    .map((l) => `<button class="tog${l.on !== false ? ' on' : ''}" data-layer="${l.key}" aria-pressed="${l.on !== false}">${esc(l.label)}</button>`).join('');
  const speeds = mech.speeds.map((s) => `<button data-s="${s}"${s === (mech.speed ?? 5) ? ' class="on"' : ''}>${speedLabel(s)}</button>`).join('');

  const transport = `<div class="transport">
      <button class="tbtn" id="resetBtn" title="Reset to t = 0 (R)" aria-label="Reset">${ICON.reset}</button>
      <button class="tbtn" id="stepBackBtn" title="Step back" aria-label="Step back">${ICON.stepBack}</button>
      <button class="tbtn play paused" id="playBtn" title="Play / Pause (Space)" aria-label="Play">${ICON.pause}${ICON.play}</button>
      <button class="tbtn" id="stepFwdBtn" title="Step forward" aria-label="Step forward">${ICON.stepFwd}</button>
    </div>`;

  const stage = `<div class="stage" id="stage"><canvas id="gl" aria-label="${esc(m.alt || 'Interactive 3D collisions lab')}"></canvas><svg class="leaders" id="leaders"></svg><div class="callouts" id="callouts"></div><div class="vtags" id="vtags"></div></div>`;

  const laneBtns = (mech.lanes || []).map((ln, idx) =>
    `<button type="button" class="lane-tab${idx === 0 ? ' on' : ''}" data-lane="${idx}" aria-pressed="${idx === 0}"><i style="background:${ln.color}"></i><span>${esc(ln.short)}</span></button>`
  ).join('');

  const visBarHtml = `<div class="lane-vis-bar" id="laneVisBar" role="group" aria-label="Visible collision tracks">${(mech.lanes || []).map((ln, idx) =>
    `<button type="button" class="vis-tog on" data-vis-lane="${idx}" aria-pressed="true" title="Show or hide ${esc(ln.short)} track"><i style="background:${ln.color}"></i><span>${esc(ln.short)}</span></button>`
  ).join('')}</div>`;

  if (figure) {
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="card" aria-hidden="true"></div>
      ${stage}
      <main class="fig">
        <header class="fig-head">
          <div class="status">
            <div><b id="statusSpeed">Sim 1/${mech.speed}x speed</b> &middot; <span id="statusPlay">paused</span></div>
            <div class="chip">Focus: <b id="chipPhase">Elastic (e = 1.00)</b></div>
            <div id="statusLine" style="margin-top:4px;font-size:10.5px;"></div>
          </div>
          <div class="fig-title"><h1>${m.title}</h1><div class="toggles" role="group" aria-label="Layers">${layerBtns}</div></div>
        </header>
        <footer class="fig-foot">
          ${transport}
          <div class="seg slow-seg" id="slowSeg" role="group" aria-label="Speed">${speeds}</div>
          <div class="seg" role="group" aria-label="Visible tracks">${(mech.lanes || []).map((ln, idx) => `<button type="button" class="on" data-vis-lane="${idx}" aria-pressed="true">${esc(ln.short)}</button>`).join('')}</div>
          <button type="button" class="act sm em-on" id="comFrameBtn" aria-pressed="false">COM Frame: OFF</button>
          <span class="orbit-hint">Drag to orbit &middot; Scroll to zoom</span>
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
    <button type="button" class="left-collapse-btn" id="collapseLeftBtn" aria-expanded="true" aria-controls="leftDrawer" aria-label="Controls panel" title="Hide or show left panel (shortcut: [)">
      ${ICON.chevLeft}
      <span class="collapse-tag" aria-hidden="true">Panel</span>
    </button>
    <div class="compact-sec-bar" id="compactSecBar" hidden role="group" aria-label="Focus collision lane">
      ${(mech.lanes || []).map((ln, idx) => `<button type="button" class="${idx === 0 ? 'on' : ''}" data-lane="${idx}">${esc(ln.short)}</button>`).join('')}
    </div>
    <main class="layout">
      <header class="topbar">
        <div class="fig-tag"><b>${esc(m.fig)}</b><span>${esc(m.caption)}</span></div>
        <div class="toggles" role="group" aria-label="Layers"><span class="lbl">Show</span>${layerBtns}</div>
      </header>
      <aside class="left-col" id="leftDrawer" aria-label="Collision regime and parameters">
        <section class="masthead"><h1>${m.title}</h1><p class="lede">${esc(m.lede)}</p></section>
        <section class="block" aria-live="polite">
          <div class="block-head"><span class="ph-n">A</span><span>Regime, Masses &amp; Velocities</span></div>
          <div class="phase-now">
            <span class="phase-num" id="phaseNum">01</span>
            <div>
              <div class="phase-name" id="phaseName">Elastic (e = 1.00)</div>
              <div class="phase-nick" id="phaseNick">equal mass -> velocity swap</div>
            </div>
          </div>
          <p class="phase-text" id="phaseText"></p>
          <div class="lane-tabs" id="laneTabs" role="group" aria-label="Focus collision type">${laneBtns}</div>
          <div class="preset-row" id="presetRow"></div>
          <div class="param-list" id="paramList"></div>
          <dl class="readout" id="readout"></dl>
        </section>
      </aside>
      <section class="block instr-panel">
        <div class="block-head"><span class="ph-n">B</span><span>Transfer Graphs &amp; Slow-Mo Controls</span></div>
        <div class="plot-card">
          <div class="plot-card-bar">
            <div class="plot-tabs" role="group" aria-label="Graph mode">
              <button type="button" class="on" data-pm="vel">v(t)</button>
              <button type="button" data-pm="ke">K(t)</button>
              <button type="button" data-pm="mom">p(t)</button>
              <button type="button" data-pm="force">F(t)</button>
              <button type="button" data-pm="hyst">F(Δx)</button>
            </div>
            <button type="button" class="plot-exp-btn" id="plotExpandBtn" aria-expanded="false" title="Enlarge graph or return it to the panel (shortcut: E)">Expand ⤢</button>
          </div>
          <div class="plot-box">
            <div class="plot-legend" id="plotLegend" role="group" aria-label="Graph series visibility"></div>
            <canvas id="plot" width="560" height="252"></canvas>
            <p class="plot-note" id="plotNote">${esc(mech.plotNotes?.vel || '')}</p>
          </div>
        </div>
        ${visBarHtml}
        <div class="quick-actions">
          <button type="button" class="act on" id="compareBtn" aria-pressed="true" title="Show all 3 collision tracks or isolate one (shortcut: C)">Tracks: All 3 (3/3)</button>
          <button type="button" class="act em-on" id="comFrameBtn" aria-pressed="false" title="Lock camera to the moving Center-of-Mass frame (shortcut: F)">COM Frame: OFF</button>
        </div>
        <div class="lab-transport">
          ${transport}
          <div class="seg slow-seg" id="slowSeg" role="group" aria-label="Playback speed">${speeds}</div>
        </div>
        <div class="title-block" aria-label="Drawing information">
          <div class="tb-main"><span>Title</span><b>${esc(m.titleBlock.title)}</b></div>
          <div class="tb-grid">
            <div><span>Dwg no.</span><b>${esc(m.titleBlock.dwg)}</b></div>
            <div><span>Course</span><b>${esc(m.titleBlock.course || 'AP 1 & C')}</b></div>
            <div><span>Sheet</span><b>1 / 1</b></div>
          </div>
        </div>
      </section>
      <section class="block chart-panel">
        <div class="block-head"><span class="ph-n">C</span><span>Scrubbable Contact Window &amp; Energy / Velocity Transfer</span>
          <div class="stage-jumps">
            <button type="button" class="stage-jump" data-frac="0">t = 0</button>
            <button type="button" class="stage-jump" data-frac="0.38">Contact t₀</button>
            <button type="button" class="stage-jump" data-frac="0.49">Peak Δt (v_cm)</button>
            <button type="button" class="stage-jump" data-frac="0.88">After</button>
          </div>
        </div>
        <canvas id="chart" width="1200" height="96" aria-label="Collision timeline — drag to scrub"></canvas>
        <div class="transfer-strip" id="transferStrip"></div>
      </section>
    </main>`);
}
