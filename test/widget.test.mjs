/* The widget against its sources of truth: `cast`'s fixtures for the decoder and the selectors,
   `Model` for every figure the page also draws, and `app/src/theme.css` for every colour.

   Ported from dnznlabs/rake `test/widget.test.mjs` at a5ab262: the IIFE unwrapped into a stub
   document, the fixture as the decoder's oracle, the colour and bidi checks. The cases are Drop's,
   numbered as m02-t04 step 6 lists them.

   The widget exposes only `window.DropWidget = {mount, refresh}`; a test hook in the payload would
   spend bytes the 10,240 budget cannot spare, so the IIFE's body is evaluated with a stub `window`
   and `document` and the bindings are read out of that scope. Both ends of the wrapper are
   asserted, so a reformat fails here with a sentence rather than evaluating an empty body. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from '../app/src/eth.js';
import Model from '../app/src/model.js';

globalThis.Eth = Eth;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const SRC = read('app/src/widget.js');
const THEME = read('app/src/theme.css');

const fixture = name => {
  const hex = read(`test/fixtures/abi/${name}.hex`).trim();
  assert.match(hex, /^0x[0-9a-f]+$/, `${name}.hex is not lowercase hex — regenerate it`);
  return hex;
};

function widget() {
  const open = '(function () {', close = '})();';
  const from = SRC.indexOf(open), to = SRC.lastIndexOf(close);
  assert.ok(from >= 0, `widget.js no longer opens with ${open} — this test unwraps that IIFE`);
  assert.ok(to > from, `widget.js no longer ends with ${close}`);
  const body = SRC.slice(from + open.length, to);
  /* Enough of a DOM for load time: `readyState: complete` sends the widget straight to its sweep,
     which finds no mounts. */
  const doc = {
    readyState: 'complete', currentScript: null, head: { appendChild() {} }, getElementById: () => null,
    createElement: () => ({}), querySelectorAll: () => [], addEventListener() {},
  };
  const win = {};
  const api = new Function('window', 'document',
    `${body}\nreturn { decode, decodeEntry, SNAP, ALLOC, esc, amount, solv, status, paint };`)(win, doc);
  assert.deepEqual(Object.keys(win.DropWidget), ['mount', 'refresh'], "the widget's public surface changed");
  return api;
}

/* `tools/abi-vectors.sh`'s addresses, lowercase: the widget carries no keccak, so it cannot checksum. */
const A0 = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const A2 = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';
const E = 10n ** 18n;
const SNAP_T = Model.SNAPSHOT_T;
/* A snapshot return encoded by `Eth`, which `test/abi.test.mjs` proves byte-equal to cast on this
   layout. Named fields in, so each case says only what it varies. */
const encode = (o = {}) => {
  const s = { token: '0x' + '0'.repeat(40), owner: A0, name: 'a drop', deadline: 0, frozen: false, strict: false,
    balance: 0n, unclaimed: 0n, claimed: 0n, count: 0, page: [], ...o };
  return '0x' + Eth.enc(`f(${SNAP_T})`, [[s.token, s.owner, s.name, s.deadline, s.frozen, s.strict,
    s.balance, s.unclaimed, s.claimed, s.count, s.page]]).slice(10);
};

/* 1 */
test("the decoder reads cast's snapshot() and allocationOf() returns", () => {
  const { decode, decodeEntry } = widget();

  const s = decode(fixture('snapshot.return'));
  const e = decodeEntry(fixture('allocationOf.return'));

  assert.ok(s, 'the snapshot fixture decoded to null');
  assert.equal(s.token, '0x' + '0'.repeat(40));
  assert.equal(s.owner, A0);
  assert.equal(s.name, 'featured drop');
  assert.equal(s.deadline, 1794762040);
  assert.equal(s.frozen, false);
  assert.equal(s.strict, false);
  assert.equal(s.balance, 750000000000000000n);
  assert.equal(s.unclaimed, 500000000000000000n);
  assert.equal(s.claimed, 250000000000000000n);
  assert.equal(s.count, 3);
  assert.deepEqual(e, { to: A2, allocated: 0n, claimed: 0n, revokedAt: 1792170040 });
});

/* 2 */
test('a zero-limit snapshot, with its empty page, decodes', () => {
  const hex = encode({ name: 'z', balance: 5n * E, unclaimed: 2n * E, claimed: E, count: 7, frozen: true, strict: true, deadline: 9 });

  const s = widget().decode(hex);

  assert.deepEqual(s, { token: '0x' + '0'.repeat(40), owner: A0, name: 'z', deadline: 9, frozen: true, strict: true,
    balance: 5n * E, unclaimed: 2n * E, claimed: E, count: 7 });
});

/* 3 */
test('too short, non-hex, and a length that overruns the body decode to null', () => {
  const { decode, decodeEntry } = widget();
  const good = fixture('snapshot.return');
  /* The page's length word, found as `decode` finds it: the head word holds the struct's offset, and
     the eleventh member's offset is ten words in. */
  const H = good.slice(2), u = p => parseInt(H.substr(p * 2, 64), 16), b = u(0), pg = b + u(b + 320);
  const overrun = '0x' + H.slice(0, pg * 2) + (100000).toString(16).padStart(64, '0') + H.slice(pg * 2 + 64);
  const nameAt = b + u(b + 64);
  const longName = '0x' + H.slice(0, nameAt * 2) + (100000).toString(16).padStart(64, '0') + H.slice(nameAt * 2 + 64);

  const got = [decode('0x'), decode(''), decode(undefined), decode(good.slice(0, 400)), decode('0xzz' + good.slice(4)),
    decode(good + '0'), decode(overrun), decode(longName), decodeEntry('0x'), decodeEntry('0x' + '00'.repeat(64))];

  assert.equal(overrun.length, good.length);
  assert.deepEqual(got, [null, null, null, null, null, null, null, null, null, null]);
});

/* 4 */
test('a name that is not valid UTF-8 renders rather than failing the mount', () => {
  const hex = encode({ name: 'ops' }).replace('6f7073', '6fff73');

  const s = widget().decode(hex);

  assert.ok(s, 'one invalid byte in the name returned null for the whole snapshot');
  assert.equal(s.name, 'oÿs');
});

/* 5 */
test("the two selector literals are the ones cast recorded", () => {
  const { SNAP, ALLOC } = widget();
  const byName = new Map(read('test/fixtures/abi/selectors.txt').trim().split('\n')
    .map(l => { const i = l.lastIndexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; }));

  assert.match(byName.get('snapshot(uint256,uint256)') ?? '', /^0x[0-9a-f]{8}$/);
  assert.match(byName.get('allocationOf(address)') ?? '', /^0x[0-9a-f]{8}$/);
  assert.equal(SNAP, byName.get('snapshot(uint256,uint256)'));
  assert.equal(ALLOC, byName.get('allocationOf(address)'));
});

/* 6 */
test("the bar's two widths are Model.solvency's, an underfunded drop included", () => {
  const { solv } = widget();
  const cases = [
    { balance: 0n, unclaimed: 0n, claimed: 0n },
    { balance: 10n * E, unclaimed: 0n, claimed: 0n },
    { balance: 10n * E, unclaimed: 4n * E, claimed: 0n },
    { balance: 6n * E, unclaimed: 4n * E, claimed: 4n * E },
    { balance: 3n, unclaimed: 3n, claimed: 7n },
    // Swept past the deadline: the drop owes more than it holds.
    { balance: E, unclaimed: 5n * E, claimed: 2n * E },
  ];

  for (const c of cases) {
    const m = Model.solvency(c), w = solv(c);

    assert.deepEqual([w.a, w.c], [m.allocatedPct, m.claimedPct], JSON.stringify(c, (k, v) => typeof v === 'bigint' ? String(v) : v));
  }
});

/* 7 */
test("the viewer's status is Model.verdict's, case for case", () => {
  const { status } = widget();
  const now = 2_000_000_000;
  const snap = (o = {}) => ({ deadline: 0, strict: false, balance: 10n * E, ...o });
  const entry = (allocated, claimed, revokedAt = 0) => ({ allocated, claimed, revokedAt });
  const cases = [
    ['none', entry(0n, 0n), snap()],
    ['open', entry(2n * E, 0n), snap()],
    ['claimed', entry(2n * E, 2n * E), snap()],
    ['open', entry(2n * E, E), snap()], // claimed in part
    ['revoked', entry(0n, 0n, 123), snap()],
    ['expired', entry(2n * E, 0n), snap({ strict: true, deadline: now - 1 })],
    ['open', entry(2n * E, 0n), snap({ strict: false, deadline: now - 1 })],
    ['open', entry(2n * E, 0n), snap({ strict: true, deadline: now })], // the contract still pays at the deadline
    ['short', entry(2n * E, 0n), snap({ balance: E })],
    ['claimed', entry(2n * E, 2n * E), snap({ strict: true, deadline: now - 1 })],
  ];

  for (const [k, e, s] of cases) {
    const w = status(e, s, now), m = Model.verdict(e, s, now, A0);

    assert.equal(m.k, k, `the table expects ${k} where Model says ${m.k}`);
    assert.equal(w.k, m.k, `${JSON.stringify(e, (x, v) => typeof v === 'bigint' ? String(v) : v)}: widget ${w.k}, Model ${m.k}`);
  }
  assert.equal(status(entry(2n * E, E), snap(), now).t, 'claimed in part · claimable');
  assert.equal(status(entry(2n * E, E), snap(), now).v, E, 'the amount shown is what is left, never the total');
});

/* 8 */
test("amounts are Model.amount's, dust and 18- and 6-decimal tokens included", () => {
  const { amount } = widget();
  const T = '0x' + '11'.repeat(20);
  const units = [null, { token: T, decimals: 18, symbol: 'DAI' }, { token: T, decimals: 6, symbol: 'USDC' }];
  const values = [0n, 1n, 10n ** 13n, 10n ** 14n, 123456789012345678n, 1234n * E + 5n, 10n ** 6n - 1n, 1234567n * 10n ** 6n];

  for (const u of units) for (const v of values) {
    assert.equal(amount(v, u && { decimals: u.decimals, symbol: u.symbol }), Model.amount(v, u), `${v} in ${u ? u.symbol : 'ETH'}`);
  }
  // Step 1's open question 4: a token that will not say its decimals or symbol prints the raw integer.
  assert.equal(amount(1234567n, { decimals: null, symbol: 'X' }), '1,234,567');
  assert.equal(amount(1234567n, { decimals: 6, symbol: null }), '1,234,567');
});

/* 9 */
test('every colour literal in the widget is one theme.css carries', () => {
  const literals = [...new Set(SRC.match(/#[0-9a-fA-F]{6}|oklch\([^)]*\)/g) || [])].sort();

  assert.deepEqual(literals, ['#B23A2E', '#B8741A', '#CE9640', '#D06456', 'oklch(.47 .09 190)', 'oklch(.58 .09 190)']);
  for (const c of literals) assert.ok(THEME.includes(c), `${c} is not in app/src/theme.css`);
});

/* 10 */
test('the widget reads and never writes, and never asks for an account', () => {
  assert.equal(SRC.match(/eth_sendTransaction|eth_requestAccounts/g), null);
  assert.ok(SRC.includes("'eth_call'"), 'the widget has no eth_call');
  assert.equal(SRC.match(/style="/g), null, 'the widget sets a style attribute: the stylesheet is #dp-css');
});

/* 11 */
/* Escape text, not the characters: raw LRE or RLO in a source line reorders it in an editor or a
   diff (Rake's R15 note), so a reader could not see what is being tested. */
const BIDI = ['\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069'];
test("one classic script with no module surface, and esc drops each of the nine bidi controls", () => {
  const { esc } = widget();

  assert.ok(SRC.includes("'use strict';"), 'the IIFE is not strict');
  assert.equal(SRC.match(/^\s*(export|import)\b/m), null, 'App serves this as a classic script, not a module');
  assert.equal(SRC.match(/@inline/g), null, 'the widget is a second bundle, not an inlined file');
  for (const c of BIDI) assert.equal(esc(`a${c}b`), 'ab', `esc kept U+${c.codePointAt(0).toString(16).toUpperCase()}`);
  assert.equal(esc(`${BIDI.join('')}<b>`), '&lt;b&gt;');
});

test("the page's esc drops the same nine (Rake's R15, its page half)", () => {
  const line = read('app/src/index.html').split('\n').find(l => l.startsWith('const esc = s =>'));
  const esc = new Function(`${line}; return esc;`)();

  for (const c of BIDI) assert.equal(esc(`a${c}b`), 'ab', `the page's esc kept U+${c.codePointAt(0).toString(16).toUpperCase()}`);
  assert.equal(esc(`${BIDI.join('')}<b>"`), '&lt;b&gt;&quot;');
});

test("a token's symbol is the deployer's text, and reaches the sheet escaped", () => {
  const { paint } = widget();
  const evil = '<img src=x onerror=alert(1)>"';
  const s = { name: 'n', count: 2, claimed: 10n ** 18n, unclaimed: 10n ** 18n, balance: 2n * 10n ** 18n, frozen: false, strict: false, deadline: 0 };
  const e = { to: '0x' + '1'.repeat(40), allocated: 2n * 10n ** 18n, claimed: 10n ** 18n, revokedAt: 0 };

  for (const variant of [null, 'compact']) {
    const el = { innerHTML: '', getAttribute: k => (k === 'data-variant' ? variant : null), querySelectorAll: () => [] };
    paint(el, '0x' + 'a'.repeat(40), '1', s, e, { decimals: 18, symbol: evil });
    assert.ok(!el.innerHTML.includes('<img'), `${variant || 'full'}: a symbol wrote a tag: ${el.innerHTML}`);
    assert.ok(el.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;&quot;'), `${variant || 'full'}: the symbol is not shown, escaped`);
  }
});

/* 12 */
test("no alpha mark, one link that is always drawn, and two variants", () => {
  const sheet = SRC.slice(SRC.indexOf('function paint('));

  assert.equal(sheet.match(/alpha/g), null, 'the sheet carries an alpha mark (decision 32 took it off)');
  assert.equal(SRC.match(/#\/docs/g), null, 'the widget links to the docs');
  assert.equal((SRC.match(/<a href=/g) || []).length, 1, 'the one link is view the drop');
  assert.equal(sheet.match(/link!==null/g), null, 'the link is opt-in again');
  assert.match(sheet, /\?head\+bar\+'<div class="dp-k">'/, 'the full variant lost its ticks');
  assert.match(sheet, /data-variant'\)!=='compact'/, 'full is no longer the default');
});
