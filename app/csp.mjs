/* The document's Content-Security-Policy (FE-15, decision 45), carried in its own bytes as a
   `<meta http-equiv>` because `html()` returns bytes and no headers.

   It takes effect through `App`'s gzip bootstrap: the policy enters with the swapped-in tree, and
   every script the bootstrap re-creates after that is checked against it. Measured in Chromium 158,
   served and through `document.write`, gw44's no-worker path (`SECURITY.md` § The page's
   Content-Security-Policy). A script that runs before the swap, which is where a gateway injects
   one, is not stopped by it; what it reaches afterwards is.

   - `script-src` is the sha256 of each inline script, as built, and nothing else: no
     `'unsafe-inline'`, no `'unsafe-eval'`, so a script or handler added to the document later runs
     only if its bytes are one of these.
   - `connect-src` is every origin in `PUBLIC_RPC` that the page fetches: this chain's entry, for
     every read, and each `https:` entry, which `liveCheck` asks whether `App` holds a document
     there. Another dev chain's loopback entry is never fetched and is not named. The wallet is
     reached through its provider, which no page policy governs.
   - `style-src 'unsafe-inline'`: the solvency bar's widths are inline `style` attributes (AGENTS.md
     § The dapp), which a hash cannot name.
   - `img-src data:` for the favicon; everything else falls to `default-src 'none'`. */

import { createHash } from 'node:crypto';

const sha256 = text => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

/** The text of every `<script>` in `html`, in order. The build already refuses one with attributes. */
export function scriptBodies(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
}

/** The policy for `html` built for `chain`, whose page reads the endpoints in `rpcs` (`PUBLIC_RPC`). */
export function policy(html, rpcs, chain) {
  const scripts = [...new Set(scriptBodies(html).map(sha256))].join(' ');
  const urls = Object.entries(rpcs).filter(([id, u]) => String(id) === String(chain) || u.startsWith('https:'));
  const connect = [...new Set(urls.map(([, u]) => new URL(u).origin))].join(' ') || "'none'";
  return `default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data:; `
    + `connect-src ${connect}; base-uri 'none'; form-action 'none'`;
}

/** `html` with the policy as the first element of its `<head>`, so it precedes every script. */
export function withPolicy(html, rpcs, chain) {
  const at = html.indexOf('<meta charset="utf-8">');
  if (at < 0) throw new Error('the document has no <meta charset="utf-8"> to put the policy after');
  const end = at + '<meta charset="utf-8">'.length;
  const meta = `\n<meta http-equiv="Content-Security-Policy" content="${policy(html, rpcs, chain)}">`;
  return html.slice(0, end) + meta + html.slice(end);
}

/** `PUBLIC_RPC` as `app/src/index.html` declares it: one line, an object literal of quoted URLs. */
export function publicRpc(page) {
  const m = page.match(/^const PUBLIC_RPC = (\{[^\n]*\});$/m);
  if (!m) throw new Error('app/src/index.html declares no one-line PUBLIC_RPC for the policy to read');
  return Object.fromEntries([...m[1].matchAll(/(\d+):\s*'([^']+)'/g)].map(([, id, url]) => [id, url]));
}
