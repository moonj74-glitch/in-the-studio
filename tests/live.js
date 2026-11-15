/* Mic Detective as a playable live room: drag the mic stand (mouse and touch), hear the artist react,
   and see direct and room sound drawn in the picture.  Run: node tests/live.js [OUTDIR]  (server on :8714) */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-live-'));
let fails = 0;
const log = (ok, msg, extra) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg + (!ok && extra ? ' — ' + extra : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const met = (p, id, t) => p.waitForSelector(`.its-goals li[data-goal="${id}"].met`, { state: 'attached', timeout: t || 6000 }).then(() => true, () => false);
const errs = [];
const center = async (p, sel) => { const b = await (await p.$(sel)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const spot = (di, ai) => `.its-micfield .spot[data-di="${di}"][data-ai="${ai}"]`;
const read = (p) => p.textContent('.its-mic-read');
const said = (p) => p.textContent('.its-mic-bubble');

async function open(p, prof, variant) {
  await p.goto(BASE + '?profile=' + prof);
  await p.click('#h-create'); await p.click('#h-go-studio');
  await p.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'mic'); S.go('job', 'mic'); }, variant);
  await p.waitForSelector('.its-micfield');
  await p.$eval('.its-micfield', (el) => el.scrollIntoView({ block: 'center' }));
}

(async () => {
  // ---------------- Mouse: drag the stand ----------------
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  let p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await open(p, 'LV' + Date.now().toString(36), 0);
  log(/press Play/.test(await said(p)), 'Juniper asks you to press Play and move the mic around her');
  await p.locator('button', { hasText: 'Play through the mic' }).first().click(); await sleep(300);
  const dragTo = async (sel, via) => {
    const [mx, my] = await center(p, '.its-micfield .mic');
    await p.mouse.move(mx, my); await p.mouse.down();
    for (const v of via || []) { const [vx, vy] = await center(p, v); await p.mouse.move(vx, vy, { steps: 6 }); }
    const [tx, ty] = await center(p, sel); await p.mouse.move(tx, ty, { steps: 8 }); await p.mouse.up(); await sleep(250);
  };
  await dragTo(spot(0, 0), [spot(2, 0), spot(1, 0)]);
  log(/0\.1 m/.test(await read(p)) && /Whoa, lots of bass/.test(await said(p)), 'Dragging the stand right up to Juniper: 0.1 m, and she says there is lots of bass', await said(p));
  log(await met(p, 'move'), 'Dragging through several spots while playing counts as moving the mic to three spots');
  await dragTo(spot(2, 4));
  log(/180°/.test(await read(p)) && /muffled/.test(await said(p)), 'Dragging behind her: she says it is muffled', await said(p));
  await dragTo(spot(5, 0));
  log(/3 m/.test(await read(p)) && /far away/.test(await said(p)), 'Dragging far away: she says she sounds far away', await said(p));
  const op = async () => Number(await p.$eval('.its-micfield .refl', (e) => getComputedStyle(e).opacity));
  const farRefl = await op();
  await dragTo(spot(1, 0));
  const nearRefl = await op();
  const width = await p.$eval('.its-micfield .direct', (e) => parseFloat(e.style.strokeWidth));
  log(farRefl > nearRefl + 0.3 && width > 4, 'The picture shows it: room reflections stronger far away, a thicker direct line up close', `far ${farRefl} near ${nearRefl} direct ${width}`);
  log(/Close and warm|close and present/i.test(await said(p)), 'At 0.25 m in front she hears it close, with a little warmth', await said(p));
  await p.click('#its-mic-send');
  log(await met(p, 'brief'), 'Sending the dragged placement satisfies "clear and close"');
  // A drag that carries on past the wall leaves the mic on the last spot it passed.
  const [fx, fy] = await center(p, '.its-micfield .mic');
  await p.mouse.move(fx, fy); await p.mouse.down(); await p.mouse.move(fx + 450, fy, { steps: 12 });
  const outside = await read(p);
  await p.mouse.move(fx + 650, fy + 80, { steps: 4 }); await p.mouse.up(); await sleep(200);
  log(await read(p) === outside && /m/.test(outside), 'Dragging out past the wall leaves the mic on the last spot it passed, not lost', outside);
  await p.locator('.its-panel').first().screenshot({ path: path.join(OUT, 'mic-room-desktop.png') });
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation): drag with a finger ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await open(p, 'LT' + Date.now().toString(36), 1);
  await p.locator('button', { hasText: 'Play through the mic' }).first().tap(); await sleep(300);
  const [sx, sy] = await center(p, '.its-micfield .mic');
  const [ex, ey] = await center(p, spot(4, 0));
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', sx, sy);
  for (let i = 1; i <= 10; i++) await touch('touchMove', sx + (ex - sx) * i / 10, sy + (ey - sy) * i / 10);
  await touch('touchEnd'); await sleep(250);
  log(/2 m/.test(await read(p)) && /room/.test(await said(p)), 'Touch: dragging the stand with a finger to 2 m; Marcos hears the room around his guitar', (await read(p)) + ' / ' + (await said(p)));
  // A finger that starts on the room floor (not the stand) still scrolls the page.
  const y0 = await p.evaluate(() => scrollY);
  const fb = await (await p.$('.its-micfield')).boundingBox();
  const [qx, qy] = [fb.x + 20, fb.y + fb.height - 20];
  await touch('touchStart', qx, qy);
  for (let i = 1; i <= 8; i++) await touch('touchMove', qx, qy - i * 25);
  await touch('touchEnd'); await sleep(400);
  log((await p.evaluate(() => scrollY)) > y0 && /2 m/.test(await read(p)), 'Touch: a finger starting on the floor scrolls the page and leaves the mic alone');
  await p.click('#its-mic-send');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log(await met(p, 'brief') && ov <= 0, 'Touch: the "roomy and natural" replay brief is met by the dragged placement; no sideways scrolling');
  await p.screenshot({ path: path.join(OUT, 'mic-room-phone.png'), fullPage: true });
  await b.close();

  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? fails + ' failed' : 'all live-room checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
