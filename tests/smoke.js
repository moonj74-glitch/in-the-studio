// Smoke test: load, create a player, enter the studio, open every job screen and the extras; report console errors.
const { chromium } = require('playwright');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(BASE + '?profile=smoke' + Date.now());
  await page.click('#h-create');
  await page.click('#h-go-studio');
  await page.waitForSelector('#its-start-first');
  const jobs = await page.evaluate(() => RC.studio.JOB_IDS);
  for (const id of jobs) {
    await page.evaluate((j) => RC.studio.go('job', j), id);
    await page.waitForTimeout(300);
    const t = await page.textContent('.its-job h1').catch(() => 'NO H1');
    console.log('job', id, '->', t);
  }
  for (const s of ['lounge', 'lab', 'golden', 'freemix', 'lobby']) {
    await page.evaluate((x) => RC.studio.go(x), s);
    await page.waitForTimeout(300);
    console.log('screen', s, '->', await page.textContent('#its-main h1').catch(() => 'NO H1'));
  }
  for (const r of ['live', 'control', 'patch', 'lab', 'lounge']) { await page.evaluate((x) => RC.studio.go('room', x), r); }
  console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
