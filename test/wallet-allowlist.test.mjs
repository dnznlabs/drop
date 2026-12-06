/* Ported from dnznlabs/rake `test/wallet-allowlist.test.mjs` at a5ab262, against Drop's page.
   Adapted: the positive list names Drop's reads (`call` with its `at`, the boot block, a drop's
   code, `snapshot(uint256,uint256)` and the token reads through `call`); the press and mine-scan
   anchors are Drop's `logs(...)` calls. Dropped: the docs demo and the featured widget (no widget). */
/* What the wallet's provider may be asked, and nothing else (#403).

   The rule on `main`: **every read of the chain the document was built for goes through the page's
   read provider**, with a wallet or without — state, balances, code, block headers, the head, names,
   the preflight, the history's first read. The wallet's provider is for **four** things: the accounts,
   the chain it is on, sending a transaction, and the `load older` press (with the "mine" scan, which
   is the same kind of deep read). The architect added a fifth kind at review — `wallet_*` calls, which
   are wallet *actions* rather than reads — and one named exception, the receipt ask at the deadline.

   Three sites had to be found by a real wallet before this rule existed: the `#/docs` demo picking its
   reader on `window.ethereum` merely existing, every state read through `call()`, and `readClock()`
   stopping the boot on an endpoint that will not serve block headers. A behavioural test catches the
   one it is written for; this one catches the next one, because it reads **every** `P.request` in the
   shipped page and fails on any method outside the list.

   It is deliberately a source test. The alternative — a provider that throws on anything unexpected —
   only covers paths a test actually walks, and the three sites above were each on a path no test
   walked.
*/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = readFileSync(join(root, 'app/src/index.html'), 'utf8');
const SHIPPED = PAGE.replace(/\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g, '');

/** The page with every comment blanked and offsets preserved, so a line number still reads true and
 *  prose about `P.request` is not mistaken for a call to it. */
function blankComments(text) {
  const out = text.split('');
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], d = text[i + 1];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '/' && d === '/') { while (i < text.length && text[i] !== '\n') out[i++] = ' '; continue; }
    if (c === '/' && d === '*') {
      const end = text.indexOf('*/', i + 2);
      const to = end < 0 ? text.length : end + 2;
      for (; i < to; i++) if (out[i] !== '\n') out[i] = ' ';
      i--;
      continue;
    }
  }
  return out.join('');
}
const CODE = blankComments(SHIPPED);
assert.equal(CODE.length, SHIPPED.length, 'blanking comments must not move any offset');
/* Since #45 the wallet is wallet.js's (shared's template, unmodified), so most of the asks live
   there; it is inlined into the shipped page, so it is held to the same list. */
const WALLET_SRC = readFileSync(join(root, 'app/src/wallet.js'), 'utf8').replace(/\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g, '');
const WALLET_CODE = blankComments(WALLET_SRC);

/* The accounts, the chain, the send. `wallet_*` is the fifth kind: asking a wallet to do something is
   not reading the chain, and there is no page provider that could answer it. */
const ALLOWED = new Set(['eth_accounts', 'eth_requestAccounts', 'eth_chainId', 'eth_sendTransaction']);
const ALLOWED_PREFIX = 'wallet_';
/* The one named exception, and it is named here rather than pattern-matched: at the 120-second
   deadline `waitReceipt` asks the wallet once for the receipt, because the receipt is the only read
   whose subject the wallet created, and printing "timed out" for a transaction that landed is the
   worst wording the page has. The marker is on that line in the page. */
const EXCEPTION = 'allow: the deadline ask (#403)';

/** Every `P.request({ method: … })` — or `Wallet.provider().request(…)` — in the shipped page and in
 *  wallet.js, with its file, line and method. */
function walletCalls() {
  const out = [];
  for (const [file, code, text] of [['app/src/index.html', CODE, SHIPPED], ['app/src/wallet.js', WALLET_CODE, WALLET_SRC]]) {
    const re = /(^|[^\w.$])(?:P|Wallet\.provider\(\))\.request\(\s*\{\s*method:\s*'([^']+)'/g;
    for (let m; (m = re.exec(code));) {
      const line = code.slice(0, m.index).split('\n').length;
      out.push({ file, line, method: m[2], text: text.split('\n')[line - 1] });
    }
  }
  return out;
}

test('the wallet is asked only for the accounts, its chain, a send, and wallet actions', () => {
  const calls = walletCalls();
  assert.ok(calls.length >= 8, `only ${calls.length} wallet calls found — this test is reading the wrong shape`);

  const bad = calls.filter(c => !ALLOWED.has(c.method) && !c.method.startsWith(ALLOWED_PREFIX)
    && !(c.text || '').includes(EXCEPTION));

  assert.deepEqual(bad.map(c => `${c.file}:${c.line} ${c.method}`), [],
    'these read the document\'s chain through whichever endpoint a wallet picked; they belong to the '
    + 'page\'s own provider (#403). If one of them is a new allowed kind, it is a ruling, not an edit.');
});

test('the deadline exception is exactly one line, and it is the receipt', () => {
  /* A marker comment is only as good as its scarcity: an exception that can be pasted is not an
     exception. So the count is asserted, and so is what it is for. */
  const marked = walletCalls().filter(c => (c.text || '').includes(EXCEPTION));
  assert.equal(marked.length, 1, `the exception marker appears ${marked.length} times; it is for one line`);
  assert.equal(marked[0].method, 'eth_getTransactionReceipt');
  /* And it must sit inside `waitReceipt`, after the loop rather than in it: the whole point is that
     our own endpoint is polled for the full deadline first. Read out of `SHIPPED` and not `CODE`,
     because the marker is a comment and `CODE` has had its comments blanked. */
  const at = SHIPPED.indexOf('async function waitReceipt(');
  const fn = SHIPPED.slice(at, SHIPPED.indexOf('\n}\n', at));
  assert.ok(fn.includes(EXCEPTION), 'the exception belongs to waitReceipt and nothing else');
  const loopEnd = fn.indexOf('while (Date.now() < end)');
  assert.ok(loopEnd >= 0 && fn.indexOf(EXCEPTION) > loopEnd,
    'the wallet is asked after the deadline, not during the poll');
  assert.match(fn, /pageRead\(\)\.request\(\{ method: 'eth_getTransactionReceipt'/,
    'and the poll itself is ours for the whole deadline');
});

test('every state and header read names the page\'s provider', () => {
  /* The positive half. The list is the reads the rule enumerates, each of which was a `P.request`
     before #403, so a revert would show up here as well as in the allow-list above. */
  for (const [what, needle] of [
    ['eth_call, every call site', "const call = async (to, sig, args, types, at = 'latest') => Eth.dec(types, await pageRead().request({ method: 'eth_call'"],
    ['the boot block', "pageRead().request({ method: 'eth_getBlockByNumber', params: ['latest', false] })"],
    ['the chain head', "HEAD = pageRead().request({ method: 'eth_blockNumber' })"],
    ['the day floor', "await pageRead().request({ method: 'eth_getBlockByNumber', params: ['0x' + n.toString(16), false] })"],
    ['a drop\'s code', "const code = await pageRead().request({ method: 'eth_getCode', params: [addr, at] })"],
    ['the one-call snapshot', "await call(addr, 'snapshot(uint256,uint256)', [0, PAGE], [Model.SNAPSHOT_T], at)"],
    ['a token\'s decimals', "call(d.snap.token, 'decimals()', [], ['uint8'])"],
    ['a token\'s symbol', "call(d.snap.token, 'symbol()', [], ['string'])"],
    ['the receipt poll', "await pageRead().request({ method: 'eth_getTransactionReceipt', params: [hash] })"],
  ]) {
    assert.ok(SHIPPED.includes(needle), `${what} must read through the page's own provider (#403)`);
  }
});

test('the boot has no chain gate: a wallet elsewhere does not stop the page reading', () => {
  /* **The second gate.** Removing `route()`'s was not enough: `load()` returned early on a wrong
     chain, so the boot made two requests and the page painted nothing — measured, not reasoned. Its
     premise ("the same address on another network is another contract") was true only while these
     reads went through the wallet. */
  const at = CODE.indexOf('async function load() {');
  assert.ok(at > 0, 'app/src/index.html no longer declares `load` — this test reads it');
  const fn = CODE.slice(at, CODE.indexOf('\n}\n', at));
  assert.doesNotMatch(fn, /wrongChain\(\)/,
    'the boot reads the document\'s chain through the document\'s provider, whatever the wallet is on');
  /* Which chain the wallet is on is recorded by `Wallet.discover` (wallet.js, #45), before `load()`. */
  const disc = WALLET_CODE.slice(WALLET_CODE.indexOf('async function discover()'));
  assert.match(disc.slice(0, disc.indexOf('\n  }\n')), /CHAIN = asChain\(await P\.request\(\{ method: 'eth_chainId' \}\)\)/,
    'it still records which chain the wallet is on — that is what the write refusal and the bar need');
});

test('a wallet that cannot say which chain it is on does not stop the boot', async () => {
  /* The last place a wallet could still take the page down (the architect's review of #403). `load()`
     awaited this one call unguarded, so a wallet that answers `eth_chainId` with an error rejected the
     boot, the route set `S.error`, and the page painted `could not read the factory at …` and nothing
     else — blaming the factory for the wallet, on a page that reads nothing through it. `pickWallet`
     has guarded the same call all along.

     The line is lifted and run rather than matched, so what is asserted is that the rejection is
     swallowed and `CHAIN` is left `null` — which every reader of it treats as "not read yet" and not as
     a mismatch, so the bar stays hidden and `tx()` re-reads the chain before any write. */
  /* Since #45 the ask is `Wallet.discover`'s (wallet.js) and `load()` makes none: asserted both ways,
     and the guarded line is lifted from `discover`, where `CHAIN` starts null. */
  const fn = CODE.indexOf('async function load() {');
  assert.ok(fn > 0, 'app/src/index.html no longer declares `load` — this test reads it');
  assert.doesNotMatch(CODE.slice(fn, CODE.indexOf('\n}\n', fn)), /eth_chainId/, 'load() asks the wallet nothing');
  const LINE = (() => {
    const d = WALLET_SRC.indexOf('async function discover()');
    const at = WALLET_SRC.indexOf("try { CHAIN = asChain(await P.request({ method: 'eth_chainId' })); }", d);
    assert.ok(d > 0 && at > d && at < WALLET_SRC.indexOf('\n  }\n', d), 'discover must guard the wallet\'s eth_chainId');
    return WALLET_SRC.slice(at, WALLET_SRC.indexOf('\n', at));
  })();
  const run = async provider => new Function('P', 'asChain', `
    let CHAIN = null;
    return (async () => { ${LINE} return CHAIN; })();
  `)(provider, id => (id == null ? null : Number(id)));

  const threw = await run({ request: async () => { throw { code: -32603, message: 'internal error' }; } });
  assert.equal(threw, null, 'a wallet that cannot answer leaves CHAIN null, and the boot carries on');

  const answered = await run({ request: async () => '0x14a34' });
  assert.equal(answered, 84532, 'and a wallet that can answer is still recorded — the write path needs it');
});

test('the press and the mine scan are the wallet\'s, and say so where they are written', () => {
  /* The two deep reads the rule keeps on the wallet. Asserted so that a later sweep of `P` out of the
     page does not take them with it: they are the exception that #400 and #391 are built on. */
  assert.ok(SHIPPED.includes('logs(d.addr, ACT_TOPICS(), from, to, Wallet.connected() ? Wallet.provider() : pageRead())'),
    'the load-older press reads through the wallet, where it may reach further back');
  assert.ok(SHIPPED.includes("CFG.factoryBlock || '0x0', null, Wallet.provider())"),
    'the Created scan behind the mine tab stays on the wallet, where the depth is');
});
