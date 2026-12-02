/**
 * Verification Suite: Safari Compatibility, Student Progress Auto-Save/Resume,
 * Leaderboard Back/Mistakes Navigation, and Teacher Step 2->3 Timer Sync
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const BASE = path.dirname(__dirname);
const indexHtml = fs.readFileSync(path.join(BASE, "index.html"), "utf8");
const teacherHtml = fs.readFileSync(path.join(BASE, "teacher.html"), "utf8");
const supabaseConfigJs = fs.readFileSync(path.join(BASE, "supabase_config.js"), "utf8");
const gameArenaJs = fs.readFileSync(path.join(BASE, "data", "game_arena.js"), "utf8");

console.log("--- Running Safari, Progress Persistence & Navigation Verification Suite ---");

// 1. Structural assertions for Leaderboard & Review navigation
const lbSectionMatch = indexHtml.match(/<section id="view-leaderboard"[\s\S]*?<\/section>/);
assert(lbSectionMatch, "#view-leaderboard section missing");
const lbSection = lbSectionMatch[0];
assert(lbSection.includes('id="btn-lb-back-results"'), "Leaderboard top Back to Results button missing");
assert(lbSection.includes('onclick="showResultView()"'), "Leaderboard Back to Results handler missing");
assert(lbSection.includes('id="btn-lb-review-answers"'), "Leaderboard Review My Mistakes button missing");
assert(lbSection.includes('id="btn-lb-review-answers-bottom"'), "Leaderboard bottom Review My Mistakes button missing");
assert(lbSection.includes("showReviewView('mistakes')"), "Leaderboard Review My Mistakes handler missing");

assert(indexHtml.includes('id="btn-review-leaderboard"'), "Review view Leaderboard shortcut missing");
assert(indexHtml.includes('id="btn-review-filter-all"'), "Review view All Questions filter missing");
assert(indexHtml.includes('id="btn-review-filter-mistakes"'), "Review view Mistakes Only filter missing");

const showResultFn = indexHtml.match(/function showResultView\(\)\s*\{[\s\S]*?\n    \}/);
assert(showResultFn && showResultFn[0].includes('getElementById("view-leaderboard").classList.add("hidden")'),
  "showResultView() must hide view-leaderboard");

const showReviewFn = indexHtml.match(/async function showReviewView\([^)]*\)\s*\{[\s\S]*?\n    \}/);
assert(showReviewFn && showReviewFn[0].includes('getElementById("view-leaderboard").classList.add("hidden")'),
  "showReviewView() must hide view-leaderboard");

console.log("✔ Test 1 Passed: Leaderboard Back/Mistakes navigation & view visibility transitions verified.");

// 2. Safari structural checks
assert(indexHtml.includes('if (typeof tailwind !== "undefined")'), "index.html tailwind.config must be guarded");
assert(teacherHtml.includes('if (typeof tailwind !== "undefined")'), "teacher.html tailwind.config must be guarded");
assert(indexHtml.includes('-webkit-backdrop-filter: blur(20px)'), "index.html missing -webkit-backdrop-filter");
assert(teacherHtml.includes('-webkit-backdrop-filter: blur(20px)'), "teacher.html missing -webkit-backdrop-filter");
assert(indexHtml.includes('@supports (-webkit-touch-callout: none)'), "index.html missing iOS background-attachment fix");
assert(teacherHtml.includes('@supports (-webkit-touch-callout: none)'), "teacher.html missing iOS background-attachment fix");
assert(indexHtml.includes('webkitfullscreenchange'), "index.html missing webkitfullscreenchange listener");
assert(indexHtml.includes('webkitRequestFullscreen'), "index.html missing webkitRequestFullscreen fallback");
assert(!indexHtml.includes('window.onload = initStudentApp'), "index.html must not stall on window.onload");
assert(indexHtml.includes("document.addEventListener('DOMContentLoaded'") && indexHtml.includes("initStudentApp()"),
  "index.html must initialize initStudentApp via DOMContentLoaded");
assert(teacherHtml.includes('new URL("index.html", window.location.href).href'),
  "teacher.html must percent-encode index.html share URLs via new URL()");
assert(teacherHtml.includes('onchange="onTeacherTimeLimitChange()"'),
  "teacher.html Step 2 timer missing onchange handler");
assert(teacherHtml.includes('(gameMode === "classic")') && teacherHtml.includes('Number.isFinite(parsedDuration)'),
  "teacher.html handleCreateAssignment must honor #teacher-time-limit (including 0) for Classic Exam");

assert(teacherHtml.includes('is_started: !isTeacherLed'),
  "teacher.html must auto-start student-led assignments (is_started: !isTeacherLed)");
assert(supabaseConfigJs.includes('is_started: assignmentData.is_started === true'),
  "supabase_config.js must preserve assignmentData.is_started instead of forcing false");

assert(teacherHtml.includes('id="step3-minigame-params"') && teacherHtml.includes('id="step3-classic-summary"'),
  "teacher.html Step 3 must separate mini-game params and Classic Exam summary");
assert(teacherHtml.includes('id="teacher-deadline"') && teacherHtml.includes('editAssignmentDeadline'),
  "teacher.html must include assignment end date picker and editAssignmentDeadline()");
assert(teacherHtml.includes('id="lc-student-paced-panel"') && teacherHtml.includes('renderStudentPacedMonitor'),
  "teacher.html must include Student-Paced live progress monitor");
assert(teacherHtml.includes('toggleRosterStudentDetail') && teacherHtml.includes('isLiveAnswerCorrect'),
  "teacher.html must support per-student roster details and live answer re-grading");
assert(teacherHtml.includes('function escapeHtml(value)'),
  "teacher.html must define escapeHtml at top-level scope for roster and monitor rendering");
assert(indexHtml.includes('joinExpiresMs <= Date.now()'),
  "index.html must enforce assignment expires_at deadline on join");
assert(indexHtml.includes('id="retry-submit-banner"') && indexHtml.includes('toggleEliminateChoice'),
  "index.html must include retry submit banner and option eliminator");
assert(indexHtml.includes('fetchStudentSubmissionByCodeAndName'),
  "index.html must guard against cross-device duplicate retakes");
assert(supabaseConfigJs.includes('deduplicateSubmissions') && supabaseConfigJs.includes('normalizeLiveAnswerLetters'),
  "supabase_config.js must deduplicate submissions and re-grade live leaderboard answers");

console.log("✔ Test 2 Passed: Safari guards, URL encoding, DOMContentLoaded init, Classic Exam UI, deadlines, retake guard, and live grading verified.");

// 3. VM runtime test for supabase_config.js under Safari Private Mode (throwing localStorage/sessionStorage)
const throwingStorage = {
  getItem() { throw new Error("SecurityError: The operation is insecure."); },
  setItem() { throw new Error("SecurityError: The operation is insecure."); },
  removeItem() { throw new Error("SecurityError: The operation is insecure."); }
};

let capturedClientArgs = null;
const supaSandbox = {
  console,
  Date,
  Math,
  JSON,
  String,
  Number,
  Boolean,
  Array,
  Object,
  Set,
  Map,
  Promise,
  setTimeout,
  clearTimeout,
  window: {
    VECTORSELECT_SUPABASE_URL: "https://example.supabase.co",
    VECTORSELECT_SUPABASE_ANON_KEY: "anon-key",
    location: { pathname: "/VectorSelect%20by%20Mr.%20F/index.html" },
    localStorage: throwingStorage,
    sessionStorage: throwingStorage
  },
  document: {
    getElementById: () => null,
    head: { appendChild: () => {} }
  },
  supabase: {
    createClient(url, key, opts) {
      capturedClientArgs = { url, key, opts };
      return { rpc: async () => ({ data: null, error: null }) };
    }
  }
};
supaSandbox.window.window = supaSandbox.window;
vm.createContext(supaSandbox);
vm.runInContext(supabaseConfigJs, supaSandbox, { filename: "supabase_config.js" });

assert(capturedClientArgs && capturedClientArgs.opts && capturedClientArgs.opts.auth,
  "createSafeSupabaseClient must pass auth options");
assert.strictEqual(capturedClientArgs.opts.auth.persistSession, false,
  "Student portal must disable Supabase auth session persistence");
assert.strictEqual(typeof capturedClientArgs.opts.auth.lock, "function",
  "createSafeSupabaseClient must pass a non-deadlocking lock function");
assert(!Number.isNaN(supaSandbox.window.parseIsoTimestampMs("2026-12-01 10:30:00Z")),
  "parseIsoTimestampMs must parse space-separated SQL timestamps for Safari");
assert(!Number.isNaN(supaSandbox.window.parseIsoTimestampMs("2026-12-01 10:30:00")),
  "parseIsoTimestampMs must parse space-separated timestamps without Z");

console.log("✔ Test 3 Passed: supabase_config.js survives blocked storage & configures Safari-safe auth/locks.");

// 4. VM runtime test for CanvasRenderingContext2D.roundRect polyfill in game_arena.js
function MockCtx() { this.calls = []; }
MockCtx.prototype.beginPath = function () { this.calls.push("beginPath"); };
MockCtx.prototype.moveTo = function () { this.calls.push("moveTo"); };
MockCtx.prototype.arcTo = function () { this.calls.push("arcTo"); };
MockCtx.prototype.closePath = function () { this.calls.push("closePath"); };

const arenaSandbox = {
  console,
  Math,
  Number,
  Array,
  Object,
  String,
  Boolean,
  Set,
  Map,
  CanvasRenderingContext2D: MockCtx,
  window: {},
  document: { getElementById: () => null }
};
arenaSandbox.window = arenaSandbox;
vm.createContext(arenaSandbox);
vm.runInContext(gameArenaJs, arenaSandbox, { filename: "data/game_arena.js" });
assert.strictEqual(typeof MockCtx.prototype.roundRect, "function", "roundRect polyfill not installed");
const ctxInst = new MockCtx();
ctxInst.roundRect(10, 20, 100, 50, [8]);
assert(ctxInst.calls.includes("beginPath") && ctxInst.calls.includes("arcTo"), "roundRect polyfill did not draw arcs");

console.log("✔ Test 4 Passed: data/game_arena.js Canvas roundRect polyfill verified for Safari < 16.");

// 5. VM runtime test for student progress save/restore round-trip (answers, flags, order, timer, submitted state)
const inlineScripts = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
assert(inlineScripts.length >= 2, "Expected 2 inline scripts in index.html");
const mainStudentJs = inlineScripts[1][1];

const memLocal = new Map();
const memSession = new Map();
const makeStore = (m) => ({
  getItem: (k) => (m.has(k) ? m.get(k) : null),
  setItem: (k, v) => { m.set(k, String(v)); },
  removeItem: (k) => { m.delete(k); }
});

const elementStub = () => ({
  classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => true },
  addEventListener: () => {},
  removeEventListener: () => {},
  querySelectorAll: () => [],
  style: {},
  value: "",
  textContent: "",
  innerHTML: ""
});

const studentSandbox = {
  console,
  Date,
  Math,
  JSON,
  String,
  Number,
  Boolean,
  Array,
  Object,
  Set,
  Map,
  Promise,
  URLSearchParams,
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  requestAnimationFrame: () => 0,
  alert: () => {},
  confirm: () => true,
  localStorage: makeStore(memLocal),
  sessionStorage: makeStore(memSession),
  document: {
    readyState: "loading",
    body: elementStub(),
    documentElement: elementStub(),
    getElementById: () => elementStub(),
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  },
  window: {
    location: { search: "", href: "https://example.com/index.html" },
    addEventListener: () => {},
    removeEventListener: () => {}
  }
};
studentSandbox.window.localStorage = studentSandbox.localStorage;
studentSandbox.window.sessionStorage = studentSandbox.sessionStorage;
studentSandbox.window.document = studentSandbox.document;
vm.createContext(studentSandbox);
vm.runInContext(mainStudentJs, studentSandbox, { filename: "index.html:inline2" });

vm.runInContext(`
  currentAssignment = {
    join_code: "ab12cd",
    assessment_id: "APPC_U1_MCQ",
    assessment_title: "Unit 1 Kinematics",
    subject: "APPC",
    quiz_mode: "student_led",
    time_limit_minutes: 30,
    show_leaderboard: true
  };
  currentQuiz = {
    id: "APPC_U1_MCQ",
    questions: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }]
  };
  activeStudent = "Ada Lovelace";
  quizMode = "student_led";
  questionOrder = [2, 0, 3, 1];
  currentQuestionIdx = 2;
  studentAnswers = { 2: "B", 0: "A,C" };
  flaggedQuestions = { 3: true };
  elapsedSeconds = 145;
  remainingSeconds = 1655;
  examEndTime = Date.now() + 1655000;
  isCountDown = true;
  isExamSubmitted = false;
  isRemediation = false;
  saveStudentProgress();
`, studentSandbox);

const loaded = vm.runInContext(`loadStudentProgress("AB12CD", "Ada Lovelace")`, studentSandbox);
assert(loaded, "loadStudentProgress returned null");
assert.deepStrictEqual(Array.from(loaded.questionOrder), [2, 0, 3, 1], "questionOrder not preserved");
assert.strictEqual(loaded.currentQuestionIdx, 2, "currentQuestionIdx not preserved");
assert.strictEqual(loaded.studentAnswers["2"], "B", "Single choice answer not preserved");
assert.strictEqual(loaded.studentAnswers["0"], "A,C", "Multi-select answer not preserved");
assert.strictEqual(loaded.flaggedQuestions["3"], true, "Flagged question state not preserved");
assert(loaded.examEndTime > Date.now(), "Wall-clock examEndTime not preserved");
assert(memLocal.has("vs_active_session"), "vs_active_session pointer missing");

// Verify remediation never overwrites graded progress
vm.runInContext(`
  isRemediation = true;
  studentAnswers = { 0: "D" };
  saveStudentProgress();
  isRemediation = false;
`, studentSandbox);
const afterRemediation = vm.runInContext(`loadStudentProgress("AB12CD", "Ada Lovelace")`, studentSandbox);
assert.strictEqual(afterRemediation.studentAnswers["2"], "B", "Remediation overwrote real graded progress!");

// Verify submitted result persists and clearActiveStudentSession clears pointer
vm.runInContext(`
  isExamSubmitted = true;
  lastSubmittedResult = { score: 3, total: 4, percentage: "75.0", timeStr: "05:12" };
  saveStudentProgress();
`, studentSandbox);
const submittedSnap = vm.runInContext(`loadStudentProgress("AB12CD", "Ada Lovelace")`, studentSandbox);
assert.strictEqual(submittedSnap.isExamSubmitted, true, "isExamSubmitted not saved");
assert.strictEqual(submittedSnap.lastSubmittedResult.percentage, "75.0", "lastSubmittedResult not saved");

vm.runInContext(`clearActiveStudentSession();`, studentSandbox);
assert(!memLocal.has("vs_active_session"), "clearActiveStudentSession did not remove vs_active_session");

console.log("✔ Test 5 Passed: Student progress auto-save, remediation isolation, wall-clock timer, and submission restore verified.");
console.log("\nAll 5 Safari, Progress Persistence & Navigation Tests Passed 100%!");
