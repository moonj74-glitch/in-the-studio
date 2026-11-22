/* Replay checks: each job that changes its request on replay can be finished in its second version.
   Run: node tests/replays.js reverb echo flange comp makeroom   (server on http://127.0.0.1:8714) */

const { chromium } = require('playwright');
const which = process.argv.slice(2).length ? process.argv.slice(2) : ["reverb", "echo", "flange", "comp", "makeroom"];
let fails = 0;
const setR = (p, key, v) => p.$eval(`.its-slider[data-key="${key}"] input[type=range]`, (el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const met = (p, id) => p.waitForSelector(`.its-goals li[data-goal="${id}"].met`, { timeout: 15000 }).then(() => true, () => false);
const seg = (p, label, value) => p.click(`[role=radiogroup][aria-label="${label}"] [data-value="${value}"]`);
const steps = {
  async comp(p) {
    await p.locator('button.listen', { hasText: 'Play the take' }).click(); await p.waitForTimeout(300);
    await seg(p, 'Hear:', 'true'); await p.waitForTimeout(200); await seg(p, 'Hear:', 'false');
    await p.waitForSelector('.its-spread:has-text("dB before")', { timeout: 15000 });
    await setR(p, 'threshold', -30); await setR(p, 'ratio', 4);
    await met(p, 'even');
    await setR(p, 'attack', 0.012); await setR(p, 'release', 0.3); await p.waitForTimeout(900);
    const miss = await p.textContent('.its-panel .its-feedback');
    await setR(p, 'attack', 0.03); await setR(p, 'release', 0.12); await p.waitForTimeout(900);
    await seg(p, 'Hear:', 'true'); await p.waitForTimeout(200); await seg(p, 'Hear:', 'false');
    return { miss, ok: await met(p, 'listen') && await met(p, 'even') && await met(p, 'shape') && await met(p, 'compare') };
  },
  async makeroom(p) {
    await p.click('#its-mr-start'); await p.waitForTimeout(300); await p.click('#its-mr-mine'); await p.waitForTimeout(300);
    await p.click('.its-strip[data-ch="vox"] [data-value="4000"]'); await setR(p, 'vox.eqGain', 4);
    const one = await p.textContent('.its-explain');
    await setR(p, 'gtr.pan', -0.5); await setR(p, 'vox.pan', 0.2);
    return { miss: one.replace(/\s+/g, ' ').slice(0, 110), ok: await met(p, 'ab') && await met(p, 'clear') && await met(p, 'big') };
  },
  async echo(p) {
    await p.locator('button.listen', { hasText: 'Play with echo' }).click(); await p.waitForTimeout(300);
    await p.click('#its-echo-vs-reverb'); await p.waitForTimeout(300);
    await setR(p, 'time', 0.42); await setR(p, 'feedback', 0.3); await p.click('#its-echo-send');
    const miss = await p.textContent('.its-panel .its-feedback');
    await setR(p, 'time', 0.12); await setR(p, 'feedback', 0.05); await setR(p, 'mix', 0.5); await p.click('#its-echo-send');
    return { miss, ok: await met(p, 'try') && await met(p, 'contrast') && await met(p, 'answer') };
  },
  async flange(p) {
    await p.locator('button.listen', { hasText: 'Play (loops)' }).click(); await p.waitForTimeout(300);
    await seg(p, 'Flanger:', 'true'); await p.waitForTimeout(200); await seg(p, 'Flanger:', 'false');
    await setR(p, 'rate', 0.6); await p.click('#its-fl-send');
    const miss = await p.textContent('.its-panel .its-feedback');
    await setR(p, 'rate', 0.1); await setR(p, 'depth', 0.8); await setR(p, 'feedback', 0.3); await setR(p, 'mix', 0.5); await p.click('#its-fl-send');
    await seg(p, 'Working on:', 'dramatic');
    await setR(p, 'rate', 1.4); await setR(p, 'feedback', 0.75); await setR(p, 'mix', 0.6); await p.click('#its-fl-send');
    return { miss, ok: await met(p, 'sweep') && await met(p, 'subtle') && await met(p, 'dramatic') };
  },
  async reverb(p) {
    await p.locator('button.listen', { hasText: 'Play the phrase' }).click(); await p.waitForTimeout(400);
    await seg(p, 'Hear:', 'true'); await p.waitForTimeout(200); await seg(p, 'Hear:', 'false');
    await setR(p, 'decay', 0.8); await setR(p, 'mix', 0.25); await setR(p, 'damp', 0.4); await p.click('#its-rev-send');
    const miss = await p.textContent('#its-world .its-feedback');
    await setR(p, 'damp', 0.7); await p.click('#its-rev-send');
    await seg(p, 'Working on:', 'cathedral');
    await setR(p, 'decay', 4.6); await setR(p, 'predelay', 0.08); await setR(p, 'damp', 0.2); await setR(p, 'mix', 0.45); await p.click('#its-rev-send');
    await p.locator('button.listen', { hasText: 'Play the phrase' }).click().catch(() => {});
    return { miss, ok: await met(p, 'dry') && await met(p, 'booth') && await met(p, 'cathedral') && await met(p, 'tail') };
  },
};
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const job of which) {
    const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://127.0.0.1:8714/index.html?profile=var' + Date.now());
    await p.click('#h-create'); await p.click('#h-go-studio');
    await p.evaluate((j) => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); S.save.finishJob(S.slice, j); S.go('job', j); }, job);
    const who = await p.textContent('.its-job-head .its-who');
    const r = await steps[job](p);
    const wrapOk = await p.waitForSelector('#its-wrap:not([disabled])', { timeout: 6000 }).then(() => true, () => false);
    if (!(r.ok && wrapOk) || errs.length) fails++;
    console.log(job, 'replay variant |', who.replace(/\s+/g, ' ').trim(), '|', r.ok && wrapOk ? 'FINISHED' : 'NOT FINISHED', '| a miss said:', (r.miss || '').slice(0, 110), errs.length ? '| errors ' + errs : '');
    await p.close();
  }
  await b.close();
  console.log(fails ? fails + ' replay checks failed' : 'all replay checks passed');
  process.exit(fails ? 1 : 0);
})();
