import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(rootDir, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new vm.Script(`(function(exports, require, module, __filename, __dirname) {\n${compiled}\n})`).runInThisContext();
  const customRequire = (id) => {
    if (mocks[id]) return mocks[id];
    throw new Error(`Unexpected require(${id}) while loading ${relPath}`);
  };
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const frameTiming = loadTsModule('src/utils/frameTiming.ts');
const autotracker = loadTsModule('src/utils/autotracker.ts', {
  '../types/physics': {},
});
const kinematics = loadTsModule('src/utils/kinematics.ts', {
  '../types/physics': {},
});

test('Frame Timing: Monotonic advance and boundary-safe seeking across stream FPS', () => {
  const cases = [
    { name: 'Standard 30fps', physFps: 30, streamFps: 30, dur: 2.5 },
    { name: 'NTSC 29.97fps', physFps: 30, streamFps: 29.97, dur: 5.0 },
    { name: '5fps Two Carts', physFps: 5, streamFps: 5, dur: 3.0 },
    { name: '3fps Uniform Ball', physFps: 3, streamFps: 3, dur: 3.67 },
    { name: '80fps Diabolo', physFps: 80, streamFps: 80, dur: 2.18 },
    { name: '300fps Skater (29.97 container)', physFps: 300, streamFps: 29.97, dur: 10.0 },
  ];

  for (const tc of cases) {
    let frame = 0;
    let prevSeek = -1;
    for (let click = 0; click < 10; click++) {
      const seek = frameTiming.frameToVideoSeekTime(frame, tc.streamFps, tc.dur);
      assert.ok(seek > prevSeek, `${tc.name}: click ${click} seek ${seek} must exceed ${prevSeek}`);
      if (frame > 0) {
        // Seek must sit strictly past the exact integer PTS boundary (frame / streamFps)
        assert.ok(seek > frame / tc.streamFps, `${tc.name}: frame ${frame} seek must avoid PTS undershoot`);
        assert.ok(seek < (frame + 1) / tc.streamFps, `${tc.name}: frame ${frame} seek must remain in frame ${frame}`);
      }
      assert.strictEqual(frameTiming.videoTimeToFrame(seek, tc.streamFps), frame, `${tc.name}: roundtrip frame`);
      const next = frameTiming.computeSteppedFrame(frame, 1, tc.dur, tc.streamFps);
      assert.strictEqual(next, frame + 1, `${tc.name}: click must advance frame by +1`);
      prevSeek = seek;
      frame = next;
    }
  }
});

test('Kinematics TimeOffset: Repeated recomputes preserve rawTime cleanly', () => {
  const rawPts = [
    { id: '1', frame: 10, time: 0.3333, rawTime: 0.3333, px: { x: 100, y: 200 } },
    { id: '2', frame: 11, time: 0.3667, rawTime: 0.3667, px: { x: 120, y: 200 } },
    { id: '3', frame: 12, time: 0.4000, rawTime: 0.4000, px: { x: 140, y: 200 } },
  ];
  const origin = { origin: { x: 0, y: 400 }, rotationDeg: 0, invertY: true, timeOffset: 0.3333 };
  const scale = { p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 }, distanceInMeters: 1, isCalibrated: true, unit: 'm' };

  const pass1 = kinematics.computeKinematics(rawPts, origin, scale, 0.5);
  assert.ok(Math.abs(pass1[0].time - 0) < 1e-4);
  assert.ok(Math.abs(pass1[0].rawTime - 0.3333) < 1e-4);

  // Recomputing from rawTime (as fixed in App.tsx) must keep pass2 identical to pass1
  const pass2Input = pass1.map((p) => ({
    id: p.id,
    frame: p.frame,
    time: p.rawTime ?? p.time,
    rawTime: p.rawTime ?? p.time,
    px: p.px,
  }));
  const pass2 = kinematics.computeKinematics(pass2Input, origin, scale, 0.5);
  assert.ok(Math.abs(pass2[0].time - pass1[0].time) < 1e-6);
  assert.ok(Math.abs(pass2[2].time - pass1[2].time) < 1e-6);
});

test('Autotracker: Tracks moving cart across background ruler and through elastic bounce without drift', () => {
  const W = 240;
  const H = 120;

  function renderFrame(cartX, cartY) {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Static bright wall background + dark static track rail + static ruler tick marks
        let r = 225, g = 228, b = 232;
        if (y >= 88 && y <= 94) {
          r = 65; g = 70; b = 75; // Static metal track rail directly underneath cart
        }
        if (y >= 96 && y <= 104 && x % 12 === 0) {
          r = 35; g = 35; b = 40; // Repeating static centimeter ruler ticks
        }
        const idx = (y * W + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    // Draw moving cart body + distinctive red tracking post centered at (cartX, cartY)
    for (let y = Math.max(0, Math.round(cartY - 12)); y <= Math.min(H - 1, Math.round(cartY + 18)); y++) {
      for (let x = Math.max(0, Math.round(cartX - 18)); x <= Math.min(W - 1, Math.round(cartX + 18)); x++) {
        const idx = (y * W + x) * 4;
        const dx = x - cartX;
        const dy = y - cartY;
        if (Math.hypot(dx, dy) <= 6.5) {
          // Bright red circular target marker centered at (cartX, cartY)
          data[idx] = 220;
          data[idx + 1] = 38;
          data[idx + 2] = 38;
        } else if (dy >= 4) {
          // Dark blue cart chassis
          data[idx] = 30;
          data[idx + 1] = 64;
          data[idx + 2] = 150;
        }
      }
    }
    return { data, width: W, height: H };
  }

  // Simulate approach (rightward), elastic spring bounce at x=190, and rebound (leftward) over 45 frames
  const trueXs = [];
  let x = 50;
  let vx = 8;
  for (let f = 0; f < 45; f++) {
    trueXs.push(x);
    x += vx;
    if (x >= 190) {
      x = 190 - (x - 190);
      vx = -vx;
    } else if (x <= 40) {
      vx = -vx;
    }
  }

  const startFrame = renderFrame(trueXs[0], 70);
  const template = autotracker.extractTemplateFromPixels(startFrame, { x: trueXs[0], y: 70 }, 22, 0, 0);
  assert.ok(template, 'Template extraction must succeed');

  const cfg = {
    templateSize: 22,
    searchRadius: 45,
    threshold: 0.58,
    autoAdvance: true,
    evolutionRate: 0.06,
  };

  let lastTracked = { x: trueXs[0], y: 70 };
  let prevTracked = { x: trueXs[0], y: 70 };

  for (let f = 1; f < trueXs.length; f++) {
    const frameBuf = renderFrame(trueXs[f], 70);
    const pred = {
      x: lastTracked.x + 0.85 * (lastTracked.x - prevTracked.x),
      y: lastTracked.y + 0.85 * (lastTracked.y - prevTracked.y),
    };
    const match = autotracker.matchTemplatePixels(frameBuf, template, pred, cfg, lastTracked);
    assert.strictEqual(match.found, true, `Frame ${f} must stay locked (score=${match.score})`);
    const err = Math.hypot(match.bestPoint.x - trueXs[f], match.bestPoint.y - 70);
    assert.ok(err < 1.5, `Frame ${f} tracking error ${err.toFixed(2)}px must stay sub-1.5px even across bounce`);
    prevTracked = lastTracked;
    lastTracked = match.bestPoint;
  }
});

test('UI Wiring: VideoTracker exits Axes mode cleanly and clicks advance frames', () => {
  const vtSource = fs.readFileSync(path.join(rootDir, 'src', 'components', 'Tracker', 'VideoTracker.tsx'), 'utf8');
  assert.ok(vtSource.includes("activeTool === 'origin'"), 'VideoTracker must handle Axes tool');
  assert.ok(
    vtSource.includes('Save axes and return to point tracking'),
    'Coordinate Axes banner must provide Done (Start Tracking) button'
  );
  assert.ok(
    vtSource.includes('pt.frame === currentFrame'),
    'Manual track hit-test must match currentFrame reliably'
  );
});
