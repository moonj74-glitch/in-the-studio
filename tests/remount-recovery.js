'use strict';
// Save recovery across remounts, in a real browser with synthetic players only. Run: node tests/remount-recovery.js
// Covers: refused save adopted by the next visit, refused after leaving, the home-screen retry, restore versus
// a late save, a host object re-pointed at another profile, read-only state, and truthful "Saved" status.
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const server = createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
let failed = 0; let total = 0;
const check = (name, fn) => { total++; try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', String(e.message).split('\n')[0]); } };
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const opts = { headless: true };
  if (process.env.ITS_BROWSER_EXECUTABLE) opts.executablePath = process.env.ITS_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(opts);
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html?profile=';
  try {
    // ---- Part 1: slow and refusing hosts -------------------------------------------------------------
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + 'Recovery1');
    await page.fill('#h-name', 'Synthetic'); await page.click('#h-create');
    await page.evaluate(() => { const m = RC.studio.mount; RC.studio.mount = (el, host) => { window.__real = host; return m(el, host); }; });
    await page.click('#h-go-studio'); await page.waitForSelector('#its-listen-vol'); await page.click('#its-exit'); await page.waitForSelector('#h-go-studio');
    const out = await page.evaluate(async () => {
      const S = RC.studio; const el = document.createElement('div'); document.body.appendChild(el);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // Wait for the thing itself, not for a guess at how long it takes. A slow computer gets more time; a result that
      // never comes still ends after five seconds and fails its check.
      const until = async (done) => { const end = performance.now() + 5000; while (!done() && performance.now() < end) await wait(10); };
      const left = () => S.unsavedFromEarlierVisit.length;
      const status = () => { const n = el.querySelector('#its-save-status') || el.querySelector('[data-kind]'); return n ? n.dataset.kind : null; };
      const vol = (st) => st.slice.settings.listenVolume;
      // refuse: how many saves to refuse; delay: how long storage takes.
      const make = (id, v, delay, refuse) => {
        const slice = S.save.empty(); slice.settings.listenVolume = v;
        const store = { slice, writes: [], refuse: refuse || 0, delay };
        const host = Object.assign({}, window.__real, { id, generation: 1, venue: {
          load: () => JSON.parse(JSON.stringify(store.slice)),
          save: (k, s) => new Promise((r) => setTimeout(() => {
            if (store.refuse > 0) { store.refuse--; r({ ok: false, reason: 'synthetic refusal' }); return; }
            store.writes.push(s.settings.listenVolume); store.slice = JSON.parse(JSON.stringify(s)); r({ ok: true });
          }, store.delay)) } });
        return { host, store, again: () => Object.assign({}, host) };
      };
      const set = (v) => { S.slice.settings.listenVolume = v; return S.persist(); };
      const o = {};
      // 1. Refused while the next visit on the same profile is already showing it.
      const D = make('D', 0.2, 60, 1);
      S.mount(el, D.host); set(0.44); S.unmount(); S.mount(el, D.again());
      o.d = { shown: S.slice.settings.listenVolume, whileWaiting: status() };
      await until(() => status() === 'error'); o.d.afterRefusal = status(); o.d.stored = vol(D.store);
      S.unmount(); await until(() => vol(D.store) === 0.44 && !left()); o.d.afterLeaving = vol(D.store); o.d.kept = S.unsavedFromEarlierVisit.length;
      // 2. Refused after the player had left; the visit after that must offer it and save it.
      const E = make('E', 0.2, 40, 1);
      S.mount(el, E.host); set(0.55); S.unmount(); await until(() => left() === 1);
      o.e = { storedAfterRefusal: vol(E.store), kept: S.unsavedFromEarlierVisit.length };
      const other = make('Other', 0.9, 5);
      S.mount(el, other.host); await wait(40); o.e.otherShows = S.slice.settings.listenVolume; o.e.otherWrites = other.store.writes; S.unmount();
      S.mount(el, E.again()); o.e.shown = S.slice.settings.listenVolume; await until(() => vol(E.store) === 0.55 && status() === 'saved' && !left());
      o.e.stored = vol(E.store); o.e.status = status(); o.e.keptAfter = S.unsavedFromEarlierVisit.length; S.unmount();
      // 3. Refused twice, then accepted: still nothing lost.
      const F = make('F', 0.2, 20, 3);
      S.mount(el, F.host); set(0.61); S.unmount(); await until(() => left() === 1);
      S.mount(el, F.again()); await until(() => status() === 'error'); o.f = { status: status(), shown: S.slice.settings.listenVolume }; S.unmount(); await wait(60); await until(() => left() === 1);
      S.mount(el, F.again()); await until(() => vol(F.store) === 0.61 && status() === 'saved'); o.f.stored = vol(F.store); o.f.statusEnd = status(); S.unmount();
      // 4. Newer work saved by a later visit is never replaced by an older refused save.
      const G = make('G', 0.2, 20, 1);
      S.mount(el, G.host); set(0.33); set(0.77); await until(() => vol(G.store) === 0.77 && status() === 'saved' && !left());
      o.g = { stored: vol(G.store), kept: S.unsavedFromEarlierVisit.length, status: status() }; S.unmount();
      // 5. "Saved" is not shown while a newer change is still waiting.
      const H1 = make('H', 0.2, 60, 0);
      S.mount(el, H1.host); set(0.3); set(0.8); await until(() => vol(H1.store) === 0.3); o.h = { mid: status() }; await until(() => vol(H1.store) === 0.8 && status() === 'saved'); o.h.end = status(); o.h.stored = vol(H1.store); S.unmount();
      // 6. The host object is re-pointed at another profile before the queued save runs.
      const J = make('J', 0.2, 40, 0); const K = make('K', 0.95, 5, 0); const shared = J.host;
      S.mount(el, shared); set(0.31); set(0.71); S.unmount();
      shared.id = 'K'; shared.venue.load = K.host.venue.load; shared.venue.save = K.host.venue.save;
      S.mount(el, shared); o.j = { shown: S.slice.settings.listenVolume }; await until(() => vol(J.store) === 0.71); await wait(60);
      o.j.jStored = vol(J.store); o.j.kStored = vol(K.store); o.j.kWrites = K.store.writes; S.unmount();
      // 7. Read-only for a newer-format save does not leak into the next profile, and pending work never replaces that save.
      const L = make('L', 0.2, 5, 0); L.store.slice.v = 99; const M = make('M', 0.4, 5, 0);
      S.mount(el, L.host); o.l = { readOnly: Boolean(S.readOnly) }; await S.persist(); S.unmount(); await wait(20); o.l.writes = L.store.writes.length;
      S.mount(el, M.host); await set(0.48); o.l.nextStored = vol(M.store); S.unmount();
      // 8. Same millisecond: a pending change made at the stored save's own timestamp still wins.
      const N = make('N', 0.2, 60, 0); const now = Date.now; Date.now = () => 1700000000000; N.store.slice.updatedAt = 1700000000000;
      S.mount(el, N.host); set(0.52); S.unmount(); S.mount(el, N.again()); o.n = { shown: S.slice.settings.listenVolume }; Date.now = now; await wait(120); S.unmount();
      await wait(100);
      return o;
    });
    console.log('observed', JSON.stringify(out));
    check('refused then adopted: the change is on screen', () => assert.equal(out.d.shown, 0.44));
    check('refused then adopted: status says it is not saved yet, then that it failed', () => { assert.equal(out.d.whileWaiting, 'saving'); assert.equal(out.d.afterRefusal, 'error'); assert.equal(out.d.stored, 0.2); });
    check('refused then adopted: leaving without a new change writes it', () => assert.equal(out.d.afterLeaving, 0.44));
    check('refused then adopted: nothing stale is kept afterwards', () => assert.equal(out.d.kept, 0));
    check('refused after leaving: kept, not written', () => { assert.equal(out.e.storedAfterRefusal, 0.2); assert.equal(out.e.kept, 1); });
    check('refused after leaving: another profile never sees it', () => { assert.equal(out.e.otherShows, 0.9); assert.ok(!out.e.otherWrites.includes(0.55)); });
    check('refused after leaving: offered again, saved, then cleared', () => { assert.equal(out.e.shown, 0.55); assert.equal(out.e.stored, 0.55); assert.equal(out.e.status, 'saved'); assert.equal(out.e.keptAfter, 0); });
    check('repeated refusals stay truthful and end saved', () => { assert.equal(out.f.status, 'error'); assert.equal(out.f.shown, 0.61); assert.equal(out.f.stored, 0.61); assert.equal(out.f.statusEnd, 'saved'); });
    check('a newer saved change is not replaced by an older refused one', () => { assert.equal(out.g.stored, 0.77); assert.equal(out.g.kept, 0); assert.equal(out.g.status, 'saved'); });
    check('"Saved" waits for the newest change', () => { assert.equal(out.h.mid, 'saving'); assert.equal(out.h.end, 'saved'); assert.equal(out.h.stored, 0.8); });
    check('a re-pointed host object keeps each profile\'s data apart', () => { assert.equal(out.j.shown, 0.95); assert.equal(out.j.jStored, 0.71); assert.equal(out.j.kStored, 0.95); assert.ok(!out.j.kWrites.includes(0.31) && !out.j.kWrites.includes(0.71)); });
    check('a newer-format save is left alone and read-only ends with it', () => { assert.equal(out.l.readOnly, true); assert.equal(out.l.writes, 0); assert.equal(out.l.nextStored, 0.48); });
    check('a pending change made in the same millisecond is not rolled back', () => assert.equal(out.n.shown, 0.52));
    check('no page errors', () => assert.deepEqual(errors, []));
    await page.close();

    // ---- Part 2: the real standalone app ---------------------------------------------------------------
    const p2 = await browser.newPage(); const err2 = []; p2.on('pageerror', (e) => err2.push(e.message));
    const key = 'itsh:Recovery2:save';
    const stored = () => p2.evaluate((k) => JSON.parse(localStorage.getItem(k)).data.venues.studio.settings.listenVolume, key);
    await p2.goto(base + 'Recovery2');
    await p2.fill('#h-name', 'Synthetic Two'); await p2.click('#h-create');
    await p2.click('#h-go-studio'); await p2.waitForSelector('#its-listen-vol'); await p2.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).data.venues.studio, key);
    const before = await stored();
    // Storage is full at the moment the player leaves.
    await p2.evaluate(() => { __itsTest.failWrites = 2; RC.studio.slice.settings.listenVolume = 0.36; });
    await p2.click('#its-exit');
    await p2.waitForSelector('#h-retry-save');
    const during = await stored(); const notice = await p2.locator('#h-unsaved').innerText();
    check('full storage while leaving: home says so and the old save is intact', () => { assert.equal(during, before); assert.match(notice, /not saved yet/); assert.match(notice, /storage is full/); });
    await p2.click('#h-retry-save'); await p2.waitForTimeout(100);
    const stillThere = await p2.locator('#h-retry-save').count();
    check('a retry that fails keeps the notice', () => assert.equal(stillThere, 1));
    await p2.click('#h-retry-save'); await p2.waitForFunction(() => !document.querySelector('#h-retry-save'));
    const saved = await stored();
    check('a retry that works saves the change and clears the notice', () => assert.equal(saved, 0.36));
    // A restore must win over a studio change that was refused before it.
    await p2.evaluate((k) => { window.__backup = RC.harness.makeBackup(JSON.parse(localStorage.getItem(k)).data); }, key);
    await p2.click('#h-go-studio'); await p2.waitForSelector('#its-listen-vol');
    await p2.evaluate(() => { __itsTest.failWrites = 1; RC.studio.slice.settings.listenVolume = 0.91; });
    await p2.click('#its-exit'); await p2.waitForSelector('#h-retry-save');
    await p2.evaluate(() => RC.harness.previewRestore(window.__backup)); await p2.click('#h-restore-confirm'); await p2.waitForTimeout(100);
    const gone = await p2.locator('#h-retry-save').count();
    await p2.click('#h-go-studio'); await p2.waitForSelector('#its-listen-vol'); await p2.click('#its-exit'); await p2.waitForSelector('#h-go-studio');
    const afterRestore = await stored();
    check('after a restore the older refused change is not offered or written', () => { assert.equal(gone, 0); assert.equal(afterRestore, 0.36); });
    // A save still queued on the old host when the restore lands is refused, not merged.
    const late = await p2.evaluate(async (k) => {
      const S = RC.studio; let old; const m = S.mount; S.mount = (e, h) => { old = h; return m(e, h); };
      document.querySelector('#h-go-studio').click(); S.mount = m; const saveOld = old.venue.save; const slice = S.util.clone(S.slice); document.querySelector('#its-exit').click();
      RC.harness.previewRestore(window.__backup); document.querySelector('#h-restore-confirm').click();
      slice.settings.listenVolume = 0.05; const r = await saveOld('studio', slice);
      return { r, vol: JSON.parse(localStorage.getItem(k)).data.venues.studio.settings.listenVolume };
    }, key);
    check('a late save made before a restore cannot overwrite the restored record', () => { assert.equal(late.r.ok, false); assert.equal(late.r.superseded, true); assert.equal(late.vol, 0.36); });
    const mains = await p2.locator('main').count();
    check('the home screen has exactly one main landmark', () => assert.equal(mains, 1));
    check('no page errors in the app', () => assert.deepEqual(err2, []));
  } finally { await browser.close(); server.close(); }
  console.log(failed ? `RESULT ${failed} of ${total} FAILED` : `RESULT ALL ${total} PASS`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
