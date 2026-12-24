/* Layout and input check: every studio screen at desktop and phone sizes (no sideways scroll),
   a touch-only first job on a phone, and keyboard-only patching.  Run: node tests/layout.js OUTDIR */
const { chromium, devices } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
// F6: default used to be '.' (the repo root); default to a fresh temp dir instead
// and make sure the output directory exists. Tracked files are never touched.
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-layout-'));
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://127.0.0.1:8714/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const [label, opts] of [['desktop', { viewport: { width: 1366, height: 900 } }], ['phone', devices['iPhone 12']], ['small-phone', Object.assign({}, devices['iPhone SE'])]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + '?profile=lay' + label + Date.now());
    await page.click('#h-create');
    await page.click('#h-go-studio');
    await page.evaluate(() => { RC.studio.slice.jobs.first = { done: 1, plays: 1, last: 1, data: {} }; });
    const screens = [['lobby'], ['lounge'], ['lab'], ['golden'], ['freemix'], ['room', 'live']].concat((await page.evaluate(() => RC.studio.JOB_IDS)).map((j) => ['job', j]));
    const wide = [];
    for (const [s, a] of screens) {
      await page.evaluate(([x, y]) => RC.studio.go(x, y), [s, a]);
      await sleep(250);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (ov > 0) wide.push(s + (a ? ':' + a : '') + ' +' + ov + 'px');
      if (['job:first', 'job:mic', 'job:comp', 'job:finale', 'lounge:', 'job:echo'].includes(s + ':' + (a || ''))) await page.screenshot({ path: `${OUT}/${label}-${s}-${a || ''}.png`, fullPage: true });
    }
    log(wide.length === 0, `${label}: no sideways scroll on ${screens.length} screens` + (wide.length ? ' — ' + wide.join(', ') : ''));
    log(errs.length === 0, `${label}: no page errors` + (errs.length ? ' — ' + errs.join('; ') : ''));
    await ctx.close();
  }

  // Touch-only first job on a phone
  const tctx = await browser.newContext(devices['iPhone 12']);
  const tp = await tctx.newPage();
  await tp.goto(BASE + '?profile=touch' + Date.now());
  await tp.tap('#h-create'); await tp.tap('#h-go-studio'); await tp.tap('#its-start-first');
  await tp.tap('#its-roll');
  await tp.tap('#its-st-rec'); await tp.tap('#its-act-rec');
  await tp.tap('#its-st-booth'); await tp.tap('#its-act-hp');
  await tp.tap('#its-st-patch');
  await tp.tap('[data-jack="cueA"]'); await tp.tap('[data-jack="hp"]');
  await tp.waitForSelector('.its-goals li[data-goal="same"].met', { state: 'attached', timeout: 15000 }).catch(() => {});
  await tp.tap('[data-jack="cueA"]'); await tp.tap('#its-unplug'); await tp.tap('[data-jack="cueA"]'); await tp.tap('[data-jack="hp"]');
  const tOk = await tp.waitForSelector('#its-wrap-float', { state: 'visible', timeout: 8000 }).then(() => true, () => false);
  log(tOk, 'phone: first job completed with touch taps only');
  await tp.screenshot({ path: `${OUT}/phone-first-patched.png`, fullPage: true });
  await tctx.close();

  // Keyboard-only patching
  const kctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const kp = await kctx.newPage();
  await kp.goto(BASE + '?profile=keys' + Date.now());
  await kp.click('#h-create'); await kp.click('#h-go-studio');
  await kp.evaluate(() => { RC.studio.slice.jobs.first = { done: 1, plays: 1, last: 1, data: {} }; RC.studio.go('job', 'cable'); });
  const press = async (sel) => { await kp.focus(sel); await kp.keyboard.press('Enter'); };
  await press('[data-jack="mic1"]'); await press('[data-jack="pre1in"]');
  await press('[data-jack="pre1"]'); await press('[data-jack="rec1"]');
  await press('[data-jack="cueA"]'); await press('[data-jack="hp"]');
  const kOk = await kp.waitForSelector('.its-goals li[data-goal="record"].met', { timeout: 3000 }).then(() => true, () => false)
    && await kp.$('.its-goals li[data-goal="phones"].met') !== null;
  await kp.focus('.its-w-stage');
  await kp.keyboard.press('ArrowRight');
  const atRec = await kp.$eval('#its-st-rec', (b) => b.getAttribute('aria-pressed'));
  log(kOk && atRec === 'true', 'keyboard: patched with Enter on jacks; arrow keys walk between stations');
  await kctx.close();
  await browser.close();
  console.log(fails ? fails + ' failed' : 'all layout/input checks passed');
  process.exit(fails ? 1 : 0);
})();
