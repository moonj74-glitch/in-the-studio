/* Mic Detective as a playable live room: drag the mic stand (mouse and touch), hear the artist react,
   and see direct and room sound drawn in the picture. Room Rescue as a walkable live room (mouse,
   keyboard, touch).  Run: node tests/live.js [OUTDIR]  (server on :8714) */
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
  await ctx.close();

  // ================= Room Rescue: the walkable live room =================
  const openRoom = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'room'); S.go('job', 'room'); }, variant);
    await pg.waitForSelector('.its-rr');
  };
  const rr = (pg, cls) => pg.$eval('.its-rr', (s, c) => s.classList.contains(c), cls);
  const bub = (pg) => pg.textContent('.its-w-bubble');
  const bounceOp = (pg) => pg.$eval('.its-rr .rr-bounce', (e) => Number(e.style.opacity));
  const ringN = (pg) => pg.$$eval('.its-rr .rr-rings circle', (c) => c.length);

  // ---------------- Mouse: click places in the picture (Marcos starts by the glass) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRoom(p, 'RM' + Date.now().toString(36), 0);
  const bareBounce = await bounceOp(p); const bareRings = await ringN(p);
  log(await rr(p, 'ac-on') && /fighting me/.test(await bub(p)) && bareBounce > 0.8 && bareRings === 5, 'Room Rescue opens on a bare room: AC humming, a strong bounce off the glass, five rings', `bounce ${bareBounce} rings ${bareRings}`);
  await p.click('.its-w-hit[data-station="rec"]'); await p.click('#its-record-take'); await sleep(300);
  log(await met(p, 'before') && /rumble and the clang/.test(await bub(p)), 'Clicking the recorder cart and recording: before take, Marcos describes the problem');
  await p.locator('button', { hasText: 'Listen live' }).first().click(); await sleep(300);
  await p.click('.its-w-hit[data-station="ac"]'); await p.click('#its-act-ac'); await sleep(200);
  log(!(await rr(p, 'ac-on')) && /rumble's gone/.test(await bub(p)) && await rr(p, 'rolling'), 'Clicking the AC in the picture and switching it off: hum lines stop, Marcos reacts, the live loop keeps playing');
  await p.click('.its-w-hit[data-station="blankets"]'); await p.click('#its-act-blankets'); await sleep(200);
  const hungBounce = await bounceOp(p);
  log(await rr(p, 'blankets') && await met(p, 'fix') && hungBounce < bareBounce - 0.3 && (await ringN(p)) === 3, 'Hanging blankets over the glass fixes the room (as Benny\'s hint says): weaker bounce, fewer rings', `bounce ${hungBounce} rings ${await ringN(p)}`);
  await p.click('#its-st-rec'); await p.click('#its-record-take'); await sleep(300);
  await p.click('[data-take="1"] button'); await sleep(500);
  await p.click('[data-take="2"] button'); await sleep(500);
  log(await met(p, 'after') && await met(p, 'compare'), 'After take recorded and compared with the before take');
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'room-rescue-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (Marcos starts in the middle): arrows walk, Enter uses ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRoom(p, 'RK' + Date.now().toString(36), 1);
  await p.focus('.its-rr'); await p.keyboard.press('Enter'); await sleep(200);
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Enter');
  await p.keyboard.press('ArrowRight');
  const atMiddle = /Middle of the room/.test(await p.textContent('.its-w-panel'));
  await p.focus('#its-act-rug'); await p.keyboard.press('Enter'); await sleep(200);
  const rugFix = await rr(p, 'rug') && await met(p, 'fix');
  await p.focus('.its-rr'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter'); await sleep(200);
  log(atMiddle && rugFix && await met(p, 'before') && await met(p, 'after'), 'Keyboard only: before take, AC off, rug rolled out in the middle, after take');
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation): tap the place buttons ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRoom(p, 'RT' + Date.now().toString(36), 0);
  await p.tap('#its-st-rec'); await p.tap('#its-record-take');
  await p.tap('#its-st-ac'); await p.tap('#its-act-ac');
  await p.tap('#its-st-wall'); await p.tap('#its-act-sit'); await sleep(900);
  const seatX = await p.$eval('.its-rr .rr-marcos', (e) => e.style.transform);
  const ovR = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'room-rescue-phone.png'), fullPage: true });
  log(await met(p, 'fix') && /690px/.test(seatX) && ovR <= 0, 'Touch: Marcos moves to the absorber wall and the room is fixed; no sideways scrolling', `${seatX} overflow ${ovR}`);
  await b.close();

  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? fails + ' failed' : 'all live-room checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
