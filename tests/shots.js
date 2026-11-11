const { chromium, devices } = require('playwright');
const OUT = process.argv[2];
const BASE = 'http://127.0.0.1:8714/index.html';
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const [label, opts] of [['desk', { viewport: { width: 1280, height: 900 } }], ['phone', devices['iPhone 12']]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(BASE + '?profile=shot' + label + Date.now());
    await page.click('#h-create');
    await page.screenshot({ path: `${OUT}/${label}-map.png`, fullPage: true });
    await page.click('#h-go-studio');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${label}-lobby.png`, fullPage: true });
    for (const j of (process.argv[3] || 'first').split(',')) {
      await page.evaluate((x) => RC.studio.go('job', x), j);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${label}-${j}.png`, fullPage: true });
    }
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(label, 'horizontal overflow px:', ov);
    await ctx.close();
  }
  await browser.close();
})();
