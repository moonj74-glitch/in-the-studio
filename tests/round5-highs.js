/* Round 5 findings ITS-1 to ITS-5 (Claude Code's review of 2026-12-23), as steps a player would take.
   Written by Claude, Opus 5.6 (claude-opus-5-6), 2026-12-23. Made-up players only.  Run: node tests/round5-highs.js */
const { chromium } = require('playwright');
const BASE = process.env.ITS_URL || 'http://127.0.0.1:8714/index.html';
let fails = 0;
const log = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const run = async (name, fn) => { try { await fn(); } catch (e) { log(false, name + ' stopped: ' + e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const P = 'R', KEY = 'itsh:' + P + ':save', PREV = 'itsh:' + P + ':prev', DAMAGED = 'itsh:' + P + ':damaged';
  const open = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); await p.goto(BASE + '?profile=' + P); return [c, p]; };
  const start = async (p, name) => { await p.fill('#h-name', name || 'Pat'); await p.click('#h-create'); await p.click('#h-go-studio'); await p.waitForSelector('#its-root .its-status, #its-root h1'); await p.evaluate(() => RC.studio.save.finishJob(RC.studio.slice, 'first') && RC.studio.persist()); };
  const stored = (p) => p.evaluate((k) => { const e = JSON.parse(localStorage.getItem(k)); return e.data.venues.studio ? e.data.venues.studio.sessions.map((s) => ({ id: s.id, kind: s.kind, title: s.title })) : []; }, KEY);
  const go = (p, n, a) => p.evaluate(([n, a]) => RC.studio.go(n, a), [n, a]);
  const saved = (p) => p.waitForFunction(() => /storage confirmed/.test((document.querySelector('#its-c8-status') || document.querySelector('.its-free .its-feedback') || {}).textContent || ''));
  const fill = (p, n) => p.evaluate((n) => { const S = RC.studio, now = Date.now(); S.slice.sessions = Array.from({ length: n }, (_, i) => ({ id: 'mix' + i, kind: 'freemix', title: 'Mix ' + i, createdAt: now, updatedAt: now, source: null, song: null, mix: S.mixer.defaultMix(['vox', 'gtr', 'bass', 'drums']), take: null })); return S.persist(); }, n);

  await run('ITS-1', async () => {
    const [c, p] = await open(); await start(p); await go(p, 'console8');
    await p.fill('#its-c8-title', 'Song A'); await p.click('#its-c8-save'); await saved(p);
    await go(p, 'lobby'); await go(p, 'console8');
    await p.fill('#its-c8-title', 'Song B'); await p.click('#its-c8-save'); await saved(p);
    let s = await stored(p); log(s.length === 2 && s.some((x) => x.title === 'Song A') && s.some((x) => x.title === 'Song B'), 'ITS-1: Song A, back to the lobby, title Song B, save: both are kept (' + s.map((x) => x.title).join(', ') + ')');
    const other = p.locator('#its-c8-save-other'); if (!(await other.count())) { await c.close(); return; }
    log(/Save changes to “Song B”/.test(await p.textContent('#its-c8-save')), 'ITS-1: with the title unchanged, the button names what it saves over');
    const idB = s.find((x) => x.title === 'Song B').id; await p.click('#its-c8-save'); await saved(p); s = await stored(p); log(s.length === 2, 'ITS-1: saving changes to the open session does not add a copy');
    await p.fill('#its-c8-title', 'Song C'); await other.click(); await saved(p); s = await stored(p);
    log(s.length === 2 && s.find((x) => x.id === idB).title === 'Song C' && s.some((x) => x.title === 'Song A'), 'ITS-1: renaming the open session still works, from its own button');
    await other.click(); await saved(p); s = await stored(p); log(s.length === 3, 'ITS-1: “Save as a new session” with the same title keeps both');
    log(p.errors.length === 0, 'ITS-1: no page errors ' + p.errors.join(' | ')); await c.close();
  });
  await run('ITS-2', async () => {
    const [c, p] = await open(); await start(p); await fill(p, 40);
    await go(p, 'freemix'); await p.click('#its-free-band'); await p.fill('#its-free-title', 'Number 41'); await p.click('#its-free-save'); await p.waitForTimeout(400);
    const dlg = await p.locator('#its-lib-full').count(); if (dlg) await p.click('#its-lib-full-cancel'); await p.waitForTimeout(200);
    await p.reload(); await p.waitForSelector('#its-root h1'); let s = await stored(p); const live = await p.evaluate(() => RC.studio.slice.sessions.map((x) => x.id));
    log(live.includes('mix39') && live.length >= 40, 'ITS-2: the 41st save, then a reload: the oldest mix is still there (' + live.length + ' in the library)');
    log(dlg === 1 && !s.some((x) => x.title === 'Number 41'), 'ITS-2: a full library asks what to remove; cancelling removes nothing and saves nothing');
    if (!dlg) { await c.close(); return; }
    await go(p, 'freemix'); await p.click('#its-free-band'); await p.fill('#its-free-title', 'Number 41'); await p.click('#its-free-save'); await p.click('[data-full="mix7"] button'); await saved(p); s = await stored(p);
    log(s.length === 40 && !s.some((x) => x.id === 'mix7') && s.some((x) => x.id === 'mix39') && s[0].title === 'Number 41', 'ITS-2: choosing one to remove saves the new mix and removes only that one');
    await go(p, 'freemix'); await p.click('[data-song="song-rooftop"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); s = await stored(p); log(s.length === 40 && s[0].title === 'Number 41', 'ITS-2: opening a city song with a full library also asks, and Escape changes nothing');
    await go(p, 'console8'); await p.fill('#its-c8-title', 'Console 41'); await p.click('#its-c8-save'); await p.click('#its-lib-full-cancel'); log(/library is full/.test(await p.textContent('#its-c8-status')), 'ITS-2: the console says the library is full instead of “saved”');
    // a save that already holds more than 40 (made by an older build) keeps them all
    await p.evaluate((k) => { const e = JSON.parse(localStorage.getItem(k)), ss = e.data.venues.studio.sessions; for (let i = 0; i < 5; i++) ss.push(Object.assign({}, ss[5], { id: 'old' + i, title: 'Old ' + i })); localStorage.setItem(k, JSON.stringify(e)); }, KEY);
    await p.reload(); await p.waitForSelector('#its-root h1'); await p.evaluate(() => { RC.studio.slice.golden.asked++; return RC.studio.persist(); }); s = await stored(p); log(s.length === 45 && s.some((x) => x.id === 'old4'), 'ITS-2: a save that already holds 45 keeps all 45 after loading and saving');
    log(p.errors.length === 0, 'ITS-2: no page errors ' + p.errors.join(' | ')); await c.close();
  });
  await run('ITS-3', async () => {
    const [c, p] = await open(); await start(p, 'Robin'); await p.waitForTimeout(200);
    const cut = await p.evaluate((k) => { const t = localStorage.getItem(k).slice(0, -40); localStorage.setItem(k, t); localStorage.removeItem(k.replace(':save', ':prev')); return t; }, KEY);
    await p.reload(); await p.waitForSelector('#h-create'); log(await p.locator('#h-unreadable').count() === 1, 'ITS-3: a damaged save is announced on the first screen');
    if (await p.locator('#h-unreadable').count()) { await p.setViewportSize({ width: 390, height: 844 }); await p.reload(); await p.waitForSelector('#h-unreadable'); await p.waitForTimeout(200); log(await p.evaluate(() => { const r = document.querySelector('#h-unreadable').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'ITS-3: on a phone-sized screen the notice is in view when the page opens'); await p.setViewportSize({ width: 1280, height: 900 }); }
    const get = (k) => p.evaluate((k) => localStorage.getItem(k), k);
    await p.fill('#h-name', 'Sam'); await p.click('#h-create'); await p.waitForSelector('#h-go-studio');
    log(await get(DAMAGED) === cut, 'ITS-3: Start keeps the damaged save’s exact text under its own key'); log(JSON.parse(await get(KEY)).data.character.name === 'Sam', 'ITS-3: the new game is saved');
    if (await get(DAMAGED) !== cut) { await c.close(); return; }
    const cut2 = await p.evaluate((k) => { const t = localStorage.getItem(k).slice(0, 90); localStorage.setItem(k, t); return t; }, KEY); await p.reload(); await p.click('#h-create'); await p.waitForSelector('#h-go-studio');
    log(await get(DAMAGED) === cut && await get(DAMAGED + '-2') === cut2, 'ITS-3: a second damaged save gets its own copy; the first is not replaced');
    // no room for the copy: Start is refused, the damaged save stays; after downloading it, Start works
    await p.evaluate((k) => localStorage.setItem(k, '{"format":"ITS-HARNESS-SAVE","rev":7,"da'), KEY); await p.reload(); await p.waitForSelector('#h-unreadable'); await p.evaluate(() => { globalThis.__itsTest.failWrites = 1; });
    await p.click('#h-create'); await p.waitForSelector('.h-dialog'); log(/no room to keep a copy/.test(await p.textContent('.h-dialog')) && /"rev":7,"da$/.test(await get(KEY)), 'ITS-3: with no room for the copy, Start is refused and the damaged save is untouched');
    await p.click('.h-dialog .btn.primary'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#h-take-unreadable')]); log(require('fs').readFileSync(await dl.path(), 'utf8') === await get(KEY), 'ITS-3: the damaged save can be downloaded exactly');
    await p.click('#h-create'); await p.waitForSelector('#h-go-studio'); log(JSON.parse(await get(KEY)).rev === 1, 'ITS-3: after the download, Start works');
    // an earlier good save is offered, and a restore over a damaged save never puts the damage in the recovery slot
    await p.evaluate(([k, v]) => { localStorage.setItem(v, localStorage.getItem(k)); localStorage.setItem(k, 'junk'); }, [KEY, PREV]); const good = await get(PREV); await p.reload(); await p.waitForSelector('#h-recover');
    await p.click('#h-recover'); await p.waitForSelector('#h-go-studio'); log(await get(PREV) === good && JSON.parse(await get(KEY)).data.character.name === JSON.parse(good).data.character.name, 'ITS-3: the earlier good save is offered and recovered; the recovery copy stays readable');
    log(p.errors.length === 0, 'ITS-3: no page errors ' + p.errors.join(' | ')); await c.close();
  });
  await run('ITS-4', async () => {
    const [c, p] = await open(); await start(p); await go(p, 'freemix'); await p.click('#its-free-band'); await p.fill('#its-free-title', 'Not stored yet'); await p.evaluate(() => { globalThis.__itsTest.failWrites = 99; }); await p.click('#its-free-save'); await p.waitForFunction(() => /Not saved/.test(document.querySelector('.its-free .its-feedback').textContent));
    await p.evaluate(() => RC.studio.host.exitToMap()); await p.waitForSelector('#h-backup'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#h-backup')]);
    const titles = await p.evaluate((t) => { const r = RC.harness.readBackup(t); return r.ok ? r.data.venues.studio.sessions.map((s) => s.title) : r.error; }, require('fs').readFileSync(await dl.path(), 'utf8'));
    log(titles.includes('Not stored yet'), 'ITS-4: a backup made after a refused save contains the unsaved mix (' + titles + ')'); log((await stored(p)).length === 0, 'ITS-4: making the backup does not touch storage'); await c.close();
  });
  await run('ITS-5', async () => {
    const [c, p] = await open(); await start(p); await go(p, 'console8'); await p.fill('#its-c8-title', 'Console one'); await p.click('#its-c8-save'); await saved(p); await go(p, 'lounge');
    const row = p.locator('.its-libitem[data-session]').first(), text = await row.innerText(); log(!/undefined/.test(text) && /console session/.test(text), 'ITS-5: the console row in the Lounge is labelled (' + text.replace(/\s+/g, ' ').slice(0, 60) + ')');
    const names = await row.locator('button').allInnerTexts(); for (const n of names) if (!/Remove/.test(n)) { if (!(await row.count())) await go(p, 'lounge'); await row.getByRole('button', { name: n, exact: true }).click(); await p.waitForTimeout(150); }
    log(p.errors.length === 0, 'ITS-5: every button on that row works with no page error ' + p.errors.join(' | ')); log(await p.locator('#its-c8-title').count() === 1 && await p.inputValue('#its-c8-title') === 'Console one', 'ITS-5: “Open in the console” opens that session'); await c.close();
  });
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
