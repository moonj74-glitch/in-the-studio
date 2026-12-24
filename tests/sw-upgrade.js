// Browser regression for the Q19/Q20 content-stamped service worker: one origin, served root
// switched from the OLD pre-stamp candidate to the NEW stamped candidate, then a broken build.
// Synthetic data only; local loopback only; no deploys, no real user data; no repo edits at runtime.
// NOT RUN without Playwright. On a PC:
//   ITS_OLD_ROOT=<old-checkout> ITS_NEW_ROOT=<new-checkout> node tests/sw-upgrade.js
// ITS_NEW_ROOT defaults to this repo root; ITS_OLD_ROOT (e.g. c4fbfe7) must be supplied.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');

const OLD_ROOT = process.env.ITS_OLD_ROOT ? path.resolve(process.env.ITS_OLD_ROOT) : null;
const NEW_ROOT = process.env.ITS_NEW_ROOT ? path.resolve(process.env.ITS_NEW_ROOT) : path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

if (!OLD_ROOT || !fs.existsSync(path.join(OLD_ROOT, 'sw.js'))) {
  console.error('Set ITS_OLD_ROOT to an old (pre-stamp) candidate checkout containing sw.js, e.g. c4fbfe7.');
  process.exit(2);
}
const cacheName = (root) => /const CACHE = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'))[1];
const OLD_CACHE = cacheName(OLD_ROOT), NEW_CACHE = cacheName(NEW_ROOT);
const MARKER = 'SWUPGRADE-MARKER-' + process.pid; // injected only into served bytes, never into any file
const MARKER_FILE = 'studio/00-studio-core.js';
const PROF = ('SW' + Date.now().toString(36)).slice(0, 20); // <= 20 chars
const SAVE_KEY = 'itsh:' + PROF + ':save';

let servedRoot = OLD_ROOT, failPath = null, failCount = 0, swOverride = null, markerOn = false;
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (failPath && rel === '/' + failPath) { failCount++; res.writeHead(500); res.end('synthetic precache failure'); return; }
  if (rel === '/sw.js' && swOverride) { res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }); res.end(swOverride); return; }
  const file = path.resolve(servedRoot, '.' + (rel === '/' ? '/index.html' : rel));
  if (!file.startsWith(servedRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  let body = fs.readFileSync(file);
  if (markerOn && rel === '/' + MARKER_FILE) body = Buffer.concat([body, Buffer.from('\n/* ' + MARKER + ' */\n')]);
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(body);
});

async function pollSettled(page, pred, arg, timeoutMs, label) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    if (await page.evaluate(pred, arg)) return;
    if (Date.now() > end) throw new Error('timeout waiting for ' + label);
    await new Promise((r) => setTimeout(r, 250));
  }
}
const swIdle = async () => {
  const r = await navigator.serviceWorker.getRegistration();
  return !!r && !r.installing && !r.waiting && !!r.active && !!navigator.serviceWorker.controller;
};
const swSettled = async ({ old, next }) => {
  const keys = await caches.keys();
  const r = await navigator.serviceWorker.getRegistration();
  return keys.includes(next) && !keys.includes(old) && !!r && !!r.active && r.active.state === 'activated' && !r.installing && !r.waiting && !!navigator.serviceWorker.controller;
};

(async () => {
  assert.notEqual(NEW_CACHE, OLD_CACHE, 'old and new candidates must use different cache names (stamp changed)');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    const booted = () => window.RC && RC.harness && RC.studio && RC.studio.VERSION && !!document.querySelector('#h-go-studio');
    const servedMarker = () => page.evaluate(async ({ file, marker }) => (await (await fetch(file, { cache: 'no-store' })).text()).includes(marker), { file: MARKER_FILE, marker: MARKER });

    // Phase 1: old candidate served; install its SW; create a real synthetic profile via the UI.
    await page.goto(origin + '/index.html?profile=' + PROF);
    await page.waitForFunction(() => window.RC && RC.harness && !!document.querySelector('#h-name'), null, { timeout: 20000 });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await pollSettled(page, swIdle, null, 20000, 'initial SW control');
    await page.fill('#h-name', PROF);
    await page.click('#h-create');
    await page.waitForSelector('#h-go-studio', { timeout: 20000 });
    const saved0 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
    assert.equal(saved0?.data?.character?.name, PROF, 'synthetic profile saved under ' + SAVE_KEY);
    assert.ok((await page.evaluate(() => caches.keys())).includes(OLD_CACHE), 'old cache exists after first install');
    assert.equal(await servedMarker(), false, 'marker asset must NOT be served during the old-root phase');
    console.log('PASS old candidate installed SW cache ' + OLD_CACHE + ' with synthetic profile ' + PROF + ' saved');

    // Phase 2: same origin, served root switched to the new candidate; marker now served.
    servedRoot = NEW_ROOT; markerOn = true;
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await pollSettled(page, swSettled, { old: OLD_CACHE, next: NEW_CACHE }, 20000, 'SW replacement by the new stamped cache');
    await page.waitForFunction(booted, null, { timeout: 20000 });
    assert.equal(await servedMarker(), true, 'fresh marker asset must be served only after the new cache controls');
    console.log('PASS same-origin root switch: registration.update() -> real activation, cache ' + OLD_CACHE + ' deleted, ' + NEW_CACHE + ' controls, fresh marked asset served');

    // Phase 3: offline reload boots from the new cache; the real synthetic save survives.
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(booted, null, { timeout: 20000 });
    const saved1 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
    assert.equal(saved1?.data?.character?.name, PROF, 'synthetic save survives offline reload');
    assert.equal(await servedMarker(), true, 'offline cache serves the fresh marked asset');
    console.log('PASS offline reload from ' + NEW_CACHE + ' boots the app; synthetic save + marker survive');
    await context.setOffline(false);

    // Phase 4: newer-but-broken build (in-memory modified sw.js cache name, one precached file 500).
    swOverride = fs.readFileSync(path.join(NEW_ROOT, 'sw.js'), 'utf8').replace(/^const CACHE = '[^']+';$/m, "const CACHE = '" + NEW_CACHE + "-broken';");
    failPath = 'studio/16-console8.js'; failCount = 0;
    const controllerBefore = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL || null);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    const failEnd = Date.now() + 20000;
    while (failCount === 0) { if (Date.now() > failEnd) throw new Error('server never saw the failed precache request'); await new Promise((r) => setTimeout(r, 200)); }
    await pollSettled(page, swIdle, null, 20000, 'broken install to settle as redundant');
    await page.waitForTimeout(1000);
    const ks = await page.evaluate(() => caches.keys());
    assert.ok(ks.includes(NEW_CACHE), 'prior stamped cache remains: ' + ks.join(','));
    const controllerAfter = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL || null);
    assert.equal(controllerAfter, controllerBefore, 'failed install must NEVER control, even if an empty cache object exists');
    await page.reload();
    await page.waitForFunction(booted, null, { timeout: 20000 });
    assert.equal(await servedMarker(), true, 'old working version keeps serving the fresh marked asset after failed precache');
    console.log('PASS failed precache (' + failCount + 'x 500) stays on ' + NEW_CACHE + '; broken cache never controls');

    // Phase 5: still offline-safe after the failed install attempt.
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(booted, null, { timeout: 20000 });
    const saved2 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
    assert.equal(saved2?.data?.character?.name, PROF, 'synthetic save survives offline after the failed install');
    console.log('PASS offline synthetic save survives the failed subsequent install');

    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('ALL PASSED (sw upgrade e2e)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
