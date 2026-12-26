'use strict';
// One build, one name: the version on the home screen and the offline cache must agree, or a returning player can keep old
// files under a new number. Every file the page loads must also be kept offline. No browser. Run: node tests/identity.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const version = /S\.VERSION = '([^']+)'/.exec(read('studio/00-studio-core.js'))[1];
const worker = read('sw.js');
const cache = /const CACHE = '([^']+)'/.exec(worker)[1];
const stampMod = require('../tools/stamp-sw.js');
const stampMatch = /^(.*)-([0-9a-f]{12})$/.exec(cache);
const kept = new Set([.../const FILES = \[([\s\S]*?)\];/.exec(worker)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const used = [...read('index.html').matchAll(/(?:src|href)="([^"#:?]+)"/g)].map((m) => m[1]);
assert.ok(stampMatch, 'cache name must end in a 12-hex content stamp (run node tools/stamp-sw.js)');
assert.equal(stampMatch[1], 'in-the-studio-' + version);
assert.equal(stampMatch[2], stampMod.computeStamp(stampMod.swFiles(worker)), 'cache stamp must match the precached file contents');
assert.ok(used.includes('harness/harness.js') && used.length > 15);
assert.deepEqual(used.filter((f) => !kept.has(f)), [], 'loaded by the page but not kept offline');
assert.deepEqual([...kept].filter((f) => f !== './' && !fs.existsSync(path.join(root, f))), [], 'kept offline but missing');
console.log(`PASS one identity: ${version}, ${used.length} page files all kept offline`);
