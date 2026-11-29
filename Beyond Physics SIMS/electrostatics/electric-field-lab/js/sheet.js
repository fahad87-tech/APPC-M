/* =========================================================================
   Inkworks Shell (Electric Field & Superposition Sandbox edition)
   ========================================================================= */
import { makeKit, THREE, D2R, mod, clamp01, INK_HEX, PAPER_HEX, HUES } from './kit.js';

const $ = (id) => document.getElementById(id);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = {
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/></svg>',
  pause: '<svg viewBox="0 0 24 24" class="i-pause" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24" class="i-play" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>',
  chevLeft: '<svg viewBox="0 0 24 24" class="chev-ico" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
};
const speedLabel = (s) => (s >= 1 ? (s === 1 ? '1x' : `1/${s}x`) : `${Math.round(1 / s)}x`);

export function createSheet(mech, { layout: forcedLayout } = {}) {
  const q = new URLSearchParams(location.search);
  const layoutName = forcedLayout || q.get('layout') || document.body.dataset.layout || mech.meta.layout || 'sheet';
  document.body.dataset.layout = layoutName;
  const figure = layoutName === 'figure';
  if (mech.meta.pageTitle) document.title = mech.meta.pageTitle;

  buildDom(mech, figure);

  /* ---------------- state ---------------- */
  const layers = { callouts: true, orbit: false };
  (mech.layers || []).forEach((l) => { layers[l.key] = l.on !== false; });

  const state = {
    theta: 0,
    playing: false,
    plotMode: 'field',
    sliceMode: 'x',
    q0Sign: 1,
    q0Mag: 1.0,
    slow: mech.speed ?? 1,
    layers,
    mech: {},
  };

  const api = { state };

  /* ---------------- 3D ---------------- */
  const stageEl = $('stage');
  const kit = makeKit($('gl'));
  const { renderer, scene, camera, controls } = kit;
  const V = mech.view;
  const TARGET = new THREE.Vector3(...V.target);
  const VIEW_DIR = new THREE.Vector3(...V.dir).normalize();
  controls.target.copy(TARGET);
  controls.minDistance = V.minDist ?? 4;
  controls.maxDistance = V.maxDist ?? 36;

  const model = mech.build(kit, api);
  if (model.root && !model.root.parent) scene.add(model.root);
  model.pose(0, 0, state);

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
  setPlaying(false);

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      setPlaying(!state.playing);
    });
  }

  const resetBtn = $('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      setPlaying(false);
      model.resetSim?.(state, api);
    });
  }

  // Stampers
  const stamperRow = $('stamperRow');
  if (stamperRow && mech.stampers) {
    stamperRow.innerHTML = mech.stampers.map((st, k) =>
      `<button type="button" class="preset-btn${k === 0 ? ' on' : ''}" data-stamp="${esc(st.key)}">${esc(st.name)}</button>`
    ).join('');
    stamperRow.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPlaying(false);
        stamperRow.querySelectorAll('.preset-btn').forEach((b) => b.classList.toggle('on', b === btn));
        model.applyStamper?.(btn.dataset.stamp, state, api);
      });
    });
  }

  api.clearStamperActive = () => {
    stamperRow?.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('on'));
  };

  // Clear charges
  $('clearChargesBtn')?.addEventListener('click', () => {
    setPlaying(false);
    api.clearStamperActive();
    model.clearCharges?.(state, api);
  });

  // Charge pool drag-or-click spawn (both Left Drawer & Floating Dock)
  document.querySelectorAll('[data-spawn]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      model.beginPoolSpawn?.(+btn.dataset.spawn, e, state, api);
    });
  });

  // Selected charge inspector buttons
  $('selDecBtn')?.addEventListener('click', () => model.editSelected?.('dec', state, api));
  $('selFlipBtn')?.addEventListener('click', () => model.editSelected?.('flip', state, api));
  $('selIncBtn')?.addEventListener('click', () => model.editSelected?.('inc', state, api));
  $('selDelBtn')?.addEventListener('click', () => model.editSelected?.('del', state, api));

  // Equipotential, 3D field & 3D voltage hills buttons
  $('drawVBtn')?.addEventListener('click', () => model.drawVoltageAtP?.(state, api));
  $('clickVBtn')?.addEventListener('click', () => model.toggleClickV?.(state, api));
  $('autoVBtn')?.addEventListener('click', () => model.toggleAutoV?.(state, api));
  $('clearVBtn')?.addEventListener('click', () => model.clearContours?.(state, api));
  $('hillsBtn')?.addEventListener('click', () => model.toggleHills?.(state, api));
  $('viewBtn')?.addEventListener('click', () => model.toggleCamera?.(state, api));
  $('field3dBtn')?.addEventListener('click', () => setLayerValue('field3d', !layers.field3d));
  $('dock3dBtn')?.addEventListener('click', () => setLayerValue('field3d', !layers.field3d));
  $('dockLabelsBtn')?.addEventListener('click', () => setLayerValue('callouts', !layers.callouts));

  const pyRange = $('pyRange');
  const pyVal = $('pyVal');
  const pyBox = $('pyBox');
  function syncPySlider(v = +(pyRange?.value ?? 0)) {
    if (pyRange) {
      pyRange.value = v;
      const pct = ((v - +pyRange.min) / (+pyRange.max - +pyRange.min)) * 100;
      pyRange.style.setProperty('--fill', `${pct.toFixed(1)}%`);
    }
    if (pyVal) pyVal.textContent = `${v >= 0 ? '+' : ''}${v.toFixed(2)} m`;
  }
  api.syncPySlider = syncPySlider;
  if (pyRange) {
    pyRange.addEventListener('input', () => {
      const v = +pyRange.value;
      syncPySlider(v);
      model.setProbeY?.(v, state, api);
    });
    syncPySlider(0);
  }
  $('pyZeroBtn')?.addEventListener('click', () => {
    syncPySlider(0);
    model.setProbeY?.(0, state, api);
  });

  function sync3DControls() {
    const on = !!layers.field3d;
    const fBtn = $('field3dBtn');
    if (fBtn) {
      fBtn.textContent = `3D Field: ${on ? 'ON' : 'OFF'}`;
      fBtn.classList.toggle('on', on);
      fBtn.setAttribute('aria-pressed', String(on));
    }
    const dBtn = $('dock3dBtn');
    if (dBtn) {
      dBtn.textContent = `3D: ${on ? 'ON' : 'OFF'}`;
      dBtn.classList.toggle('on', on);
      dBtn.setAttribute('aria-pressed', String(on));
    }
    const lBtn = $('dockLabelsBtn');
    if (lBtn) {
      const lOn = layers.callouts !== false;
      lBtn.textContent = `Labels: ${lOn ? 'ON' : 'OFF'}`;
      lBtn.classList.toggle('on', lOn);
      lBtn.setAttribute('aria-pressed', String(lOn));
    }
    if (pyBox) pyBox.hidden = !on;
  }
  api.sync3DControls = sync3DControls;

  // Center P & Null finder
  document.querySelectorAll('[data-center-p]').forEach((b) => {
    b.addEventListener('click', () => {
      setPlaying(false);
      model.centerProbe?.(state, api);
    });
  });
  $('findNullBtn')?.addEventListener('click', () => {
    setPlaying(false);
    model.findNullNearP?.(state, api);
  });

  // Test charge q0 polarity & magnitude
  document.querySelectorAll('#q0Seg button').forEach((b) => {
    b.addEventListener('click', () => {
      state.q0Sign = +b.dataset.qs;
      document.querySelectorAll('#q0Seg button').forEach((x) => x.classList.toggle('on', x === b));
      model.q0Changed?.(state, api);
    });
  });
  const q0Range = $('q0Range');
  const q0Val = $('q0Val');
  if (q0Range) {
    const syncQ0Slider = () => {
      const v = +q0Range.value;
      state.q0Mag = v;
      const pct = ((v - +q0Range.min) / (+q0Range.max - +q0Range.min)) * 100;
      q0Range.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      if (q0Val) q0Val.textContent = `${v.toFixed(1)} μC`;
    };
    q0Range.addEventListener('input', () => {
      syncQ0Slider();
      model.q0Changed?.(state, api);
    });
    syncQ0Slider();
  }

  // Slice axis buttons
  document.querySelectorAll('#sliceSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      state.sliceMode = b.dataset.slice;
      document.querySelectorAll('#sliceSeg button').forEach((x) => x.classList.toggle('on', x === b));
      model.sliceChanged?.(state, api);
    });
  });

  // Plot tabs
  document.querySelectorAll('.plot-tabs button').forEach((b) => {
    b.addEventListener('click', () => {
      state.plotMode = b.dataset.pm;
      document.querySelectorAll('.plot-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    });
  });

  // Speed selector
  document.querySelectorAll('#slowSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      state.slow = +b.dataset.s;
      document.querySelectorAll('#slowSeg button').forEach((x) => x.classList.toggle('on', x === b));
      const sv = $('slowVal');
      if (sv) sv.textContent = `${speedLabel(state.slow)} speed`;
    });
  });

  // Collapsible left drawer
  const leftDrawer = $('leftDrawer');
  const collapseLeftBtn = $('collapseLeftBtn');
  let leftCollapsed = q.get('panel') === 'collapsed';
  function setLeftCollapsed(collapsed) {
    leftCollapsed = !!collapsed;
    const activeCollapse = leftCollapsed && innerWidth > 960;
    document.body.classList.toggle('left-collapsed', activeCollapse);
    if (leftDrawer) leftDrawer.hidden = activeCollapse;
    if (collapseLeftBtn) collapseLeftBtn.setAttribute('aria-expanded', String(!activeCollapse));
    layout();
  }
  api.setLeftCollapsed = setLeftCollapsed;
  collapseLeftBtn?.addEventListener('click', () => setLeftCollapsed(!leftCollapsed));

  // Layer toggles
  function applyLayers() {
    for (const l of mech.layers || []) model.setLayer?.(l.key, layers[l.key]);
    stageEl.classList.toggle('no-callouts', !layers.callouts);
    controls.autoRotate = !!layers.orbit;
    sync3DControls();
  }
  function setLayerValue(k, val) {
    layers[k] = val;
    document.querySelectorAll(`.tog[data-layer="${k}"]`).forEach((b) => {
      b.classList.toggle('on', layers[k]);
      b.setAttribute('aria-pressed', String(layers[k]));
    });
    if (k === 'field3d') model.setField3D?.(val, state, api);
    applyLayers();
  }
  api.setLayerValue = setLayerValue;
  document.querySelectorAll('.tog').forEach((b) => {
    b.addEventListener('click', () => {
      if (b.dataset.layer === 'fieldLines' && state.mech) {
        state.mech.userToggledFieldLines = true;
      }
      setLayerValue(b.dataset.layer, !layers[b.dataset.layer]);
    });
  });
  applyLayers();

  // Keyboard shortcuts
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, button, [tabindex]')) return;
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
    if (e.key === 'r' || e.key === 'R') { setPlaying(false); model.resetSim?.(state, api); }
    if (e.key === 'v' || e.key === 'V') { model.drawVoltageAtP?.(state, api); }
    if (e.key === 'h' || e.key === 'H') { model.toggleHills?.(state, api); }
    if (e.key === 'd' || e.key === 'D' || e.key === '3') { setLayerValue('field3d', !layers.field3d); }
    if (e.key === 'l' || e.key === 'L') { setLayerValue('callouts', !layers.callouts); }
    if (e.key === '[') setLeftCollapsed(!leftCollapsed);
    if (e.key === 'Delete' || e.key === 'Backspace') model.editSelected?.('del', state, api);
  });

  /* ---------------- readouts & UI sync ---------------- */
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
      st.textContent = `Sim ${speedLabel(state.slow)} speed`;
      $('statusPlay').textContent = state.playing ? 'running q0' : 'paused';
    }
    const cNote = $('chartNote');
    if (cNote && mech.timelineStatus) {
      const txt = mech.timelineStatus(state);
      if (cNote.textContent !== txt) cNote.textContent = txt;
    }
  }

  /* ---------------- scientific plot ---------------- */
  const plot = $('plot');
  const pctx = plot?.getContext('2d');
  function sizeCharts() {
    if (plot) {
      const pr = plot.getBoundingClientRect();
      if (pr.width) { plot.width = Math.round(pr.width * 2); plot.height = Math.round(pr.height * 2); }
    }
  }
  function drawPlot() {
    if (!pctx || !plot) return;
    mech.drawCustomPlot?.(pctx, plot.width, plot.height, state);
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
    c.line.setAttribute('stroke', 'rgba(22,27,38,.58)');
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
    const [bmin, bmax] = V.box;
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
      if (c.ax < free.x - 10 || c.ax > free.x + free.w + 10) return;
      shown.push(c);
    });
    shown.sort((a, b) => a.ax - b.ax);
    const half = Math.ceil(shown.length / 2);
    const sides = { L: shown.slice(0, half), R: shown.slice(half) };
    const gap = compact ? 22 : 26;
    const wL = Math.max(0, ...sides.L.map((c) => c.el.offsetWidth));
    const wR = Math.max(0, ...sides.R.map((c) => c.el.offsetWidth));
    const fL = compact ? 4 : free.x, fR = compact ? W - 4 : free.x + free.w;
    const colL = Math.max(fL + wL + 4, minX - (compact ? 4 : 18));
    const colR = Math.min(fR - wR - 4, maxX + (compact ? 4 : 18));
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

  /* ---------------- layout ---------------- */
  let vw = 0, vh = 0, fitDist = 15;
  const free = { x: 0, y: 0, w: 0, h: 0 };
  const stageDock = $('stageChargeDock');

  function layout() {
    const r = stageEl.getBoundingClientRect();
    vw = r.width; vh = r.height;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    const activeCollapse = leftCollapsed && innerWidth > 960;
    document.body.classList.toggle('left-collapsed', activeCollapse);
    if (leftDrawer) leftDrawer.hidden = activeCollapse;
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
      fx = activeCollapse || !left || left.width < 5 ? 38 : (left.right + 22);
      fw = right.left - 12 - fx;
      fy = head.bottom + 4;
      fh = foot.top - 8 - fy;
      if (stageDock) {
        stageDock.style.left = `${(fx + fw / 2).toFixed(1)}px`;
        stageDock.style.top = `${Math.max(fy + 8, foot.top - 46).toFixed(1)}px`;
      }
    }
    Object.assign(free, { x: fx, y: fy, w: fw, h: fh });
    const offX = (fx + fw / 2) - vw / 2, offY = (fy + fh / 2) - vh / 2;
    camera.setViewOffset(vw, vh, -offX, -offY, vw, vh);
    camera.updateProjectionMatrix();
    const vFov = camera.fov * D2R;
    const tanV = Math.tan(vFov / 2) * (fh / vh);
    const tanH = Math.tan(vFov / 2) * camera.aspect * (fw / vw);
    const [rx0, ry0] = V.span;
    const scale = innerWidth < 700 ? 1.24 : figure ? 0.94 : 1.0;
    fitDist = Math.max((rx0 * scale) / Math.max(0.08, tanH), (ry0 * scale) / Math.max(0.08, tanV));
    fitDist = Math.min(Math.max(fitDist, controls.minDistance + 0.5), controls.maxDistance);
    kit.outlineMat.uniforms.uPx.value = (2 * Math.tan(vFov / 2) / vh) * 1.35;
    sizeCharts();
  }
  api.layout = layout;
  api.getFreeRect = () => free;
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
      model.stepSim?.(dt / state.slow, state, api);
    }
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
    drawPlot();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__sheet = { state, model, mech, kit, api, setPlaying, layout };
  return window.__sheet;
}

/* =========================================================================
   DOM Builder
   ========================================================================= */
function buildDom(mech, figure) {
  const m = mech.meta;
  const layerBtns = [...(mech.layers || []), { key: 'callouts', label: 'Labels', on: true }]
    .map((l) => `<button class="tog${l.on !== false ? ' on' : ''}" data-layer="${l.key}" aria-pressed="${l.on !== false}">${esc(l.label)}</button>`).join('');
  const speeds = mech.speeds.map((s) => `<button data-s="${s}"${s === (mech.speed ?? 1) ? ' class="on"' : ''}>${speedLabel(s)}</button>`).join('');

  const transport = `<div class="transport">
      <button class="tbtn" id="resetBtn" title="Reset test charge q0 back to point P (shortcut: R)" aria-label="Reset">${ICON.reset}</button>
      <button class="tbtn play paused" id="playBtn" title="Release / Pause test charge q0 under F = q0·E (Space)" aria-label="Play">${ICON.pause}${ICON.play}</button>
    </div>`;

  const stage = `<div class="stage" id="stage"><canvas id="gl" aria-label="${esc(m.alt || 'Interactive 3D electric field sandbox')}"></canvas><svg class="leaders" id="leaders"></svg><div class="callouts" id="callouts"></div><div class="vtags" id="vtags"></div></div>`;

  if (figure) {
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="card" aria-hidden="true"></div>
      ${stage}
      <main class="fig">
        <header class="fig-head">
          <div class="status">
            <div><b id="statusSpeed">Sim 1x speed</b> &middot; <span id="statusPlay">paused</span></div>
            <div class="chip"><b id="chipPhase">Superposition Sandbox</b></div>
          </div>
          <div class="fig-title"><h1>${m.title}</h1><div class="toggles" role="group" aria-label="Layers">${layerBtns}</div></div>
        </header>
        <footer class="fig-foot">
          <button class="pool-bin pos-bin" data-spawn="1" type="button"><span class="qbadge">+</span><span>+q</span></button>
          <button class="pool-bin neg-bin" data-spawn="-1" type="button"><span class="qbadge">&minus;</span><span>&minus;q</span></button>
          ${transport}
          <div class="seg slow-seg" id="slowSeg" role="group" aria-label="Speed">${speeds}</div>
          <button class="act sm em-on" id="drawVBtn" type="button">Draw V at P</button>
          <button class="act sm mode3d-on" id="field3dBtn" type="button" aria-pressed="false">3D Field: OFF</button>
          <button class="act sm hills-on" id="hillsBtn" type="button" aria-pressed="false">3D Hills: OFF</button>
          <button class="act sm" id="viewBtn" type="button">View: Top 2D</button>
          <span class="orbit-hint">Drag charges or P &middot; Right-drag: orbit 3D</span>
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
    <div class="stage-dock" id="stageChargeDock" aria-label="Quick charge pool">
      <button type="button" class="pool-bin pos-bin" data-spawn="1" title="Click or drag onto the grid to add +1 μC"><span class="qbadge">+</span><span>+q</span></button>
      <button type="button" class="pool-bin neg-bin" data-spawn="-1" title="Click or drag onto the grid to add -1 μC"><span class="qbadge">&minus;</span><span>&minus;q</span></button>
      <button type="button" class="act sm mode3d-on" id="dock3dBtn" aria-pressed="false" title="Toggle full 3D volumetric field tubes, 3D vector lattice, and 3D point P elevation (shortcut: D)">3D: OFF</button>
      <button type="button" class="act sm on" id="dockLabelsBtn" aria-pressed="true" title="Show or hide all stage labels (shortcut: L)">Labels: ON</button>
      <button type="button" class="act sm" data-center-p="1" title="Move measurement target P to (0, 0)">Center P</button>
      <div class="trash-drop" id="trashDrop" hidden>Drop here to delete</div>
    </div>
    <main class="layout">
      <header class="topbar">
        <div class="fig-tag"><b>${esc(m.fig)}</b><span>${esc(m.caption)}</span></div>
        <div class="toggles" role="group" aria-label="Layers"><span class="lbl">Show</span>${layerBtns}</div>
      </header>
      <aside class="left-col" id="leftDrawer" aria-label="Charge pool and field measurements">
        <section class="masthead"><h1>${m.title}</h1><p class="lede">${esc(m.lede)}</p></section>
        <section class="block" aria-live="polite">
          <div class="block-head"><span class="ph-n">A</span><span>Charge Pool &amp; Geometry</span></div>
          <div class="charge-pool">
            <button type="button" class="pool-bin pos-bin" data-spawn="1" title="Click or drag onto grid to place +1 μC"><span class="qbadge">+</span><span>+q</span></button>
            <button type="button" class="pool-bin neg-bin" data-spawn="-1" title="Click or drag onto grid to place -1 μC"><span class="qbadge">&minus;</span><span>&minus;q</span></button>
            <button type="button" class="pool-clear" id="clearChargesBtn" title="Remove all charges">Clear</button>
          </div>
          <div class="preset-row" id="stamperRow"></div>
          <div class="sel-inspector" id="selInspector">
            <div class="sel-head"><span id="selTitle">No charge selected</span><span id="selCoords"></span></div>
            <p class="sel-hint" id="selHint">Click any charge to adjust &mu;C or drag it; drag P crosshair to measure anywhere.</p>
            <div class="sel-btns" id="selBtns" hidden>
              <button type="button" id="selDecBtn">&minus;1 &mu;C</button>
              <button type="button" id="selFlipBtn">Flip +/&minus;</button>
              <button type="button" id="selIncBtn">+1 &mu;C</button>
              <button type="button" id="selDelBtn" class="danger">Delete</button>
            </div>
          </div>
          <dl class="readout" id="readout"></dl>
        </section>
      </aside>
      <section class="block instr-panel">
        <div class="block-head"><span class="ph-n">B</span><span>Equipotentials, Hills &amp; Test Charge</span></div>
        <div class="eq-grid">
          <button type="button" class="act em-on" id="drawVBtn" title="Stamp an equipotential contour at target P (shortcut: V)">Draw V at P</button>
          <button type="button" class="act em-on" id="clickVBtn" aria-pressed="false" title="Click anywhere on the grid to stamp an equipotential">Click-to-V: OFF</button>
          <button type="button" class="act em-on" id="autoVBtn" aria-pressed="false" title="Show 7 live equipotential contours">Auto V Map: OFF</button>
          <button type="button" class="act" id="clearVBtn" title="Clear stamped equipotential contours">Clear V</button>
          <button type="button" class="act mode3d-on" id="field3dBtn" aria-pressed="false" title="Toggle full 3D volumetric field tubes, 3D vector lattice, 3D equipotential shells, and y_P height (shortcut: D)">3D Field: OFF</button>
          <button type="button" class="act hills-on" id="hillsBtn" aria-pressed="false" title="Lift grid into 3D Potential Hills & Wells (shortcut: H)">3D Hills: OFF</button>
          <button type="button" class="act" id="viewBtn" title="Switch between overhead 2D view and tilted 3D perspective">View: Top 2D</button>
          <button type="button" class="act" data-center-p="1" title="Move measurement target P to (0, 0)">Center P (0,0)</button>
        </div>
        <div class="py-box" id="pyBox" hidden>
          <div class="py-row">
            <label for="pyRange">Point P height y_P</label>
            <button type="button" class="py-zero" id="pyZeroBtn" title="Reset y_P to 0">y=0</button>
            <span id="pyVal">+0.00 m</span>
          </div>
          <input type="range" id="pyRange" min="-2.5" max="2.5" step="0.25" value="0">
        </div>
        <div class="q0-box">
          <div class="q0-top">
            <div class="seg seg-sm" id="q0Seg" role="group" aria-label="Test charge sign">
              <button type="button" class="on" data-qs="1">+q0</button>
              <button type="button" data-qs="-1">&minus;q0</button>
            </div>
            <div class="seg seg-sm" id="sliceSeg" role="group" aria-label="Graph slice axis">
              <button type="button" class="on" data-slice="x">Slice X</button>
              <button type="button" data-slice="z">Slice Z</button>
              <button type="button" data-slice="p">P-Line</button>
            </div>
          </div>
          <div class="p-ctrl">
            <div class="p-row"><label for="q0Range">Test charge |q0|</label><span id="q0Val">1.0 &mu;C</span></div>
            <input type="range" id="q0Range" min="0.5" max="3.0" step="0.5" value="1.0">
          </div>
        </div>
        <div class="plot-box">
          <div class="plot-tabs" role="group" aria-label="Graph mode">
            <button type="button" class="on" data-pm="field">E(s) Profile</button>
            <button type="button" data-pm="potential">V(s) Potential</button>
            <button type="button" data-pm="energy">Energy (q0)</button>
          </div>
          <canvas id="plot" width="560" height="245"></canvas>
        </div>
        <div class="lab-transport">
          ${transport}
          <div class="seg slow-seg" id="slowSeg" role="group" aria-label="Playback speed">${speeds}</div>
        </div>
        <div class="title-block" aria-label="Drawing information">
          <div class="tb-main"><span>Title</span><b>${esc(m.titleBlock.title)}</b></div>
          <div class="tb-grid">
            <div><span>Dwg no.</span><b>${esc(m.titleBlock.dwg)}</b></div>
            <div><span>Course</span><b>AP 2 &amp; C</b></div>
            <div><span>Sheet</span><b>1 / 1</b></div>
          </div>
        </div>
      </section>
      <section class="block chart-panel">
        <div class="block-head"><span class="ph-n">C</span><span>Dotted-Line Distance &amp; Vector Superposition Breakdown at P</span>
          <div class="stage-jumps">
            <button type="button" class="stage-jump" data-center-p="1">Center P (0,0)</button>
            <button type="button" class="stage-jump" id="findNullBtn" title="Search near P for a null point where E_net = 0">Snap P to E=0</button>
          </div>
        </div>
        <div class="super-strip" id="superStrip"></div>
        <p class="chart-note" id="chartNote"></p>
      </section>
    </main>`);
}
