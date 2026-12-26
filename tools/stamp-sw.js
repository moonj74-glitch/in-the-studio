#!/usr/bin/env node
/* Re-stamps sw.js so its cache name carries a content hash of every file the service worker
   precaches. Any edit to a cached asset then changes sw.js itself, which makes the browser
   reinstall the worker and build a fresh cache instead of serving stale files under an unchanged
   cache name forever. Idempotent: re-run after editing any file in FILES.
     node tools/stamp-sw.js            re-stamp in place
     node tools/stamp-sw.js --check    exit 1 if sw.js is not correctly stamped (CI guard) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const APP = path.resolve(__dirname, '..');
const SW = path.join(APP, 'sw.js');
const STAMP_LEN = 12;

function swFiles(swText) {
  const m = swText.match(/const FILES = \[([\s\S]*?)\];/);
  if (!m) throw new Error('FILES array not found in sw.js');
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

/* Canonical bytes for a FILES entry, independent of checkout line endings:
   - './' is the app-shell alias: the HTTP ./ request serves index.html, so hash index.html's bytes
     (never the directory listing, which would include .git/tools/tests and other artifacts).
   - Text files are canonicalized CRLF -> LF at the byte level (a Windows core.autocrlf=true
     checkout must produce the same stamp as an LF checkout; deployment serves the repo's LF bytes).
   - Binary files (NUL byte in the first 8000, git's heuristic) are hashed raw, byte for byte. */
function isBinary(buf) { return buf.subarray(0, 8000).includes(0); }
function stripCR(buf) {
  const out = new Uint8Array(buf.length);
  let n = 0;
  for (let i = 0; i < buf.length; i++) if (!(buf[i] === 13 && i + 1 < buf.length && buf[i + 1] === 10)) out[n++] = buf[i];
  return Buffer.from(out.subarray(0, n));
}
function canonicalize(bytes) { return isBinary(bytes) ? bytes : stripCR(bytes); }
function rawEntry(rel) {
  if (rel === './' || rel === '.') rel = 'index.html';
  const p = path.join(APP, rel);
  if (fs.statSync(p).isDirectory()) return Buffer.from('dir:' + fs.readdirSync(p).sort().join(','));
  return fs.readFileSync(p);
}

/* Deterministic stamp over the canonical content of every precached file. Pass a virtual
   read(rel) instead of disk (used by tests); its bytes are canonicalized the same way. */
function computeStamp(files, read) {
  const readFn = read || rawEntry;
  const lines = files.slice().sort().map((rel) => {
    const bytes = canonicalize(readFn(rel));
    return rel + '\n' + crypto.createHash('sha256').update(bytes).digest('hex') + '\n';
  });
  return crypto.createHash('sha256').update(lines.join('')).digest('hex').slice(0, STAMP_LEN);
}

function cachePrefix(cacheName) {
  return cacheName.replace(/-[0-9a-f]{12}$/, '');
}

function stampSw(swText, stamp) {
  const m = swText.match(/^const CACHE = '([^']+)';$/m);
  if (!m) throw new Error('CACHE line not found in sw.js');
  const prefix = cachePrefix(m[1]);
  return swText.replace(/^const CACHE = '[^']+';$/m, `const CACHE = '${prefix}-${stamp}';`);
}

function main() {
  const swText = fs.readFileSync(SW, 'utf8');
  const files = swFiles(swText);
  if (files.includes('sw.js')) throw new Error('sw.js must not list itself in FILES (stamp would be circular)');
  const stamp = computeStamp(files);
  const stamped = stampSw(swText, stamp);
  if (process.argv.includes('--check')) {
    if (stamped === swText) { console.log('sw.js correctly stamped ' + stamp); return 0; }
    console.error('sw.js is NOT correctly stamped (expected stamp ' + stamp + '); run node tools/stamp-sw.js');
    return 1;
  }
  if (stamped !== swText) fs.writeFileSync(SW, stamped);
  console.log('stamped sw.js cache with content stamp ' + stamp + (stamped === swText ? ' (unchanged)' : ' (updated)'));
  return 0;
}

if (require.main === module) process.exit(main());
module.exports = { swFiles, rawEntry, canonicalize, isBinary, stripCR, computeStamp, cachePrefix, stampSw, SW, APP, STAMP_LEN };
