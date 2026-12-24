// Pure Node checks for the service-worker content stamp: no browser, no network, no real user files.
// Runs the real sw.js in a vm with mocked caches/fetch to prove (a) the defect class (changed asset +
// unchanged sw.js => stale cache forever), (b) the fix (content-stamped cache name => reinstall, old
// cache deleted, fresh asset served), (c) rollback when precache fails. Run: node tests/test-sw-stamp.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');
const stamp = require('../tools/stamp-sw.js');
let count = 0;
function check(name, fn) { fn(); count++; console.log('PASS  ' + name); }
async function asyncCheck(name, fn) { await fn(); count++; console.log('PASS  ' + name); }

const BASE = 'https://its.test/';
function pathOf(u) { let p = new URL(typeof u === 'string' ? u : u.url, BASE).pathname.replace(/^\//, ''); if (p === '' || p === '.' || p === './') return 'index.html'; return p; }
function resolveReq(input, init) { return new Request(new URL(typeof input === 'string' ? input : input.url, BASE).href, init); }

function makeCaches() {
  const stores = new Map();
  let fetchFn = async () => { throw new Error('no fetch bound'); };
  const cacheObj = (name) => {
    const m = stores.get(name);
    return {
      async addAll(reqs) { for (const r of reqs) { const res = await fetchFn(r); if (!res || !res.ok) throw new Error('precache failed: ' + r.url); m.set(pathOf(r), res); } },
      async match(req, opts) { const p = pathOf(req); if (opts && opts.ignoreSearch) { for (const [k, v] of m) if (k.split('?')[0] === p.split('?')[0]) return v.clone(); return undefined; } return m.has(p.split('?')[0]) ? m.get(p.split('?')[0]).clone() : undefined; },
      async put(req, res) { m.set(pathOf(req), res); },
      async keys() { return [...m.keys()].map((k) => resolveReq(k)); },
    };
  };
  return {
    async open(name) { if (!stores.has(name)) stores.set(name, new Map()); return cacheObj(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    _stores: stores,
    _setFetch(fn) { fetchFn = fn; },
  };
}

function makeSW(files, failPaths, sharedCaches) {
  const handlers = {}, state = { skipWaiting: false, claimed: false };
  const sandboxFetch = async (req) => {
    const p = pathOf(req);
    if (failPaths && failPaths.includes(p)) return new Response('server error', { status: 500 });
    if (!(p in files)) throw new Error('network unavailable: ' + p);
    return new Response(files[p], { status: 200 });
  };
  const caches = sharedCaches || makeCaches();
  caches._setFetch(sandboxFetch); // each SW generation binds the fetch of its own deploy
  const sandbox = {
    self: {
      addEventListener: (t, fn) => { handlers[t] = fn; },
      skipWaiting: () => { state.skipWaiting = true; return Promise.resolve(); },
      clients: { claim: () => { state.claimed = true; return Promise.resolve(); } },
    },
    caches,
    fetch: sandboxFetch,
    Request: function (input, init) { return resolveReq(input, init); },
    Response, URL, console, location: { origin: 'https://its.test' },
  };
  vm.createContext(sandbox);
  return { handlers, state, caches, sandbox };
}
function fireEvent() { const ev = { waits: [], waitUntil(p) { this.waits.push(p); }, respondWith(p) { this.resp = p; } }; return ev; }
async function installSW(env, swText) { vm.runInContext(swText, env.sandbox); const ev = fireEvent(); env.handlers.install(ev); await Promise.allSettled(ev.waits); }
async function activateSW(env) { const ev = fireEvent(); env.handlers.activate(ev); await Promise.allSettled(ev.waits); }
async function fetchVia(env, url) {
  const fev = fireEvent(); fev.request = resolveReq(url);
  env.handlers.fetch(fev);
  return fev.resp;
}

const swText = fs.readFileSync(stamp.SW, 'utf8');
const files = stamp.swFiles(swText);
const diskFs = {}; for (const f of files) diskFs[f] = stamp.rawEntry(f);

(async () => {
  check('sw.js does not precache itself (stamp stays acyclic)', () => assert(!files.includes('sw.js')));

  check('sw.js CACHE carries the current content stamp (guard fails if assets change without re-stamping)', () => {
    const m = swText.match(/^const CACHE = '([^']+)-([0-9a-f]{12})';$/m);
    assert(m, 'CACHE must end with -<12 hex stamp>, got: ' + swText.match(/^const CACHE = .*/m)[0]);
    assert.strictEqual(m[2], stamp.computeStamp(files), 'stamp in sw.js must equal hash of FILES contents; run node tools/stamp-sw.js');
    assert.strictEqual(stamp.cachePrefix(m[1] + '-' + m[2]), m[1]);
  });

  check('stamp is sensitive to any asset byte change and idempotent when unchanged', () => {
    const s0 = stamp.computeStamp(files);
    const mutated = Object.assign({}, diskFs); mutated['studio/00-studio-core.js'] = Buffer.concat([diskFs['studio/00-studio-core.js'], Buffer.from('//x')]);
    const s1 = stamp.computeStamp(files, (rel) => mutated[rel]);
    assert.notStrictEqual(s1, s0, 'changed asset must change the stamp');
    assert.strictEqual(stamp.computeStamp(files), s0, 'unchanged files must give the same stamp');
  });

  check("'./' app-shell alias hashes index.html bytes, and extra root files never affect the stamp", () => {
    assert.deepStrictEqual(stamp.rawEntry('./'), fs.readFileSync(path.join(stamp.APP, 'index.html')));
    const s0 = stamp.computeStamp(files);
    const tmp = path.join(stamp.APP, '.stamp-test-extra-' + process.pid + '.tmp');
    fs.writeFileSync(tmp, 'unrelated artifact');
    try { assert.strictEqual(stamp.computeStamp(files), s0, 'an extra file in the app root (e.g. tools/tests/.git artifacts) must not change the stamp'); }
    finally { fs.unlinkSync(tmp); }
  });

  check('CRLF checkout of text files produces the identical stamp (LF canonicalization); binaries stay raw', () => {
    const crlf = {};
    for (const f of files) {
      const b = diskFs[f];
      crlf[f] = stamp.isBinary(b) ? b : Buffer.from(b.toString('latin1').replace(/(?<!\r)\n/g, '\r\n'), 'latin1');
    }
    assert.strictEqual(stamp.computeStamp(files, (rel) => crlf[rel]), stamp.computeStamp(files), 'CRLF text must canonicalize to the LF stamp');
    const binChanged = Object.assign({}, diskFs); binChanged['icon-192.png'] = Buffer.concat([diskFs['icon-192.png'], Buffer.from('\r\n')]);
    assert.notStrictEqual(stamp.computeStamp(files, (rel) => binChanged[rel]), stamp.computeStamp(files), 'binary bytes are hashed raw, never line-ending canonicalized');
    assert.deepStrictEqual(stamp.canonicalize(Buffer.from('a\r\nb\0c')), Buffer.from('a\r\nb\0c'), 'NUL-containing buffer keeps its CRLF');
    assert.deepStrictEqual(stamp.canonicalize(Buffer.from('a\r\nb\n')), Buffer.from('a\nb\n'));
  });

  check('tools/stamp-sw.js --check exits 0 on the stamped file and is idempotent', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'stamp-sw.js'), '--check'], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr);
    const t1 = stamp.stampSw(swText, 'abc123def456');
    assert.strictEqual(stamp.stampSw(t1, 'abc123def456'), t1, 're-stamping must be idempotent');
    assert.ok(stamp.stampSw(t1, '999999999999').match(/^const CACHE = '([^']+)';$/m)[1].endsWith('-999999999999'));
  });

  await asyncCheck('DEFECT CLASS: unchanged sw.js + changed asset => cache-first serves stale bytes forever', async () => {
    const env = makeSW(diskFs);
    await installSW(env, swText);
    const ka = swText.match(/^const CACHE = '([^']+)';$/m)[1];
    assert(env.caches._stores.has(ka) && env.caches._stores.get(ka).has('studio/00-studio-core.js'), 'install must have precached assets into the old cache');
    // New deploy where ONLY an asset changed but sw.js bytes are identical: browser sees same sw.js, no reinstall.
    const res = await fetchVia(env, 'studio/00-studio-core.js');
    assert.strictEqual(await res.text(), diskFs['studio/00-studio-core.js'].toString(), 'with unchanged sw.js the old cache still wins -> stale; this is the defect the stamp fixes');
  });

  await asyncCheck('FIX: content-stamped sw.js reinstalls, activates, deletes old cache, serves fresh bytes', async () => {
    const env = makeSW(diskFs);
    await installSW(env, swText);
    const ka = swText.match(/^const CACHE = '([^']+)';$/m)[1];
    // Deploy build B: one asset changed; sw.js re-stamped => different bytes, different cache name.
    const fsB = Object.assign({}, diskFs); fsB['studio/00-studio-core.js'] = Buffer.from('NEW-CORE-BYTES');
    const swB = stamp.stampSw(swText, stamp.computeStamp(files, (rel) => fsB[rel]));
    assert.notStrictEqual(swB, swText, 'changed asset must change sw.js bytes (triggers SW update)');
    const kb = swB.match(/^const CACHE = '([^']+)';$/m)[1];
    assert.notStrictEqual(kb, ka);
    // Same browser profile: caches persist across the SW update; new worker generation shares them.
    const envB = makeSW(fsB, null, env.caches);
    await installSW(envB, swB);
    await activateSW(envB);
    assert(!env.caches._stores.has(ka), 'old cache must be deleted on activate');
    assert(env.caches._stores.has(kb));
    assert.strictEqual(await (await fetchVia(envB, 'studio/00-studio-core.js')).text(), 'NEW-CORE-BYTES', 'fresh asset served from new cache');
    assert(envB.state.skipWaiting && envB.state.claimed, 'update lifecycle preserved');
  });

  await asyncCheck('ROLLBACK: failed precache never skips waiting; old cache/worker keeps serving', async () => {
    const env = makeSW(diskFs, ['studio/16-console8.js']); // one precache fetch returns 500
    await installSW(env, swText);
    assert.strictEqual(env.state.skipWaiting, false, 'skipWaiting must not run when addAll fails');
    assert.strictEqual(env.state.claimed, false);
    const res = await fetchVia(env, 'studio/00-studio-core.js');
    assert.strictEqual(await res.text(), diskFs['studio/00-studio-core.js'].toString(), 'network fallback still works after failed install');
  });

  console.log('ALL PASSED (' + count + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
