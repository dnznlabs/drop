/* Each editor divides its list by its own verb's cap (m02-t05).

   `addHTML`, `setHTML` and `revokeHTML` are lifted whole from the page and run against stubs for
   everything they paint with. The real `Model.chunk` does the dividing; `wctl` is stubbed to keep
   the options each editor hands it, and the test calls their `batches()` as a press would. Caps are
   distinct per verb, so an editor reading another verb's cap gives itself away in the batch sizes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Model from '../app/src/model.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = readFileSync(join(root, 'app/src/index.html'), 'utf8');

const block = anchor => {
  const at = PAGE.indexOf(anchor);
  assert.ok(at >= 0, `app/src/index.html no longer declares \`${anchor}\` — this test lifts it`);
  const to = PAGE.indexOf('\n}\n', at);
  return PAGE.slice(at, to + 3);
};

const CAP = { add: 3, set: 4, revoke: 5 };
const rows = n => Array.from({ length: n }, (_, i) => ({ addr: `0x${String(i + 1).padStart(40, '0')}`, amount: 1n, net: 1n }));

function editors(n) {
  const sent = {};
  const stubs = {
    S: { cap: CAP },
    VIEW: 'owner',
    ZERO: '0x0000000000000000000000000000000000000000',
    ED: { text: '', stext: '', rtext: '' },
    NAME_GATE: 'one line each',
    Model: { ...Model, solvency: () => ({ surplus: 0n, allocated: 0n, funded: 0n }) },
    addState: () => ({ rows: rows(n), need: 0n, ok: true, why: '' }),
    setState: () => ({ rows: rows(n), net: 0n, ok: true, why: '', cls: '' }),
    revState: () => ({ rows: rows(n), ok: true, why: '', cls: '' }),
    wctl: (verb, _label, opts) => { sent[verb] = opts; return ''; },
    field: () => '', paste: () => '', prows: () => '', ext: () => '', short: a => a,
    esc: s => String(s), amt: () => '', unitWord: () => 'ETH', decOf: () => 18, listedOf: () => new Set(),
    isAddr: () => true, fresh: (_key, f) => f,
  };
  const src = ['addHTML', 'setHTML', 'revokeHTML'].map(f => block(`function ${f}(d) {`)).join('\n');
  const names = Object.keys(stubs);
  const api = new Function(...names, `${src}\nreturn { addHTML, setHTML, revokeHTML };`)(...names.map(k => stubs[k]));
  const d = { addr: '0xd', snap: { token: stubs.ZERO } };
  const html = { add: api.addHTML(d), set: api.setHTML(d), revoke: api.revokeHTML(d) };
  return { sent, html };
}

test('add, set and revoke each chunk by their own cap', () => {
  const n = 12;
  const { sent, html } = editors(n);
  for (const [verb, cap] of Object.entries(CAP)) {
    const sizes = sent[verb].batches().map(b => b[0].length);
    const want = Model.chunk(rows(n), cap).map(c => c.length);
    assert.deepEqual(sizes, want, `${verb} divides by ${cap}`);
    assert.match(html[verb], new RegExp(`batches of at most ${cap} —`), `${verb}'s help line names its cap`);
  }
});

test("a vault's single-transaction refusal names the verb's own cap", () => {
  for (const verb of Object.keys(CAP)) {
    const src = block(`function ${verb}HTML(d) {`);
    assert.ok(src.includes(`paste at most \${S.cap.${verb}} lines`), `${verb}'s vault line reads S.cap.${verb}`);
    assert.doesNotMatch(src.replaceAll(`S.cap.${verb}`, ''), /S\.cap/, `${verb} reads no other verb's cap`);
  }
});

/* #66: what reaches the wallet. A pressed batch goes through `bindWrites` and `tx()`, lifted whole;
   the endpoint estimates each batch at Sepolia's price for `add` (2026-12-11), far above the model's,
   and the wallet's `send` records the params it is handed. The planned batch is split again until
   each declares at most 2²⁴, every row is sent once and in order, and the preflight runs under the
   params that are sent. */
test("a pressed batch is split to the chain's estimate and declares at most 16,777,216", async () => {
  // Arrange
  const Eth = (await import('../app/src/eth.js')).default;
  const cap = Model.batchCap(200000000, 'add'), sent = [], called = [];
  const rows = Array.from({ length: cap + 1 }, (_, i) => `0x${String(i + 1).padStart(40, '0')}`);
  const w = { to: `0x${'d'.repeat(40)}`, sig: 'add(address[],uint256[])', label: 'add',
    batches: () => Model.chunk(rows, cap).map(c => [c, c.map(() => 1n)]) };
  const button = { dataset: { send: 'add' } };
  // add(address[],uint256[]): selector, two offsets, two lengths, then 32 bytes per row per array.
  const count = data => (data.length - 2 - 8 - 4 * 64) / 128;
  const stubs = {
    Eth, Model, WRITES: new Map([['add', w]]), V: { querySelectorAll: s => s === '[data-send]' ? [button] : [] },
    Wallet: { acc: () => `0x${'1'.repeat(40)}`, readChain: async () => 1, send: async p => { sent.push(p); return `0x${'e'.repeat(64)}`; } },
    CFG: { chainId: 1 }, S: { gasLimit: 200000000n }, POLL_MS: 1, POLL_ERR: null, POLL_LAGGED: false,
    pageRead: () => ({ request: async r => {
      if (r.method === 'eth_estimateGas') {
        // As Sepolia's endpoint does: a batch over 2²⁴ is not estimated but refused, with no bytes.
        const gas = 250450 + 338700 * count(r.params[0].data);
        if (gas > 16777216) throw { code: 3, message: 'execution reverted', data: '0x' };
        return '0x' + gas.toString(16);
      }
      called.push(r.params[0]); return '0x';
    } }),
    waitReceipt: async () => ({ status: '0x1', blockNumber: '0x1' }),
    txSay: () => {}, txError: e => String(e), ext: () => '', short: a => a, cname: String, esc: String, holdToFire: () => {},
    confirm: () => true,
  };
  const names = Object.keys(stubs);
  const bindWrites = new Function(...names, `${block('async function tx(to, sig, args, opts) {')}
    ${block('async function sizeBatch(from, to, sig, cols, at, n) {')}
    ${block('function bindWrites(reload) {')}
    return bindWrites;`)(...names.map(k => stubs[k]));
  bindWrites(() => {});
  // Act
  await button.onclick();
  // Assert
  assert.deepEqual(sent.map(p => (p.data.length - 266) / 128), [44, 44, 44, 44, 43], `${cap + 1} Sepolia-priced rows, 44 a transaction`);
  for (const p of sent) assert.ok(BigInt(p.gas) <= 16777216n, `a batch declares ${BigInt(p.gas)}`);
  const out = sent.flatMap(p => Eth.dec(['address[]', 'uint256[]'], '0x' + p.data.slice(10))[0]);
  assert.deepEqual(out.map(a => a.toLowerCase()), rows, 'every row once, in order');
  assert.deepEqual(called.map(p => p.gas), sent.map(p => p.gas), 'the preflight ran under other params than were sent');
});
