/* App-shell checks: home screen, character editing, song preview, settings, "Up next",
   offline start after the first visit, and phone layout.  Run: node tests/app.js [OUTDIR] */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-app-'));
fs.mkdirSync(OUT, { recursive: true }); // F6: an explicit OUT path must exist before screenshots
let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-app-browser-'));
  const prof = 'P' + Date.now().toString(36);
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 900 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '?profile=' + prof);
  log(await page.isVisible('text=Make your engineer'), 'First visit opens the character creator');
  await page.fill('#h-name', 'Rae');
  await page.selectOption('[data-look="accessory"]', 'beanie');
  await page.selectOption('[data-look="top"]', '2');
  await page.click('#h-create');
  await page.waitForSelector('#h-go-studio');
  log((await page.textContent('.h-whotext h1')) === 'Rae', 'Home screen shows the new engineer');
  log(!(await page.isVisible('text=Echo Studio')) && !(await page.isVisible('text=LOCAL TEST BUILD')), 'No stub city places or test banner on the home screen');
  await page.screenshot({ path: path.join(OUT, 'home-desktop.png'), fullPage: true });

  const b = page.locator('.h-song button').first();
  await b.click(); await page.waitForTimeout(700);
  const lvl = await page.evaluate(() => Math.max(...RC.studio.audio.mixLevels()));
  log((await b.textContent()).includes('Stop') && lvl > -50, 'A song on the home screen plays (mix level ' + lvl.toFixed(1) + ' dB)');
  await b.click();

  await page.click('#h-edit-char');
  await page.fill('#h-name', 'Rae Okoro');
  await page.selectOption('[data-look="hair"]', '2');
  await page.click('#h-create');
  await page.waitForSelector('#h-go-studio');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).data.character, 'itsh:' + prof + ':save');
  log(saved.name === 'Rae Okoro' && saved.look.hair === 2 && saved.look.accessory === 'beanie', 'Editing the name and look saves');

  await page.check('#h-pref-motion');
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForSelector('#h-go-studio');
  log(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion')) && await page.isChecked('#h-pref-motion'), 'Reduce motion is saved and applied after a reload');
  const anim = await page.evaluate(() => { const d = document.createElement('div'); d.className = 'its-rec on'; document.body.appendChild(d); const a = getComputedStyle(d).animationName; d.remove(); return a; });
  log(anim === 'none', 'With reduce motion on, the blinking REC light does not animate');
  await page.uncheck('#h-pref-motion');

  await page.click('#h-go-studio');
  await page.waitForSelector('#its-start-first');
  log(!(await page.$('#its-upnext')), 'Before the first job, the lobby points only at the first job');
  log((await page.textContent('#its-exit')).includes('Home'), 'The exit button says Home');
  await page.evaluate(() => { RC.studio.save.finishJob(RC.studio.slice, 'first'); RC.studio.go('lobby'); });
  log((await page.getAttribute('#its-upnext [data-next]', 'data-next')) === 'cable', 'After the first job, Up next suggests Cable Crew');
  await page.click('#its-upnext [data-next]');
  log(await page.isVisible('.its-job[data-job="cable"]'), 'Up next opens the suggested job');
  // Interface sounds switch is remembered.
  await page.evaluate(() => RC.studio.go('lobby'));
  const sfxBox = page.locator('label.its-check', { hasText: 'Interface sounds' }).locator('input');
  await sfxBox.uncheck(); await page.waitForTimeout(300);
  await page.reload(); await page.waitForSelector('.its-lobby');
  log(!(await page.locator('label.its-check', { hasText: 'Interface sounds' }).locator('input').isChecked()) && await page.evaluate(() => RC.studio.audio.sfxOn === false), 'Turning interface sounds off is remembered after a reload');
  await page.locator('label.its-check', { hasText: 'Interface sounds' }).locator('input').check();

  // Studio notebook: pages appear for finished jobs.
  await page.evaluate(() => RC.studio.go('lounge'));
  const pages = await page.$$eval('#its-notebook details.its-page', (d) => d.map((x) => x.dataset.page));
  await page.click('#its-notebook details[data-page="first"] summary');
  log(pages.join() === 'first' && /Dr. Reed explains/.test(await page.textContent('#its-notebook details[data-page="first"]')), 'Studio notebook has a page for each finished job, with Dr. Reed\'s notes');

  // Ranks, promotion and the Studio Showcase.
  await page.evaluate(() => RC.studio.go('lobby'));
  log(/Junior engineer/.test(await page.textContent('#its-rank') || ''), 'Lobby shows the engineer rank');
  await page.evaluate(() => { const S = RC.studio; ['where', 'mic', 'room'].forEach((j) => S.save.finishJob(S.slice, j)); S.go('job', 'hotline'); });
  await page.locator('button', { hasText: 'Play the band' }).click();
  await page.click('#its-st-cue');
  for (let i = 0; i < 9; i++) await page.click('.its-slider[data-key="cue.gtr"] button[aria-label^="Raise"]');
  await page.click('[role=radiogroup][aria-label="Listen to:"] [data-value="cue"]'); await page.waitForTimeout(200);
  await page.click('[role=radiogroup][aria-label="Listen to:"] [data-value="rec"]'); await page.waitForTimeout(200);
  await page.click('#its-wrap'); await page.waitForSelector('.its-done-screen');
  log(/Assistant engineer/.test(await page.textContent('#its-promo') || ''), 'Finishing the fourth activity shows a promotion to Assistant engineer');
  await page.evaluate(() => { const S = RC.studio; S.ACTIVITY_IDS.forEach((j) => S.save.finishJob(S.slice, j)); S.go('lobby'); });
  log(await page.isVisible('#its-showcase-card'), 'With all twelve activities done, the lobby offers the Studio Showcase');
  await page.click('#its-showcase-card button');
  await page.waitForSelector('#its-cert');
  const cert = await page.textContent('#its-cert');
  const credits = await page.$$eval('.its-credit b', (b) => b.map((x) => x.textContent));
  log(/Rae Okoro/.test(cert) && /Senior engineer/.test(cert) && credits.includes('Juniper Hale') && credits.includes('Benny'), 'Showcase shows the certificate (name, rank) and credits', credits.join(', '));
  await page.click('#its-showcase-play'); await page.waitForTimeout(800);
  const lv = await page.evaluate(() => Math.max(...RC.studio.audio.mixLevels()));
  log(lv > -50, 'Showcase plays the Finale mix (level ' + lv.toFixed(1) + ' dB)');
  await page.click('#its-showcase-play');
  await page.screenshot({ path: path.join(OUT, 'showcase.png'), fullPage: true });

  // Room pictures: tap (or press Enter on) the glowing equipment to start a job.
  await page.evaluate(() => RC.studio.go('room', 'live'));
  await page.click('.its-hot[data-go="mic"] .ring', { force: true });
  log(await page.isVisible('.its-job[data-job="mic"]'), 'Tapping the mic stand in the Live Room starts Mic Detective');
  await page.evaluate(() => RC.studio.go('room', 'lab'));
  await page.focus('.its-hot[data-go="echo"]'); await page.keyboard.press('Enter');
  log(await page.isVisible('.its-job[data-job="echo"]'), 'Enter on a Sound Lab hotspot starts Echo Courier (keyboard)');
  await page.evaluate(() => RC.studio.go('room', 'patch'));
  log(await page.$('.its-hot.done[data-go="first"]') !== null, 'Finished jobs show as done in the room picture');
  await page.click('#its-exit');
  await page.waitForSelector('#h-go-studio');

  // Offline: after the first visit the service worker has the files; the app opens with no network.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  const offlineOk = await page.waitForSelector('#h-go-studio', { timeout: 8000 }).then(() => true, () => false);
  log(offlineOk, 'With the network off, the app still opens from its offline copy');
  await ctx.setOffline(false);
  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();

  for (const [label, dev] of [['phone', devices['iPhone 12']], ['small-phone', devices['iPhone SE']]]) {
    const c = await chromium.launch(); const pc = await c.newContext(dev); const p = await pc.newPage();
    await p.goto(BASE + '?profile=m' + label + Date.now());
    const ov1 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.tap('#h-create'); await p.waitForSelector('#h-go-studio');
    const ov2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.screenshot({ path: path.join(OUT, 'home-' + label + '.png'), fullPage: true });
    log(ov1 <= 0 && ov2 <= 0, label + ': creator and home screen fit without sideways scrolling');
    await p.tap('#h-go-studio');
    await p.evaluate(() => { RC.studio.save.finishJob(RC.studio.slice, 'first'); RC.studio.go('lobby'); });
    const boardFolded = !(await p.$eval('#its-board', (d) => d.open));
    await p.tap('summary.its-board-sum');
    log(boardFolded && await p.isVisible('[data-start="cable"]'), label + ': lobby job board folds on phones and opens on tap');
    await p.evaluate(() => RC.studio.go('job', 'reverb'));
    const folded = !(await p.$eval('details.its-side', (d) => d.open)) && /0 of 4 done/.test(await p.textContent('summary.its-side-sum'));
    await p.tap('summary.its-side-sum');
    log(folded && await p.$eval('details.its-side', (d) => d.open) && await p.isHidden('#its-wrap-float'), label + ': job checklist folds to one line and opens on tap; no wrap button until done');
    await c.close();
  }
  console.log(fails ? fails + ' failed' : 'all app checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
