/* 0.11.0-draft joins three lines: the walkable rooms (scene-0.11), the December 14 repairs of the public copy, and the later
   save repairs, Phase, the 8-track console and the effects rack. This checks that a piece of each is really in one game.
   Written by Claude, Opus 5.6 (claude-opus-5-6), 2026-12-23. Made-up player only.  Run: node tests/one-version.js */
const { chromium } = require('playwright');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
let fails = 0;
const check = async (msg, fn) => { let ok = false, why = ''; try { ok = !!(await fn()); } catch (e) { why = ' (' + e.message.split('\n')[0].slice(0, 110) + ')'; } if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg + why); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(3000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=ONE'); await p.fill('#h-name', 'Pat'); await p.click('#h-create'); await p.waitForSelector('#h-go-studio');
  await check('December 14: the device’s reduce-motion setting is followed until the player chooses', () => p.evaluate(() => document.documentElement.classList.contains('reduce-motion')));
  await check('December 14: the backup date is shown after a backup, and the file is not called a test', async () => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /backup/i }).first().click()]);
    return !/test/i.test(d.suggestedFilename()) && /Last backup downloaded/.test(await p.textContent('#h-last-backup'));
  });
  await p.click('#h-go-studio'); await p.waitForSelector('#its-root h1');
  await p.evaluate(() => { const S = RC.studio; ['first', 'reverb', 'echo'].forEach((j) => S.save.finishJob(S.slice, j)); return S.persist(); });
  for (const [job, name] of [['reverb', 'Reverb Rooms'], ['echo', 'Echo Courier']]) await check('rooms: ' + name + ' has its walkable picture', async () => { await p.evaluate((j) => RC.studio.go('job', j), job); await p.waitForTimeout(200); return await p.locator('#its-root svg[tabindex], #its-root [role=application], #its-root .its-w-scene, #its-root .its-scene').count() > 0; });
  await check('later work: the 8-track console opens', async () => { await p.evaluate(() => RC.studio.go('console8')); return await p.locator('#its-c8-save').count() === 1; });
  await check('later work: a full library never drops a mix by itself', () => p.evaluate(() => { const S = RC.studio; return typeof S.save.addSession === 'function' && !S.save.trimSessions; }));
  await check('joined: opening a city song does not add a copy until it is saved', async () => { const n = await p.evaluate(() => RC.studio.slice.sessions.length); await p.evaluate(() => RC.studio.go('freemix')); await p.click('[data-song="song-rooftop"]'); await p.waitForTimeout(300); const during = await p.evaluate(() => RC.studio.slice.sessions.length); await p.click('#its-free-save'); await p.waitForTimeout(400); return during === n && await p.evaluate(() => RC.studio.slice.sessions.length) === n + 1; });
  await check('joined: a nearly full library says so', () => p.evaluate(() => { const S = RC.studio, one = S.slice.sessions[0]; return /Library nearly full: 36 of 40/.test(S.save.libraryNote({ sessions: Array(36).fill(one) })) && S.save.libraryNote({ sessions: [one] }) === ''; }));
  await check('no page errors ' + errs.join(' | '), async () => !errs.length);
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
