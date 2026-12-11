/* The support form's link to DNZN's distribution in Rake's app (#100), pinned as a property of the
   URL builder: every chain Rake's gateway serves gets exactly one URL form, built from the chain id
   and the checksummed address, and every other chain gets none. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Eth from '../app/src/eth.js';
import Model from '../app/src/model.js';

globalThis.Eth = Eth;

const SUPPORT = '0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199';
/* A seeded generator, so a failure names a case that reproduces (`test/give-state.test.mjs`'s). */
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

test('the list is the four chains rake deploy/gw44.json serves', () => {
  assert.deepEqual([...Model.RAKE_CHAINS].sort((a, b) => a - b), [1, 8453, 84532, 11155111]);
});

test('every listed chain gets exactly the distros URL, with the checksummed address', () => {
  for (const id of Model.RAKE_CHAINS) {
    const want = `https://rake.dnzn.dev/${id}/#/distros/${SUPPORT}`;
    /* The chain id arrives as a string from the build and as a number elsewhere; the address in any case. */
    for (const chain of [id, String(id)]) for (const a of [SUPPORT, SUPPORT.toLowerCase(), '0x' + SUPPORT.slice(2).toUpperCase()])
      assert.equal(Model.rakeHref(chain, a), want, `${chain} ${a}`);
  }
});

test('no other chain gets a URL, 31337 included', () => {
  const others = [31337, 31338, 10, 42161, 4326, 4663, 0, 2, 11155420, 84531, 8452, 8454, '', 'x', null, undefined, NaN, '1x', 1.5, '0x1', '0x2105', '01', ' 1', '1e0', '1.0'];
  const r = rng(102);
  for (let i = 0; i < 2000; i++) others.push(Math.floor(r() * 2 ** 32));
  for (const id of others) {
    if (Model.RAKE_CHAINS.includes(Number(id)) && String(Number(id)) === String(id)) continue;
    assert.equal(Model.rakeHref(id, SUPPORT), null, `chain ${String(id)}`);
  }
});
