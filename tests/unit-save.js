/* Node unit tests for the venue save slice: validation, newer-version refusal,
   one-time awards, egg hatching routes and collection rewards.  Run: node tests/unit-save.js */
'use strict';
const assert = require('assert');
const path = require('path');
global.RC = {};
require(path.join(__dirname, '../studio/00-studio-core.js'));
// The save module only needs core; load it without the browser-only audio/UI files.
require(path.join(__dirname, '../studio/02-studio-save.js'));
const S = global.RC.studio;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('empty slice is valid v1', () => { const r = S.save.check(S.save.empty()); assert.ok(r.ok); assert.strictEqual(r.slice.v, 1); });
t('newer slice is refused, not repaired', () => { const r = S.save.check(Object.assign(S.save.empty(), { v: 2 })); assert.ok(!r.ok && r.newer); });
t('missing version refused', () => { assert.ok(!S.save.check({ jobs: {} }).ok); });
t('junk entries are dropped and reported', () => {
  const raw = Object.assign(S.save.empty(), { jobs: { first: { done: 5, plays: 1 }, bogus: { done: 1 } }, awards: { 'wear.headphones': 3, 'wear.fake': 1 }, decor: { 'wall-left': 'decor.onair' } });
  const r = S.save.check(raw);
  assert.ok(r.ok); assert.ok(!r.slice.jobs.bogus); assert.ok(!r.slice.awards['wear.fake']);
  assert.ok(!r.slice.decor['wall-left'], 'decor that is not owned cannot be placed');
  assert.ok(r.problems.length >= 3);
});
t('finishing a job twice grants rewards once', () => {
  const s = S.save.empty();
  const a = S.save.finishJob(s, 'first'); const b = S.save.finishJob(s, 'first');
  assert.deepStrictEqual(a.got, ['wear.headphones']); assert.deepStrictEqual(b.got, []);
  assert.strictEqual(s.jobs.first.plays, 2); assert.ok(a.first && !b.first);
});
t('grant is idempotent', () => { const s = S.save.empty(); assert.ok(S.save.grant(s, 'decor.onair')); assert.ok(!S.save.grant(s, 'decor.onair')); });
t('reverb egg hatches only after both briefs and a lab experiment', () => {
  const s = S.save.empty();
  S.save.finishJob(s, 'reverb');
  assert.ok(s.awards['egg.reverb'] && !s.awards['hatch.reverb']);
  S.save.flag(s, 'lab:reverb'); const got = S.save.settle(s);
  assert.deepStrictEqual(got, ['hatch.reverb']);
  assert.deepStrictEqual(S.save.settle(s), []);
});
t('rare variant needs the creature first, then its clue', () => {
  const s = S.save.empty();
  S.save.flag(s, 'rare:echo'); S.save.finishJob(s, 'echo');
  assert.ok(!s.awards['rare.echo']);
  S.save.flag(s, 'lab:echo'); S.save.settle(s);
  assert.ok(s.awards['hatch.echo'] && s.awards['rare.echo']);
});
t('collection rewards arrive exactly once', () => {
  const s = S.save.empty();
  S.ACTIVITY_IDS.forEach((id) => S.save.finishJob(s, id));
  ['lab:reverb', 'lab:echo', 'lab:flange', 'ears:comp', 'rare:reverb', 'rare:echo', 'rare:flange', 'rare:squeeze', 'rare:patch'].forEach((f) => S.save.flag(s, f));
  const got = S.save.settle(s);
  assert.ok(got.includes('decor.platinum') && got.includes('wear.rainbow'));
  assert.ok(s.awards['wear.cap']);
  assert.deepStrictEqual(S.save.settle(s), []);
});
t('round-trip through check keeps everything', () => {
  const s = S.save.empty();
  S.save.finishJob(s, 'finale', { saved: 'fin-1' });
  s.sessions.push({ id: 'fin-1', kind: 'finale', title: 'Mix', createdAt: 1, updatedAt: 2, source: null, song: null, mix: S.save.checkMix({ channels: { vox: { gain: 2, pan: 0 } } }), take: { mic: { dist: 0.25, angle: 0 }, noise: false } });
  s.decor['desk'] = 'decor.goldrecord';
  const r = S.save.check(JSON.parse(JSON.stringify(s)));
  assert.ok(r.ok); assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(JSON.stringify(r.slice), JSON.stringify(s));
});
t('ranks rise with finished activities and stop at Producer', () => {
  const s = S.save.empty();
  assert.strictEqual(S.save.rank(s).title, 'Trainee');
  S.save.finishJob(s, 'first'); assert.strictEqual(S.save.rank(s).title, 'Junior engineer');
  ['where', 'cable', 'mic'].forEach((j) => S.save.finishJob(s, j)); assert.strictEqual(S.save.rank(s).title, 'Junior engineer');
  S.save.finishJob(s, 'room'); assert.strictEqual(S.save.rank(s).title, 'Assistant engineer');
  ['hotline', 'taketwo', 'reverb'].forEach((j) => S.save.finishJob(s, j)); assert.strictEqual(S.save.rank(s).title, 'Assistant engineer');
  S.save.finishJob(s, 'echo'); assert.strictEqual(S.save.rank(s).title, 'Recording engineer');
  ['flange', 'comp', 'makeroom'].forEach((j) => S.save.finishJob(s, j));
  assert.strictEqual(S.save.rank(s).title, 'Recording engineer'); assert.ok(!S.save.rank(s).showcase);
  S.save.finishJob(s, 'finale'); assert.strictEqual(S.save.rank(s).title, 'Senior engineer'); assert.ok(S.save.rank(s).showcase);
  ['lab:reverb', 'lab:echo', 'lab:flange', 'ears:comp'].forEach((f) => S.save.flag(s, f)); S.save.settle(s);
  assert.strictEqual(S.save.rank(s).title, 'Senior engineer');
  S.save.grant(s, 'wear.goldpin'); const r = S.save.rank(s);
  assert.strictEqual(r.title, 'Producer'); assert.strictEqual(r.next, null);
});
console.log(n + ' unit tests passed');
