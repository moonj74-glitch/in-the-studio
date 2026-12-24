// What the keyboard reaches is never left under the bar that stays on top. Made-up player only; Chromium, not a real phone.
//   node tests/top-bar.js [folder]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/opt/npm-tools/node_modules/playwright'); } })();
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const PAGES = [['the lobby', 'index.html', ["document.querySelector('#h-create').click()", "document.querySelector('#h-go-studio').click()"]]];   // [name, page, what to run to get there]
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((k) => srv.listen(0, '127.0.0.1', k)); const b = await chromium.launch(); let fails = 0, checks = 0; const errs = [];
  const check = (n, ok, x) => { checks++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`); };
  for (const [w, h] of [[1000, 620], [390, 700]]) for (const [name, page, steps] of PAGES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/${page}`); await p.waitForTimeout(1200); for (const s of steps) { await p.evaluate(s); await p.waitForTimeout(700); }
    // from the bottom of the page back to the top, one Shift+Tab at a time
    await p.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); const f = [...document.querySelectorAll('button,input,a,select,textarea,[tabindex="0"]')].filter((e) => e.offsetParent && !e.disabled); f[f.length - 1].focus(); });
    const under = []; let stops = 0;
    for (let i = 0; i < 150; i++) {
      await p.keyboard.press('Shift+Tab');
      const o = await p.evaluate((bar) => { const e = document.activeElement, t = document.querySelector(bar); if (!e || e === document.body || t.contains(e)) return null; const r = e.getBoundingClientRect(), k = t.getBoundingClientRect(), stays = getComputedStyle(t).position === 'sticky';
        return { name: (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30), under: stays && r.height > 0 && r.top < k.bottom - 2 && r.height < innerHeight - k.bottom }; }, '.its-top');
      if (!o) break; stops++; if (o.under) under.push(o.name);
    }
    check(`${w} x ${h}, ${name}: nothing the keyboard reaches is under the top bar`, stops > 1 && !under.length, `(${stops} stops${under.length ? ', ' + under.length + ' under it: ' + under.slice(0, 3).join(' | ') : ''})`);
    await ctx.close();
  }
  check('no page errors', !errs.length, errs.join(' | ')); await b.close(); srv.close(); console.log(fails ? `${fails} of ${checks} FAILED` : `ALL ${checks} PASS`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
