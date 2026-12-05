/* Focused guard checks: a checksum-valid backup with malformed contents is refused before it can touch
   the save; moving the mic during an A/B listen goes back to live; the Reverb singer breathes in place.
   Run: node tests/guards.js (server on 8714, or set ITS_URL). */
const { chromium } = require('playwright');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
let fails = 0;
const log = (ok, msg, extra) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg + (!ok && extra ? ' — ' + extra : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  const prof = 'RG' + Date.now().toString(36);
  await p.goto(BASE + '?profile=' + prof);
  await p.click('#h-create');

  // ---- 1. Restore guard: checksum-valid backups with broken contents are refused; a good one passes ----
  const r = await p.evaluate((prof) => {
    const H = RC.harness;
    const env = JSON.parse(localStorage.getItem('itsh:' + prof + ':save'));
    const good = JSON.parse(JSON.stringify(env.data));
    good.songs = [{ id: 's1', title: 'Test song', bpm: 96, bars: 4, drums: { kick: [true, false, 1, 0] }, bass: [[0, 1, 40]], melody: [[0, 2, 64]], chords: ['C', 'G'] }];
    const variant = (fn) => { const d = JSON.parse(JSON.stringify(good)); fn(d); return H.readBackup(H.makeBackup(d)); };
    const raw = (body) => H.readBackup(H.BACKUP_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(body)))));
    return {
      good: H.readBackup(H.makeBackup(good)).ok,
      bpm: variant((d) => { d.songs[0].bpm = 'fast'; }).error,
      chord: variant((d) => { d.songs[0].chords = ['H7']; }).error,
      note: variant((d) => { d.songs[0].melody = [[0, 'x', 64]]; }).error,
      second: variant((d) => { d.songs.push({ id: 's2', title: 'Two' }); }).error,
      color: variant((d) => { d.character.look.topColor = 'url(javascript:1)'; }).error,
      skin: variant((d) => { d.character.look.skin = -1; }).error,
      worn: variant((d) => { d.wardrobe.worn = { top: 5 }; }).error,
      city: variant((d) => { d.city = []; }).error,
      songs: variant((d) => { d.songs = null; }).error,
      array: raw([1, 2]).error,
      nulldata: raw({ format: 'ITS-HARNESS-BACKUP', fv: 1, data: null }).error,
      before: localStorage.getItem('itsh:' + prof + ':save'),
    };
  }, prof);
  log(r.good, 'A well-formed backup still reads');
  log(/Song 1 has missing or invalid/.test(r.bpm) && /Song 1/.test(r.chord) && /Song 1/.test(r.note) && /Song 2/.test(r.second), 'Bad song data is refused and names the song', [r.bpm, r.chord, r.note, r.second].join(' | '));
  log(/character is missing or invalid/.test(r.color) && /character/.test(r.skin), 'A bad character look (colour, skin) is refused', r.color + ' | ' + r.skin);
  log(/wardrobe or city/.test(r.worn) && /wardrobe or city/.test(r.city), 'A bad wardrobe or city record is refused', r.worn + ' | ' + r.city);
  log(/song list is missing/.test(r.songs), 'A missing song list is refused', r.songs);
  log(/required parts are missing/.test(r.array) && /required parts are missing/.test(r.nulldata), 'A backup body that is an array or has null data is refused', r.array + ' | ' + r.nulldata);
  // Through the real restore screen: the bad file shows an error and storage is untouched.
  const bad = await p.evaluate((prof) => { const H = RC.harness; const d = JSON.parse(localStorage.getItem('itsh:' + prof + ':save')).data; d.songs = [{ id: 'x', title: 'Bad', bpm: 90, bars: 4, drums: {}, bass: [], melody: [], chords: ['Q'] }]; return H.makeBackup(d); }, prof);
  await p.evaluate((t) => RC.harness.previewRestore(t), bad);
  await p.waitForSelector('#h-restore-error', { timeout: 5000 }).catch(() => {});
  const shown = await p.$eval('#h-restore-error', (e) => e.textContent).catch(() => '');
  const after = await p.evaluate((prof) => localStorage.getItem('itsh:' + prof + ':save'), prof);
  log(/Song 1/.test(shown) && after === r.before && !(await p.$('#h-restore-confirm')), 'Restore screen shows the error for a bad song, offers no Restore button, and the save is unchanged', shown);

  // ---- 2. Mic Detective: moving the mic during an A/B listen goes back to live ----
  await p.goto(BASE + '?profile=' + prof);
  await p.click('#h-go-studio').catch(() => {});
  await p.evaluate(() => { const S = RC.studio; S.save.finishJob(S.slice, 'first'); S.go('job', 'mic'); });
  await p.waitForSelector('#its-mic-send');
  const btn = (t) => p.locator('.its-mic-ctrls button', { hasText: t }).first().click();
  await p.locator('.its-panel button', { hasText: 'Play through the mic' }).click();
  await btn('Save as A'); await btn('Farther'); await btn('Save as B');
  await btn('▶ A');
  const infoA = await p.locator('.its-mic-ctrls p.small').textContent();
  await btn('Closer');
  const info = await p.locator('.its-mic-ctrls p.small').textContent();
  await btn('Farther');
  const info2 = await p.locator('.its-mic-ctrls p.small').textContent();
  log(/Playing A/.test(infoA) && /Listening live/.test(info) && /Listening live/.test(info2), 'Mic Detective: moving the mic while A plays switches back to live listening (and stays live)', `${infoA} -> ${info} -> ${info2}`);

  // ---- 3. Reverb Rooms: while the song plays the singer breathes in place (no jump to the corner) ----
  await p.evaluate(() => RC.studio.go('job', 'reverb'));
  await p.waitForSelector('.its-rv');
  await p.$eval('.its-rv', (el) => el.scrollIntoView({ block: 'center' }));
  const box = () => p.$eval('.its-rv .rv-singer', (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y]; });
  const b0 = await box();
  await p.click('.its-w-controls button:first-child');
  await p.waitForSelector('.its-rv.rolling', { timeout: 4000 }).catch(() => {});
  let worst = 0;
  for (let i = 0; i < 8; i++) { await p.waitForTimeout(90); const [x, y] = await box(); worst = Math.max(worst, Math.abs(x - b0[0]), Math.abs(y - b0[1])); }
  const anim = await p.$eval('.its-rv .rv-singer > g', (e) => getComputedStyle(e).animationName);
  log(worst < 12 && anim === 'none', 'Reverb Rooms: the singer stays where she stands while she sings (breathing moves an inner wrapper only)', `moved ${worst.toFixed(1)} px, outer animation ${anim}`);

  log(errs.length === 0, 'No page errors', errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all focused checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
