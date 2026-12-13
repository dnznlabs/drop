/* Criterion 9's rows without a wallet: the page opened on the served URL and checked against the
   chain at the block the page says it read. Each row returns what it read and throws on its first
   miss. `nologs` is the same rows with every `eth_getLogs` refused, and `control` is the row that
   must fail. */
import { CHAINS, DNZN, PAGE, Model, Miss, eq, has, truthy, until, snapshot, unitOf, figures, viewText, text, asOf, ticks, open } from './lib.mjs';

const short = a => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** Refuses every `eth_getLogs` the page sends to its endpoint, in a single call or a batch, with the
    shape an endpoint that does not serve logs answers. Everything else goes to the chain. */
export const refuseLogs = chainId => async page => {
  let refused = 0;
  await page.route(u => u.href.startsWith(CHAINS[chainId].rpc), async route => {
    const body = route.request().postData() || '';
    if (!body.includes('eth_getLogs')) return route.continue();
    const msg = JSON.parse(body), one = m => m.method === 'eth_getLogs'
      ? (refused++, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'the method eth_getLogs does not exist/is not available' } })
      : null;
    if (Array.isArray(msg) && msg.some(m => m.method !== 'eth_getLogs')) return route.continue();
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(Array.isArray(msg) ? msg.map(one) : one(msg)) });
  });
  page.refusedLogs = () => refused;
};

/* The ticks are painted once the read is in; the stamp moves with every re-read, so the stamp and
   the ticks are read together and the pair kept only when two reads agree. */
async function settledTicks(page, scope, label) {
  let last = null;
  return until(label, async () => {
    const t = await ticks(page, scope), b = await asOf(page);
    if (!b || Object.keys(t).length < 4) return false;
    const key = JSON.stringify([t, b]);
    if (key === last) return { ticks: t, block: b };
    last = key;
    return false;
  }, { every: 1500 });
}

function sameFigures(row, got, want) {
  for (const k of ['claimed', 'unclaimed', 'surplus', 'funded']) eq(row, `${k} tick`, got[k], want[k]);
}

/** The featured drop on the landing panel: its name and its four figures, at the page's own block. */
export async function featured(browser, chainId, { route, against = DNZN } = {}) {
  const page = await open(browser, chainId, '#/', { route });
  const { ticks: t, block } = await settledTicks(page, '#view', 'featured ticks');
  /* `against` is the drop the figures are checked against: DNZN's, except in `control`, which
     plants another drop's so that the miss is a figure's and not the name's. */
  const snap = await snapshot(chainId, DNZN, block), unit = await unitOf(chainId, snap);
  has('featured', 'the featured drop\'s name', await viewText(page), `FEATURED · ${snap.name}`);
  const want = against === DNZN ? snap : await snapshot(chainId, against, block);
  sameFigures('featured', t, figures(want, await unitOf(chainId, want)));
  has('featured', 'the recipient count', await viewText(page), `${Number(snap.count)} recipient`);
  eq('featured', 'page errors', page.errors.join(' | '), '');
  const out = { block, name: snap.name, ...figures(snap, unit), count: Number(snap.count), logsRefused: page.refusedLogs?.() };
  await page.context().close();
  return out;
}

/** A drop's own page: its figures, its count line, and its first page of rows, each row's address,
    status and amount against `snapshot(0, 50)` at the page's block. */
export async function roster(browser, chainId, drop, { route } = {}) {
  const page = await open(browser, chainId, `#/drops/${drop}`, { route });
  const { ticks: t, block } = await settledTicks(page, '#view', `${drop} ticks`);
  const snap = await snapshot(chainId, drop, block), unit = await unitOf(chainId, snap);
  sameFigures('roster', t, figures(snap, unit));
  const count = Number(snap.count), claimedN = snap.page.filter(e => e.claimed > 0n).length, revokedN = snap.page.filter(e => e.revokedAt !== 0n).length;
  has('roster', 'the count line', await viewText(page), `${count} listed · ${claimedN} claimed · ${revokedN} revoked${count > snap.page.length ? ` in the first ${snap.page.length}` : ''}`);
  let rows = [];
  if (count === 0) has('roster', 'an empty table', await text(page, '#ledger-slot'), 'nobody has been listed yet.');
  else {
    if (count > 8) await page.click('#more');
    rows = await until('the rows', async () => {
      const r = await page.$$eval('#ledger-slot .rcp', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
      return r.length ? r : false;
    });
    eq('roster', 'rows on the first page', rows.length, Math.min(PAGE, count));
    /* The page sorts nothing but the viewer's own row first, and there is no viewer here, so row i
       is entry i. */
    snap.page.forEach((e, i) => {
      /* On Ethereum a row with a name shows the name in place of the address (decision 17). */
      if (!/^\S+\.(eth|wei) /.test(rows[i])) has('roster', `row ${i}'s address`, rows[i], short(e.addr));
      const due = e.allocated - e.claimed;
      const want = e.revokedAt !== 0n ? null : Model.amount(due > 0n ? due : e.claimed, unit);
      if (want) has('roster', `row ${i}'s amount`, rows[i], want);
      has('roster', `row ${i}'s status`, rows[i], e.revokedAt !== 0n ? 'revoked' : e.claimed > 0n && due === 0n ? 'claimed' : 'claimable');
    });
  }
  const acts = await until('the activity section', async () => { const a = await text(page, '#acts'); return a && !/reading the logs/.test(a) ? a : false; });
  eq('roster', 'page errors', page.errors.join(' | '), '');
  const out = { drop, block, name: snap.name, ...figures(snap, unit), count, rowsShown: rows.length, activity: acts.slice(0, 80), logsRefused: page.refusedLogs?.() };
  await page.context().close();
  return out;
}

/** `#/docs`: every section the side list names is a heading on the page, the footer and the
    eyebrow name one commit, and the two widget mounts read the featured drop. */
export async function docs(browser, chainId, { route } = {}) {
  const page = await open(browser, chainId, '#/docs', { route });
  await until('the docs headings', async () => (await page.$$('h2[id^="s-"]')).length > 10);
  const links = await page.$$eval('a[href^="#/docs#"], [data-sec]', els => els.map(e => (e.getAttribute('href') || '').split('#').pop() || e.getAttribute('data-sec')));
  const heads = await page.$$eval('h2[id^="s-"]', els => els.map(e => [e.id, e.innerText.trim()]));
  for (const [id, title] of heads) truthy('docs', `${id} has a title`, title);
  const foot = /dnzn labs · ([0-9a-f]{7})/.exec(await text(page, 'footer'));
  truthy('docs', 'the footer names a commit', foot);
  has('docs', 'the eyebrow names the footer\'s commit', (await viewText(page)).toLowerCase(), `docs · ${foot[1]}`);
  const w = await until('both widget mounts', async () => {
    const m = await page.$$eval('.wdg', els => els.map(e => [e.getAttribute('data-variant') || 'full', e.innerText.replace(/\s+/g, ' ').trim()]));
    return m.length === 2 && m.every(([, t]) => /recipients/.test(t)) ? m : false;
  });
  const snap = await snapshot(chainId, DNZN), unit = await unitOf(chainId, snap), f = figures(snap, unit);
  const [full, compact] = [w.find(x => x[0] === 'full')[1], w.find(x => x[0] === 'compact')[1]];
  for (const [form, t] of [['full', full], ['compact', compact]]) {
    has('widget', `the ${form} form's name`, t, snap.name);
    has('widget', `the ${form} form's chain`, t, CHAINS[chainId].name);
    has('widget', `the ${form} form's count`, t, `${Number(snap.count)} recipient`);
  }
  for (const k of ['claimed', 'unclaimed', 'surplus', 'funded']) has('widget', `the full form's ${k}`, full, `${f[k]} ${k}`);
  /* The compact line is claimed of what was listed, claimed plus unclaimed; surplus is not in it. */
  has('widget', 'the compact form\'s claimed of listed', compact, `${f.claimed} of ${Model.amount(snap.claimed + snap.unclaimed, unit)} claimed`);
  eq('docs', 'page errors', page.errors.join(' | '), '');
  const out = { sections: heads.length, links: links.length, commit: foot[1], widget: { full, compact } };
  await page.context().close();
  return out;
}

/** The row that must fail: the featured panel checked against another drop's snapshot. A driver
    that cannot fail has shown nothing, so the run fails if this one passes. */
export async function control(browser, chainId, other) {
  try { await featured(browser, chainId, { against: other }); }
  catch (e) {
    /* It must fail for the planted reason, a figure, and not for anything else that could go wrong. */
    if (e instanceof Miss && / tick — /.test(e.message)) return { failed: e.message };
    throw e;
  }
  throw new Error(`control: the featured panel passed against ${other}'s snapshot, so the figures row cannot fail`);
}
