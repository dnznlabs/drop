#!/usr/bin/env node
/* M04 criterion 9's driver, through the served page (`https://drop.dnzn.dev/`), never `localhost` and
   never `?rpc=`.

   node run.mjs read  --chain 11155111 [--roster 0x…] [--control 0x…]   the rows without a wallet
   node run.mjs write --chain 11155111 [--rows a,b]     the engineer's wallet rows (writes.mjs)

   Exits non-zero on the first miss. `read` includes the row that must fail. */
import { CHAINS, launch } from './lib.mjs';
import * as R from './read.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const mode = process.argv[2];
const chainId = Number(arg('chain'));
if (!CHAINS[chainId] || !['read', 'write'].includes(mode)) {
  console.error(`usage: node run.mjs read|write --chain ${Object.keys(CHAINS).join('|')}`);
  process.exit(2);
}
/* The drop with rows for the roster row. The scratch drop from #107 has 882 rows on Sepolia and
   1,400 on Base Sepolia, enough that the first page is a full 50 and the count line says so. */
const ROSTER = arg('roster', '0x1f2f6545566d74F1e6F21288F80608541C1d4ED9');
/* The drop the control row checks the featured panel against. On a mainnet, where the featured drop
   is the only one, the factory's `implementation()` serves: an empty snapshot, so every figure differs. */
const CONTROL = arg('control', ROSTER);

const say = (id, o) => console.log(`✓ ${id.padEnd(16)} ${JSON.stringify(o)}`);
const browser = await launch();
let code = 0;
try {
  if (mode === 'read') {
    console.log(`read · ${CHAINS[chainId].name} · ${CHAINS[chainId].base} · ${new Date().toISOString()}`);
    say('featured', await R.featured(browser, chainId));
    say('roster featured', await R.roster(browser, chainId, '0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3'));
    say('roster', await R.roster(browser, chainId, ROSTER));
    say('docs+widget', await R.docs(browser, chainId));
    const route = R.refuseLogs(chainId);
    say('nologs featured', await R.featured(browser, chainId, { route }));
    const nl = await R.roster(browser, chainId, ROSTER, { route });
    if (!nl.logsRefused) throw new Error('nologs: no eth_getLogs reached the refusal, so the row refused nothing');
    if (/nothing has happened/.test(nl.activity)) throw new Error(`nologs: the activity section claims an empty history it could not read: ${nl.activity}`);
    say('nologs roster', nl);
    say('nologs docs', await R.docs(browser, chainId, { route }));
    say('control', await R.control(browser, chainId, CONTROL));
  } else {
    const W = await import('./writes.mjs');
    await W.run(browser, chainId, { rows: (arg('rows', '') || '').split(',').filter(Boolean), arg });
  }
  console.log('PASS');
} catch (e) {
  console.error(`FAIL ${e.message}`);
  code = 1;
} finally {
  await browser.close();
}
process.exit(code);
