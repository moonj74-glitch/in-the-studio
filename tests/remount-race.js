// Remount save-race regression test (Claude, 2026-12-20). Run: node tests/remount-race.js
// Needs jsdom (npm install jsdom), or set JSDOM_DIR to a folder whose node_modules holds it. No browser needed.
'use strict';
const path = require('path'), fs = require('fs');
const repo = path.resolve(__dirname, '..');
const { JSDOM } = require(process.env.JSDOM_DIR ? path.resolve(process.env.JSDOM_DIR, 'jsdom') : 'jsdom');
const results = []; let fails = 0;
const check = (name, ok, detail) => { results.push((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); if (!ok) fails++; };

const dom = new JSDOM('<!doctype html><div id="a"></div><div id="b"></div>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://127.0.0.1/' });
const w = dom.window;
w.RC = {}; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
const files = ['00-studio-core','01-studio-audio','02-studio-save','03-studio-ui','04-studio-kit','05-studio-mixer','06-studio-scene','10-jobs-patch','11-jobs-live','12-jobs-control','13-jobs-lab','14-job-finale','15-job-phase','20-studio-extras','16-console8'];
const errs = [];
w.addEventListener('error', (e) => errs.push(e.message));
for (const f of files) { try { w.eval(fs.readFileSync(path.join(repo, 'studio', f + '.js'), 'utf8')); } catch (e) { errs.push(f + ': ' + e.message); } }
const S = w.RC.studio;

// A host whose saves wait until the test releases them, like a slow async storage adapter.
function makeHost(name, volume) {
  const slice = S.save.empty(); slice.settings.listenVolume = volume;
  const store = { studio: JSON.parse(JSON.stringify(slice)) };
  const held = []; const writes = [];
  const host = {
    name, writes, held,
    character: () => ({ name: 'Synthetic ' + name, look: { skin: 1, hair: 1, hairColor: 1, topColor: '#333', accessory: 'none' } }),
    renderFigure: () => '', wardrobe: { grant() {}, equip() {}, unequip() {}, isWorn: () => false, wornStudio: () => [] },
    songs: { list: () => [], get: () => null, hash: () => 'x', stems: () => ({ len: 1, list: [] }) },
    venue: {
      load: () => JSON.parse(JSON.stringify(store.studio)),
      save: (id, s) => new Promise((resolve) => held.push(() => { store[id] = JSON.parse(JSON.stringify(s)); writes.push(s.settings.listenVolume); resolve({ ok: true }); })),
    },
    store, exitToMap() {}, text: {},
  };
  return host;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const releaseOne = async (host) => { await tick(); const f = host.held.shift(); if (f) f(); await tick(); };

(async () => {
  const A = makeHost('A', 0.5), B = makeHost('B', 0.99);
  S.mount(w.document.getElementById('a'), A);
  S.slice.settings.listenVolume = 0.31; S.persist();       // save .31 held by host A
  await tick();
  S.slice.settings.listenVolume = 0.71; S.persist();       // save .71 queued behind it
  S.unmount();
  S.mount(w.document.getElementById('b'), B);              // remount on host B (another profile)
  await releaseOne(A); await tick(); await tick();
  await releaseOne(A); await releaseOne(B); await tick();
  await releaseOne(A); await releaseOne(B); await tick();
  const status = w.document.getElementById('its-save-status');
  check('old visit saves go only to their own host', B.writes.every((v) => v === 0.99 || v !== 0.71) && !B.writes.includes(0.31) && !B.writes.includes(0.71), 'host B received ' + JSON.stringify(B.writes) + ', host A received ' + JSON.stringify(A.writes));
  check('host B still stores its own .99', B.store.studio.settings.listenVolume === 0.99, 'host B stored ' + B.store.studio.settings.listenVolume);
  check('host A ends with the last change made on it (.71)', A.store.studio.settings.listenVolume === 0.71, 'host A stored ' + A.store.studio.settings.listenVolume);
  const bMatches = B.store.studio.settings.listenVolume === S.slice.settings.listenVolume;
  check('new visit shows "Saved" only if host B really holds what is on screen', !(status && status.textContent.includes('Saved') && !bMatches), 'status "' + (status && status.textContent) + '", host B stored ' + B.store.studio.settings.listenVolume + ', screen ' + S.slice.settings.listenVolume);
  check('new visit still shows .99', S.slice.settings.listenVolume === 0.99, 'slice ' + S.slice.settings.listenVolume);
  // A change on the new visit after the race still saves to host B.
  S.slice.settings.listenVolume = 0.42; S.persist(); await releaseOne(B); await releaseOne(B); await tick();
  check('a new change after remount saves to host B', B.store.studio.settings.listenVolume === 0.42, 'host B stored ' + B.store.studio.settings.listenVolume);
  // Same-profile remount while a save is still in flight: the new visit must start from the pending
  // change and must not roll it back.
  const E1 = makeHost('E', 0.1); E1.id = 'profileE';
  S.unmount(); S.mount(w.document.getElementById('a'), E1);
  S.slice.settings.listenVolume = 0.66; S.persist(); S.unmount();
  const E2 = Object.assign({}, E1, { id: 'profileE' }); // new host object, same profile and store
  S.mount(w.document.getElementById('b'), E2);
  check('same-profile remount starts from the pending .66, not stored .1', S.slice.settings.listenVolume === 0.66, 'slice ' + S.slice.settings.listenVolume);
  await releaseOne(E1); await releaseOne(E1); await tick();
  S.slice.settings.sfx = false; S.persist(); await releaseOne(E1); await releaseOne(E1); await tick();
  check('a later change on the same profile keeps .66', E1.store.studio.settings.listenVolume === 0.66 && E1.store.studio.settings.sfx === false, 'stored ' + JSON.stringify(E1.store.studio.settings));
  // A failed old-visit save is kept so it can be recovered, not dropped silently.
  const C = makeHost('C', 0.2), D = makeHost('D', 0.8);
  S.unmount(); S.mount(w.document.getElementById('a'), C);
  C.venue.save = () => Promise.resolve({ ok: false, reason: 'synthetic storage refusal' });
  S.slice.settings.listenVolume = 0.25; S.persist(); S.unmount(); S.mount(w.document.getElementById('b'), D);
  for (let i = 0; i < 6; i++) await tick();
  const kept = (S.unsavedFromEarlierVisit || []).some((u) => u.host === C && u.snapshot.settings.listenVolume === 0.25);
  check('a failed save from an earlier visit is kept for recovery', kept, 'kept list ' + JSON.stringify((S.unsavedFromEarlierVisit || []).map((u) => u.snapshot.settings.listenVolume)));
  S.unmount();
  const R = makeHost('R', 0.2); R.id = 'R'; R.generation = 1;
  S.mount(w.document.getElementById('a'), R);
  const write = R.venue.save;
  R.venue.save = async () => ({ ok: false, reason: 'full' });
  S.slice.settings.listenVolume = 0.44;
  await S.persist(); S.unmount(); await tick();
  R.venue.save = write;
  S.mount(w.document.getElementById('b'), R);
  check('refused snapshot is available even after settlement', S.slice.settings.listenVolume === 0.44);
  S.unmount(); await releaseOne(R);
  check('unmodified recovered snapshot gets a real retry', R.store.studio.settings.listenVolume === 0.44);
  check('retry clears only its own pending warning', S.unsavedFromEarlierVisit.some(e=>e.host===C) && !S.unsavedFromEarlierVisit.some(e=>e.host===R));
  S.mount(w.document.getElementById('a'), R);
  S.slice.settings.listenVolume = 0.3; S.persist();
  R.generation++; S.unmount();
  S.mount(w.document.getElementById('b'), R); await tick();
  check('restored generation rejects old queued work', R.held.length===0 && S.slice.settings.listenVolume===0.44);
  S.slice.settings.listenVolume = 0.8; S.persist(); R.id='new'; S.unmount();
  S.mount(w.document.getElementById('a'), R); await tick();
  check('reused object with changed identity cannot receive old data', !R.held.length && S.slice.settings.listenVolume===0.44);
  check('no script errors while loading or running', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(results.join('\n'));
  console.log(`${results.length - fails}/${results.length} passed`);
  w.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exitCode = 2; });
