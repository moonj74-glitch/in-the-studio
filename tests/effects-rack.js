/* Section E -> F bridge: the studio-effects DSP cores in the console8 rack.
   Run: node tests/effects-rack.js
   Starts its own static server on port 8717, boots like tests/console8.js,
   and verifies that the generated StudioEffects bundle (studio/17-effects-bundle.js)
   registers through studio/18-effects-rack.js and audibly processes the bus.
   No shims: index.html loads 16/17/18 natively. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 8717;
const BASE = 'http://127.0.0.1:' + PORT + '/index.html';
process.env.ITS_URL = BASE;

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require('C:/Users/jason/AppData/Roaming/npm/node_modules/playwright')); }

let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

// A real 16-bit PCM WAV: 2 s of 440 Hz sine at half scale, mono 44.1 kHz.
// A constant-level reference: any measured level change must come from the effect.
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

function startServer() {
  const attempts = [
    { cmd: 'py', args: ['-3', '-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
    { cmd: 'python3', args: ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
    { cmd: 'python', args: ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'] },
  ];
  return new Promise((resolve, reject) => {
    const tryNext = (i) => {
      if (i >= attempts.length) { reject(new Error('no python found')); return; }
      const a = attempts[i];
      const child = spawn(a.cmd, a.args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
      // A command that is not installed must not be returned as the server (its replacement would never be stopped).
      const started = setTimeout(() => resolve(child), 400);
      child.on('error', () => { clearTimeout(started); tryNext(i + 1); });
    };
    tryNext(0);
  });
}
function waitReady(url, tries) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      const req = http.get(url, (r) => { r.resume(); resolve(); });
      req.on('error', () => { if (n <= 0) reject(new Error('server not ready')); else setTimeout(() => attempt(n - 1), 250); });
      req.setTimeout(1500, () => { req.destroy(); });
    };
    attempt(tries || 60);
  });
}
async function launchCtx(dir) {
  const base = { viewport: { width: 1280, height: 900 }, args: ['--autoplay-policy=no-user-gesture-required'] };
  try { return await chromium.launchPersistentContext(dir, base); }
  catch (e) {
    if (!/Executable doesn't exist/i.test(e.message)) throw e;
    const candidates = [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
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
  const srv = await startServer();
  let ctx = null;
  try {
    await waitReady(BASE);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-erack-browser-'));
    ctx = await launchCtx(dir);
    const page = ctx.pages()[0] || (await ctx.newPage());
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    const level = () => page.evaluate(() => RC.studio.console8.level());
    const setSlider = (key, v) => page.evaluate(([k, val]) => {
      const el = document.querySelector('.its-slider[data-key="' + k + '"] input');
      if (!el) throw new Error('no slider ' + k);
      el.value = String(val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, [key, v]);

    await page.goto(BASE + '?profile=er' + Date.now().toString(36));
    await page.click('#h-create');
    await page.waitForSelector('#h-go-studio');
    await page.click('#h-go-studio');
    await page.waitForSelector('#its-start-first');
    await page.evaluate(() => RC.studio.go('console8'));
    await page.waitForSelector('section.its-c8');

    // --- registration: native rack + all eight section-E cores ---
    const ids = await page.evaluate(() => RC.studio.console8.rackIds());
    const natives = ['reverb', 'delay', 'flanger', 'comp'];
    const eIds = ['e-sonic-maximizer', 'e-loudness-maximizer', 'e-harmonic-maximizer', 'e-bass-enhancer', 'e-chorus', 'e-tremolo', 'e-drive', 'e-eq'];
    log(natives.every((id) => ids.includes(id)), 'native rack effects present: ' + ids.join(','));
    log(eIds.every((id) => ids.includes(id)), 'all 8 section-E cores registered: ' + eIds.filter((id) => ids.includes(id)).length + '/8');
    const bundleOk = await page.evaluate(() => Boolean(globalThis.StudioEffects) && globalThis.StudioEffects.ids.length === 8);
    log(bundleOk, 'StudioEffects bundle loaded with 8 cores');

    // --- audible processing through an E core on the stereo bus ---
    // Levels are time-averaged: instantaneous taps on musical material swing
    // tens of dB between notes, so single samples prove nothing.
    const avgLevel = async (ms) => {
      const samples = [];
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        samples.push(await level());
        await page.waitForTimeout(120);
      }
      const finite = samples.filter(Number.isFinite);
      return finite.reduce((a, b) => a + b, 0) / finite.length;
    };
    await page.selectOption('[data-srcsel="track1"]', 'loop:bass');
    const wavPath = path.join(os.tmpdir(), 'erack-tone-' + process.pid + '.wav');
    makeWav(wavPath, 440, 2.0, 44100);
    await page.setInputFiles('[data-track="track1"] input[type="file"]', wavPath);
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-fname="track1"]');
      return el && /erack-tone/.test(el.textContent) && !/re-import/.test(el.textContent);
    }, null, { timeout: 8000 });
    await page.click('#its-c8-play');
    await page.waitForTimeout(900);
    const before = await avgLevel(1600);
    log(before > -60, 'imported sine playing (looped), mean bus level ' + before.toFixed(1) + ' dB');

    await page.locator('[data-rack="e-drive"] input[type="checkbox"]').first().check();
    await setSlider('rack.e-drive.driveDb', 24);
    await page.waitForTimeout(700); // ScriptProcessor buffer latency
    const driven = await avgLevel(1600);
    log(Math.abs(driven - before) > 1, 'E drive audibly changes the bus: mean ' + before.toFixed(1) + ' -> ' + driven.toFixed(1) + ' dB');

    await page.locator('[data-rack="e-drive"] input[type="checkbox"]').first().uncheck();
    await page.waitForTimeout(700);
    const after = await avgLevel(1600);
    log(Math.abs(after - before) < 2, 'bypass restores the mean level: ' + after.toFixed(1) + ' dB (was ' + before.toFixed(1) + ')');

    // --- one-knob core slider exists and is wired ---
    const amountSlider = await page.$('.its-slider[data-key="rack.e-sonic-maximizer.amount"] input');
    log(Boolean(amountSlider), 'E sonic-maximizer exposes its one-knob amount slider');
    await page.locator('[data-rack="e-sonic-maximizer"] input[type="checkbox"]').first().check();
    await setSlider('rack.e-sonic-maximizer.amount', 1);
    await page.waitForTimeout(700);
    const sonic = await level();
    log(Number.isFinite(sonic) && sonic > -60, 'E sonic-maximizer at amount=1 keeps the bus finite and audible: ' + sonic.toFixed(1) + ' dB');

    log(errs.length === 0, 'no page errors during the whole run' + (errs.length ? ': ' + errs.join('; ') : ''));
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    srv.kill();
  }
  console.log(fails === 0 ? 'all effects-rack checks passed' : fails + ' failed');
  process.exitCode = fails === 0 ? 0 : 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
