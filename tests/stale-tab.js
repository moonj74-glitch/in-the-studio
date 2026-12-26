'use strict';
// A tab that has fallen behind another tab can never save again, so it must not offer to try. It says why, lets the player
// keep its version as a file, and loads the newer progress only when asked. Nothing is merged. Synthetic players only.
// Run: node tests/stale-tab.js [folder]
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
const check = async (name, fn) => { total++; try { await fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', String(e.message).split('\n')[0]); } };
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const opts = { headless: true };
  if (process.env.ITS_BROWSER_EXECUTABLE) opts.executablePath = process.env.ITS_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(opts);
  const errors = [];
  const key = 'itsh:Stale:save';
  try {
    for (const viewport of [{ width: 1100, height: 800 }, { width: 320, height: 568 }]) {
      const at = ' (' + viewport.width + ' wide)';
      const ctx = await browser.newContext({ viewport, acceptDownloads: true });
      ctx.setDefaultTimeout(6000);
      const url = 'http://127.0.0.1:' + server.address().port + '/index.html?profile=Stale';
      const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); return p; };
      const raw = (p) => p.evaluate((k) => localStorage.getItem(k), key);
      const volume = async (p) => JSON.parse(await raw(p)).data.venues.studio.settings.listenVolume;
      const enter = async (p) => { await p.click('#h-go-studio'); await p.waitForSelector('#its-listen-vol'); };
      const change = (p, v) => p.evaluate((x) => { RC.studio.slice.settings.listenVolume = x; }, v);
      const fits = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].every((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.height >= 44; }), sel);
      const file = async (p, sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') }; };
      const read = (p, text) => p.evaluate((t) => { const r = RC.harness.readBackup(t); return { ok: r.ok, volume: r.ok && r.data.venues.studio.settings.listenVolume, name: r.ok && r.data.character.name, songs: r.ok && r.data.songs.length }; }, text);

      const one = await open();
      await one.fill('#h-name', 'Synthetic Behind'); await one.click('#h-create');
      await enter(one); await one.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).data.venues.studio, key);

      // Storage is full while leaving: trying again can work, so it is offered. Then another tab saves.
      await one.evaluate(() => { __itsTest.failWrites = 1; }); await change(one, 0.36);
      await one.click('#its-exit'); await one.waitForSelector('#h-retry-save');
      const two = await open();
      await two.waitForSelector('#its-exit, #h-go-studio');
      if (await two.locator('#its-exit').count()) await two.click('#its-exit');
      await enter(two); await change(two, 0.77); await two.evaluate(() => RC.studio.persist());
      const newer = await raw(two);
      await one.waitForSelector('#h-stale:not([hidden])');
      await check('once another tab has saved, the retry is withdrawn' + at, async () => {
        assert.equal(await one.locator('#h-retry-save').count(), 0);
        const card = await one.locator('#h-unsaved').innerText();
        assert.match(card, /can’t be saved from this tab/); assert.match(card, /another tab/);
        assert.doesNotMatch(card, /until it is saved|try saving|storage is full/i);
      });
      await check('the card and the bar fit, with buttons big enough to tap' + at, async () => {
        assert.ok(await fits(one, '#h-unsaved button, #h-stale button'));
        assert.ok(await one.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      });
      const kept = await file(one, '#h-keep-tab');
      await check('the downloaded version has the unsaved change and everything else' + at, async () => {
        assert.deepEqual(await read(one, kept.text), { ok: true, volume: 0.36, name: 'Synthetic Behind', songs: JSON.parse(newer).data.songs.length });
        assert.match(kept.name, /this tab/);
        assert.equal(await raw(one), newer);
        assert.equal(await one.locator('#h-keep-tab').count(), 1); // still offered: a download can be cancelled or lost
      });

      // Back in the studio in the same stale tab, with a further change.
      await enter(one); await change(one, 0.41); await one.evaluate(() => RC.studio.persist());
      await check('inside the studio it says how to keep the change and does not promise another try' + at, async () => {
        assert.equal(await one.locator('#its-save-status').getAttribute('data-kind'), 'error');
        const said = await one.locator('#its-toasts').innerText();
        assert.match(said, /Download this tab’s version/); assert.doesNotMatch(said, /will be tried again/);
        assert.equal((await read(one, (await file(one, '#h-stale-keep')).text)).volume, 0.41);
        assert.equal(await raw(one), newer);
      });
      await one.click('#its-exit'); await one.waitForSelector('#h-keep-tab');
      await check('leaving does not write over the newer progress' + at, async () => assert.equal(await raw(one), newer));

      // Loading the newer progress, then choosing what to do with the file.
      await one.click('#h-load-newer'); await one.waitForSelector('#h-stale', { state: 'hidden' }); await one.waitForSelector('#its-exit, #h-go-studio');
      if (await one.locator('#its-exit').count()) await one.click('#its-exit');
      await one.waitForSelector('#h-go-studio');
      await check('loading the newer progress shows it and leaves no card' + at, async () => { assert.equal(await volume(one), 0.77); assert.equal(await one.locator('#h-unsaved button').count(), 0); });
      const settled = await raw(one);
      await one.evaluate((t) => RC.harness.previewRestore(t), kept.text); await one.click('#h-restore-cancel');
      await check('looking at the file and cancelling changes nothing' + at, async () => assert.equal(await raw(one), settled));
      await two.close();
      await one.evaluate((t) => RC.harness.previewRestore(t), kept.text); await one.click('#h-restore-confirm'); await one.waitForSelector('#h-recover');
      const restored = await volume(one);
      await one.click('#h-recover');
      await check('restoring brings the change back, and the newer progress can still be recovered' + at, async () => { assert.equal(restored, 0.36); assert.equal(await volume(one), 0.77); });
      await ctx.close();
    }
    await check('no page errors', async () => assert.deepEqual(errors, []));
  } finally { await browser.close(); server.close(); }
  console.log(failed ? `RESULT ${failed} of ${total} FAILED` : `RESULT ALL ${total} PASS`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
