#!/usr/bin/env node
/* Build the single-file dapp and the widget: app/src/index.html → app/dist/index.html and
   index.html.gz, app/src/widget.js → app/dist/widget.js, app/src/host.html → app/dist/host.html.

   node app/build.mjs [--chain 31337] [--dev] [--set NAME=value]...

   Every __NAME__ token in the source resolves from --set, then from the chain's broadcast logs (a
   deployed contract's name, uppercased, gives its checksummed address), then from the defaults below.
   --dev keeps the DEV-fenced blocks, which hold the ?rpc=&from= overrides. */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from './src/eth.js';
import { assertInlineScripts } from './inline-scripts.mjs';
import { withPolicy, publicRpc } from './csp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const dev = argv.includes('--dev');
const chain = flag('chain', '31337');

/* A `CREATE` or a `CREATE2`. Both: a salted `new` is routed through the keyless proxy, so these
   deploys are logged `CREATE2` and a `CREATE`-only filter resolves nothing. */
const isCreate = t => t.transactionType === 'CREATE' || t.transactionType === 'CREATE2';
/* Whether a creation block read out of `log` can be trusted to its contract: one creation, and a
   receipt for every transaction. `run-latest.json` carries `transactions` and `receipts` as two
   lists joined only by `transactions[i].hash === receipts[j].transactionHash`, and rake's m03-t06
   found that join filing a hash under the wrong transaction object. With a single creation in the
   log there is only one answer the pairing can give, whichever receipt it picks up. */
const pairable = log => {
  const txs = log.transactions || [], receipts = log.receipts || [];
  return txs.filter(isCreate).length === 1 && receipts.length === txs.length;
};
/* Every contract `log` created. The address comes off the transaction, so it is sound whatever the
   receipts say; the block comes off the hash join, so it is `null` unless the log is pairable. A
   withheld block is not a silent omission — see the refusal below. */
function creations(log) {
  const blocks = new Map((log.receipts || []).map(r => [r.transactionHash, r.blockNumber]));
  const trust = pairable(log);
  return (log.transactions || []).filter(t => isCreate(t) && t.contractName).map(t => ({
    name: t.contractName,
    address: t.contractAddress,
    block: trust && blocks.has(t.hash) ? blocks.get(t.hash) : null,
  }));
}

/* A contract's address, and the block it was created in as `<NAME>_BLOCK`: a log scan needs a
   `fromBlock`, and genesis is not one on a chain with a history.

   A `fromBlock` off a mispaired receipt looks fine and silently starts a log scan in the wrong
   place, so a log whose pairing cannot be trusted yields its addresses and no block at all.
   `withheld` remembers which, so a bundle that turns out to need one is refused with the reason
   rather than with "nothing to substitute" (ported from rake's app/build.mjs at bce6b0f). */
function deployed() {
  const out = {}, withheld = new Map(), from = new Map(), twice = new Map(), dir = join(root, 'broadcast');
  if (!existsSync(dir)) return { out, withheld, twice };
  for (const script of readdirSync(dir).sort()) {
    const file = join(dir, script, chain, 'run-latest.json');
    if (!existsSync(file)) continue;
    const log = JSON.parse(readFileSync(file, 'utf8'));
    for (const c of creations(log)) {
      const name = c.name.toUpperCase();
      /* Two logs creating one name would pair the later one's address with whichever block survived,
         silently (the review's R-09): a name created more than once is refused where it is used. */
      if (from.has(name)) { twice.set(name, [from.get(name), file]); twice.set(`${name}_BLOCK`, [from.get(name), file]); }
      from.set(name, file);
      /* Checksummed: the log is lowercase, and the same address two ways gzips to two sizes. */
      out[name] = Eth.checksum(c.address);
      if (c.block != null) out[`${name}_BLOCK`] = '0x' + BigInt(c.block).toString(16);
      else withheld.set(`${name}_BLOCK`, { file, creations: creations(log).length, txs: (log.transactions || []).length, receipts: (log.receipts || []).length });
    }
  }
  return { out, withheld, twice };
}

const { out: found, withheld, twice } = deployed();
const values = { ...found, CHAIN_ID: chain };
argv.forEach((a, i) => {
  if (a !== '--set') return;
  const [k, ...v] = (argv[i + 1] || '').split('=');
  values[k] = v.join('=');
  twice.delete(k);
});
/* The chain is named once, by --chain: the addresses were read from its logs and build.json gates the
   upload on it, so a --set CHAIN_ID that differs would gate one chain and ship another's (CF-10). */
if (values.CHAIN_ID !== chain) {
  console.error(`build: --set CHAIN_ID=${values.CHAIN_ID} disagrees with --chain ${chain}, which the addresses were read from;`);
  console.error('       name the chain with --chain alone');
  process.exit(1);
}

/* The implementation every drop is a clone of. The factory creates it in its own constructor with
   `new Drop{salt: 0}`, so it is in no broadcast log, but its address is a function of the factory and
   `Drop`'s creation code: the page compares every drop's code with a clone of it (the review's R-01)
   and derives CREATE2 addresses from it (R-05), so a provider cannot choose it. */
if (!values.DROP && values.DROPFACTORY) {
  const art = join(root, 'out/Drop.sol/Drop.json');
  if (existsSync(art)) {
    const code = JSON.parse(readFileSync(art, 'utf8')).bytecode.object.replace(/^0x/, '');
    const hash = Eth.keccak(Eth.hexBytes(code));
    values.DROP = Eth.checksum('0x' + Eth.keccak(Eth.hexBytes('ff' + values.DROPFACTORY.slice(2) + '0'.repeat(64) + hash)).slice(24));
  }
}

/* Every substituted value has a declared shape, checked before it is spliced into a script or into
   markup (the review's R-11): a value from `--set` or a broadcast log reaches the page raw, so a
   quote or a tag in one would be code. A token with no shape fails closed. */
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const SHAPES = {
  CHAIN_ID: /^[1-9][0-9]*$/, APP: ADDRESS, DROPFACTORY: ADDRESS, DROP: ADDRESS, DROPFACTORY_BLOCK: /^0x[0-9a-f]+$/,
  FEATURED_SALT: /^0x[0-9a-fA-F]{64}$/, STRICT_SALT: /^0x[0-9a-fA-F]{64}$/, COMMIT: /^[0-9a-f]{7,40}$/,
  WIDGET_SRI: /^sha384-[A-Za-z0-9+/]{64}$/,
};

/* Refuse rather than emit: a bundle holding a literal __NAME__ looks fine and fails at its first
   read. One function for the three documents, so each refusal names the file it came from. */
function substitute(text, label) {
  const missing = new Set();
  const out = text.replace(/__([A-Z][A-Z0-9_]*)__/g, (m, k) => {
    if (!(k in values)) { missing.add(k); return m; }
    if (twice.has(k)) {
      console.error(`build: ${k.replace(/_BLOCK$/, '')} is created by both ${twice.get(k).join(' and ')} on chain ${chain},`);
      console.error('       so its address and its block could come from two different deploys. Remove the stale');
      console.error(`       log, or pass the value with --set ${k}=…`);
      process.exit(1);
    }
    if (!SHAPES[k]) { console.error(`build: __${k}__ in ${label} has no declared shape — add one to SHAPES in app/build.mjs`); process.exit(1); }
    if (!SHAPES[k].test(String(values[k]))) { console.error(`build: ${k}=${JSON.stringify(values[k])} is not the shape __${k}__ takes (${SHAPES[k]})`); process.exit(1); }
    return values[k];
  });
  if (!missing.size) return out;
  /* A block this build deliberately withheld is a different failure with a different fix, so it
     gets its own message: the log is there, it just cannot say which receipt belongs to which
     contract. */
  for (const k of missing) {
    if (!withheld.has(k)) continue;
    const w = withheld.get(k);
    console.error(`build: ${w.file} has ${w.creations} creations and ${w.receipts} receipts for ${w.txs} transactions,`);
    console.error('       so a creation block read from it cannot be trusted. One creation per script is what');
    console.error('       makes the pairing safe: a receipt is joined to its transaction by hash, and that join');
    console.error('       has been seen filing a hash under the wrong transaction, which would give a contract');
    console.error('       some other call\'s block and lose every log in between. Split the script, or pass the');
    console.error(`       block with --set ${k}=0x…`);
    process.exit(1);
  }
  console.error(`build: nothing to substitute for ${[...missing].map(k => `__${k}__`).join(', ')} in ${label} on chain ${chain}`);
  console.error("       'make deploy' writes the broadcast logs these come from, or pass --set NAME=value");
  process.exit(1);
}

/* Conservative minify: block comments, whole-line comments, leading whitespace, blank lines.
   Leading whitespace goes everywhere, <pre> and template literals included. */
const minify = text => text.replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map(l => l.replace(/^\s+/, '')).filter(l => l && !l.startsWith('//')).join('\n');
/* The widget's own strip; the page's is spelled out below, where test/nowallet.test.mjs lifts it. */
const undev = text => (dev ? text : text.replace(/\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g, ''));

/* The widget is built **before** the page, so the page can carry the widget's own hash: the `#/docs`
   snippet offers a cross-origin script tag, and `integrity` is what makes it safe to paste. Computed
   here and substituted, never typed (Rake's app/build.mjs at a5ab262, 142–194).
   The budget (M02 criterion 7, the design brief § 1) gates every build rather than sitting in a
   handoff: one SSTORE2 chunk holds 24,000 bytes, so the limit that bites is the design's. Decision 33:
   it may be raised by a ruling when the widget needs more, never to make a build pass. */
const WIDGET_MAX = 10240;
const widget = minify(substitute(undev(readFileSync(join(here, 'src/widget.js'), 'utf8')), 'app/src/widget.js'));
const widgetBytes = Buffer.byteLength(widget);
if (widgetBytes > WIDGET_MAX) {
  console.error(`build: the widget is ${widgetBytes} bytes, ${widgetBytes - WIDGET_MAX} over the ${WIDGET_MAX}-byte budget`);
  console.error("       the budget is the design's, not the chunk's — cut the widget, or re-argue the budget");
  process.exit(1);
}
const widgetSri = 'sha384-' + createHash('sha384').update(widget).digest('base64');
values.WIDGET_SRI = widgetSri;

let html = readFileSync(join(here, 'src/index.html'), 'utf8');
/* An inlined file is a module for node and a plain script for the page, so its export goes. */
html = html.replace(/\/\*@inline ([\w./-]+)@\*\//g, (_, f) =>
  readFileSync(join(here, 'src', f), 'utf8').replace(/export default \w+;\s*$/, ''));
if (!dev) html = html.replace(/\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g, '');
html = minify(substitute(html, 'app/src/index.html'));

try {
  assertInlineScripts(html, 'app/dist/index.html');
  /* The shipped bundle carries its CSP (decision 45, `app/csp.mjs`), hashed over the scripts as they
     are now, so nothing may edit a script after this line. A dev bundle carries none: its `?rpc=`
     override reaches whatever URL it is given. */
  if (!dev) html = withPolicy(html, publicRpc(readFileSync(join(here, 'src/index.html'), 'utf8')), chain);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

/* The host page is a foil: substituted so its script can reach the factory and the chain, and
   otherwise copied as written. Nothing reads it but a developer's browser; `Chunks.s.sol` never does. */
const host = substitute(readFileSync(join(here, 'src/host.html'), 'utf8'), 'app/src/host.html');

/* Every refusal above this line leaves app/dist as it was: a dist whose files disagree is one
   `make chunks` would upload half of. */
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(join(here, 'dist/index.html'), html);
/* Deterministic per zlib build, not across them: build through the pinned toolchain. */
const gz = gzipSync(Buffer.from(html), { level: 9 });
writeFileSync(join(here, 'dist/index.html.gz'), gz);
/* Raw, never gzipped: App's `widget()` serves the bytes as they are. */
writeFileSync(join(here, 'dist/widget.js'), widget);
writeFileSync(join(here, 'dist/host.html'), host);
/* What this dist is, for whatever reads it next: an upload must not take a dev bundle, or one built
   for another chain (`shared`'s dapp template at c2c9a14; `tools/upload-calldata.mjs` reads it). */
writeFileSync(join(here, 'dist/build.json'), JSON.stringify({ chain, dev }, null, 2) + '\n');
/* byteLength, not length: the document may carry multi-byte characters. */
console.log(`dapp: raw ${Buffer.byteLength(html)} bytes · gzip ${gz.length} bytes · chain ${chain}${dev ? ' · dev overrides kept' : ''}`);
console.log(`widget: raw ${widgetBytes} bytes · budget ${WIDGET_MAX} · ${WIDGET_MAX - widgetBytes} left · ${widgetSri}`);
