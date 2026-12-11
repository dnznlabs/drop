/* The shipped document's Content-Security-Policy (FE-15, decision 45; `app/csp.mjs`).

   What a node test can hold: the policy is in the bundle that ships and not in a dev one, it comes
   before every script, `script-src` is exactly the built scripts' hashes, and `connect-src` names
   every endpoint the page fetches and nothing local. Whether a browser enforces it through `App`'s
   bootstrap is a browser's to say, and was measured (`SECURITY.md` § The page's
   Content-Security-Policy).

   The build runs on a copy of `app/` in a temporary directory, as test/build.test.mjs's does. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicRpc, scriptBodies } from '../app/csp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETS = {
  APP: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', DROPFACTORY: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  DROP: '0xdDd2cEA11AB2d36bbc43aF1493F03532AE810D18', DROPFACTORY_BLOCK: '0x1', FEATURED_SALT: '0x' + '1'.repeat(64),
  STRICT_SALT: '0x' + '2'.repeat(64), COMMIT: 'abcdef0',
};
const RPC = publicRpc(readFileSync(join(root, 'app/src/index.html'), 'utf8'));

function built(chain, dev = false) {
  const dir = mkdtempSync(join(tmpdir(), 'drop-csp-'));
  try {
    cpSync(join(root, 'app'), join(dir, 'app'), { recursive: true, filter: p => !p.includes(join('app', 'dist')) && !p.includes(join('app', 'chain')) });
    const args = ['--chain', chain, ...(dev ? ['--dev'] : []), ...Object.entries(SETS).flatMap(([k, v]) => ['--set', `${k}=${v}`])];
    const r = spawnSync(process.execPath, [join(dir, 'app/build.mjs'), ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(join(dir, 'app/dist/index.html'), 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const directives = html => {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  return m && Object.fromEntries(m[1].split(';').map(d => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
};

test('the shipped bundle carries its policy ahead of every script, and a dev bundle none', () => {
  // Arrange / Act
  const html = built('11155111'), dev = built('31337', true);
  // Assert
  const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
  assert.match(head, /^<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy"/);
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script>'));
  assert.equal(directives(dev), null, 'a dev bundle, whose ?rpc= reaches any URL, carries a policy');
});

test('script-src is exactly the hash of each built script, with no unsafe source', () => {
  // Arrange
  const html = built('11155111'), csp = directives(html);
  const want = scriptBodies(html).map(s => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`);
  // Assert
  assert.ok(want.length >= 4, `only ${want.length} scripts found`);
  assert.deepEqual([...csp['script-src']].sort(), [...new Set(want)].sort());
  assert.deepEqual(csp['default-src'], ["'none'"]);
  for (const [k, v] of Object.entries(csp)) {
    assert.ok(!v.includes("'unsafe-eval'"), `${k} allows eval`);
    if (k !== 'style-src') assert.ok(!v.includes("'unsafe-inline'"), `${k} allows inline`);
  }
  assert.deepEqual(csp['base-uri'], ["'none'"]);
  assert.deepEqual(csp['form-action'], ["'none'"]);
});

test("connect-src is this chain's endpoint and every public one liveCheck asks, and no loopback on a public chain", () => {
  // Arrange
  const pub = Object.values(RPC).filter(u => u.startsWith('https:')).map(u => new URL(u).origin);
  // Act
  const sepolia = directives(built('11155111'))['connect-src'], anvil = directives(built('31337'))['connect-src'];
  // Assert
  assert.deepEqual([...sepolia].sort(), [...new Set(pub)].sort());
  assert.ok(sepolia.includes(new URL(RPC[11155111]).origin));
  assert.ok(!sepolia.some(o => /127\.0\.0\.1|localhost/.test(o)), sepolia.join(' '));
  assert.ok(anvil.includes('http://127.0.0.1:8545'), 'the dev chain cannot read its own endpoint');
  assert.ok(!anvil.includes('http://127.0.0.1:8546'), "another dev chain's endpoint is named");
});

/* Criterion 7: one sentence, stated in SECURITY.md § What a visitor is promised and repeated in
   README.md and #/docs where they give the page's address. Compared as text: markup, backticks and
   the docs' link around "the contract" are not the sentence. */
test("the visitor's sentence is the same in SECURITY.md, README.md and #/docs", () => {
  // Arrange
  const read = p => readFileSync(join(root, p), 'utf8');
  const plain = s => s.replace(/\$\{ext\('address', CFG\.app, '([^']+)'\)\}/g, '$1').replace(/<[^>]+>|`|^> /gm, '').replace(/\s+/g, ' ');
  const sec = read('SECURITY.md'), quote = sec.slice(sec.indexOf('### What a visitor is promised'));
  const m = plain(quote.slice(quote.indexOf('\n> '), quote.indexOf('\n\n', quote.indexOf('\n> ')))).match(/The gateway you open[^]*?reads the chain through\./);
  // Act / Assert
  assert.ok(m, 'SECURITY.md quotes no sentence under § What a visitor is promised');
  assert.ok(plain(read('README.md')).includes(m[0]), "README.md's sentence differs from SECURITY.md's");
  const docs = read('app/src/index.html');
  assert.ok(plain(docs).includes(m[0]), "#/docs' sentence differs from SECURITY.md's");
  for (const doc of [read('README.md'), docs]) assert.match(doc, /drop\.dnzn\.dev\//, 'the sentence is not beside the address');
});
