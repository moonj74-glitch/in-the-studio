/* Playable Patch Wall checks (SMv11): the opening headphone problem and Cable Crew played in the
   studio scene with the mouse (real drags), the keyboard only, and touch (phone emulation).
   Run: node tests/scene.js [OUTDIR]   (server on http://127.0.0.1:8714) */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-scene-'));
fs.mkdirSync(OUT, { recursive: true }); // F6: an explicit OUT path must exist before screenshots
let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const met = (p, id, t) => p.waitForSelector(`.its-goals li[data-goal="${id}"].met`, { state: 'attached', timeout: t || 12000 }).then(() => true, () => false);
const stageHas = (p, cls) => p.$eval('.its-w-stage', (s, c) => s.classList.contains(c), cls);
const level = (p, k) => p.evaluate((key) => { const pl = RC.studio.__world; return -90; }, k);
const bubble = (p) => p.textContent('.its-w-bubble');
async function drag(p, from, to) {
  await p.$eval('.its-patch', (el) => el.scrollIntoView({ block: 'center' }));
  const a = await p.$(`[data-jack="${from}"] .its-jack-shape`); const ab = await a.boundingBox();
  const b = to ? await (await p.$(`[data-jack="${to}"]`)).boundingBox() : null;
  await p.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2);
  await p.mouse.down();
  await p.mouse.move(ab.x + 40, ab.y + 30, { steps: 4 });
  if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  else await p.mouse.move(ab.x + ab.width / 2, ab.y - 140, { steps: 8 });
  await p.mouse.up();
  await sleep(150);
}
const wrap = async (p) => { await p.waitForSelector('#its-wrap:not([disabled])', { timeout: 8000 }); await p.click('#its-wrap'); await p.waitForSelector('.its-done-screen'); return p.$$eval('[data-reward]', (e) => e.map((x) => x.dataset.reward)); };
const save = (p, prof) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), 'itsh:' + prof + ':save');

(async () => {
  const errs = [];
  // ---------------- 1. Mouse, with real cable drags ----------------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-scene-b-'));
  const prof = 'M' + Date.now().toString(36);
  const launch = () => chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 900 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  let ctx = await launch(); let p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=' + prof);
  await p.fill('#h-name', 'Scene Tester'); await p.click('#h-create'); await p.click('#h-go-studio');
  await p.click('#its-start-first');
  log(await p.isVisible('.its-w-stage') && /headphones stay silent/.test(await bubble(p)), 'Fresh player reaches the opening problem in the studio scene');
  await p.click('#its-roll'); await sleep(900);
  log(await stageHas(p, 'sig-mic') && await stageHas(p, 'sig-rec') && !(await stageHas(p, 'sig-hp')), 'Rolling the take: mic and recorder wires carry signal, the headphone wire does not (from the audio taps)');
  await p.click('.its-w-hit[data-station="rec"]');
  await p.click('#its-act-rec');
  log(await met(p, 'audition') && /my take on the recorder/.test(await bubble(p)), 'Walking to the recorder and listening: audition met, Juniper responds');
  await p.click('#its-benny');
  log(/booth|Juniper/i.test(await p.textContent('.its-w-benny')) && await p.$('#its-st-booth.its-pulse') !== null, 'Benny points at the next useful observation (the booth)');
  await p.click('#its-st-booth'); await p.click('#its-act-hp'); await sleep(600);
  log(await met(p, 'phones') && /Nothing in here/.test(await bubble(p)), 'In Juniper\'s headphones: silence, and she says so');
  await p.click('#its-st-patch'); await sleep(400);
  const lit = await p.$eval('[data-jack="cueA"]', (b) => b.classList.contains('lit'));
  const dark = !(await p.$eval('[data-jack="hp"]', (b) => b.classList.contains('lit')));
  log(lit && dark, 'Patch wall close-up: Cue send A light is on, Headphone amp IN light is off');
  await drag(p, 'cueA', 'hp');
  // The phrase has rests longer than the lamp hold. Observe a lit frame, not one arbitrary instant.
  const heard = await p.waitForSelector('.its-w-stage.sig-hp', { state: 'attached', timeout: 4000 }).then(() => true, () => false);
  log(await met(p, 'patch') && await met(p, 'trace') && heard && /There I am/.test(await bubble(p)), 'Dragging the cue cable to the headphone amp restores her feed; the wire lights and Juniper reacts');
  const sameMet = await met(p, 'same', 15000);
  await p.click('#its-st-rec');
  log(sameMet && /identical/.test(await p.textContent('#its-fp')), 'At the recorder: the take fingerprint is identical after the repair');
  await p.click('#its-st-patch');
  await drag(p, 'cueA', null); await sleep(900);
  const gone = !(await stageHas(p, 'sig-hp')) && /gone again/.test(await bubble(p));
  await drag(p, 'cueA', 'hp'); await sleep(500);
  log(gone && await met(p, 'toggle'), 'Pulling the cable out silences her headphones; plugging it back restores them (toggle met)');
  let got = await wrap(p);
  log(got.includes('wear.headphones'), 'First session wraps and awards the engineer headphones', got.join(', '));
  log(await p.isVisible('#its-next-job'), 'Wrap-up offers Cable Crew in the same studio');
  await p.click('#its-next-job');
  await p.waitForSelector('.its-job[data-job="cable"] .its-w-stage');
  // Cable Crew, vocal version
  await p.click('#its-st-rec'); await p.click('#its-act-rec'); await sleep(300);
  log(/isn't plugged into a preamp/.test(await bubble(p)), 'Incomplete route: listening at the recorder names the missing link');
  await p.click('#its-st-patch');
  await p.click('[data-jack="mic1"]'); await p.click('[data-jack="rec1"]');
  log(/won't fit/.test(await p.textContent('.its-patch-status')), 'Incompatible plug is refused with a shape-and-word reason');
  await p.click('[data-jack="pre1in"]');
  await drag(p, 'pre1', 'rec1');
  await p.click('[data-jack="cueA"]'); await p.click('[data-jack="hp"]');
  await p.click('#its-st-rec'); await p.click('#its-act-rec'); await sleep(400);
  await p.click('#its-st-booth'); await p.click('#its-act-hp'); await sleep(400);
  log(await met(p, 'record') && await met(p, 'phones') && await met(p, 'check'), 'Cable Crew (vocal): record path and separate headphone feed built and auditioned');
  got = await wrap(p);
  log(got.includes('wear.cablenecklace'), 'Cable Crew wraps and awards its rewards', got.join(', '));
  // Replay: no reward twice
  await p.evaluate(() => RC.studio.go('job', 'first'));
  await p.click('#its-st-patch'); await p.click('#its-roll');
  await p.click('#its-st-rec'); await p.click('#its-act-rec');
  await p.click('#its-st-booth'); await p.click('#its-act-hp');
  await p.click('#its-st-patch'); await drag(p, 'cueA', 'hp'); await met(p, 'same', 15000);
  await drag(p, 'cueA', null); await drag(p, 'cueA', 'hp');
  const unmet = await p.$$eval('.its-goals li:not(.met)', (l) => l.map((x) => x.dataset.goal));
  if (unmet.length) console.log('   (replay unmet: ' + unmet.join(', ') + ')');
  got = await wrap(p);
  const s1 = await save(p, prof);
  log(got.length === 0 && s1.data.wardrobe.owned.filter((x) => x === 'wear.headphones').length === 1 && s1.data.venues.studio.jobs.first.plays === 2, 'Replaying the first session gives no reward twice; play count rises to 2');
  await p.click('#its-exit');
  const snap = await save(p, prof);
  await ctx.close();
  ctx = await launch(); p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=' + prof); await p.waitForSelector('#h-go-studio');
  const after = await save(p, prof);
  if (JSON.stringify(after) !== JSON.stringify(snap)) {
    const diff = (x, y, pre) => Object.keys(Object.assign({}, x, y)).flatMap((k) => (JSON.stringify(x && x[k]) === JSON.stringify(y && y[k]) ? [] : (x && typeof x[k] === 'object' && y && typeof y[k] === 'object' ? diff(x[k], y[k], pre + k + '.') : [pre + k + ': ' + JSON.stringify(x && x[k]).slice(0, 60) + ' -> ' + JSON.stringify(y && y[k]).slice(0, 60)])));
    console.log('   (restart diff: ' + diff(snap, after, '').join(' | ') + ')');
  }
  const inv = after.data.wardrobe.owned;
  log(JSON.stringify(after) === JSON.stringify(snap) && inv.includes('wear.headphones') && inv.includes('wear.cablenecklace') && after.data.character.name === 'Scene Tester' && after.data.venues.studio.jobs.cable.done > 0,
    'Browser restart: save byte-identical; character, inventory and finished jobs intact');
  await ctx.close();

  // ---------------- 2. Keyboard only (vocal repair, then the guitar version of Cable Crew) ----------------
  const b2 = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  p = await b2.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=K' + Date.now().toString(36));
  await p.focus('#h-create'); await p.keyboard.press('Enter');
  await p.focus('#h-go-studio'); await p.keyboard.press('Enter');
  await p.focus('#its-start-first'); await p.keyboard.press('Enter');
  await p.focus('.its-w-stage');
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await sleep(500);
  await p.focus('.its-w-stage');
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); await sleep(400);
  await p.focus('.its-w-stage');
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.dataset.jack);
  const keyTo = async (id) => { await p.focus(`[data-jack="${id}"]`); await p.keyboard.press('Enter'); };
  await keyTo('cueA'); await keyTo('hp'); await met(p, 'same', 15000);
  await keyTo('cueA'); await p.focus('#its-unplug'); await p.keyboard.press('Enter');
  await keyTo('cueA'); await keyTo('hp');
  log(focused === 'pre1' && await met(p, 'audition') && await met(p, 'phones') && await met(p, 'patch') && await met(p, 'toggle'), 'Keyboard only: walk with arrows, Enter to listen, Tab/Enter to patch, unplug and replug');
  await p.focus('#its-wrap'); await p.keyboard.press('Enter'); await p.waitForSelector('.its-done-screen');
  await p.evaluate(() => { const S = RC.studio; S.save.finishJob(S.slice, 'cable'); S.go('job', 'cable'); });
  await p.waitForSelector('.its-job[data-job="cable"] .its-w-stage');
  log(/guitar/i.test(await bubble(p)) && /Marcos/.test(await p.textContent('#its-st-booth')), 'Cable Crew replay is the guitar version (Marcos)');
  await keyTo('gtr'); await keyTo('diin'); await keyTo('di'); await keyTo('pre2in'); await keyTo('pre2'); await keyTo('rec1');
  await p.focus('#its-st-rec'); await p.keyboard.press('Enter'); await p.focus('#its-act-rec'); await p.keyboard.press('Enter'); await sleep(300);
  log(/belongs on Recorder IN 2/.test(await bubble(p)), 'Wrong recorder input: Marcos says which input his guitar belongs on');
  await p.focus('#its-st-patch'); await p.keyboard.press('Enter');
  await keyTo('pre2'); await keyTo('rec2'); await keyTo('cueA'); await keyTo('hp');
  await p.focus('#its-st-rec'); await p.keyboard.press('Enter'); await p.focus('#its-act-rec'); await p.keyboard.press('Enter'); await sleep(300);
  await p.focus('#its-st-booth'); await p.keyboard.press('Enter'); await p.focus('#its-act-hp'); await p.keyboard.press('Enter'); await sleep(300);
  log(await met(p, 'record') && await met(p, 'phones') && await met(p, 'check'), 'Cable Crew (guitar) completed by keyboard: DI → Preamp 2 → Recorder IN 2, cue to headphones');
  await b2.close();

  // ---------------- 3. Touch (iPhone 12 emulation): tap-to-connect ----------------
  const b3 = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const tc = await b3.newContext(devices['iPhone 12']); p = await tc.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '?profile=T' + Date.now().toString(36));
  await p.tap('#h-create'); await p.tap('#h-go-studio'); await p.tap('#its-start-first');
  await p.tap('#its-roll'); await p.tap('#its-st-rec'); await p.tap('#its-act-rec');
  await p.tap('#its-st-booth'); await p.tap('#its-act-hp'); await sleep(300);
  await p.tap('#its-st-patch'); await p.tap('[data-jack="cueA"]'); await p.tap('[data-jack="hp"]'); await met(p, 'same', 15000);
  await p.tap('[data-jack="hp"]'); await sleep(200); await p.tap('[data-jack="cueA"]'); await p.tap('[data-jack="hp"]');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.screenshot({ path: path.join(OUT, 'scene-phone.png'), fullPage: true });
  log(await met(p, 'toggle') && ov <= 0, 'Touch (phone emulation): the repair completes with taps, no sideways scrolling');
  await b3.close();

  log(errs.length === 0, 'No page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? fails + ' failed' : 'all scene checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
