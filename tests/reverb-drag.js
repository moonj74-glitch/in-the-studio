const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto((process.env.ITS_URL || 'http://127.0.0.1:8714/index.html') + '?profile=reverb-regression');
    await page.click('#h-create');
    await page.click('#h-go-studio');
    await page.evaluate(() => {
      const studio = RC.studio;
      studio.save.finishJob(studio.slice, 'first');
      studio.go('job', 'reverb');
      const decay = document.querySelector('.its-slider[data-key="decay"] input[type=range]');
      decay.value = '0.6';
      decay.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const room = page.locator('.its-rv');
    await room.scrollIntoViewIfNeeded();
    await page.locator('.its-w-controls button').first().click();
    await page.locator('.its-rv.rolling').waitFor();
    const matrix = await page.locator('.rv-singer > g').evaluate((figure) => {
      const placement = new DOMMatrix(getComputedStyle(figure).transform);
      return [placement.a, placement.e, placement.f];
    });
    assert.deepEqual(matrix, [0.72, -36, -122], 'playback must preserve singer placement and scale');
    await room.scrollIntoViewIfNeeded();
    const figure = room.locator('.rv-singer > g');
    const box = await figure.boundingBox();
    const center = [box.x + box.width / 2, box.y + box.height / 2];
    assert.equal(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.rv-singer')), center), true, 'the singer is reachable by pointer');
    const target = await room.evaluate((svg) => {
      const x = Number(svg.querySelector('.rv-singer').getAttribute('transform').match(/translate\(([\d.]+)/)[1]);
      return new DOMPoint(x + 30, 0).matrixTransform(svg.getScreenCTM()).x;
    });
    await page.mouse.move(...center);
    await page.mouse.down();
    await page.mouse.move(target, center[1], { steps: 10 });
    await page.mouse.up();
    const preDelay = await page.locator('.its-slider[data-key="predelay"] input[type=range]').evaluate((input) => Number(input.value));
    assert.ok(preDelay >= 0.06 && preDelay <= 0.13, 'modest physical drag should set a modest pre-delay: ' + preDelay);
    assert.deepEqual(errors, []);
    console.log('PASS The singer stays in the room while audio plays and dragging sets a modest pre-delay.');
  } finally {
    await browser.close();
  }
}
check().catch((error) => { console.error(error); process.exitCode = 1; });