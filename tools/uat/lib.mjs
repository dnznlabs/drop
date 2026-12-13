/* What every row shares: the chains as the page names them, a chain read that is not the page's, the
   assertions, and a browser opened on the served page. A row throws a `Miss` on its first wrong fact;
   nothing here sleeps where it can poll. */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import Eth from '../../app/src/eth.js';
import Model from '../../app/src/model.js';

export { Eth, Model };

/* `rpc` is the page's own `PUBLIC_RPC` entry (`app/src/index.html`, the `PUBLIC_RPC` line), so every
   read here is the read the page makes. `base` is the served page, never `localhost` and never
   `?rpc=` (criterion 9). If either moves, these move with it. */
export const CHAINS = {
  1: { name: 'mainnet', rpc: 'https://ethereum-rpc.publicnode.com', base: 'https://drop.dnzn.dev/' },
  8453: { name: 'base', rpc: 'https://base-rpc.publicnode.com', base: 'https://drop.dnzn.dev/8453/' },
  11155111: { name: 'sepolia', rpc: 'https://ethereum-sepolia-rpc.publicnode.com', base: 'https://drop.dnzn.dev/11155111/' },
  84532: { name: 'base sepolia', rpc: 'https://base-sepolia-rpc.publicnode.com', base: 'https://drop.dnzn.dev/84532/' },
};
/* DNZN's drop, the page's featured drop, at the same address on every chain (`RUNBOOK.md` § 0). */
export const DNZN = '0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3';
export const VAULT = '0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790';
export const FACTORY = '0x00d767F0555d73105703afc65F3AC15eDfC570C0';
export const ENGINEER = '0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d';
export const PAGE = 50;

export class Miss extends Error {
  constructor(row, what, got, want) {
    const show = v => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? `${x}n` : x));
    super(`row ${row}: ${what} — got ${show(got)}, expected ${show(want)}`);
    this.row = row;
  }
}
export const eq = (row, what, got, want) => { if (got !== want) throw new Miss(row, what, got, want); return got; };
export const has = (row, what, hay, needle) => {
  if (!String(hay ?? '').includes(needle)) throw new Miss(row, what, String(hay ?? '').slice(0, 240), `to contain ${JSON.stringify(needle)}`);
  return true;
};
export const truthy = (row, what, got) => { if (!got) throw new Miss(row, what, got, 'a truthy value'); return got; };

/** Polls rather than sleeps: a public endpoint's round trip is not a fixed number. */
export async function until(label, fn, { ms = 120000, every = 1000 } = {}) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`${label}: still not true after ${Math.round((Date.now() - t0) / 1000)} s`);
    await new Promise(r => setTimeout(r, every));
  }
}

let rid = 1;
/** One JSON-RPC call to the chain's endpoint, from node, so a figure the page shows is checked
    against a read the page did not make. */
export async function rpc(chainId, method, params) {
  const res = await fetch(CHAINS[chainId].rpc, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: rid++, method, params }),
  });
  const body = await res.json();
  if (body.error) { const e = new Error(body.error.message); e.code = body.error.code; e.data = body.error.data; throw e; }
  return body.result;
}
const hexBlock = n => (typeof n === 'string' && !/^\d+$/.test(n) ? n : '0x' + BigInt(n).toString(16));
export async function call(chainId, to, sig, args, types, at = 'latest') {
  return Eth.dec(types, await rpc(chainId, 'eth_call', [{ to, data: Eth.enc(sig, args) }, hexBlock(at)]));
}
/* The field names are the page's own (`SNAP_AT` and `ENTRY_AT` in `app/src/index.html`), read from
   the source rather than copied, so a reordered struct cannot leave this decoding a different one. */
const SRC = readFileSync(new URL('../../app/src/index.html', import.meta.url), 'utf8');
const names = k => JSON.parse(new RegExp(`const ${k} = (\\[[^\\]]*\\]);`).exec(SRC)[1].replace(/'/g, '"'));
const SNAP_AT = names('SNAP_AT'), ENTRY_AT = names('ENTRY_AT');
const named = (keys, t) => Object.fromEntries(keys.map((k, i) => [k, t[i]]));
/** `snapshot(0, limit)` decoded as the page decodes it, at a block. */
export async function snapshot(chainId, drop, at = 'latest', limit = PAGE) {
  const [t] = await call(chainId, drop, 'snapshot(uint256,uint256)', [0, limit], [Model.SNAPSHOT_T], at);
  const s = named(SNAP_AT, t);
  s.page = s.page.map(e => named(ENTRY_AT, e));
  return s;
}
export async function allocationOf(chainId, drop, who, at = 'latest') {
  const [e] = await call(chainId, drop, 'allocationOf(address)', [who], [Model.ENTRY_T], at);
  return named(ENTRY_AT, e);
}
/** The unit the page formats a drop's amounts in: `null` for ETH, else the token's own words. */
export async function unitOf(chainId, snap) {
  if (/^0x0{40}$/i.test(snap.token)) return null;
  const [sym] = await call(chainId, snap.token, 'symbol()', [], ['string']);
  const [dec] = await call(chainId, snap.token, 'decimals()', [], ['uint256']);
  return { token: snap.token, symbol: sym, decimals: Number(dec) };
}
/** The four solvency ticks as the page prints them (`ticks` in `app/src/index.html`). */
export function figures(snap, unit) {
  const s = Model.solvency(snap);
  return { claimed: Model.amount(s.claimed, unit), unclaimed: Model.amount(snap.unclaimed, unit),
    surplus: Model.amount(s.surplus, unit), funded: Model.amount(s.funded, unit) };
}

/* `textContent` of `<body>` includes the inline bundle, so a match against it can pass on a page that
   painted nothing. Every read here is the rendered text of the view. */
export const viewText = page => page.evaluate(() => (document.getElementById('view')?.innerText || '').replace(/\s+/g, ' ').trim());
export const text = (page, sel) => page.evaluate(s => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ').trim(), sel);
/** The block the page says it read at (`stamp`): the figures are checked against that block. */
export const asOf = async page => {
  const m = /as of block (\d+)/.exec(await text(page, '#asof'));
  return m ? Number(m[1]) : null;
};
/** The ticks on screen, inside `scope`, as { name: figure }. */
export const ticks = (page, scope) => page.evaluate(s => Object.fromEntries([...document.querySelectorAll(`${s} .tick`)]
  .map(t => [t.querySelector('.nm')?.innerText.trim(), t.querySelector('b')?.innerText.trim()])), scope);

/* The browser this playwright-core expects, unless the caller names one. */
export const EXEC = process.env.DROP_UAT_CHROME || undefined;

/** A fresh page on `chain`'s served URL at `hash`, with an optional init script (the wallet) and an
    optional route (the refused logs). Page errors are collected and fail the row that reads them. */
export async function open(browser, chainId, hash, { init, route } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e && e.message || e)));
  if (init) await init(page);
  if (route) await route(page);
  await page.goto(CHAINS[chainId].base + hash, { waitUntil: 'domcontentloaded', timeout: 120000 });
  return page;
}
export const launch = () => chromium.launch(EXEC ? { executablePath: EXEC } : {});
