'use strict';
/* Real-save proof for the remount save fix (claude/remount-save-race).
   Written by Claude Code, 2026-12-20.

   Takes an In the Studio backup file (the .txt from "Download a backup") and, in a brand-new
   throwaway browser profile, restores it, then saves, leaves, remounts and saves again on that
   real data. It checks storage after every step. It never opens your normal browser, never
   touches your real save, and never changes the backup file (it is only read).

   Run:  node tests/real-save-proof.js "C:\path\to\In the Studio test backup - NAME - DATE.txt"
   Optional: ITS_PROOF_LOG=path writes the same report to a file.                                */
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const backupPath = process.argv[2];
if (!backupPath || !fs.existsSync(backupPath)) { console.error('Give the path of an In the Studio backup .txt file.'); process.exit(2); }
const backupBytes = fs.readFileSync(backupPath);
const backupSha = crypto.createHash('sha256').update(backupBytes).digest('hex');
const root = path.resolve(__dirname, '..');
const lines = [];
let fails = 0;
const log = (ok, msg, extra) => { const l = (ok ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? ' — ' + extra : ''); if (!ok) fails++; lines.push(l); console.log(l); };
const info = (msg) => { lines.push('INFO ' + msg); console.log('INFO ' + msg); };

const server = createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    const type = file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.json') || file.endsWith('.webmanifest') ? 'application/json' : file.endsWith('.png') ? 'image/png' : 'text/html';
    res.setHeader('Content-Type', type); res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});

(async () => {
  info('backup file ' + backupPath + ' (' + backupBytes.length + ' bytes, sha256 ' + backupSha + ')');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'its-real-proof-'));
  const opts = { viewport: { width: 1280, height: 900 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] };
  if (process.env.ITS_BROWSER_EXECUTABLE) opts.executablePath = process.env.ITS_BROWSER_EXECUTABLE;
  const ctx = await chromium.launchPersistentContext(dir, opts);
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const prof = 'RealCopy' + Date.now().toString(36);
  const KEY = 'itsh:' + prof + ':save';
  const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  const studio = async () => (await stored()).data.venues.studio;
  const vol = (v) => page.locator('#its-listen-vol').fill(String(v));
  const enter = async () => { await page.click('#h-go-studio'); await page.waitForSelector('#its-listen-vol'); };
  const exit = async () => { await page.click('#its-exit'); await page.waitForSelector('#h-go-studio'); };
  const settle = () => page.waitForTimeout(1200); // the volume slider saves 800 ms after the last change

  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?profile=' + prof);
    // Restore the real backup into the empty throwaway profile, through the game's own restore screen.
    const chooser = page.waitForEvent('filechooser');
    await page.click('#h-restore-empty');
    await (await chooser).setFiles(backupPath);
    const err = await page.locator('#h-restore-error').textContent({ timeout: 1500 }).catch(() => null);
    if (err) { log(false, 'the game refused the backup', err); throw new Error('stop'); }
    await page.click('#h-restore-confirm');
    await page.waitForSelector('#h-go-studio');
    const r0 = await stored();
    const real = r0.data;
    log(!!real && !!real.character, 'real backup restored into throwaway profile ' + prof, real && ('character ' + JSON.stringify(real.character.name) + ', ' + real.songs.length + ' songs, studio ' + (real.venues && real.venues.studio ? 'present' : 'not visited yet') + ', rev ' + r0.rev));
    const fixed = { character: JSON.stringify(real.character), songs: JSON.stringify(real.songs) };
    const studioBefore = real.venues && real.venues.studio ? JSON.stringify(real.venues.studio) : null;

    // Visit 1: change a setting, save, leave.
    await enter();
    const loaded = await page.inputValue('#its-listen-vol');
    info('studio opened on the real data; listen volume shown ' + loaded);
    await vol(23); await settle();
    const s1 = await studio();
    log(Math.abs(s1.settings.listenVolume - 0.23) < 1e-9, 'visit 1: a real save reached storage', 'listenVolume ' + s1.settings.listenVolume);
    await exit(); await settle();

    // Visit 2 (remount, same profile): the screen must show what storage holds, then a new save must land.
    await enter();
    const shown2 = Number(await page.inputValue('#its-listen-vol'));
    log(Math.abs(shown2 - 23) < 1e-6, 'visit 2 (remount): screen shows the saved value', 'shown ' + shown2);
    await vol(64); await settle();
    const s2 = await studio();
    log(Math.abs(s2.settings.listenVolume - 0.64) < 1e-9, 'visit 2: save after remount reached storage', 'listenVolume ' + s2.settings.listenVolume);

    // Fast leave-and-return: change, leave and come straight back before the save chain finishes.
    await vol(81);
    await page.click('#its-exit'); await page.click('#h-go-studio'); await page.waitForSelector('#its-listen-vol');
    await settle();
    const shown3 = Number(await page.inputValue('#its-listen-vol'));
    const s3 = await studio();
    log(Math.abs(s3.settings.listenVolume - 0.81) < 1e-9 && Math.abs(shown3 - 81) < 1e-6, 'fast leave-and-return: newest change kept on screen and in storage', 'screen ' + shown3 + ', stored ' + s3.settings.listenVolume);
    await vol(47); await settle();
    const s4 = await studio();
    log(Math.abs(s4.settings.listenVolume - 0.47) < 1e-9, 'a change after the fast return also saves', 'listenVolume ' + s4.settings.listenVolume);
    const status = await page.evaluate(() => (document.querySelector('.its-save-status, #its-save-status, [data-save-status]') || {}).textContent || '');
    if (status) info('save status on screen: ' + status.trim());
    await exit(); await settle();

    // The rest of the real save must be untouched.
    const r5 = await stored();
    log(JSON.stringify(r5.data.character) === fixed.character, 'character unchanged by the studio saves');
    log(JSON.stringify(r5.data.songs) === fixed.songs, 'every song unchanged by the studio saves', real.songs.length + ' songs');
    const st = r5.data.venues.studio;
    if (studioBefore) {
      const a = JSON.parse(studioBefore); const b = JSON.parse(JSON.stringify(st));
      delete a.settings.listenVolume; delete b.settings.listenVolume; delete a.updatedAt; delete b.updatedAt;
      const same = JSON.stringify(a) === JSON.stringify(b);
      log(same, 'studio progress other than the changed volume is unchanged', same ? '' : 'differences are listed in the JSON dump');
      if (!same) info('studio before: ' + JSON.stringify(a) + '\nINFO studio after: ' + JSON.stringify(b));
    }
    log(r5.rev > r0.rev, 'storage revisions advanced normally', r0.rev + ' → ' + r5.rev);

    // A fresh backup of the result must be readable by the game.
    const roundTrip = await page.evaluate(() => { const env = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /:save$/.test(k) && k.includes('RealCopy')))); const H = globalThis.RC.harness; return H.readBackup(H.makeBackup(env.data)).ok; }).catch((e) => 'error ' + e.message);
    log(roundTrip === true, 'a new backup of the result reads back cleanly', String(roundTrip));
    log(errs.length === 0, 'no page errors', errs.join(' | '));
    const after = fs.readFileSync(backupPath);
    log(after.equals(backupBytes), 'the original backup file was not changed (sha256 rechecked)');
  } catch (e) {
    if (e.message !== 'stop') log(false, 'unexpected error', e.message);
  } finally {
    await ctx.close(); server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  lines.push((fails ? fails + ' FAILED' : 'ALL PASSED') + ' — branch file ' + path.relative(process.cwd(), __filename));
  console.log(lines[lines.length - 1]);
  if (process.env.ITS_PROOF_LOG) fs.writeFileSync(process.env.ITS_PROOF_LOG, lines.join('\n') + '\n');
  process.exit(fails ? 1 : 0);
})();
