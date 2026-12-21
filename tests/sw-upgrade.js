// Browser regression for the Q19/Q20 content-stamped service worker: one origin, served root
// switched from the OLD pre-stamp candidate to the NEW stamped candidate, then a broken build.
// Synthetic data only; local loopback only; no deploys, no real user data.
// NOT RUN without Playwright. On a PC:
//   ITS_OLD_ROOT=<old-checkout> ITS_NEW_ROOT=<new-checkout> node tests/sw-upgrade.js
// ITS_NEW_ROOT defaults to this repo root; ITS_OLD_ROOT (e.g. c4fbfe7) must be supplied.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');

const OLD_ROOT = process.env.ITS_OLD_ROOT ? path.resolve(process.env.ITS_OLD_ROOT) : null;
const NEW_ROOT = process.env.ITS_NEW_ROOT ? path.resolve(process.env.ITS_NEW_ROOT) : path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

if (!OLD_ROOT || !fs.existsSync(path.join(OLD_ROOT, 'sw.js'))) {
  console.error('Set ITS_OLD_ROOT to an old (pre-stamp) candidate checkout containing sw.js, e.g. c4fbfe7.');
  process.exit(2);
}
const cacheName = (root) => /const CACHE = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'))[1];
const OLD_CACHE = cacheName(OLD_ROOT), NEW_CACHE = cacheName(NEW_ROOT);

let servedRoot = OLD_ROOT, failPath = null;
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (failPath && rel === '/' + failPath) { res.writeHead(500); res.end('synthetic precache failure'); return; }
  const file = path.resolve(servedRoot, '.' + (rel === '/' ? '/index.html' : rel));
  if (!file.startsWith(servedRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(fs.readFileSync(file));
});
const booted = () => window.RC && RC.S && RC.S.VERSION && !!document.querySelector('#h-create');

(async () => {
  assert.notEqual(NEW_CACHE, OLD_CACHE, 'old and new candidates must use different cache names (stamp changed)');
  const newCore = fs.readFileSync(path.join(NEW_ROOT, 'studio', '00-studio-core.js'), 'utf8');

  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const context = await browser.newContext(); // service workers allowed (default)
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

    // Phase 1: old candidate served; install its SW; seed synthetic storage.
    await page.goto(origin + '/index.html');
    await page.waitForFunction(booted, null, { timeout: 20000 });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
    await page.evaluate(() => localStorage.setItem('its-sw-upgrade-synthetic', JSON.stringify({ note: 'kept', at: 1 })));
    assert.ok((await page.evaluate(() => caches.keys())).includes(OLD_CACHE), 'old cache exists after first install');
    console.log('PASS old candidate installed SW cache ' + OLD_CACHE + ' with synthetic storage seeded');

    // Phase 2: same origin, served root switched to the new candidate; reload must replace the SW.
    servedRoot = NEW_ROOT;
    await page.reload();
    await page.waitForFunction((nc, oc) => caches.keys().then((ks) => ks.includes(nc) && !ks.includes(oc)), NEW_CACHE, OLD_CACHE, { timeout: 20000 });
    await page.waitForFunction(booted, null, { timeout: 20000 });
    const servedCore = await page.evaluate(async () => await (await fetch('studio/00-studio-core.js', { cache: 'no-store' })).text());
    assert.equal(servedCore, newCore, 'after upgrade the page must serve the NEW 00-studio-core.js bytes through the new cache');
    console.log('PASS served root switched on the same origin: SW replaced, cache ' + OLD_CACHE + ' deleted, ' + NEW_CACHE + ' active, fresh asset served');

    // Phase 3: offline reload still boots from the new cache and keeps synthetic storage.
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(booted, null, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('its-sw-upgrade-synthetic'))), { note: 'kept', at: 1 }, 'synthetic storage survives offline reload');
    console.log('PASS offline reload from ' + NEW_CACHE + ' boots the app and retains synthetic storage');
    await context.setOffline(false);

    // Phase 4: a newer-but-broken build (changed sw.js, one precached file 500) must NOT take over.
    const broken = fs.mkdtempSync(path.join(os.tmpdir(), 'its-broken-build-'));
    fs.cpSync(NEW_ROOT, broken, { recursive: true, filter: (src) => !src.includes('.git') });
    const swPath = path.join(broken, 'sw.js');
    fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/^const CACHE = '[^']+';$/m, "const CACHE = '" + NEW_CACHE + "-broken';"));
    servedRoot = broken; failPath = 'studio/16-console8.js';
    await page.reload();
    await page.waitForTimeout(3000); // give the browser time to attempt the broken install
    const ks = await page.evaluate(() => caches.keys());
    assert.ok(ks.includes(NEW_CACHE) && !ks.some((k) => k.includes('-broken')), 'failed precache must not activate a new cache: ' + ks.join(','));
    await page.waitForFunction(booted, null, { timeout: 20000 });
    const servedCore2 = await page.evaluate(async () => await (await fetch('studio/00-studio-core.js', { cache: 'no-store' })).text());
    assert.equal(servedCore2, newCore, 'old working version keeps serving after a failed precache');
    console.log('PASS failed precache stays on the old working version (' + NEW_CACHE + ' still controlling)');

    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('ALL PASSED (sw upgrade e2e)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
