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

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const REF = read('docs/REFERENCE.md');
const SOL = read('src/Drop.sol');
const GAS = JSON.parse(read('snapshots/DropGasTest.json'));

/* The first markdown table under `heading`, up to the next heading: the rows after the `|:--` rule,
   each split on its pipes with the backticks taken off. Reading to the next heading rather than to
   the first blank line is what lets a section carry a sentence before its table. */
function table(heading) {
  const at = REF.indexOf(`\n${heading}\n`);
  assert.ok(at >= 0, `${heading} is not a heading in docs/REFERENCE.md`);
  const after = REF.slice(at + heading.length + 2);
  const end = after.search(/\n#{1,6} /);
  const body = end >= 0 ? after.slice(0, end) : after;
  const lines = body.split('\n').filter(l => l.startsWith('|'));
  assert.ok(lines.length > 2 && /^\|:--/.test(lines[1]), `${heading} has no table under it`);
  return lines.slice(2).map(l => l.split('|').slice(1, -1).map(c => c.trim().replace(/^`|`$/g, '')));
}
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
     under their own heading. */
  const FACTORY = ['create', 'predict', 'implementation'];
  const fixture = read('test/fixtures/abi/selectors.txt').trim().split('\n')
    .map(l => nameOf(l.split(' ')[0]))
    .filter(n => !FACTORY.includes(n));
  assert.equal(fixture.length, 24, `the fixture named ${fixture.length} Drop functions, not 24`);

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
  const want = ['create', 'predict', 'implementation']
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
