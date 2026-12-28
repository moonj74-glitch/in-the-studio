'use strict';
// The first page: Start is in view and works on a phone held sideways, a phone upright and a computer (0.11.6).
// Run: node tests/first-page.js [folder of the game]        Claude, Opus 5.6 (claude-opus-5-6)
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
(async () => {
  const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const [name, width, height] of [['phone sideways', 844, 390], ['small phone sideways', 667, 375], ['phone upright', 390, 844], ['computer', 1280, 800]]) {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForSelector('#h-create');
    const end = await page.$eval('#h-create', (b) => b.getBoundingClientRect().bottom);
    assert.ok(end <= height, `${name}: Start ends at ${end} of ${height}`);
    assert.ok(await page.evaluate(() => scrollY === 0 && document.documentElement.scrollWidth <= innerWidth), name + ': nothing scrolled or off the side');
    await page.fill('#h-name', 'Test Engineer'); await page.click('#h-create');
    await page.waitForFunction(() => !document.querySelector('#h-create'));
    // In a job the checklist and the work stand in the page in the order seen on screen, also after the phone is turned or the window made narrow.
    await page.click('#h-go-studio'); await page.waitForSelector('#its-start-first'); await page.evaluate(() => RC.studio.go('job', 'first'));
    await page.waitForSelector('.its-side');
    for (const w of [width, 1200, 390, width]) {
      await page.setViewportSize({ width: w, height });
      await page.waitForFunction((n) => (document.querySelector('.its-job-grid').firstElementChild.matches('.its-side')) === n, w <= 900);
      const at = await page.$$eval('.its-job-grid > *', (a) => a.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left)]; }));
      assert.ok(at[0][0] < at[1][0] || at[0][1] < at[1][1], name + ' at ' + w + ': order on screen ' + JSON.stringify(at));
    }
    assert.deepEqual(errors, []);
    console.log('PASS ' + name);
    await page.context().close();
  }
  await browser.close(); server.close(); console.log('ALL PASSED');
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
