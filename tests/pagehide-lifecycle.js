'use strict';
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const key = 'itsh:GPTSynthetic:save';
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
    const raw = () => page.evaluate(k => localStorage.getItem(k), key);
    const hidden = () => page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const enter = async () => { await page.click('#h-go-studio'); await page.waitForSelector('#its-listen-vol'); };
    await page.goto(url);
    await page.fill('#h-name', 'Synthetic');
    await page.click('#h-create');
    await enter();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).data.venues.studio, key);
    const clean = await raw();
    await hidden(); await page.waitForTimeout(150);
    assert.equal(await raw(), clean); console.log('PASS clean mounted venue does not create a save revision on pagehide');
    await page.locator('#its-listen-vol').fill('37');
    await hidden();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).data.venues.studio.settings.listenVolume === .37, key);
    let changed = await raw();
    assert.equal(JSON.parse(changed).rev, JSON.parse(clean).rev + 1);
    await page.waitForTimeout(900); assert.equal(await raw(), changed);
    console.log('PASS changed volume flushed once; debounce does not create duplicate write');
    await page.click('#its-exit');
    await page.waitForSelector('#h-go-studio');
    await hidden(); await page.waitForTimeout(150);
    assert.equal(await raw(), changed);
    console.log('PASS home screen pagehide preserves exact save bytes after exiting studio');
    await page.reload(); await page.waitForSelector('#h-go-studio'); assert.equal(await raw(), changed);
    console.log('PASS browser reload retains exact previous revision, settings and save bytes');
    await enter();
    await page.locator('#its-listen-vol').fill('49');
    await page.click('#its-exit');
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).data.venues.studio.settings.listenVolume === .49, key);
    changed = await raw(); await hidden(); await page.waitForTimeout(900); assert.equal(await raw(), changed);
    console.log('PASS leaving a changed venue flushes the new setting exactly once across repeated mounts');
    assert.deepEqual(errors, []);
    console.log('PASS no uncaught page errors');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
