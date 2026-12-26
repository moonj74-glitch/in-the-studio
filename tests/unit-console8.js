/* Node unit tests for the F2 8-track console's pure logic: state normalization,
   serialize/apply round-trips, validateSession and the rack plugin point.
   Run: node tests/unit-console8.js
   Loads only 00-studio-core.js + 16-console8.js (no browser APIs needed). */
'use strict';
const assert = require('assert');
const path = require('path');
global.RC = {};
require(path.join(__dirname, '../studio/00-studio-core.js'));
require(path.join(__dirname, '../studio/16-console8.js'));
const S = global.RC.studio;
const C8 = S.console8;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('module registers under RC.studio.console8 with a console8 screen', () => {
  assert.ok(C8 && typeof C8.serialize === 'function' && typeof C8.apply === 'function');
  assert.ok(S.screens && typeof S.screens.console8 === 'function');
  assert.strictEqual(typeof C8.registerRackEffect, 'function');
});

t('default state: 8 silent tracks, master 0, four native rack effects', () => {
  const st = C8.apply({});
  assert.strictEqual(st.tracks.length, 8);
  st.tracks.forEach((tr) => assert.deepStrictEqual(tr.source, { type: 'none' }));
  assert.strictEqual(st.master, 0);
  assert.deepStrictEqual(Object.keys(st.rack).sort(), ['comp', 'delay', 'flanger', 'reverb']);
  Object.values(st.rack).forEach((p) => assert.strictEqual(p.on, false));
});

t('native rack effects are registered through the public plugin path', () => {
  assert.deepStrictEqual(C8.rackIds(), ['reverb', 'delay', 'flanger', 'comp']);
});

t('serialize emits mix.channels track1..8 plus a console payload (no audio data)', () => {
  const st = C8.apply({});
  st.tracks[0] = Object.assign(st.tracks[0], { source: { type: 'loop', key: 'mara' }, gain: 3, pan: -0.5, eqFreq: 500, eqGain: 4, rev: 0.25, mute: true });
  st.tracks[1].source = { type: 'import', name: 'take.wav' };
  st.tracks[1].buffer = { fake: 'AudioBuffer' }; // must never be serialized
  st.master = -3;
  st.rack.comp = { on: true, threshold: -30, ratio: 8, attack: 0.01, release: 0.2 };
  const p = C8.serialize(st);
  assert.strictEqual(p.mix.channels.track1.gain, 3);
  assert.strictEqual(p.mix.channels.track1.pan, -0.5);
  assert.strictEqual(p.mix.channels.track1.eqFreq, 500);
  assert.strictEqual(p.mix.channels.track1.eqGain, 4);
  assert.strictEqual(p.mix.channels.track1.rev, 0.25);
  assert.strictEqual(p.mix.channels.track1.mute, true);
  assert.strictEqual(p.mix.master, -3);
  assert.deepStrictEqual(p.console.tracks[0].source, { type: 'loop', key: 'mara' });
  assert.deepStrictEqual(p.console.tracks[1].source, { type: 'import', name: 'take.wav' });
  assert.strictEqual(p.console.rack.comp.on, true);
  assert.strictEqual(p.console.rack.comp.threshold, -30);
  assert.ok(!('buffer' in p.console.tracks[1]), 'AudioBuffer must not be serialized');
  assert.ok(!JSON.stringify(p).includes('fake'), 'no audio data in the payload');
  assert.strictEqual(Object.keys(p.mix.channels).length, 8);
});

t('serialize → apply → serialize is an exact fixed point', () => {
  const st = C8.apply({});
  st.tracks[0] = Object.assign(st.tracks[0], { source: { type: 'loop', key: 'drums' }, gain: -6.5, pan: 0.75, eqFreq: 2000, eqGain: -3, rev: 0.6 });
  st.tracks[3].source = { type: 'import', name: 'vox take 2.wav' };
  st.tracks[7] = Object.assign(st.tracks[7], { source: { type: 'loop', key: 'keys' }, mute: true });
  st.master = 2.5;
  st.rack.reverb = { on: true, decay: 4.2, predelay: 0.02, damp: 0.4, mix: 0.8 };
  st.rack.delay = { on: true, time: 0.5, feedback: 0.45, mix: 0.5 };
  const p1 = C8.serialize(st);
  const st2 = C8.apply({ mix: p1.mix, console: p1.console });
  const p2 = C8.serialize(st2);
  assert.deepStrictEqual(p2, p1);
  assert.strictEqual(JSON.stringify(p2), JSON.stringify(p1));
  // and the applied state carries the sources back
  assert.deepStrictEqual(st2.tracks[0].source, { type: 'loop', key: 'drums' });
  assert.deepStrictEqual(st2.tracks[3].source, { type: 'import', name: 'vox take 2.wav' });
  assert.strictEqual(st2.tracks[7].mute, true);
  assert.strictEqual(st2.rack.reverb.decay, 4.2);
});

t('apply clamps out-of-range values and drops junk sources', () => {
  const st = C8.apply({
    mix: { channels: { track1: { gain: 99, pan: -5, eqFreq: 10, eqGain: 99, rev: 7, mute: 'yes' } }, master: 99 },
    console: { tracks: [{ source: { type: 'loop', key: 'bogus' } }, { source: { type: 'import', name: 42 } }, { source: 'x' }], rack: { comp: { on: 'yes', threshold: -999, ratio: 99 } } },
  });
  assert.strictEqual(st.tracks[0].gain, 12);
  assert.strictEqual(st.tracks[0].pan, -1);
  assert.strictEqual(st.tracks[0].eqFreq, 60);
  assert.strictEqual(st.tracks[0].eqGain, 12);
  assert.strictEqual(st.tracks[0].rev, 1);
  assert.strictEqual(st.tracks[0].mute, false);
  assert.strictEqual(st.master, 6);
  assert.deepStrictEqual(st.tracks[0].source, { type: 'none' }, 'unknown loop key dropped');
  assert.deepStrictEqual(st.tracks[1].source, { type: 'none' }, 'non-string import name dropped');
  assert.deepStrictEqual(st.tracks[2].source, { type: 'none' });
  assert.strictEqual(st.rack.comp.on, false);
  assert.strictEqual(st.rack.comp.threshold, -50);
  assert.strictEqual(st.rack.comp.ratio, 20);
});

t('apply fills missing rack ids with defaults (round-trip stable)', () => {
  const st = C8.apply({ mix: { channels: {} }, console: { tracks: [], rack: { reverb: { on: true, decay: 3 } } } });
  assert.strictEqual(st.rack.reverb.on, true);
  assert.strictEqual(st.rack.reverb.decay, 3);
  assert.strictEqual(st.rack.reverb.mix, 0.35, 'missing knob keeps its default');
  assert.strictEqual(st.rack.delay.on, false);
  const p1 = C8.serialize(st);
  const p2 = C8.serialize(C8.apply({ mix: p1.mix, console: p1.console }));
  assert.deepStrictEqual(p2, p1);
});

t('validateSession accepts a good console8 session and normalizes it', () => {
  const raw = {
    id: 'c8-1', kind: 'console8', title: 'My console', createdAt: 5, updatedAt: 6,
    mix: { channels: { track1: { gain: 2, pan: 0, eqFreq: 1000, eqGain: 0, rev: 0.1, mute: false } }, master: 0 },
    console: { tracks: [{ source: { type: 'import', name: 'a.wav' } }], rack: { comp: { on: true, threshold: -20, ratio: 3, attack: 0.01, release: 0.2 } } },
    extraJunk: 'dropped',
  };
  const v = C8.validateSession(raw);
  assert.ok(v.ok);
  assert.strictEqual(v.session.kind, 'console8');
  assert.strictEqual(v.session.id, 'c8-1');
  assert.strictEqual(v.session.createdAt, 5);
  assert.deepStrictEqual(v.session.console.tracks[0].source, { type: 'import', name: 'a.wav' });
  assert.strictEqual(v.session.mix.channels.track1.gain, 2);
  assert.strictEqual(v.session.console.rack.comp.on, true);
  assert.ok(!('extraJunk' in v.session));
  // normalized session round-trips through apply/serialize
  const p = C8.serialize(C8.apply(v.session));
  assert.deepStrictEqual(p.mix, v.session.mix);
  assert.deepStrictEqual(p.console, v.session.console);
});

t('validateSession rejects wrong kind, bad id/title and missing mix', () => {
  assert.ok(!C8.validateSession(null).ok);
  assert.ok(!C8.validateSession({ kind: 'freemix', id: 'x', title: 't', mix: { channels: {} } }).ok);
  assert.ok(!C8.validateSession({ kind: 'console8', id: '', title: 't', mix: { channels: {} } }).ok);
  assert.ok(!C8.validateSession({ kind: 'console8', id: 'x', title: 42, mix: { channels: {} } }).ok);
  assert.ok(!C8.validateSession({ kind: 'console8', id: 'x', title: 't' }).ok);
  assert.ok(!C8.validateSession({ kind: 'console8', id: 'x', title: 't', mix: { channels: 'no' } }).ok);
});

t('registerRackEffect plugs in a custom effect (id, factory, defaults, controls)', () => {
  C8.registerRackEffect('testcore', () => ({ input: null, out: null, set() {} }), {
    label: 'Test core',
    defaults: { on: false, amount: 0.5 },
    controls: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.1 }],
  });
  assert.ok(C8.rackIds().includes('testcore'));
  const st = C8.apply({});
  assert.deepStrictEqual(st.rack.testcore, { on: false, amount: 0.5 });
  st.rack.testcore = { on: true, amount: 0.9 };
  const p = C8.serialize(st);
  assert.deepStrictEqual(p.console.rack.testcore, { on: true, amount: 0.9 });
  // clamping through the control range, and round-trip stability with the custom id
  const st2 = C8.apply({ mix: p.mix, console: { tracks: p.console.tracks, rack: { testcore: { on: true, amount: 5 } } } });
  assert.strictEqual(st2.rack.testcore.amount, 1);
  const q1 = C8.serialize(st2);
  assert.deepStrictEqual(C8.serialize(C8.apply({ mix: q1.mix, console: q1.console })), q1, 'fixed point with the custom id');
  assert.throws(() => C8.registerRackEffect('Bad ID', () => {}), /id/);
  assert.throws(() => C8.registerRackEffect('ok-id', null), /factory/);
});

console.log(n + ' unit tests passed');
