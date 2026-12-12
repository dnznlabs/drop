/* The injected wallet, in two halves, after `rake`'s `tools/uat/provider.mjs`.
   In the page: one EIP-6963 announcement whose `request` forwards to an exposed function, because
   the page asks EIP-6963 first (`app/src/wallet.js`). In node: reads go to the chain's `PUBLIC_RPC`
   entry, and `eth_sendTransaction` becomes a `cast send` from a keystore. The key is never in this
   tree, never on a command line and never printed: `cast` reads the keystore and its password file. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { CHAINS } from './lib.mjs';
const exec = promisify(execFile);

export const CAST = process.env.DROP_UAT_CAST || 'cast';
/* A keystore is an account name in foundry's keystore directory and a file holding its password. */
export const ENGINEER_KEY = {
  account: process.env.DROP_UAT_ACCOUNT || 'elanik',
  passfile: process.env.DROP_UAT_PASSFILE || `${process.env.HOME}/.config/elanik-wallet/keystore.pass`,
};

/* `execFile`'s own error says only "Command failed"; this keeps what `cast` printed. */
async function run(args) {
  try { return (await exec(CAST, args, { maxBuffer: 1 << 24 })).stdout.trim(); } catch (e) {
    const detail = [e.stderr, e.stdout].map(s => String(s || '').trim()).filter(Boolean).join(' | ').slice(0, 600);
    throw new Error(`cast ${args[0]} failed: ${detail || e.message}`);
  }
}
const keyArgs = key => ['--account', key.account, '--password-file', key.passfile];

/** One send from `key`, retried once only if the account's nonce shows nothing went out, so a send
    that landed is never sent twice. Returns the receipt as `cast` prints it. */
export async function castSend(chainId, key, from, args) {
  const rpc = CHAINS[chainId].rpc;
  const nonce = async () => Number(await run(['nonce', from, '--rpc-url', rpc]));
  const before = await nonce();
  const full = ['send', ...args, '--rpc-url', rpc, ...keyArgs(key), '--json'];
  try { return JSON.parse(await run(full)); } catch (e) {
    const after = await nonce();
    if (after > before) throw new Error(`${e.message} — and the nonce moved ${before} → ${after}, so something was sent; not retrying`);
    return JSON.parse(await run(full));
  }
}
export const castCall = (chainId, args) => run(['call', ...args, '--rpc-url', CHAINS[chainId].rpc]);
export const receipt = async (chainId, hash) => JSON.parse(await run(['receipt', hash, '--rpc-url', CHAINS[chainId].rpc, '--json']));

/** Installs the wallet on `page` for `who` ({ address, key }) on `chainId`. `page.sent` collects
    every transaction the page sent, with its receipt's status, in order. */
export async function wallet(page, chainId, who) {
  const rpc = CHAINS[chainId].rpc;
  page.sent = [];
  page.walletLog = [];
  await page.exposeFunction('__uatRpc', async (method, params) => {
    page.walletLog.push(method);
    try {
      switch (method) {
        case 'eth_chainId': return { result: '0x' + chainId.toString(16) };
        case 'eth_accounts': case 'eth_requestAccounts': return { result: [who.address] };
        case 'wallet_requestPermissions': return { result: [{ parentCapability: 'eth_accounts' }] };
        case 'wallet_switchEthereumChain': case 'wallet_addEthereumChain': return { result: null };
        case 'eth_sendTransaction': {
          const t = params[0] || {};
          const args = [t.to, t.data && t.data !== '0x' ? t.data : '0x'];
          if (t.value && BigInt(t.value) > 0n) args.push('--value', BigInt(t.value).toString());
          /* The page declares a batch's gas itself (#66, #106); a wallet that dropped it would be
             testing the wallet's estimate instead of the page's. */
          if (t.gas) args.push('--gas-limit', BigInt(t.gas).toString());
          const r = await castSend(chainId, who.key, who.address, args);
          page.sent.push({ to: t.to, hash: r.transactionHash, status: r.status, gasUsed: Number(r.gasUsed), block: Number(r.blockNumber), declared: t.gas ? Number(BigInt(t.gas)) : null });
          return { result: r.transactionHash };
        }
        default: {
          const res = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
          const body = await res.json();
          return body.error ? { error: body.error } : { result: body.result };
        }
      }
    } catch (e) { return { error: { code: -32000, message: String(e.message || e) } }; }
  });
  await page.addInitScript(({ address }) => {
    const provider = {
      request: async ({ method, params }) => {
        const r = await window.__uatRpc(method, params || []);
        if (r.error) { const e = new Error(r.error.message); e.code = r.error.code; e.data = r.error.data; throw e; }
        return r.result;
      },
      on() {}, removeListener() {},
    };
    const info = Object.freeze({ uuid: '6f0d5f2e-0000-4000-8000-000000000112', name: 'uat · cast', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', rdns: 'dev.dnzn.uat' });
    const announce = () => dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
    addEventListener('eip6963:requestProvider', announce);
    announce();
    window.__uatAccount = address;
  }, { address: who.address });
}
