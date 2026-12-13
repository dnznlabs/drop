/* The model, under node, with no DOM and no provider. Every case here is arranged from values the
   contract would answer — a snapshot's named fields and an `Entry`'s three numbers — so a failure
   is the model's and never a fixture's.

   Ported from dnznlabs/rake `main` at bce6b0f: the shape, Arrange-Act-Assert, and the
   export-enumeration test that keeps the inlined surface honest.

   `Eth` is ambient for `app/src/model.js`, exactly as it is for index.html's own script: the build
   inlines eth.js ahead of it. Nothing in the model reads `Eth` at module scope, so putting it on
   `globalThis` after the import is enough, and the one test that needs it is the decode below. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from '../app/src/eth.js';
import Model from '../app/src/model.js';

globalThis.Eth = Eth;

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '../app/src/model.js'), 'utf8');

/* The same guard abi.test.mjs uses: a fixture that is missing, empty or not hex would make the
   decode below pass vacuously. */
function fixture(name) {
  const hex = readFileSync(join(here, 'fixtures/abi', `${name}.hex`), 'utf8').trim();
  assert.match(hex, /^0x[0-9a-f]+$/, `${name}.hex is not lowercase hex — regenerate it`);
  return hex;
}

const A1 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const A2 = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const ETH = 10n ** 18n;

/* A snapshot as index.html names it, with only the fields the model reads. The defaults are a
   solvent drop with no deadline, so each case below changes exactly the one thing it is about. */
const snap = (over = {}) => ({ deadline: 0n, strict: false, balance: ETH, unclaimed: 0n, claimed: 0n, count: 0n, page: [], ...over });
const entry = (allocated, claimed, revokedAt = 0n) => ({ allocated, claimed, revokedAt });
const DEV = { token: A2, symbol: 'DEV', decimals: 18 };

test('the module exports exactly the functions this file imports', () => {
  const exported = Object.keys(Model).filter(k => typeof Model[k] === 'function').sort();
  assert.deepEqual(exported, ['ago', 'amount', 'batchCap', 'chainHref', 'chunk', 'dateToDeadline', 'fitBatch', 'fitFromTwo', 'giveState', 'isOverGas', 'isPruned', 'isThrottle', 'isWrappedRefusal', 'nodeSentence', 'parseRevoke', 'parseRows', 'parseSet', 'pickWallet', 'plainName', 'rakeHref', 'rangeCap', 'revertMessage', 'salt', 'settle', 'solvency', 'storeKey', 'units', 'verdict', 'windows']);
  /* The file declares no other callable: the inlined build has no module boundary, so a stray
     helper would land in index.html's scope under whatever name it was given. */
  const declared = source.split('\n').filter(line => line.includes('function ')).length;
  assert.equal(declared, exported.length);
  /* The two type strings, `GATEWAYS` and `RAKE_CHAINS` are exports too, and the thirty-three are the whole surface. */
  assert.deepEqual(Object.keys(Model).sort(), ['ENTRY_T', 'GATEWAYS', 'RAKE_CHAINS', 'SNAPSHOT_T', 'ago', 'amount', 'batchCap', 'chainHref', 'chunk', 'dateToDeadline', 'fitBatch', 'fitFromTwo', 'giveState', 'isOverGas', 'isPruned', 'isThrottle', 'isWrappedRefusal', 'nodeSentence', 'parseRevoke', 'parseRows', 'parseSet', 'pickWallet', 'plainName', 'rakeHref', 'rangeCap', 'revertMessage', 'salt', 'settle', 'solvency', 'storeKey', 'units', 'verdict', 'windows']);
});

test('SNAPSHOT_T decodes the snapshot.return fixture', () => {
  const [snapshot] = Eth.dec([Model.SNAPSHOT_T], fixture('snapshot.return'));
  const [, , name, , , strict, , , , count, page] = snapshot;
  assert.equal(name, 'featured drop');
  assert.equal(strict, false);
  assert.equal(count, 3n);
  assert.equal(page.length, 3);
  /* `[10]` is an array of 4-arrays, which is the shape index.html names its positions over. */
  assert.equal(page[0].length, 4);
});

test('verdict: disconnected', () => {
  const v = Model.verdict(entry(ETH, 0n), snap(), 1000, null);
  assert.equal(v.k, 'disconnected');
  assert.equal(v.cls, 'dim');
  assert.match(v.text, /connect a wallet/);
});

test('verdict: not listed', () => {
  const v = Model.verdict(entry(0n, 0n), snap(), 1000, A1);
  assert.equal(v.k, 'none');
  assert.equal(v.cls, 'dim');
  assert.match(v.text, /nothing is listed/);
});

test('verdict: claimable', () => {
  const v = Model.verdict(entry(ETH / 2n, 0n), snap(), 1000, A1);
  assert.equal(v.k, 'open');
  assert.equal(v.cls, 'ok');
  assert.equal(v.warn, undefined);
});

test('verdict: claimed', () => {
  const v = Model.verdict(entry(ETH / 4n, ETH / 4n), snap(), 1000, A1);
  assert.equal(v.k, 'claimed');
  /* Ink is the default colour, so the claimed verdict carries no class at all. */
  assert.equal(v.cls, '');
  assert.equal(v.text, 'claimed');
});

test('verdict: revoked', () => {
  const v = Model.verdict(entry(0n, 0n, 1792170040n), snap(), 1000, A1);
  assert.equal(v.k, 'revoked');
  assert.equal(v.cls, 'warn');
  assert.match(v.text, /the owner withdrew/);
});

test('verdict: deadline passed, not strict, still claimable with the sweep warning', () => {
  const v = Model.verdict(entry(ETH / 2n, 0n), snap({ deadline: 1000n, strict: false }), 1001, A1);
  assert.equal(v.k, 'open');
  assert.match(v.warn, /sweep/);
});

test('verdict: deadline passed, strict, expired', () => {
  const over = Model.verdict(entry(ETH / 2n, 0n), snap({ deadline: 1000n, strict: true }), 1001, A1);
  assert.equal(over.k, 'expired');
  assert.equal(over.cls, 'no');
  /* The contract's comparison is strictly greater, so the deadline second itself still pays. */
  const on = Model.verdict(entry(ETH / 2n, 0n), snap({ deadline: 1000n, strict: true }), 1000, A1);
  assert.equal(on.k, 'open');
});

test('verdict: a revoked row on an expired strict drop is revoked, not expired', () => {
  const v = Model.verdict(entry(0n, 0n, 999n), snap({ deadline: 1000n, strict: true }), 1001, A1);
  assert.equal(v.k, 'revoked');
});

/* Criterion 1 asks for every state step 6's table lists, and `short` is one of its eight rows; the
   plan's enumeration of fifteen names stops at the ten above, so this is the sixteenth. */
test('verdict: short, when the drop no longer holds what is due', () => {
  const v = Model.verdict(entry(ETH / 2n, 0n), snap({ balance: ETH / 10n }), 1000, A1);
  assert.equal(v.k, 'short');
  assert.equal(v.cls, 'warn');
  assert.match(v.text, /no longer holds/);
});

test('amount: ETH four decimals, truncated, with the dust floor', () => {
  const cases = [0n, 1n, 10n ** 14n - 1n, 10n ** 14n, 250000000000000000n, 1234567800000000000000n];
  assert.deepEqual(cases.map(w => Model.amount(w, null)), [
    'Ξ0.0000', '< Ξ0.0001', '< Ξ0.0001', 'Ξ0.0001', 'Ξ0.2500', 'Ξ1,234.5678',
  ]);
  /* Truncated, never rounded: a fifth decimal of 9 does not lift the fourth. */
  assert.equal(Model.amount(199999999999999999n, null), 'Ξ0.1999');
  /* A unit naming the zero address is no token. */
  assert.equal(Model.amount(ETH, { token: '0x' + '0'.repeat(40), symbol: 'X', decimals: 18 }), 'Ξ1.0000');
});

test('amount: a token prints the grouped integer and the symbol at its decimals', () => {
  assert.equal(Model.amount(2980n * ETH, DEV), '2,980 DEV');
  assert.equal(Model.amount(ETH / 2n, DEV), '< 1 DEV');
  assert.equal(Model.amount(0n, DEV), '0 DEV');
  /* Its own decimals, not eighteen. */
  assert.equal(Model.amount(2980n * 10n ** 6n, { token: A2, symbol: 'USDC', decimals: 6 }), '2,980 USDC');
});

test('batchCap: 214 at anvil 30,000,000', () => {
  assert.equal(Model.batchCap(30000000), 214);
  assert.equal(Model.batchCap(30000000n), 214);
  /* A limit under the fixed cost buys no entries rather than a negative row count. */
  assert.equal(Model.batchCap(100000), 0);
});

test('batchCap: each verb at its own cost, add by default', () => {
  assert.equal(Model.batchCap(30000000, 'add'), 214);
  assert.equal(Model.batchCap(30000000, 'set'), 459);
  assert.equal(Model.batchCap(30000000, 'revoke'), 469);
  for (const v of ['add', 'set', 'revoke']) assert.equal(Model.batchCap(100000, v), 0, v);
  assert.throws(() => Model.batchCap(30000000, 'claim'), /no cap for claim/);
});

test('batchCap: EIP-7825 less the margin caps the gas above a 30,504,028 block', () => {
  /* Half the block reaches 2²⁴ / 1.1 at 30,504,028, so the cap there is the cap everywhere above it. */
  const at = { add: 218, set: 467, revoke: 477 };
  for (const [v, n] of Object.entries(at)) {
    assert.equal(Model.batchCap(30504028, v), n, v);
    assert.equal(Model.batchCap(60000000, v), n, v);
    assert.equal(Model.batchCap(10n ** 12n, v), n, v);
    assert.ok(Model.batchCap(30504026, v) <= n, v);
  }
  /* Without the ceiling a 60M block would answer 429 adds, a transaction no chain under 7825 takes. */
  assert.ok(Model.batchCap(60000000) < Math.floor((30000000 - 66000) / 69643));
});

/* #66: what the page declares comes from the chain's estimate, never above half the block or 2²⁴.
   Sepolia's figures are what its endpoint estimated for `add` on 2026-12-11 (1, 2 and 3 rows:
   589,150, 927,849 and 1,266,548), at its 200,000,000 block. */
test('fitBatch: the estimate plus 10%, rounded up, when it fits', () => {
  // Arrange
  const sepolia = 200000000n;
  // Act and Assert
  assert.deepEqual(Model.fitBatch(2, 927849, sepolia), { gas: 1020634n });
  assert.deepEqual(Model.fitBatch(2, '0xe2869', sepolia), { gas: 1020634n }, 'a hex quantity, as an endpoint answers');
  assert.deepEqual(Model.fitBatch(214, 15127764, 40000000), { gas: 16640541n });
  assert.deepEqual(Model.fitBatch(214, 15127764, 30000000), { n: 192 }, 'over half a 30,000,000 block');
});

test('fitBatch: over 2²⁴ or half the block, a smaller count that then fits', () => {
  // Arrange: a Sepolia-priced add, 338,700 an entry over 250,450 fixed
  const est = n => 250450 + 338700 * n;
  for (const block of [200000000n, 30000000n, 2000000n]) {
    let n = 214, fit;
    // Act
    for (let k = 0; k < 10; k++) { fit = Model.fitBatch(n, est(n), block); if (fit.gas || !fit.n) break; assert.ok(fit.n < n); n = fit.n; }
    // Assert
    const ceil = block / 2n < 16777216n ? block / 2n : 16777216n;
    if (fit.gas) {
      assert.ok(fit.gas <= ceil, `${fit.gas} over ${ceil}`);
      assert.ok(BigInt(Math.ceil(est(n + 1) * 1.1)) > ceil || n === 214, `${n} at a ${block} block left room for one more`);
    } else assert.equal(fit.n, 0);
  }
  assert.deepEqual(Model.fitBatch(1, 20000000, 200000000n), { n: 0 }, 'one entry that does not fit');
  assert.deepEqual(Model.fitBatch(5, 16000000, 200000000n), { n: 4 }, 'just over still shrinks by one');
});

test('fitFromTwo: the count the slope of two estimates fits, then held by fitBatch', () => {
  // Arrange: Sepolia's add, 2026-12-11
  const one = 589150, two = 927849, block = 199999809n;
  // Act
  const n = Model.fitFromTwo(one, two, block);
  // Assert
  assert.equal(n, 44);
  assert.ok(Model.fitBatch(n, one + (two - one) * (n - 1), block).gas, `${n} fits`);
  assert.equal(Model.fitFromTwo(20000000, 40000000, block), 1, 'one entry past the cap still answers 1');
  assert.equal(Model.fitFromTwo(500000, 500000, block), 1, 'no slope answers 1');
});

test('batchCap: no cap reaches geth\'s 128 KB transaction, so no byte bound is applied', () => {
  const room = 131072 - 1024;
  const bytes = { add: n => 4 + 128 + 64 * n, set: n => 4 + 128 + 64 * n, revoke: n => 4 + 64 + 32 * n };
  for (const [v, size] of Object.entries(bytes)) assert.ok(size(Model.batchCap(10n ** 12n, v)) < room, v);
});

test('solvency: funded ⊃ allocated ⊃ claimed from one snapshot', () => {
  const s = Model.solvency(snap({
    balance: 750000000000000000n,
    unclaimed: 500000000000000000n,
    claimed: 250000000000000000n,
    /* The contract's total wins over the page (#50): a page that is not the whole table. */
    page: [],
  }));
  assert.equal(s.funded, ETH);
  assert.equal(s.allocated, 750000000000000000n);
  assert.equal(s.claimed, 250000000000000000n);
  assert.equal(s.surplus, 250000000000000000n);
  assert.equal(s.allocatedPct, 75);
  assert.equal(s.claimedPct, 25);
});

test('ago', () => {
  const now = 1_700_000_000;
  assert.equal(Model.ago(now - 30, now), 'just now');
  assert.equal(Model.ago(now - 5 * 3600, now), '5h ago');
  assert.equal(Model.ago(now - 13 * 86400, now), '13d ago');
  assert.equal(Model.ago(now - 120, now), '2m ago');
});

test('revertMessage: one key per error the two contracts declare', () => {
  // Arrange: every error signature in docs/REFERENCE.md, which docs.test.mjs pins to src/.
  const ref = readFileSync(join(here, '../docs/REFERENCE.md'), 'utf8');
  const drop = ref.slice(ref.indexOf('### Errors'), ref.indexOf('### The structs'));
  const factory = ref.slice(ref.indexOf('## DropFactory'), ref.indexOf('## Gas'));
  const sigs = text => [...text.matchAll(/^\| `(\w+)\(([^)]*)\)` \| (?:error \| )?/gm)]
    .filter(m => /^[A-Z]/.test(m[1]) && (text === drop || /\| error \|/.test(m[0])))
    .map(m => `${m[1]}(${m[2].split(',').map(p => p.trim().split(' ')[0]).filter(Boolean).join(',')})`);
  const dropSigs = sigs(drop), factorySigs = sigs(factory);
  assert.equal(dropSigs.length, 12);
  assert.equal(factorySigs.length, 2);
  // Act
  const keys = [...dropSigs, ...factorySigs].map(s => '0x' + Eth.sel(s));
  // Assert: every selector reads as a sentence, and no sentence is for an error that does not exist.
  for (const k of keys) assert.doesNotMatch(Model.revertMessage(k + '0'.repeat(64), w => String(w)), /^reverted/, k);
  assert.equal(new Set(keys).size, 14);
  const table = source.match(/'0x[0-9a-f]{8}':/g).map(k => k.slice(1, 11)).sort();
  assert.deepEqual(table, [...keys].sort());
});

test('revertMessage: Underfunded decodes its shortfall in the drop\'s unit', () => {
  const data = '0x2a08cb46' + Eth.pad(950000000000000000n);
  const text = Model.revertMessage(data, w => Model.amount(w, null));
  assert.ok(text.startsWith('Ξ0.9500 short'), text);
});

test('revertMessage: empty, bare and unknown', () => {
  assert.equal(Model.revertMessage(''), 'reverted');
  assert.equal(Model.revertMessage(null), 'reverted');
  assert.equal(Model.revertMessage('0x'), 'reverted');
  assert.equal(Model.revertMessage('0xdeadbeef'), 'reverted (0xdeadbeef)');
});

test('units: ETH and token decimals, and what is refused', () => {
  assert.equal(Model.units('0.005', 18), 5000000000000000n);
  assert.equal(Model.units('120', 0), 120n);
  assert.equal(Model.units('1.5', 0), null);
  assert.equal(Model.units('', 18), null);
  assert.equal(Model.units('0', 18), 0n);
  assert.equal(Model.units('abc', 18), null);
  assert.equal(Model.units('.005', 18), 5000000000000000n);
  assert.equal(Model.units('5.', 18), 5n * ETH);
  assert.equal(Model.units('.', 18), null);
  assert.equal(Model.units('.5', 0), null);
});

test('salt: the sender then the index', () => {
  assert.equal(Model.salt('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', 7),
    '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000007');
});

test('parseRows: the four refusals, in the contract\'s order', () => {
  // Arrange
  const listed = new Set([A1.toLowerCase()]);
  const A3 = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
  // Act / Assert: a bad line wins over everything after it.
  let r = Model.parseRows(`nope 1\n${A2} 0.1`, 18, listed, ETH);
  assert.equal(r.ok, false);
  assert.equal(r.why, '1 line cannot be read');
  assert.equal(r.rows[0].bad, 'not an address');
  // A duplicate, case-insensitive.
  r = Model.parseRows(`${A2} 0.1\n${A2.toLowerCase()} 0.2`, 18, listed, ETH);
  assert.equal(r.why, 'an address is listed twice — the contract refuses it');
  assert.equal(r.rows[1].dup, true);
  // Already listed.
  r = Model.parseRows(`${A1}, 0.1`, 18, listed, ETH);
  assert.equal(r.rows[0].exists, true);
  assert.match(r.why, /already listed/);
  // Past the surplus: the shortfall is need − surplus.
  r = Model.parseRows(`${A2} 0.5\n${A3}\t0.24`, 18, listed, 240000000000000000n);
  assert.equal(r.ok, false);
  assert.ok(r.why.startsWith('Ξ0.5000 short'), r.why);
  // Clean and covered.
  r = Model.parseRows(`  ${A2.toLowerCase()} 0.1 \n\n${A3};0.2`, 18, listed, ETH);
  assert.equal(r.ok, true);
  assert.equal(r.need, 300000000000000000n);
  assert.equal(r.rows[0].addr, A2);
  assert.equal(r.why, '2 new entries · Ξ0.3000 from the surplus');
  // Too many decimals and a zero amount are each their own reason.
  assert.equal(Model.parseRows(`${A2} 1.5`, 0, listed, ETH).rows[0].bad, "more decimals than this drop's unit allows");
  assert.equal(Model.parseRows(`${A2} 0`, 18, listed, ETH).rows[0].bad, 'needs an amount above zero');
  assert.equal(Model.parseRows('', 18, listed, ETH).why, 'paste addresses and amounts, one pair per line');
});

test('chunk: 215 at 214 is two, 214 is one, none is none', () => {
  const rows = n => Array.from({ length: n }, (_, i) => i);
  assert.deepEqual(Model.chunk(rows(215), 214).map(c => c.length), [214, 1]);
  assert.deepEqual(Model.chunk(rows(214), 214).map(c => c.length), [214]);
  assert.deepEqual(Model.chunk([], 214), []);
  assert.deepEqual(Model.chunk(rows(3), 2), [[0, 1], [2]]);
});

test('dateToDeadline: the day\'s last second, none, past, garbage', () => {
  const now = Date.UTC(2026, 11, 5, 12) / 1000;
  assert.equal(Model.dateToDeadline('2026-12-06', now), Date.UTC(2026, 11, 6, 23, 59, 59) / 1000);
  assert.equal(Model.dateToDeadline('', now), 0);
  assert.equal(Model.dateToDeadline('2026-12-04', now), null);
  assert.equal(Model.dateToDeadline('2026-12-05', now), null, 'today is refused');
  assert.equal(Model.dateToDeadline('2026-02-30', now), null);
  assert.equal(Model.dateToDeadline('tomorrow', now), null);
});

test('settle: retries a throw and a not-yet, stops at the first ok, gives up after tries', async () => {
  // Arrange
  const answers = ['throw', false, true, true];
  let reads = 0, seen = false, slept = 0;
  const read = async () => { const a = answers[reads++]; if (a === 'throw') throw new Error('header not found'); seen = a; };
  const sleep = async () => { slept++; };
  // Act
  const settled = await Model.settle(read, () => seen, 10, 1000, sleep);
  const never = await Model.settle(async () => {}, () => false, 3, 1000, sleep);
  // Assert
  assert.equal(settled, true);
  assert.equal(reads, 3);
  assert.equal(never, false);
  assert.equal(slept, 2 + 2);
});

const entryOf = (allocated, claimed = 0n, revokedAt = 0n) => ({ allocated, claimed, revokedAt });
const rowsBy = table => key => table[key];

test('parseSet: judged against each row as the contract holds it', () => {
  // Arrange
  const A3 = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
  const table = { [A1.toLowerCase()]: entryOf(ETH / 2n, ETH / 4n), [A2.toLowerCase()]: entryOf(ETH / 10n), [A3.toLowerCase()]: entryOf(0n) };
  // Act / Assert: an unread row holds the paste rather than guessing.
  let r = Model.parseSet(`${A1} 1`, 18, () => undefined, ETH);
  assert.equal(r.ok, false);
  assert.equal(r.cls, 'warn');
  assert.equal(r.rows[0].wait, true);
  // Never listed, and below what was claimed.
  r = Model.parseSet(`${A3} 1\n${A1} 0.1`, 18, rowsBy(table), ETH);
  assert.match(r.rows[0].bad, /never listed/);
  assert.match(r.rows[1].bad, /already claimed/);
  assert.equal(r.why, '2 lines cannot be sent');
  // One address on two lines.
  r = Model.parseSet(`${A1} 1\n${A1.toLowerCase()} 2`, 18, rowsBy(table), ETH);
  assert.equal(r.why, 'an address is on two lines');
  // The net change is the sum of the differences, and past the surplus it is short by the rest.
  r = Model.parseSet(`${A1} 1\n${A2} 0.05`, 18, rowsBy(table), ETH / 4n);
  assert.equal(r.net, ETH / 2n - ETH / 20n);
  assert.ok(r.why.startsWith('Ξ0.2000 short'), r.why);
  // Covered; a paste that only lowers amounts gives back.
  r = Model.parseSet(`${A1} 0.3, \n${A2}\t0.05`, 18, rowsBy(table), 0n);
  // The amount is the total: what is still claimable is the total less what was claimed.
  assert.equal(r.rows[0].claimed, ETH / 4n);
  assert.equal(r.rows[0].due, (ETH * 3n) / 10n - ETH / 4n);
  assert.equal(r.rows[1].due, ETH / 20n);
  assert.equal(r.ok, true);
  assert.equal(r.why, '2 rows · Ξ0.2500 back to the surplus');
  assert.equal(r.rows[0].was, ETH / 2n);
});

test('parseRevoke: what the contract would refuse, and what comes back', () => {
  // Arrange
  const A3 = '0x90F79bf6EB2c4f870365E785982E1f101E93b906', A4 = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
  const table = {
    [A1.toLowerCase()]: entryOf(ETH / 2n, ETH / 4n), [A2.toLowerCase()]: entryOf(ETH, ETH),
    [A3.toLowerCase()]: entryOf(0n, 0n, 99n), [A4.toLowerCase()]: entryOf(0n),
  };
  // Act
  const bad = Model.parseRevoke(`${A2}\n${A3}\n${A4}\nnope`, rowsBy(table));
  const good = Model.parseRevoke(`${A1} 0.5`, rowsBy(table));
  const waiting = Model.parseRevoke(A1, () => undefined);
  // Assert
  assert.deepEqual(bad.rows.map(r => r.bad), ['claimed in full — nothing left to revoke', 'already revoked', 'never listed', 'not an address']);
  assert.equal(bad.ok, false);
  assert.equal(good.ok, true);
  assert.equal(good.back, ETH / 4n);
  assert.equal(good.why, '1 entry · Ξ0.2500 back to the surplus');
  assert.equal(waiting.cls, 'warn');
});

/* Ported from shared's test/model.test.mjs at 96cc055 with the two helpers (#45). */
test('pickWallet takes the remembered wallet, or the only one, or nothing', () => {
  const w = r => ({ info: { rdns: r, name: r.toUpperCase() }, provider: { r } });
  const a = w('io.a'), b = w('io.b');
  assert.equal(Model.pickWallet([a, b], 'io.b'), b);
  assert.equal(Model.pickWallet([a], ''), a);
  assert.equal(Model.pickWallet([a], 'io.gone'), a);
  /* Several announced and none remembered: a choice, not a guess. */
  assert.equal(Model.pickWallet([a, b], ''), null);
  assert.equal(Model.pickWallet([a, b], 'io.gone'), null);
  assert.equal(Model.pickWallet([], 'io.a'), null);
  assert.equal(Model.pickWallet(undefined, ''), null);
});
test('storeKey scopes a chain-bound value and leaves a preference alone', () => {
  assert.equal(Model.storeKey('seen', 11155111), 'seen.11155111');
  for (const name of ['theme', 'wallet', 'off']) assert.equal(Model.storeKey(name), name);
  assert.equal(Model.storeKey('theme', ''), 'theme');
  assert.equal(Model.storeKey('theme', null), 'theme');
});

/* #66: the answers that mean "too big, split", from the comment on `isOverGas`. */
test('isOverGas: an empty revert or an out-of-gas error, never a refusal with bytes', () => {
  // Arrange
  const over = [
    { message: 'execution reverted', data: '0x' },
    { message: 'server returned an error response: error code 3: execution reverted' },
    { message: 'execution reverted', data: { data: '0x' } },
    { code: -32003, message: 'out of gas: gas required exceeds: 50000000' },
    { code: -32003, message: 'out of gas: gas required exceeds: 16777216' },
    { code: -32000, message: 'gas required exceeds allowance (50000100)' },
  ];
  const not = [
    { message: 'execution reverted', data: '0x82b42900' },
    { message: 'execution reverted', data: { data: '0x82b42900' } },
    { message: 'insufficient funds for gas * price + value' },
    { message: 'HTTP 429' },
    null,
  ];
  // Act and Assert
  for (const e of over) assert.equal(Model.isOverGas(e), true, JSON.stringify(e));
  for (const e of not) assert.equal(Model.isOverGas(e), false, JSON.stringify(e));
});

test('plainName accepts a plain name and refuses one a reader cannot tell apart', () => {
  /* Rake's R10, at a5ab262: a name is printed in place of an address, so the gate is on legibility. */
  assert.equal(Model.plainName('vitalik.eth'), true);
  assert.equal(Model.plainName('denizen.wei'), true);
  /* U+0456, Cyrillic: reads as `vitalik.eth`. */
  assert.equal(Model.plainName('v\u0456talik.eth'), false, 'a mixed-script name passed the gate');
  assert.equal(Model.plainName('vitalik\u200B.eth'), false, 'a zero-width character passed the gate');
  assert.equal(Model.plainName('Vitalik.eth'), false);
  assert.equal(Model.plainName('eth'), false);
  assert.equal(Model.plainName(null), false);
  const label = n => 'a'.repeat(n - 4) + '.eth';
  assert.equal(Model.plainName(label(64)), true, 'a 64-character name was refused');
  assert.equal(Model.plainName(label(65)), false, 'a 65-character name passed the gate');
});
