'use strict';
// The word "Saved" beside the volume slider is only shown while what is on screen is what is stored. Run: node tests/saved-word.js
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const key = 'itsh:GPTSynthetic:save';
let fails = 0;
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const opts = { headless: true };
  if (process.env.ITS_BROWSER_EXECUTABLE) opts.executablePath = process.env.ITS_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(opts);
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = 'http://127.0.0.1:' + server.address().port + '/index.html?profile=GPTSynthetic';
    const store = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const kept = async () => (await store()).data.venues.studio.settings.listenVolume;
    // Moves the slider and reads the word in the same instant, before the save that follows 0.8 seconds later.
    const move = (...to) => page.evaluate(list => { const e = document.querySelector('#its-listen-vol'); for (const v of list) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } return document.querySelector('#its-save-status').textContent; }, to);
    const word = text => page.waitForFunction(t => document.querySelector('#its-save-status').textContent.startsWith(t), text, { timeout: 8000 });
    const check = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ' | ' + e.message.split('\n').slice(0, 6).join(' ')); } };
    await page.goto(url);
    await page.fill('#h-name', 'Synthetic');
    await page.click('#h-create');
    await page.click('#h-go-studio'); await page.waitForSelector('#its-listen-vol');
    await move(37); await page.waitForTimeout(1000); await word('Saved'); assert.equal(await kept(), 0.37);
    await check('"Saved" goes away the moment the slider moves', async () => { assert.equal(await move(52), 'Saving…'); assert.equal(await kept(), 0.37); });
    await check('"Saved" returns once the new value is stored', async () => { await page.waitForTimeout(1000); await word('Saved'); assert.equal(await kept(), 0.52); });
    await check('moved and put back: "Saved" is true again, and nothing is written', async () => { const rev = (await store()).rev; assert.equal(await move(60, 52), 'Saved ✓'); await page.waitForTimeout(1000); assert.equal((await store()).rev, rev); await word('Saved'); });
    await check('refused by storage: "Not saved" stays until a save is really kept', async () => {
      await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('synthetic full storage'); }; });
      await move(64); await word('Not saved'); assert.equal(await kept(), 0.52);
      assert.match(await move(65), /^Not saved/);
      await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
      await word('Saved'); assert.equal(await kept(), 0.65);
    });
    await check('leaving at once still saves the last value', async () => { await move(71); await page.click('#its-exit'); await page.waitForSelector('#h-go-studio'); await page.waitForTimeout(300); assert.equal(await kept(), 0.71); });
    await check('no uncaught page errors', async () => assert.deepEqual(errors, []));
    console.log(fails ? fails + ' FAILED' : 'ALL 6 PASS'); if (fails) process.exitCode = 1;
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
