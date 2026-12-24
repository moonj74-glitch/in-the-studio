/* F6: screenshot harnesses must never default to an "undefined" or repo-root
   output directory, and must ensure the directory exists. Static + expression
   checks; no browser needed. Run: node tests/test-shots-outdir.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS  ' + name); };

for (const f of ['tests/shots.js', 'tests/layout.js', 'tests/app.js', 'tests/scene.js', 'tests/playthrough.js']) {
  const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  t(f + ' has no bare process.argv[2] OUT and ensures the dir exists', () => {
    assert.ok(!/const OUT = process\.argv\[2\];/.test(src), f + ' still uses bare argv[2]');
    assert.ok(/mkdirSync\(OUT/.test(src), f + ' missing mkdirSync(OUT) guard');
    assert.ok(/mkdtempSync|ITS_OUT/.test(src), f + ' has no safe default');
  });
}

t('evaluating the OUT expression without argv[2] never yields "undefined"', () => {
  const argv = ['node', 'tests/shots.js']; // no argv[2]
  const proc = { argv };
  const OUT = proc.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'its-shots-'));
  assert.notStrictEqual(OUT, undefined);
  assert.ok(!String(OUT).includes('undefined'));
  fs.mkdirSync(OUT, { recursive: true });
  assert.ok(fs.statSync(OUT).isDirectory());
});

t('tracked screenshots/history untouched (no deletes in harness sources)', () => {
  for (const f of ['tests/shots.js', 'tests/layout.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/rmSync|unlinkSync|rmdirSync/.test(src), f + ' deletes files');
  }
});
console.log(n + ' shots-outdir checks passed');
