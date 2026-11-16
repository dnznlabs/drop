#!/usr/bin/env node
/* Build the single-file dapp: app/src/index.html → app/dist/index.html and index.html.gz.

   node app/build.mjs [--chain 31337] [--dev] [--set NAME=value]...

   Every __NAME__ token in the source resolves from --set, then from the chain's broadcast logs (a
   deployed contract's name, uppercased, gives its checksummed address), then from the defaults below.
   --dev keeps the DEV-fenced blocks, which hold the ?rpc=&from= overrides. */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Eth from './src/eth.js';
import { assertInlineScripts } from './inline-scripts.mjs';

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
  const out = {}, withheld = new Map(), dir = join(root, 'broadcast');
  if (!existsSync(dir)) return { out, withheld };
  for (const script of readdirSync(dir).sort()) {
    const file = join(dir, script, chain, 'run-latest.json');
    if (!existsSync(file)) continue;
    const log = JSON.parse(readFileSync(file, 'utf8'));
    for (const c of creations(log)) {
      const name = c.name.toUpperCase();
      /* Checksummed: the log is lowercase, and the same address two ways gzips to two sizes. */
      out[name] = Eth.checksum(c.address);
      if (c.block != null) out[`${name}_BLOCK`] = '0x' + BigInt(c.block).toString(16);
      else withheld.set(`${name}_BLOCK`, { file, creations: creations(log).length, txs: (log.transactions || []).length, receipts: (log.receipts || []).length });
    }
  }
  return { out, withheld };
}

const { out: found, withheld } = deployed();
const values = { VERSION: 'v0.1', ...found, CHAIN_ID: chain };
argv.forEach((a, i) => {
  if (a !== '--set') return;
  const [k, ...v] = (argv[i + 1] || '').split('=');
  values[k] = v.join('=');
});

let html = readFileSync(join(here, 'src/index.html'), 'utf8');
/* An inlined file is a module for node and a plain script for the page, so its export goes. */
html = html.replace(/\/\*@inline ([\w./-]+)@\*\//g, (_, f) =>
  readFileSync(join(here, 'src', f), 'utf8').replace(/export default \w+;\s*$/, ''));
if (!dev) html = html.replace(/\/\*DEV\*\/[\s\S]*?\/\*DEV\*\//g, '');

/* Refuse rather than emit: a bundle holding a literal __NAME__ looks fine and fails at its first read. */
const missing = new Set();
html = html.replace(/__([A-Z][A-Z0-9_]*)__/g, (m, k) => { if (k in values) return values[k]; missing.add(k); return m; });
if (missing.size) {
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
  console.error(`build: nothing to substitute for ${[...missing].map(k => `__${k}__`).join(', ')} on chain ${chain}`);
  console.error("       'make deploy' writes the broadcast logs these come from, or pass --set NAME=value");
  process.exit(1);
}

/* Conservative minify: block comments, whole-line comments, leading whitespace, blank lines.
   Leading whitespace goes everywhere, <pre> and template literals included. */
html = html.replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map(l => l.replace(/^\s+/, '')).filter(l => l && !l.startsWith('//')).join('\n');

try {
  assertInlineScripts(html, 'app/dist/index.html');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(join(here, 'dist/index.html'), html);
/* Deterministic per zlib build, not across them: build through the pinned toolchain. */
const gz = gzipSync(Buffer.from(html), { level: 9 });
writeFileSync(join(here, 'dist/index.html.gz'), gz);
/* byteLength, not length: the document may carry multi-byte characters. */
console.log(`dapp: raw ${Buffer.byteLength(html)} bytes · gzip ${gz.length} bytes · chain ${chain}${dev ? ' · dev overrides kept' : ''}`);
