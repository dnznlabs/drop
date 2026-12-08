/* tools/upload-calldata.mjs against a chain this file plays, so every disagreement it exists to refuse
   can be produced. The positive control is the first case: the same inputs, undisturbed, are accepted.
   `shared`'s `onchain-dapp` template's at c2c9a14, with the widget's list and the vault's batch added. */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TOOL = join(import.meta.dirname, '../tools/upload-calldata.mjs');
const APP = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const OWNER = '0x00c0e88778e3e3d17acaabc7550dec7ab61f3790';
const P = ['0x1111111111111111111111111111111111111111', '0x2222222222222222222222222222222222222222'];
const W = ['0x4444444444444444444444444444444444444444'];
const OLD = '0x3333333333333333333333333333333333333333';
const page = Buffer.from('<p>' + 'the page '.repeat(40) + '</p>'), gz = gzipSync(page);
const widget = Buffer.from('(function(){window.DropWidget={};})();');
const chunk = b => '0x00' + b.toString('hex');
const SEL = {}; // filled from `cast sig`
const word = v => '0x' + BigInt(v).toString(16).padStart(64, '0');
const cast = (...a) => execFileSync('cast', a, { encoding: 'utf8' }).trim();

let dir, server, url, chain;
before(async () => {
  for (const [k, sig] of [['owner', 'owner()'], ['chunkCount', 'chunkCount()'], ['chunks', 'chunks(uint256)'],
    ['widgetChunkCount', 'widgetChunkCount()'], ['widgetChunks', 'widgetChunks(uint256)'], ['gzipped', 'gzipped()'],
    ['setChunks', 'setChunks(address[],bool)'], ['setWidgetChunks', 'setWidgetChunks(address[])']]) {
    SEL[k] = cast('sig', sig);
  }
  dir = mkdtempSync(join(tmpdir(), 'upload-calldata-'));
  server = createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => {
      const { method, params } = JSON.parse(body);
      const ok = result => ({ jsonrpc: '2.0', id: 1, result });
      let out = { jsonrpc: '2.0', id: 1, error: { code: 3, message: `unexpected ${method}` } };
      if (method === 'eth_chainId') out = ok(chain.id);
      if (method === 'eth_getCode') out = ok(chain.code[params[0].toLowerCase()] || '0x');
      if (method === 'eth_call') {
        const { data, from } = params[0], sel = data.slice(0, 10), at = () => Number(BigInt('0x' + data.slice(10)));
        if (sel === SEL.owner) out = ok(word(OWNER));
        if (sel === SEL.chunkCount) out = ok(word(chain.list.length));
        if (sel === SEL.chunks) out = ok(word(chain.list[at()]));
        if (sel === SEL.widgetChunkCount) out = ok(word(chain.widgets.length));
        if (sel === SEL.widgetChunks) out = ok(word(chain.widgets[at()]));
        if (sel === SEL.gzipped) out = ok(word(chain.gzipped ? 1 : 0));
        if (sel === SEL.setChunks || sel === SEL.setWidgetChunks) {
          chain.asked.push({ from, data });
          const no = chain.refuses && chain.refuses.sel === sel;
          out = no ? { jsonrpc: '2.0', id: 1, error: { code: 3, message: 'execution reverted', data: chain.refuses.data } } : ok('0x');
        }
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(out));
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  chain = {
    id: '0x1', list: [OLD], widgets: [OLD], gzipped: true, refuses: null, asked: [],
    code: { [P[0]]: chunk(gz.subarray(0, 30)), [P[1]]: chunk(gz.subarray(30)), [W[0]]: chunk(widget) },
  };
  dist({});
});
function dist(over, bytes = gz, w = widget) {
  writeFileSync(join(dir, 'build.json'), JSON.stringify({ chain: '1', dev: false, ...over }));
  writeFileSync(join(dir, 'index.html.gz'), bytes);
  writeFileSync(join(dir, 'index.html'), page);
  writeFileSync(join(dir, 'widget.js'), w);
}
const args = (over = {}) => Object.entries({ chain: '1', app: APP, pointers: P.join(','), 'widget-pointers': W.join(','), rpc: url, dist: dir, ...over })
  .flatMap(([k, v]) => (v === null ? [] : [`--${k}`, v]));
const run = (a, ...more) => new Promise(done => execFile(process.execPath, [TOOL, ...a, ...more], (e, stdout, stderr) => done({ code: e ? e.code : 0, stdout, stderr })));
async function refused(code, why, a = args(), ...more) {
  const r = await run(a, ...more);
  assert.equal(r.code, code, r.stdout + r.stderr);
  assert.match(r.stderr, why);
  assert.doesNotMatch(r.stdout, /calldata  0x/, 'a refusal printed the transaction anyway');
}

test('chunks that are this build print the vault\'s one batch, and both setters were simulated from the owner', async () => {
  const doc = cast('calldata', 'setChunks(address[],bool)', `[${P.join(',')}]`, 'true');
  const wid = cast('calldata', 'setWidgetChunks(address[])', `[${W.join(',')}]`);
  const want = cast('calldata', 'batch(address[],uint256[],bytes[])', `[${APP},${APP}]`, '[0,0]', `[${doc},${wid}]`);

  const r = await run(args());

  assert.equal(r.code, 0, r.stderr);
  assert.ok(r.stdout.includes(`calldata  ${want}\n`), r.stdout);
  assert.ok(r.stdout.includes(`to        ${OWNER}  (the same vault: batch)\n`), r.stdout);
  assert.deepEqual(chain.asked, [{ from: OWNER, data: doc }, { from: OWNER, data: wid }]);
});
test('the same chunks in the other order are refused: App would accept them', () =>
  refused(1, /not the page this tree builds/, args({ pointers: [P[1], P[0]].join(',') })));
test('a chunk missing from the list is refused', () => refused(1, /not the page this tree builds/, args({ pointers: P[0] })));
test('one changed byte is refused', async () => {
  const b = Buffer.from(gz.subarray(30)); b[3] ^= 1;
  chain.code[P[1]] = chunk(b);
  await refused(1, /not the page this tree builds/);
});
test('one changed widget byte is refused', async () => {
  const b = Buffer.from(widget); b[3] ^= 1;
  chain.code[W[0]] = chunk(b);
  await refused(1, /not the widget this tree builds/);
});
test('a document chunk named as the widget is refused', async () => {
  chain.code[W[0]] = chunk(gz.subarray(30));
  await refused(1, /not the widget this tree builds/);
});
test('a pointer with no code is refused by its place', async () => {
  delete chain.code[P[1]];
  await refused(1, /chunk 1 0x2222\S+: no code/);
  chain.code[P[1]] = chunk(gz.subarray(30));
  delete chain.code[W[0]];
  await refused(1, /widget chunk 0 0x4444\S+: no code/);
});
test('a pointer to something that is not a chunk is refused', async () => {
  chain.code[P[0]] = '0x60' + gz.subarray(0, 30).toString('hex');
  await refused(1, /does not start with the 00/);
});
test('an endpoint on another chain is refused', async () => {
  chain.id = '0xaa36a7';
  await refused(1, /answers chain 11155111, not the 1/);
});
test('a setter App would refuse is refused here, by name, with its revert data', async () => {
  chain.refuses = { sel: SEL.setChunks, data: '0x0f2e5b6c' };
  await refused(1, /App refuses setChunks from its owner .*0x0f2e5b6c/);
  chain.refuses = { sel: SEL.setWidgetChunks, data: '0x0f2e5b6c' };
  await refused(1, /App refuses setWidgetChunks from its owner .*0x0f2e5b6c/);
});
test('an upload App already serves is not offered for signing again', async () => {
  chain.list = [...P]; chain.widgets = [...W];
  await refused(1, /already serves this page/);
});
test('a new widget alone is still offered: the batch sets both lists', async () => {
  chain.list = [...P];

  const r = await run(args());

  assert.equal(r.code, 0, r.stderr);
});
test('--live passes only when App lists exactly these chunks, in order and gzipped, and this widget', async () => {
  await refused(1, /does not serve this upload/, args(), '--live');
  chain.list = [P[1], P[0]]; chain.widgets = [...W];
  await refused(1, /does not serve this upload/, args(), '--live');
  chain.list = [...P]; chain.gzipped = false;
  await refused(1, /does not serve this upload/, args(), '--live');
  chain.gzipped = true; chain.widgets = [OLD];
  await refused(1, /does not serve this upload/, args(), '--live');
  chain.widgets = [...W];

  const r = await run(args(), '--live');

  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /serves this page and this widget/);
});
test('a dev build, another chain\'s build, an empty one and a missing one are refused', async () => {
  dist({ dev: true });
  await refused(2, /not a non-dev build for chain 1/);
  dist({ chain: '10' });
  await refused(2, /not a non-dev build for chain 1/);
  dist({}, Buffer.alloc(0));
  await refused(2, /index.html.gz is empty/);
  dist({}, gz, Buffer.alloc(0));
  await refused(2, /widget.js is empty/);
  await refused(2, /cannot be read/, args({ dist: join(dir, 'nowhere') }));
});
test('an argument that is missing or malformed is refused by name', async () => {
  await refused(2, /--chain takes a chain id/, args({ chain: '' }));
  await refused(2, /--app takes App's 20-byte address and has no default/, args({ app: null }));
  await refused(2, /--rpc takes an endpoint/, args({ rpc: '' }));
  await refused(2, /--pointers takes the chunk addresses/, args({ pointers: '' }));
  await refused(2, /--pointers takes the chunk addresses/, args({ pointers: P[0] + ',' }));
  await refused(2, /--widget-pointers takes the chunk addresses.*\n.*WIDGET_POINTERS= line/, args({ 'widget-pointers': null }));
  await refused(2, /name one address twice/, args({ pointers: P[0] + ',' + P[0] }));
  await refused(2, /name one address twice/, args({ 'widget-pointers': P[0] }));
});
