/* The RPC helpers ported from dnznlabs/rake at a5ab262 with `app/src/model.js`'s six functions:
   `test/model.test.mjs` § log windows, `test/node-sentence.test.mjs`'s `nodeSentence` tests and the
   `isThrottle` tests of `test/history-wall.test.mjs`, unchanged. The provider strings are Rake's
   measurements against live endpoints; a provider that rewords a refusal shows up here first. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Model from '../app/src/model.js';

const { windows, rangeCap, isPruned, isWrappedRefusal } = Model;

/* ---- log windows (#76) ------------------------------------------------------------------------
   The three helpers the windowed `logs()` is built on. The provider strings below are verbatim from
   the architect's 2026-11-07 measurement against the live endpoints, which is the whole point of
   pinning them here: a provider that rewords its refusal breaks the cap read, and this is where that
   shows up rather than in a browser against a week-old distribution. */

test('windows cuts a range into inclusive windows that tile it exactly', () => {
  const got = windows(100, 350, 100);

  assert.deepEqual(got, [[100, 199], [200, 299], [300, 350]]);
});

test('windows leaves no gap and no overlap at a window boundary', () => {
  const got = windows(1000, 1199, 100);

  /* 1099 → 1100 with nothing between and nothing twice: an `eth_getLogs` range is inclusive at both
     ends, so an off-by-one here drops or double-counts a whole block of history. */
  assert.deepEqual(got, [[1000, 1099], [1100, 1199]]);
});

test('windows covers every block in the range exactly once', () => {
  const seen = [];
  for (const [a, b] of windows(7, 43, 5)) for (let n = a; n <= b; n++) seen.push(n);

  assert.deepEqual(seen, Array.from({ length: 37 }, (_, i) => i + 7));
});

test('windows gives one window to a range smaller than the window', () => {
  assert.deepEqual(windows(0, 9, 10), [[0, 9]]);
  assert.deepEqual(windows(500, 500, 10_000), [[500, 500]]);
});

test('windows reads the hex a block number arrives as', () => {
  /* `CFG.factoryBlock` is a build token substituted as hex, and `log.blockNumber` is hex off the
     wire, so neither caller has a decimal to pass. */
  assert.deepEqual(windows('0x10', '0x1f', 8), [[16, 23], [24, 31]]);
});

test('windows answers an empty list where there is no range to scan', () => {
  assert.deepEqual(windows(5, 4, 10), []);
  assert.deepEqual(windows(100, 100, 0), []);
});

test('rangeCap reads the window out of the two refusals that name one', () => {
  const got = [
    rangeCap('-32701 exceed maximum block range: 50000'),      // ethereum-sepolia-rpc.publicnode.com
    rangeCap('-32614 eth_getLogs is limited to a 200 range'),   // sepolia.base.org, under an HTTP 413
    rangeCap('4444 pruned history unavailable'),                // ethereum-sepolia.publicnode.com
    rangeCap('header not found'),                              // not about the range at all
  ];

  /* The pruned refusal is deliberately `null`: it is about which blocks the provider keeps, not how
     many were asked for, so halving the window would retry forever. `isPruned` answers that one. */
  assert.deepEqual(got, [50_000, 200, null, null]);
});

test('rangeCap survives the wrapping a wallet puts around a provider error', () => {
  const got = rangeCap('Internal JSON-RPC error: {"code":-32701,"message":"exceed maximum block range: 50000"}');

  assert.equal(got, 50_000);
});

test('rangeCap answers null rather than a number for an error with no window in it', () => {
  const got = ['', null, undefined, 'reverted', 'rate limit exceeded', 'Failed to fetch'].map(rangeCap);

  assert.deepEqual(got, [null, null, null, null, null, null]);
});

test('isPruned tells a provider that dropped the blocks from one that refused the count', () => {
  const got = [
    isPruned('4444 pruned history unavailable'),
    isPruned('-32701 exceed maximum block range: 50000'),
    isPruned('header not found'),
    isPruned(null),
  ];

  assert.deepEqual(got, [true, false, false, false]);
});

/* The four refusal objects this file asserts against are what the endpoints and the wallet actually
   answered, not shapes invented for the test: the three provider objects were measured directly on
   2026-11-07 (m04-t01 § The provider caps) and 2026-11-17, and WRAPPED is what MetaMask handed the
   page on Base Sepolia on 2026-11-17 in place of PROVIDER_413's body (#215). The pairing is the
   point — the same refusal, once with its text and once without. */
const WRAPPED = { code: -32080, message: 'RPC endpoint returned HTTP client error.', data: { httpStatus: 413, cause: null } };
const PROVIDER_50K = { code: -32701, message: 'exceed maximum block range: 50000' };
const PROVIDER_413 = { code: -32614, message: 'eth_getLogs is limited to a 200 range' };
const PROVIDER_PRUNED = { code: 4444, message: 'pruned history unavailable' };

test('isWrappedRefusal catches the wallet-substituted refusal by its shape, since its text has none', () => {
  const got = [
    isWrappedRefusal(WRAPPED),
    isWrappedRefusal({ code: -32080 }),
    isWrappedRefusal({ code: -32603, data: { httpStatus: 413 } }),
  ];

  assert.deepEqual(got, [true, true, true]);
});

test('isWrappedRefusal is false for a provider that kept its text, and for what is not an error object', () => {
  const got = [
    isWrappedRefusal(PROVIDER_50K),
    isWrappedRefusal(PROVIDER_413),
    isWrappedRefusal(PROVIDER_PRUNED),
    isWrappedRefusal({ data: { httpStatus: 500 } }),
    isWrappedRefusal({ code: 4001 }),
    isWrappedRefusal(null),
    isWrappedRefusal('RPC endpoint returned HTTP client error.'),
  ];

  /* The last two matter most: the string is the *message* of the object that is true above, so a
     predicate reading text rather than shape would pass it and this test would not discriminate. */
  assert.deepEqual(got, [false, false, false, false, false, false, false]);
});

test('the wrapped shape leaves the text classifiers exactly as they were', () => {
  assert.deepEqual([rangeCap(PROVIDER_50K.message), rangeCap(PROVIDER_413.message)], [50_000, 200]);
  assert.equal(rangeCap(WRAPPED.message), null);
  assert.equal(isPruned(PROVIDER_PRUNED.message), true);
  assert.equal(isPruned(WRAPPED.message), false);
});

/* `nodeSentence` on its own: what it keeps, and what it refuses to put in a status line. */
test('nodeSentence keeps the useful clause', () => {
  assert.equal(Model.nodeSentence('execution reverted: not enough ETH'), 'not enough ETH');
  assert.equal(Model.nodeSentence('  max fee per gas less than block base fee  '),
    'max fee per gas less than block base fee');
  assert.equal(Model.nodeSentence('{"code":-32007,"message":"25/second request limit reached"}'),
    '25/second request limit reached', 'a JSON body is unwrapped rather than printed at a reader');
});

test('nodeSentence drops what a status line cannot use', () => {
  assert.equal(Model.nodeSentence('Rate limit exceeded. Upgrade your plan at https://thirdweb.com/pricing'),
    'Rate limit exceeded. Upgrade your plan at', 'the URL goes; this is an upsell, not an instruction');
  assert.equal(Model.nodeSentence('Internal JSON-RPC error.'), null);
  assert.equal(Model.nodeSentence(''), null);
  assert.equal(Model.nodeSentence(null), null);
  assert.equal(Model.nodeSentence('reverted'), null);
});

test('nodeSentence is one line and bounded, cut at a clause', () => {
  const long = 'the node refused this call for a reason it explains at great length, '
    + 'repeating itself and then continuing well past anything a status line can hold, '
    + 'with more words after that';
  const out = Model.nodeSentence(long);
  assert.ok(out.length <= 101, `a status line cannot hold ${out.length} characters`);
  assert.ok(out.endsWith('…'), 'a cut sentence says it was cut');
  assert.ok(!/\s\S{0,3}…$/.test(out) || out.includes(','), 'the cut should land at a clause, not mid-word');
  assert.equal(Model.nodeSentence('one\ntwo\tthree'), 'one two three');
});


/* `chainHref`, from Rake's `test/model.test.mjs` at a5ab262, with the home host `drop.dnzn.dev`. */
test('chainHref rewrites the chain in each gateway scheme and falls back to the canonical one', () => {
  const APP = '0x00a9f390a6010d045e0d34856048ddd6910d25ba';
  const cases = [
    // gw44: the chain is the first path segment; route, query and hash are kept.
    ['https://drop.dnzn.dev/11155111/#/distros/0xabc', 11155111, 84532, 'https://drop.dnzn.dev/84532/#/distros/0xabc'],
    ['https://drop.dnzn.dev/1/?x=1#/docs', 1, 10, 'https://drop.dnzn.dev/10/?x=1#/docs'],
    ['https://drop.dnzn.dev/10/', 10, 1, 'https://drop.dnzn.dev/1/'],
    // w3link and the local gateway: the chain is the label after the app's address.
    [`https://${APP}.11155111.w3link.io/#/docs`, 11155111, 84532, `https://${APP}.84532.w3link.io/#/docs`],
    [`http://${APP}.31337.w3.localhost:8787/`, 31337, 1, `http://${APP}.1.w3.localhost:8787/`],
    // No scheme recognised: the canonical gateway, with the hash.
    ['https://drop.dnzn.dev/#/docs', 11155111, 84532, 'https://drop.dnzn.dev/84532/#/docs'],
    ['https://rake.wei.limo/#/docs', 1, 8453, 'https://drop.dnzn.dev/8453/#/docs'],
    ['http://localhost:3000/?rpc=x#/', 31337, 84532, 'https://drop.dnzn.dev/84532/#/'],
    // An IP host is not a gateway label, whatever its octets are.
    ['http://127.0.0.1:8000/', 1, 10, 'https://drop.dnzn.dev/10/'],
    ['http://192.168.1.10/#/docs', 10, 1, 'https://drop.dnzn.dev/1/#/docs'],
  ];

  for (const [href, from, to, want] of cases) assert.equal(Model.chainHref(href, from, to), want, href);
});
