const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto((process.env.ITS_URL || 'http://127.0.0.1:8714/index.html') + '?profile=mic-regression');
    await page.click('#h-create');
    await page.click('#h-go-studio');
    await page.evaluate(() => {
      const studio = RC.studio;
      const effects = studio.audio.fx;
      const createMic = effects.mic;
      window.micCalls = [];
      effects.mic = (context, placement) => {
        const mic = createMic(context, placement);
        window.micCalls.push(['start', placement]);
        return {
          ...mic,
          set(next) {
            window.micCalls.push(['move', next]);
            return mic.set(next);
          },
        };
      };
      studio.save.finishJob(studio.slice, 'first');
      studio.go('job', 'mic');
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const lastCall = () => page.evaluate(() => window.micCalls.at(-1));
    await button('Save as A').click();
    await button('↑ Closer').click();
    await button('Save as B').click();
    await button('▶ A').click();
    assert.deepEqual(await lastCall(), ['start', { dist: 0.5, angle: 180 }]);
    await page.locator('.its-micfield').press('ArrowUp');
    assert.deepEqual(await lastCall(), ['move', { dist: 0.1, angle: 180 }]);
    assert.equal(await page.getByText('Listening live.', { exact: true }).count(), 1);
    await button('▶ B').click();
    assert.deepEqual(await lastCall(), ['start', { dist: 0.25, angle: 180 }]);
    await button('↻ Round right').click();
    assert.deepEqual(await lastCall(), ['move', { dist: 0.1, angle: -135 }]);
    assert.deepEqual(errors, []);
    console.log('PASS A/B snapshots stay fixed and both comparison buttons return to audible live positioning on movement.');
  } finally {
    await browser.close();
  }
}

check().catch((error) => { console.error(error); process.exitCode = 1; });