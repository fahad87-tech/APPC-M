import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import katex from 'katex';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(rootDir, relPath);
  let source = fs.readFileSync(fullPath, 'utf8');
  source = source.replace(/import\.meta/g, '({})');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new vm.Script(`(function(exports, require, module, __filename, __dirname) {\n${compiled}\n})`).runInThisContext();
  const customRequire = (id) => {
    if (mocks[id] !== undefined) return mocks[id];
    if (id === './regression') return loadTsModule('src/utils/regression.ts', mocks);
    throw new Error(`Unexpected require(${id}) while loading ${relPath}`);
  };
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const videoLibrary = loadTsModule('src/utils/videoLibrary.ts', { '../types/physics': {} });
const labTemplates = loadTsModule('src/data/labTemplates.ts', { '../types/physics': {} });
const mathRenderer = loadTsModule('src/components/Common/MathRenderer.tsx', {
  react: { default: {}, useMemo: (fn) => fn() },
  katex,
});
const notebookGraph = loadTsModule('src/utils/notebookGraphCapture.ts', {
  '../types/physics': {},
  '../data/labTemplates': labTemplates,
});

test('Lab Notebook: All 77 experiments map explicitly to matching course worksheets (0 fallbacks)', () => {
  const allVideos = videoLibrary.ALL_LOCAL_EXPERIMENT_VIDEOS;
  assert.equal(allVideos.length, 77, 'Expected 77 total experiment entries');

  for (const sample of allVideos) {
    const template = labTemplates.getLabTemplateForSample(sample.id);
    assert.ok(
      template.matchingSampleIds.includes(sample.id),
      `Experiment ${sample.id} (${sample.category}) fell back instead of matching an explicit template (got ${template.id})`
    );
    const isHonorsSample = Boolean(sample.courseTags?.includes('Honors Physics'));
    const isHonorsTemplate = template.id.startsWith('honors-');
    assert.equal(
      isHonorsTemplate,
      isHonorsSample,
      `Course mismatch for ${sample.id}: sample isHonors=${isHonorsSample}, template=${template.id}`
    );
  }
});

test('MathRenderer: Plain English prose is never converted to KaTeX, and all 28 lab templates have 0 KaTeX errors', () => {
  const plainProse = "1. Pre-Lab Hypothesis: What happens to vx when 100% of energy stays <k> and 't' > 0?\nNext line.";
  const renderedProse = mathRenderer.renderMathContentToHtml(plainProse, false);
  assert.equal(renderedProse.includes('katex'), false, 'Plain prose must never be passed into KaTeX');
  assert.ok(renderedProse.includes('1. Pre-Lab Hypothesis:'), 'Must not truncate first/last 2 chars');
  assert.ok(renderedProse.includes('&lt;k&gt;') && renderedProse.includes('<br />'), 'Must escape HTML and preserve newlines');

  const displayMath = mathRenderer.renderMathContentToHtml('Energy: $$E_k = \\frac{1}{2}mv^2$$ (100% conserved)', false);
  assert.ok(displayMath.includes('katex-display'), '$$...$$ must render display KaTeX');
  assert.ok(displayMath.includes('(100% conserved)'), 'Surrounding prose must stay readable');

  for (const tmpl of labTemplates.LAB_WORKSHEET_TEMPLATES) {
    const checks = [
      ...tmpl.objectives.map((s) => [s, false, 'objective']),
      [tmpl.theorySummary, false, 'theorySummary'],
      ...tmpl.relevantFormulas.map((s) => [s, true, 'formula']),
      ...tmpl.questions.flatMap((q) => [[q.prompt, false, 'prompt'], ...(q.hint ? [[q.hint, false, 'hint']] : [])]),
    ];
    for (const [text, isBlock, kind] of checks) {
      const html = mathRenderer.renderMathContentToHtml(text, isBlock);
      assert.equal(
        html.includes('katex-error'),
        false,
        `KaTeX error in ${tmpl.id} (${kind}): ${text}\nHTML: ${html}`
      );
      if (isBlock) {
        assert.ok(html.includes('katex'), `Formula block in ${tmpl.id} must render KaTeX: ${text}`);
      }
    }
  }
});

test('Lab Notebook: Offscreen graph snapshot computes fit & metadata cleanly even without DOM chart', () => {
  const tmpl = labTemplates.getLabTemplateForSample('tracker-bouncing-cart-spring');
  const dummySeries = [
    {
      id: 'series-1',
      name: 'Cart',
      color: '#2563eb',
      mass: 0.5,
      visible: true,
      points: [
        { id: '1', frame: 0, time: 0.0, px: { x: 0, y: 0 }, x: 0.0, y: 0.2, vx: -0.5, vy: 0, v: 0.5, px_m: -0.25 },
        { id: '2', frame: 1, time: 0.1, px: { x: 10, y: 0 }, x: 0.05, y: 0.18, vx: -0.5, vy: 0, v: 0.5, px_m: -0.25 },
        { id: '3', frame: 2, time: 0.2, px: { x: 20, y: 0 }, x: 0.10, y: 0.16, vx: -0.4, vy: 0, v: 0.4, px_m: -0.20 },
      ],
    },
  ];
  const snap = notebookGraph.renderOffscreenGraphSnapshot(
    dummySeries,
    'series-1',
    { p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 }, distanceInMeters: 1.0, isCalibrated: true, unit: 'm' },
    tmpl
  );
  assert.ok(snap.title.includes('Momentum Px(t)'), 'Should use spring impulse template yVariable px_m');
  assert.equal(snap.dataSnippet['Data Points'], 3);
});

test('Lab Notebook: Template-scoped question keys, Navbar sync, and print stylesheet exist', () => {
  const nbSource = fs.readFileSync(path.join(rootDir, 'src', 'components', 'Notebook', 'LabNotebook.tsx'), 'utf8');
  assert.ok(nbSource.includes('useEffect('), 'LabNotebook must sync activeTemplateId via useEffect');
  assert.ok(nbSource.includes('getScopedQuestionKey'), 'Student answers & values must be scoped per template');

  const cssSource = fs.readFileSync(path.join(rootDir, 'src', 'index.css'), 'utf8');
  assert.ok(cssSource.includes('@media print'), 'index.css must unlock overflow/height for multi-page PDF printing');
});
