/* The codec against cast. Every expected byte string in here comes from test/fixtures/abi/, which
   tools/abi-vectors.sh writes with `cast abi-encode`, `cast calldata` and `cast sig` — so these are
   assertions against an oracle, not against Eth itself. Fixtures are never hand-edited: change a
   case in the script and regenerate.

   Ported from dnznlabs/rake `main` at bce6b0f, structure and comments kept, cases replaced by
   Drop's. `app/src/eth.js` is M02's file: if a case here fails, the fixture or this test is wrong
   before the codec is. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from '../app/src/eth.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/abi');

/* A fixture that is missing, empty or not a whole number of words would make every comparison
   below pass vacuously, which is the one way an oracle test can lie. */
function fixture(name) {
  const hex = readFileSync(join(dir, `${name}.hex`), 'utf8').trim();
  assert.match(hex, /^0x[0-9a-f]+$/, `${name}.hex is not lowercase hex — regenerate it`);
  assert.ok(hex.length > 2, `${name}.hex is empty`);
  return hex;
}
const body = name => fixture(name).slice(2);
/* Calldata is a 4-byte selector then whole words; a bare argument encoding is whole words. */
const args = name => { const h = body(name); assert.equal(h.length % 64, 0); return h; };
const call = name => { const h = body(name); assert.equal((h.length - 8) % 64, 0); return h; };

const ENTRY = '(address,uint128,uint128,uint32)';
const CREATE = 'create(string,address,address,uint32,bool,bytes32)';
const ADD = 'add(address[],uint256[])';
const SNAPSHOT = `(address,address,string,uint32,bool,bool,uint256,uint256,uint256,uint256,${ENTRY}[])`;

const ZERO = '0x' + '0'.repeat(40);
const A0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const A1 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const A2 = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const A3 = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const SALT = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000001';
const DEADLINE = 1794762040;
const REVOKED_AT = 1792170040;

test('create arguments encode byte-equal to cast', () => {
  const expected = args('create.args');
  const got = Eth.enc(CREATE, ['featured drop', ZERO, A0, DEADLINE, false, SALT]);
  assert.equal(got.slice(0, 10), '0x' + Eth.sel(CREATE));
  assert.equal(got.slice(0, 10), '0xc644f911', 'the amended create selector');
  assert.equal(got.slice(10), expected);
});

test('add calldata is byte-equal to cast', () => {
  const to = [A1, A2, A3];
  const amount = [250000000000000000n, 250000000000000000n, 500000000000000000n];
  assert.equal(Eth.enc(ADD, [to, amount]).slice(2), call('add.calldata'));
});

test('the list writes are byte-equal to cast', () => {
  assert.equal(Eth.enc('set(address[],uint256[])', [[A3, A1], [600000000000000000n, 250000000000000000n]]).slice(2), call('set.calldata'));
  assert.equal(Eth.enc('revoke(address[])', [[A2]]).slice(2), call('revoke.calldata'));
});

test('the static and bool writes are byte-equal to cast', () => {
  assert.equal(Eth.enc('claimFor(address)', [A1]).slice(2), call('claimFor.calldata'));
  assert.equal(Eth.enc('credit(address,uint256)', [A3, 100000000000000000n]).slice(2), call('credit.calldata'));
  assert.equal(Eth.enc('sweep(address,uint256)', [A0, 250000000000000000n]).slice(2), call('sweep.calldata'));
  /* The one `bool` argument in a write. */
  assert.equal(Eth.enc('setOperator(address,bool)', [A1, true]).slice(2), call('setOperator.calldata'));
  assert.equal(Eth.enc('transferOwnership(address)', [ZERO]).slice(2), call('renounce.calldata'));
  /* `snapshot.args` is an argument encoding, so the selector is stripped before comparing. */
  assert.equal(Eth.enc('snapshot(uint256,uint256)', [0, 50]).slice(10), args('snapshot.args'));
});

test('a snapshot() return decodes to its eleven fields', () => {
  const [snap] = Eth.dec([SNAPSHOT], fixture('snapshot.return'));
  const [token, owner, name, deadline, frozen, strict, balance, unclaimed, claimed, count, page] = snap;
  assert.equal(token, ZERO);
  assert.equal(owner, A0);
  assert.equal(name, 'featured drop');
  assert.equal(deadline, BigInt(DEADLINE));
  assert.equal(frozen, false);
  /* The amendment's field, directly after `frozen` (decision 3). */
  assert.equal(strict, false);
  assert.equal(balance, 750000000000000000n);
  assert.equal(unclaimed, 500000000000000000n);
  /* The running total (#50), directly after `unclaimed`. */
  assert.equal(claimed, 250000000000000000n);
  assert.equal(count, 3n);
  assert.deepEqual(page, [
    [A1, 250000000000000000n, 250000000000000000n, 0n],
    [A2, 0n, 0n, BigInt(REVOKED_AT)],
    [A3, 500000000000000000n, 0n, 0n],
  ]);
});

test('an allocationOf() return decodes to one Entry', () => {
  const [entry] = Eth.dec([ENTRY], fixture('allocationOf.return'));
  assert.deepEqual(entry, [A2, 0n, 0n, BigInt(REVOKED_AT)]);
});

test('add calldata decodes through its selector', () => {
  const [to, amount] = Eth.decCall(ADD, fixture('add.calldata'));
  assert.deepEqual(to, [A1, A2, A3]);
  assert.deepEqual(amount, [250000000000000000n, 250000000000000000n, 500000000000000000n]);
  /* The selector is the whole guard: another write's calldata is not this call. */
  assert.equal(Eth.decCall('revoke(address[])', fixture('add.calldata')), null);
  assert.equal(Eth.decCall(ADD, fixture('revoke.calldata')), null);
});

test('every selector cast recorded matches Eth.sel', () => {
  const lines = readFileSync(join(dir, 'selectors.txt'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 27, `selectors.txt has ${lines.length} lines — regenerate it`);
  for (const line of lines) {
    const i = line.lastIndexOf(' ');
    const sig = line.slice(0, i), expected = line.slice(i + 1);
    assert.match(expected, /^0x[0-9a-f]{8}$/, `${sig} has no selector`);
    assert.equal('0x' + Eth.sel(sig), expected, sig);
  }
});

test('enc throws on an argument count mismatch rather than padding', () => {
  assert.throws(() => Eth.enc('credit(address,uint256)', []), /takes 2 arguments, got 0/);
  assert.throws(() => Eth.enc('credit(address,uint256)', [A3]), /takes 2 arguments, got 1/);
  assert.throws(() => Eth.enc(ADD, [[A1]]), /takes 2 arguments, got 1/);
  assert.throws(() => Eth.enc(ADD, [[A1], [1], 1]), /takes 2 arguments, got 3/);
});

test('every fixture the script writes is covered by a case above', () => {
  const written = readdirSync(dir).filter(f => f.endsWith('.hex')).sort();
  assert.deepEqual(written, [
    'add.calldata.hex', 'allocationOf.return.hex', 'claimFor.calldata.hex', 'create.args.hex',
    'credit.calldata.hex', 'renounce.calldata.hex', 'revoke.calldata.hex', 'set.calldata.hex',
    'setOperator.calldata.hex', 'snapshot.args.hex', 'snapshot.return.hex', 'sweep.calldata.hex',
  ]);
});
