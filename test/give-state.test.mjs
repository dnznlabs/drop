/* The support form's state is a claim about the chain, so it is pinned by a property rather than a
   string (#97): only an `eth_getCode` answer of exactly `0x` may say the distribution is not
   deployed. A failed read, a missing provider and an empty or malformed answer are things the page
   did not measure, and none of them may come out as `'none'`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Model from '../app/src/model.js';

/* A seeded generator, so a failure names a case that reproduces. */
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}
const hex = (r, bytes) => Array.from({ length: bytes }, () => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('');

/* Everything `giveLoad` can hand over when it has no answer, or an answer that is not code: the
   `undefined` a thrown read or a missing provider leaves, the JSON-RPC `null`, and what a gateway or
   a wallet might substitute for a body. */
const UNMEASURED = [undefined, null, '', ' ', '0', '0X', '0x0', '0xz', 'x', '0x ', ' 0x', '0x\n', 'null',
  'undefined', 0, 1, false, true, NaN, {}, [], ['0x'], { result: '0x' }, new Error('failed'),
  { code: -32603, message: 'internal error' }, { message: 'the RPC endpoint answered HTTP 429', data: { httpStatus: 429 } },
  '<html>Too Many Requests</html>'];

test('no failed, empty or malformed read is ever reported as not deployed', () => {
  for (const v of UNMEASURED) assert.notEqual(Model.giveState(v), 'none', `giveState(${JSON.stringify(v)})`);
  const r = rng(97);
  for (let i = 0; i < 2000; i++) {
    const len = Math.floor(r() * 12);
    const junk = Array.from({ length: len }, () => 'x0123456789abcdefXg \n'[Math.floor(r() * 21)]).join('');
    if (junk === '0x') continue;
    assert.notEqual(Model.giveState(junk), 'none', `giveState(${JSON.stringify(junk)})`);
  }
});

test('only an answer of exactly 0x says not deployed', () => {
  assert.equal(Model.giveState('0x'), 'none');
});

test('a failed or missing read is unknown, not absent and not present', () => {
  for (const v of [undefined, null, '', new Error('failed')]) assert.equal(Model.giveState(v), 'unknown');
});

test('code present shows the form', () => {
  /* The distribution's own runtime, 45 bytes, as `eth_getCode` answered it on Sepolia 2026-12-11. */
  assert.equal(Model.giveState('0x5f5f365f5f37365f73c4ed7ea21b8cc334f08945b4d0c182e0aff8cb0a5af43d5f5f3e6029573d5ffd5b3d5ff3'), 'on');
  const r = rng(5199);
  for (let i = 0; i < 500; i++) {
    const code = '0x' + hex(r, 1 + Math.floor(r() * 64));
    assert.equal(Model.giveState(code), 'on', code);
    assert.equal(Model.giveState(code.toUpperCase().replace('0X', '0x')), 'on');
  }
});
