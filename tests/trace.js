/* Playable "Where's the Sound?" checks: the signal-path scene played with the mouse (fixing on the
   equipment in the picture), the keyboard only, and touch on an emulated phone.
   Run: node tests/trace.js [OUTDIR]   (server on http://127.0.0.1:8714) */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-trace-'));
let fails = 0;
const log = (ok, msg, extra) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg + (!ok && extra ? ' — ' + extra : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const met = (p, id, t) => p.waitForSelector(`.its-goals li[data-goal="${id}"].met`, { state: 'attached', timeout: t || 8000 }).then(() => true, () => false);
const isMet = (p, id) => p.$(`.its-goals li[data-goal="${id}"].met`).then(Boolean);
const lit = (p, k) => p.$(`[data-stage="${k}"] .its-t-led.on`).then(Boolean);
const lights = async (p) => { const o = {}; for (const k of ['src', 'in', 'ch', 'out']) o[k] = await lit(p, k); return o; };
const stageHas = (p, cls) => p.$eval('.its-t-stage', (s, c) => s.classList.contains(c), cls);
const fb = (p) => p.textContent('#its-trace-fb');
const at = (p, k) => p.$eval('#its-st-' + k, (b) => b.getAttribute('aria-pressed') === 'true');
const errs = [];

(async () => {
  // ---------------- 1. Mouse: fix on the equipment in the picture ----------------
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  let p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  const prof = 'TR' + Date.now().toString(36);
  await p.goto(BASE + '?profile=' + prof);
  await p.click('#h-create'); await p.click('#h-go-studio');
  await p.evaluate(() => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); S.go('lobby'); });
  await p.click('[data-start="where"]');
  await p.waitForSelector('.its-t-stage');
  log(/Drums first/.test(await p.textContent('.its-w-bubble')) && await at(p, 'src'), 'Opens on the signal path with Kit asking about the drums; the engineer starts at the source');

  // Round 1 (variant 0): the channel is muted.
  await p.click('#its-benny');
  log(/Play this channel/.test(await p.textContent('.its-w-benny')), 'Benny first says to play the channel and watch the four lights');
  await p.click('#its-roll'); await sleep(1300);
  let L = await lights(p);
  log(L.src && L.in && !L.ch && !L.out && await stageHas(p, 'muted'), 'Round 1: Source and Input lights on, Channel and Output dark, MUTE lit red', JSON.stringify(L));
  await p.click('#its-benny');
  log(/Input\*\*|Input/.test(await p.textContent('.its-w-benny')) && await p.$eval('#its-st-ch', (x) => x.classList.contains('its-pulse')), 'Benny points at the channel: the Input light is on but the channel is dark');
  await p.click('#its-st-in'); await p.click('[data-mark="in"]');
  log(/Listen at the input first/.test(await fb(p)) && !(await isMet(p, 'r1')), 'Tagging the wrong stage explains how to check, and does not count');
  await p.click('#its-st-ch'); await p.click('[data-listen="ch"]'); await sleep(700);
  log(/channel: silence/.test(await p.textContent('#its-w-listening')), 'Listening at the channel says silence');
  await p.click('[data-scenefix="mute"]'); await sleep(900);
  L = await lights(p);
  log(L.out && /flowing again/.test(await fb(p)) && !(await isMet(p, 'r1')), 'Pressing the MUTE button in the picture gets it flowing; the round waits for the tag', JSON.stringify(L));
  await p.click('[data-mark="ch"]');
  log(await met(p, 'r1') && /There it is/.test(await p.textContent('.its-w-bubble')) && await p.isVisible('#its-next-round'), 'Tagging the channel completes round 1; Kit reacts; Next channel appears');
  await p.click('#its-next-round');

  // Round 2: the input cable is unplugged.
  await p.waitForSelector('text=Round 2 of 3');
  await p.click('#its-roll'); await sleep(1300);
  L = await lights(p);
  log(L.src && !L.in && await stageHas(p, 'unplugged'), 'Round 2: only the Source light is on and the plug hangs out of the wall box', JSON.stringify(L));
  await p.click('[data-scenefix="cable"]'); await sleep(900);
  log(await at(p, 'in') && (await lights(p)).out, 'Tapping the hanging plug walks the engineer to the input and plugs it in');
  await p.click('[data-scenefix="mute"]');
  // the light holds for a moment after the last sound, so wait for it (up to 3 s) rather than look once
  for (let i = 0; i < 20; i++) { await sleep(150); L = await lights(p); if (L.in && !L.ch) break; }
  log(/You muted the channel/.test(await fb(p)) && L.in && !L.ch && await at(p, 'ch'), 'Muting a working channel is allowed and explained: the input still has sound, the channel goes dark', JSON.stringify(L));
  await p.click('[data-scenefix="mute"]'); await p.click('#its-st-in'); await p.click('[data-mark="in"]');
  log(await met(p, 'r2'), 'Unmute, then tag the input: round 2 complete');
  await p.click('#its-next-round');

  // Round 3: the output goes to Bus 3.
  await p.waitForSelector('text=Round 3 of 3');
  await p.click('#its-roll'); await sleep(1300);
  L = await lights(p);
  log(L.ch && !L.out && await stageHas(p, 'sig-bus'), 'Round 3: the channel has sound and the wire to Bus 3 carries it, but the Output light is dark', JSON.stringify(L));
  await p.click('#its-st-out'); await p.click('[data-mark="out"]'); await p.click('#its-benny');
  log(/Flip it to REC/.test(await p.textContent('.its-w-benny')), 'After tagging, Benny says how to fix it on the equipment');
  await p.click('[data-scenefix="route"]'); await sleep(900);
  log(await met(p, 'r3') && (await lights(p)).out && !(await stageHas(p, 'sig-bus')), 'Flipping the switch in the picture sends it to the recorder: round 3 complete');
  await p.locator('.its-w-stagewrap').screenshot({ path: path.join(OUT, 'trace-desktop.png') });
  await p.click('#its-wrap'); await p.waitForSelector('.its-done-screen');
  const before = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), 'itsh:' + prof + ':save')).data.venues.studio;
  log(before.jobs.where && before.jobs.where.done > 0 && before.jobs.where.plays === 1, 'Wrapped: Where\'s the Sound? is saved as finished');

  // ---------------- 2. Keyboard only (the replay version) ----------------
  await p.evaluate(() => RC.studio.go('job', 'where'));
  await p.waitForSelector('.its-t-stage');
  await p.focus('.its-t-stage');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter'); await sleep(1300);
  log(await at(p, 'out') && /output: silence/.test(await p.textContent('#its-w-listening')), 'Keyboard: arrows walk to the output; Enter plays and listens there (silence: misrouted)');
  await p.focus('[data-mark="out"]'); await p.keyboard.press('Enter');
  await p.focus('[data-fix="route"]'); await p.keyboard.press('Enter'); await sleep(900);
  log(await met(p, 'r1'), 'Keyboard: tag and flip the switch with Enter: replay round 1 complete');
  await p.focus('#its-next-round'); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Round 2 of 3');
  await p.evaluate(() => RC.studio.go('lobby'));
  const after = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), 'itsh:' + prof + ':save')).data.venues.studio;
  log(after.jobs.where.done === before.jobs.where.done && after.jobs.where.plays === 1 && JSON.stringify(after.awards) === JSON.stringify(before.awards), 'Leaving a replay part-way keeps the finished job and gives no extra rewards');
  await b.close();

  // ---------------- 3. Touch (iPhone 12 emulation) ----------------
  const b3 = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const tc = await b3.newContext(devices['iPhone 12']); p = await tc.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=TT' + Date.now().toString(36));
  await p.tap('#h-create'); await p.tap('#h-go-studio');
  await p.evaluate(() => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); S.go('job', 'where'); });
  await p.waitForSelector('.its-t-stage');
  await p.tap('#its-roll'); await sleep(1300);
  await p.tap('[data-scenefix="mute"]'); await p.tap('[data-mark="ch"]');
  const ok1 = await met(p, 'r1');
  await p.tap('#its-next-round'); await p.waitForSelector('text=Round 2 of 3');
  await p.tap('#its-roll'); await sleep(900);
  await p.tap('[data-scenefix="cable"]'); await p.tap('[data-mark="in"]');
  const ok2 = await met(p, 'r2');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'trace-phone.png'), fullPage: true });
  log(ok1 && ok2 && ov <= 0, 'Touch (phone emulation): tap the MUTE button and the plug in the picture; two rounds done; no sideways scrolling', `r1 ${ok1} r2 ${ok2} overflow ${ov}`);
  await b3.close();

  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? fails + ' failed' : 'all trace checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
