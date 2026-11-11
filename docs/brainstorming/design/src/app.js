'use strict';
/* ---- build-time constants (mock values) ----------------------------------------------------- */
const CFG = { chainId: 1, version: 'v0.1 · mock', factory: '0x0000000000000000000000000000000000000000', app: '0x0000000000000000000000000000000000000000' };
const CHAINS = { 1: 'mainnet', 10: 'op mainnet', 8453: 'base', 6342: 'mega', 46: 'robinhood', 11155111: 'sepolia', 84532: 'base sepolia', 31337: 'anvil' };
const EXPLORER = { 1: 'https://etherscan.io', 10: 'https://optimistic.etherscan.io', 8453: 'https://basescan.org', 11155111: 'https://sepolia.etherscan.io', 84532: 'https://sepolia.basescan.org' };
const ZERO = '0x' + '0'.repeat(40);
const REPO = 'https://github.com/dnznlabs/drop', SITE = 'https://dnzn.dev';
const ICON = {
  github: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>',
  robot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2h8l2 4H6L8 2z"/><rect x="4" y="6" width="16" height="10" rx="2"/><circle cx="9" cy="11" r="2" fill="currentColor"/><circle cx="15" cy="11" r="2" fill="currentColor"/><path d="M6 16l-2 6h4l1-3h6l1 3h4l-2-6"/></svg>',
};
const iconLink = (href, icon, label, text) => `<a class="ico" href="${href}" target="_blank" rel="noopener" aria-label="${label}">${ICON[icon]}${text ? `<span>${text}</span>` : ''}</a>`;
document.getElementById('ver').textContent = `dnzn labs · ${CFG.version}`;
document.getElementById('flinks').innerHTML = iconLink(REPO, 'github', 'source on GitHub') + iconLink(SITE, 'robot', 'dnzn.dev');

/* ---- demo chain ------------------------------------------------------------------------------ */
/* Stands in for the provider. Amounts are token units as numbers, not wei; the real app carries BigInt
   through Model.wei / amt, and this file only has to print them. */
const A = {
  OPS: '0x7A31d29Cb04511bE0a662020E7C4a5D2010a9e04', MSIG: '0x5Fc30bAe77D410f2C96eD1a84b52C09eEfa188B1',
  ME: '0x44C1e09bE7aa04c17bF3902dD48CbA1004Ee81bD', GRIT: '0x6712F0C33Da410dD5cE9b1a6703126409C77aE58',
  QUEUE: '0x5e1Fa3C9b1A67f2e8C3b90d1d2F4b8E0aC410dD5', DISTRO: '0x1d2F4b8E0aC410dD5CE9b1A67f2e8C3b90d1a3C9',
  D1: '0xD1a7bF3902dD48CbA10Fe66e5D219aa04c17e5F2', D2: '0xD2c9E58C33Da410dD5cE9b1a670312640F9e2F01', D3: '0xD3f1A67f2e8C3b90d1d2F4b8E0aC410dD5e1Fa3C', D4: '0xD4b8E0aC410dD5CE9b1A67f2e8C3b90d1a3C91d2',
};
const NAMED = new Map([[A.OPS, 'ops.wei'], [A.MSIG, 'msig.wei'], [A.ME, 'dnzn.wei'], [A.GRIT, 'grit.wei'], [A.QUEUE, 'keeper queue'], [A.DISTRO, 'distro.wei']].map(([a, n]) => [a.toLowerCase(), n]));
const MIN = 60, HOUR = 3600, DAY = 86400;
const now0 = Math.floor(Date.now() / 1000);
let BLOCK = 23412871;
/* Deterministic fake recipients so the roster has people in it. */
const fakeAddr = i => { let h = ''; let x = 0x9e3779b9 ^ (i * 2654435761 >>> 0); for (let k = 0; k < 40; k++) { x = (x * 1103515245 + 12345) >>> 0; h += (x >>> 28).toString(16); } return '0x' + h; };
const ent = (o) => ({ claimed: false, revoked: false, claimedAt: 0, ...o });
const roster = (n, claimedPct, amounts, revoked) => Array.from({ length: n }, (_, i) => ent({ addr: fakeAddr(i + 1), amount: amounts(i), claimed: (i * 37) % 100 < claimedPct, revoked: (revoked || []).includes(i) }));
const DROPS = {
  [A.D1]: { addr: A.D1, name: 'grit · season one', token: A.GRIT, sym: 'GRIT', dec: 0, owner: A.MSIG, deadline: 0, frozen: false, operators: [], balance: 4200, entries: [
    ...roster(23, 40, i => [120, 80, 200, 50, 150][i % 5]),
    ent({ addr: A.ME, amount: 180, claimed: false }),
  ], activity: [
    { kind: 'claimed', what: '120 GRIT → 0x3a9f…1c2e', block: 23410211 },
    { kind: 'added', what: '24 recipients · 2,780 GRIT allocated', block: 23398120 },
    { kind: 'seeded', what: '4,200 GRIT from msig.wei', block: 23398100 },
  ] },
  [A.D2]: { addr: A.D2, name: 'ward mint refunds', token: ZERO, sym: 'ETH', dec: 4, owner: A.MSIG, deadline: now0 + 21 * DAY, frozen: true, operators: [], balance: 0.1850, entries: roster(37, 70, i => [0.005, 0.01, 0.005, 0.005, 0.015][i % 5]), activity: [
    { kind: 'claimed', what: 'Ξ0.0050 → 0x71c0…9ae2', block: 23411900 },
    { kind: 'frozen', what: 'table frozen by the owner · 37 recipients', block: 23402233 },
    { kind: 'added', what: '37 recipients · Ξ0.2550 allocated', block: 23402230 },
    { kind: 'seeded', what: 'Ξ0.2550 from msig.wei', block: 23402200 },
  ] },
  [A.D3]: { addr: A.D3, name: 'keeper rewards', token: ZERO, sym: 'ETH', dec: 4, owner: A.MSIG, deadline: 0, frozen: false, operators: [A.QUEUE], balance: 0.0314, entries: [
    ent({ addr: A.ME, amount: 0.0120, claimed: false }), ent({ addr: fakeAddr(901), amount: 0.0060, claimed: false }), ent({ addr: fakeAddr(902), amount: 0.0040, claimed: true }), ent({ addr: fakeAddr(903), amount: 0.0020, claimed: false, revoked: true }),
  ], activity: [
    { kind: 'credited', what: 'Ξ0.0020 → dnzn.wei · by keeper queue · run #0', block: 23412860 },
    { kind: 'credited', what: 'Ξ0.0020 → dnzn.wei · by keeper queue · run #0', block: 23398120 },
    { kind: 'claimed', what: 'Ξ0.0040 → 0x8e1a…77b0', block: 23391002 },
    { kind: 'revoked', what: '0xc02d…4e19 · Ξ0.0020 back to free', block: 23380011 },
    { kind: 'operator', what: 'keeper queue may credit', block: 23320400 },
  ] },
  [A.D4]: { addr: A.D4, name: 'test drop', token: ZERO, sym: 'ETH', dec: 4, owner: A.MSIG, deadline: 0, frozen: false, operators: [], balance: 0, entries: [], activity: [] },
};
Object.values(DROPS).forEach(d => d.entries.forEach(e => { if (e.claimed) e.claimedAt = now0 - ((parseInt(e.addr.slice(-3), 16) % 20) + 1) * DAY; }));

/* ---- text ------------------------------------------------------------------------------------ */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const short = a => a ? a.slice(0, 6) + '…' + a.slice(-4) : '';
const cname = id => CHAINS[id] || 'chain ' + id;
const eth = n => 'Ξ' + Number(n).toFixed(4);
const secs = () => Math.floor(Date.now() / 1000);
const isAddr = v => /^0x[0-9a-fA-F]{40}$/.test(v);
const dur = s => { const d = Math.floor(s / DAY), h = Math.floor((s % DAY) / HOUR), m = Math.round((s % HOUR) / MIN); return d ? `${d}d${h ? ' ' + h + 'h' : ''}` : h ? `${h}h${m ? ' ' + m + 'm' : ''}` : `${m}m`; };
const countdown = t => { const left = t - secs(); if (left <= 0) return null; const d = Math.floor(left / DAY), h = Math.floor((left % DAY) / HOUR), m = Math.floor((left % HOUR) / MIN), s = left % MIN; return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`; };
const ago = t => { const s = secs() - t; return s >= DAY ? `${Math.floor(s / DAY)}d ago` : s >= HOUR ? `${Math.floor(s / HOUR)}h ago` : `${Math.floor(s / MIN)}m ago`; };
const parseDur = text => { const m = /^(\d+)\s*(d|h|m|s)?$/i.exec(String(text == null ? '' : text).trim()); return m ? Number(m[1]) * ({ d: DAY, h: HOUR, m: MIN, s: 1 })[(m[2] || 's').toLowerCase()] : null; };
const COPY = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><g class="i-c"><rect x="4" y="4" width="6.5" height="6.5"/><path d="M8 2.5v-1H1.5V8h1"/></g><path class="i-k" d="M2 6.5l2.5 2.5 5-6"/></svg>';
const xlink = (kind, v, text) => EXPLORER[CFG.chainId] ? `<a class="xl" href="${EXPLORER[CFG.chainId]}/${kind}/${v}" target="_blank" rel="noopener" title="open in explorer">${text}</a>` : '';
const ext = (kind, v, text) => {
  const known = kind === 'address' ? NAMED.get(String(v).toLowerCase()) : null;
  return `<span title="${v}">${known ? esc(known) : text}</span><span class="cp" role="button" tabindex="0" title="copy" aria-label="copy ${v}" data-copy="${v}">${COPY}</span>` + (kind !== 'hash' ? ` ${xlink(kind, v, '↗')}` : '');
};
async function copyClick(e) {
  const el = e.target.closest('.cp');
  if (!el || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); e.stopPropagation();
  try { await navigator.clipboard.writeText(el.dataset.copy); } catch (err) {}
  el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1200);
}
addEventListener('click', copyClick, true); addEventListener('keydown', copyClick, true);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const recents = () => { try { const r = JSON.parse(store.get('drop.recent') || '[]'); return Array.isArray(r) ? r.filter(isAddr) : []; } catch (e) { return []; } };
const addRecent = a => store.set('drop.recent', JSON.stringify([a, ...recents().filter(x => x !== a)].slice(0, 8)));
const eyebrow = (text, cls) => `<div class="eyebrow${cls ? ' ' + cls : ''}">${text}</div>`;
const notice = (text, cls) => `<div class="notice${cls ? ' ' + cls : ''}">${text}</div>`;
/* A row is a div, not an <a>: its sub-line carries an explorer link, and an <a> inside an <a> is split
   by the parser. `data-go` makes the row a link anyway — one delegated handler, click or Enter. */
const row = (k, sub, n, cls, attrs) => `<div class="row${cls ? ' ' + cls : ''}"${attrs || ''}><div><b>${k}</b>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="n">${n}</div></div>`;
addEventListener('click', e => { if (e.target.closest('a,.cp')) return; const r = e.target.closest('[data-go]'); if (r) location.hash = r.dataset.go; });
addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = e.target.closest('[data-go]'); if (r) location.hash = r.dataset.go; });
const field = (lab, input, help) => `<div class="field"><div class="lab">${lab}</div>${input}${help ? `<div class="help">${help}</div>` : ''}</div>`;
const ethIn = attrs => `<span class="ethin"><span aria-hidden="true">Ξ</span><input ${attrs} inputmode="decimal"></span>`;
/* The name field, demo: a raw address stands; three names answer; `down.wei` is the registry not answering. */
async function addrField(value, res) {
  const v = String(value || '').trim();
  if (isAddr(v)) { if (res) res.textContent = ''; return v; }
  if (!v) { if (res) res.textContent = ''; return null; }
  if (res) { res.className = 'res'; res.textContent = 'resolving…'; }
  await new Promise(r => setTimeout(r, 400));
  if (v === 'down.wei') { if (res) { res.className = 'res warn'; res.textContent = 'the registry did not answer — retry, or paste the address'; } return null; }
  const hit = [...NAMED].find(([, n]) => n === v);
  if (res) { res.className = 'res' + (hit ? '' : ' bad'); res.textContent = hit ? '→ ' + short(hit[0]) : 'no such name'; }
  return hit ? Object.values(A).find(a => a.toLowerCase() === hit[0]) : null;
}
/* Amounts print in the drop's own unit: Ξ with four decimals for ETH, the symbol after a grouped
   integer for a token. One formatter, keyed by the drop. */
const amt = (d, n) => d.token === ZERO ? eth(n) : `${Number(n).toLocaleString(undefined, { maximumFractionDigits: d.dec })} ${d.sym}`;
const live = d => d.entries.filter(e => !e.revoked);
const allocated = d => live(d).reduce((s, e) => s + e.amount, 0);
const claimedSum = d => live(d).filter(e => e.claimed).reduce((s, e) => s + e.amount, 0);
const unclaimed = d => allocated(d) - claimedSum(d);
const free = d => d.balance - unclaimed(d);
const expired = d => d.deadline && secs() > d.deadline;
const round = n => +Number(n).toFixed(6);

/* ---- header ---------------------------------------------------------------------------------- */
let ACC = null;
const wm = document.getElementById('who-menu'), nm = document.getElementById('net-menu'), tm = document.getElementById('theme-menu');
function who() {
  const b = document.getElementById('who');
  b.textContent = ACC ? (NAMED.get(ACC.toLowerCase()) || short(ACC)) : 'connect';
  b.title = ACC || '';
  wm.innerHTML = `<div class="k">demo accounts — pick who you are</div>`
    + `<div data-a="${A.MSIG}"${ACC === A.MSIG && !VAULT ? ' class="on"' : ''}>msig.wei · owns the drops</div>`
    + `<div data-a="${A.ME}"${ACC === A.ME && !VAULT ? ' class="on"' : ''}>dnzn.wei · a recipient</div>`
    + `<div data-a="vault"${VAULT ? ' class="on"' : ''}>a signer on msig.wei · vault view</div>`
    + (ACC ? '<div data-a="off">disconnect</div>' : '');
  document.getElementById('netname').textContent = cname(CFG.chainId);
  nm.innerHTML = `<div class="k">This app lives on ${cname(CFG.chainId)}. Reads and transactions go through your wallet, so it has to be on the same network.</div><div class="k">wallet: ${ACC ? cname(CFG.chainId) : 'none'}</div>`;
}
let VAULT = false;   // demo: the connected account is a signer on the owner vault rather than the owner

/* ---- one write (pretend) --------------------------------------------------------------------- */
const txSay = (label, text, cls) => { const el = document.getElementById('txs'); if (el) el.innerHTML = `<div class="status${cls ? ' ' + cls : ''}">${label} · ${text}</div>`; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fakeHash = () => '0x' + [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
async function tx(label, apply, preflight) {
  if (!ACC) { txSay(label, 'connect a wallet to send', 'bad'); return { ok: false }; }
  txSay(label, 'checking the call against the chain…');
  await sleep(350);
  const bad = preflight && preflight();
  if (bad) { txSay(label, esc(bad), 'bad'); return { ok: false }; }
  const hash = fakeHash();
  txSay(label, `sent · waiting for the block · ${ext('tx', hash, short(hash))}`);
  await sleep(900);
  BLOCK += 1;
  apply(BLOCK, hash);
  txSay(label, `landed in block ${BLOCK} · ${ext('tx', hash, short(hash))}`);
  return { ok: true };
}
async function copyCalldata(data, slot) {
  try { await navigator.clipboard.writeText(data); slot.innerHTML = `<div class="status">copied · ${data.length / 2 - 1} bytes</div>`; return; } catch (e) {}
  slot.innerHTML = `<textarea class="cd" readonly rows="3" aria-label="calldata">${esc(data)}</textarea><div class="status">clipboard refused — select all and copy</div>`;
}
/* The writes a view offers, keyed by the button that carries them. `wctl` is the owner's: in the vault
   view it is calldata to copy. `sctl` is anyone's — execute is permissionless, whoever the owner is. */
const WRITES = new Map();
let VIEW = 'visitor';
function wctl(key, label, w) {
  WRITES.set(key, w);
  return VIEW === 'vault'
    ? `<button class="btn sec sm" data-copy-w="${key}"${w.locked ? ' disabled' : ''}>copy calldata for your vault</button>`
    : w.hold ? `<button class="btn sec sm hold" data-send="${key}"${w.locked ? ' disabled' : ''}><span>${label}</span></button>` : `<button class="btn${w.sec ? ' sec' : ''} sm" data-send="${key}"${w.locked ? ' disabled' : ''}>${label}</button>`;
}
function sctl(key, label, w, off) {
  WRITES.set(key, w);
  if (!ACC) return `<button class="btn off sm" disabled title="connect a wallet to send">${label}</button>`;
  return off ? `<button class="btn off sm" disabled>${label}</button>` : `<button class="btn sm" data-send="${key}">${label}</button>`;
}
function bindWrites(reload) {
  const all = () => V.querySelectorAll('[data-send],[data-copy-w]');
  V.querySelectorAll('[data-send]').forEach(b => {
    const fire = async () => {
      const w = WRITES.get(b.dataset.send);
      if (!w) return;
      all().forEach(x => { x.disabled = true; });
      const r = await tx(w.label, w.apply, w.preflight);
      if (r.ok) reload(); else all().forEach(x => { x.disabled = false; });
    };
    if (WRITES.get(b.dataset.send)?.hold) holdToFire(b, fire); else b.onclick = fire;
  });
  V.querySelectorAll('[data-copy-w]').forEach(b => { b.onclick = () => { const w = WRITES.get(b.dataset.copyW); if (w) copyCalldata(w.calldata || ('0x' + 'a1b2c3d4'.repeat(9)), document.getElementById('txs')); }; });
}
const HOLD_MS = 3000;
function holdToFire(b, fire) {
  let t = null;
  const hold = () => { if (t || b.disabled) return; b.classList.add('on'); t = setTimeout(() => { drop(); fire(); }, HOLD_MS); };
  const drop = () => { clearTimeout(t); t = null; b.classList.remove('on'); };
  const key = e => e.key === 'Enter' || e.key === ' ';
  b.onpointerdown = hold; b.onpointerup = b.onpointerleave = b.onpointercancel = drop;
  b.oncontextmenu = e => e.preventDefault();
  b.onkeydown = e => { if (key(e)) { e.preventDefault(); if (!e.repeat) hold(); } };
  b.onkeyup = e => { if (key(e)) drop(); }; b.onblur = drop;
}

/* ---- an entry's state ------------------------------------------------------------------------ */
/* What the contract would answer for one address, in the order it checks: not listed, revoked,
   claimed, the deadline, then claimable. */
function entryState(e, d) {
  if (!e) return { k: 'none', text: 'not listed' };
  if (e.revoked) return { k: 'revoked', text: 'revoked' };
  if (e.claimed) return { k: 'claimed', text: `claimed · ${ago(e.claimedAt)}` };
  if (expired(d)) return { k: 'expired', text: 'deadline passed' };
  return { k: 'open', text: 'claimable' };
}
const stCls = k => k === 'open' ? 'ok' : k === 'revoked' ? 'amber' : k === 'expired' ? 'err' : '';
const cellCls = e => e.revoked ? 'revoked' : e.claimed ? 'claimed' : '';
const entryOf = (d, a) => a ? d.entries.find(e => e.addr.toLowerCase() === a.toLowerCase()) : null;

/* ---- the roster, the ledger, the lines ------------------------------------------------------- */
const V = document.getElementById('view');
const ROSTER_MAX = 256;
function rosterHTML(d, opts) {
  const o = opts || {};
  if (!d.entries.length) return `<div class="roster${o.small ? ' sm' : ''}"><div class="c empty"></div></div>`;
  const shown = d.entries.length > ROSTER_MAX ? d.entries.slice(0, ROSTER_MAX - 1) : d.entries;
  let cells = shown.map(e => `<div class="c ${cellCls(e)}${ACC && e.addr.toLowerCase() === ACC.toLowerCase() ? ' you' : ''}" title="${e.addr} · ${esc(amt(d, e.amount))}${e.revoked ? ' · revoked' : e.claimed ? ' · claimed' : ''}"><div class="fill"></div></div>`).join('');
  if (shown.length < d.entries.length) cells += `<div class="c more">+${d.entries.length - shown.length}</div>`;
  /* Columns follow the count, between 16 and 48, so a dozen recipients read as a dozen and a few
     hundred still fit in a strip. */
  return `<div class="roster${o.small ? ' sm' : ''}" style="grid-template-columns:repeat(${Math.max(16, Math.min(48, d.entries.length + (shown.length < d.entries.length ? 2 : 0)))},1fr)">${cells}</div>`;
}
const ticks = d => `<div class="ticks rt"><div class="tick"><b>${esc(amt(d, d.balance))}</b> <span class="nm">funded</span></div><div class="tick"><b>${esc(amt(d, allocated(d)))}</b> <span class="nm">allocated</span></div><div class="tick"><b class="ac">${esc(amt(d, claimedSum(d)))}</b> <span class="nm">claimed</span></div><div class="tick"><b>${live(d).filter(e => e.claimed).length}<span class="of">/${live(d).length}</span></b> <span class="nm">recipients claimed</span></div></div>`;
const mini = d => `<span class="mini roster">${d.entries.length ? d.entries.slice(0, 24).map(e => `<span class="c ${cellCls(e)}"></span>`).join('') : '<span class="c empty" style="grid-column:span 12"></span>'}</span>`;
const glyph = e => `<span class="glyph c ${cellCls(e)}"></span>`;
function rcpRow(e, d) {
  const s = entryState(e, d), you = ACC && e.addr.toLowerCase() === ACC.toLowerCase();
  return row(`${glyph(e)}${ext('address', e.addr, short(e.addr))}${you ? '<span class="nt"> — you</span>' : ''}`,
    `<span class="st ${stCls(s.k)}">${esc(s.text)}</span>${e.claimed && !e.revoked ? ` · ${ext('tx', fakeHash(), 'tx')}` : ''}`,
    esc(amt(d, e.amount)), 'rcp' + (you ? ' you' : '') + (e.revoked ? ' revoked' : ''));
}
function ledger(d) {
  if (!d.entries.length) return notice('nobody has been listed yet.' + (VIEW !== 'visitor' ? ' Seed the drop, then add recipients below.' : ''));
  const mine = ACC ? d.entries.filter(e => e.addr.toLowerCase() === ACC.toLowerCase()) : [];
  const rest = d.entries.filter(e => !mine.includes(e));
  const shown = [...mine, ...rest.slice(0, LEDGER_N)];
  return `<div class="ledger">${shown.map(e => rcpRow(e, d)).join('')}</div>` + (rest.length > LEDGER_N ? `<button class="link more" id="more">show all ${d.entries.length} recipients</button>` : '');
}
let LEDGER_N = 8;
const histRows = items => `<div class="hist">${items.map(e => `<div class="hrow${e.kind === 'revoked' ? ' amber' : e.kind === 'claimed' || e.kind === 'credited' ? ' done' : e.kind === 'swept' ? ' err' : ''}"><b>${e.kind}</b><span class="w">${e.what}</span><span class="t">block ${e.block} · ${ext('tx', e.tx || fakeHash(), 'tx')}</span></div>`).join('')}</div>`;
const meta = d => `<div class="meta"><div><div class="k">token</div><div class="v">${d.token === ZERO ? 'ETH' : ext('address', d.token, esc(d.sym))}</div></div>`
  + `<div><div class="k">owner</div><div class="v">${ext('address', d.owner, esc(short(d.owner)))}${ACC && d.owner === ACC ? ' · you' : ''}</div></div>`
  + `<div><div class="k">table</div><div class="v${d.frozen ? ' frozen' : ''}">${d.frozen ? 'frozen — no further changes' : 'open — the owner may add, set and revoke'}</div></div>`
  + `<div><div class="k">deadline</div><div class="v${expired(d) ? ' amber' : ''}">${d.deadline ? (expired(d) ? 'passed · ' + ago(d.deadline) + ' — unclaimed is sweepable' : new Date(d.deadline * 1000).toISOString().slice(0, 10) + ' · ' + countdown(d.deadline) + ' left') : 'none — claims stay open'}</div></div>`
  + `<div><div class="k">unclaimed</div><div class="v">${esc(amt(d, unclaimed(d)))}</div></div>`
  + `<div><div class="k">free</div><div class="v">${esc(amt(d, free(d)))}</div></div>`
  + (d.operators.length ? `<div><div class="k">operators</div><div class="v">${d.operators.map(o => ext('address', o, esc(NAMED.get(o.toLowerCase()) || short(o)))).join(', ')} · may credit, nothing else</div></div>` : '') + '</div>';

/* ---- the claim panel ------------------------------------------------------------------------- */
/* One question for one person: what is yours here. Read with allocationOf(address), no signature.
   The claim is the only transaction the page ever originates for a recipient. */
function claimHTML(d) {
  if (!ACC) return `<div class="claim"><div class="hd"><div>${eyebrow('your allocation')}<span class="verdict dim">connect a wallet to look yourself up</span></div></div><div class="cannot"><b>what a claim cannot do</b>take anything from you — claim() carries no value, needs no approval, and moves exactly what is listed for you · pay anyone else — the amount goes to the listed address, whoever sends the claim · be changed by this page — the table is the contract's, read from it directly</div></div>`;
  const e = entryOf(d, ACC), s = entryState(e, d);
  const head = { none: '<span class="verdict dim">nothing is listed for this address</span>', revoked: '<span class="verdict warn">revoked — the owner withdrew this allocation before it was claimed</span>', claimed: `<span class="verdict">claimed · ${e && ago(e.claimedAt)}</span>`, expired: '<span class="verdict no">the deadline has passed — unclaimed allocations may be swept</span>', open: '<span class="verdict ok">claimable now</span>' }[s.k];
  let h = `<div class="claim"><div class="hd"><div>${eyebrow(`your allocation · allocationOf(${short(ACC)})`)}${head}</div><div class="amt${s.k === 'open' ? ' ac' : s.k === 'none' ? ' dim' : ''}">${e ? esc(amt(d, e.amount)) : '—'}</div></div>`;
  if (s.k === 'open') h += `<div class="acts">${sctl('claim', 'Claim (1 transaction)', { label: 'claim()', apply: b => { e.claimed = true; e.claimedAt = secs(); d.balance = round(d.balance - e.amount); d.activity.unshift({ kind: 'claimed', what: `${amt(d, e.amount)} → ${NAMED.get(ACC.toLowerCase()) || short(ACC)}`, block: b }); } })}<span class="status">you pay the gas; the drop sends ${esc(amt(d, e.amount))} to ${esc(short(ACC))} in the same transaction</span></div>`;
  else if (s.k === 'claimed') h += `<div class="acts"><span class="status">done. ${esc(amt(d, e.amount))} went to ${esc(short(ACC))}; a claim is final and the entry stays in the table as the record.</span></div>`;
  else if (s.k === 'none') h += `<div class="acts"><span class="status">if you expect to be here, check with whoever runs the drop — the table above is the whole list, and nothing on this page can add you to it.</span></div>`;
  h += '<div class="cannot"><b>what a claim cannot do</b>take anything from you — claim() carries no value, needs no approval, and moves exactly what is listed for you · pay anyone else — the amount goes to the listed address, whoever sends the claim · be changed by this page — the table is the contract\'s, read from it directly</div></div>';
  return h;
}

/* ---- views ----------------------------------------------------------------------------------- */
let TOKEN = 0;
const verb = (n, name, what, callers) => `<div><i>${n}</i><b>${name}</b><span>${what}</span><span class="who">${callers}</span></div>`;
function landing() {
  const d = DROPS[A.D1];
  V.innerHTML = `<div class="landing"><div class="hero"><div>
  <h1>A table of who gets what, that pays on request.</h1>
  <p class="prose">A drop is a contract that holds ETH or a token and a list of who may take how much of it. The owner seeds it and lists the recipients; each recipient claims their own share, when they like, with one call that takes nothing from them. The list lives in the contract, is readable by anyone, and cannot promise more than the drop holds.</p>
  <div class="actions"><a class="btn" href="#/create">Create a drop</a><a class="btn sec" href="#/docs">Read the docs</a></div>
  </div><div class="side"><div id="featured" class="featured">${eyebrow(`featured · ${esc(d.name)}`).replace('class="eyebrow"', 'class="eyebrow" style="margin-top:0"')}${rosterHTML(d)}
  <div class="ledger" style="margin-top:12px">${d.entries.slice(0, 3).map(e => rcpRow(e, d)).join('')}</div>
  <div class="status" style="margin-top:8px">${live(d).length} recipients · ${esc(amt(d, unclaimed(d)))} unclaimed · <a href="#/drops/${d.addr}">view the drop →</a></div></div>
  <div class="sechead"><b>view a drop</b></div>
  <div class="load"><input id="load-in" placeholder="0x… or a name" aria-label="address or name"><button class="btn sec" id="load-go">view</button></div>
  <div class="res" id="load-res"></div>
  </div></div>
  <div class="sechead"><b>use cases</b><span>small lists that change, where the recipients should come and get it</span></div>
  <div class="uses">
  <div><b>contributor rewards</b><span>A season's payouts to a dozen or a hundred addresses. List them as the work lands, revoke a mistake before it is claimed, freeze the table when the season closes.</span></div>
  <div><b>refunds and prizes</b><span>Overpaid mints, a cancelled event, a contest's winners. Pull, not push: nobody pays gas to addresses that may never come back, and a contract wallet brings its own gas.</span></div>
  <div><b>a rewards sink</b><span>A contract you trust — a Runner queue — credits recipients as it goes, funds arriving with each credit. One claim collects everything it has earned them across every job.</span></div>
  </div>
  <div class="sechead"><b>how a drop moves</b><span>one example, end to end</span></div>
  <div class="lfig">${FLOW.wide()}${FLOW.tall()}</div>
  <div class="sechead"><b>how it works</b><span>five verbs, and who can call each</span></div>
  <div class="verbs">
  ${verb('01', 'seed', 'Send ETH or the token to the drop. Funds have to be there before anyone can be listed against them.', 'anyone may send · the owner decides what it is for')}
  ${verb('02', 'add', 'The owner lists addresses with amounts. Each add is refused unless the drop holds enough to cover every unclaimed entry including the new one.', 'owner · or an operator, with the funds attached')}
  ${verb('03', 'claim', 'A recipient calls claim(). The drop sends exactly their amount to their address. Anyone may send the claim on a recipient\'s behalf; it still pays the recipient.', 'anyone · pays the gas')}
  ${verb('04', 'revoke', 'The owner removes an entry that has not been claimed. Its amount returns to the free balance. A claimed entry cannot be revoked.', 'owner only · before the claim')}
  </div>
  <div class="sechead"><b>what a drop cannot do</b><span>enforced by the contract, not by this page</span></div>
  <div class="uses">
  <div><b>take anything from a recipient</b><span><code>claim()</code> carries no value and needs no approval. It moves one amount, to one listed address, and that is all the function can do. A page that asks for more is not this contract.</span></div>
  <div><b>promise more than it holds</b><span>Every add and set is checked against the balance less what is already owed. The owner can sweep only what is free. Funded, allocated and claimed are read from the same contract and always add up.</span></div>
  <div><b>change after it is frozen</b><span>The owner may freeze the table once. After that no entry is added, changed or revoked, operators are cut off, and the only writes left are claims and, past the deadline, a sweep of what was never collected.</span></div>
  </div>
  <p class="help" style="margin-top:14px">One thing an unfrozen drop can do: the owner may revoke any unclaimed entry at any time. The table says whether it is frozen; read it before you rely on it.</p>
  </div>`;
  loadField();
}
/* The drop path, wide and tall from one set of rows, as Rake's fee path is drawn. */
const FLOW = (() => {
  const box = (x, y, w, h, c = '') => `<rect${c ? ` class="${c}"` : ''} x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="currentColor" stroke-width="1.25"/>`;
  const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.25"/>`;
  const right = (x, y) => `<path d="M${x} ${y}l-8 -4v8Z"/>`, down = (x, y) => `<path d="M${x} ${y}l-4 -8h8Z"/>`;
  const tx = (x, y, s, o = {}) => `<text${o.c ? ` class="${o.c}"` : ''} x="${x}" y="${y}" font-size="${o.f || 11}"${o.a ? ` text-anchor="${o.a}"` : ''}${o.b ? ' font-weight="700"' : ''}>${s}</text>`;
  const head = (x, y, s) => tx(x, y, s, { c: 'd', f: 9.5 }).replace('<text', '<text letter-spacing=".1em"');
  const core = (x, y, w) => {
    const L = x + 16, cols = 12, cw = (w - 32 - (cols - 1) * 4) / cols;
    let cells = '';
    const states = 'ccc.c.r.c...cc.c..c.c...'.split('');
    states.forEach((k, i) => { const cx = L + (i % cols) * (cw + 4), cy = y + 56 + Math.floor(i / cols) * (cw + 4); cells += `<rect x="${cx}" y="${cy}" width="${cw}" height="${cw}" fill="none" stroke="currentColor" stroke-width="1" class="${k === 'r' ? 'q' : ''}"/>` + (k === 'c' ? `<rect class="t0" x="${cx + 1}" y="${cy + 1}" width="${cw - 2}" height="${cw - 2}"/>` : k === 'r' ? `<path class="q" d="M${cx} ${cy + cw} L${cx + cw} ${cy}" stroke="currentColor" stroke-width="1.5"/>` : ''); });
    const h2 = y + 56 + 2 * (cw + 4);
    return box(x, y, w, 186) + tx(L, y + 28, 'drop', { f: 12.5, b: 1 }) + tx(L, y + 44, '0xd1a7…e5f2 · one address, any chain', { c: 'd', f: 10 })
      + cells + tx(L, h2 + 14, 'funded ≥ allocated, always · claimed in the accent', { c: 'd', f: 10 })
      + `<path class="r" d="M${L} ${h2 + 30} H${x + w - 16}" stroke="currentColor"/>` + tx(L, h2 + 50, 'the drop pays the listed address only:', { c: 'd', f: 10 }) + tx(L, h2 + 66, 'claim() takes no value, no approval', { c: 'd', f: 10 });
  };
  const svg = (w, h, c, body) => `<svg class="${c}" viewBox="0 0 ${w} ${h}" fill="currentColor" aria-hidden="true">${body}</svg>`;
  const wide = () => {
    let s = head(0, 12, '01 · THE OWNER SEEDS AND LISTS') + head(330, 12, '02 · THE DROP HOLDS IT') + head(722, 12, '03 · EACH RECIPIENT CLAIMS');
    s += box(0, 64, 190, 56) + tx(16, 89, 'owner', { b: 1 }) + tx(16, 106, 'a multisig, a dao, a key', { c: 'd', f: 10 });
    s += line('M190 92 H260 V172 H322') + right(330, 172) + tx(266, 164, 'add(…)', { c: 'd', f: 10 });
    s += box(0, 196, 190, 56) + tx(16, 221, 'operator', { b: 1 }) + tx(16, 238, 'a Runner queue · credit()', { c: 'd', f: 10 }) + line('M190 224 H260 V172');
    s += core(330, 79, 252);
    s += box(722, 64, 190, 56) + tx(738, 89, 'recipient', { b: 1 }) + tx(738, 106, 'listed · brings own gas', { c: 'd', f: 10 });
    s += line('M800 120 V160 H590') + right(582, 160) + tx(806, 146, 'claim()', { c: 'd', f: 10 });
    s += `<g class="t0" style="color:var(--accent)">` + line('M582 100 H714') + right(722, 100) + tx(590, 92, 'amount → recipient', { f: 10, b: 1 }) + '</g>';
    s += box(722, 258, 190, 56) + tx(738, 283, 'everyone else', { b: 1 }) + tx(738, 300, 'reads the table, nothing else', { c: 'd', f: 10 });
    s += line('M582 220 H672 V286 H714') + right(722, 286) + tx(590, 212, 'snapshot() · allocationOf()', { c: 'd', f: 10 });
    s += tx(456, 344, 'example · the owner seeds 4,200 and lists 24 addresses; each one claims its own share; what nobody claims stays, or is swept after the deadline', { c: 'd', f: 10, a: 'middle' });
    return svg(912, 352, 'wide', s);
  };
  const tall = () => {
    let s = box(0, 0, 170, 48) + tx(85, 21, 'owner', { a: 'middle', b: 1 }) + tx(85, 37, 'seed · add(addrs, amts)', { a: 'middle', c: 'd', f: 10 });
    s += box(190, 0, 170, 48) + tx(275, 21, 'operator', { a: 'middle', b: 1 }) + tx(275, 37, 'credit{value}(to, amt)', { a: 'middle', c: 'd', f: 10 });
    s += line('M85 48 V70 H180 V82') + line('M275 48 V70 H180') + down(180, 90);
    s += core(0, 90, 360);
    s += line('M180 276 V300') + down(180, 308) + tx(188, 296, 'claim() · the recipient\'s own call', { c: 'd', f: 10 });
    s += box(28, 308, 304, 44) + tx(180, 328, 'recipient', { a: 'middle', b: 1 }) + tx(180, 344, 'listed · brings their own gas', { a: 'middle', c: 'd', f: 10 });
    s += `<text x="180" y="384" text-anchor="middle" font-size="10" fill="var(--accent)" font-weight="700">amount → recipient · same transaction</text>`;
    s += tx(180, 410, 'example · each listed address collects its own share when it likes', { c: 'd', f: 10, a: 'middle' });
    return svg(360, 420, 'tall', s);
  };
  return { wide, tall };
})();
function loadField() {
  const input = document.getElementById('load-in'), res = document.getElementById('load-res'), go = document.getElementById('load-go');
  if (!input) return;
  const submit = async () => { const a = await addrField(input.value, res); if (a) { res.textContent = ''; location.hash = '#/drops/' + a; } };
  go.onclick = submit; input.onkeydown = e => { if (e.key === 'Enter') submit(); };
}

/* ---- the list -------------------------------------------------------------------------------- */
const S = { tab: 'yours' };
function list() {
  const tabs = [['yours', 'for you'], ['mine', 'mine'], ['recent', 'recent']];
  if (!ACC && (S.tab === 'mine' || S.tab === 'yours')) S.tab = 'recent';
  V.innerHTML = eyebrow('drops')
    + `<div class="tabs">${tabs.map(([k, label]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-tab="${k}"${!ACC && k !== 'recent' ? ' disabled title="connect a wallet"' : ''}>${label}</button>`).join('')}<a class="tab new" href="#/create">create +</a></div>`
    + '<div id="rows"></div>';
  V.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { S.tab = b.dataset.tab; list(); }; });
  const all = Object.values(DROPS);
  const items = S.tab === 'mine' ? all.filter(d => d.owner === ACC || (VAULT && d.owner === A.MSIG))
    : S.tab === 'yours' ? all.filter(d => entryOf(d, ACC))
    : recents().map(a => DROPS[a]).filter(Boolean);
  const slot = document.getElementById('rows');
  if (!items.length) {
    slot.innerHTML = notice(S.tab === 'mine' ? `nothing on ${cname(CFG.chainId)} is owned by ${ext('address', ACC, short(ACC))}.` : S.tab === 'yours' ? `no drop this page knows of on ${cname(CFG.chainId)} lists ${ext('address', ACC, short(ACC))}. A drop finds you by its address: paste one below.` : 'no drop opened yet. Paste an address below, or <a href="#/create">create one</a>.')
      + `<div class="load"><input id="load-in" placeholder="0x… or a name" aria-label="address or name"><button class="btn sec" id="load-go">view</button></div><div class="res" id="load-res"></div>`;
    loadField(); return;
  }
  slot.innerHTML = items.map(d => { const e = entryOf(d, ACC), s = entryState(e, d), n = live(d).length;
    return `<a class="list-row" href="#/drops/${d.addr}"><span><b>${esc(d.name)}</b><span class="sub">${cname(CFG.chainId)} · ${ext('address', d.addr, short(d.addr))} · ${n} recipient${n === 1 ? '' : 's'} · ${esc(amt(d, unclaimed(d)))} unclaimed${d.frozen ? ' · frozen' : ''}${e ? ` · <span class="st ${stCls(s.k)}"${s.k === 'open' ? ' style="color:var(--accent);font-weight:700"' : ''}>${esc(amt(d, e.amount))} ${esc(s.text.split(' · ')[0])}</span>` : ''}</span></span>${s.k === 'open' ? '<span class="dot" style="background:var(--accent)" title="claimable now"></span>' : '<span></span>'}${mini(d)}</a>`; }).join('');
}

/* ---- one drop -------------------------------------------------------------------------------- */
let DS = { d: null };
let DRAWER = false, ADD = null, OWNOPEN = false, ACK = 0, OWNER_IN = '', ALL = false;
function ownerView(d) { if (!ACC) return 'visitor'; if (d.owner === ACC) return 'owner'; if (VAULT && d.owner === A.MSIG) return 'vault'; return 'visitor'; }
function detail(addr) {
  const d = DROPS[addr];
  if (!d) { V.innerHTML = notice(`could not read a drop at ${ext('address', addr, short(addr))} on ${cname(CFG.chainId)} — nothing is deployed there.`, 'err'); return; }
  if (!DS.d || DS.d.addr !== addr) { DRAWER = false; ADD = null; OWNOPEN = false; ACK = 0; OWNER_IN = ''; ALL = false; }
  addRecent(addr);
  DS = { d };
  VIEW = ownerView(d);
  WRITES.clear();
  paintDetail();
}
function paintDetail() {
  const d = DS.d;
  LEDGER_N = ALL ? 1e9 : 8;
  V.innerHTML = '<div class="drop">' + eyebrow(`${ext('address', d.addr, short(d.addr))} · ${cname(CFG.chainId)}`)
    + `<h1>${esc(d.name)}</h1>`
    + rosterHTML(d, { small: true }) + ticks(d)
    + claimHTML(d)
    + `<div class="sechead" style="margin-top:28px"><b>recipients</b><span>${live(d).length} listed · ${live(d).filter(e => e.claimed).length} claimed · ${d.entries.filter(e => e.revoked).length} revoked — the table as the contract holds it</span></div>`
    + ledger(d)
    + meta(d)
    + '<div id="txs"></div>'
    + ownerBar(d)
    + (DRAWER ? addDrawer(d) : '')
    + `<div class="sechead"><b>activity</b><span>every seed, add, set, revoke, claim and sweep — event logs, read after the snapshot</span></div>${d.activity.length ? histRows(d.activity) : notice('nothing has happened here yet.')}</div>`;
  const p = document.getElementById('add');
  if (p) p.onclick = () => { DRAWER = !DRAWER; if (DRAWER && !ADD) ADD = newAdd(); paintDetail(); };
  const m = document.getElementById('more');
  if (m) m.onclick = () => { ALL = true; paintDetail(); };
  if (DRAWER) bindAdd(d);
  bindWrites(() => detail(d.addr));
}
function ownerBar(d) {
  if (VIEW === 'visitor') return '<div class="actions"><span class="status">only the owner lists recipients · each recipient claims their own</span></div>';
  const seedAmt = d.token === ZERO ? 0.05 : 500;
  let h = '<div class="actions">';
  if (!d.frozen) h += `<button class="btn" id="add">${DRAWER ? 'Close' : 'Add recipients'}</button>`;
  h += sctl('seed', `seed ${esc(amt(d, seedAmt))}`, { label: 'seed', apply: b => { d.balance = round(d.balance + seedAmt); d.activity.unshift({ kind: 'seeded', what: `${amt(d, seedAmt)} from ${NAMED.get(ACC.toLowerCase()) || short(ACC)}`, block: b }); } });
  const fr = free(d);
  if (fr > 0 && !(d.frozen && !expired(d))) h += wctl('sweep', `sweep ${esc(amt(d, fr))}`, { sec: true, label: 'sweep', calldata: '0x01681a62' + '0'.repeat(64), apply: b => { d.balance = round(d.balance - fr); d.activity.unshift({ kind: 'swept', what: `${amt(d, fr)} free → ${short(d.owner)}`, block: b }); } });
  if (expired(d) && unclaimed(d) > 0) h += wctl('sweepall', `sweep unclaimed ${esc(amt(d, unclaimed(d)))}`, { sec: true, label: 'sweep(unclaimed)', calldata: '0x01681a62' + '1'.padStart(64, '0'), apply: b => { const u = unclaimed(d); d.entries.forEach(e => { if (!e.claimed && !e.revoked) e.revoked = true; }); d.balance = round(d.balance - u); d.activity.unshift({ kind: 'swept', what: `${amt(d, u)} unclaimed after the deadline → ${short(d.owner)}`, block: b }); } });
  h += `<span class="status">${VIEW === 'vault' ? `you are a signer on ${ext('address', d.owner, esc(short(d.owner)))}, which owns this drop — every owner write is calldata to submit through it` : d.frozen ? 'you own this drop · the table is frozen' : 'you own this drop'}</span></div>`;
  return h;
}

/* ---- add recipients (owner drawer) ----------------------------------------------------------- */
const newAdd = () => ({ text: '', rows: [], mode: 'add' });
function parseRows(d, text) {
  const seen = new Set(), out = [];
  String(text || '').split(/\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
    const m = l.split(/[,\s;\t]+/).filter(Boolean);
    const addr = m[0] || '', n = parseFloat(m[1]);
    const r = { addr, amount: n, bad: !isAddr(addr) ? 'not an address' : !(n > 0) ? 'needs an amount above zero' : null };
    const k = addr.toLowerCase();
    if (!r.bad && seen.has(k)) r.dup = 'listed twice in this paste'; seen.add(k);
    if (!r.bad && !r.dup && entryOf(d, addr) && !entryOf(d, addr).revoked) r.exists = true;
    out.push(r);
  });
  return out;
}
function addState(d, D) {
  const rows = D.rows, good = rows.filter(r => !r.bad && !r.dup);
  const need = D.mode === 'add' ? good.reduce((s, r) => s + r.amount, 0) : good.reduce((s, r) => s + r.amount - (entryOf(d, r.addr) ? entryOf(d, r.addr).amount : 0), 0);
  const no = why => ({ ok: false, why, need });
  if (!rows.length) return no('paste addresses and amounts, one pair per line');
  if (rows.some(r => r.bad)) return no(`${rows.filter(r => r.bad).length} line${rows.filter(r => r.bad).length === 1 ? '' : 's'} cannot be read`);
  if (rows.some(r => r.dup)) return no('an address is listed twice — the contract refuses it');
  if (D.mode === 'add' && good.some(r => r.exists)) return no('an address is already listed — add() refuses it; use set to change an amount');
  if (D.mode === 'set' && good.some(r => !r.exists)) return no('set() only changes entries that exist — switch to add for new ones');
  if (need > free(d) + 1e-9) return no(`${amt(d, need - free(d))} short — seed the drop first; the contract refuses an allocation it cannot cover`);
  return { ok: true, why: `${good.length} ${D.mode === 'add' ? 'new entr' + (good.length === 1 ? 'y' : 'ies') : 'change' + (good.length === 1 ? '' : 's')} · ${amt(d, need)} ${D.mode === 'add' ? 'allocated' : 'net'} from the free balance`, need };
}
function addDrawer(d) {
  const D = ADD, st = addState(d, D);
  return '<div class="drawer"><div class="dhead"><h2>' + (D.mode === 'add' ? 'Add recipients' : 'Change amounts') + '</h2><button class="link" id="dclose">close</button></div>'
    + '<p class="prose">One line per recipient: an address, then an amount. The contract takes them in one transaction and refuses the whole batch if any address is already listed or the drop cannot cover the total. Nothing here is additive: an address is listed once, with one amount.</p>'
    + `<div class="tabs" style="margin:0 0 20px;max-width:280px"><button class="tab${D.mode === 'add' ? ' on' : ''}" data-mode="add">add</button><button class="tab${D.mode === 'set' ? ' on' : ''}" data-mode="set">set</button><button class="tab${D.mode === 'revoke' ? ' on' : ''}" data-mode="revoke">revoke</button></div>`
    + (D.mode === 'revoke' ? revokeHTML(d) :
      field(D.mode === 'add' ? 'recipients' : 'changes', `<textarea id="a-text" class="paste" rows="6" aria-label="recipients" placeholder="0x… ${d.token === ZERO ? '0.005' : '120'}&#10;0x… ${d.token === ZERO ? '0.01' : '80'}">${esc(D.text)}</textarea>`, `Paste from a sheet. Amounts in ${d.token === ZERO ? 'ETH' : d.sym}. Names resolve on mainnet and Sepolia.`)
      + (D.rows.length ? `<div class="erows">${D.rows.map((r, i) => `<div class="prow${r.bad ? ' bad' : r.dup ? ' dup' : ''}"><span>${isAddr(r.addr) ? ext('address', r.addr, short(r.addr)) : esc(r.addr || '—')}${r.bad ? ` <span class="dim">· ${r.bad}</span>` : r.dup ? ` · ${r.dup}` : r.exists ? (D.mode === 'add' ? ' <span class="dim">· already listed</span>' : ` <span class="dim">· now ${esc(amt(d, entryOf(d, r.addr).amount))}</span>`) : ''}</span><span class="n">${r.amount > 0 ? esc(amt(d, r.amount)) : '—'}</span><button class="rm" data-rm="${i}" aria-label="remove line">×</button></div>`).join('')}</div>` : '')
      + `<div class="solv"><div><div class="k">${D.mode === 'add' ? 'to allocate' : 'net change'}</div><b>${esc(amt(d, st.need || 0))}</b></div><div><div class="k">free in the drop</div><b>${esc(amt(d, free(d)))}</b>${st.need > free(d) ? ` <span class="status warn" style="display:inline">· ${esc(amt(d, st.need - free(d)))} short</span>` : ''}</div><div><div class="k">after</div><b>${esc(amt(d, allocated(d) + (st.need || 0)))}</b> <span class="dim">allocated of ${esc(amt(d, d.balance))}</span></div></div>`
      + `<div class="acts">${wctl('write', D.mode === 'add' ? 'Add (1 transaction)' : 'Set (1 transaction)', { locked: !st.ok, label: D.mode, calldata: '0x1a9b2c3d' + 'ab'.repeat(40), apply: b => {
        const good = D.rows.filter(r => !r.bad && !r.dup);
        if (D.mode === 'add') good.forEach(r => { const old = entryOf(d, r.addr); if (old) old.revoked = false, old.amount = r.amount, old.claimed = false; else d.entries.push(ent({ addr: r.addr, amount: r.amount })); });
        else good.forEach(r => { entryOf(d, r.addr).amount = r.amount; });
        d.activity.unshift({ kind: D.mode === 'add' ? 'added' : 'set', what: `${good.length} recipient${good.length === 1 ? '' : 's'} · ${amt(d, st.need)} ${D.mode === 'add' ? 'allocated' : 'net'}`, block: b });
        ADD = null; DRAWER = false;
      } })}<span class="status${st.ok ? '' : ' bad'}" id="a-why">${st.why}</span></div><div id="txs"></div>`)
    + freezeHTML(d) + ownershipHTML(d) + '</div>';
}
function revokeHTML(d) {
  const open = live(d).filter(e => !e.claimed);
  if (!open.length) return notice('nothing to revoke — every listed entry has been claimed.');
  return `<p class="help">Revoking returns an unclaimed entry's amount to the free balance and marks the address in the table. A claimed entry cannot be revoked. Pick the entries, then send one transaction.</p>`
    + `<div class="erows">${open.map(e => `<label class="prow" style="cursor:pointer"><span><input type="checkbox" data-rv="${e.addr}" style="width:auto;margin-right:10px;accent-color:var(--ink)"${(ADD.rv || []).includes(e.addr) ? ' checked' : ''}>${ext('address', e.addr, short(e.addr))}</span><span class="n">${esc(amt(d, e.amount))}</span><span></span></label>`).join('')}</div>`
    + `<div class="acts">${wctl('revoke', 'Revoke (1 transaction)', { locked: !(ADD.rv || []).length, sec: true, label: 'revoke', calldata: '0x74a8f103' + 'cd'.repeat(40), apply: b => { const back = (ADD.rv || []).reduce((s, a) => s + entryOf(d, a).amount, 0); ADD.rv.forEach(a => { entryOf(d, a).revoked = true; }); d.activity.unshift({ kind: 'revoked', what: `${ADD.rv.length} entr${ADD.rv.length === 1 ? 'y' : 'ies'} · ${amt(d, back)} back to free`, block: b }); ADD = null; DRAWER = false; } })}<span class="status" id="a-why">${(ADD.rv || []).length ? `${ADD.rv.length} selected · ${esc(amt(d, (ADD.rv || []).reduce((s, a) => s + entryOf(d, a).amount, 0)))} back to free` : 'nothing selected'}</span></div><div id="txs"></div>`;
}
function bindAdd(d) {
  const D = ADD, byId = id => document.getElementById(id);
  byId('dclose').onclick = () => { DRAWER = false; paintDetail(); };
  V.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { D.mode = b.dataset.mode; D.rows = parseRows(d, D.text); paintDetail(); }; });
  const t = byId('a-text');
  if (t) {
    let timer = null;
    t.oninput = () => { D.text = t.value; clearTimeout(timer); timer = setTimeout(() => { D.rows = parseRows(d, D.text); const pos = t.selectionStart; paintDetail(); const nt = byId('a-text'); if (nt) { nt.focus(); nt.setSelectionRange(pos, pos); } }, 400); };
    V.querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { const lines = D.text.split(/\n/).filter(l => l.trim()); lines.splice(Number(b.dataset.rm), 1); D.text = lines.join('\n'); D.rows = parseRows(d, D.text); paintDetail(); }; });
  }
  V.querySelectorAll('[data-rv]').forEach(c => { c.onchange = () => { D.rv = D.rv || []; if (c.checked) D.rv.push(c.dataset.rv); else D.rv = D.rv.filter(a => a !== c.dataset.rv); paintDetail(); }; });
  bindFreeze(d); bindOwnership(d);
}
/* Freeze, as ownership: collapsed, acknowledgements in turn, then a hold. It is the one irreversible
   owner write that is not a transfer, and the one that turns a drop from a promise into a record. */
const FACKS = [
  'This is permanent. No entry can be added, changed or revoked after it, and operators are cut off.',
  'Every unclaimed entry stays claimable. What is never claimed can be swept only after the deadline, or never if there is none.',
];
let FACK = 0, FOPEN = false;
function freezeHTML(d) {
  if (d.frozen) return '';
  const hold = VIEW === 'vault' ? '' : ', then hold the button for three seconds';
  return `<details class="danger" id="freeze"${FOPEN ? ' open' : ''}><summary>freeze the table</summary>`
    + `<p class="help">Makes the table immutable. Confirm each statement in turn${hold}.${d.deadline ? '' : ' This drop has no deadline, so a frozen table with unclaimed entries holds them forever.'}</p>`
    + FACKS.map((x, i) => `<label class="ack"><input type="checkbox" data-fack="${i}"${FACK > i ? ' checked' : ''}${FACK < i ? ' disabled' : ''}><span>${x}</span></label>`).join('')
    + wctl('freeze', 'hold to freeze', { hold: true, locked: FACK < FACKS.length, label: 'freeze', calldata: '0x62a5af3b', apply: b => { d.frozen = true; d.activity.unshift({ kind: 'frozen', what: `table frozen by the owner · ${live(d).length} recipients`, block: b }); FACK = 0; DRAWER = false; ADD = null; } })
    + '</details>';
}
function bindFreeze(d) {
  const f = document.getElementById('freeze'); if (!f) return;
  f.ontoggle = () => { FOPEN = f.open; };
  const boxes = [...f.querySelectorAll('[data-fack]')], btn = f.querySelector('[data-send],[data-copy-w]');
  f.onchange = e => { if (!e.target.dataset.fack) return; const i = Number(e.target.dataset.fack); FACK = e.target.checked ? i + 1 : i; boxes.forEach((b, j) => { b.checked = j < FACK; b.disabled = j > FACK; }); if (btn) btn.disabled = FACK < boxes.length; };
}
const ACKS = [
  'This takes effect the moment it lands. There is no delay and no cancel.',
  'I have checked the address. A mistyped address, or one nobody controls, loses control of this drop and its free balance permanently.',
  'Every listed entry stays claimable; the new owner alone can add, set, revoke, freeze and sweep.',
];
const ownReady = () => { const v = OWNER_IN.trim(); return isAddr(v) && ![ZERO, DS.d.owner].includes(v); };
function ownershipHTML(d) {
  const ok = ownReady(), hold = VIEW === 'vault' ? '' : ', then hold the button for three seconds';
  return `<details class="danger" id="ownership"${OWNOPEN ? ' open' : ''}><summary>ownership</summary>`
    + `<p class="help">Hands this drop to another address, immediately. Enter it, confirm each statement in turn${hold}.</p>`
    + `<div class="field"><input id="q-owner" aria-label="new owner" placeholder="new owner — 0x… or a name" value="${esc(OWNER_IN)}"><div class="res" id="q-ownerres">${isAddr(OWNER_IN) && OWNER_IN === d.owner ? 'that is the current owner' : ''}</div></div>`
    + ACKS.map((x, i) => `<label class="ack"><input type="checkbox" data-ack="${i}"${ACK > i ? ' checked' : ''}${ACK < i || !ok ? ' disabled' : ''}><span>${x}</span></label>`).join('')
    + wctl('own', 'hold to change owner', { hold: true, locked: ACK < ACKS.length || !ok, label: 'transferOwnership', calldata: '0xf2fde38b' + '0'.repeat(24) + (OWNER_IN || ZERO).slice(2), apply: b => { d.activity.unshift({ kind: 'owner', what: `transferred to ${short(OWNER_IN)}`, block: b }); d.owner = OWNER_IN; OWNER_IN = ''; ACK = 0; DRAWER = false; ADD = null; } })
    + '</details>';
}
function bindOwnership(d) {
  const ow = document.getElementById('ownership'); if (!ow) return;
  ow.ontoggle = () => { OWNOPEN = ow.open; };
  const boxes = [...ow.querySelectorAll('[data-ack]')], btn = ow.querySelector('[data-send],[data-copy-w]');
  const setAck = n => { const ok = ownReady(); ACK = ok ? n : 0; boxes.forEach((b, j) => { b.checked = j < ACK; b.disabled = !ok || j > ACK; }); if (btn) btn.disabled = !ok || ACK < boxes.length; };
  ow.onchange = e => { if (e.target.dataset.ack) setAck(e.target.checked ? Number(e.target.dataset.ack) + 1 : Number(e.target.dataset.ack)); };
  const own = document.getElementById('q-owner'), res = document.getElementById('q-ownerres');
  own.oninput = () => { OWNER_IN = own.value.trim(); setAck(0); res.className = 'res' + (isAddr(OWNER_IN) && OWNER_IN === d.owner ? ' bad' : ''); res.textContent = isAddr(OWNER_IN) && OWNER_IN === d.owner ? 'that is the current owner' : ''; };
  own.onchange = async () => { if (isAddr(own.value.trim())) return; const a = await addrField(own.value, res); if (a) { own.value = OWNER_IN = a; setAck(0); } };
}

/* ---- create ---------------------------------------------------------------------------------- */
let DRAFT = null;
const newDraft = () => ({ name: '', token: '', owner: ACC || '', deadline: '', deposit: '', n: '1' });
function createView() {
  if (!ACC) { V.innerHTML = notice('Connect a wallet to create a drop: the salt carries the sender in its top 20 bytes, so the address cannot be predicted without one.'); return; }
  if (!DRAFT) DRAFT = newDraft();
  const D = DRAFT, isEth = !D.token.trim();
  V.innerHTML = eyebrow('create a drop')
    + '<h1>Who gets what.</h1>'
    + field('name', `<input id="c-name" aria-label="name" value="${esc(D.name)}" placeholder="e.g. grit · season one">`, "The drop's display name, stored on chain — shown everywhere it appears.")
    + field('token <span class="opt">· blank for ETH</span>', `<input id="c-token" aria-label="token" value="${esc(D.token)}" placeholder="0x… an ERC-20, or leave empty for ETH"><div class="res" id="c-tokenres">${isEth ? 'ETH · recipients claim ether' : isAddr(D.token) ? (D.token.toLowerCase() === A.GRIT.toLowerCase() ? '→ GRIT · 0 decimals' : 'an ERC-20 — its symbol and decimals are read at deploy') : ''}</div>`, 'Fixed for the life of the drop. One asset per drop. Fee-on-transfer and rebasing tokens are not supported: the solvency check assumes a transfer moves what it says.')
    + field('owner', `<input id="c-owner" aria-label="owner" value="${esc(D.owner)}" placeholder="0x… or a name"><div class="res" id="c-ownerres"></div>`, 'The only address that can add, set, revoke, freeze and sweep. Defaults to the connected wallet. A vault address here owns the drop from its first block, and the salt stays yours.')
    + '<div class="two">' + field('deadline <span class="opt">· optional</span>', `<input id="c-dl" class="narrow" aria-label="deadline" value="${esc(D.deadline)}" placeholder="2027-01-31">`, 'After it, the owner may sweep whatever was never claimed. Without one, unclaimed entries stay claimable forever and a frozen table holds them for good.') + field('seed <span class="opt">· optional, ETH only</span>', isEth ? ethIn(`id="c-dep" aria-label="seed in ETH" value="${esc(D.deposit)}" placeholder="0"`) : `<input id="c-dep" class="narrow" disabled value="" placeholder="send the token after">`, isEth ? 'ETH sent with the creation and held free, to list against.' : 'A token drop is seeded by a plain transfer to its address once it exists; the address is known before it is deployed.') + '</div>'
    + field('salt #', `<input id="c-n" class="narrow" type="number" min="1" step="1" aria-label="salt number" value="${esc(D.n)}">`, 'The index in your salt. Its top 20 bytes are your own address, so this is the only part you choose — and it alone fixes the address, on every chain.')
    + '<div id="c-predict"></div>'
    + '<div class="actions"><button class="btn" id="c-deploy" disabled>Deploy</button><span class="status" id="c-why"></span></div><div id="txs"></div>';
  const g = id => document.getElementById(id);
  const check = () => {
    D.name = g('c-name').value; D.token = g('c-token').value.trim(); D.owner = g('c-owner').value.trim(); D.deadline = g('c-dl').value.trim(); D.deposit = g('c-dep').value; D.n = g('c-n').value;
    const n = Number(D.n);
    const bad = !D.name.trim() ? 'the drop needs a name' : (D.token && !isAddr(D.token)) ? 'token takes an address, or nothing for ETH' : !isAddr(D.owner) ? 'owner takes an address — a name resolves on mainnet and Sepolia' : (D.deadline && isNaN(Date.parse(D.deadline))) ? 'deadline takes a date, or nothing' : !Number.isInteger(n) || n < 1 ? 'salt # is a whole number, 1 or more' : (D.deposit && !/^\d+(\.\d+)?$/.test(D.deposit.trim())) ? 'seed takes an amount of ETH, or nothing' : null;
    g('c-deploy').disabled = !!bad;
    g('c-why').className = 'status' + (bad ? ' bad' : !D.deadline ? ' warn' : ''); g('c-why').textContent = bad || (!D.deadline ? 'no deadline: what is never claimed can never be swept' : '');
    g('c-predict').innerHTML = bad ? '' : `<div class="status">will deploy to ${ext('address', '0xD5a1' + A.D4.slice(6), esc('0xD5a1' + A.D4.slice(6)))} — same address on every chain for this wallet</div>`;
    return !bad;
  };
  ['c-name', 'c-owner', 'c-dl', 'c-dep', 'c-n'].forEach(id => { if (g(id)) g(id).oninput = check; });
  g('c-token').oninput = check; g('c-token').onchange = () => createView();
  g('c-owner').onchange = async () => { const a = await addrField(g('c-owner').value, g('c-ownerres')); if (a) g('c-owner').value = a; check(); };
  g('c-deploy').onclick = async () => {
    if (!check()) return;
    g('c-deploy').disabled = true;
    const addr = '0xD5a1' + A.D4.slice(6), isE = !D.token;
    const r = await tx('create', b => { DROPS[addr] = { addr, name: D.name, token: isE ? ZERO : D.token, sym: isE ? 'ETH' : (D.token.toLowerCase() === A.GRIT.toLowerCase() ? 'GRIT' : 'TKN'), dec: isE ? 4 : 0, owner: D.owner, deadline: D.deadline ? Math.floor(Date.parse(D.deadline) / 1000) : 0, frozen: false, operators: [], balance: isE ? parseFloat(D.deposit) || 0 : 0, entries: [], activity: isE && parseFloat(D.deposit) ? [{ kind: 'seeded', what: `${eth(parseFloat(D.deposit))} at creation`, block: b }] : [] }; });
    if (r.ok) { DRAFT = null; location.hash = '#/drops/' + addr; }
  };
  check();
}

/* ---- docs ------------------------------------------------------------------------------------ */
const SECTIONS = [['what', 'Overview'], ['economics', 'Economics'], ['credits', 'Credits'], ['why', 'Purpose'], ['how', 'Mechanism'], ['create', 'Creating a drop'], ['list', 'Listing recipients'], ['claim', 'Claiming'], ['revoke', 'Revoking'], ['freeze', 'Freezing'], ['operators', 'Operators'], ['owner', 'Ownership'], ['widget', 'The widget'], ['limits', 'Limits'], ['developers', 'For developers']];
const figSeq = () => '<svg class="fig" width="600" height="236" viewBox="0 0 600 236" fill="currentColor" role="img" aria-label="one entry: the owner seeds, then adds; the add is checked against the balance; the recipient claims and is paid in the same transaction">'
  + ['owner', 'recipient', 'drop', 'token'].map((n, i) => `<rect x="${20 + i * 160}" y="6" width="100" height="26" fill="none" stroke="currentColor" stroke-width="${n === 'drop' ? 1.5 : 1.25}"/><text x="${70 + i * 160}" y="23" text-anchor="middle" font-size="11.5"${n === 'drop' ? ' font-weight="700"' : ''}>${n}</text><line class="r" x1="${70 + i * 160}" y1="32" x2="${70 + i * 160}" y2="226" stroke="currentColor" stroke-dasharray="3 3"/>`).join('')
  + '<text class="m" x="225" y="56" text-anchor="middle" font-size="10.5">seed · transfer to the drop</text><line x1="70" y1="64" x2="382" y2="64" stroke="currentColor" stroke-width="1.25"/><path d="M386 64l-8 -4v8Z"/>'
  + '<text class="m" x="225" y="92" text-anchor="middle" font-size="10.5">add(addrs, amts) · refused unless balance ≥ unclaimed + new</text><line x1="70" y1="100" x2="382" y2="100" stroke="currentColor" stroke-width="1.25"/><path d="M386 100l-8 -4v8Z"/>'
  + '<g class="d"><text x="300" y="128" text-anchor="middle" font-size="10.5">allocationOf(me) — free, any time</text><line x1="230" y1="136" x2="382" y2="136" stroke="currentColor" stroke-width="1.25" stroke-dasharray="4 3"/><path d="M386 136l-8 -4v8Z"/></g>'
  + '<text class="m" x="300" y="164" text-anchor="middle" font-size="10.5">claim() — pays the gas, sends nothing else</text><line x1="230" y1="172" x2="382" y2="172" stroke="currentColor" stroke-width="1.25"/><path d="M386 172l-8 -4v8Z"/>'
  + '<text class="m" x="455" y="192" text-anchor="middle" font-size="10.5">transfer(recipient, amount)</text><line x1="390" y1="200" x2="542" y2="200" stroke="currentColor" stroke-width="1.25"/><path d="M546 200l-8 -4v8Z"/>'
  + '<g class="t0"><text x="300" y="220" text-anchor="middle" font-size="10.5" font-weight="700">amount → recipient · the entry is marked claimed</text></g>'
  + '</svg><div class="cap">fig 1 · one entry — the recipient\'s only call is claim(); the drop\'s only payee is the listed address</div>';
const figSolv = () => '<svg class="fig" width="560" height="150" viewBox="0 0 560 150" fill="currentColor" role="img" aria-label="the balance as a strip: claimed has left, unclaimed is owed and untouchable, free is what the owner may list against or sweep">'
  + '<text x="30" y="40" font-size="11" font-weight="700">what the drop holds</text>'
  + '<rect class="t0" x="30" y="58" width="150" height="24"/><text class="pa" x="105" y="74" text-anchor="middle" font-size="10.5">unclaimed · owed</text>'
  + '<rect class="bg" x="180" y="58" width="200" height="24" stroke="currentColor" stroke-width="1.25"/><text x="280" y="74" text-anchor="middle" font-size="10.5">free · may be listed against or swept</text>'
  + '<rect x="380" y="58" width="150" height="24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-dasharray="4 3"/><text class="m" x="455" y="74" text-anchor="middle" font-size="10.5">already claimed · gone</text>'
  + '<line class="d" x1="30" y1="92" x2="380" y2="92" stroke="currentColor" stroke-width="1"/><text class="m" x="205" y="106" text-anchor="middle" font-size="10">balance = unclaimed + free</text>'
  + '<text class="m" x="30" y="134" font-size="10">add and set may only grow unclaimed into free · sweep may only take free · after the deadline, sweep may also take unclaimed</text>'
  + '</svg><div class="cap">fig 2 · solvency — the one invariant: the drop never owes more than it holds</div>';
const DOCS_CHAINS = ['ethereum', 'base', 'op mainnet', 'mega', 'robinhood', 'sepolia', 'base sepolia'];
function widgetHTML(d) {
  const e = entryOf(d, ACC), s = entryState(e, d);
  return `<div class="wdg"><div class="hd"><b>${esc(d.name)}</b><span>${cname(CFG.chainId)} · ${short(d.addr)}</span></div>${rosterHTML(d, { small: true })}<div class="ln"><span>${live(d).length} recipients · ${esc(amt(d, claimedSum(d)))} of ${esc(amt(d, allocated(d)))} claimed${d.frozen ? ' · frozen' : ''}</span>${ACC && e ? `<span class="st ${stCls(s.k)}"${s.k === 'open' ? ' style="color:var(--accent);font-weight:700"' : ''}>${esc(amt(d, e.amount))} ${esc(s.text.split(' · ')[0])} for you</span>` : ''}</div><div class="ln"><span class="dim">read-only · claims happen on the contract's own page</span><a href="#/drops/${d.addr}">open the drop →</a></div></div>`;
}
function docs() {
  V.innerHTML = `<div class="docgrid"><nav class="rail" aria-label="sections">${eyebrow('sections')}${SECTIONS.map(s => `<a href="#/docs#${s[0]}">${s[1].toLowerCase()}</a>`).join('')}</nav>
  <article class="doc">${eyebrow(`docs · ${CFG.version}`)}<h1>Drop</h1>

  <h2 id="s-what">Overview</h2>
  <p>A drop is a contract that holds one asset — ETH or an ERC-20 — and a table of addresses with the amount each may take. The owner seeds the drop and lists the recipients; any address may read the table; a listed recipient claims its amount with one call. The table is stored in the contract, not referenced by it: there is no root to verify, no file to fetch, and the contract itself refuses to list more than it holds.</p>
  <p><b>For recipients.</b> Your only interaction is <code>claim()</code> on this contract. It takes no value and needs no approval; it sends your listed amount to your address and marks the entry claimed. Anyone may send the claim for you, and it still pays you. See <a href="#/docs#claim">claiming</a>.</p>
  <p class="links">${iconLink(REPO, 'github', 'source on GitHub', 'github.com/dnznlabs/drop')}${iconLink(SITE, 'robot', 'dnzn.dev', 'dnzn.dev')}</p>

  <h2 id="s-economics">Economics</h2>
  <p>Drop is free software. The source is published under the MIT licence and the contracts take no fee: not on creation, not on listing, and never on a claim. A claim that asks for payment is not this contract.</p>
  <p>The only costs of a drop are the network's gas — for the owner, once per listed address; for each recipient, once per claim.</p>

  <h2 id="s-credits">Credits</h2>
  <p>The factory, the PUSH0 clones and the sender-bound salt derive from <a href="https://multisig.software" target="_blank" rel="noopener">multisig.software</a> by Src Co / z0r0z, by way of <a href="https://github.com/dnznlabs/rake" target="_blank" rel="noopener">Rake</a> and <a href="https://github.com/dnznlabs/runner" target="_blank" rel="noopener">Runner</a>, whose queues are this project's first operator. Merkle-root distributors — Uniswap's, Sablier's — are the prior art this deliberately does not follow. Low-level patterns follow <a href="https://github.com/Vectorized/solady" target="_blank" rel="noopener">Solady</a>.</p>
  <p>Drop is a contract-hosted dapp: this page is served by the <code>html()</code> view of a contract, as ERC-8244 proposes, and gateways reach it through ERC-5219. There is no server behind it.</p>

  <h2 id="s-why">Purpose</h2>
  <p>Most airdrop tooling stores a Merkle root on chain and the list somewhere else. That is the right trade for a million addresses and the wrong one for forty: the list cannot be read from the contract, the contract cannot know what it owes, and changing one entry means rebuilding the whole tree. For small lists that change — a season's contributors, a round of refunds, prizes, grants, a rewards sink fed by another contract — the list belongs in the contract.</p>
  <p>Putting it there buys three things. Anyone can read who is listed and for how much, from the same place the money is. The contract can enforce that it never owes more than it holds. And the claim is a function of one argument, with nothing for a recipient to supply and nothing for a phisher to imitate.</p>
  <p>The contract takes no fee, holds no administrative key other than the owner's, and cannot be upgraded.</p>

  <h2 id="s-how">Mechanism</h2>
  <p>The owner seeds the drop by sending it the asset, then adds entries. Each add is checked: the balance must cover every unclaimed entry including the new ones, or the whole batch reverts. A recipient calls <code>claim</code>; the drop transfers the amount, marks the entry, and reduces what it owes. The owner may revoke any unclaimed entry, returning its amount to the free balance, and may sweep only what is free.</p>
  ${figSeq()}
  <p>The one invariant is solvency: the balance is never less than the sum of unclaimed entries. Every write that could break it is refused.</p>
  ${figSolv()}

  <h2 id="s-create">Creating a drop</h2>
  <p>A drop is defined by an asset, an owner and an optional deadline. The asset is ETH or one ERC-20 and is fixed for the life of the drop. The owner is the address permitted to add, set, revoke, freeze, sweep and transfer; the create screen defaults to the connected wallet, and a multisig, a DAO or any other contract may be the owner.</p>
  <p>The address of a drop is determined before it is deployed and displayed on the create screen, so that it can be funded, or written into another contract, in advance. ETH sent with the creation is held free. A token drop is seeded by transferring the token to the address.</p>
  <p>The deadline, if set, is the moment after which the owner may sweep what was never claimed. Without one, unclaimed entries stay claimable indefinitely.</p>

  <h2 id="s-list">Listing recipients</h2>
  <p><code>add</code> takes arrays of addresses and amounts and lists each once. It reverts if any address is already listed, or if the drop cannot cover the total. <code>set</code> changes the amount of an existing unclaimed entry, under the same check. Neither is additive: an address has one entry with one amount, so a line pasted twice is refused rather than doubled.</p>
  <p>Each new entry is one storage write. Two hundred recipients cost about five million gas to list — cents on an L2, real money on mainnet. Drop is for lists of that size and smaller; a drop for a million addresses wants a Merkle root, which this contract does not have. The table is public and permanent: addresses and amounts remain in the chain's history after the drop is gone.</p>

  <h2 id="s-claim">Claiming</h2>
  <p>Anyone may call <code>claim()</code> for themselves, or <code>claimFor(address)</code> for any listed address; the caller pays the gas and the listed address is paid. The guarantees to a recipient are in the contract, not on this page:</p>
  <ul><li>The call takes no value and requires no approval. There is nothing to sign but the claim.</li>
  <li>The amount sent is exactly the listed amount, and it goes only to the listed address.</li>
  <li>A claim is final. The entry stays in the table, marked, as the record.</li>
  <li>Re-entry into <code>claim</code> during a claim is refused.</li></ul>
  <p>A recipient that is a contract must accept ETH, or an ETH claim reverts with <code>PayFailed</code>. The entry stays claimable; the recipient's contract is the thing to fix.</p>

  <h2 id="s-revoke">Revoking</h2>
  <p>The owner may revoke any entry that has not been claimed. Its amount returns to the free balance and the address is marked revoked in the table, visibly. A claimed entry cannot be revoked; a revoked address can be listed again with <code>add</code>.</p>
  <p>There is no delay on revocation. A delay would notify a recipient the owner intends to remove, which defeats the purpose. The owner is trusted with unclaimed funds until the table is frozen — read the table's state before relying on an entry.</p>

  <h2 id="s-freeze">Freezing</h2>
  <p><code>freeze</code> makes the table immutable: no add, set or revoke afterwards, and operators are cut off. Claims continue. What is never claimed can be swept only after the deadline, or never if the drop has none. Freezing is permanent and is the owner's way of turning a list from a promise into a record.</p>

  <h2 id="s-operators">Operators</h2>
  <p>The owner may name operator addresses. An operator can do one thing: <code>credit(to, amount)</code>, which brings the amount with the call — as ETH value, or as a token pulled from the operator — and adds it to the recipient's entry. Funds arrive with the allocation, so solvency holds by construction and crediting is the one additive write in the contract. An operator cannot set, revoke, sweep or freeze.</p>
  <p>This is how another contract pays into a drop. A Runner queue with the drop as its reward sink credits each runner as a run completes; the runner collects everything it has earned across every run with one claim. The drop's owner can still revoke a credited entry before it is claimed, which is the trust model: the owner of the drop is sovereign over its unclaimed funds.</p>

  <h2 id="s-owner">Ownership</h2>
  <p>Ownership is transferred immediately; there is no delay and no cancellation. Listed entries stay claimable under the new owner. Ownership is held separately on each chain.</p>

  <h2 id="s-widget">The widget</h2>
  <p>A drop can be shown on any page with one script tag. The widget is read-only: it draws the roster and the totals, and — given an address, or a connected wallet's — that address's own status. Its one control is a link to this page. It never sends a transaction, so a claim can only originate from the contract's own page, which is the one place a recipient should trust.</p>
  <div class="wdemo">${widgetHTML(DROPS[A.D1])}</div>
  <pre class="snip">&lt;script src="https://dnzn.dev/drop/widget.js"
  data-drop="${A.D1}"
  data-chain="1"
  data-rpc="https://YOUR-RPC-ENDPOINT"&gt;&lt;/script&gt;</pre>
  <p>Add <code>data-for="0x…"</code> to show one address's status without touching a wallet. The widget takes the host page's colours through the same tokens this page uses.</p>

  <h2 id="s-limits">Limits</h2>
  <p>The table is public and permanent, addresses and amounts included. A revocation is a visible mark against an address.</p>
  <p>Until the table is frozen, the owner may revoke any unclaimed entry and sweep the free balance at any time. A frozen drop without a deadline holds what is never claimed forever.</p>
  <p>Fee-on-transfer and rebasing tokens are not supported: the solvency check assumes a transfer moves what it says.</p>
  <p>Listing cost grows with the number of recipients. This contract has no Merkle path.</p>
  <p>A recipient that cannot receive ETH cannot claim ETH.</p>
  <p>The contracts cannot be upgraded. A defect is remedied by deploying a new drop.</p>
  <p>The contracts have not yet been audited. Security issues should be reported through the repository's <a href="${REPO}/security/advisories/new" target="_blank" rel="noopener">advisory form</a>.</p>

  <h2 id="s-developers">For developers</h2>
  <p>The source is published at <a href="${REPO}" target="_blank" rel="noopener">github.com/dnznlabs/drop</a> under the MIT licence. Both contracts reside in one file with no imports. Every function, event and error, and the <code>Snapshot</code> struct this page and the widget read, are documented in <a href="${REPO}/blob/main/docs/REFERENCE.md" target="_blank" rel="noopener">docs/REFERENCE.md</a>.</p>
  <pre>struct Entry {
    address to;      uint96 amount;
    uint32 claimedAt; bool revoked;
}
struct Snapshot {
    address token;   address owner;   string name;
    uint32 deadline; bool frozen;
    uint256 balance; uint256 unclaimed;
    uint256 count;   Entry[] page;    // offset, limit
}</pre>
  <div class="scroll"><table class="dtab"><tr><th>chain</th><th>factory</th><th>status</th></tr>${DOCS_CHAINS.map(c => `<tr><td>${c}</td><td class="dim">—</td><td class="dim">not deployed</td></tr>`).join('')}</table></div>
  </article></div>`;
}

/* ---- routing · theme ------------------------------------------------------------------------- */
function docScroll(h) { const el = h[6] === '#' ? document.getElementById('s-' + h.slice(7)) : null; if (el) el.scrollIntoView(); else scrollTo(0, 0); }
function route() {
  const h = location.hash || '#/';
  TOKEN++;
  document.getElementById('nav-drops').className = h.startsWith('#/drops') ? 'on' : '';
  document.getElementById('nav-docs').className = h.startsWith('#/docs') ? 'on' : '';
  if (h.startsWith('#/docs')) { docs(); docScroll(h); return; }
  if (h === '#/create') { scrollTo(0, 0); createView(); return; }
  const at = h.match(/^#\/drops\/(0x[0-9a-fA-F]{40})$/);
  if (at) { const was = DS.d && DS.d.addr === at[1]; detail(at[1]); if (!was) scrollTo(0, 0); return; }
  scrollTo(0, 0);
  if (h.startsWith('#/drops')) { list(); return; }
  landing();
}
addEventListener('hashchange', route);
const tb = document.getElementById('theme-btn');
const menus = [tm, wm, nm], toggle = m => menus.forEach(x => x.hidden = x === m ? !x.hidden : true);
tb.onclick = e => { e.stopPropagation(); toggle(tm); const t = store.get('theme') || 'system'; tm.querySelectorAll('div').forEach(d => d.className = d.dataset.t === t ? 'on' : ''); };
tm.onclick = e => { const t = e.target.dataset.t; if (!t) return; store.set('theme', t); const d = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme:dark)').matches); document.documentElement.className = d ? 'dark' : ''; tm.hidden = true; };
document.getElementById('who').onclick = e => { e.stopPropagation(); who(); toggle(wm); };
wm.onclick = e => { const a = e.target.dataset.a; if (!a) return; wm.hidden = true;
  if (a === 'off') { ACC = null; VAULT = false; } else if (a === 'vault') { ACC = A.ME; VAULT = true; } else { ACC = a; VAULT = false; }
  DRAFT = null; who(); route(); };
document.getElementById('net').onclick = e => { e.stopPropagation(); toggle(nm); };
document.addEventListener('click', () => toggle(null)); document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(null); });
setInterval(() => { if (location.hash.startsWith('#/drops/') && !DRAWER && !document.activeElement.matches('input,textarea')) route(); }, 30000);
if (!recents().length) { addRecent(A.D3); addRecent(A.D2); addRecent(A.D1); }
who(); route();
