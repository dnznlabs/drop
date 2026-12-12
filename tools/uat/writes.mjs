/* Criterion 9's wallet rows that are the engineer's (#111, decision 47), each sent by the served page
   through the injected wallet (`provider.mjs`) and read back from the chain. A row that needs a step
   the page does not take — minting the faucet token, paying a token into a drop, an operator's
   `credit`, the stranger's gas — does it with `cast` and says so in what it returns, so no hash is
   counted as the page's that was not.

   State (the drops made, the hashes, the stranger's key name) is kept outside the repository, in
   `$DROP_UAT_STATE` (default `~/.config/drop-uat`), so a run that stops at a row that is not the
   engineer's resumes rather than repeating what landed. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { CHAINS, DNZN, VAULT, FACTORY, ENGINEER, Eth, Model, Miss, eq, has, truthy, until, snapshot, allocationOf, call, rpc, viewText, text, open } from './lib.mjs';
import { wallet, castSend, castCall, receipt, ENGINEER_KEY, CAST } from './provider.mjs';

/* Decision 46's token: a 6-decimal faucet token on Sepolia, its address read from the issuer on the
   day. Aave's v3 Sepolia market lists it as `USDC_UNDERLYING` in its address book
   (bgd-labs/aave-address-book, `src/AaveV3Sepolia.sol`, read 2026-12-11), and the market's `FAUCET`
   mints it to anyone, which is what lets a script fund the drop. */
export const TOKEN = { address: '0x94a9D9AC8a22534E3FaCa9F4e7F2E2cf85d5E4C8', faucet: '0xC959483DBa39aa9E78757139af0e9a2EDEb3f42D', decimals: 6, symbol: 'USDC' };

const STATE_DIR = process.env.DROP_UAT_STATE || `${process.env.HOME}/.config/drop-uat`;
const ME = { address: ENGINEER, key: ENGINEER_KEY };
/* Deterministic recipients that nobody holds a key for, so a row's address says which row it is. */
const who = tag => Eth.checksum('0x' + Eth.keccak(Eth.utf8(`drop#112/${tag}`)).slice(-40));
const wei = (n, dec = 18) => Model.units(String(n), dec);

function load(chainId) {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  const f = path.join(STATE_DIR, `112-${chainId}.json`);
  const s = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { rows: {} };
  s.save = () => fs.writeFileSync(f, JSON.stringify({ ...s, save: undefined }, null, 2), { mode: 0o600 });
  return s;
}
const log = (row, o) => console.log(`✓ ${row.padEnd(18)} ${JSON.stringify(o)}`);
const stop = (row, waits) => console.log(`⏸ ${row.padEnd(18)} waits for: ${waits}`);

/** The stranger: a key generated for this run into foundry's keystore, its password a random file
    beside the state. Neither is ever printed. Its address is not a vault owner, not the Creator key
    and not the engineer (criterion 9, as #111 amends it); checked, not assumed. */
function stranger(state, chainId) {
  const pass = path.join(STATE_DIR, 'stranger.pass'), name = 'drop-uat-112-stranger';
  const store = `${process.env.HOME}/.foundry/keystores`;
  if (!fs.existsSync(path.join(store, name))) {
    fs.writeFileSync(pass, crypto.randomBytes(24).toString('hex'), { mode: 0o600 });
    execFileSync(CAST, ['wallet', 'new', store, name], { env: { ...process.env, CAST_PASSWORD: fs.readFileSync(pass, 'utf8') }, stdio: 'ignore' });
  }
  const address = Eth.checksum(execFileSync(CAST, ['wallet', 'address', '--account', name, '--password-file', pass], { encoding: 'utf8' }).trim());
  return { address, key: { account: name, passfile: pass } };
}

/* The page's write status line (`#txs .status`) is re-rendered when the view re-reads after a write,
   so its lines are recorded as they happen rather than polled (rake's `watchTx`). */
async function watch(page) {
  await page.evaluate(() => {
    window.__tx = [];
    const grab = () => { const el = document.querySelector('#txs .status'); if (el) { const t = el.textContent.replace(/\s+/g, ' ').trim(); if (t && window.__tx.at(-1) !== t) window.__tx.push(t); } };
    if (window.__txObs) window.__txObs.disconnect();
    window.__txObs = new MutationObserver(grab);
    window.__txObs.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
}
const txLines = page => page.evaluate(() => window.__tx || []);

/** Presses the control at `sel` (or holds it, for the three-second controls) and waits for the
    page's transaction to land: one new entry in `page.sent`, its receipt read back with `cast`, and
    the page's own line saying `landed`. A refusal on the page's line ends the row with its words. */
async function press(page, chainId, sel, row, { hold = false, n = 1 } = {}) {
  const before = page.sent.length;
  await watch(page);
  const b = page.locator(sel).first();
  await b.waitFor({ state: 'visible', timeout: 60000 });
  await until(`${row}: ${sel} enabled`, async () => !(await b.isDisabled()), { ms: 60000 });
  if (hold) {
    await b.scrollIntoViewIfNeeded(); const box = await b.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.waitForTimeout(3600); await page.mouse.up();
  } else await b.click();
  await until(`${row}: the page sends`, async () => {
    const bad = (await txLines(page)).find(l => /fail|revert|refus|could not|rejected|short/i.test(l) && !/landed/.test(l));
    if (bad) throw new Miss(row, 'the page refused the write', bad, 'a landed transaction');
    return page.sent.length >= before + n;
  }, { ms: 240000, every: 1000 });
  const sent = page.sent.slice(before);
  for (const s of sent) {
    const r = await receipt(chainId, s.hash);
    eq(row, `${s.hash} status`, r.status, '0x1');
  }
  await until(`${row}: the page says landed`, async () => (await txLines(page)).some(l => /landed in block/.test(l)), { ms: 120000 });
  return sent;
}

/** The header's account button shows the wallet's account once the page has it. */
const connected = (page, address) => until('the wallet is connected', async () =>
  (await page.$$eval('button', els => els.map(e => e.innerText.trim()))).includes(`${address.slice(0, 6)}…${address.slice(-4)}`), { ms: 60000 });

/** Opens `#/drops/<addr>` as `who` and waits for the drop's own heading. */
async function dropPage(browser, chainId, addr, as = ME) {
  const page = await open(browser, chainId, `#/drops/${addr}`, { init: p => wallet(p, chainId, as) });
  await until('the drop page', async () => (await page.locator('.drop h1').count()) > 0, { ms: 120000 });
  await connected(page, as.address);
  return page;
}
async function openEditor(page, mode) {
  if (!(await page.locator('#a-text, #s-text, #r-text').count())) await page.click('#o-add');
  await page.click(`[data-mode="${mode}"]`);
}
/** Fills one of the three paste editors and sends it. */
async function paste(page, chainId, mode, lines, row) {
  await openEditor(page, mode);
  const id = { add: '#a-text', set: '#s-text', revoke: '#r-text' }[mode];
  await page.fill(id, lines.join('\n'));
  await page.dispatchEvent(id, 'input');
  return press(page, chainId, `[data-send="${mode}"]`, row);
}

/** `#/create` from the page: name, token, seed, and the salt index the page offers. Returns the
    address the receipt's `Created` log names, which is where the page then goes. */
async function create(browser, chainId, { name, token = '', seed = '' }, row) {
  const page = await open(browser, chainId, '#/create', { init: p => wallet(p, chainId, ME) });
  await page.waitForSelector('#c-name');
  await connected(page, ENGINEER);
  if (token) { await page.fill('#c-token', token); await page.dispatchEvent('#c-token', 'change'); await until('the token line', async () => /USDC/.test(await text(page, '#c-tokenres'))); }
  await page.fill('#c-name', name); await page.dispatchEvent('#c-name', 'input');
  if (seed) { await page.fill('#c-dep', seed); await page.dispatchEvent('#c-dep', 'input'); }
  /* The page offers salt #1 and refuses a taken one rather than moving on, so the first free index
     is found the way the page checks it, by `predict` and the code there, and typed in. */
  let n = 1;
  for (;; n++) {
    const [at] = await call(chainId, FACTORY, 'predict(bytes32)', [Model.salt(ENGINEER, n)], ['address']);
    if ((await rpc(chainId, 'eth_getCode', [at, 'latest'])) === '0x') break;
  }
  await page.fill('#c-n', String(n)); await page.dispatchEvent('#c-n', 'input');
  const [s] = await press(page, chainId, '#c-deploy', row);
  const drop = await until('the page opens the new drop', async () => { const m = /#\/drops\/(0x[0-9a-fA-F]{40})/.exec(page.url()); return m && m[1]; }, { ms: 120000 });
  const snap = await snapshot(chainId, drop);
  eq(row, 'name', snap.name, name);
  eq(row, 'owner', snap.owner, ENGINEER);
  await page.context().close();
  return { drop, create: s.hash, block: s.block };
}

/* ── the rows ─────────────────────────────────────────────────────────────────────────────────── */

const ROWS = {};

/* An ERC-20 drop of decision 46's token, a row for the stranger, and the stranger's claim. */
ROWS.erc20 = async (browser, chainId, st) => {
  const r = st.rows.erc20 ||= {};
  const s = stranger(st, chainId);
  for (const bad of [ENGINEER, '0x357836fFcB45307FA7ff2A574F505753c961902B', '0x68e0741D8d693e14BF56914567eADdC130b186eE'])
    if (s.address.toLowerCase() === bad.toLowerCase()) throw new Miss('erc20', 'the stranger', s.address, 'not a vault owner, the Creator key or the engineer');
  const owners = (await castCall(chainId, [VAULT, 'getOwners()(address[])'])).toLowerCase();
  if (owners.includes(s.address.slice(2).toLowerCase())) throw new Miss('erc20', 'the stranger is a vault owner', s.address, 'not one');
  r.stranger = s.address;
  if (!r.drop) Object.assign(r, await create(browser, chainId, { name: 'uat #112 · ERC-20, claimed by a stranger', token: TOKEN.address }, 'erc20 create'));
  st.save();
  const amount = wei('2.5', TOKEN.decimals);
  /* Funding: the faucet mints to the engineer, and the engineer pays the drop, because the page's
     seed is ETH only and a token drop is paid by a transfer (`app/src/index.html`, the seed field). */
  if (!r.mint) r.mint = (await castSend(chainId, ME.key, ME.address, [TOKEN.faucet, 'mint(address,address,uint256)', TOKEN.address, ENGINEER, String(wei('10', TOKEN.decimals))])).transactionHash;
  if (!r.pay) r.pay = (await castSend(chainId, ME.key, ME.address, [TOKEN.address, 'transfer(address,uint256)', r.drop, String(wei('5', TOKEN.decimals))])).transactionHash;
  if (!r.gas) r.gas = (await castSend(chainId, ME.key, ME.address, [s.address, '--value', String(wei('0.0005'))])).transactionHash;
  st.save();
  if (!r.add) {
    const page = await dropPage(browser, chainId, r.drop);
    const [a] = await paste(page, chainId, 'add', [`${s.address} 2.5`], 'erc20 add');
    r.add = a.hash; st.save(); await page.context().close();
  }
  const e0 = await allocationOf(chainId, r.drop, s.address);
  eq('erc20', 'the stranger\'s allocation', e0.allocated, amount);
  if (!r.claim) {
    const bal0 = BigInt(await castCall(chainId, [TOKEN.address, 'balanceOf(address)(uint256)', s.address]).then(x => x.split(' ')[0]));
    const page = await dropPage(browser, chainId, r.drop, s);
    const [c] = await press(page, chainId, '[data-send="claim"]', 'erc20 claim');
    r.claim = c.hash; r.claimFrom = s.address; st.save(); await page.context().close();
    const bal1 = BigInt(await castCall(chainId, [TOKEN.address, 'balanceOf(address)(uint256)', s.address]).then(x => x.split(' ')[0]));
    eq('erc20', 'the stranger\'s token balance rose by the entry', bal1 - bal0, amount);
  }
  const e = await allocationOf(chainId, r.drop, s.address);
  eq('erc20', 'claimed equals allocated', e.claimed, e.allocated);
  log('erc20', { drop: r.drop, stranger: s.address, create: r.create, mint: r.mint, pay: r.pay, gas: r.gas, add: r.add, claim: r.claim, allocated: String(e.allocated), claimed: String(e.claimed) });
};

/* Every write control once, on an ETH drop the engineer owns. */
ROWS.controls = async (browser, chainId, st) => {
  const r = st.rows.controls ||= {};
  const [A, B, C, D] = ['A', 'B', 'C', 'D'].map(who);
  if (!r.drop) Object.assign(r, await create(browser, chainId, { name: 'uat #112 · every write control', seed: '0.002' }, 'controls create'));
  st.save();
  let page = await dropPage(browser, chainId, r.drop);
  const step = async (k, fn) => { if (r[k]) return; r[k] = (await fn()).map(x => x.hash).join(','); st.save(); await page.context().close(); page = await dropPage(browser, chainId, r.drop); };
  await step('add', () => paste(page, chainId, 'add', [`${A} 0.0003`, `${B} 0.0002`, `${C} 0.0001`], 'controls add'));
  eq('controls', 'A listed', (await allocationOf(chainId, r.drop, A)).allocated, wei('0.0003'));
  await step('set', () => paste(page, chainId, 'set', [`${B} 0.0004`], 'controls set'));
  eq('controls', 'B set to 0.0004', (await allocationOf(chainId, r.drop, B)).allocated, wei('0.0004'));
  await step('revoke', () => paste(page, chainId, 'revoke', [C], 'controls revoke'));
  truthy('controls', 'C revoked', (await allocationOf(chainId, r.drop, C)).revokedAt !== 0n);
  await step('setOperator', async () => {
    await page.click('#ops summary');
    await page.fill('#o-op', ENGINEER); await page.dispatchEvent('#o-op', 'input');
    return press(page, chainId, '[data-send="opon"]', 'controls setOperator');
  });
  eq('controls', 'the engineer is an operator', (await castCall(chainId, [r.drop, 'isOperator(address)(bool)', ENGINEER])), 'true');
  /* The page names operators and never acts as one (decision 25), so the operator's `credit` is a
     `cast send`; the page's part is to show it, which the activity row below asserts. */
  /* A pooled endpoint can answer from a node a block behind the receipt, and `cast` estimates the
     credit there; so the operator is read until it holds, and the credit waits a block. */
  await until('the operator, on the node that estimates', async () => (await castCall(chainId, [r.drop, 'isOperator(address)(bool)', ENGINEER])) === 'true', { ms: 60000, every: 3000 });
  if (!r.credit) await new Promise(res => setTimeout(res, 15000));
  if (!r.credit) { r.credit = (await castSend(chainId, ME.key, ME.address, [r.drop, 'credit(address,uint256)', D, String(wei('0.0001')), '--value', String(wei('0.0001'))])).transactionHash; st.save(); }
  eq('controls', 'D credited', (await allocationOf(chainId, r.drop, D)).allocated, wei('0.0001'));
  await step('claimFor', () => press(page, chainId, `[data-send="cf:${A}"]`, 'controls claimFor'));
  const a = await allocationOf(chainId, r.drop, A);
  eq('controls', 'A claimed for', a.claimed, a.allocated);
  await until('the credit in the activity', async () => /credited/.test(await text(page, '#acts')), { ms: 120000 });
  await step('freeze', async () => {
    await page.click('#freeze summary');
    for (const i of [0, 1]) await page.check(`[data-fack="${i}"]`);
    return press(page, chainId, '[data-send="freeze"]', 'controls freeze', { hold: true });
  });
  eq('controls', 'frozen', (await snapshot(chainId, r.drop)).frozen, true);
  await page.context().close();
  log('controls', { drop: r.drop, create: r.create, add: r.add, set: r.set, revoke: r.revoke, setOperator: r.setOperator, credit: `${r.credit} (cast, as the operator)`, claimFor: r.claimFor, freeze: r.freeze });
};

/* `sweep` on a drop whose deadline has passed. The page's create takes a deadline a day out at the
   least (`Model.dateToDeadline`), so this drop is created with `cast` with a deadline minutes away;
   its row is added and its sweep sent by the page. */
ROWS.sweep = async (browser, chainId, st) => {
  const r = st.rows.sweep ||= {};
  if (!r.drop) {
    const salt = ENGINEER + crypto.randomBytes(12).toString('hex');
    const deadline = Math.floor(Date.now() / 1000) + 180;
    const [predicted] = await call(chainId, FACTORY, 'predict(bytes32)', [salt], ['address']);
    const c = await castSend(chainId, ME.key, ME.address, [FACTORY, 'create(string,address,address,uint32,bool,bytes32)', 'uat #112 · sweep past the deadline', '0x0000000000000000000000000000000000000000', ENGINEER, String(deadline), 'false', salt, '--value', String(wei('0.0003'))]);
    Object.assign(r, { drop: predicted, create: `${c.transactionHash} (cast: a deadline under a day)`, deadline });
    st.save();
  }
  let page = await dropPage(browser, chainId, r.drop);
  if (!r.add) { r.add = (await paste(page, chainId, 'add', [`${who('E')} 0.0001`], 'sweep add')).map(x => x.hash).join(','); st.save(); }
  await until('the deadline to pass on chain', async () => Number((await rpc(chainId, 'eth_getBlockByNumber', ['latest', false])).timestamp) > r.deadline + 15, { ms: 600000, every: 5000 });
  await page.context().close();
  page = await dropPage(browser, chainId, r.drop);
  if (!r.sweep) { r.sweep = (await press(page, chainId, '[data-send="sweepall"]', 'sweep')).map(x => x.hash).join(','); st.save(); }
  eq('sweep', 'balance after', BigInt(await rpc(chainId, 'eth_getBalance', [r.drop, 'latest'])), 0n);
  await page.context().close();
  log('sweep', { drop: r.drop, create: r.create, add: r.add, sweep: r.sweep });
};

/* CF-16: DNZN's drop, owned by the Ops vault, read by one of the vault's owners, hands back
   calldata with the drop's address beside it. Nothing is sent. */
ROWS.cf16 = async (browser, chainId, st) => {
  const page = await dropPage(browser, chainId, DNZN);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.click('#ops summary');
  await page.fill('#o-op', who('op')); await page.dispatchEvent('#o-op', 'input');
  await page.click('[data-cd="opon"]');
  const slot = await until('the calldata slot', async () => { const t = await viewText(page); return /submit it to this drop/.test(t) ? t : false; });
  has('cf16', 'the target beside the calldata', slot, `submit it to this drop, ${DNZN}`);
  eq('cf16', 'nothing was sent', page.sent.length, 0);
  await page.context().close();
  log('cf16', { drop: DNZN, shown: /(copied · \d+ bytes|clipboard refused)[^·]*· submit it to this drop, 0x[0-9a-fA-F]{40}/.exec(slot)?.[0] });
};

/* The vault's claim, up to the pause: an ETH drop with the Ops vault as a row, and the `claim()`
   proposal's digest. Signing waits for the Product Owner's word in session (#112). */
ROWS.vault = async (browser, chainId, st) => {
  const r = st.rows.vault ||= {};
  if (!r.drop) Object.assign(r, await create(browser, chainId, { name: 'uat #112 · the Ops vault claims', seed: '0.0005' }, 'vault create'));
  st.save();
  if (!r.add) { const page = await dropPage(browser, chainId, r.drop); r.add = (await paste(page, chainId, 'add', [`${VAULT} 0.0002`], 'vault add')).map(x => x.hash).join(','); st.save(); await page.context().close(); }
  eq('vault', 'the vault listed', (await allocationOf(chainId, r.drop, VAULT)).allocated, wei('0.0002'));
  const data = Eth.enc('claim()', []);
  const nonce = Number((await castCall(chainId, [VAULT, 'nonce()(uint32)'])).split(' ')[0]);
  const digest = await castCall(chainId, [VAULT, 'getTransactionHash(address,uint256,bytes,uint32)(bytes32)', r.drop, '0', data, String(nonce)]);
  Object.assign(r, { data, nonce, digest }); st.save();
  log('vault', { drop: r.drop, create: r.create, add: r.add, target: r.drop, value: 0, data, nonce, digest });
  stop('vault claim', `Denizen's word in session before Elanik signs and proposes nonce ${nonce} (digest ${digest}); then his signature, the 900 seconds, and executeQueued`);
};

/* Two claimable rows for the address the Product Owner names, left unclaimed for his device runs. */
ROWS.device = async (browser, chainId, st, { arg }) => {
  const r = st.rows.device ||= {};
  const addr = arg('device');
  if (!addr) return stop('device rows', 'the address Denizen names for his desktop and phone runs (--device 0x…)');
  r.address = Eth.checksum(addr);
  for (const k of ['one', 'two']) {
    const d = r[k] ||= {};
    if (!d.drop) Object.assign(d, await create(browser, chainId, { name: `uat #112 · his ${k === 'one' ? 'desktop' : 'phone'} claim`, seed: '0.0003' }, `device ${k} create`));
    st.save();
    if (!d.add) { const page = await dropPage(browser, chainId, d.drop); d.add = (await paste(page, chainId, 'add', [`${r.address} 0.0001`], `device ${k} add`)).map(x => x.hash).join(','); st.save(); await page.context().close(); }
    const e = await allocationOf(chainId, d.drop, r.address);
    eq('device', `${k}: claimable`, e.allocated > 0n && e.claimed === 0n && e.revokedAt === 0n, true);
  }
  log('device', { address: r.address, desktop: r.one, phone: r.two });
  stop('device rows', 'his desktop and phone claims');
};

/* Base Sepolia: create, add, claim, the claim being the engineer's own row. */
ROWS.base = async (browser, chainId, st) => {
  const r = st.rows.base ||= {};
  if (!r.drop) Object.assign(r, await create(browser, chainId, { name: 'uat #112 · create, add, claim', seed: '0.0003' }, 'base create'));
  st.save();
  if (!r.add) { const page = await dropPage(browser, chainId, r.drop); r.add = (await paste(page, chainId, 'add', [`${ENGINEER} 0.0001`, `${who('F')} 0.0001`], 'base add')).map(x => x.hash).join(','); st.save(); await page.context().close(); }
  if (!r.claim) { const page = await dropPage(browser, chainId, r.drop); r.claim = (await press(page, chainId, '[data-send="claim"]', 'base claim')).map(x => x.hash).join(','); st.save(); await page.context().close(); }
  const e = await allocationOf(chainId, r.drop, ENGINEER);
  eq('base', 'claimed equals allocated', e.claimed, e.allocated);
  log('base', { drop: r.drop, create: r.create, add: r.add, claim: r.claim });
};

const ORDER = { 11155111: ['erc20', 'controls', 'sweep', 'cf16', 'vault', 'device'], 84532: ['base'] };

export async function run(browser, chainId, { rows, arg }) {
  const st = load(chainId);
  const list = rows.length ? rows : ORDER[chainId];
  for (const id of list) if (!ORDER[chainId].includes(id)) throw new Error(`no row ${id} on ${CHAINS[chainId].name} (${ORDER[chainId].join(', ')})`);
  console.log(`write · ${CHAINS[chainId].name} · ${CHAINS[chainId].base} · ${new Date().toISOString()} · state ${STATE_DIR}`);
  for (const id of list) await ROWS[id](browser, chainId, st, { arg });
}
