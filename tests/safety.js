/* Safety checks: In the Studio never touches other games' saved progress, and a refresh or a
   full browser restart returns the player to where they were.  Run: node tests/safety.js */
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

// Saves from other games on the same address (shapes are synthetic; contents must survive byte for byte).
const FOREIGN = {
  'riffcity.save.v1': JSON.stringify({ schema: 1, version: '1.4.1', avatar: { skin: 2 }, progress: { done: { block: 1, rooftop: 2 } }, comp: { bpm: 96 } }),
  'riffcity.backup.v1': JSON.stringify({ schema: 1, note: 'previous good city save' }),
  'riffcity.corrupt.v1': '{not json at all',
  'dropthebeat.save': JSON.stringify({ lessons: 6, steps: 39, creations: [{ name: 'Courtyard groove', pattern: [1, 0, 1, 0] }] }),
  'dropthebeat:settings': 'volume=0.7',
  'squish-cosmos-save': JSON.stringify({ orbit: 3, creatures: ['blip'] }),
};

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-safety-'));
  const prof = 'S' + Date.now().toString(36);
  const launch = () => chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 900 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  let ctx = await launch();
  let page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(BASE + '?profile=' + prof);
  await page.evaluate((f) => { for (const [k, v] of Object.entries(f)) localStorage.setItem(k, v); }, FOREIGN);
  const snapshot = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  const foreignIntact = async (when) => {
    const all = await snapshot();
    const changed = Object.keys(FOREIGN).filter((k) => all[k] !== FOREIGN[k]);
    const stray = Object.keys(all).filter((k) => !(k in FOREIGN) && !k.startsWith('itsh:'));
    log(changed.length === 0 && stray.length === 0, `${when}: other games' saves untouched, and nothing written outside itsh: keys` + (changed.length ? ' — changed ' + changed : '') + (stray.length ? ' — stray ' + stray : ''));
  };

  await page.reload();
  await page.click('#h-create');
  await page.click('#h-go-studio');
  await page.click('#its-start-first');
  await page.click('#its-roll');
  await page.click('#its-st-rec'); await page.click('#its-act-rec');
  await page.click('#its-st-booth'); await page.click('#its-act-hp');
  await page.click('#its-st-patch');
  await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  await page.waitForSelector('.its-goals li[data-goal="same"].met', { timeout: 15000 });
  await page.click('[data-jack="cueA"]'); await page.click('#its-unplug'); await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  await page.click('#its-wrap');
  await page.waitForSelector('.its-done-screen');
  await page.click('[data-wear="wear.headphones"]');
  await page.waitForTimeout(300);
  await foreignIntact('After the first job and equipping a reward');

  // Refresh in a room: come back to that room.
  await page.evaluate(() => RC.studio.go('room', 'lab'));
  await page.reload();
  await page.waitForSelector('.its-room h1');
  log((await page.textContent('.its-room h1')) === 'Sound Lab', 'Refresh in the Sound Lab returns to the Sound Lab');

  // Refresh mid-job: land in that job's room, told the checklist restarts; rewards kept.
  await page.evaluate(() => RC.studio.go('job', 'mic'));
  await page.reload();
  await page.waitForSelector('.its-room h1');
  const room = await page.textContent('.its-room h1');
  const toast = await page.waitForSelector('.its-toast', { timeout: 3000 }).then((t) => t.textContent(), () => '');
  log(room === 'Live Room' && /middle of Mic Detective/.test(toast), 'Refresh mid-job returns to that job\'s room with a clear note', room + ' / ' + toast);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).data.venues.studio, 'itsh:' + prof + ':save');
  log(saved.jobs.first && saved.jobs.first.done && saved.awards['wear.headphones'], 'The finished job and its reward are still saved after the refreshes');

  // Full restart in the Lounge.
  await page.evaluate(() => RC.studio.go('lounge'));
  await ctx.close();
  ctx = await launch();
  page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(BASE + '?profile=' + prof);
  await page.waitForSelector('.its-lounge h1');
  log(/Engineer headphones/.test(await page.textContent('.its-look')), 'Browser restart returns to the Lounge, still wearing the headphones');

  // Leaving to the map is remembered too.
  await page.click('#its-exit');
  await page.reload();
  log(await page.isVisible('#h-go-studio'), 'After leaving to the map, a refresh opens the map');

  // Backup, restore, failed restore and recovery never touch other games' saves.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#h-backup')]);
  const bpath = path.join(dir, dl.suggestedFilename()); await dl.saveAs(bpath);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#h-restore')]);
  await fc.setFiles(bpath); await page.click('#h-restore-confirm'); await page.waitForSelector('#h-go-studio');
  await page.click('.h-tools summary'); await page.click('#h-sim-full');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#h-restore')]);
  await fc2.setFiles(bpath); await page.click('#h-restore-confirm'); await page.waitForSelector('#h-restore-error');
  await page.click('.h-actions .btn');
  await page.evaluate(() => { window.__itsTest.failWrites = 0; });
  await page.click('#h-recover'); await page.waitForTimeout(200);
  await foreignIntact('After backup, restore, a failed restore and recovery');
  await ctx.close();
  console.log(fails ? fails + ' failed' : 'all safety checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
