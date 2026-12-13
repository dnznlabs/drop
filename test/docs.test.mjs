/* The contract reference against the contract it describes.

   Like `inline-scripts.test.mjs`, this reads sources rather than building anything: what is asserted
   is that `docs/REFERENCE.md` and `src/Drop.sol` agree. The struct block is pinned byte for byte,
   the function table against the `cast`-generated selector fixture, and the event and error tables
   against what the contract declares — in both directions, so neither an undeclared row nor a
   missing one passes.

   Ported from dnznlabs/rake `main` at bce6b0f (its first four tests; the `#/docs` page tests are
   M02's). Rake's `table()` stopped at the first blank line, which a sentence between a heading and
   its table defeats; this one reads to the next heading. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Model from '../app/src/model.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const REF = read('docs/REFERENCE.md');
const SOL = read('src/Drop.sol');
const GAS = JSON.parse(read('snapshots/DropGasTest.json'));

/* The first markdown table under `heading`, up to the next heading: the rows after the `|:--` rule,
   each split on its pipes with the backticks taken off. Reading to the next heading rather than to
   the first blank line is what lets a section carry a sentence before its table. */
function tables(heading) {
  const at = REF.indexOf(`\n${heading}\n`);
  assert.ok(at >= 0, `${heading} is not a heading in docs/REFERENCE.md`);
  const after = REF.slice(at + heading.length + 2);
  const end = after.search(/\n#{1,6} /);
  const body = end >= 0 ? after.slice(0, end) : after;
  /* Blocks of consecutive `|` lines; a blank line or prose ends one. */
  const blocks = body.split(/\n(?!\|)/).map(b => b.split('\n').filter(l => l.startsWith('|'))).filter(b => b.length);
  assert.ok(blocks.length && blocks.every(b => b.length > 2 && /^\|:--/.test(b[1])), `${heading} has no table under it`);
  return blocks.map(b => b.slice(2).map(l => l.split('|').slice(1, -1).map(c => c.trim().replace(/^`|`$/g, ''))));
}
const table = heading => tables(heading)[0];
const nameOf = sig => sig.replace(/\(.*/, '');

/* The names a `contract` body declares with `event ` / `error `, which sit one level in. Read
   between the two contract headers, so `DropFactory`'s own declarations never count as `Drop`'s. */
function declared(kind, from, to) {
  const start = SOL.indexOf(`contract ${from} {`);
  const end = to ? SOL.indexOf(`contract ${to} {`) : SOL.length;
  assert.ok(start >= 0 && end > start, `${from} is not a contract in src/Drop.sol`);
  return SOL.slice(start, end).split('\n')
    .filter(l => l.startsWith(`    ${kind} `))
    .map(l => nameOf(l.trim().slice(kind.length + 1)));
}

test('the struct block in the reference is the contract\'s two declarations, verbatim', () => {
  const sol = SOL.split('\n');
  const first = sol.findIndex(l => l.trim() === 'struct Entry {');
  const snapshot = sol.findIndex(l => l.trim() === 'struct Snapshot {');
  const close = sol.findIndex((l, i) => i > snapshot && l.trim() === '}');
  assert.ok(first >= 0 && snapshot > first && close > snapshot, 'the two structs are not where expected');
  /* The contract's declarations sit one level inside the contract body; the reference shows them at
     the margin. Dedented by the first line's indent, not trimmed, so the inner indents still count. */
  const block = sol.slice(first, close + 1);
  const indent = block[0].match(/^\s*/)[0];
  const m = REF.match(/```solidity\n([\s\S]*?)\n```/);
  assert.ok(m, 'docs/REFERENCE.md has no solidity block');

  const shown = m[1];

  assert.equal(shown, block.map(l => l.startsWith(indent) ? l.slice(indent.length) : l).join('\n'));
});

test('every Drop function the selector fixture carries is in the function table', () => {
  /* The fixture is `cast`'s, so it is the oracle, and it is the whole surface of both contracts:
     the script asserts it byte-equal to `forge inspect … methods`. The factory's three are listed
     under their own heading; `version()` is on both contracts, one line in the fixture, and is
     wanted in both tables. */
  const FACTORY = ['create', 'predict', 'implementation'];
  const fixture = read('test/fixtures/abi/selectors.txt').trim().split('\n')
    .map(l => nameOf(l.split(' ')[0]))
    .filter(n => !FACTORY.includes(n));
  assert.equal(fixture.length, 25, `the fixture named ${fixture.length} Drop functions, not 25`);

  const shown = table('### Functions').map(r => nameOf(r[0]));

  const missing = fixture.filter(fn => !shown.includes(fn));
  assert.deepEqual(missing, [], `the function table is missing ${missing.join(', ')}`);
});

test('the event table is exactly the events Drop declares', () => {
  const sol = declared('event', 'Drop', 'DropFactory');
  assert.equal(sol.length, 11, `Drop declares ${sol.length} events, not 11`);

  const shown = table('### Events').map(r => nameOf(r[0]));

  assert.deepEqual([...shown].sort(), [...sol].sort());
});

test('the error table is exactly the errors Drop declares', () => {
  const sol = declared('error', 'Drop', 'DropFactory');
  assert.equal(sol.length, 12, `Drop declares ${sol.length} errors, not 12`);

  const shown = table('### Errors').map(r => nameOf(r[0]));

  assert.deepEqual([...shown].sort(), [...sol].sort());
});

test('the factory table carries the factory\'s functions, event and errors', () => {
  const want = ['create', 'predict', 'implementation', 'version']
    .concat(declared('event', 'DropFactory', null))
    .concat(declared('error', 'DropFactory', null));

  const shown = table('## DropFactory').map(r => nameOf(r[0]));

  const missing = want.filter(n => !shown.includes(n));
  assert.deepEqual(missing, [], `the factory table is missing ${missing.join(', ')}`);
});

test('the gas table and the marginal figure are the recorded measurements', () => {
  const fmt = v => Number(v).toLocaleString('en-US');
  const rows = table('## Gas');

  assert.deepEqual(rows.map(r => r[0]), ['1', '10', '100']);
  assert.equal(rows[0][1], fmt(GAS.add_1));
  assert.equal(rows[1][1], fmt(GAS.add_10));
  assert.equal(rows[2][1], fmt(GAS.add_100));

  /* The marginal figure, as the section states it: integer division over the two measured ends. */
  const marginal = Math.floor((Number(GAS.add_100) - Number(GAS.add_10)) / 90);
  assert.ok(
    REF.includes(`**${fmt(marginal)} gas**`),
    `the Gas section does not carry the marginal figure ${fmt(marginal)} in bold`,
  );
  /* A figure with no commit and no date is not a measurement. */
  assert.match(REF, /Measured at `[0-9a-f]{7,40}` on \d{4}-\d{2}-\d{2}/);
});

const fmt = v => Number(v).toLocaleString('en-US');
const marginal = key => Math.floor((Number(GAS[`${key}_100`]) - Number(GAS[`${key}_10`])) / 90);

test('the set and revoke tables and their marginal figures are the recorded measurements', () => {
  const [set, revoke] = tables('### `set` and `revoke`');
  assert.deepEqual(set, ['1', '10', '100'].map(n => [n, fmt(GAS[`set_${n}`]), fmt(GAS[`setReopen_${n}`])]));
  assert.deepEqual(revoke, ['1', '10', '100'].map(n => [n, fmt(GAS[`revoke_${n}`])]));
  for (const key of ['set', 'setReopen', 'revoke']) {
    assert.ok(REF.includes(`**${fmt(marginal(key))} gas**`), `no bold marginal ${fmt(marginal(key))} for ${key}`);
  }
});

test("each of Model's per-entry constants is its measured marginal plus its calldata", () => {
  const m = read('app/src/model.js').match(/const PER_ENTRY = \{ add: (\d+)n, set: (\d+)n, revoke: (\d+)n \}/);
  assert.ok(m, 'model.js has no PER_ENTRY of three verbs');
  const per = { add: Number(m[1]), set: Number(m[2]), revoke: Number(m[3]) };
  /* add's rule, as § The batch cap states it: about 600 for an address and an amount, 400 alone.
     `set` takes the costlier of its two cases. */
  assert.equal(per.add, marginal('add') + 600);
  assert.equal(per.set, Math.max(marginal('set'), marginal('setReopen')) + 600);
  assert.equal(per.revoke, marginal('revoke') + 400);

  const rows = table('### The batch cap');
  assert.deepEqual(rows.map(r => r[0]), ['add', 'set', 'revoke']);
  for (const [verb, perEntry, cap] of rows) {
    assert.equal(perEntry, fmt(per[verb]), verb);
    assert.equal(cap, String(Model.batchCap(30000000, verb)), verb);
  }
});

test('the page table, its marginal row and the largest page are the recorded measurements', () => {
  const rows = table('### A page of the table');
  assert.deepEqual(rows, [
    ['snapshot(0, 0)', '50', fmt(GAS.snapshot_0of50)],
    ['snapshot(0, 50)', '50', fmt(GAS.snapshot_50of50)],
    ['snapshot(0, 50)', '1,000', fmt(GAS.snapshot_50of1000)],
    ['snapshot(0, 1000)', '1,000', fmt(GAS.snapshot_1000of1000)],
  ]);
  const perRow = Math.floor((Number(GAS.snapshot_1000of1000) - Number(GAS.snapshot_50of1000)) / 950);
  assert.ok(REF.includes(`One more row on a page costs **${fmt(perRow)} gas**`), `no bold per-row figure ${fmt(perRow)}`);

  /* The page the dapp reads must be one the stated cap allows. */
  const largest = REF.match(/the largest page that ran\s+under it is \*\*([\d,]+) rows\*\*/);
  assert.ok(largest, 'the section does not state the largest page that ran under the cap');
  const page = read('app/src/index.html').match(/const PAGE = (\d+);/);
  assert.ok(page, 'index.html declares no PAGE');
  assert.ok(Number(page[1]) <= Number(largest[1].replace(/,/g, '')), `PAGE ${page[1]} is above ${largest[1]}`);
});

/* M04 criterion 8 (#66): each testnet's figures, every row naming its drop and its date, the cap
   rows at the model's own cap, and the largest page answered at least `PAGE`. */
test('each testnet has its endpoint table, every row dated on a named drop', () => {
  const chains = tables('### On the testnets');
  assert.equal(chains.length, 2, 'one table per testnet');
  const page = Number(read('app/src/index.html').match(/const PAGE = (\d+);/)[1]);
  for (const raw of chains) {
    const rows = raw.map(r => [r[0].replace(/`/g, ''), ...r.slice(1)]);
    for (const r of rows) {
      assert.match(r[3], /^0x[0-9a-fA-F]{40}$/, `${r[0]} names no drop`);
      assert.match(r[4], /^\d{4}-\d{2}-\d{2}$/, `${r[0]} has no date`);
    }
    assert.ok(rows.some(r => r[0] === 'block gas limit'), 'no block gas limit');
    for (const v of ['add', 'set', 'revoke']) {
      const cap = rows.find(r => r[0] === `${v} at the cap`);
      assert.ok(cap, `no ${v} at the cap`);
      assert.equal(cap[1], String(Model.batchCap(10n ** 12n, v)), v);
      assert.ok(rows.some(r => r[0] === `${v}, the largest` || r[0].startsWith(`${v}, the largest on`)), `no largest ${v}`);
    }
    const whole = rows.find(r => r[0].startsWith('snapshot(0, 1000000)'));
    assert.ok(whole && Number(whole[1].replace(/,/g, '')) >= page, `the largest page answered is under PAGE ${page}`);
  }
});

test("SECURITY.md's claimFor figures are the recorded measurements", () => {
  const claim = JSON.parse(read('snapshots/ClaimGasTest.json'));
  const sec = read('SECURITY.md');
  const body = sec.slice(sec.indexOf('## ETH claims carry no gas cap'), sec.indexOf('## Static analysis'));
  const cells = body.split('\n').filter(l => /^\| (an EOA|Safe|multisig)/.test(l)).map(l => l.split('|').at(-2).trim());
  assert.deepEqual(cells, [claim.claimFor_eoa, claim.claimFor_safe, claim.claimFor_vault].map(fmt));
});

test('the docs page gives every verb its cap at thirty million and calls none unmeasured', () => {
  const docsSrc = HTML.slice(HTML.indexOf('/* ---- docs'), HTML.indexOf('/* ---- routing'));
  for (const v of ['add', 'set', 'revoke']) {
    assert.match(docsSrc, new RegExp(`\\b${Model.batchCap(30000000, v)}\\b[^<]*per transaction at`), v);
  }
  assert.doesNotMatch(HTML, /unmeasured|not yet been measured/);
});

for (const heading of ['### Functions', '### Events', '### Errors', '## DropFactory']) {
  test(`${heading} is three non-empty cells per row, one row per name`, () => {
    const rows = table(heading);

    const names = rows.map(r => nameOf(r[0]));

    assert.ok(rows.length > 0);
    for (const r of rows) {
      assert.equal(r.length, 3, `${heading}: ${r[0]} does not carry exactly name, caller and effect`);
      for (const cell of r) assert.ok(cell, `${heading}: ${r[0]} has an empty cell`);
    }
    assert.deepEqual(names, [...new Set(names)], `${heading} names something twice`);
  });
}

/* The page's writes against the contract: every `sig:` a write control names is a function the
   `cast`-generated fixture lists. A signature the contract no longer has builds, passes the model's
   tests and reverts in the wallet, which is how `set` shipped one PR behind its list form. */
test('every signature the page sends is one the contract has', () => {
  // Arrange
  const known = new Set(read('test/fixtures/abi/selectors.txt').trim().split('\n').map(l => l.split(' ')[0]));
  const sent = [...read('app/src/index.html').matchAll(/sig: '([^']+)'/g)].map(m => m[1]);

  // Act
  const unknown = sent.filter(s => !known.has(s));

  // Assert
  assert.ok(sent.length >= 10, `only ${sent.length} signatures found — the anchor moved`);
  assert.deepEqual(unknown, []);
});

/* ---- the `#/docs` page ------------------------------------------------------------------------
   Modelled on dnznlabs/rake `test/docs.test.mjs` at a5ab262, 88–189. The article's text is a draft
   the Product Owner rewrites at signoff (decision 18), so these pin facts and structure, never a
   sentence's wording. */
const HTML = read('app/src/index.html');
const section = (id, next) => {
  const at = HTML.indexOf(`<h2 id="s-${id}">`);
  assert.ok(at >= 0, `the docs page has no ${id} heading`);
  return HTML.slice(at, HTML.indexOf(`<h2 id="s-${next}">`, at));
};

test('the rail and the headings are the same seventeen sections, in one order', () => {
  const m = HTML.match(/const SECTIONS\s*=\s*(\[[\s\S]*?\]);/);
  assert.ok(m, 'SECTIONS is not an array literal in app/src/index.html');
  const sections = new Function(`return ${m[1]}`)();

  const ids = [...HTML.matchAll(/<h2 id="s-([a-z]+)">/g)].map(m => m[1]);

  assert.equal(sections.length, 17);
  assert.deepEqual(ids, sections.map(s => s[0]));
  assert.ok(ids.includes('widget'), 'the widget section is what #/docs#widget reaches');
  // Decision 24: the Disclaimer is first in the rail and in the article; either alone could drift.
  assert.equal(sections[0][0], 'disclaimer', 'the rail does not open with the Disclaimer');
  assert.equal(ids[0], 'disclaimer', 'the article does not open with the Disclaimer');
});

test('the Disclaimer says the four things decision 24 names, and when the marks come off (decision 60)', () => {
  const dis = section('disclaimer', 'what');

  // (1) alpha, (2) reviewed by the two methods and not audited, (3) no warranty, (4) immutable.
  assert.match(dis, /Alpha software\./);
  assert.match(dis, /two-model agent method/);
  assert.match(dis, /Slither/);
  assert.match(dis, /not audited/);
  assert.match(dis, /no warranty/);
  assert.match(dis, /immutable/);
  assert.match(dis, /not patched/);
  assert.match(dis, /new address/);
  assert.ok(dis.includes('${REPO}/blob/main/SECURITY.md'), 'the Disclaimer does not link SECURITY.md');
  // The removal rule (decision 60, superseding decision 24's): severity, not a clock. Pinned both ways.
  assert.match(dis, /severity of any issues reported against the contracts/);
  assert.doesNotMatch(dis, /ninety days|<code>bug<\/code> issue/);
});

test('the page\'s struct block is the contract\'s two declarations, byte for byte', () => {
  const sol = SOL.split('\n');
  const entry = sol.findIndex(l => l.trim() === 'struct Entry {');
  const snapshot = sol.findIndex(l => l.trim() === 'struct Snapshot {');
  const closeAfter = from => sol.findIndex((l, i) => i > from && l.trim() === '}');
  const indent = sol[entry].match(/^\s*/)[0];
  const decl = from => sol.slice(from, closeAfter(from) + 1).map(l => l.startsWith(indent) ? l.slice(indent.length) : l).join('\n');
  const m = HTML.match(/const STRUCTS = ('(?:[^'\\]|\\.)*');/);
  assert.ok(m, 'STRUCTS is not a one-line string literal in app/src/index.html');

  const shown = new Function(`return ${m[1]}`)();

  // The page shows the two declarations without the doc comments that sit between them in the source.
  assert.equal(shown, `${decl(entry)}\n\n${decl(snapshot)}`);
  assert.ok(HTML.includes('<pre>${STRUCTS}</pre>'), 'the docs page does not paint STRUCTS');
});

/* Decision 26's sentence, which the page owes since #13. The page itself names no decision: the
   article is for an owner and a recipient, not for the roadmap's readers (ruled 2026-12-06). */
test('the funding section says which sends reach an ETH drop, and the article cites no decision', () => {
  const fund = section('fund', 'list');
  const article = HTML.slice(HTML.indexOf('function docs() {'), HTML.indexOf('async function giveLoad'));

  assert.ok(fund.includes('<code>.transfer()</code>'), 'the funding section does not name .transfer()');
  assert.ok(fund.includes('<code>.send()</code>'), 'the funding section does not name .send()');
  assert.ok(fund.includes('<code>call</code>'), 'the funding section does not say what works instead');
  assert.match(fund, /token drop refuses ETH/);
  assert.doesNotMatch(article, /decision/i);
  assert.doesNotMatch(article, /ROADMAP/);
});

test('the contracts table is the network menu\'s chains and prints no address of its own', () => {
  const at = HTML.indexOf('const contractChains');
  assert.ok(at >= 0, 'the docs page has no contractChains');
  const src = HTML.slice(at, HTML.indexOf('function docs()', at));

  // Built from NETWORKS and `enabled`, the menu's own list and answer, so the two cannot disagree.
  assert.match(src, /contractChains = \(\) => NETWORKS\.map\(/);
  assert.match(src, /const on = enabled\(c\.id\)/);
  /* Drop's addresses come from `CFG` or `DEPLOYED`, which sits with the chain lists. The one literal
     the docs carry is where the support form pays, pinned below. */
  const docsSrc = HTML.slice(HTML.indexOf('/* ---- docs'), HTML.indexOf('/* ---- routing'));
  assert.deepEqual(docsSrc.match(/0x[0-9a-fA-F]{40}/g), ['0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199']);
});

test('DEPLOYED is what the broadcast logs record, chain by chain', () => {
  const m = HTML.match(/const DEPLOYED = (\{[\s\S]*?\n\});/);
  assert.ok(m, 'DEPLOYED is not an object literal in app/src/index.html');
  const deployed = new Function(`return ${m[1]}`)();
  const created = (script, chain) => JSON.parse(read(`broadcast/${script}/${chain}/run-latest.json`)).transactions[0].contractAddress;

  const chains = Object.keys(deployed);

  assert.ok(chains.length > 0);
  for (const chain of chains) {
    assert.equal(deployed[chain].factory.toLowerCase(), created('Deploy.s.sol', chain), `factory on ${chain}`);
    assert.equal(deployed[chain].app.toLowerCase(), created('DeployApp.s.sol', chain), `app on ${chain}`);
  }
});

test('the page has no whole word "tip", and the docs name no local endpoint', () => {
  const docsSrc = HTML.slice(HTML.indexOf('/* ---- docs'), HTML.indexOf('/* ---- routing'));

  assert.doesNotMatch(HTML, /\btip\b/i);
  assert.doesNotMatch(docsSrc, /localhost|127\.0\.0\.1/);
});

test('the docs route takes a section id, and the support form sends through tx()', () => {
  const docsSrc = HTML.slice(HTML.indexOf('/* ---- docs'), HTML.indexOf('/* ---- routing'));

  assert.ok(HTML.includes('const DOCS_RE = /^#\\/docs(?:#(.*))?$/;'), 'the docs route does not accept #/docs#<id>');
  /* The support form pays DNZN's distribution on Rake (ruled 2026-12-06), never the featured drop,
     and only where that address has code. */
  assert.ok(docsSrc.includes("const SUPPORT = '0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199';"));
  assert.match(docsSrc, /await tx\(SUPPORT, '', \[\], \{ value: v,/);
  assert.match(docsSrc, /params: \[SUPPORT, 'latest'\]/);
  assert.doesNotMatch(docsSrc, /eth_sendTransaction/);
  assert.doesNotMatch(docsSrc.slice(docsSrc.indexOf('const SUPPORT'), docsSrc.indexOf('function docs()')), /S\.featured/);
});

// Ruled 2026-12-06: Runner is not public, so nothing the page shows a visitor may name it.
test('the page does not mention Runner', () => {
  assert.doesNotMatch(HTML.replace(/\/\*[\s\S]*?\*\//g, ''), /runner/i);
  assert.doesNotMatch(read('app/src/layout.html'), /runner/i);
});

/* Decision 30: the page names the commit it was built from, in the footer and the docs eyebrow, and
   no longer reads a version from the chain. One substitution, two readers, as Rake pinned its
   version string. */
test('the page names its build commit in two places and reads no version from the chain', () => {
  assert.equal((HTML.match(/__COMMIT__/g) || []).length, 1, 'the page does not carry exactly one __COMMIT__');
  assert.ok(HTML.includes("commit: '__COMMIT__'"), "__COMMIT__ is not CFG's commit value");
  assert.ok(HTML.includes('href="${REPO}/tree/${CFG.commit}"'), 'the footer does not link the commit on GitHub');
  assert.ok(HTML.includes('eyebrow(`docs · ${CFG.commit}`)'), 'the docs eyebrow does not paint the commit');
  assert.ok(read('app/src/layout.html').includes('id="ver"'), 'the layout carries no #ver span');
  assert.doesNotMatch(HTML, /'version\(\)'/);
  assert.doesNotMatch(HTML, /\d\.\d+alpha/);
  // The make targets are what supply it, through the helper that refuses a tree that is not HEAD.
  const mk = read('mk/20-dapp.mk');
  assert.equal((mk.match(/--set COMMIT=\$\$c/g) || []).length, 2);
  assert.match(mk, /node app\/commit\.mjs \$\(COMMIT_FLAGS\)\) \|\| exit 1/);
});

/* m02-t04: the widget section offers the `data-rpc` snippet first and the wallet form second, as
   Rake's did after its #309 — a host cannot count on a visitor's wallet — and pins the bytes with
   the build's own hash rather than a typed one. */
test('the widget section leads with the data-rpc snippet and offers the wallet form second', () => {
  const from = HTML.indexOf('function widgetDocs()'), to = HTML.indexOf('\n}', from);
  const fn = HTML.slice(from, to);
  const withRpc = fn.indexOf('${tag(rpc)}'), wallet = fn.indexOf('${tag()}');

  assert.ok(from >= 0, 'the page has no widgetDocs()');
  assert.ok(withRpc > 0 && wallet > withRpc, 'the data-rpc snippet does not come before the wallet form');
  assert.match(fn, /integrity="\$\{esc\(CFG\.widgetSri\)\}"/);
  assert.match(fn, /crossorigin="anonymous"/);
  assert.ok(HTML.includes("widgetSri: '__WIDGET_SRI__'"), 'the integrity value is not the build\'s');
  assert.ok(HTML.includes('${widgetDocs()}'), 'the widget section does not call widgetDocs()');
});
