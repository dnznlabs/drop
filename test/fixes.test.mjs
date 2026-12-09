/* The front-end findings m03-t05 fixed, one test each (audits/2026-12-08/frontend/AUDIT.md, SECURITY.md
   § Front end — disposition). Each was run against the page at 8dd1aaa and failed there.

   The page's code is lifted out of app/src/index.html and run against stubs, as the other page tests
   do. A helper this change added is lifted with `opt`, which answers '' where it is missing, so the
   test fails on its assertion against the old page rather than on the lift. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from '../app/src/eth.js';
import Model from '../app/src/model.js';

globalThis.Eth = Eth;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = readFileSync(join(root, 'app/src/index.html'), 'utf8');
const WIDGET = readFileSync(join(root, 'app/src/widget.js'), 'utf8');

const block = (anchor, end = '\n}\n') => {
  const at = PAGE.indexOf(anchor);
  assert.ok(at >= 0, `app/src/index.html no longer declares \`${anchor}\` — this test lifts it`);
  return PAGE.slice(at, PAGE.indexOf(end, at) + end.length);
};
const opt = (anchor, end = '\n') => {
  const at = PAGE.indexOf(anchor);
  return at < 0 ? '' : PAGE.slice(at, PAGE.indexOf(end, at) + end.length);
};
const line = anchor => block(anchor, '\n');
/* Every helper m03-t05 added beside `same`, in one region. */
const HELPERS = (() => {
  const at = PAGE.indexOf('const isWord =');
  return at < 0 ? '' : PAGE.slice(at, PAGE.indexOf('\n', PAGE.indexOf('const unbidi =', at)) + 1);
})();
const ESC = line('const esc = s =>') + line('const isAddr = v =>') + line('const same = (a, b) =>');

const A1 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const IMPL = '0xdDd2cEA11AB2d36bbc43aF1493F03532AE810D18';
const FACTORY = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const CLONE = '0x5f5f365f5f37365f73' + IMPL.slice(2).toLowerCase() + '5af43d5f5f3e6029573d5ffd5b3d5ff3';
const ZERO = '0x' + '0'.repeat(40);

/** `loadDrop` against a chain that answers `code` at the drop and `dec` (or a throw) for decimals. */
function loadDropWith({ code = CLONE, token = ZERO, dec = 6n } = {}) {
  const src = `${ESC}${HELPERS}
    const CFG = { factory: '${FACTORY}', impl: '${IMPL}' };
    const ZERO = '${ZERO}', PAGE = 50;
    const short = a => a;
    const pageRead = () => ({ request: async () => CODE });
    const call = async (to, sig) => {
      if (sig === 'decimals()') { if (DEC instanceof Error) throw DEC; return [DEC]; }
      if (sig === 'symbol()') return ['TKN'];
      if (sig === 'pendingOwner()') return [ZERO];
      return [{}];
    };
    const asSnap = () => ({ token: TOKEN, owner: ZERO });
    const asEntry = e => e;
    const Wallet = { acc: () => null };
    ${block('async function loadDrop(addr, at = \'latest\') {')}
    return loadDrop;`;
  return new Function('Eth', 'Model', 'CODE', 'TOKEN', 'DEC', src)(Eth, Model, code, token, dec)('0x' + 'd'.repeat(40));
}

test("R-01: code that is not this factory's clone is foreign, and a missing word is no address", async () => {
  // Arrange
  const one = CLONE.slice(0, -1) + (CLONE.endsWith('3') ? '4' : '3');
  // Act / Assert
  assert.equal((await loadDropWith({ code: one })).foreign, true, 'a one-digit-changed clone was read as a drop');
  assert.equal((await loadDropWith({ code: '0x6080' })).foreign, true, 'arbitrary code was read as a drop');
  assert.equal((await loadDropWith({ code: CLONE.toUpperCase().replace('0X', '0x') })).foreign, undefined, 'case is not identity');
  assert.equal((await loadDropWith({ code: '0x' })).missing, true);
  assert.throws(() => Eth.dec(['address'], '0x'), /ends before/, '0x decoded to the zero address');
});

test('R-02: a malformed address or hash reaches no attribute or URL, and cp escapes', () => {
  // Arrange
  const { ext, cp } = new Function('Eth', `${ESC}${HELPERS}
    const NAMED = new Map(), EXPLORER = { 1: 'https://x.test' }, CFG = { chainId: '1' }, COPY = '';
    ${block('const ext = (kind, v, text) => {', '\n};\n')}
    ${line('const cp = v =>')}
    return { ext, cp };`)(Eth);
  const evil = '0x" onmouseover="alert(1)';
  // Act
  const a = ext('address', evil, 'x'), t = ext('tx', 'javascript:alert(1)', 'tx'), c = cp(evil);
  // Assert
  assert.ok(!a.includes('href') && !a.includes('" onmouseover'), a);
  assert.ok(!t.includes('href'), t);
  assert.ok(!c.includes('" onmouseover'), c);
  assert.match(ext('address', A1, 'x'), /href="https:\/\/x\.test\/address\/0xf39F/);
});

/** `load()` against a factory answering `code` and `impl`. */
function loadWith({ code, impl }) {
  const S = {};
  const load = new Function('Eth', 'Model', 'S', `${ESC}${HELPERS}
    const CFG = { chainId: '31337', factory: '${FACTORY}', impl: '${IMPL}', featuredSalt: '0x${'0'.repeat(63)}1' };
    const ZERO = '${ZERO}', short = a => a, cname = id => 'chain ' + id;
    const pageRead = () => ({ request: async ({ method }) => method === 'eth_getCode' ? CODE
      : { gasLimit: '0x1c9c380', timestamp: '0x1' } });
    const call = async (to, sig) => sig === 'implementation()' ? [IMPL_SAID] : ['0x' + '00'.repeat(19) + '01'];
    let CODE = ${JSON.stringify(code)}, IMPL_SAID = ${JSON.stringify(impl)};
    ${block('async function load() {')}
    return load;`)(Eth, Model, S);
  return { load, S };
}

test("R-04: a factory with no code, or another implementation, is refused at boot", async () => {
  await assert.rejects(loadWith({ code: '0x', impl: IMPL }).load(), /not this build's DropFactory/);
  await assert.rejects(loadWith({ code: '0x60', impl: ZERO }).load(), /not this build's DropFactory/);
  const ok = loadWith({ code: '0x60', impl: IMPL });
  await ok.load();
  assert.equal(ok.S.loaded, true);
});

test('R-05: the address is computed from the factory and the implementation, and the receipt names the drop', () => {
  // Arrange: the vector is `cast compute-address` over the factory's init code for IMPL.
  const { predictLocal, createdIn } = new Function('Eth', 'Model', `${ESC}${HELPERS}
    const CFG = { factory: '${FACTORY}', impl: '${IMPL}' }, ZERO = '${ZERO}';
    const topic = sig => '0x' + Eth.keccak(Eth.utf8(sig));
    const topicAddr = t => Eth.checksum('0x' + String(t).slice(26));
    const CREATED = 'Created(address,address,address)';
    return { predictLocal, createdIn };`)(Eth, Model);
  const drop = '0x' + '00'.repeat(12) + '56ab8b4201be84730ece144dbfc104ce26325803';
  const receipt = { logs: [
    { address: '0x' + '1'.repeat(40), topics: ['0x' + Eth.keccak(Eth.utf8('Created(address,address,address)')), '0x' + '00'.repeat(12) + '1'.repeat(40)] },
    { address: FACTORY.toLowerCase(), topics: ['0x' + Eth.keccak(Eth.utf8('Created(address,address,address)')), drop] },
  ] };
  // Act / Assert
  assert.equal(predictLocal(Model.salt(A1, 1)), '0x56Ab8B4201be84730eCE144dbFc104cE26325803');
  assert.equal(createdIn(receipt), '0x56Ab8B4201be84730eCE144dbFc104cE26325803', 'another contract\'s Created log was taken');
});

test('R-06: a mixed-case address whose checksum fails is refused by every paste', () => {
  // Arrange
  const typo = A1.slice(0, -1) + '7';
  const row = { allocated: 1n, claimed: 0n, revokedAt: 0n };
  // Act
  const add = Model.parseRows(`${typo} 1`, 18, new Set(), 10n ** 20n);
  const set = Model.parseSet(`${typo} 1`, 18, () => row, 10n ** 20n);
  const rev = Model.parseRevoke(`${typo}`, () => row);
  // Assert
  for (const r of [add, set, rev]) assert.match(String(r.rows[0].bad), /checksum/);
  assert.equal(Model.parseRows(`${A1.toLowerCase()} 1`, 18, new Set(), 10n ** 20n).ok, true, 'one case carries no checksum');
});

test('R-07: a batch refuses to send once the paste has changed since it was checked', () => {
  // Arrange
  const ED = { text: 'a', stext: '', rtext: '' };
  const fresh = new Function('ED', `${opt('const fresh = (key, f) =>')}return typeof fresh === 'function' ? fresh : null;`)(ED);
  assert.ok(fresh, 'the page has no fresh()');
  const send = fresh('text', () => 'the parse of a');
  // Act / Assert
  assert.equal(send(), 'the parse of a');
  ED.text = 'b';
  assert.throws(send, /paste changed/);
  for (const k of ['text', 'stext', 'rtext']) assert.ok(PAGE.includes(`batches: fresh('${k}'`), `the ${k} editor sends without the check`);
});

test("R-08: the mine scan refuses a wallet on another chain", async () => {
  // Arrange
  let scanned = 0;
  const minedrops = new Function(`
    const walletOn = async () => false, cname = id => 'chain ' + id;
    const CFG = { chainId: '1', factory: '0xf', factoryBlock: '0x0' }, S = { mineBlocks: {} };
    const Wallet = { acc: () => '0xa', provider: () => ({}) };
    const topic = () => '0x', word = a => a, CREATED = '', topicAddr = a => a;
    const logs = async () => { SCANNED(); return { logs: [], partial: null }; };
    ${block('async function minedrops() {')}
    return minedrops;`.replace('SCANNED()', 'globalThis.__scanned()'));
  globalThis.__scanned = () => { scanned++; };
  // Act / Assert
  await assert.rejects(minedrops()(), /not on chain 1/);
  assert.equal(scanned, 0, "another chain's Created logs were read as this one's");
  delete globalThis.__scanned;
});

/** A copy of app/ under a temporary root, with `logs` as `broadcast/<script>/31337/run-latest.json`. */
function build(args, logs = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'drop-fix-'));
  try {
    cpSync(join(root, 'app'), join(dir, 'app'), { recursive: true, filter: p => !p.includes(join('app', 'dist')) && !p.includes(join('app', 'chain')) });
    for (const [script, log] of Object.entries(logs)) {
      mkdirSync(join(dir, 'broadcast', script, '31337'), { recursive: true });
      writeFileSync(join(dir, 'broadcast', script, '31337', 'run-latest.json'), JSON.stringify(log));
    }
    return spawnSync(process.execPath, [join(dir, 'app/build.mjs'), '--chain', '31337', ...args.flatMap(a => ['--set', a])], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const SETS = { APP: A1, DROPFACTORY: FACTORY, DROP: IMPL, DROPFACTORY_BLOCK: '0x1', FEATURED_SALT: '0x' + '1'.repeat(64), STRICT_SALT: '0x' + '2'.repeat(64), COMMIT: 'abcdef0' };
const sets = over => Object.entries({ ...SETS, ...over }).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`);
const created = (address, block) => ({
  transactions: [{ transactionType: 'CREATE', contractName: 'DropFactory', contractAddress: address, hash: '0x' + block }],
  receipts: [{ transactionHash: '0x' + block, blockNumber: '0x' + block }],
});

test('R-09: a contract two broadcast logs create is refused, not paired last-wins', () => {
  const r = build(sets({ DROPFACTORY: null, DROPFACTORY_BLOCK: null }), {
    'A.s.sol': created('0x' + 'a'.repeat(40), 5), 'B.s.sol': created('0x' + 'b'.repeat(40), 9),
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /DROPFACTORY is created by both/);
});

test('R-11: a substituted value that is not its shape is refused', () => {
  const ok = build(sets({}));
  assert.equal(ok.status, 0, ok.stderr);
  for (const bad of [{ COMMIT: "abc'+alert(1)+'" }, { APP: '0x1' }, { FEATURED_SALT: '0x01' }]) {
    const r = build(sets(bad));
    assert.equal(r.status, 1, `${JSON.stringify(bad)} was built: ${r.stdout}`);
    assert.match(r.stderr, /is not the shape/);
  }
});

test('R-13: a dynamic length longer than the data is refused, not zero-filled', () => {
  const data = '0x' + (32).toString(16).padStart(64, '0') + (1000).toString(16).padStart(64, '0');
  assert.throws(() => Eth.dec(['uint256[]'], data), /exceeds the data/);
  assert.throws(() => Eth.dec(['string'], data), /runs past|exceeds|ends before/);
});

test('R-16: the salt number is read exactly and bounded to 96 bits', () => {
  assert.equal(Model.salt(A1, '9007199254740993').slice(-24), '000000000020000000000001');
  assert.throws(() => Model.salt(A1, 2n ** 96n));
  assert.throws(() => Model.salt(A1, 0));
  assert.equal(Model.salt(A1, 2n ** 96n - 1n).length, 66);
});

test('R-17: a resolved name is written without its bidi controls', async () => {
  // Arrange
  const node = { dataset: { addr: A1 }, textContent: '' };
  const nameSweep = new Function(`${opt('const unbidi =')}
    const nameChain = () => true, NAMED = new Map();
    const resolveName = async () => 'gro\\u202Eexe.eth';
    const document = { querySelectorAll: () => [NODE] };
    ${block('async function nameSweep() {')}
    return nameSweep;`.replace('NODE', 'globalThis.__node'));
  globalThis.__node = node;
  // Act
  await nameSweep()();
  delete globalThis.__node;
  // Assert
  assert.equal(node.textContent, 'groexe.eth');
});

test('R-18: a token whose decimals() did not answer, or answered past 77, prints raw', async () => {
  const T = '0x' + '7'.repeat(40);
  assert.equal((await loadDropWith({ token: T, dec: new Error('no') })).unit.decimals, null);
  assert.equal((await loadDropWith({ token: T, dec: 300n })).unit.decimals, null);
  assert.equal((await loadDropWith({ token: T, dec: 6n })).unit.decimals, 6);
  assert.equal(Model.amount(1500n, { token: T, symbol: 'TKN', decimals: null }), '1,500 base units');
});

test('R-19: a batch cap below one is refused, never looped on', () => {
  assert.throws(() => Model.chunk([1], NaN), /batch size/);
  assert.throws(() => Model.chunk([1], 0), /batch size/);
  assert.deepEqual(Model.chunk([1, 2, 3], 2), [[1, 2], [3]]);
});

test("R-20: the widget's data-rpc is asked its chain, and another chain is refused", async () => {
  // Arrange
  const body = WIDGET.slice(WIDGET.indexOf('(function () {') + 14, WIDGET.lastIndexOf('})();'));
  const doc = { readyState: 'complete', currentScript: null, head: { appendChild() {} }, getElementById: () => null, createElement: () => ({}), querySelectorAll: () => [], addEventListener() {} };
  const asked = [];
  const fetch = async (_, o) => { const m = JSON.parse(o.body).method; asked.push(m); return { json: async () => ({ result: m === 'eth_chainId' ? '0x1' : '0x' }) }; };
  const provider = new Function('window', 'document', 'fetch', `${body}\nreturn provider;`)({}, doc, fetch);
  // Act / Assert
  await assert.rejects(provider('31337', 'https://rpc.test'), /data-rpc is on ethereum|data-rpc is on/);
  assert.deepEqual(asked, ['eth_chainId']);
  const p = await provider('1', 'https://rpc.test');
  assert.equal(await p.call('0x' + '1'.repeat(40), '0x'), '0x');
});

test('R-21: a row revoked or claimed twice shows its latest log', () => {
  const S = { acts: [{ kind: 'revoked', who: A1, amount: 1n }, { kind: 'revoked', who: A1, amount: 2n }] };
  const logFor = new Function('S', `${line('const logFor =')}return logFor;`)(S);
  assert.equal(logFor('revoked', A1).amount, 2n);
});

test('R-22: a third field on a line, a thousands separator most often, is refused', () => {
  const r = Model.parseRows(`${A1} 1,000`, 18, new Set(), 10n ** 30n);
  assert.match(String(r.rows[0].bad), /thousands separator/);
  assert.equal(r.ok, false);
  assert.equal(Model.parseRows(`${A1} 1000,`, 18, new Set(), 10n ** 30n).ok, true, 'a trailing separator is not a field');
  assert.equal(Model.parseRevoke(`${A1} anything`, () => ({ allocated: 1n, claimed: 0n, revokedAt: 0n })).ok, true, "revoke ignores what follows, as its help says");
});

test("FE-1: a log topic that is not an address throws, and wctl's attributes escape", () => {
  // Arrange
  const { topicAddr, wctl } = new Function('Eth', `${ESC}
    ${block('const topicAddr = t => {', '\n};\n')}
    const WRITES = new Map(), Wallet = {}; let VIEW = 'owner';
    ${block('function wctl(key, label, w) {')}
    return { topicAddr, wctl };`)(Eth);
  const evil = '0x' + '0'.repeat(24) + '"><img src=x onerror=alert(1)>';
  // Act
  const b = wctl('opoff-" onfocus="x', 'remove " onfocus="x', { icon: '<svg></svg>' });
  // Assert
  assert.throws(() => topicAddr(evil), /malformed log topic/);
  assert.throws(() => topicAddr('0x' + '1'.repeat(24) + A1.slice(2)), /malformed log topic/);
  assert.equal(topicAddr('0x' + '0'.repeat(24) + A1.slice(2).toLowerCase()), A1);
  assert.ok(!b.includes('" onfocus'), b);
});
