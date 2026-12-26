/* Browser test for the PHASE job (feature F1, studio/15-job-phase.js).
   Run: node tests/phase.js
   The test starts its OWN static server on 127.0.0.1:8715 (python http.server,
   rooted at the repo) and kills it when done. ITS_URL is set accordingly.

   REGISTRATION: integrated by the parent session — index.html loads
   studio/15-job-phase.js and 02-studio-save.js lists 'phase' in S.JOB_IDS
   (as a bonus job, excluded from ACTIVITY_IDS so the twelve-activity
   cap/rank design is unchanged). No shims are used in this test. */
'use strict';
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

// Playwright is installed globally on this machine; make require() find it.
process.env.NODE_PATH = process.env.NODE_PATH || 'C:/Users/jason/AppData/Roaming/npm/node_modules';
require('module').Module._initPaths();
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8715;
const BASE = 'http://127.0.0.1:' + PORT + '/index.html';
process.env.ITS_URL = BASE;

let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

// Resolve the real python.exe through the py launcher so kill() is clean
// (killing the launcher can orphan the child holding the port).
function pythonExe() {
  const r = spawnSync('py', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  return 'python';
}

function startServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(pythonExe(), ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let settled = false;
    proc.stdout.on('data', (d) => { out += d; });
    proc.stderr.on('data', (d) => { out += d; });
    proc.on('error', (e) => { if (!settled) { settled = true; reject(e); } });
    proc.on('exit', () => { if (!settled) { settled = true; reject(new Error('server exited early: ' + out)); } });
    const retry = (attempts) => {
      if (attempts <= 0) { if (!settled) { settled = true; reject(new Error('server did not answer: ' + out)); } return; }
      setTimeout(() => poll(attempts - 1), 300);
    };
    const poll = (attempts) => {
      const req = http.get({ host: '127.0.0.1', port: PORT, path: '/index.html' }, (res) => {
        res.resume();
        if (res.statusCode === 200) { if (!settled) { settled = true; resolve(proc); } } else retry(attempts);
      });
      req.on('error', () => retry(attempts));
    };
    poll(40);
  });
}

// Average mix-bus power over a window (the monitor sum reaches the mix meters;
// interface sounds bypass them). Returns dBFS.
function avgMixDb(page, ms) {
  return page.evaluate((ms) => new Promise((res) => {
    const A = RC.studio.audio;
    const t0 = performance.now();
    let power = 0; let n = 0;
    const iv = setInterval(() => {
      for (const db of A.mixLevels()) { power += Math.pow(10, db / 10); n++; }
      if (performance.now() - t0 >= ms) { clearInterval(iv); res(n ? 10 * Math.log10(power / n) : -180); }
    }, 100);
  }), ms);
}

const goalMet = (page, id) => page.evaluate((id) => {
  const li = document.querySelector('[data-goal="' + id + '"]');
  return Boolean(li && li.classList.contains('met'));
}, id);

// Launch Chromium. The globally installed Playwright's own browser build is not
// downloaded on this machine, so fall back to the system Chrome/Edge installs
// (no network download). Order: bundled build, channel "chrome", explicit exes.
async function launchBrowser() {
  const args = ['--autoplay-policy=no-user-gesture-required'];
  const attempts = [
    () => chromium.launch({ args }),
    () => chromium.launch({ channel: 'chrome', args }),
    () => chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args }),
    () => chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args }),
  ];
  let lastErr = null;
  for (const attempt of attempts) {
    try { return await attempt(); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

(async () => {
  const server = await startServer();
  let browser = null;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    await page.goto(BASE + '?profile=phase' + Date.now());
    await page.click('#h-create');
    await page.click('#h-go-studio');
    await page.waitForSelector('#its-start-first');

    // --- Cold mount -----------------------------------------------------------
    await page.evaluate(() => RC.studio.go('job', 'phase'));
    await page.waitForSelector('.its-job[data-job="phase"]');
    log(/Phase and Polarity/.test(await page.textContent('.its-job h1')), 'job screen mounts cold with its title');
    log(await page.isVisible('#its-phase-flip'), 'the polarity flip control exists');
    log(await page.evaluate(() => RC.studio.audio.ctx === null), 'no AudioContext before a user gesture (cold mount starts no audio)');
    log(await page.evaluate(() => document.querySelector('#its-wrap').disabled), 'wrap button disabled on mount (no auto-finish)');
    log(!(await goalMet(page, 'listen')) && !(await goalMet(page, 'cancel')) && !(await goalMet(page, 'quiz')), 'no goal is met on mount');
    log(await page.evaluate(() => document.querySelectorAll('.its-job [role="meter"]').length >= 3), 'mic A / mic B / monitor sum meters exist');
    log(errors.length === 0, 'no page errors on mount' + (errors.length ? ': ' + errors.join('; ') : ''));

    // --- The job's own offline measurement path --------------------------------
    const off = await page.evaluate(() => RC.studio.phaseDrop());
    console.log('     offline measurement: in-phase ' + off.inPhaseDb.toFixed(1) + ' dBFS, flipped ' + off.flippedDb.toFixed(1) +
      ' dBFS, drop ' + off.dropDb.toFixed(1) + ' dB');
    log(off.dropDb >= 6, 'offline render of the summed two-mic signal shows a drop >= 6 dB when flipped (' + off.dropDb.toFixed(1) + ' dB)');
    log(!(await goalMet(page, 'cancel')), 'a measurement alone does not complete the cancel goal (no heard flip yet)');

    // --- Goal 1: listen to the two-mic sum --------------------------------------
    await page.click('#its-phase-play button');
    await page.waitForTimeout(1500);
    log(await goalMet(page, 'listen'), 'listen goal completes once the sum measures signal');
    const liveIn = await avgMixDb(page, 2000);
    console.log('     live in-phase monitor level: ' + liveIn.toFixed(1) + ' dBFS');
    log(liveIn > -60, 'the monitor produces signal while playing (' + liveIn.toFixed(1) + ' dBFS)');
    log(!(await goalMet(page, 'cancel')), 'cancel goal still unmet before any flip');

    // --- Goal 2: flip polarity, hear + measure the cancellation ------------------
    await page.click('#its-phase-flip');
    log(await page.evaluate(() => document.querySelector('#its-phase-flip').dataset.polarity === '-1' &&
      document.querySelector('#its-phase-flip').getAttribute('aria-pressed') === 'true'), 'flip control shows FLIPPED state');
    log(!(await goalMet(page, 'cancel')), 'the click alone does not complete the cancel goal (measurement still pending)');

    await page.waitForTimeout(600); // let the smoothed gain settle
    const liveFl = await avgMixDb(page, 2000);
    const liveDrop = liveIn - liveFl;
    console.log('     live flipped monitor level: ' + liveFl.toFixed(1) + ' dBFS, live drop ' + liveDrop.toFixed(1) + ' dB');
    log(liveDrop >= 6, 'live analyser path measures an audible drop >= 6 dB after the flip (' + liveDrop.toFixed(1) + ' dB)');

    await page.waitForFunction(() => {
      const li = document.querySelector('[data-goal="cancel"]');
      return li && li.classList.contains('met');
    }, null, { timeout: 30000 }).catch(() => {});
    log(await goalMet(page, 'cancel'), 'cancel goal completes after the job\'s measured drop');
    const dropText = await page.textContent('#its-phase-drop');
    const m = /drop of ([\d.]+) dB/.exec(dropText || '');
    log(Boolean(m) && Number(m[1]) >= 6, 'the readout shows the measured drop (' + (m ? m[1] + ' dB' : 'unparseable: ' + dropText) + ')');

    // --- Goal 3: the multiple-choice check ---------------------------------------
    await page.click('[data-quiz="off"]');
    log(!(await goalMet(page, 'quiz')), 'a wrong quiz answer does not complete the quiz goal');
    await page.click('[data-quiz="cancel"]');
    log(await goalMet(page, 'quiz'), 'the correct quiz answer (phase cancellation) completes the quiz goal');

    // --- Wrap up -------------------------------------------------------------------
    log(!(await page.evaluate(() => document.querySelector('#its-wrap').disabled)), 'wrap button enabled once all goals are met');
    await page.click('#its-wrap');
    await page.waitForSelector('.its-done-screen', { timeout: 15000 });
    log(/Never flip that switch/.test(await page.textContent('.its-done-screen')), 'finishing shows the done screen with the artist thanks');
    log(await page.evaluate(() => {
      const j = RC.studio.slice.jobs.phase;
      return Boolean(j && j.done > 0 && j.data && typeof j.data.measuredDropDb === 'number');
    }), 'the save records the finished job and the measured drop');
    log(errors.length === 0, 'no page errors during the whole run' + (errors.length ? ': ' + errors.join('; ') : ''));
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
  }
  console.log(fails ? fails + ' failed' : 'all phase checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
