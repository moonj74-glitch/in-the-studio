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
t('junk entries are not used, and are reported', () => {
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
t('what this version cannot read stays in the save, is reported once, and comes back when it can be read', () => {
  const s = S.save.empty(); S.save.finishJob(s, 'first');
  const raw = JSON.parse(JSON.stringify(s));
  raw.jobs.tomorrow = { done: 7, plays: 2, last: 7, data: { a: 1 } }; raw.awards['wear.tomorrow'] = 8; raw.flags['Odd Flag'] = 9; raw.decor.ceiling = 'decor.tomorrow';
  raw.sessions.push({ id: 'x1', kind: 'tomorrow', title: 'Later', mix: {}, extra: [1, 2] }); raw.settings.tomorrow = 'yes'; raw.rooms = { a: 1 };
  const one = S.save.check(raw); assert.ok(one.ok); assert.strictEqual(one.newlyKept, 7); assert.ok(!one.slice.jobs.tomorrow && !one.slice.awards['wear.tomorrow'] && !one.slice.sessions.length);
  const two = S.save.check(JSON.parse(JSON.stringify(one.slice))); assert.strictEqual(two.newlyKept, 0); assert.strictEqual(JSON.stringify(two.slice), JSON.stringify(one.slice), 'opening it again changes nothing');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(two.slice.unread)), { other: { rooms: { a: 1 } }, jobs: { tomorrow: raw.jobs.tomorrow }, awards: { 'wear.tomorrow': 8 }, flags: { 'Odd Flag': 9 }, decor: { ceiling: 'decor.tomorrow' }, sessions: [raw.sessions[0]], settings: { tomorrow: 'yes' } });
  S.JOB_IDS.push('tomorrow'); S.REWARDS['wear.tomorrow'] = { kind: 'wearable', slot: 'head', name: 'T', from: 'T' };
  try { const three = S.save.check(JSON.parse(JSON.stringify(two.slice))); assert.deepStrictEqual(three.slice.jobs.tomorrow, raw.jobs.tomorrow); assert.strictEqual(three.slice.awards['wear.tomorrow'], 8); assert.ok(!three.slice.unread.jobs && !three.slice.unread.awards); assert.strictEqual(three.slice.unread.sessions.length, 1); }
  finally { S.JOB_IDS.pop(); delete S.REWARDS['wear.tomorrow']; }
});
t('a readable entry wins over a kept one, and a save with nothing unknown has no kept part', () => {
  const s = S.save.empty(); S.save.finishJob(s, 'first'); assert.ok(!('unread' in S.save.check(s).slice));
  const raw = Object.assign(JSON.parse(JSON.stringify(s)), { unread: { jobs: { first: { done: 1, plays: 99 } }, sessions: 'junk', awards: 5 } });
  const r = S.save.check(raw); assert.strictEqual(r.slice.jobs.first.plays, 1); assert.ok(!r.slice.unread);
});
t('every mix past the limit is kept', () => {
  const s = S.save.empty(); for (let i = 0; i < 45; i++) s.sessions.push({ id: 'm' + i, kind: 'freemix', title: 'M' + i, createdAt: 1, updatedAt: 1, source: null, song: null, mix: S.save.checkMix({}), take: null });
  assert.strictEqual(S.save.check(JSON.parse(JSON.stringify(s))).slice.sessions.length, 45);
});
console.log(n + ' unit tests passed');
