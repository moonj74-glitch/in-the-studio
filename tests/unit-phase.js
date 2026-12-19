/* Node unit tests for the pure logic of the phase job (studio/15-job-phase.js):
   registration shape, the mic-pair cancellation model, the measured-drop goal
   gate and the quiz key. No browser needed.  Run: node tests/unit-phase.js */
'use strict';
const assert = require('assert');
const path = require('path');
global.RC = {};
require(path.join(__dirname, '../studio/00-studio-core.js'));
require(path.join(__dirname, '../studio/01-studio-audio.js'));
// 15-job-phase.js registers through S.defineJob, which lives in the browser UI
// file (03-studio-ui.js). Stub it here so the module loads without a DOM;
// S.ui is only touched inside mount(), which these tests never call.
global.RC.studio.defineJob = (def) => { (global.RC.studio.jobs = global.RC.studio.jobs || {})[def.id] = def; };
require(path.join(__dirname, '../studio/15-job-phase.js'));
const S = global.RC.studio;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('the job registers under id "phase"', () => {
  assert.ok(S.jobs.phase);
  assert.strictEqual(S.jobs.phase.id, 'phase');
});
t('job copy: live room, Juniper, three goals, hints, reed, learned, thanks', () => {
  const d = S.jobs.phase;
  assert.strictEqual(d.room, 'live');
  assert.strictEqual(d.artist, 'juniper');
  assert.deepStrictEqual(d.goals.map((g) => g.id), ['listen', 'cancel', 'quiz']);
  assert.ok(d.hints.length >= 2 && d.reed.length >= 2 && d.learned.length >= 2);
  assert.ok(typeof d.thanks === 'string' && d.thanks.length > 0);
  assert.ok(/phase|polarity/i.test(d.title));
});
t('the mic-pair model predicts an audible drop for the job placement', () => {
  const m = S.phasePairModel({ dist: 0.4, angle: 0 }, { dist: 0.55, angle: 45 });
  assert.ok(m.inPhase > m.flipped);
  assert.ok(m.dropDb >= 6, 'predicted direct-path drop ' + m.dropDb.toFixed(1) + ' dB');
});
t('identical mics would cancel completely (infinite predicted drop)', () => {
  const m = S.phasePairModel({ dist: 0.5, angle: 0 }, { dist: 0.5, angle: 0 });
  assert.strictEqual(m.flipped, 0);
  assert.strictEqual(m.dropDb, Infinity);
});
t('cancel goal needs a heard flip, flipped polarity and >= 6 dB measured', () => {
  assert.strictEqual(S.phaseCancelMet(true, -1, 12), true);
  assert.strictEqual(S.phaseCancelMet(false, -1, 12), false, 'never heard the flip');
  assert.strictEqual(S.phaseCancelMet(true, 1, 12), false, 'polarity is back to normal');
  assert.strictEqual(S.phaseCancelMet(true, -1, 5.9), false, 'drop too small');
  assert.strictEqual(S.phaseCancelMet(true, -1, NaN), false, 'no measurement');
  assert.strictEqual(S.phaseCancelMet(true, -1, undefined), false, 'no measurement');
});
t('the quiz has exactly one correct answer, and it is the phase-cancellation one', () => {
  const correct = S.phaseQuiz.options.filter((o) => o.correct);
  assert.strictEqual(correct.length, 1);
  assert.strictEqual(correct[0].id, 'cancel');
  assert.strictEqual(S.phaseQuiz.options.length, 3);
});
console.log(n + ' unit tests passed');
