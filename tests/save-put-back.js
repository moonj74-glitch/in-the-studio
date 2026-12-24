// After a save that storage did not keep: is the earlier one really back, and does the game say what is true?
// Made-up player only; Chromium, not a real phone.   node tests/save-put-back.js [folder]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/opt/npm-tools/node_modules/playwright'); } })();
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0, checks = 0; const check = (n, ok, x) => { checks++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${!ok && x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : ''}`); };
(async () => {
  await new Promise((k) => srv.listen(0, '127.0.0.1', k)); const b = await chromium.launch(), errs = [];
  // each case on its own page: `how` decides what storage does with the writes to the save's place, one after the other
  const run = async (profile, first, how) => {
    const ctx = await b.newContext({ serviceWorkers: 'block' }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?profile=${profile}`); await p.waitForTimeout(900);
    if (!first) { await p.click('#h-create'); await p.waitForTimeout(300); }
    const out = await p.evaluate(([profile, first, how]) => {
      const KEY = 'itsh:' + profile + ':save', H = RC.harness, before = localStorage.getItem(KEY);
      const data = before ? JSON.parse(JSON.stringify(JSON.parse(before).data)) : { character: { name: 'Tester' } };
      const set = Storage.prototype.setItem, remove = Storage.prototype.removeItem; let n = 0;
      Storage.prototype.setItem = function (k, v) {
        if (k !== KEY) return set.call(this, k, v);
        const step = how[n++];
        if (step === 'cut') return set.call(this, k, v.slice(0, v.length >> 1));
        if (step === 'refuse') throw new Error('refused');
        if (step === 'other tab') { const e = JSON.parse(v); e.tab = 'another'; e.rev += 5; return set.call(this, k, JSON.stringify(e)); }
        return set.call(this, k, v);
      };
      const r = H.write(data); Storage.prototype.setItem = set; Storage.prototype.removeItem = remove;
      return { before, after: localStorage.getItem(KEY), r };
    }, [profile, first, how]);
    await ctx.close(); return out;
  };
  let o = await run('A1', false, ['cut', 'keep']);
  check('a cut-short save: the earlier save is back, and the message says so', o.before && o.after === o.before && !o.r.ok && /previous save was put back/.test(o.r.reason), o.r);
  o = await run('A2', false, ['cut', 'refuse']);
  check('when the earlier save cannot be put back, the message does not say that it was', !o.r.ok && o.after !== o.before && /could not be put back/.test(o.r.reason) && !/was put back/.test(o.r.reason) && /backup/.test(o.r.reason), o.r);
  o = await run('A3', false, ['cut', 'cut']);
  check('the same when putting it back is itself cut short', !o.r.ok && /could not be put back/.test(o.r.reason) && !/was put back/.test(o.r.reason), o.r);
  o = await run('A4', true, ['cut']);
  check('a first save that is cut short leaves no broken save behind, and nothing is said to be put back', o.before === null && o.after === null && !o.r.ok && !/put back/.test(o.r.reason), o);
  o = await run('A5', false, ['other tab']);
  check('newer progress another tab saved in between is left alone', !o.r.ok && o.r.stale === true && /"tab":"another"/.test(o.after || ''), o.r);
  check('no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(fails ? `${fails} of ${checks} FAILED` : `ALL ${checks} PASS`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
