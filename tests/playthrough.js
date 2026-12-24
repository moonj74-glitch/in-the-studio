/* Full player-interface playthrough of In the Studio in the local harness.
   Drives the UI with clicks, keyboard and form controls (sliders are set with the same
   input events a drag produces; some use the − / + buttons and arrow keys instead).
   Run:  node tests/playthrough.js   (server on http://127.0.0.1:8714) */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
const OUT = process.env.ITS_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'its-pt-'));
fs.mkdirSync(OUT, { recursive: true }); // F6: an explicit OUT path must exist before screenshots
const RUN = Date.now().toString(36);
const PA = 'A' + RUN; const PB = 'B' + RUN; const PC = 'C' + RUN;
const results = [];
const errors = [];
const log = (ok, what, detail) => { results.push({ ok, what, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + detail : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const met = (page, id, t) => page.waitForSelector(`.its-goals li[data-goal="${id}"].met`, { timeout: t || 20000 }).then(() => true, () => false);
const setRange = (page, key, v) => page.$eval(`.its-slider[data-key="${key}"] input[type=range]`, (el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const seg = (page, label, value) => page.click(`[role=radiogroup][aria-label="${label}"] [data-value="${value}"]`);
const clickText = (page, text, sel) => page.locator(sel || 'button', { hasText: text }).first().click();
const lightOn = (page, stage) => page.$(`[data-stage="${stage}"] .its-t-led.on`).then((x) => Boolean(x));
const stageHas = (page, cls) => page.$eval('.its-w-stage', (s, c) => s.classList.contains(c), cls);
const readSave = (page, prof) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), 'itsh:' + prof + ':save');
async function wrap(page, job) {
  const ok = await page.waitForSelector('#its-wrap:not([disabled])', { timeout: 15000 }).then(() => true, () => false);
  if (!ok) { log(false, job + ': checklist complete'); return []; }
  await page.click('#its-wrap');
  await page.waitForSelector('.its-done-screen');
  const got = await page.$$eval('[data-reward]', (els) => els.map((e) => e.dataset.reward));
  log(true, job + ': wrapped', got.length ? 'new: ' + got.join(', ') : 'no new one-time rewards');
  return got;
}
const startJob = async (page, id) => { await page.evaluate(() => RC.studio.go('lobby')); await page.click(`[data-start="${id}"]`); await page.waitForSelector(`.its-job[data-job="${id}"]`); };

async function newCtx(prof) {
  const dir = path.join(OUT, 'browser-' + prof);
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 900 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => errors.push(prof + ' pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(prof + ' console: ' + m.text()); });
  return { ctx, page };
}

(async () => {
  console.log('Output folder:', OUT);
  let { ctx, page } = await newCtx(PA);
  await page.goto(BASE + '?profile=' + PA);
  await page.fill('#h-name', 'Test Player Ada');
  await page.click('#h-create');
  await page.waitForSelector('#h-go-studio');
  log(true, 'Fresh synthetic character created', 'profile ' + PA);
  await page.click('#h-go-studio');
  await page.waitForSelector('#its-start-first');
  log(await page.$('.its-player-fig') !== null, 'Player arrives in their city outfit (figure shown in the lobby)');

  // ---------------------------------------------------------------- FIRST JOB (studio scene)
  await page.click('#its-start-first');
  await page.click('#its-roll');
  await page.click('#its-st-rec'); await page.click('#its-act-rec');
  await sleep(1200);
  log(await met(page, 'audition'), 'First job: walk to the recorder and listen to the take');
  const recLit = await stageHas(page, 'sig-rec'); const hpLit = await stageHas(page, 'sig-hp');
  log(recLit && !hpLit, 'First job: the recorder wire carries signal while the headphone wire carries none', `recorder ${recLit}, headphones ${hpLit}`);
  await page.click('#its-st-booth'); await page.click('#its-act-hp');
  log(await met(page, 'phones'), 'First job: listen in her headphones (silence)');
  await page.click('#its-hint');
  log(await page.$('.its-hints .its-say') !== null, 'First job: Benny gives a hint on request');
  await page.click('#its-st-patch');
  await page.click('[data-jack="cueA"]');
  log(await met(page, 'trace'), 'First job: trace finds the missing link at Cue send A');
  await page.click('[data-jack="hp"]');
  log(await met(page, 'patch'), 'First job: patch Cue send A OUT → Headphone amp IN');
  // Waits for the light instead of reading it once after a fixed pause: on a busy PC the audio can lag a second or two.
  log(await page.waitForSelector('.its-w-stage.sig-hp', { timeout: 6000 }).then(() => true, () => false), 'First job: headphone wire now carries signal (she hears herself immediately)');
  log(/There I am/.test(await page.textContent('.its-w-bubble')), 'First job: Juniper reacts in her headphones');
  log(await met(page, 'same', 15000), 'First job: recorded-take fingerprint identical after the fix');
  await page.click('[data-jack="cueA"]');
  await page.click('#its-unplug');
  await sleep(1000);
  const offAgain = !(await stageHas(page, 'sig-hp'));
  await page.selectOption('.its-patch-list select >> nth=0', 'cueA');
  await page.selectOption('.its-patch-list select >> nth=1', 'hp');
  await page.click('[data-connect]');
  log(offAgain && await met(page, 'toggle'), 'First job: unplug (headphones go silent) and reconnect via the list control');
  let got = await wrap(page, 'First job');
  log(got.includes('wear.headphones'), 'First job: engineer headphones awarded');
  await page.click('[data-wear="wear.headphones"]');
  log(true, 'First job: equipped the engineer headphones');

  // ---------------------------------------------------------------- WHERE'S THE SOUND
  await startJob(page, 'where');
  for (let r = 1; r <= 3; r++) {
    await clickText(page, 'Play this channel');
    await sleep(1200);
    const lit = {};
    for (const st of ['src', 'in', 'ch', 'out']) lit[st] = await lightOn(page, st);
    const broken = ['in', 'ch', 'out'].find((st) => !lit[st]);
    await page.click(`#its-st-${broken}`);
    await page.click(`[data-listen="${broken}"]`);
    await page.click(`[data-mark="${broken}"]`);
    await page.click(`[data-fix="${{ in: 'cable', ch: 'mute', out: 'route' }[broken]}"]`);
    let flowing = false; // the drum loop has a gap: look for up to 3 s, not once
    for (let i = 0; i < 20 && !flowing; i++) { await sleep(150); flowing = await lightOn(page, 'out'); }
    log(await met(page, 'r' + r) && flowing, `Where's the Sound? round ${r}: meters located the ${broken === 'in' ? 'disconnected input' : broken === 'ch' ? 'muted channel' : 'misrouted output'} and it was fixed`, JSON.stringify(lit));
    if (r < 3) await clickText(page, 'Next channel');
  }
  await wrap(page, "Where's the Sound?");

  // ---------------------------------------------------------------- CABLE CREW
  await startJob(page, 'cable');
  await page.click('#its-roll');
  await page.click('#its-st-patch');
  await page.click('[data-jack="mic1"]'); await page.click('[data-jack="rec1"]');
  log(/won't fit/.test(await page.textContent('.its-patch-status')), 'Cable Crew: incompatible plug refused with a shape-and-word explanation');
  log(/still holding/.test(await page.textContent('.its-patch-status')), 'Cable Crew: after a refused plug the cable stays in hand');
  await page.click('[data-jack="pre1in"]');
  await page.click('[data-jack="pre1"]'); await page.click('[data-jack="rec1"]');
  await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  await page.click('#its-st-rec'); await page.click('#its-act-rec'); await sleep(400);
  await page.click('#its-st-booth'); await page.click('#its-act-hp'); await sleep(400);
  await page.click('#its-st-patch');
  log(await met(page, 'record') && await met(page, 'phones') && await met(page, 'check'), 'Cable Crew: mic → preamp → recorder, separate cue feed → headphones, both checked by ear');
  await page.click('[data-jack="gtr"]'); await page.click('[data-jack="diin"]');
  await page.click('[data-jack="di"]'); await page.click('[data-jack="pre2in"]');
  await page.click('[data-jack="pre2"]'); await page.click('[data-jack="rec2"]');
  log(/Bonus patched/.test(await page.textContent('.its-bonus')), 'Cable Crew: optional bonus route patched (rare-variant discovery)');
  await wrap(page, 'Cable Crew');

  // ---------------------------------------------------------------- MIC DETECTIVE
  await startJob(page, 'mic');
  await clickText(page, 'Play through the mic');
  await clickText(page, 'Farther'); await clickText(page, 'Farther'); await clickText(page, 'Farther');
  await page.click('#its-mic-send');
  log(/Not quite/.test(await page.textContent('.its-panel .its-feedback')), 'Mic Detective: far placement is rejected with a reason', (await page.textContent('.its-panel .its-feedback')).slice(0, 120));
  await clickText(page, 'Save as A');
  await page.focus('.its-micfield');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  await clickText(page, 'Save as B');
  await page.click('button.listen:has-text("▶ A")'); await sleep(500);
  await page.click('button.listen:has-text("▶ B")'); await sleep(500);
  log(await met(page, 'ab'), 'Mic Detective: A/B compare of two placements');
  log(await met(page, 'move'), 'Mic Detective: moved through several placements with buttons and arrow keys');
  await page.click('.its-micfield .spot[data-di="1"][data-ai="7"]');
  await page.click('#its-mic-send');
  log(await met(page, 'brief'), 'Mic Detective: 0.25 m at 45° satisfies "clear and close" (one of several valid spots)');
  await wrap(page, 'Mic Detective');

  // ---------------------------------------------------------------- ROOM RESCUE
  await startJob(page, 'room');
  await page.click('#its-record-take'); await sleep(500);
  log(await met(page, 'before'), 'Room Rescue: before take recorded');
  await page.click('#its-st-ac'); await page.click('#its-act-ac');
  await page.click('#its-st-wall'); await page.click('#its-act-sit');
  log(await met(page, 'fix'), 'Room Rescue: hum removed and reflections tamed (AC off, moved to the absorber wall)');
  await page.click('#its-st-rec'); await page.click('#its-record-take'); await sleep(500);
  await page.click('[data-take="1"] button'); await sleep(800);
  await page.click('[data-take="2"] button'); await sleep(800);
  log(await met(page, 'after') && await met(page, 'compare'), 'Room Rescue: after take recorded and compared with the before take');
  await wrap(page, 'Room Rescue');

  // ---------------------------------------------------------------- HEADPHONE HOTLINE
  await startJob(page, 'hotline');
  await clickText(page, 'Play the band');
  await page.click('#its-st-desk');
  await setRange(page, 'rec.gtr', 3);
  log(!(await met(page, 'keep', 500)) && await page.isVisible('text=Reset the record mix'), 'Headphone Hotline: changing the record mix is flagged');
  await clickText(page, 'Reset the record mix');
  await page.click('#its-st-cue');
  for (let i = 0; i < 9; i++) await page.click('.its-slider[data-key="cue.gtr"] button[aria-label^="Raise"]');
  await seg(page, 'Listen to:', 'cue'); await sleep(300);
  await seg(page, 'Listen to:', 'rec'); await sleep(300);
  log(await met(page, 'more') && await met(page, 'keep') && await met(page, 'switch'), 'Headphone Hotline: more guitar in the cue mix (raised with + buttons), record mix unchanged, both feeds checked');
  await wrap(page, 'Headphone Hotline');

  // ---------------------------------------------------------------- TAKE TWO
  await startJob(page, 'taketwo');
  await page.click('#its-capture-1');
  log(await page.$('#its-rec.on') !== null, 'Take Two!: REC light on during count-in and capture');
  log(await met(page, 'count', 25000), 'Take Two!: count-in and capture take 1');
  await page.click('#its-capture-2');
  log(await met(page, 'two', 25000), 'Take Two!: capture take 2');
  await page.click('[data-take="1"] [data-line="1"]'); await sleep(400);
  await page.click('[data-take="2"] [data-line="1"]'); await sleep(400);
  log(await met(page, 'audition'), 'Take Two!: auditioned lines from both takes');
  await page.click('[role=radiogroup][aria-label="Line 2"] [data-value="2"]');
  await page.click('[role=radiogroup][aria-label="Line 3"] [data-value="1"]');
  await page.click('#its-play-comp'); await sleep(400);
  log(await met(page, 'comp'), 'Take Two!: comp built (line 2 from take 2, line 3 from take 1)');
  await page.click('#its-check-originals');
  log(await met(page, 'kept'), 'Take Two!: both original takes still present with matching fingerprints');
  await wrap(page, 'Take Two!');

  // ---------------------------------------------------------------- REVERB ROOMS
  await startJob(page, 'reverb');
  await setRange(page, 'decay', 2.4); await setRange(page, 'mix', 0.5);
  await clickText(page, 'Play the phrase');
  await sleep(700);
  await seg(page, 'Hear:', 'true'); await sleep(300); await seg(page, 'Hear:', 'false');
  log(await met(page, 'dry'), 'Reverb Rooms: dry vs processed compared during playback');
  log(await met(page, 'tail', 8000), 'Reverb Rooms: tail heard after the source stopped', await page.textContent('.its-tailnote'));
  await setRange(page, 'decay', 0.6); await setRange(page, 'mix', 0.2);
  await page.click('#its-rev-send');
  log(await met(page, 'intimate'), 'Reverb Rooms: intimate brief matched (0.6 s, 20%)');
  await seg(page, 'Working on:', 'hall');
  await setRange(page, 'decay', 3.6); await setRange(page, 'mix', 0.45); await setRange(page, 'predelay', 0.06);
  await page.click('#its-rev-send');
  log(await met(page, 'hall'), 'Reverb Rooms: huge-hall brief matched (3.6 s, 45%, 60 ms pre-delay)');
  await wrap(page, 'Reverb Rooms');

  // ---------------------------------------------------------------- ECHO COURIER
  await startJob(page, 'echo');
  await clickText(page, 'Play with echo'); await sleep(500);
  await page.click('#its-echo-send');
  log(/still going when line 2/.test(await page.textContent('#its-world .its-feedback')), 'Echo Courier: starting echo (1100 ms, 60%) is rejected for covering line 2');
  await page.click('#its-echo-vs-reverb'); await sleep(500);
  log(await met(page, 'contrast'), 'Echo Courier: heard the phrase as a reverb tail and as discrete echoes');
  await setRange(page, 'time', 0.42); await setRange(page, 'feedback', 0.3);
  await page.click('#its-echo-send');
  log(await met(page, 'answer'), 'Echo Courier: 420 ms / 30% answers line 1 and clears before line 2');
  await wrap(page, 'Echo Courier');

  // ---------------------------------------------------------------- FLANGE FLIGHT
  await startJob(page, 'flange');
  await clickText(page, 'Play (loops)'); await sleep(500);
  await seg(page, 'Flanger:', 'true'); await sleep(300); await seg(page, 'Flanger:', 'false');
  log(await met(page, 'sweep'), 'Flange Flight: sweep heard and compared with flanger off');
  await page.check('.its-side .its-check input');
  log(await page.isVisible('.its-slider[data-key="depth"] .its-zone'), 'Flange Flight: visual help shows target zones');
  await setRange(page, 'depth', 0.3); await setRange(page, 'feedback', 0.2); await setRange(page, 'mix', 0.3); await setRange(page, 'rate', 0.3);
  await page.click('#its-fl-send');
  log(await met(page, 'subtle'), 'Flange Flight: subtle shimmer brief matched');
  await seg(page, 'Working on:', 'dramatic');
  await setRange(page, 'depth', 0.9); await setRange(page, 'feedback', 0.7); await setRange(page, 'mix', 0.7);
  await page.click('#its-fl-send');
  log(await met(page, 'dramatic'), 'Flange Flight: jet take-off brief matched');
  await page.uncheck('.its-side .its-check input');
  await wrap(page, 'Flange Flight');

  // ---------------------------------------------------------------- COMPRESSION COACH
  await startJob(page, 'comp');
  await clickText(page, 'Play the take'); await sleep(400);
  await seg(page, 'Hear:', 'true'); await sleep(300); await seg(page, 'Hear:', 'false');
  log(await met(page, 'listen'), 'Compression Coach: heard with and without compression');
  await page.waitForSelector('.its-spread:has-text("dB before")', { timeout: 15000 });
  const spread0 = await page.textContent('.its-spread');
  await setRange(page, 'threshold', -30); await setRange(page, 'ratio', 4);
  log(await met(page, 'even', 20000), 'Compression Coach stage 1: lines evened out', (await page.textContent('.its-spread')) + ' (start: ' + spread0 + ')');
  await sleep(1200);
  const gr = await page.textContent('.its-meter.gr .its-meter-val');
  log(/−/.test(gr), 'Compression Coach: gain-reduction meter moves while playing', gr);
  await setRange(page, 'attack', 0.02); await setRange(page, 'release', 0.2);
  log(await met(page, 'shape', 20000), 'Compression Coach stage 2: attack 20 ms, release 200 ms');
  await seg(page, 'Hear:', 'true'); await sleep(300); await seg(page, 'Hear:', 'false');
  log(await met(page, 'compare'), 'Compression Coach: compared with the loudness-matched bypass');
  await wrap(page, 'Compression Coach');

  // ---------------------------------------------------------------- MAKE SOME ROOM
  await startJob(page, 'makeroom');
  await page.click('#its-mr-start'); await sleep(400); await page.click('#its-mr-mine'); await sleep(400);
  log(await met(page, 'ab'), 'Make Some Room: A/B of starting mix and own mix');
  await setRange(page, 'gtr.pan', -0.6); await setRange(page, 'keys.pan', 0.4);
  await page.click('.its-strip[data-ch="gtr"] [data-value="1000"]');
  await setRange(page, 'gtr.eqGain', -4);
  log(await met(page, 'clear') && await met(page, 'big'), 'Make Some Room: space + pocket mix accepted; guitar stays big', (await page.textContent('.its-explain')).replace(/\s+/g, ' ').slice(0, 160));
  await wrap(page, 'Make Some Room');

  // ---------------------------------------------------------------- SESSION FINALE
  await startJob(page, 'finale');
  await seg(page, 'Mic distance', '0.25'); await seg(page, 'Mic faces', '0'); await seg(page, 'Air conditioner', 'false');
  log(await met(page, 'prep'), 'Finale: room prepared (0.25 m, front, AC off)');
  await page.click('[data-jack="mic"]'); await page.click('[data-jack="pre1in"]');
  await page.click('[data-jack="pre1"]'); await page.click('[data-jack="rec1"]');
  await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  log(await met(page, 'patch'), 'Finale: patched with a cue feed');
  await page.click('#its-fin-capture');
  log(await met(page, 'take', 30000), 'Finale: counted in and recorded the take');
  await page.click('#its-fin-playmix'); await sleep(500);
  await setRange(page, 'vox.gain', 2); await setRange(page, 'vox.rev', 0.25); await setRange(page, 'gtr.pan', -0.4);
  log(await met(page, 'mix'), 'Finale: mix meets the request', (await page.textContent('.its-finale .its-explain')).replace(/\s+/g, ' ').slice(0, 160));
  await page.click('#its-st-lib');
  await page.fill('#its-fin-title', 'Mara Vale — Lantern Street (Ada mix)');
  await page.click('#its-fin-save');
  log(await met(page, 'save'), 'Finale: saved to the library', await page.textContent('.its-fstep[data-step="5"] .its-feedback'));
  await page.click('.its-lib-mini button.listen'); await sleep(600);
  log(await met(page, 'library'), 'Finale: played back from the library');
  got = await wrap(page, 'Session Finale');
  log(got.includes('wear.jacket') && got.includes('decor.goldrecord'), 'Finale: studio jacket and gold record awarded');

  // ---------------------------------------------------------------- SOUND LAB (experiments + rare discoveries)
  await page.evaluate(() => RC.studio.go('lab'));
  const labPlay = async () => { if (await page.locator('button.listen', { hasText: 'Play experiment' }).count()) await clickText(page, 'Play experiment'); await sleep(400); await page.click('#its-lab-save'); await sleep(200); return page.textContent('.its-labscreen .its-feedback'); };
  await setRange(page, 'lab.decay', 5.5); await setRange(page, 'lab.predelay', 0.1);
  log(/Reverb experiment saved/.test(await labPlay()), 'Sound Lab: reverb experiment (5.5 s, 100 ms pre-delay)');
  await seg(page, 'Effect', 'echo'); await setRange(page, 'lab.time', 0.3); await setRange(page, 'lab.feedback', 0.7); await setRange(page, 'lab.mix', 0.9);
  log(/7 audible repeats/.test(await labPlay()), 'Sound Lab: echo experiment with 7 audible repeats');
  await seg(page, 'Effect', 'flange'); await seg(page, 'Source', 'drums'); await setRange(page, 'lab.feedback', 0.85); await setRange(page, 'lab.rate', 0.05);
  log(/Flanger experiment saved/.test(await labPlay()), 'Sound Lab: flanger experiment (85% feedback, 0.05 Hz)');
  await seg(page, 'Effect', 'comp'); await seg(page, 'Source', 'uneven'); await setRange(page, 'lab.ratio', 12); await setRange(page, 'lab.attack', 0.04); await setRange(page, 'lab.threshold', -30);
  log(/Compressor experiment saved/.test(await labPlay()), 'Sound Lab: compressor experiment (12:1, 40 ms attack)');

  // ---------------------------------------------------------------- GOLDEN EARS
  await page.evaluate(() => RC.studio.go('golden'));
  for (let i = 0; i < 7; i++) { // all seven: they are shuffled, and the Squeeze Egg needs the “compressed” one
    await page.click('#its-golden-a'); await sleep(250); await page.click('#its-golden-b'); await sleep(250);
    await page.click('#its-golden-show');
    const which = (await page.textContent('.its-golden .small.its-muted')).match(/Visual help: (A|B)/)[1];
    await page.click(`[data-answer="${which}"]`);
    await page.click('#its-golden-next');
  }
  const score = await page.textContent('.its-score');
  log(/Right answers: 7 of 7/.test(score) && /pin earned/.test(score), 'Golden Ears: all 7 answered using "Show me" visual help; pin earned', score);

  // ---------------------------------------------------------------- LOUNGE
  await page.evaluate(() => RC.studio.go('lounge'));
  const hatched = await page.$$eval('.its-egg.hatched', (e) => e.map((x) => x.dataset.egg));
  const rares = await page.$$eval('.its-egg .its-rare', (e) => e.length);
  log(hatched.length === 5, 'Lounge: all five Sound Eggs hatched', hatched.join(', '));
  log(rares === 5, 'Lounge: all five rare variants found', String(rares));
  await page.click('[data-hear="reverb"]'); await sleep(400);
  await page.click('[data-hear-rare="echo"]'); await sleep(300);
  log(true, 'Lounge: played Hallowisp and Canyon Yodelbat creature sounds');
  await page.click('[data-wear="wear.jacket"]');
  await page.selectOption('select[data-spot="wall-left"]', 'decor.goldrecord');
  await page.selectOption('select[data-spot="desk"]', 'decor.platinum');
  log(await page.$('.its-spot[data-spot="wall-left"] span') !== null, 'Lounge: gold record displayed; studio jacket worn');
  const collText = await page.textContent('.its-collection');
  log(/✓ Hatch all five/.test(collText) && /✓ Find all five rare/.test(collText) && /✓ Finish all twelve/.test(collText), 'Lounge: collection rewards complete (platinum record, rainbow headphones, producer cap)');

  // ---------------------------------------------------------------- FREE MIX: copy of a city song
  const before = await readSave(page, PA);
  const origSong = JSON.stringify(before.data.songs.find((s) => s.id === 'song-blockparty'));
  await page.evaluate(() => RC.studio.go('freemix'));
  await page.click('[data-song="song-blockparty"]');
  await page.waitForSelector('.its-orig');
  for (let i = 0; i < 6; i++) await page.click('.its-slider[data-key="copy.bpm"] button[aria-label^="Raise"]');
  await setRange(page, 'melody.gain', 4); await setRange(page, 'melody.rev', 0.4);
  await page.click('#its-free-play'); await sleep(800);
  await page.fill('#its-free-title', 'Block Party Beat (Ada studio edit)');
  await page.click('#its-free-save'); await sleep(300);
  const after = await readSave(page, PA);
  const copy = after.data.venues.studio.sessions.find((s) => s.kind === 'city-copy');
  const origAfter = JSON.stringify(after.data.songs.find((s) => s.id === 'song-blockparty'));
  log(origAfter === origSong && copy && copy.song.bpm === 102 && /unchanged ✓/.test(await page.textContent('.its-orig')), 'Free Mix: edited a separate session version (tempo 96→102, melody up); original city song byte-identical', copy && copy.title);

  // ---------------------------------------------------------------- back to the city, close and reopen
  await page.click('#its-exit');
  await page.waitForSelector('#h-go-studio');
  const wearing = await page.textContent('.h-who');
  log(/Engineer headphones/.test(wearing) && /Studio crew jacket/.test(wearing), 'Back on the city map wearing studio gear', wearing.replace(/\s+/g, ' ').slice(0, 140));
  const snapA = await readSave(page, PA);
  await ctx.close();
  ({ ctx, page } = await newCtx(PA));
  await page.goto(BASE + '?profile=' + PA);
  await page.waitForSelector('#h-go-studio');
  const reA = await readSave(page, PA);
  log(JSON.stringify(reA) === JSON.stringify(snapA), 'Close and reopen the browser: save identical', 'revision ' + reA.rev);
  log(/Engineer headphones/.test(await page.textContent('.h-who')), 'Reopened: character still wearing earned gear');

  // ---------------------------------------------------------------- replay must not re-award
  const awardsBefore = JSON.stringify(reA.data.venues.studio.awards);
  await page.click('#h-go-studio');
  await startJob(page, 'mic');
  await clickText(page, 'Play through the mic'); await clickText(page, 'Round left'); await clickText(page, 'Closer'); await sleep(200);
  await page.click('.its-micfield .spot[data-di="2"][data-ai="0"]');
  await page.click('button.listen:has-text("▶ A")').catch(() => {});
  await clickText(page, 'Save as A'); await clickText(page, 'Farther'); await clickText(page, 'Save as B');
  await page.click('button.listen:has-text("▶ A")'); await sleep(300); await page.click('button.listen:has-text("▶ B")'); await sleep(300);
  await page.click('.its-micfield .spot[data-di="2"][data-ai="0"]'); await page.click('#its-mic-send');
  // replay 1 is variant 1 ("roomy and natural" guitar): 0.5 m fails, 2 m at the front passes
  log(/Not quite/.test(await page.textContent('.its-panel .its-feedback')), 'Mic Detective replay: new brief ("roomy and natural") rejects a close placement');
  await page.click('.its-micfield .spot[data-di="4"][data-ai="0"]'); await page.click('#its-mic-send');
  got = await wrap(page, 'Mic Detective replay');
  const reB = await readSave(page, PA);
  log(got.length === 0 && JSON.stringify(reB.data.venues.studio.awards) === awardsBefore && reB.data.venues.studio.jobs.mic.plays === 2, 'Replay awards nothing twice; play count goes up to 2');

  // ---------------------------------------------------------------- backup download
  await page.click('#its-exit');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#h-backup')]);
  const backupPath = path.join(OUT, dl.suggestedFilename());
  await dl.saveAs(backupPath);
  const backupText = fs.readFileSync(backupPath, 'utf8');
  log(backupText.startsWith('ITSTEST1:'), 'Downloaded full backup', path.basename(backupPath) + ' (' + backupText.length + ' chars)');
  const finalA = await readSave(page, PA);
  await ctx.close();

  // ---------------------------------------------------------------- restore into an empty second profile
  ({ ctx, page } = await newCtx(PB));
  await page.goto(BASE + '?profile=' + PB);
  await page.waitForSelector('#h-restore-empty');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#h-restore-empty')]);
  await fc.setFiles(backupPath);
  await page.waitForSelector('#h-preview');
  const preview = await page.textContent('#h-preview');
  log(/Test Player Ada/.test(preview) && /12\/12 activities/.test(preview), 'Restore preview shown before anything is replaced', preview.replace(/\s+/g, ' ').slice(0, 200));
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-go-studio');
  log(/storage confirmed/.test(await page.textContent('#h-toasts')), 'Restore reported success only after storage confirmed the write');
  const B1 = await readSave(page, PB);
  const same = (k) => JSON.stringify(B1.data[k]) === JSON.stringify(finalA.data[k]);
  log(same('character') && same('songs') && same('wardrobe') && same('city') && same('venues'), 'Profile B matches profile A: character, original songs, wardrobe, city progress, studio (session versions, rewards, progress)');
  await ctx.close();
  ({ ctx, page } = await newCtx(PB));
  await page.goto(BASE + '?profile=' + PB);
  await page.waitForSelector('#h-go-studio');
  const B2 = await readSave(page, PB);
  log(JSON.stringify(B2) === JSON.stringify(B1), 'Profile B after close and reopen: unchanged');
  await page.click('#h-go-studio');
  await page.evaluate(() => RC.studio.go('lounge'));
  log((await page.$$('.its-egg.hatched')).length === 5 && (await page.$$('.its-libitem')).length >= 2, 'Profile B Lounge shows creatures and library sessions');
  await page.click('.its-libitem[data-session] [data-play]'); await sleep(500);
  log(true, 'Profile B: auditioned a library session after restore');
  await page.click('#its-exit');

  // ---------------------------------------------------------------- restore that must not double-award
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#h-restore')]);
  await fc2.setFiles(backupPath);
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-go-studio');
  const B3 = await readSave(page, PB);
  const dupWear = B3.data.wardrobe.owned.length !== new Set(B3.data.wardrobe.owned).size;
  log(!dupWear && JSON.stringify(B3.data.venues.studio.awards) === JSON.stringify(finalA.data.venues.studio.awards), 'Restoring the same backup again: no duplicate items');
  await page.click('#h-go-studio');
  await startJob(page, 'first');
  await page.click('#its-roll');
  await page.click('#its-st-rec'); await page.click('#its-act-rec');
  await page.click('#its-st-booth'); await page.click('#its-act-hp');
  await page.click('#its-st-patch');
  await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  await met(page, 'same', 15000);
  await page.click('[data-jack="cueA"]'); await page.click('#its-unplug'); await page.click('[data-jack="cueA"]'); await page.click('[data-jack="hp"]');
  got = await wrap(page, 'First job replay after restore');
  const B4 = await readSave(page, PB);
  log(got.length === 0 && B4.data.wardrobe.owned.filter((x) => x === 'wear.headphones').length === 1, 'Replay after restore: headphones not awarded twice');
  await page.click('#its-exit');

  // ---------------------------------------------------------------- failure cases
  const rawB = () => page.evaluate((k) => localStorage.getItem(k), 'itsh:' + PB + ':save');
  const restoreWith = async (text, name) => {
    const f = path.join(OUT, name);
    fs.writeFileSync(f, text);
    const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('#h-restore')]);
    await c.setFiles(f);
    await page.waitForSelector('#h-preview, #h-restore-error');
  };
  let base = await rawB();
  await restoreWith(backupText, 'cancel.txt');
  await page.click('#h-restore-cancel');
  log(await rawB() === base, 'Cancelled restore: nothing changed');

  const damaged = backupText.slice(0, 60) + (backupText[60] === 'A' ? 'B' : 'A') + backupText.slice(61);
  await restoreWith(damaged, 'damaged.txt');
  log(/damaged/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Damaged backup refused, nothing changed', await page.textContent('#h-restore-error'));
  await page.click('.h-actions .btn');
  await restoreWith(backupText.slice(0, backupText.length / 2), 'truncated.txt');
  log(/damaged/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Truncated backup refused, nothing changed');
  await page.click('.h-actions .btn');

  const decoded = JSON.parse(Buffer.from(backupText.slice(9), 'base64').toString('utf8'));
  const enc = (o) => 'ITSTEST1:' + Buffer.from(JSON.stringify(o), 'utf8').toString('base64');
  const tampered = JSON.parse(JSON.stringify(decoded)); tampered.data.venues.studio.awards['wear.rainbow'] = 1;
  await restoreWith(enc(tampered), 'tampered.txt');
  log(/checksum/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Edited backup (contents changed, checksum not) refused, nothing changed');
  await page.click('.h-actions .btn');
  const newerEnv = Object.assign({}, decoded, { fv: 2 });
  await restoreWith(enc(newerEnv), 'newer.txt');
  log(/newer version/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Newer-version backup refused, nothing changed', await page.textContent('#h-restore-error'));
  await page.click('.h-actions .btn');
  const newerStudio = JSON.parse(JSON.stringify(decoded)); newerStudio.data.venues.studio.v = 2;
  newerStudio.check = await page.evaluate((d) => RC.studio.util.hashStr(JSON.stringify(d)), newerStudio.data);
  await restoreWith(enc(newerStudio), 'newer-studio.txt');
  log(/newer version of In the Studio/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Backup with a newer studio save version refused, nothing changed');
  await page.click('.h-actions .btn');

  await page.click('.h-tools summary'); await page.click('#h-sim-full');
  await restoreWith(backupText, 'full.txt');
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-restore-error');
  log(/storage is full/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Full-storage restore: reported as not completed, existing save untouched', await page.textContent('#h-restore-error'));
  await page.click('.h-actions .btn');
  await page.evaluate(() => { window.__itsTest.failWrites = 0; });

  await page.click('#h-sim-corrupt');
  await restoreWith(backupText, 'corrupt.txt');
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-restore-error');
  log(/did not confirm/.test(await page.textContent('#h-restore-error')) && await rawB() === base, 'Failed (cut-short) write: detected by read-back, previous save put back');
  await page.click('.h-actions .btn');

  // The write is cut short and so is putting the old save back: say so, and the kept copy brings it back.
  await page.evaluate((k) => { const real = Storage.prototype.setItem; window.__realSet = real; Storage.prototype.setItem = function (key, v) { return real.call(this, key, key === k ? String(v).slice(0, 40) : v); }; }, 'itsh:' + PB + ':save');
  await restoreWith(backupText, 'corrupt-twice.txt');
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-restore-error');
  const twice = await page.textContent('#h-restore-error');
  log(/could not be put back/.test(twice) && !/was put back|Nothing was replaced/.test(twice) && await rawB() !== base, 'Failed write that cannot be undone: the message says so', twice);
  log(await page.evaluate((k) => localStorage.getItem(k), 'itsh:' + PB + ':prev') === base, 'and the copy it names holds the previous save');
  await page.evaluate(([k, v]) => { Storage.prototype.setItem = window.__realSet; localStorage.setItem(k, v); }, ['itsh:' + PB + ':save', base]);
  await page.click('.h-actions .btn');

  // Full storage during play: the studio must say "Not saved", never "Saved".
  await page.click('#h-go-studio');
  await page.evaluate(() => { window.__itsTest.failWrites = 1; });
  await page.evaluate(() => RC.studio.go('lounge'));
  await page.click('[data-wear="wear.cap"]');
  await sleep(300);
  log(/Not saved/.test(await page.textContent('#its-save-status')) && await rawB() === base, 'Full storage while playing: status says "Not saved", stored save untouched', await page.textContent('#its-save-status'));
  await page.click('#its-exit');

  // Stale tab: tab 1 is behind tab 2.
  const page2 = await ctx.newPage();
  await page2.goto(BASE + '?profile=' + PB);
  await page2.click('#h-go-studio');
  await page2.evaluate(() => RC.studio.go('lounge'));
  await page2.click('[data-wear="wear.rainbow"]');
  await sleep(300);
  log(/Saved/.test(await page2.textContent('#its-save-status')), 'Second tab saves newer progress');
  const newer = await rawB();
  await sleep(300);
  log(await page.isVisible('#h-stale'), 'First tab shows it is out of date');
  await restoreWith(backupText, 'stale.txt');
  await page.click('#h-restore-confirm');
  await page.waitForSelector('#h-restore-error');
  log(/out of date/.test(await page.textContent('#h-restore-error')) && await rawB() === newer, 'Stale-tab restore refused; newer progress kept');
  await page.click('.h-actions .btn');
  await page.click('#h-go-studio');
  await page.evaluate(() => RC.studio.go('lounge'));
  await page.click('[data-wear="wear.goldpin"]');
  await sleep(300);
  log(/out of date/.test(await page.textContent('#its-save-status')) && await rawB() === newer, 'Stale-tab studio save refused; newer progress kept', await page.textContent('#its-save-status'));
  await page2.close();

  // Recover the save from before the last restore.
  await page.reload();
  // The tab returns to wherever the player last was; go back to the map for the recovery button.
  if (await page.waitForSelector('#its-exit', { timeout: 1500 }).then(() => true, () => false)) await page.click('#its-exit');
  await page.waitForSelector('#h-recover');
  const prevRaw = await page.evaluate((k) => localStorage.getItem(k), 'itsh:' + PB + ':prev');
  await page.click('#h-recover');
  await sleep(200);
  log(JSON.parse(await rawB()).data !== undefined && JSON.stringify(JSON.parse(await rawB()).data) === JSON.stringify(JSON.parse(prevRaw).data), 'Recover previous save: the pre-restore save is back');
  await ctx.close();

  console.log('\n' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed');
  console.log('Browser errors:', errors.length ? '\n' + errors.join('\n') : 'none');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  process.exit(results.some((r) => !r.ok) || errors.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); console.log(results.filter((r) => r.ok).length + ' passed before crash; errors:', errors.join('\n')); process.exit(2); });
