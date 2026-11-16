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
const snap = (over = {}) => ({ deadline: 0n, strict: false, balance: ETH, unclaimed: 0n, count: 0n, page: [], ...over });
const entry = (allocated, claimed, revokedAt = 0n) => ({ allocated, claimed, revokedAt });
const GRIT = { token: A2, symbol: 'GRIT', decimals: 18 };

test('the module exports exactly the functions this file imports', () => {
  const exported = Object.keys(Model).filter(k => typeof Model[k] === 'function').sort();
  assert.deepEqual(exported, ['ago', 'amount', 'batchCap', 'solvency', 'verdict']);
  /* The file declares no other callable: the inlined build has no module boundary, so a stray
     helper would land in index.html's scope under whatever name it was given. */
  const declared = source.split('\n').filter(line => line.includes('function ')).length;
  assert.equal(declared, exported.length);
  /* The two type strings are exports too, and the seven are the whole surface. */
  assert.deepEqual(Object.keys(Model).sort(), ['ENTRY_T', 'SNAPSHOT_T', 'ago', 'amount', 'batchCap', 'solvency', 'verdict']);
});

test('SNAPSHOT_T decodes the snapshot.return fixture', () => {
  const [snapshot] = Eth.dec([Model.SNAPSHOT_T], fixture('snapshot.return'));
  const [, , name, , , strict, , , count, page] = snapshot;
  assert.equal(name, 'featured drop');
  assert.equal(strict, false);
  assert.equal(count, 3n);
  assert.equal(page.length, 3);
  /* `[9]` is an array of 4-arrays, which is the shape index.html names its positions over. */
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
  assert.equal(Model.amount(2980n * ETH, GRIT), '2,980 GRIT');
  assert.equal(Model.amount(ETH / 2n, GRIT), '< 1 GRIT');
  assert.equal(Model.amount(0n, GRIT), '0 GRIT');
  /* Its own decimals, not eighteen. */
  assert.equal(Model.amount(2980n * 10n ** 6n, { token: A2, symbol: 'USDC', decimals: 6 }), '2,980 USDC');
});

test('batchCap: 214 at anvil 30,000,000', () => {
  assert.equal(Model.batchCap(30000000), 214);
  assert.equal(Model.batchCap(30000000n), 214);
  /* A limit under the fixed cost buys no entries rather than a negative row count. */
  assert.equal(Model.batchCap(100000), 0);
});

test('solvency: funded ⊃ allocated ⊃ claimed from one snapshot', () => {
  const s = Model.solvency(snap({
    balance: 750000000000000000n,
    unclaimed: 500000000000000000n,
    page: [entry(250000000000000000n, 250000000000000000n)],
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
