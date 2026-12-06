/* Ported from dnznlabs/rake `test/wallet-picker.test.mjs` at a5ab262, against Drop's page.
   Adapted: the recent-address key is `drop.recent.<chainId>`; the phone-link host is example.org. */
/* What the wallet picker leaves to Drop's page, now that the wallet itself is wallet.js (#45).

   Discovery, the remembered pick, connect, disconnect, `chainChanged`, the replaced-wallet guard,
   the phone links and the menu's rows as data moved to `wallet.test.mjs`, which tests that file
   directly. What stays here is the page's own: how it draws the menu from `Wallet.menuRows()`, the
   switch a press asks for (#405), one recent-address list per chain, and the header's chain name.

   Like `nowallet.test.mjs`, this strips the DEV fences first and lifts out of the *shipped* text.
   The page's declarations are evaluated, not reimplemented, against the real wallet.js imported
   fresh per test; the stubs are the browser's side alone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Model from '../app/src/model.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = readFileSync(join(root, 'app/src/index.html'), 'utf8');
const FENCES = /\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g;
const SHIPPED = PAGE.replace(FENCES, '');

/* model.js is inlined before wallet.js, so the page has `Model` by the time wallet.js runs. */
globalThis.Model = Model;

/* A whole declaration, by its first line and the line that closes it at column 0. */
const block = (anchor, end = '\n}\n') => {
  const at = SHIPPED.indexOf(anchor);
  assert.ok(at >= 0, `app/src/index.html no longer declares \`${anchor}\` — this test lifts it`);
  const to = SHIPPED.indexOf(end, at);
  assert.ok(to > at, `\`${anchor}\` is no longer closed by ${JSON.stringify(end)}`);
  return SHIPPED.slice(at, to + end.length);
};
const line = anchor => {
  const at = SHIPPED.indexOf(anchor);
  assert.ok(at >= 0, `app/src/index.html no longer declares \`${anchor}\` — this test lifts it`);
  return SHIPPED.slice(at, SHIPPED.indexOf('\n', at));
};

const ACCOUNT = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

/* A provider that records what was asked of it, answers per method, and can emit the two events
   wallet.js listens for. `refuseSwitch` is the code the wallet answers the #405 switch with — 4001
   for a decline, 4902 for a chain it does not know — and 0 accepts. */
const prov = (rdns, { accounts = [ACCOUNT], chainId = '0xaa36a7', refuseSwitch = 0 } = {}) => ({
  rdns,
  calls: [],
  handlers: [],
  on(ev, fn) { this.handlers.push([ev, fn]); },
  emit(ev, arg) { for (const [e, fn] of this.handlers) if (e === ev) fn(arg); },
  async request({ method }) {
    this.calls.push(method);
    if (method === 'wallet_switchEthereumChain') {
      if (refuseSwitch) { const e = new Error('refused'); e.code = refuseSwitch; throw e; }
      return null;
    }
    if (method === 'eth_chainId') return chainId;
    return accounts;
  },
});
const announced = p => ({ info: { rdns: p.rdns, name: p.rdns }, provider: p });

let n = 0;
/* The real wallet.js in a fresh browser, and the page's press path on top of it: `wrongChain`,
   `switchChain` and `pressed`, lifted. `kv` can be handed back in to stand for a reload: the store
   survives, everything else is built again. */
async function load({ announce = [], stored = {}, injected = null, kv = null, pageChain = 11155111 } = {}) {
  const et = new EventTarget(), reloads = [];
  globalThis.addEventListener = et.addEventListener.bind(et);
  globalThis.dispatchEvent = et.dispatchEvent.bind(et);
  for (const d of announce) {
    et.addEventListener('eip6963:requestProvider', () => et.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: d })));
  }
  globalThis.window = { ethereum: injected };
  globalThis.location = { protocol: 'https:', host: 'example.org', pathname: '/', hash: '', reload: () => reloads.push(1) };
  const { default: Wallet } = await import(`../app/src/wallet.js?picker=${++n}`);
  kv = kv || new Map(Object.entries(stored));
  const store = { get: k => (kv.has(k) ? kv.get(k) : null), set: (k, v) => kv.set(k, String(v)) };
  Wallet.init({ store });

  /* The network menu element `switchChain` writes its refusal into, and the chain-name helper it
     spells that refusal with: both the page's, so the sentence asserted below is the shipped one. */
  const nm = { hidden: true, lastElementChild: { textContent: '' } };
  const CFG = { chainId: pageChain };
  const cname = id => ({ 1: 'mainnet', 8453: 'base', 11155111: 'sepolia', 84532: 'base sepolia' }[id] || 'chain ' + id);
  const body = [
    line('const wrongChain = () =>'),
    block('async function switchChain'),
    block('async function pressed'),
    'return { pressed };',
  ].join('\n');
  const { pressed } = new Function('Wallet', 'nm', 'CFG', 'cname', body)(Wallet, nm, CFG, cname);
  return {
    Wallet, nm, reloads, stored: kv,
    press: () => pressed(Wallet.connect()),
    pick: rdns => pressed(Wallet.usePick(rdns)),
  };
}

/* ---- the menu's rows ------------------------------------------------------------------------- */

const element = () => ({
  dataset: {}, children: [], textContent: '',
  appendChild(c) { this.children.push(c); },
});

/* The page's `walletMenu`, drawing whatever rows a Wallet stub hands it. */
function menu(rows) {
  const km = element();
  const document = { createElement: () => element() };
  const made = new Function('Wallet', 'km', 'document', `${block('function walletMenu')}\nreturn walletMenu;`);
  made({ menuRows: () => rows }, km, document)();
  return km;
}
const pick = (rdns, text = rdns) => ({ kind: 'pick', text, rdns });

test('a wallet name carrying markup is written as text and never as markup', () => {
  const nasty = '<img src=x onerror="alert(1)">';
  const km = menu([pick('io.evil', nasty)]);

  assert.equal(km.children.length, 1);
  assert.equal(km.children[0].textContent, nasty, 'the name is not the wallet\'s own string');
  assert.equal(km.children[0].innerHTML, undefined, 'a wallet\'s name was assigned as markup');
  assert.ok(
    !block('function walletMenu').includes('innerHTML'),
    'walletMenu builds markup, so a wallet name is a script injection (the name is a third party\'s string)',
  );
});

test('a row carries the rdns to pick by, and no icon is requested', () => {
  const km = menu([pick('io.metamask', 'MetaMask'), pick('com.rainbow', 'Rainbow')]);

  assert.deepEqual(km.children.map(c => c.dataset.rdns), ['io.metamask', 'com.rainbow']);
  assert.deepEqual(km.children.map(c => c.dataset.a), ['pick', 'pick']);
  assert.deepEqual(km.children.map(c => c.textContent), ['MetaMask', 'Rainbow']);
  assert.ok(
    !block('function walletMenu').includes('icon'),
    'the menu renders a wallet-supplied icon url, which is a request this page does not need to make',
  );
});

test('with no wallet the menu says why, and a phone\'s links are links', () => {
  const km = menu([
    { kind: 'note', text: 'no wallet found' },
    { kind: 'link', text: 'open in MetaMask', href: 'https://metamask.app.link/dapp/example.org/' },
  ]);

  assert.equal(km.children[0].className, 'k');
  assert.equal(km.children[0].dataset.a, undefined, 'the sentence is not a pick');
  assert.equal(km.children[1].href, 'https://metamask.app.link/dapp/example.org/');
  assert.equal(km.children[1].rel, 'noopener');
  assert.equal(km.children[1].textContent, 'open in MetaMask');
});

/* ---- one recent list per chain --------------------------------------------------------------- */

/* Through the gateway a project's chains share an origin, so a single `drop.recent` was one list for
   every chain: an address visited on Sepolia was offered on Base Sepolia, where it may be a different
   contract or none at all. */
function history(chainId, kv) {
  const store = { get: k => (kv.has(k) ? kv.get(k) : null), set: (k, v) => kv.set(k, String(v)) };
  const body = [
    line('const isAddr ='),
    `const CFG = { chainId: '${chainId}' };`,
    line('const RECENT ='),
    block('const recents = ', '\n};\n'),
    line('const addRecent ='),
    'return { recents, addRecent, RECENT };',
  ].join('\n');
  return new Function('store', body)(store);
}

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';

test('the key carries the chain id', () => {
  const kv = new Map();
  assert.equal(history('11155111', kv).RECENT, 'drop.recent.11155111');
  assert.equal(history('84532', kv).RECENT, 'drop.recent.84532');
});

test('an address saved under one chain is not listed under another', () => {
  const kv = new Map();
  const sepolia = history('11155111', kv);
  const base = history('84532', kv);

  sepolia.addRecent(A);
  base.addRecent(B);

  assert.deepEqual(sepolia.recents(), [A]);
  assert.deepEqual(base.recents(), [B], 'one chain\'s addresses are offered on another (#328)');
});

test('the list a visitor already had is adopted by the chain they return on', () => {
  /* The unkeyed value predates the per-chain keys, so it is nobody's chain in particular and would
     otherwise simply vanish. It is copied into this chain's key on first read; a later visit to
     another chain adopts it too, which is the cost of not throwing away a list that was built before
     the keys existed. Addresses saved *after* the change are per chain, as the test above shows. */
  const kv = new Map([['drop.recent', JSON.stringify([A])]]);
  const sepolia = history('11155111', kv);

  assert.deepEqual(sepolia.recents(), [A]);
  assert.equal(kv.get('drop.recent.11155111'), JSON.stringify([A]), 'the legacy list was read but not adopted');

  sepolia.addRecent(B);

  assert.deepEqual(sepolia.recents(), [B, A]);
  assert.deepEqual(history('84532', kv).recents(), [A], 'an address added after the migration crossed chains');
});

test('a junk or hostile stored value yields an empty list rather than throwing', () => {
  for (const raw of ['', 'not json', '{}', '[1,2,3]', JSON.stringify(['0xnope', A])]) {
    const kv = new Map([['drop.recent.11155111', raw]]);
    const got = history('11155111', kv).recents();
    assert.ok(Array.isArray(got), `a stored ${JSON.stringify(raw)} did not yield a list`);
    assert.ok(got.every(v => /^0x[0-9a-fA-F]{40}$/.test(v)), `a non-address survived: ${JSON.stringify(got)}`);
  }
});

test('the list is capped at eight and the newest address leads', () => {
  const kv = new Map();
  const h = history('11155111', kv);
  const addrs = Array.from({ length: 10 }, (_, i) => `0x${String(i).repeat(40)}`.slice(0, 42));

  for (const a of addrs) h.addRecent(a);

  const got = h.recents();
  assert.equal(got.length, 8);
  assert.equal(got[0], addrs[9]);
});

/* ---- the chain's name with no wallet --------------------------------------------------------- */

/* The criterion #328 raised, which the page already met: the header names the chain for a visitor
   with no wallet, from `CFG.chainId` rather than from `Wallet.chain()`. The search that reported it
   missing was case-sensitive and `CHAINS` spells the names in lower case, so this pins the name the
   page actually prints — a sentinel against the next search for `Sepolia`. */
test('the header names the chain with no wallet, in CHAINS lower case', () => {
  const paint = chain => {
    const el = { textContent: '' };
    const body = [
      line('const CHAINS ='),
      `const CFG = { chainId: '84532' };`,
      line('const cname ='),
      `const Wallet = { chain: () => ${JSON.stringify(chain)} };`,
      line('  document.getElementById(\'netname\')'),
      'return el;',
    ].join('\n');
    return new Function('document', 'el', body)({ getElementById: () => el }, el).textContent;
  };

  assert.equal(paint(null), 'base sepolia', 'a visitor with no wallet is not told which chain they are on');
  assert.equal(paint('11155111'), 'sepolia', 'a connected wallet\'s chain is not named');
  assert.ok(!paint(null).startsWith('chain '), 'the configured chain fell through to the numeric fallback');
});

/* ── #405: a press that lands on the wrong network asks the wallet to move ──────────────────────── */
/* The Product Owner's ruling from the preview: "doesn't make sense to connect and then immediately be
   on the wrong network." Since the page stopped blanking on a wallet that is elsewhere (#403), a
   visitor could connect and be left there with only the bar.

   The whole of it lives in the page's `pressed()`, which follows a **press** and nothing else — the
   button's `Wallet.connect()` and the menu's `Wallet.usePick()` both arrive there. The silent
   reconnect at boot is `Wallet.discover()` and never calls it, which is what makes "never on
   arrival" structural rather than a flag someone has to remember to check. */

const SWITCH = 'wallet_switchEthereumChain';
const switches = p => p.calls.filter(m => m === SWITCH).length;

test('a press with the wallet on another chain asks for the switch, exactly once', async () => {
  const p = prov('io.metamask', { chainId: '0x14a34' });          // wallet on Base Sepolia
  const h = await load({ injected: p, pageChain: 11155111 });     // page is Sepolia
  await h.Wallet.discover();

  await h.press();

  assert.equal(switches(p), 1, `one switch request, not ${switches(p)}`);
  /* **After the account, not before it.** The wallet shows its own dialog straight after the approval;
     asking first would be a network prompt on a page the visitor has not connected to yet. */
  const at = p.calls.indexOf(SWITCH);
  assert.ok(p.calls.slice(0, at).some(m => m === 'eth_accounts' || m === 'eth_requestAccounts'),
    `the switch came before the account was returned: ${p.calls.join(', ')}`);
  assert.equal(h.Wallet.acc(), ACCOUNT, 'and the account is still what the press was for');
});

test('a press with the wallet already on this chain asks for nothing', async () => {
  const p = prov('io.metamask', { chainId: '0xaa36a7' });          // wallet on Sepolia
  const h = await load({ injected: p, pageChain: 11155111 });
  await h.Wallet.discover();

  await h.press();

  assert.equal(switches(p), 0, 'there is nothing to switch to');
});

test('a remembered wallet on load asks for nothing — never a prompt on arrival', async () => {
  /* The case the ruling is explicit about: "a prompt nobody asked for on arrival is worse than the
     bar". `Wallet.discover()` is the boot path; it finds the stored pick and reads the account itself. */
  const p = prov('io.metamask', { chainId: '0x14a34' });           // remembered, and on the wrong chain
  const h = await load({ announce: [announced(p)], stored: { [Model.storeKey('wallet')]: 'io.metamask' }, pageChain: 11155111 });

  await h.Wallet.discover();

  assert.equal(h.Wallet.acc(), ACCOUNT, 'the wallet is reconnected silently, as before');
  assert.equal(switches(p), 0, 'and asked for no switch: nobody pressed anything');
});

test('a declined switch leaves the page connected and says nothing more', async () => {
  const p = prov('io.metamask', { chainId: '0x14a34', refuseSwitch: 4001 });
  const h = await load({ injected: p, pageChain: 11155111 });
  await h.Wallet.discover();

  await assert.doesNotReject(() => h.press(), 'a decline is an answer, not a page error');

  assert.equal(switches(p), 1, 'asked once and not again');
  assert.equal(h.Wallet.acc(), ACCOUNT, 'the account the press was for survives the refusal');
  assert.equal(h.nm.hidden, true, 'nothing is opened over the page: the bar already says what is wrong');
  assert.equal(h.nm.lastElementChild.textContent, '', 'and a decline needs no sentence of its own');
});

test('a wallet that does not know the chain gets the wording it always had (4902)', async () => {
  const p = prov('io.metamask', { chainId: '0x14a34', refuseSwitch: 4902 });
  const h = await load({ injected: p, pageChain: 11155111 });
  await h.Wallet.discover();

  await assert.doesNotReject(() => h.press());

  assert.equal(switches(p), 1);
  assert.equal(h.Wallet.acc(), ACCOUNT);
  assert.match(h.nm.lastElementChild.textContent, /doesn't know sepolia/,
    'the existing unknown-chain sentence, not a new one invented for this path');
  assert.equal(h.nm.hidden, false, 'which is shown where that sentence has always been shown');
});

test('the switch is asked for through the page\'s own switchChain, not a second copy of it', async () => {
  /* A press and the bar's button must behave the same way, because they are the same function: two
     copies would drift, and the decline and 4902 wordings above would stop being the page's. */
  const PRESSED = block('async function pressed');
  assert.match(PRESSED, /await switchChain\(\)/,
    'pressed must reuse switchChain, so a press and the bar\'s button cannot diverge');
  assert.match(PRESSED, /if \(wrongChain\(\)\)/, 'and ask only when the wallet is elsewhere');
});

test('after an accepted switch the page reloads and comes back connected, asking nothing', async () => {
  /* The architect's question, measured rather than reasoned: what the `chainChanged` reload does on
     the other side of an accepted switch. Two halves, because the answer is only useful if both hold.

     First the reload happens at all: `chainChanged` reloads when the chain actually changed, and it is
     that handler — not `pressed` — which notices, since the wallet emits the event after it accepts.

     Then the page that comes back must not ask again. It arrives at `Wallet.discover()`, finds the pick it
     stored during the press, reads the account silently, and never reaches `pressed()`. Without the
     store write that would be an infinite prompt: connect, switch, reload, prompt again. */
  const p = prov('io.metamask', { chainId: '0x14a34' });
  const first = await load({ announce: [announced(p)], pageChain: 11155111 });
  await first.Wallet.discover();

  await first.pick('io.metamask');                    // the press, through the wallet menu
  assert.equal(switches(p), 1, 'the press asked for the switch');
  assert.equal(first.reloads.length, 0, 'and nothing has reloaded yet: the wallet has not spoken');

  // What the wallet does on acceptance.
  p.emit('chainChanged', '0xaa36a7');
  assert.equal(first.reloads.length, 1, 'the chain changed, so the page reloads — one reload, not a loop');

  // The page that comes back: same store, everything else built again, and now on the page's chain.
  const after = prov('io.metamask', { chainId: '0xaa36a7' });
  const second = await load({ announce: [announced(after)], kv: first.stored, pageChain: 11155111 });
  await second.Wallet.discover();

  assert.equal(second.Wallet.acc(), ACCOUNT, 'it comes back connected');
  assert.equal(switches(after), 0, 'and asks for nothing: the reload is not a press');
  assert.equal(second.reloads.length, 0, 'nor does it reload again, which would be the loop #341 is about');
  /* **What the silent path asks the wallet for: the account and the chain, and nothing that
     prompts.** wallet.js's `discover` reads the chain itself; neither read shows a dialog. */
  assert.deepEqual([...new Set(after.calls)], ['eth_accounts', 'eth_chainId'],
    `the reconnect asks for the account and the chain and nothing else: ${after.calls.join(', ')}`);
});
