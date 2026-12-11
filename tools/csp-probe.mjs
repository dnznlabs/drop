#!/usr/bin/env node
/* Whether a CSP in the inflated document takes effect through `App`'s gzip bootstrap (decision 45,
   `SECURITY.md` § The page's Content-Security-Policy). Not a test: it needs a browser, which CI has
   not got. It wraps a small document in the bootstrap's bytes, copied from `src/App.sol` `html()`,
   and loads it served directly and through `document.write`, gw44's path when no service worker
   answers. The policy allows script A by hash and one `connect-src` origin; A tries a fetch to
   another. Expect, for both modes: `a` 1, `b` absent, `fetch` "blocked", `late` false.

   PW=<path to playwright-core's index.mjs> CHROME=<a Chromium binary> node tools/csp-probe.mjs */
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const { chromium } = await import(process.env.PW || 'playwright-core');
const h = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const A = 'window.__a=1;fetch("https://blocked.example/x").then(()=>{window.__f="reached"},()=>{window.__f="blocked"});';
const B = 'window.__b=1;';
const policy = `default-src 'none'; script-src ${h(A)}; connect-src https://allowed.example`;
const inner = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><title>inner</title></head><body><script>${A}</script><script>${B}</script></body></html>`;
const b64 = gzipSync(Buffer.from(inner), { level: 9 }).toString('base64');
const outer = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>app</title></head><body><script>'
  + '(async()=>{const b=atob("' + b64 + '");'
  + 'const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);'
  + "const t=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();"
  + "const d=new DOMParser().parseFromString(t,'text/html');"
  + 'document.replaceChild(document.importNode(d.documentElement,true),document.documentElement);'
  + "for(const s of[...document.querySelectorAll('script')]){const n=document.createElement('script');"
  + 'for(const a of s.attributes)n.setAttribute(a.name,a.value);'
  + 'n.textContent=s.textContent;s.replaceWith(n);}})();'
  + '</script></body></html>';
const written = `<!DOCTYPE html><html><body><script>document.open();document.write(${JSON.stringify(outer).replace(/<\//g, '<\\/')});document.close();</script></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME });
let ok = true;
for (const [mode, body] of [['served', outer], ['document.write', written]]) {
  const page = await browser.newPage();
  await page.route('https://app.test/**', r => r.fulfill({ contentType: 'text/html', body }));
  await page.route('https://blocked.example/**', r => r.fulfill({ body: 'reached' }));
  await page.goto('https://app.test/');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const s = document.createElement('script'); s.textContent = 'window.__late=1'; document.body.append(s);
    return { a: window.__a, b: window.__b, fetch: window.__f, late: window.__late === 1, title: document.title };
  });
  const pass = r.a === 1 && r.b === undefined && r.fetch === 'blocked' && !r.late && r.title === 'inner';
  ok &&= pass;
  console.log(`${pass ? 'enforced' : 'NOT ENFORCED'} · ${mode} · ${JSON.stringify(r)}`);
  await page.close();
}
console.log(`browser ${browser.version()}`);
await browser.close();
process.exit(ok ? 0 : 1);
