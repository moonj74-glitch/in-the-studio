/* F2 8-track console — browser test. Run: node tests/console8.js
   Starts its own static server on port 8716 (py -3 -m http.server), bootstraps like
   tests/app.js, imports a REAL generated WAV through the file input (setInputFiles)
   and measures live audio levels through the console's stereo taps.
   The parent registers studio/16-console8.js in index.html (integrated); this
   test uses the native load path with no shims. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 8716;
const BASE = 'http://127.0.0.1:' + PORT + '/index.html';
process.env.ITS_URL = BASE;

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require('C:/Users/jason/AppData/Roaming/npm/node_modules/playwright')); }

let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

// ---------------------------------------------------------------------------
// A real 16-bit PCM WAV on disk: 1 s of 440 Hz sine at half scale, mono 44.1 kHz.
// ---------------------------------------------------------------------------
function makeWav(file, freq, seconds, sr) {
  const n = Math.floor(seconds * sr);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * 0.5 * 32767), i * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sr, 24); head.writeUInt32LE(sr * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

// ---------------------------------------------------------------------------
// Static server on our own port (python may be `py -3` on this Windows box).
// ---------------------------------------------------------------------------
function startServer() {
  const attempts = [
    { cmd: 'py', args: ['-3', '-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
    { cmd: 'python3', args: ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
    { cmd: 'python', args: ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
  ];
  return new Promise((resolve, reject) => {
    const tryNext = (i) => {
      if (i >= attempts.length) { reject(new Error('no python found to serve port ' + PORT)); return; }
      const a = attempts[i];
      const child = spawn(a.cmd, a.args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
      let errText = '';
      child.stderr.on('data', (d) => { errText += d; });
      let started = null;
      child.on('error', () => { clearTimeout(started); tryNext(i + 1); }); // never return a missing command as the server
      child.on('exit', (code) => { if (code !== null && code !== 0) console.error('server exited (' + code + '): ' + errText.slice(0, 300)); });
      // give it a moment to bind; readiness is confirmed by waitReady below
      started = setTimeout(() => resolve(child), 400);
    };
    tryNext(0);
  });
}
function waitReady(url, tries) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      const req = http.get(url, (r) => { r.resume(); resolve(); });
      req.on('error', () => { if (n <= 0) reject(new Error('server on ' + PORT + ' did not become ready')); else setTimeout(() => attempt(n - 1), 250); });
      req.setTimeout(1500, () => { req.destroy(); });
    };
    attempt(tries || 60);
  });
}

// Launch: prefer Playwright's bundled Chromium; fall back to a system Chrome/Edge
// when the browser cache is incomplete (executablePath needs no download).
async function launchCtx(dir) {
  const base = { viewport: { width: 1280, height: 900 }, args: ['--autoplay-policy=no-user-gesture-required'] };
  try {
    return await chromium.launchPersistentContext(dir, base);
  } catch (e) {
    if (!/Executable doesn't exist/i.test(e.message)) throw e;
    const candidates = [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    ];
    for (const exe of candidates) {
      if (!fs.existsSync(exe)) continue;
      console.log('(bundled Chromium missing — using ' + exe + ')');
      return chromium.launchPersistentContext(dir, Object.assign({ executablePath: exe }, base));
    }
    throw e;
  }
}

(async () => {
  const wavPath = path.join(os.tmpdir(), 'c8-tone-440-' + process.pid + '.wav');
  const badPath = path.join(os.tmpdir(), 'c8-not-audio-' + process.pid + '.wav');
  makeWav(wavPath, 440, 1.0, 44100);
  fs.writeFileSync(badPath, 'this is definitely not an audio file');
  const srv = await startServer();
  let ctx = null;
  try {
    await waitReady(BASE);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-c8-browser-'));
    ctx = await launchCtx(dir);
    const page = ctx.pages()[0] || (await ctx.newPage());
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const prof = 'c8' + Date.now().toString(36);
    const level = () => page.evaluate(() => RC.studio.console8.level());
    const levels = () => page.evaluate(() => RC.studio.console8.levels());
    const setSlider = (key, v) => page.evaluate(([k, val]) => {
      const el = document.querySelector('.its-slider[data-key="' + k + '"] input');
      if (!el) throw new Error('no slider ' + k);
      el.value = String(val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, [key, v]);

    // --- bootstrap like tests/app.js ---
    await page.goto(BASE + '?profile=' + prof);
    await page.click('#h-create');
    await page.waitForSelector('#h-go-studio');
    await page.click('#h-go-studio');
    await page.waitForSelector('#its-start-first');
    await page.evaluate(() => RC.studio.go('console8'));
    await page.waitForSelector('section.its-c8');
    log(true, 'console8 screen mounts via S.go(\'console8\')');
    log(errs.length === 0, 'no page errors on mount' + (errs.length ? ': ' + errs.join('; ') : ''));

    // --- 8 strips ---
    const strips = await page.$$eval('.its-c8-strip', (els) => els.map((e) => e.dataset.track));
    log(strips.length === 8 && strips[0] === 'track1' && strips[7] === 'track8', '8 channel strips render: ' + strips.join(','));
    const labels = await page.$$eval('.its-c8-strip h4', (els) => els.map((e) => e.textContent).join('|'));
    log(labels === 'Track 1|Track 2|Track 3|Track 4|Track 5|Track 6|Track 7|Track 8', 'strips are named Track 1..8');

    // --- REAL import path: generated WAV through the file input ---
    await page.setInputFiles('[data-track="track1"] input[type="file"]', wavPath);
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-fname="track1"]');
      return el && /c8-tone-440/.test(el.textContent) && !/re-import/.test(el.textContent);
    }, null, { timeout: 8000 });
    const fname = (await page.textContent('[data-fname="track1"]')).trim();
    log(/c8-tone-440.*\.wav/.test(fname), 'imported WAV decoded and shows its file name on the track: "' + fname + '"');

    // --- undecodable file fails gracefully ---
    await page.setInputFiles('[data-track="track2"] input[type="file"]', badPath);
    await page.waitForSelector('.its-toast.warn', { timeout: 8000 });
    const toastTxt = (await page.textContent('.its-toast.warn')).trim();
    log(/could not decode/i.test(toastTxt), 'undecodable file fails gracefully with a toast: "' + toastTxt + '"');
    const t2src = await page.evaluate(() => RC.studio.console8.getState().tracks[1].source);
    log(t2src.type === 'none', 'failed import leaves the track silent (source: ' + t2src.type + ')');

    // --- transport: play in sync, measure, stop ---
    await page.click('#its-c8-play');
    await page.waitForTimeout(900);
    const lPlay = await level();
    log(lPlay > -60, 'imported track plays: bus level ' + lPlay.toFixed(1) + ' dB (> -60)');
    await page.click('#its-c8-stop');
    await page.waitForTimeout(500);
    const lStop = await level();
    log(lStop < -60, 'after Stop the bus is near silent: ' + lStop.toFixed(1) + ' dB');

    // --- mute drops RMS to ~0 ---
    await page.click('#its-c8-play');
    await page.waitForTimeout(700);
    const lBeforeMute = await level();
    await page.check('[data-track="track1"] .its-check input');
    await page.waitForTimeout(450);
    const lMute = await level();
    log(lBeforeMute > -60 && lMute < -60, 'mute drops the track to silence (' + lBeforeMute.toFixed(1) + ' → ' + lMute.toFixed(1) + ' dB)');
    await page.uncheck('[data-track="track1"] .its-check input');
    await page.waitForTimeout(450);

    // --- gain +6 dB raises the level ---
    const lGain0 = await level();
    await setSlider('track1.gain', 6);
    await page.waitForTimeout(450);
    const lGain = await level();
    log(lGain > lGain0 + 3, 'gain +6 dB raises output (' + lGain0.toFixed(1) + ' → ' + lGain.toFixed(1) + ' dB)');
    await setSlider('track1.gain', 0);
    await page.waitForTimeout(350);

    // --- pan hard left / right (stereo taps) ---
    await setSlider('track1.pan', -1);
    await page.waitForTimeout(450);
    const panL = await levels();
    log(panL[0] - panL[1] > 6, 'pan hard left: L ' + panL[0].toFixed(1) + ' dB vs R ' + panL[1].toFixed(1) + ' dB');
    await setSlider('track1.pan', 1);
    await page.waitForTimeout(450);
    const panR = await levels();
    log(panR[1] - panR[0] > 6, 'pan hard right: R ' + panR[1].toFixed(1) + ' dB vs L ' + panR[0].toFixed(1) + ' dB');
    await setSlider('track1.pan', 0);
    await page.waitForTimeout(350);

    // --- EQ cut at 500 Hz attenuates the 440 Hz tone ---
    await page.click('[data-track="track1"] .its-seg button[data-value="500"]');
    await page.waitForTimeout(250);
    const lEq0 = await level();
    await setSlider('track1.eqGain', -12);
    await page.waitForTimeout(450);
    const lEq = await level();
    log(lEq < lEq0 - 3, 'EQ −12 dB at 500 Hz cuts the 440 Hz tone (' + lEq0.toFixed(1) + ' → ' + lEq.toFixed(1) + ' dB)');
    await setSlider('track1.eqGain', 0);
    await page.click('[data-track="track1"] .its-seg button[data-value="1000"]');
    await page.waitForTimeout(350);

    // --- reverb send adds wet level ---
    const lRev0 = await level();
    await setSlider('track1.rev', 1);
    await page.waitForTimeout(700);
    const lRev = await level();
    log(lRev > lRev0 + 0.8, 'reverb send at 100% adds wet level (' + lRev0.toFixed(1) + ' → ' + lRev.toFixed(1) + ' dB)');
    await setSlider('track1.rev', 0);
    await page.waitForTimeout(350);

    // --- rack effect on/off changes output (compressor, driven hard) ---
    await setSlider('rack.comp.threshold', -50);
    await setSlider('rack.comp.ratio', 20);
    await page.waitForTimeout(250);
    const lRack0 = await level();
    await page.check('[data-rack="comp"] .its-check input');
    await page.waitForTimeout(600);
    const lRack = await level();
    log(lRack < lRack0 - 6, 'rack compressor on drops the level (' + lRack0.toFixed(1) + ' → ' + lRack.toFixed(1) + ' dB)');
    await page.uncheck('[data-rack="comp"] .its-check input');
    await page.waitForTimeout(600);
    const lRackOff = await level();
    log(Math.abs(lRackOff - lRack0) < 3, 'rack compressor off restores the level (' + lRackOff.toFixed(1) + ' dB)');
    await setSlider('rack.comp.threshold', -24);
    await setSlider('rack.comp.ratio', 4);

    // --- plugin point: register a custom rack effect through the public API ---
    const plugin = await page.evaluate(() => {
      const C8 = RC.studio.console8;
      C8.registerRackEffect('testtone', (c) => {
        const input = c.createGain(); const out = c.createGain();
        const o = c.createOscillator(); const g = c.createGain();
        o.frequency.value = 880; g.gain.value = 0;
        o.connect(g); g.connect(out); input.connect(out); o.start();
        return { input, out, set(p) { g.gain.setTargetAtTime(p.amount || 0, c.currentTime, 0.02); } };
      }, { label: 'Test tone', defaults: { on: false, amount: 0 }, controls: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.05 }] });
      return C8.rackIds();
    });
    log(plugin.includes('testtone') && plugin.slice(0, 4).join() === 'reverb,delay,flanger,comp', 'registerRackEffect plugs in a custom effect; natives use the same path: ' + plugin.join(','));
    // re-enter the screen so the new rack slot renders, then prove it is audible
    await page.evaluate(() => RC.studio.go('console8'));
    await page.waitForSelector('[data-rack="testtone"]');
    await page.click('#its-c8-play');
    await page.waitForTimeout(800);
    const lPlug0 = await level();
    await page.evaluate(() => {
      const el = document.querySelector('.its-slider[data-key="rack.testtone.amount"] input');
      el.value = '0.5';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.check('[data-rack="testtone"] .its-check input');
    await page.waitForTimeout(600);
    const lPlug = await level();
    log(lPlug > lPlug0 + 2, 'custom plugged-in rack effect is audible (' + lPlug0.toFixed(1) + ' → ' + lPlug.toFixed(1) + ' dB)');
    await page.uncheck('[data-rack="testtone"] .its-check input');
    await page.click('#its-c8-stop');
    await page.waitForTimeout(400);

    // --- serialize → apply round-trip (deep equal) ---
    await setSlider('track1.gain', 3);
    await setSlider('track1.pan', 0.25);
    const rt = await page.evaluate(() => {
      const C8 = RC.studio.console8;
      const p1 = C8.serialize(C8.getState());
      const st2 = C8.apply({ mix: p1.mix, console: p1.console });
      const p2 = C8.serialize(st2);
      return { p1, p2, same: JSON.stringify(p1) === JSON.stringify(p2) };
    });
    log(rt.same, 'serialize → apply → serialize round-trips exactly (JSON equal)');
    try {
      assert.deepStrictEqual(rt.p2, rt.p1);
      log(true, 'round-trip payload deep-equals (node assert.deepStrictEqual)');
    } catch (e) { log(false, 'round-trip deep equal: ' + e.message.split('\n')[0]); }
    log(rt.p1.console.tracks[0].source.type === 'import' && /c8-tone-440/.test(rt.p1.console.tracks[0].source.name), 'serialized payload keeps the imported file NAME');
    log(!/RIFF|AudioBuffer/.test(JSON.stringify(rt.p1)), 'no audio data itself in the payload');
    log(rt.p1.mix.channels.track1.gain === 3 && rt.p1.mix.channels.track1.pan === 0.25, 'payload carries live knob settings (gain 3, pan 0.25)');

    // --- Save / Load buttons through the save slice + S.persist() ---
    await page.fill('#its-c8-title', 'Console test session');
    await page.click('#its-c8-save');
    await page.waitForFunction(() => /Saved|Not saved/.test((document.querySelector('#its-c8-status') || {}).textContent || ''), null, { timeout: 8000 });
    const saved = await page.evaluate((p) => {
      const S = RC.studio;
      const s = S.slice.sessions.find((x) => x.kind === 'console8');
      let stored = null;
      try {
        const raw = JSON.parse(localStorage.getItem('itsh:' + p + ':save'));
        stored = raw.data.venues.studio.sessions.find((x) => x.kind === 'console8');
      } catch (e) { /* ignore */ }
      return {
        inSlice: Boolean(s), title: s && s.title, kind: s && s.kind,
        gain: s && s.mix.channels.track1.gain,
        srcName: s && s.console.tracks[0].source.name,
        storedOk: Boolean(stored), storedSrc: stored && stored.console.tracks[0].source.name,
        status: (document.querySelector('#its-c8-status') || {}).textContent,
      };
    }, prof);
    log(saved.inSlice && saved.kind === 'console8' && saved.title === 'Console test session', 'Save button adds a kind="console8" session to the save slice');
    log(saved.storedOk && saved.storedSrc === saved.srcName, 'S.persist() wrote the session (with console payload) to localStorage: ' + (saved.status || '').trim());
    log(saved.gain === 3, 'saved mix carries the track settings (gain ' + saved.gain + ' dB)');

    await setSlider('track1.gain', -6);
    await page.waitForTimeout(250);
    await page.click('#its-c8-sessions [data-c8-load]');
    await page.waitForTimeout(400);
    const afterLoad = await page.evaluate(() => RC.studio.console8.getState().tracks[0].gain);
    log(afterLoad === 3, 'Load button restores the saved settings (gain ' + afterLoad + ' dB, was -6)');

    // --- reload persistence through the NATIVE save.js console8 delegation ---
    // (02-studio-save.js routes kind 'console8' to S.console8.validateSession;
    // no page-context shim is installed.)
    await page.click('#its-exit'); // back to the map before reload
    await page.waitForSelector('#h-go-studio');
    await page.reload();
    await page.waitForSelector('#h-go-studio');
    await page.click('#h-go-studio');
    await page.waitForSelector('#its-start-first');
    await page.evaluate(() => RC.studio.go('console8'));
    await page.waitForSelector('section.its-c8');
    const kept = await page.evaluate(() => RC.studio.slice.sessions.filter((s) => s.kind === 'console8').length);
    log(kept === 1, 'the console8 session survives save.check after reload (native delegation)');
    await page.click('#its-c8-sessions [data-c8-load]');
    await page.waitForTimeout(400);
    const noteTxt = (await page.textContent('[data-fname="track1"]')).trim();
    log(/re-import needed/.test(noteTxt), 'after reload the import track honestly shows "re-import needed": "' + noteTxt + '"');
    const gainAfterReload = await page.evaluate(() => RC.studio.console8.getState().tracks[0].gain);
    log(gainAfterReload === 3, 'loaded session restored settings after reload (gain ' + gainAfterReload + ' dB)');
    await page.click('#its-c8-play');
    await page.waitForTimeout(700);
    const lReload = await level();
    log(lReload < -60, 'imported track stays silent until the file is re-imported (level ' + lReload.toFixed(1) + ' dB; play refuses: nothing playable)');
    // give track 2 a synthesized loop so the transport has something to play,
    // then prove the dead import on track 1 contributes nothing
    await page.selectOption('[data-track="track2"] select.its-c8-srcsel', 'loop:mara');
    await page.click('#its-c8-play');
    await page.waitForTimeout(900);
    const lLoop = await level();
    log(lLoop > -60, 'after reload a synthesized loop still plays (level ' + lLoop.toFixed(1) + ' dB)');
    await page.check('[data-track="track2"] .its-check input');
    await page.waitForTimeout(450);
    const lSilent = await level();
    log(lSilent < -60, 'with track 2 muted the bus is silent — the un-re-imported file adds nothing (level ' + lSilent.toFixed(1) + ' dB)');
    await page.click('#its-c8-stop');

    log(errs.length === 0, 'no page errors during the whole run' + (errs.length ? ': ' + errs.join('; ') : ''));
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    try { srv.kill(); } catch (e) { /* already dead */ }
    for (const f of [wavPath, badPath]) { try { fs.unlinkSync(f); } catch (e) { /* ignore */ } }
  }
  console.log(fails ? fails + ' FAILED' : 'all console8 browser checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
