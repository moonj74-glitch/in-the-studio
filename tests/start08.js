'use strict';
// How the studio starts when something is missing (0.11.8). Made-up saves only. Run: node tests/start08.js
// Claude, Opus 5.6 (claude-opus-5-6).
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const key = 'itsh:GPTSynthetic:save';
let missing = null, fails = 0, checks = 0;
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep) || (missing && pathname.endsWith(missing))) { res.writeHead(404); return res.end(); }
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
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html?profile=GPTSynthetic';
  const check = async (name, fn) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    try { await fn(ctx); checks++; console.log('PASS ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } finally { missing = null; await ctx.close(); }
  };
  const start = async (ctx) => { // a player with a save
    const p = await ctx.newPage(); await p.goto(url); await p.waitForSelector('#h-name');
    await p.fill('#h-name', 'Made Up'); await p.locator('form button[type=submit], .h-create button.primary, button.primary').first().click();
    await p.waitForFunction(k => localStorage.getItem(k), key); return p;
  };
  await check('a returning player: the page leaves the focus at the top', async ctx => {
    const p = await start(ctx); await p.reload(); await p.waitForFunction(() => /Made Up/.test(document.body.innerText));
    assert.equal(await p.evaluate(() => document.activeElement === document.body), true);
  });
  await check('storage blocked altogether: the studio still opens', async ctx => {
    const p = await ctx.newPage();
    await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
    await p.goto(url); await p.waitForSelector('#h-name', { timeout: 5000 });
  });
  await check('a save that cannot be read is not taken for no save; Reload brings it back', async ctx => {
    const p = await start(ctx); const before = await p.evaluate(k => localStorage.getItem(k), key);
    const q = await ctx.newPage();
    await q.addInitScript(() => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { if (this === localStorage) throw new DOMException('busy'); return g.call(this, k); }; } });
    await q.goto(url); await q.waitForSelector('#h-reload'); assert.equal(await q.locator('#h-name').count(), 0);
    await q.click('#h-reload'); await q.waitForFunction(() => /Made Up/.test(document.body.innerText));
    assert.equal(await q.evaluate(k => localStorage.getItem(k), key), before);
  });
  await check('a game file that does not arrive: the page says so, offers Reload and changes nothing', async ctx => {
    const p = await start(ctx); const before = await p.evaluate(k => localStorage.getItem(k), key);
    missing = '16-console8.js'; const q = await ctx.newPage(); await q.goto(url);
    await q.getByRole('button', { name: 'Reload' }).waitFor({ timeout: 5000 });
    assert.match(await q.textContent('#h-app'), /did not load/); assert.equal(await q.evaluate(k => localStorage.getItem(k), key), before);
    missing = null; await q.getByRole('button', { name: 'Reload' }).click(); await q.waitForFunction(() => /Made Up/.test(document.body.innerText));
  });
  console.log(checks + ' passed, ' + fails + ' failed'); await browser.close(); server.close(); process.exit(fails ? 1 : 0);
})();
