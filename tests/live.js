/* Mic Detective as a playable live room: drag the mic stand (mouse and touch), hear the artist react,
   and see direct and room sound drawn in the picture. Room Rescue as a walkable live room and
   Headphone Hotline as a walkable control room, Make Some Room as a draggable stereo picture (mouse, keyboard, touch).  Run: node tests/live.js [OUTDIR]  (server on :8714) */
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
  await ctx.close();

  // ================= Headphone Hotline: the control room with two mixes =================
  const openHot = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'hotline'); S.go('job', 'hotline'); }, variant);
    await pg.waitForSelector('.its-hl');
  };
  const hl = (pg, cls) => pg.$eval('.its-hl', (s, c) => s.classList.contains(c), cls);
  const barH = (pg, mix, ch) => pg.$eval(`.its-hl .hl-bar[data-mix="${mix}"][data-ch="${ch}"]`, (e) => Number(e.getAttribute('height')));
  const raise = async (pg, key, n, how) => { for (let i = 0; i < n; i++) await pg[how || 'click'](`.its-slider[data-key="${key}"] button[aria-label^="Raise"]`); };
  const setR = (pg, key, v) => pg.$eval(`.its-slider[data-key="${key}"] input[type=range]`, (el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  // ---------------- Mouse: click places in the picture (Juniper wants more guitar) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openHot(p, 'HM' + Date.now().toString(36), 0);
  log(/more guitar/.test(await bub(p)) && /JUNIPER'S HEADPHONES/.test(await p.textContent('.its-hl')), 'Hotline opens in the control room: Juniper asks for more guitar; the booth meter is labelled with her headphones');
  await p.locator('button', { hasText: 'Play the band' }).first().click(); await sleep(200);
  await p.click('.its-w-hit[data-station="booth"]'); await p.click('#its-act-phones'); await sleep(200);
  log(await hl(p, 'hear-cue') && await hl(p, 'rolling') && /barely there/.test(await bub(p)), 'Clicking the booth and listening: you hear her headphones, and she says the guitar is barely there', await bub(p));
  const cueG0 = await barH(p, 'cue', 'gtr'); const recG0 = await barH(p, 'rec', 'gtr');
  await p.click('.its-w-hit[data-station="desk"]'); await setR(p, 'rec.gtr', 3); await sleep(200);
  log(await hl(p, 'rec-changed') && !(await met(p, 'keep', 500)) && /exactly the same/.test(await bub(p)) && (await barH(p, 'rec', 'gtr')) > recG0 && (await barH(p, 'cue', 'gtr')) === cueG0,
    'Moving a record fader: the desk lamp warns, the record meter moves, her headphone meter does not, and she hears no change', await bub(p));
  await p.locator('button', { hasText: 'Reset the record mix' }).click();
  const fader = await p.$eval('.its-hl .hl-fader[data-ch="gtr"]', (e) => e.getAttribute('transform'));
  log(!(await hl(p, 'rec-changed')) && await met(p, 'keep'), 'Reset the record mix puts the fader back', fader);
  const knob0 = await p.$eval('.its-hl .hl-knob[data-ch="gtr"]', (e) => e.getAttribute('transform'));
  await p.click('.its-w-hit[data-station="cue"]'); await raise(p, 'cue.gtr', 9); await sleep(200);
  const knob1 = await p.$eval('.its-hl .hl-knob[data-ch="gtr"]', (e) => e.getAttribute('transform'));
  log(await met(p, 'more') && /There it is/.test(await bub(p)) && knob1 !== knob0 && (await barH(p, 'cue', 'gtr')) > cueG0 && (await barH(p, 'rec', 'gtr')) === recG0 && await hl(p, 'cue-ok'),
    'Turning up the guitar send at the cue box: the knob turns, only her headphone meter rises, and she hears it', await bub(p));
  await p.click('.its-w-hit[data-station="speakers"]'); await p.click('#its-act-speakers'); await sleep(200);
  await p.click('.its-w-hit[data-station="booth"]'); await p.click('#its-act-phones'); await sleep(200);
  log(await met(p, 'switch') && /mix I need/.test(await bub(p)), 'Listening at the speakers and then in the booth checks both feeds (switch met)', await bub(p));
  await p.click('#its-benny');
  log(/Wrap the session/.test(await p.textContent('.its-w-benny')), 'Benny says both mixes are right');
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'hotline-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: Kit wants more bass) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openHot(p, 'HK' + Date.now().toString(36), 1);
  const kit = /more bass/i.test(await bub(p)) && /KIT'S HEADPHONES/.test(await p.textContent('.its-hl'));
  await p.focus('.its-hl'); await p.keyboard.press('Enter'); await sleep(100);
  const hint = /Press ▶ Play the band/.test(await p.textContent('.its-world .its-feedback'));
  await p.locator('button', { hasText: 'Play the band' }).first().focus(); await p.keyboard.press('Enter'); await sleep(200);
  await p.focus('.its-hl'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
  const inSlider = await p.evaluate(() => document.activeElement && document.activeElement.type === 'range' && Boolean(document.activeElement.closest('.its-mixrow.cue')));
  await p.focus('.its-slider[data-key="cue.bass"] input[type=range]');
  for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowRight');
  await sleep(200);
  await p.focus('.its-hl'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await sleep(200);
  log(kit && hint && inSlider && await met(p, 'more') && await met(p, 'keep') && await met(p, 'switch'), 'Keyboard only: Kit\'s replay; arrows walk, Enter listens or picks up the cue knobs, arrow keys raise the bass send', `kit ${kit} hint ${hint} slider ${inSlider}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openHot(p, 'HT' + Date.now().toString(36), 0);
  await p.locator('button', { hasText: 'Play the band' }).first().tap();
  await p.tap('#its-st-cue'); await raise(p, 'cue.gtr', 1, 'tap');
  log(/cue knobs change nothing out here/.test(await p.textContent('.its-world .its-feedback')), 'Touch: turning a cue knob while listening on the speakers explains why nothing changes out here');
  await raise(p, 'cue.gtr', 8, 'tap');
  await p.tap('#its-st-booth'); await p.tap('#its-act-phones');
  await p.tap('#its-st-speakers'); await p.tap('#its-act-speakers'); await sleep(200);
  const ovH = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'hotline-phone.png'), fullPage: true });
  log(await met(p, 'more') && await met(p, 'keep') && await met(p, 'switch') && ovH <= 0, 'Touch: the whole job by taps; no sideways scrolling', `overflow ${ovH}`);
  await ctx.close();

  // ================= Make Some Room: the mix as heard from the chair =================
  const openMR = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'makeroom'); S.go('job', 'makeroom'); }, variant);
    await pg.waitForSelector('.its-mr');
    await pg.$eval('.its-mr', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const val = (pg, key) => pg.$eval(`.its-slider[data-key="${key}"] input[type=range]`, (e) => Number(e.value));
  const maskH = (pg, i) => pg.$eval(`.its-mr .mr-mask[data-i="${i}"]`, (e) => Number(e.getAttribute('height')));
  const mr = (pg, cls) => pg.$eval('.its-mr', (s, c) => s.classList.contains(c), cls);
  const svgAt = async (pg, x, y) => { const s = await (await pg.$('.its-mr')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 360]; };
  const mdrag = async (pg, sel, dx, dy) => { const [x, y] = await center(pg, sel); await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + dx, y + dy, { steps: 8 }); await pg.mouse.up(); await sleep(150); };

  // ---------------- Mouse (Lila: piano under her guitar) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openMR(p, 'MM' + Date.now().toString(36), 0);
  const mask0 = await maskH(p, 2);
  log(/piano melody/.test(await bub(p)) && /piano \(buried\)/.test(await p.textContent('.its-mr')) && mask0 > 20, 'Make Some Room opens with the piano buried behind the guitar and red overlap in the frequency shelf', `mask ${mask0}`);
  const [gx] = await center(p, '.mr-part[data-ch="gtr"] .mr-body');
  const [tx] = await svgAt(p, 270, 0);
  await mdrag(p, '.mr-part[data-ch="gtr"] .mr-body', tx - gx, 0);
  const gp = await val(p, 'gtr.pan');
  log(gp <= -0.55 && /stepped out/.test(await bub(p)) && (await maskH(p, 2)) < mask0 && /half hidden/.test(await p.textContent('.its-mr')),
    'Dragging the guitar left pans it on the desk; Lila hears the piano step out and the red overlap shrinks', `pan ${gp} / ${await bub(p)}`);
  await p.click('.mr-part[data-ch="keys"] .mr-body');
  const keysSel = await p.$eval('.its-strip[data-ch="keys"]', (e) => e.classList.contains('sel'));
  await p.click('[role=radiogroup][aria-label="Move in the picture:"] [data-value="gtr"]');
  const [bx, by] = await svgAt(p, 300, 300); await p.mouse.click(bx, by); await sleep(100);
  const band = await p.$eval('.its-strip[data-ch="gtr"] [aria-checked="true"]', (e) => e.dataset.value);
  await mdrag(p, '.mr-handle circle', 0, 26);
  const cut = await val(p, 'gtr.eqGain');
  log(keysSel && band === '500' && cut <= -3 && cut >= -6 && await met(p, 'clear') && await met(p, 'big') && /hear both/.test(await bub(p)),
    'Clicking the piano selects its strip; tapping 500 Hz and dragging the guitar\'s EQ handle down cuts a pocket: clear and still big', `sel ${keysSel} band ${band} cut ${cut} / ${await bub(p)}`);
  await mdrag(p, '.mr-handle circle', 0, 60);
  await p.click('#its-benny');
  log(!(await met(p, 'big', 500)) && await mr(p, 'big-lost') && /shrank/.test(await bub(p)) && /too small/.test(await p.textContent('.its-w-benny')),
    'Cutting the guitar too deep: the guitar outline turns red, Lila says it shrank, Benny points at it', await bub(p));
  await mdrag(p, '.mr-handle circle', 0, -48); // back to a -4 dB cut: pocket kept, guitar big again
  await p.click('#its-mr-start'); await sleep(250);
  const heardA = await mr(p, 'hear-a') && /Hearing A/.test(await p.textContent('.its-world .its-w-listening'));
  await p.click('#its-mr-mine'); await sleep(250);
  await p.click('#its-benny');
  log(heardA && await met(p, 'big') && await met(p, 'ab') && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'A shows the starting mix as dashed rings; A then B ticks the comparison; Benny says wrap', `A ${heardA}`);
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'makeroom-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: Mara's vocal) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openMR(p, 'MK' + Date.now().toString(36), 1);
  const mara = /voice/.test(await bub(p));
  await p.focus('.its-mr');
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Enter');
  const voxSel = await p.$eval('.its-strip[data-ch="vox"]', (e) => e.classList.contains('sel'));
  for (let i = 0; i < 2; i++) await p.keyboard.press('ArrowRight');
  for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowUp');
  await p.focus('#its-mr-start'); await p.keyboard.press('Enter'); await sleep(200);
  await p.focus('#its-mr-mine'); await p.keyboard.press('Enter'); await sleep(200);
  const kv = [await val(p, 'gtr.pan'), await val(p, 'vox.pan'), await val(p, 'vox.gain')].join(' ');
  log(mara && voxSel && kv === '-0.6 0.2 4' && await met(p, 'clear') && await met(p, 'big') && await met(p, 'ab'), 'Keyboard only: Mara\'s replay; arrows pan and lift, Enter switches part, A/B by keys', `mara ${mara} sel ${voxSel} values ${kv}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openMR(p, 'MT' + Date.now().toString(36), 0);
  const cdp2 = await ctx.newCDPSession(p);
  const touch2 = (type, x, y) => cdp2.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const fdrag = async (sel, dx, dy) => { const [x, y] = await center(p, sel); await touch2('touchStart', x, y); for (let i = 1; i <= 10; i++) await touch2('touchMove', x + dx * i / 10, y + dy * i / 10); await touch2('touchEnd'); await sleep(200); };
  const [fgx] = await center(p, '.mr-part[data-ch="gtr"] .mr-body'); const [ftx] = await svgAt(p, 240, 0);
  const sy0 = await p.evaluate(() => scrollY);
  await fdrag('.mr-part[data-ch="gtr"] .mr-body', ftx - fgx, 0);
  const fpan = await val(p, 'gtr.pan'); const sy1 = await p.evaluate(() => scrollY);
  await p.tap('[role=radiogroup][aria-label="Move in the picture:"] [data-value="keys"]');
  const [kbx, kby] = await svgAt(p, 600, 300); await p.touchscreen.tap(kbx, kby); await sleep(100);
  await fdrag('.mr-handle circle', 0, -30);
  const lift = await val(p, 'keys.eqGain');
  log(fpan <= -0.6 && sy1 === sy0 && lift >= 3 && await met(p, 'clear') && await met(p, 'big'), 'Touch: a finger drags the guitar without scrolling the page, and lifts the piano at 2 kHz with the handle', `pan ${fpan} scroll ${sy0}->${sy1} lift ${lift}`);
  await p.tap('#its-mr-start'); await sleep(200); await p.tap('#its-mr-mine'); await sleep(200);
  const ovM = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'makeroom-phone.png'), fullPage: true });
  log(await met(p, 'ab') && ovM <= 0, 'Touch: A/B by taps; no sideways scrolling', `overflow ${ovM}`);
  // Last, because the emulated finger scroll swallows the next emulated tap.
  await p.$eval('.its-mr', (el) => el.scrollIntoView({ block: 'center' }));
  const fb2 = await (await p.$('.its-mr')).boundingBox();
  const y2 = await p.evaluate(() => scrollY);
  await touch2('touchStart', fb2.x + 30, fb2.y + fb2.height * 0.12);
  for (let i = 1; i <= 8; i++) await touch2('touchMove', fb2.x + 30, fb2.y + fb2.height * 0.12 - i * 25);
  await touch2('touchEnd'); await sleep(400);
  log((await p.evaluate(() => scrollY)) !== y2, 'Touch: a finger starting on empty space in the picture still scrolls the page');
  await ctx.close();

  // ================= Take Two!: the booth and the session screen =================
  const openTT = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'taketwo'); S.go('job', 'taketwo'); }, variant);
    await pg.waitForSelector('.its-tt');
    await pg.$eval('.its-tt', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const tt = (pg, cls) => pg.$eval('.its-tt', (s, c) => s.classList.contains(c), cls);
  const ttSeg = (n, li) => `.its-tt .tt-seg[data-t="${n}"][data-l="${li}"]`;
  const badge = (pg, n, li) => pg.textContent(`.its-tt .tt-badge[data-t="${n}"][data-l="${li}"]`);
  const waveLen = (pg, n) => pg.$eval(`.its-tt .tt-wave[data-t="${n}"]`, (e) => (e.getAttribute('d') || '').length);

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openTT(p, 'TM' + Date.now().toString(36), 0);
  log(/two takes/.test(await bub(p)) && /empty: record take 1/.test(await p.textContent('.its-tt')), 'Take Two! opens in the booth with an empty session screen; Juniper asks for two takes');
  await p.click('#its-capture-1');
  const counting = await p.waitForSelector('.its-tt .tt-count.on', { timeout: 4000 }).then(() => true, () => false);
  const recLamp = await tt(p, 'recording');
  const sang = await p.waitForSelector('.its-tt.singing', { timeout: 6000 }).then(() => true, () => false);
  const midWave = await waveLen(p, 1);
  await met(p, 'count', 25000);
  const fullWave = await waveLen(p, 1);
  log(counting && recLamp && sang && midWave > 0 && fullWave > midWave && /one more/.test(await bub(p)), 'Recording take 1: count-in lights, REC lamp, Juniper sings and the waveform draws in as it records', `count ${counting} rec ${recLamp} sing ${sang} wave ${midWave}->${fullWave}`);
  await p.click('#its-capture-2'); await p.waitForSelector('.its-tt.singing', { timeout: 6000 }).catch(() => {});
  await p.click(ttSeg(1, 0)); await sleep(300);
  const keptRec = await tt(p, 'recording') && /wait for Juniper/.test(await p.textContent('.its-world .its-feedback')) && await p.$eval('#its-rec', (e) => e.classList.contains('on'));
  log(keptRec && await met(p, 'two', 25000), 'Tapping a take-1 line while take 2 records does not cut the take: it keeps recording and finishes', `kept ${keptRec}`);
  await p.click(ttSeg(1, 1)); await sleep(300);
  const sharp = /sharp/.test(await badge(p, 1, 1)) && /sharp/.test(await bub(p));
  await p.click(ttSeg(2, 2)); await sleep(300);
  const cough = /cough/.test(await badge(p, 2, 2)) && /coughed/.test(await bub(p));
  log(sharp && cough && await met(p, 'audition'), 'Tapping lines on the screen plays them; Juniper owns up to the sharp line and the cough, and the lines are marked', `sharp ${sharp} cough ${cough}`);
  await p.click('#its-play-comp'); await sleep(200);
  const notYet = !(await met(p, 'comp', 500)) && /line 2/.test(await bub(p));
  await p.click('.its-tt .tt-slot[data-l="1"]');
  const restarted = await met(p, 'comp', 1500);
  const segNow = await p.$eval('[role=radiogroup][aria-label="Line 2"] [aria-checked="true"]', (e) => e.dataset.value);
  const linkT2 = await p.$eval('.its-tt .tt-link[data-l="1"]', (e) => e.classList.contains('t2'));
  await p.click('#its-play-comp'); await sleep(300);
  log(notYet && restarted && segNow === '2' && linkT2 && await met(p, 'comp') && /keeper/.test(await bub(p)), 'Comp: the sharp line 2 is flagged; tapping its comp slot while it plays switches it to take 2 and restarts the comp (desk and link follow); it plays clean', `seg ${segNow} link ${linkT2} restarted ${restarted}`);
  await p.click('#its-check-originals'); await p.click('#its-benny');
  log(await met(p, 'kept') && await tt(p, 'kept') && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'Check the originals: both takes show a lock; Benny says wrap');
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'taketwo-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: the takes swap) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openTT(p, 'TK' + Date.now().toString(36), 1);
  const key = async (sel) => { await p.focus(sel); await p.keyboard.press('Enter'); };
  await key('#its-capture-1'); await met(p, 'count', 25000);
  await key('#its-capture-2'); await met(p, 'two', 25000);
  await key('[data-take="1"] [data-line="2"]'); await sleep(200);
  const kcough = /cough/.test(await badge(p, 1, 2));
  await key('[data-take="2"] [data-line="1"]'); await sleep(200);
  await p.focus('[role=radiogroup][aria-label="Line 3"] [aria-checked="true"]'); await p.keyboard.press('ArrowRight');
  await key('#its-play-comp'); await sleep(200);
  await key('#its-check-originals');
  log(kcough && await met(p, 'audition') && await met(p, 'comp') && await met(p, 'kept'), 'Keyboard only: the replay swaps the takes (the cough is now in take 1); record, audition, comp and check by keys', `cough ${kcough}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openTT(p, 'TT' + Date.now().toString(36), 0);
  await p.tap('#its-capture-1'); await met(p, 'count', 25000);
  await p.tap('#its-capture-2'); await met(p, 'two', 25000);
  await p.$eval('.its-tt', (el) => el.scrollIntoView({ block: 'center' }));
  await p.tap(ttSeg(1, 0)); await p.tap(ttSeg(2, 1)); await sleep(200);
  await p.tap('.its-tt .tt-slot[data-l="1"]');
  await p.tap('#its-play-comp'); await sleep(200); await p.tap('#its-check-originals');
  const ovT = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'taketwo-phone.png'), fullPage: true });
  log(await met(p, 'audition') && await met(p, 'comp') && await met(p, 'kept') && ovT <= 0, 'Touch: the whole job by taps on the screen and buttons; no sideways scrolling', `overflow ${ovT}`);
  // ================= Reverb Rooms: the space you are building =================
  const openRV = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'reverb'); S.go('job', 'reverb'); }, variant);
    await pg.waitForSelector('.its-rv');
    await pg.$eval('.its-rv', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const rvAt = async (pg, x, y) => { const s = await (await pg.$('.its-rv')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 340]; };
  const rvKind = (pg) => pg.textContent('.its-rv .rv-kind');
  const rvWall = (pg) => pg.$eval('.its-rv .rv-shape', (e) => e.getAttribute('class'));
  const rvDrag = async (pg, sel, sx) => { await pg.$eval('.its-rv', (el) => el.scrollIntoView({ block: 'center' })); const [x, y] = await center(pg, sel); const [tx] = await rvAt(pg, sx, 0); await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(tx, y, { steps: 10 }); await pg.mouse.up(); await sleep(150); };
  const rvBrief = (pg, v) => pg.click(`[role=radiogroup][aria-label="Working on:"] [data-value="${v}"]`);

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRV(p, 'RM' + Date.now().toString(36), 0);
  log(/small booth · 1\.2 s/.test(await rvKind(p)) && /plaster/.test(await rvWall(p)) && /two spaces/.test(await bub(p)), 'Reverb Rooms opens on a small plaster booth with the singer and your chair; Juniper asks for two spaces');
  await rvDrag(p, '.rv-wallgrip rect', 643);
  const dk = await val(p, 'decay');
  log(dk >= 3.8 && dk <= 4.2 && /cathedral/.test(await rvKind(p)) && /cathedral/.test(await bub(p)), 'Dragging the far wall out sets the decay; the room becomes a cathedral and Juniper hears it', `decay ${dk}`);
  await p.click('.its-rv .rv-mat.stone');
  log(await val(p, 'damp') === 0.15 && /stone/.test(await rvWall(p)) && /Stone walls/.test(await bub(p)), 'Clicking the stone walls sets the tone to bright');
  await p.click('.its-w-controls button:first-child');
  const rolling = await p.waitForSelector('.its-rv.rolling', { timeout: 4000 }).then(() => true, () => false);
  const rings = await p.waitForFunction(() => document.querySelectorAll('.its-rv .rv-rings circle').length > 0, null, { timeout: 4000 }).then(() => true, () => false);
  await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="true"]'); await sleep(150);
  const dryPic = await p.$eval('.its-rv', (e) => e.classList.contains('dry'));
  await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="false"]');
  const tail = await met(p, 'tail', 12000);
  const tailRings = await p.$$eval('.its-rv .rv-rings circle', (c) => c.length);
  log(rolling && rings && dryPic && await met(p, 'dry') && tail && tailRings > 0, 'Playing: rings leave the singer; Dry turns them orange and short; after the voice stops the rings keep fading (the tail)', `roll ${rolling} rings ${rings} dry ${dryPic} tailRings ${tailRings}`);
  await rvBrief(p, 'hall'); await p.click('#its-rev-send');
  log(await met(p, 'hall') && /that's it/.test(await bub(p)), 'Brief 2: the stone cathedral with the chair halfway back is a huge hall; sending it is met');
  await rvBrief(p, 'intimate');
  await rvDrag(p, '.rv-wallgrip rect', 273);
  const chx = await p.$eval('.its-rv .rv-singer', (e) => Number(e.getAttribute('transform').match(/translate\(([\d.]+)/)[1]));
  await rvDrag(p, '.rv-chair circle', chx + 46 + 0.2 * (273.4 - 40 - chx - 46));
  const im = [await val(p, 'decay'), await val(p, 'mix')];
  await p.click('#its-rev-send'); await p.click('#its-benny');
  log(im[0] <= 0.9 && im[1] >= 0.05 && im[1] <= 0.3 && await met(p, 'intimate') && /small booth/.test(await rvKind(p)) && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'Brief 1: a small booth with the chair close is intimate; Benny says wrap', `decay ${im[0]} mix ${im[1]}`);
  const sgx = await p.$eval('.its-rv .rv-singer', (e) => Number(e.getAttribute('transform').match(/translate\(([\d.]+)/)[1]));
  await sleep(1000); // the singer's cheer animation moves its box; grab it once it settles
  await rvDrag(p, '.rv-singer .fig-body, .rv-singer g', sgx + 30);
  const pd = await val(p, 'predelay');
  log(pd >= 0.06 && pd <= 0.13, 'In a small booth, walking the singer a little gives a little pre-delay (no jump to the end)', `predelay ${pd}`);
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'reverb-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: Marcos's booth and cathedral) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRV(p, 'RK' + Date.now().toString(36), 1);
  const marcos = /wooden booth/.test(await bub(p));
  await p.focus('.its-rv');
  await p.keyboard.press('t'); await p.keyboard.press('t');
  const woodK = /wood/.test(await rvWall(p));
  await p.focus('#its-rev-send'); await p.keyboard.press('Enter');
  const boothK = await met(p, 'booth');
  await p.focus('[role=radiogroup][aria-label="Working on:"] [aria-checked="true"]'); await p.keyboard.press('ArrowRight'); await sleep(100);
  await p.focus('.its-rv');
  for (let i = 0; i < 30; i++) await p.keyboard.press('ArrowRight');
  for (let i = 0; i < 8; i++) await p.keyboard.press('PageUp');
  await p.keyboard.press('t'); await p.keyboard.press('t'); await p.keyboard.press('ArrowUp');
  const kv2 = [await val(p, 'decay'), await val(p, 'predelay'), await val(p, 'damp'), await val(p, 'mix')].join(' ');
  await p.focus('#its-rev-send'); await p.keyboard.press('Enter');
  log(marcos && woodK && boothK && await met(p, 'cathedral'), 'Keyboard only: Marcos\'s replay; T changes the walls, arrows size the room and move the chair, Page Up adds pre-delay', `wood ${woodK} booth ${boothK} values ${kv2}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openRV(p, 'RT' + Date.now().toString(36), 0);
  const cdp3 = await ctx.newCDPSession(p);
  const touch3 = (type, x, y) => cdp3.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [wgx, wgy] = await center(p, '.rv-wallgrip rect'); const [wtx] = await rvAt(p, 643, 0);
  const ry0 = await p.evaluate(() => scrollY);
  await touch3('touchStart', wgx, wgy); for (let i = 1; i <= 10; i++) await touch3('touchMove', wgx + (wtx - wgx) * i / 10, wgy); await touch3('touchEnd'); await sleep(200);
  const tdk = await val(p, 'decay'); const ry1 = await p.evaluate(() => scrollY);
  await p.tap('.its-rv .rv-mat.stone'); await sleep(100);
  const tst = await val(p, 'damp');
  const ovRv = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'reverb-phone.png'), fullPage: true });
  log(tdk >= 3.5 && ry1 === ry0 && tst === 0.15 && ovRv <= 0, 'Touch: a finger drags the far wall without scrolling the page; tapping stone sets the tone; no sideways scrolling', `decay ${tdk} scroll ${ry0}->${ry1} damp ${tst} overflow ${ovRv}`);
  await ctx.close();

  // ================= Echo Courier: the canyon and the song road =================
  const openEC = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'echo'); S.go('job', 'echo'); }, variant);
    await pg.waitForSelector('.its-ec');
    await pg.$eval('.its-ec', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const ecAt = async (pg, x, y) => { const s = await (await pg.$('.its-ec')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 340]; };
  const badCopies = (pg) => pg.$$eval('.its-ec .ec-copy.bad', (c) => c.length);

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openEC(p, 'EM' + Date.now().toString(36), 0);
  const bad0 = await badCopies(p);
  log(bad0 > 0 && /answer my first line/.test(await bub(p)), 'Echo Courier opens in the canyon: the far cliff sends echoes that land on line 2 (red on the song road)', `bad ${bad0}`);
  await p.click('.its-w-controls button:first-child');
  const dots = await p.waitForFunction(() => document.querySelectorAll('.its-ec .ec-dots circle').length > 0, null, { timeout: 4000 }).then(() => true, () => false);
  const singing = await p.waitForSelector('.its-ec.singing', { timeout: 3000 }).then(() => true, () => false);
  log(dots && singing && await met(p, 'try'), 'Playing: Rocco sings and a dot flies to the cliff and back for each repeat', `dots ${dots} sing ${singing}`);
  {
    const [rx0, ry0] = await center(p, '.its-ec .ec-rock'); const [tx] = await ecAt(p, 403, 0);
    await p.mouse.move(rx0, ry0); await p.mouse.down(); await p.mouse.move(tx, ry0, { steps: 10 }); await p.mouse.up(); await sleep(200);
    const [gx, gy] = await center(p, '.ec-grip circle'); const [, ty] = await ecAt(p, 0, 130);
    await p.mouse.move(gx, gy); await p.mouse.down(); await p.mouse.move(gx + 25, ty, { steps: 10 }); await p.mouse.up(); await sleep(200);
  }
  const et = await val(p, 'time'); const ef = await val(p, 'feedback');
  log(Math.abs(et - 0.42) <= 0.03 && Math.abs(ef - 0.3) <= 0.06 && await badCopies(p) === 0 && /answers me/.test(await bub(p)), 'Dragging the cliff closer (delay) and its handle down (repeats; sideways wobble ignored): the song road clears and Rocco hears his answer', `time ${et} feedback ${ef}`);
  await p.click('#its-echo-vs-reverb'); await sleep(200);
  log(await met(p, 'contrast') && /smear/.test(await bub(p)), 'The same phrase as a reverb tail: one smear, no repeats');
  await p.click('#its-echo-send'); await p.click('#its-benny');
  log(await met(p, 'answer') && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'Sending the echoes: met; Benny says wrap');
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'echo-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: the slapback) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openEC(p, 'EK' + Date.now().toString(36), 1);
  const slapAsk = /slapback/.test(await bub(p));
  await p.focus('.its-w-controls button:first-child'); await p.keyboard.press('Enter'); await sleep(300);
  await p.focus('#its-echo-vs-reverb'); await p.keyboard.press('Enter'); await sleep(200);
  await p.focus('.its-ec');
  for (let i = 0; i < 49; i++) await p.keyboard.press('ArrowLeft');
  for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowDown');
  const ks = [await val(p, 'time'), await val(p, 'feedback'), await val(p, 'mix')].join(' ');
  const slapSaid = /slap!/.test(await bub(p));
  await p.focus('#its-echo-send'); await p.keyboard.press('Enter');
  log(slapAsk && slapSaid && await met(p, 'try') && await met(p, 'contrast') && await met(p, 'answer'), 'Keyboard only: the slapback replay; arrows bring the cliff close and low, Rocco hears the slap', `values ${ks}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openEC(p, 'ET' + Date.now().toString(36), 0);
  const cdp4 = await ctx.newCDPSession(p);
  const touch4 = (type, x, y) => cdp4.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [rkx, rky] = await center(p, '.its-ec .ec-rock'); const [rtx] = await ecAt(p, 403 + 40, 0);
  const ey0 = await p.evaluate(() => scrollY);
  await touch4('touchStart', rkx, rky); for (let i = 1; i <= 10; i++) await touch4('touchMove', rkx + (rtx - rkx) * i / 10, rky); await touch4('touchEnd'); await sleep(200);
  const tt4 = await val(p, 'time'); const ey1 = await p.evaluate(() => scrollY);
  await p.tap('.its-w-controls button:first-child'); await sleep(300);
  const ovE = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'echo-phone.png'), fullPage: true });
  log(tt4 < 0.8 && ey1 === ey0 && await met(p, 'try') && ovE <= 0, 'Touch: a finger drags the cliff closer without scrolling the page; Play by tap; no sideways scrolling', `time ${tt4} scroll ${ey0}->${ey1} overflow ${ovE}`);
  await ctx.close();

  // ================= Compression Coach: the line-up, the ceiling and the squash lever =================
  const openCC = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'comp'); S.go('job', 'comp'); }, variant);
    await pg.waitForSelector('.its-cc');
    await pg.waitForFunction(() => /dB/.test(document.querySelector('.its-cc .cc-sptxt').textContent), null, { timeout: 15000 });
    await pg.$eval('.its-cc', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const ccAt = async (pg, x, y) => { const s = await (await pg.$('.its-cc')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 340]; };
  const ccDrag = async (pg, sel, sx, sy) => { await pg.$eval('.its-cc', (el) => el.scrollIntoView({ block: 'center' })); const [x, y] = await center(pg, sel); const [tx, ty] = await ccAt(pg, sx, sy); await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(sx === null ? x : tx, sy === null ? y : ty, { steps: 10 }); await pg.mouse.up(); await sleep(150); };
  const cc = (pg, cls) => pg.$eval('.its-cc', (s, c) => s.classList.contains(c), cls);

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openCC(p, 'CM' + Date.now().toString(36), 0);
  const sp0 = await p.textContent('.its-cc .cc-sptxt');
  log(parseFloat(sp0) > 6 && !(await cc(p, 'stage2')) && /jump out/.test(await bub(p)), 'Compression Coach opens on four uneven bars, a ceiling at the top and the lever at gentle; stage 2 is locked', `spread ${sp0}`);
  await p.click('.its-w-controls button:first-child');
  const lit = await p.waitForSelector('.its-cc .cc-bar.on', { timeout: 4000 }).then(() => true, () => false);
  await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="true"]'); await sleep(200); await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="false"]');
  log(lit && await met(p, 'listen'), 'Playing: each bar lights up as its line plays; Compressed and Bypass both heard');
  await ccDrag(p, '.cc-thrhit', null, 204);
  await ccDrag(p, '.cc-knob circle', null, 248);
  const cth = await val(p, 'threshold'); const crt = await val(p, 'ratio');
  const evened = await p.waitForSelector('.its-cc.stage2', { timeout: 15000 }).then(() => true, () => false);
  log(evened && Math.abs(cth + 30) <= 1 && Math.abs(crt - 4) <= 0.5 && await met(p, 'even') && /every line sits/.test(await bub(p)) && await p.$eval('.its-cc .cc-spread', (e) => e.classList.contains('ok')), 'Dragging the ceiling down and the lever up evens the bars; the bracket turns green and stage 2 opens', `threshold ${cth} ratio ${crt}`);
  const press = await p.$eval('.its-cc .cc-press', (e) => getComputedStyle(e).opacity);
  await ccDrag(p, '.cc-att circle', 614, null);
  const cat = await val(p, 'attack');
  const shaped = await met(p, 'shape', 15000);
  log(cat >= 0.01 && cat <= 0.03 && shaped && /Crisp/.test(await bub(p)), 'Dragging the attack handle right lets the word start through; Lila says crisp', `attack ${cat}`);
  await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="true"]'); await sleep(200); await p.click('[role=radiogroup][aria-label="Hear:"] [data-value="false"]');
  await p.click('#its-benny');
  log(Number(press) > 0.5 && await met(p, 'compare') && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'While it plays the lid presses on the ceiling; comparing with the bypass is met; Benny says wrap', `press ${press}`);
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'comp-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: Mara, punchy) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openCC(p, 'CK' + Date.now().toString(36), 1);
  const maraAsk = /punchy/.test(await bub(p));
  await p.focus('.its-cc');
  for (let i = 0; i < 30; i++) await p.keyboard.press('ArrowDown');
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
  const k2 = await p.waitForSelector('.its-cc.stage2', { timeout: 15000 }).then(() => true, () => false);
  await p.focus('.its-cc');
  for (let i = 0; i < 9; i++) await p.keyboard.press('PageUp');
  for (let i = 0; i < 5; i++) await p.keyboard.press('-');
  const kv3 = [await val(p, 'threshold'), await val(p, 'ratio'), await val(p, 'attack'), await val(p, 'release')].join(' ');
  log(maraAsk && k2 && await met(p, 'even') && await met(p, 'shape', 15000), 'Keyboard only: Mara\'s punchy replay; arrows move the ceiling and lever, Page Up and minus set attack and release', `values ${kv3}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openCC(p, 'CT' + Date.now().toString(36), 0);
  const cdp5 = await ctx.newCDPSession(p);
  const touch5 = (type, x, y) => cdp5.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [thx, thy] = await center(p, '.cc-thrhit'); const [, tty] = await ccAt(p, 0, 204);
  const cy0 = await p.evaluate(() => scrollY);
  await touch5('touchStart', thx, thy); for (let i = 1; i <= 10; i++) await touch5('touchMove', thx, thy + (tty - thy) * i / 10); await touch5('touchEnd'); await sleep(200);
  const tth = await val(p, 'threshold'); const cy1 = await p.evaluate(() => scrollY);
  await p.tap('.its-w-controls button:first-child'); await sleep(300);
  const ovC = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'comp-phone.png'), fullPage: true });
  log(tth <= -25 && cy1 === cy0 && ovC <= 0, 'Touch: a finger drags the ceiling down without scrolling the page; Play by tap; no sideways scrolling', `threshold ${tth} scroll ${cy0}->${cy1} overflow ${ovC}`);
  await ctx.close();

  // ================= Flange Flight: the plane rides the sweep =================
  const openFL = async (pg, prof, variant) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate((v) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); for (let i = 0; i < v; i++) S.save.finishJob(S.slice, 'flange'); S.go('job', 'flange'); }, variant);
    await pg.waitForSelector('.its-fl');
    await pg.$eval('.its-fl', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const flAt = async (pg, x, y) => { const s = await (await pg.$('.its-fl')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 340]; };
  const flDrag = async (pg, sel, sy) => { await pg.$eval('.its-fl', (el) => el.scrollIntoView({ block: 'center' })); const [x, y] = await center(pg, sel); const [, ty] = await flAt(pg, 0, sy); await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, ty, { steps: 10 }); await pg.mouse.up(); await sleep(150); };
  const planeAt = (pg) => pg.$eval('.its-fl .fl-plane', (e) => e.getAttribute('transform'));

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFL(p, 'FM' + Date.now().toString(36), 0);
  log(/swooshing jet/.test(await bub(p)) && /SUBTLE SHIMMER/.test(await p.textContent('.its-fl .fl-brief')), 'Flange Flight opens in the sky: the plane on its wave, the mountains below, a cockpit with throttle and afterburner');
  await p.click('.its-w-controls button:first-child');
  await p.waitForSelector('.its-fl.rolling', { timeout: 4000 }).catch(() => {});
  const pa = await planeAt(p); await sleep(700); const pb = await planeAt(p);
  await p.click('[role=radiogroup][aria-label="Flanger:"] [data-value="true"]'); await sleep(200);
  const flDry = await p.$eval('.its-fl', (e) => e.classList.contains('dry'));
  await p.click('[role=radiogroup][aria-label="Flanger:"] [data-value="false"]');
  log(pa !== pb && flDry && await met(p, 'sweep'), 'Playing: the plane rides the sweep; with the flanger off it flies flat; sweep compared', `moved ${pa !== pb} dry ${flDry}`);
  await flDrag(p, '.fl-peak circle', 114);
  const fd = await val(p, 'depth');
  await p.click('#its-fl-send');
  log(Math.abs(fd - 0.3) <= 0.06 && await met(p, 'subtle') && /glimmers/.test(await bub(p)), 'Dragging the top of the wave down: a gentle sweep; the subtle shimmer is met', `depth ${fd}`);
  await p.click('[role=radiogroup][aria-label="Working on:"] [data-value="dramatic"]');
  await flDrag(p, '.fl-peak circle', 71);
  await flDrag(p, '.fl-ab rect', 134);
  const fv = [await val(p, 'depth'), await val(p, 'feedback')];
  const jet = /jet/.test(await bub(p));
  await p.click('#its-fl-send'); await p.click('#its-benny');
  log(fv[0] >= 0.8 && Math.abs(fv[1] - 0.7) <= 0.06 && jet && await met(p, 'dramatic') && /Wrap the session/.test(await p.textContent('.its-w-benny')), 'Jet take-off: a tall wave and the afterburner up; Nell hears a jet; Benny says wrap', `depth ${fv[0]} feedback ${fv[1]}`);
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'flange-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only (replay: underwater keys and a robot voice) ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFL(p, 'FK' + Date.now().toString(36), 1);
  const nellAsk = /underwater/.test(await bub(p));
  await p.focus('.its-fl');
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowLeft');
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowUp');
  const waves = /waves/.test(await bub(p));
  await p.focus('#its-fl-send'); await p.keyboard.press('Enter');
  const under = await met(p, 'subtle');
  await p.focus('[role=radiogroup][aria-label="Working on:"] [aria-checked="true"]'); await p.keyboard.press('ArrowRight'); await sleep(100);
  await p.focus('.its-fl');
  for (let i = 0; i < 20; i++) await p.keyboard.press('ArrowRight');
  for (let i = 0; i < 7; i++) await p.keyboard.press('PageUp');
  const kv4 = [await val(p, 'depth'), await val(p, 'rate'), await val(p, 'feedback'), await val(p, 'mix')].join(' ');
  const robot = /robot/.test(await bub(p));
  await p.focus('#its-fl-send'); await p.keyboard.press('Enter');
  log(nellAsk && waves && under && robot && await met(p, 'dramatic'), 'Keyboard only: the replay; arrows slow the throttle and deepen the wave (waves), then speed up with the afterburner (robot)', `waves ${waves} robot ${robot} values ${kv4}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFL(p, 'FT' + Date.now().toString(36), 0);
  const cdp6 = await ctx.newCDPSession(p);
  const touch6 = (type, x, y) => cdp6.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [tqx, tqy] = await center(p, '.fl-thr rect'); const [, tqt] = await flAt(p, 0, 172);
  const fy0 = await p.evaluate(() => scrollY);
  await touch6('touchStart', tqx, tqy); for (let i = 1; i <= 10; i++) await touch6('touchMove', tqx, tqy + (tqt - tqy) * i / 10); await touch6('touchEnd'); await sleep(200);
  const trt = await val(p, 'rate'); const fy1 = await p.evaluate(() => scrollY);
  await p.tap('.its-w-controls button:first-child'); await sleep(300);
  const ovF = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'flange-phone.png'), fullPage: true });
  log(trt >= 1 && fy1 === fy0 && ovF <= 0, 'Touch: a finger pushes the throttle without scrolling the page; Play by tap; no sideways scrolling', `rate ${trt} scroll ${fy0}->${fy1} overflow ${ovF}`);
  await ctx.close();

  // ================= The Session Finale: room → patch → take → mix → library in one picture =================
  const openFN = async (pg, prof) => {
    await pg.goto(BASE + '?profile=' + prof);
    await pg.click('#h-create'); await pg.click('#h-go-studio');
    await pg.evaluate(() => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); S.go('job', 'finale'); });
    await pg.waitForSelector('.its-fn');
    await pg.$eval('.its-fn', (el) => el.scrollIntoView({ block: 'center' }));
  };
  const fnAt = async (pg, x, y) => { const s = await (await pg.$('.its-fn')).boundingBox(); return [s.x + s.width * x / 900, s.y + s.height * y / 330]; };
  const fnHere = (pg) => pg.$eval('.its-w-stations [aria-pressed="true"]', (e) => e.dataset.station);
  const fnSet = (pg, k, v) => pg.$eval(`.its-slider[data-key="${k}"] input[type=range]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const fnWalk = (pg, st) => pg.waitForFunction((s) => { const b = document.querySelector('.its-w-stations [aria-pressed="true"]'); return b && b.dataset.station === s; }, st, { timeout: 5000 }).then(() => true, () => false);

  // ---------------- Mouse ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFN(p, 'NM' + Date.now().toString(36));
  const locked0 = await p.$$eval('.its-w-stations .btn', (bs) => bs.map((x) => x.disabled).join(''));
  log(/my single/.test(await bub(p)) && locked0 === 'falsetruetruetruetrue' && await fnHere(p) === 'room', 'Session Finale opens in the live room; patch, take, mix and library are locked until each step before is done', locked0);
  const [hx, hy] = await fnAt(p, 698, 280); await p.mouse.click(hx, hy);
  log(/One step at a time/.test(await p.textContent('.its-w-benny')) && await fnHere(p) === 'room', 'Tapping the desk too early: Benny says one step at a time');
  // drag the stand from 1 m in to 0.25 m (70 + 60 = 130 in the picture)
  { const [sx, sy] = await center(p, '.fn-stand rect'); const [tx] = await fnAt(p, 130, 0); await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(tx, sy, { steps: 10 }); await p.mouse.up(); await sleep(150); }
  const dist = await p.$eval('[role=radiogroup][aria-label="Mic distance"] [aria-checked="true"]', (e) => e.dataset.value);
  await p.click('.fn-mic'); await p.click('.fn-mic');
  const ang = await p.$eval('[role=radiogroup][aria-label="Mic faces"] [aria-checked="true"]', (e) => e.dataset.value);
  await p.click('.fn-ac');
  const prepLine = /clear, close and quiet/.test(await bub(p));
  log(dist === '0.25' && ang === '0' && prepLine && await met(p, 'prep') && await fnWalk(p, 'patch'), 'Dragging the stand in, tapping the mic round to face her and tapping the A/C off prepares the room; Mara hears it and the engineer walks to the patch bay', `dist ${dist} angle ${ang}`);
  for (const [o, i] of [['mic', 'pre1in'], ['pre1', 'rec1'], ['cueA', 'hp']]) { await p.click(`[data-jack="${o}"]`); await p.click(`[data-jack="${i}"]`); }
  const cords = await p.$$eval('.its-fn .fn-cord.on', (c) => c.length);
  log(await met(p, 'patch') && cords === 3 && /headphones/.test(await bub(p)) && await fnWalk(p, 'take'), 'Patching lights the three cords in the picture; Mara hears herself; on to the recorder', `cords ${cords}`);
  await p.click('#its-benny');
  const pointed = await p.$eval('.its-fn .its-w-point', (e) => e.getAttribute('opacity') === '1' && /translate\(538/.test(e.getAttribute('transform')));
  await p.click('#its-fin-capture');
  const recOn = await p.$eval('.its-fn', (e) => e.classList.contains('recording'));
  const tookIt = await met(p, 'take', 30000);
  const lab = await p.textContent('.its-fn .fn-takelab'); const wave = await p.$eval('.its-fn .fn-wave', (e) => (e.getAttribute('d') || '').length);
  log(pointed && recOn && tookIt && /CLEAN/.test(lab) && wave > 100 && await fnWalk(p, 'mix'), 'Benny points at the recorder; recording blinks REC; the clean take shows its waveform; on to the desk', `point ${pointed} rec ${recOn} label ${lab}`);
  await p.click('#its-fin-playmix'); await sleep(300);
  await fnSet(p, 'vox.gain', 2); await fnSet(p, 'vox.rev', 0.25); await fnSet(p, 'gtr.pan', -0.4);
  const voxY = await p.$eval('.its-fn .fn-fader[data-ch="vox"]', (e) => e.getAttribute('transform'));
  const mixed = await met(p, 'mix'); const saveIt = /Save it/.test(await bub(p));
  const stay = await fnHere(p); const libPulse = await p.$eval('#its-st-lib', (e) => !e.disabled && e.classList.contains('its-pulse'));
  log(mixed && saveIt && stay === 'mix' && libPulse && /translate\(0 1/.test(voxY) && await p.$eval('.its-fn', (e) => e.classList.contains('space')), 'Mixing moves the faders in the picture and adds the space cloud; Mara says save it; the library glows but the desk stays put', `stay ${stay} pulse ${libPulse} vox ${voxY}`);
  await p.click('#its-st-lib'); await p.click('#its-fin-save'); await met(p, 'save');
  const disc = await p.$$eval('.its-fn .fn-disc.gold', (d) => d.length);
  await p.click('.its-lib-mini button.listen'); await sleep(400);
  const spin = await p.$$eval('.its-fn .fn-disc.spin', (d) => d.length);
  await p.click('#its-benny');
  log(disc === 1 && spin === 1 && await met(p, 'library') && /my single/.test(await bub(p)) && /Wrap it up/.test(await p.textContent('.its-w-benny')) && await p.$$eval('.its-fn .fn-step.done', (s) => s.length) === 5, 'Saving puts a gold record on the shelf; playing it spins the record; all five steps are green and Benny says wrap', `disc ${disc} spin ${spin}`);
  await p.locator('.its-world').screenshot({ path: path.join(OUT, 'finale-desktop.png') });
  await ctx.close();

  // ---------------- Keyboard only ----------------
  ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFN(p, 'NK' + Date.now().toString(36));
  await p.focus('.its-fn'); await p.keyboard.press('ArrowRight');
  const stuck = await fnHere(p) === 'room' && /One step at a time/.test(await p.textContent('.its-w-benny'));
  await p.keyboard.press('Enter');
  const inPanel = await p.evaluate(() => Boolean(document.activeElement.closest('.its-fstep[data-step="1"]')));
  await p.focus('[role=radiogroup][aria-label="Mic distance"] [aria-checked="true"]'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  await p.focus('[role=radiogroup][aria-label="Mic faces"] [aria-checked="true"]'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  await p.focus('[role=radiogroup][aria-label="Air conditioner"] [aria-checked="true"]'); await p.keyboard.press('ArrowRight');
  const standAt = await p.$eval('.its-fn .fn-stand', (e) => e.getAttribute('transform'));
  const walked = await met(p, 'prep') && await fnWalk(p, 'patch');
  await p.focus('.its-fn'); await p.keyboard.press('ArrowLeft'); const back = await fnHere(p); await p.keyboard.press('ArrowRight');
  log(stuck && inPanel && /translate\(130/.test(standAt) && walked && back === 'room' && await fnHere(p) === 'patch', 'Keyboard only: arrows walk the stations (locked ones stay locked), Enter picks up the controls, the stand follows the distance buttons', `stuck ${stuck} panel ${inPanel} stand ${standAt} back ${back}`);
  await ctx.close();

  // ---------------- Touch (iPhone 12 emulation) ----------------
  ctx = await b.newContext(devices['iPhone 12']);
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await openFN(p, 'NT' + Date.now().toString(36));
  const cdp7 = await ctx.newCDPSession(p);
  const touch7 = (type, x, y) => cdp7.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [nsx, nsy] = await center(p, '.fn-stand rect'); const [ntx] = await fnAt(p, 160, 0);
  const ny0 = await p.evaluate(() => scrollY);
  await touch7('touchStart', nsx, nsy + 10); for (let i = 1; i <= 10; i++) await touch7('touchMove', nsx + (ntx - nsx) * i / 10, nsy + 10); await touch7('touchEnd'); await sleep(200);
  const tdist = await p.$eval('[role=radiogroup][aria-label="Mic distance"] [aria-checked="true"]', (e) => e.dataset.value); const ny1 = await p.evaluate(() => scrollY);
  await p.tap('.fn-ac'); await sleep(150);
  const acOff = await p.$eval('[role=radiogroup][aria-label="Air conditioner"] [aria-checked="true"]', (e) => e.dataset.value);
  const ovN = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'finale-phone.png'), fullPage: true });
  log(tdist === '0.5' && ny1 === ny0 && acOff === 'false' && ovN <= 0, 'Touch: a finger slides the mic stand without scrolling the page; a tap switches the A/C off; no sideways scrolling', `dist ${tdist} scroll ${ny0}->${ny1} ac ${acOff} overflow ${ovN}`);
  await ctx.close();

  await b.close();

  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? fails + ' failed' : 'all live-room checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
