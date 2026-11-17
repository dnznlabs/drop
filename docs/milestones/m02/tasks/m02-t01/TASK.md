# m02-t01 — Reads, the solvency bar, model and fixtures

Milestone: [M02](../../MILESTONE.md) · Phase: 1 — Reading

When this is done the dapp is Drop on DNZN Base rather than the scaffold's placeholder: `#/` shows the
featured drop live from the chain with its solvency bar, `#/drops/<addr>` shows any drop with the claim
panel in every state a read can reach, the recipient ledger, the meta and an activity list from logs,
`#/drops` lists `recent` and `mine`, and the dev chain carries every fixture those states need — a strict
drop past its deadline and a recipient that rejects ETH among them. Nothing is written to the chain
from the page yet: every write, `#/create` and the drawer are t02 and route to a one-line notice here.

**Merge.** The task's PR is the architect's to merge at a first-head approval when the review finds
nothing: every criterion below met with evidence, no deviation that moves a criterion, the scope, the
ABI or storage, no open question, every takeaway carried. Any one of those sends it to the Product Owner
instead, assigned and review-requested at the architect's review.

**Baseline.** Every figure below was measured on 2026-11-16 on `main` at `3db3577` in a fresh worktree
with `lib/` initialised, through `devbox run --` (forge `1.7.1-dev`, solc `0.8.34`, node `v24`), with
anvil on spare ports (`ANVIL_PORT=8597 APP_PORT=3097`, and `8598` for chain `31338`) because this host
already runs an anvil on 8545, one on 8546 and a server on 3000. `forge build --force` compiles 38 files
with no `Warning (` or `warning[` line; `forge test` 64 passed in 5 suites; `node --test test/*.test.mjs`
27 passed across `abi`, `docs` and `inline-scripts`; `app/src/` holds four files; `make deploy` exit 0,
`make addresses` lists `App` and `DropFactory`; `make dapp-nodev` prints `raw 20457 bytes · gzip 7250
bytes`; the featured drop answers `snapshot(0, 10)` with `name "featured drop"`, `strict false`,
`balance 0.75 ETH`, `unclaimed 0.5 ETH`, `count 3`, three rows (claimed 0.25 of 0.25, revoked with
`revokedAt` set, open 0.5), and holds six logs — one `Seeded`, three `Added`, one `Claimed`, one
`Revoked`; anvil's `gasLimit` reads `0x1c9c380` (30,000,000). Re-run rather than quote. Every
acceptance criterion was run on that `main` first and is red for the reason its row names, or marked
already-green as a regression gate. The fixed surfaces were exercised, not inferred: a stub of
`app/src/model.js` with the seven exports named in step 1 and a `test/model.test.mjs` with the fifteen
tests named there ran green (42 passed, 27 + 15), the strict fixture of step 8 was driven with `cast`
on the 8597 chain (`claim` → `0x203d82d8`, `Expired()`, after the clock moved), a funded contract
address sent `claim()` under `--auto-impersonate` and got `PayFailed()` (`0x197121f5`) with its entry
intact, and a script importing `RejectingRecipient` from `test/mocks/Mocks.sol` compiled, broadcast and
left the mock in `make addresses`.

**Setup.** Branch `m02/t01-reads` from `main` after this plan merges. In a fresh worktree `lib/` is
empty: `devbox run -- git submodule update --init --recursive`. Verify `ls "$(git rev-parse --git-path
hooks)" | grep -v sample` prints `pre-commit` and `post-commit`; install with `devbox run -- pre-commit
install --install-hooks` if not. Scratch under a directory of your own, never a generic name under
`/tmp` — two agents share it. Pipelines go in script files run as `devbox run -- bash <file>` (`jq`
and `cast` are devbox packages, and `devbox run -- bash -c '…'` breaks on `|` and `$VAR`). Run `forge
build --force` before every count and never script `forge lint` ahead of one. Bring the dev chain up on
ports you own (`make serve` with `ANVIL_PORT`/`APP_PORT` set, or without a TTY `ANVIL_PORT=… APP_PORT=…
process-compose -f procs/10-chain.yml -f procs/20-dapp.yml up -t=false`); the Playwright chromium
under `~/.cache/ms-playwright/` is the route the sibling projects used for page evidence, from a
directory outside the repo.

**Amendments, 2026-11-16 (after the fact, from the review of the task's PR #37 at `ae37a6b`).** Two
criterion wordings in this plan were wrong against the plan's own numbers, and the engineer's
deviations 1 and 4 were sound: criterion 2 and step 7's check now give the activity order as the
chain can produce it (`seeded`, three `added`, `claimed`, `revoked`, the fourth `added` — the 0.01 row
is `Underfunded` on a fully allocated 1.0 ether seed until the revoke), and criterion 9 with steps 8
and 10 ask `forge lint` for no finding rather than no output (it prints a 38-byte build-cache line
after `forge build --force`, on `main` as well). `MILESTONE.md` criteria 2 and 11 carry the same
corrections. Each site is marked where it changed; nothing else in the plan moved.

**Amendments, 2026-11-16 (at the merge of #37, from the Product Owner's commits `9327d85` and
`3612fce`).** Two rulings landed in the task's PR rather than in its plan, and the plan is marked to
match: the mark is **not** redrawn — the lockup and the favicon keep the 3×3 cells, the solvency bar
stays on the drop itself (decision 5's "the mark following it" is superseded in `docs/ROADMAP.md`), so
step 2 and criterion 6 count nine `<rect>`, not three; and the model's `free` field is **`surplus`**
("what the drop holds beyond what it owes"; `src/Drop.sol`'s `sweep` and `deadline` comments and
`docs/REFERENCE.md` say the same, the test is `test_addSetPastSurplusRevertsWithShortfall`). Step 1,
test 14 and the meta row carry the rename; the engineer's handoff keeps its measurements under the
old name with a note. The favicon is black (`3612fce`), following the colour scheme (`877a221`).

## Plan

Step 1 first: everything that paints reads through the model, and the model is what the tests pin.
Step 8 before step 6's checks: the panel's states need the fixtures.

### Step 1 — `app/src/model.js` and `test/model.test.mjs`

A new file, inlined into `index.html` the way `eth.js` is (`/*@inline model.js@*/` directly after the
`eth.js` inline, inside the same `<script>`; the build strips the trailing `export default Model;`, and
`Eth` is ambient — nothing at module scope may touch it, and the test sets `globalThis.Eth` after
importing). Shape and header comment from `dnznlabs/rake` `app/src/model.js` at `bce6b0f`; contents
Drop's. Seven exports, two strings and five functions, named exactly so (the test enumerates them):

- `ENTRY_T` = `'(address,uint128,uint128,uint32)'` and `SNAPSHOT_T` =
  `` `(address,address,string,uint32,bool,bool,uint256,uint256,uint256,${ENTRY_T}[])` `` — the
  `snapshot()` return type in one place (`docs/REFERENCE.md` § The structs; the component order
  `["token","owner","name","deadline","frozen","strict","balance","unclaimed","count","page"]` by
  `forge inspect Drop abi`, measured). `Eth.dec([SNAPSHOT_T], hex)[0]` is a 10-array whose `[9]` is
  an array of 4-arrays; index by position, and name the positions once at the top of `index.html`.
- `amount(wei, unit)` — the drop's unit (design brief § 5). ETH (`unit` null or `unit.token` zero):
  `Ξ` prefix, the integer part grouped with `,`, exactly four decimals **truncated**, never rounded;
  `0n` → `Ξ0.0000`; `0 < wei < 10¹⁴` → `< Ξ0.0001` — the dust floor `runner` #32 asked for, so a dust
  amount never reads as nothing. Token: the grouped integer part at `unit.decimals` and a space and
  `unit.symbol` (`2,980 GRIT`); `0n` → `0 GRIT`; below one unit → `< 1 GRIT`. BigInt in, string out;
  numbers off the ABI are BigInt already.
- `verdict(entry, snap, now, viewer)` — one `Entry` under one `Snapshot` for the viewer, in the order
  the contract would answer, returning `{ k, cls, text, warn? }`. `viewer` null → `disconnected`
  (`dim`, *connect a wallet to look yourself up*). Else `due = allocated − claimed`. `due === 0n`:
  `revokedAt != 0` → `revoked` (`warn`, *revoked — the owner withdrew this allocation before it was
  claimed*); `claimed > 0` → `claimed` (ink, *claimed*; the age and tx come from the `Claimed` log,
  step 7 — the struct carries no `claimedAt`); else `none` (`dim`, *nothing is listed for this
  address*). `due > 0`: `passed = deadline != 0 && now > deadline` (the contract's own comparison,
  strictly greater — `claim` still pays at `now == deadline`); `passed && strict` → `expired` (`no`,
  *expired — the deadline on this drop was strict, so this entry can no longer be claimed; the owner
  may revoke or sweep what is left* — the owner's exits named, no Claim button, decision 3 as ruled);
  `balance < due` → `short` (`warn`, *claimable, but the drop no longer holds this amount — a claim
  fails until it is seeded again*; `snapshot().balance < unclaimed` is how a page reads "swept",
  `docs/REFERENCE.md` `sweep` row); `passed` on a not-strict drop → `open` with `warn` set to *the
  deadline has passed — the owner may sweep what is unclaimed at any time*, rendered amber beside
  the verdict, not the brief's error-coloured "may be swept" verdict (decision 3's default keeps
  claims open); else `open` (`ok`, *claimable now*). A revoked or claimed row on an expired strict
  drop reads `revoked`/`claimed`, not `expired`: those are facts, and `Expired` only gates a claim
  that has something to claim.
- `batchCap(gasLimit)` = `floor((gasLimit / 2 − 66,000) / 69,631)` in BigInt arithmetic, `Number`
  out — the formula criterion 5 fixes from `docs/REFERENCE.md` § Gas (69,031 measured per entry plus
  about 600 of calldata, estimated; 21,000 base plus 45,000 fixed), `214` at anvil's 30,000,000. It
  is only tested here; the paste editor that uses it is t02 (#27).
- `solvency(snap)` — `{ funded, allocated, claimed, surplus, allocatedPct, claimedPct }` from one
  snapshot: `claimed = Σ page[].claimed`, `funded = balance + claimed` (what the drop holds plus what
  it has paid out — `balance` alone shrinks with every claim, and a rail that shrank under a fill that
  did not would put allocated past funded the moment a fourth row is listed; measured on the stub
  with the featured figures), `allocated = unclaimed + claimed`, `surplus = max(0, balance − unclaimed)`
  (what the drop holds beyond what it owes — `sweep`'s cap before the deadline, `docs/REFERENCE.md`
  `sweep` row; the field was `free`, "the contract's own free balance", until #37's `9327d85` renamed
  it 2026-11-16), the percentages of `funded` as
  numbers with two decimals and clamped to 100 (after a post-deadline sweep a drop owes more than it
  holds). `claimed` is summed over the page, so on a drop longer than one page it is the page's figure
  and the tick says so (step 3). The funded tick's `title` names its two terms.
- `ago(then, now)` — `just now` under a minute, then `Nm ago`, `Nh ago`, `Nd ago`, integer floors.

`test/model.test.mjs` under `node:test`, Arrange-Act-Assert, Rake's shape at `bce6b0f`. Fifteen tests,
in this order, named so — the stub ran every one green:

1. *the module exports exactly the functions this file imports* — `Object.keys(Model)` filtered to
   functions, sorted, deep-equals `['ago', 'amount', 'batchCap', 'solvency', 'verdict']`, and
   `grep -c 'function '` over the file equals that length (the file declares no other function).
2. *SNAPSHOT_T decodes the snapshot.return fixture* — `test/fixtures/abi/snapshot.return.hex` through
   `Eth.dec([SNAPSHOT_T], …)`: name `featured drop`, `strict` false, three page rows.
3. *verdict: disconnected* · 4. *verdict: not listed* · 5. *verdict: claimable* · 6. *verdict: claimed*
   · 7. *verdict: revoked* · 8. *verdict: deadline passed, not strict, still claimable with the sweep
   warning* (`k` is `open` and `warn` matches `/sweep/`) · 9. *verdict: deadline passed, strict,
   expired* (`now = deadline + 1` is `expired`, `now = deadline` is `open`) · 10. *verdict: a revoked
   row on an expired strict drop is revoked, not expired*.
11. *amount: ETH four decimals, truncated, with the dust floor* — `[0n, 1n, 10¹⁴−1, 10¹⁴, 0.25e18,
    1234.5678…e18]` → `['Ξ0.0000', '< Ξ0.0001', '< Ξ0.0001', 'Ξ0.0001', 'Ξ0.2500', 'Ξ1,234.5678']`.
12. *amount: a token prints the grouped integer and the symbol at its decimals* — `2,980 GRIT`,
    `< 1 GRIT`, `0 GRIT` at 18 decimals.
13. *batchCap: 214 at anvil 30,000,000* — from a `Number` and from a `BigInt`.
14. *solvency: funded ⊃ allocated ⊃ claimed from one snapshot* — the featured drop's figures:
    balance 0.75, unclaimed 0.5, page claimed 0.25 → funded 1.0, allocated 0.75, claimed 0.25,
    surplus 0.25 (`free` before `9327d85`), `allocatedPct` 75, `claimedPct` 25.
15. *ago* — `just now`, `5h ago`, `13d ago`.

**Check.** `devbox run -- node --test test/*.test.mjs` passes with four files and the count is 27 plus
the number of `test(` calls in `test/model.test.mjs` (enumerate both; the stub gave 42). `grep -c
'function ' app/src/model.js` → `5`.

### Step 2 — The shell: `layout.html`, `theme.css`, `drop.css`

Keep the scaffold's provider, wallet, network and theme code in `index.html` (`discover`, `connect`,
`switchChain`, `disconnect`, `who`, the three menus, `call`, `ext`, `short`, `cname`, `wrongChain`)
and the `send`/`waitReceipt`/`POLL_MS` block it carries for t02; replace the look and the views.

- `app/src/theme.css` becomes `docs/brainstorming/design/src/theme.css` byte for byte. Measured: its
  diff against Rake's `app/src/theme.css` at `bce6b0f` is the header comment, the hue `190` in both
  `--accent` declarations (`oklch(.47 .09 190)` light, `oklch(.58 .09 190)` dark) and the absent
  `.alpha` block, which is t02's (criterion 7). It carries every class the views below use: `.ticks`,
  `.tick`, `.ledger`, `.row`, `.meta`, `.hist`, `.hrow`, `.tabs`, `.tab`, `.list-row`, `.sechead`,
  `.landing`, `.hero`, `.side`, `.uses`, `.verbs`, `.lfig`, `.load`, `.res`, `.link`, `.dot`, `.nt`,
  `.notice`, `.status`, `.field`, `.help`, `.doc`, `.dtab`.
- `app/src/drop.css`, new, inlined after `theme.css` in `<head>` (`/*@inline drop.css@*/` in its own
  `<style>`), from `docs/brainstorming/design/src/drop.css` **without** lines 2–19 (the roster, mini
  roster and their comment — replaced by the bar), lines 52–56 (`.paste`, `.prow` — t02's drawer) and
  lines 59–65 (`.wdg` — t04's widget). Keep the glyph (lines 20–22; the recipient rows keep their
  10 px glyph, criterion 6), the ticks, `.row.rcp`, `.claim`, `.cannot`, `.solv`, `.drop`, `.meta
  .v.frozen`, `.featured` (with its `.roster` selector changed to `.bar`), the two `@media` blocks.
  Add the bar (step 3). Nothing in it may contain `grid-template` or `.roster`: that is criterion 6's
  grep, and a bar laid out with `position:absolute` spans needs neither.
- `app/src/layout.html` from `docs/brainstorming/design/src/shell.html` lines 4–20 (the `.frame`):
  nav `drops · docs` (`id="nav-drops"`, `id="nav-docs"`), the lockup `DROP` / `DNZN LABS`, footer
  `<span id="ver"></span><span id="flinks"></span>`. The `who-menu` keeps the scaffold's
  `<div data-a="off">disconnect</div>`. **The mark is redrawn as three stacked bars** (criterion 6,
  decision 5: the mark follows the bar) — *superseded 2026-11-16: ruled by Denizen in #37, commit
  `9327d85`, the mark stays the 3×3 cells (nine `<rect>`) in the lockup and the favicon; the bar stays
  on the drop itself. The paragraph below is the plan as written, kept for the record* — three `<rect>` elements in the 16×16 viewBox and no other
  element — a rail `x=1 y=2 width=14 height=3` with `fill="none" stroke="currentColor"`, an allocated
  bar `x=1 y=6.5 width=10 height=3` filled, a claimed bar `x=1 y=11 width=6 height=3` filled — so
  `grep -o '<rect' app/src/layout.html | wc -l` prints `3` (today 9, the 3×3 cells). The exact shape
  is the Product Owner's at the signoff pass; the count is the criterion. The favicon, as Rake's: a
  `data:image/svg+xml,` URI of the same three bars in `<link rel="icon">` in `<head>` with one frozen
  fill — `#1C8580`, which is `oklch(.56 .09 190)` to the nearest sRGB hex (computed with the CSS Color
  4 reference matrices on 2026-11-16; the same code gives Rake's frozen `#317E9F` for its hue at that
  lightness, the one that clears 4.5:1 on both white and black). A `data:` URI has no page to inherit
  `currentColor` from, which is why it is a literal.
- `index.html`: `<title>Drop</title>`; `CFG` gains `featuredSalt: '__FEATURED_SALT__'` and
  `factoryBlock: '__DROPFACTORY_BLOCK__'` (step 4); `CHAINS` and `EXPLORER` from
  `docs/brainstorming/design/src/app.js` lines 4–5 plus `31337: 'anvil'` and `31338: 'anvil-b'` (the
  seven target chains and the dev chains; anvil has no explorer and `ext()` prints the full value in
  `title`); the footer's left span is `CFG.version` as today (`__VERSION__` stays `v0.1`; t02 makes it
  `0.1alpha` from `App.version`), the right span `#flinks` holds the github and site links of
  `app.js` lines 7–12 (`REPO`, `SITE`, `iconLink`).

**Check.** `grep -c 'oklch(.47 .09 190)\|oklch(.58 .09 190)' app/src/theme.css` → `2` (2 today — a
regression gate); `diff app/src/theme.css docs/brainstorming/design/src/theme.css` empty; `grep -cE
'grid-template|\.roster' app/src/drop.css` → `0` over a file where `grep -c '' app/src/drop.css` is at
least 30; `grep -o '<rect' app/src/layout.html | wc -l` → `9` (read `3` until #37's `9327d85` kept
the 3×3 mark, 2026-11-16); `grep -c 'a public work'
app/src/layout.html` → `0`; `ls app/src` → six files; `node --test` still passes
(`inline-scripts.test.mjs` reads the source).

### Step 3 — The solvency bar and the ticks

Per #5 as ruled (option 2, the bar 1.5–2× the mockup's height) and decision 5: one bar where the
roster stood — **funded is the rail, allocated the hatched span, claimed the accent fill** — on the
landing's featured block, the drop page and the list rows; the widget reuses it in t04.

- CSS in `drop.css`: `.bar{position:relative;height:var(--bar-h,16px);border:1px solid var(--ink)}`,
  `.bar .alloc{position:absolute;inset:0 auto 0 0;background:repeating-linear-gradient(-45deg,var(--ink)
  0 1px,transparent 1px 5px)}` (the hatch in ink), `.bar .claimed{position:absolute;inset:0 auto 0
  0;background:var(--accent);transition:width .25s ease}` (the product's one motion, off under
  `prefers-reduced-motion`), `.bar.empty{border-style:dashed;border-color:var(--dim)}` for a drop with
  nothing allocated, `.bar.mini{width:120px;height:6px}` for list rows. Widths are the two
  percentages from `Model.solvency` as inline `style="width:N%"` — a value read from the chain, not a
  state, the one inline style the base allows (Rake's t02 ruling). **`--bar-h` is 16 px:** variant B's
  bar reads about 10 px tall at 1× in `docs/design/roster-variants/B-drop.png` (an estimate from the
  screenshot; the variant's stylesheet was not committed), and 16 is 1.6×, inside the range Denizen
  gave. Declare it once on `:root` in `drop.css` so the signoff pass changes one number
  (`MILESTONE.md` § Phase 4, *bar height*).
- `bar(s)` in `index.html` renders it from `Model.solvency(snap)`, with `title` carrying the three
  amounts; `ticks(s, snap)` renders the mockup's four ticks (`app.js` line 228): funded · allocated ·
  claimed in the accent (`b.ac`) · `claimed/listed recipients`, where *listed* is `snap.count` and
  *claimed* counts page rows with `claimed > 0`. On a drop longer than the page (`count > page.length`)
  the claimed tick reads `of the first N` — never a figure the page did not read.
- The recipient row's glyph stays a 10 px cell (`glyph.c`, state classes `claimed`/`revoked`).

**Check.** With the dev chain up after step 8, the featured drop's bar has `.alloc` at `width:76%`
and `.claimed` at `width:25%` (balance 0.75, unclaimed 0.51, page claimed 0.25 — from `cast call …
snapshot`: funded 1.0, allocated 0.76), the ticks read `Ξ1.0000 funded · Ξ0.7600 allocated · Ξ0.2500
claimed · 1/4 recipients claimed`, and `getComputedStyle(bar).height` is `16px`. `grep -c 'bar-h'
app/src/drop.css` ≥ 1.

### Step 4 — The read path and the boot

One function reads a drop, and every route renders from it (Rake's `loadDistro`, `index.html` at
`bce6b0f` lines 523–545):

- `loadDrop(addr)`: `eth_getCode` first — empty → *could not read a drop at <addr> on <chain> —
  nothing is deployed there*, a read state and never a decode error; then one `eth_call` to
  `snapshot(uint256,uint256)` with `(0, PAGE)` decoded with `Eth.dec([Model.SNAPSHOT_T], …)[0]`,
  `PAGE = 50` (the `snapshot(offset, limit)` page size against RPC caps is M04's measurement,
  `ROADMAP.md` § Findings carried forward; on anvil 50 rows is one call); then, when `ACC` is set,
  `allocationOf(address)` for `ACC` decoded with `[Model.ENTRY_T]` — the panel reads the viewer's row
  from the contract, never from the page (a viewer past the page is still answered). A token drop
  (`token != 0`) soft-probes `symbol()(string)` and `decimals()(uint8)` in parallel, `try/catch`, and
  falls back to the short address and 18; the seed has no token drop, so this path is exercised by
  the model test only and the handoff says so. `S.error` holds any failure's message and `route()`
  renders it as `.notice.err` — *could not read …: <message>* — so an RPC that is unreachable
  (`?rpc=http://127.0.0.1:1`) is a read failure, never *nothing is listed* (criterion 3).
- `load()` at boot: `eth_chainId`; if `wrongChain()` stop; then in parallel `predict(bytes32)` of
  `CFG.featuredSalt` on the factory (the featured address is derived, never a token) and
  `eth_getBlockByNumber('latest', false)` for `gasLimit` (→ `S.cap = Model.batchCap(gasLimit)`,
  carried for t02) and `timestamp` (→ `S.blockTime`). **`now` for every verdict and countdown is
  `max(S.blockTime, Date.now()/1000)`:** the contract judges by `block.timestamp`, an idle anvil's
  latest block is older than the wall clock, and after step 8's clock move the latest block is ahead
  of it — the max is right in both cases and on a public chain they agree to a block.
- `app/build.mjs` gains `<NAME>_BLOCK` tokens from the broadcast receipts, Rake's `app/build.mjs` at
  `bce6b0f` lines 29–49 (the `_BLOCK` branch, with its hash-pairing guard; the `withheld` map is
  Rake's answer to a mispaired receipt — port it), so the page carries `__DROPFACTORY_BLOCK__` (`0x1`
  on a fresh anvil; measured, `receipts[0].blockNumber`) and the `Created` scan of step 5 never starts
  at genesis on a chain with a history. `mk/20-dapp.mk` passes `--set FEATURED_SALT=$(FEATURED_SALT)`
  to both `app/build.mjs` invocations (`FEATURED_SALT` is already exported by `mk/15-seed.mk`).
- The page issues no request before `discover()` resolves — structurally, since every call goes
  through `P` and `P` is null until then.

**Check.** `make dapp` builds; `grep -c FEATURED_SALT app/dist/index.html` → `0` and `grep -c
f39fd6e51aad88f6 app/dist/index.html` ≥ 1; `grep -c DROPFACTORY_BLOCK app/dist/index.html` → `0`
while `grep -c "factoryBlock: '0x" app/dist/index.html` → `1`. With the chain up, every value
`#/drops/<featured>` prints equals the matching field of `cast call <featured>
"snapshot(uint256,uint256)((address,address,string,uint32,bool,bool,uint256,uint256,uint256,(address,uint128,uint128,uint32)[]))"
0 10 --rpc-url …` and of `cast call <featured> "allocationOf(address)((address,uint128,uint128,uint32))"
<viewer>` — paste both, and the page's values read from the DOM, in the handoff (criterion 2).

### Step 5 — The routes: `#/`, `#/drops`, `#/drops/<addr>`

`route()` dispatches on `location.hash`; addresses in the hash are checksummed through `Eth.checksum`
before use, so `recent` holds one spelling. `#/create` renders one notice, *the create flow arrives in
the next task*; `#/docs` is the scaffold's `docs()` untouched (t03). Views from `app.js`:

- **`#/` (lines 272–310).** The `.landing > .hero` split: `h1` *A table of who gets what, that pays
  on request.*, the `p.prose` paragraph, `.actions` with `Create a drop` (`#/create`) and `Read the
  docs` (`#/docs`); right, `.side`: the featured block — eyebrow `featured · <name>`, the bar, the
  first three recipient rows, a status line *N recipients · X unclaimed · view the drop →* linking to
  `#/drops/<featured>` — then *view a drop* with the load field (an address navigates; anything else
  says *paste a drop's address — names resolve on mainnet and Sepolia, in a later task*). Below, the
  four `.sechead` sections as the mockup has them: use cases, *how a drop moves* (`FLOW.wide()` and
  `FLOW.tall()`, lines 311–354, in the page's `.t0/.t1/.t2` tints, `aria-hidden`), *how it works*
  (four verbs), *what a drop cannot do* with its `p.help`. Copy from the mockup; the vocabulary rule in
  `AGENTS.md` § Conventions holds (no "allocation", no "credit" in UI copy — the `.cannot` clause's
  *what is listed for you* is the mockup's wording and passes). The featured block is not a reduced
  view: `dropBody(d)` renders bar, ticks and rows for both routes (Rake t02's ruling), and the detail
  page adds the eyebrow, `h1`, the panel, meta and activity.
- **`#/drops` (lines 362–384).** `eyebrow('drops')`, `.tabs` `for you` · `mine` · `recent` and
  `create +` as `.tab.new`. `recent`: `localStorage['drop.recent']`, up to 8, `try/catch`-guarded
  (`store`/`recents`/`addRecent`, lines 86–88), default when disconnected, the other two tabs
  `disabled` with `title="connect a wallet"`. `mine`: one `eth_getLogs` on the factory with topics
  `[topic('Created(address,address,address)'), null, word(ACC)]` from `CFG.factoryBlock` to `latest`
  — `topic` is **the whole keccak of the signature**, `'0x' + Eth.keccak(Eth.utf8(sig))`
  (`0x454b0172…f9cc`, measured as the factory's log on the 8597 chain), never `sel()` padded (Rake's
  t02 deviation 1) — each hit's `topics[1]` an address, confirmed against `snapshot().owner` before it
  is listed because ownership can have moved. `for you` finds a drop by its address only: its empty
  state says *no drop this page knows of on <chain> lists <you>. A drop finds you by its address:
  paste one below.* with the load field (`ROADMAP.md` § Not on the roadmap: no enumeration without an
  indexer). Each `.list-row`: name, `chain · address · N recipients · X unclaimed · frozen?`, then
  the viewer's amount and verdict word from `allocationOf` (accent when `open`), an accent `.dot` when
  claimable, and `bar(s)` as `.mini` in place of the mockup's 24-cell mini roster.
- **`#/drops/<addr>` (lines 389–419, `paintDetail`).** `.drop`: eyebrow `<address> · <chain>` (copy
  through `copyClick`, lines 72–85, and `ext` for the explorer), `h1` name, the bar and ticks, the
  claim panel (step 6), `.sechead` *recipients* with *N listed · N claimed · N revoked — the table as
  the contract holds it* (listed is `count`, the other two counted over the page), the ledger — the
  viewer's row hoisted first with `.on`'s ink rule and `— you`, then eight rows, then *show all N
  recipients* — each row the glyph, the address, the `.st` status word (`ok` claimable · dim *claimed*
  plus `· Nd ago · tx` once the `Claimed` log is in · `amber` revoked · for a strict drop past its
  deadline `err` *deadline passed*), the amount in the drop's unit struck through when revoked; the
  meta (lines 246–252): token · owner (`· you`) · table (*open — the owner may add, set and revoke* /
  **frozen** in ink bold) · deadline (`YYYY-MM-DD · Nd Nh left`; amber *passed · Nd ago — unclaimed is
  sweepable*, and on a strict drop *passed · Nd ago — claims closed*; *none — claims stay open*) ·
  unclaimed · surplus (the row read *free* until `9327d85`) · operators when any are known from `OperatorSet` logs (step 7; the struct does not
  carry them); `#txs` empty; the owner bar reduced to the visitor's one status line *only the owner
  lists recipients · each recipient claims their own* — the owner's buttons, the drawer and the vault
  view are t02's; then *activity* (step 7).

**Check.** `grep -ci -F '#/drops' app/src/index.html` ≥ 3 (0 today); `grep -c 'the create flow arrives'
app/src/index.html` → `1`; `git diff main -- app/src/index.html` has no `+` or `-` line inside
`docs()`. With the chain up and `?from=` anvil key 0: `#/` shows the featured block with its bar and
three rows and a status line linking to the drop; `#/drops` `mine` lists the featured drop and the
strict drop of step 8 (both `Created` by key 0) and nothing else; for key 1 `mine` is empty with the
copy, not a spinner; `recent` lists what was opened; `for you` shows its empty state. Zero console
errors and zero failed requests on each load, read with the browser's console.

### Step 6 — The claim panel, read side

`claimHTML(d)` from `app.js` lines 254–268, driven by `Model.verdict(entry, snap, now, ACC)`: always
present directly under the ticks, never dismissable, one box (`.claim`). `.hd`: eyebrow *your
allocation · allocationOf(<you>)* (the one place the contract's word appears, as the function name
it is), the verdict sentence with its class, and the amount at 28 px on the right (`.ac` when `open`,
`.dim` when `none`, `—` with no entry). `.acts`: the state's one sentence —

| state | `k` | sentence under the verdict |
|:--|:--|:--|
| disconnected | `disconnected` | none; the verdict is the sentence |
| not listed | `none` | *if you expect to be here, check with whoever runs the drop — the table above is the whole list, and nothing on this page can add you to it.* |
| claimable | `open` | *you pay the gas; the drop sends <amount> to <you> in the same transaction* and a `Claim (1 transaction)` button **disabled with `title="arrives in the next task"`** — `sctl` and the three `tx()` lines are t02's |
| claimable, deadline passed, not strict | `open` + `warn` | the same, with the amber warning line above it |
| claimed | `claimed` | *done. <amount> went to <you>; a claim is final and the entry stays in the table as the record.* — the verdict gains `· Nd ago · tx` when step 7's `Claimed` log for `ACC` lands |
| revoked | `revoked` | none |
| expired (strict) | `expired` | none; no button |
| short (swept) | `short` | none |

Then, on every state, the `.cannot` clause verbatim from the mockup: *what a claim cannot do* — *take
anything from you — claim() carries no value, needs no approval, and moves exactly what is listed for
you · pay anyone else — the amount goes to the listed address, whoever sends the claim · be changed by
this page — the table is the contract's, read from it directly.* RPC unreachable is `S.error`'s notice
in place of the whole view (step 4), so the panel never paints *nothing is listed* over a failed read.

**Check.** On the dev chain after step 8, with `?from=` set to each: anvil key 1 (`0x7099…79C8`) →
`claimed`; key 2 (`0x3C44…93BC`) → `revoked`; key 3 (`0x90F7…b906`) → `open` with the disabled button;
key 4 (`0x15d3…6A65`) → `none`; no `from` → `disconnected`; the strict drop's address with key 3 →
`expired`, no button, after the clock moved; the `RejectingRecipient` address → `open` (its
`PayFailed` sentence is t02's, on the send); `?rpc=http://127.0.0.1:1` → the `.notice.err` read
failure. `grep -c 'what a claim cannot do' app/src/index.html` ≥ 1 (0 today). Screenshots of each in
the handoff, light and dark for `open` and `expired`.

### Step 7 — Activity from logs, after the snapshot

After `loadDrop` has painted, one `eth_getLogs` on the drop with `topics[0]` the OR-list of the
eleven event topics (`docs/REFERENCE.md` § Events; keccaks measured — `Seeded` `0x6189b14a…4ba3`,
`Added` `0x446e00ad…df7d`, `Set` `0xfd28ec3e…65b9`, `Revoked` `0x713b9088…bac4`, `Claimed`
`0xd8138f8a…426a`, `Credited` `0x4e45da44…67d5`, `Swept` `0xc36b5179…9696`, `Frozen` `0xa8cab3d1…54be`,
`OperatorSet` `0x1a594081…dc8f`, `OwnershipTransferStarted` `0x38d16b8c…2700`, `OwnershipTransferred`
`0x8be0079c…57e0`; compute them with `topic()`, do not paste), `fromBlock` the drop's own `Created`
block when the `mine` scan recorded it, else `CFG.factoryBlock`, `toBlock` `latest` — one window;
Rake's windowed `logs()` with `Model.windows`/`rangeCap` is M04's port, when a public RPC refuses the
range (`ROADMAP.md`: anvil is this milestone's whole chain). Render `.hist` rows (`histRows`, line
245) **in block order, then `logIndex`**: kind (`claimed`, `credited` ink; `revoked` amber; `swept`
err; `seeded`, `added`, `set`, `frozen`, `operator`, `ownership` muted) · what (the amount in the drop's
unit and the address through `ext`; `Seeded` from `init` names the factory as `from`, which is how
a `create{value}` seeds — say so in the row: *from the factory, at create*) · `block N · tx` through
`ext('tx', …)`. The `Claimed` log for `ACC` feeds the panel's age and tx (step 6) and the ledger row's;
`OperatorSet` logs feed the meta's operators line. A failed logs call shows *history unavailable* as
`.notice.err` under the heading and nothing else changes — the table is already painted.

**Check.** The featured drop's activity after step 8 lists exactly seven lines in this order: `seeded`
(Ξ1.0000 from the factory), three `added`, `claimed` (Ξ0.2500 → key 1), `revoked` (Ξ0.2500 ← key 2),
then the fourth `added` (Ξ0.0100, the rejecting recipient), each with a tx link (today: six logs on
the chain and no page reads them). Amended 2026-11-16 (t01 review, #37): this listed the four `added`
together before `claimed`; that order cannot be seeded — `add` checks `unclaimed + sum` against the
balance, the 1.0 ether seed is fully allocated after three adds, and the fourth 0.01 reverts
`Underfunded` until the revoke frees 0.25 (open question 4 rejected seeding more). The chain's logs
read `Seeded, Added, Added, Added, Claimed, Revoked, Added`; the engineer's deviation 1 was sound;
the strict drop's lists `seeded` and one `added`. Throttle `eth_getLogs` by 2,500 ms through the
`?rpc=` provider (intercept the method) and show the bar and ledger in the document before the logs
answer — the time of each in the handoff; abort it and show *history unavailable* with the table
intact.

### Step 8 — The seed, the clock, the impersonation

The fixtures criterion 3's states need, in `scripts/forge/Seed.s.sol`, `mk/15-seed.mk`,
`procs/10-chain.yml` and `.gitignore`. Nothing under `src/`.

- **A strict drop past its deadline.** `Seed.s.sol`: after the featured drop, a second drop under
  `STRICT_SALT` (`0xf39f…2266` prefixed, low 12 bytes `2` — sender-bound, decision 11; read from
  `vm.envBytes32("STRICT_SALT")`, the same `code.length` guard), `create{value: 0.1 ether}("strict
  drop", address(0), msg.sender, uint32(block.timestamp) + 1 hours, true, salt)`, then `add` of one
  row, `OPEN` (key 3) at 0.05 ether. A past deadline cannot be seeded directly — `add` reverts
  `Expired` once `block.timestamp > deadline` — so the row is added while the drop is live and the
  chain's clock is moved afterwards, in `mk/15-seed.mk` after the seed recipe, dev chains only:

  ```make
  STRICT_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000002
  EXPIRE_SECS ?= 7200
  export STRICT_SALT
  # Dev chains only: the strict fixture expires by moving anvil's clock past its one-hour deadline,
  # and a public RPC has no such method. The featured drop's deadline is 30 days out and survives it.
  deploy::
  	@case "$(CHAIN_ID)" in 31337|31338) \
  	  cast rpc evm_increaseTime $(EXPIRE_SECS) --rpc-url $(RPC) >/dev/null && \
  	  cast rpc evm_mine --rpc-url $(RPC) >/dev/null && \
  	  echo "seed: clock moved $(EXPIRE_SECS)s, the strict drop is past its deadline";; \
  	esac
  ```

  Rehearsed with `cast` on the 8597 chain: create strict at `now + 3600`, add, `evm_increaseTime 7200`,
  `evm_mine` → `cast call <strict> "claim()" --from <key 3>` reverts `0x203d82d8` (`Expired()`), the
  featured drop's `deadline()` is unchanged, and the latest block's timestamp carries the move (which
  is why step 4 takes `now` as the max of block time and wall clock). A second `make deploy` against
  the same chain moves the clock again; that is the dev chain's and is noted in `AGENTS.md`.
- **A recipient that rejects ETH.** `Seed.s.sol` imports `RejectingRecipient` from
  `../../test/mocks/Mocks.sol` (compiles and broadcasts, rehearsed) and deploys one under the
  broadcast, then lists it as the featured drop's **fourth row** at 0.01 ether, after the three
  existing ones so the page's first three rows and the claimed/revoked/open ordering are unchanged.
  `make addresses` then lists `RejectingRecipient` as a third line (measured) — expected, say so in the
  handoff; `app/build.mjs` reads it into an unused `__REJECTINGRECIPIENT__` value, harmless. Its
  `claimFor` reverts `PayFailed()` (`0x197121f5`, measured) and its entry stays claimable; Denizen can
  call `setAccept(true)` on it in the signoff pass to watch the same entry pay. For `?from=<that
  address>` to send from the dev build it needs gas money: a contract address with a zero balance
  fails estimation with *gas required exceeds allowance: 0* before any revert (measured), so the
  `case` block above also runs `cast rpc anvil_setBalance <addr> 0xde0b6b3a7640000` for it, the
  address read from the broadcast log the way `FACTORY_ADDR` is (`awk '$1=="RejectingRecipient"'`).
  Funded and impersonated, `cast send <featured> "claim()" --from <addr> --unlocked` fails with
  `PayFailed` and the entry is intact (measured with the factory's address standing in).
- **`--auto-impersonate`** on anvil's command line in `procs/10-chain.yml`, so `?from=<address>`
  sends from any address without a key (the file already says every interface and unauthenticated
  admin RPC are dev-only).
- **`.gitignore`**: `/broadcast/*/31338/` beside the `31337` line. Measured: without it the 31338
  deploy of step 9 leaves `?? broadcast/` and criterion 11's clean tree fails.
- The seed's console prints `strict <address>` and `rejecting <address>` beside `featured`.

**Check.** After `make deploy`: `cast call <featured> "snapshot(uint256,uint256)(…)" 0 10` reads
`count 4` with the fourth row at 0.01 ether, `allocated` and `claimed` unchanged on the first three;
`cast call <strict> "strict()(bool)"` → `true`, `"deadline()(uint32)"` below the latest block's
timestamp, `"claim()" --from <key 3>` reverts `0x203d82d8`; `cast balance <rejecting>` → 1 ETH;
`grep -c 'auto-impersonate' procs/10-chain.yml` → `1`; `grep -c RejectingRecipient
scripts/forge/Seed.s.sol` ≥ 2; `grep -c ', true, ' scripts/forge/Seed.s.sol` → `1` (all 0 today);
`grep -c 31338 .gitignore` → `1` (0 today). `forge fmt --check` prints nothing and `forge lint` no
finding (its one build-cache line is expected — criterion 9, as amended 2026-11-16) — lint reads
`src/` only, so the script is held by `fmt` and by the build's warning greps, not by lint.

### Step 9 — Drift, 31338

A second anvil: `anvil --port 8598 --chain-id 31338 --auto-impersonate`, then `make deploy
ANVIL_PORT=8598 CHAIN_ID=31338 APP_PORT=3098`, and the dev build pointed at `?rpc=http://127.0.0.1:8598`.
Measured on `main`: the factory and the featured drop land at the same addresses on both chains
(`0x2BE4…b9Bc` / `0xE2EB…1Db4` on this host's deploys — a reading of the bytecode and the salt, not a
property to quote) with `deadline()` 24 seconds apart. **Check.** Both `snapshot` outputs and both
eyebrow texts in the handoff: the same address, `anvil` on one and `anvil-b` on the other, each page
showing its own chain's `deadline` and clock, neither presenting the two as one drop (`wrongChain()`
refuses to read any other). `git status --porcelain` empty after the 31338 deploy.

### Step 10 — Size and clean

`make dapp-nodev` prints raw and gzip bytes; record them against `main`'s `raw 20457 · gzip 7250` and
the chunk count `ceil(gzip / 24,000)` (`Chunks.s.sol`'s `MAX_CHUNK`; the milestone's 24,575 is the
EVM's limit, the script cuts at 24,000). The milestone sets no byte budget for this task: two chunks
are the estimate for the whole page, a third is a measurement, and the reading half of Rake's page was
44,355 raw / 14,254 gzipped at its t02 — an estimate of where this lands. Then, each immediately after
`forge build --force`: `forge test` (64 passed, 5 suites — nothing under `src/` or `test/*.t.sol`
moves), `forge snapshot --check --no-match-test 'testFuzz_'` exit 0 with no `Diff in`, `forge lint`
with no finding (the build-cache line it prints after a build is not one — criterion 9, amended
2026-11-16) and `forge fmt --check` printing nothing, `node --test test/*.test.mjs`, `make deploy`,
the 31338 deploy, and `git status --porcelain` empty after every one. `git diff --stat main -- src/` empty.

### Step 11 — Docs

`AGENTS.md` § The dapp gains one bullet each for `model.js` (pure, tested, inlined, ambient `Eth`),
`drop.css` (what Drop adds to the base; the bar's `--bar-h`), the `<NAME>_BLOCK` tokens, and the dev
chain's clock (`EXPIRE_SECS`, moved once per `make deploy`, dev chains only). `HANDOFF.md` beside this
file, naming the Rake commit each port came from (`bce6b0f`), with every figure labelled with the
chain state it was read on.

`git diff --stat main` names exactly: `app/src/index.html`, `app/src/layout.html`, `app/src/theme.css`,
`app/src/drop.css`, `app/src/model.js`, `app/build.mjs`, `mk/15-seed.mk`, `mk/20-dapp.mk`,
`procs/10-chain.yml`, `scripts/forge/Seed.s.sol`, `test/model.test.mjs`, `.gitignore`, `AGENTS.md` and
the handoff. Nothing under `src/`, `test/*.t.sol`, `test/mocks/`, `.gas-snapshot`, `snapshots/`,
`docs/REFERENCE.md`, `scripts/forge/Chunks.s.sol`, `scripts/forge/Deploy*.s.sol`, `tools/`,
`foundry.toml`, `.github/`.

## Acceptance criteria

M02 criteria 1 (the model half), 2, 3 (the read states), 6, and the task's own. Every command through
`devbox run --` from the repo root, pipelines as script files, `forge build --force` immediately before
each count. Baseline: `main` at `3db3577`, 2026-11-16 — each row says what it prints there.

| # | Criterion | On `main` today |
|:--|:--|:--|
| 1 | **Criterion 1, model half.** `node --test test/*.test.mjs` passes and names `test/model.test.mjs`; its `grep -c "^test("` ≥ 15 and the total count is 27 plus that number; the tests cover the verdict in every state step 6's table lists including both deadline-passed states by `strict`, amounts with the dust floor (`< Ξ0.0001` for `1n`, `Ξ0.0000` for `0n`), the token form, and `batchCap(30000000) === 214`; `grep -c 'function ' app/src/model.js` → `5` and `Object.keys(Model)` is the seven names of step 1 | red: 27 tests in three files; no `model.js` (`ls` fails) |
| 2 | **Criterion 2.** With the dev build up, `#/` shows the featured drop's bar, its first three rows and a status line linking to the drop; `#/drops/<featured>` shows the name, the bar with four ticks, the claim panel, the ledger with one row each claimed / revoked / claimable, the meta, and the activity list from logs — seven rows in block order with tx links: `seeded`, three `added`, `claimed`, `revoked`, then the fourth `added` (amended 2026-11-16 at the t01 review, #37: the fourth add is `Underfunded` until the revoke frees 0.25 of the 1.0 ether seed, so it cannot precede `claimed`; step 7's check says why); `#/drops` lists `recent` and `mine` (key 0: the featured and the strict drop; key 1: empty with the copy) and `for you` shows its by-address empty state; every value equals `cast call … snapshot(0, 10)` and `allocationOf(<viewer>)`, both pasted; the 31338 chain shows the same addresses, its own `deadline`, and `anvil-b` | red: `grep -ci -F '#/drops' app/src/index.html` → 0, `snapshot` 0, `allocationOf` 0; the page reads only `implementation()` |
| 3 | **Criterion 3, read states.** On `#/drops/<addr>` the panel is under the bar on every load and has no close control; each of step 6's eight states is reached on the dev chain with the `?from=` listed there and reads its sentence, the not-strict expired state amber with the claim still open, the strict one *expired* with no button, the `.cannot` clause present in all (`grep -c 'what a claim cannot do' app/src/index.html` ≥ 1), and `?rpc=http://127.0.0.1:1` paints the read failure, never *nothing is listed* | red: `grep -ci claim app/src/index.html` → 0 |
| 4 | **Criterion 6.** One solvency bar — funded the rail, allocated hatched, claimed the accent fill — on `#/`, `#/drops/<addr>` and the list rows, with the four ticks; `grep -cE 'grid-template\|\.roster' app/src/drop.css` → `0` with `grep -c '' app/src/drop.css` ≥ 30; `grep -o '<rect' app/src/layout.html \| wc -l` → `9` (amended 2026-11-16 at the merge, #37 `9327d85`: the mark stays the 3×3 cells, so this read `3` and the red column's "9 `<rect>`" is no longer a red); `grep -c 'bar-h' app/src/drop.css` ≥ 1 and the computed height is `16px`; the recipient rows keep a 10 px `glyph.c` (`grep -c 'glyph.c' app/src/drop.css` ≥ 1) | red: no `drop.css` (`ls` fails) |
| 5 | **The fixtures.** After `make deploy`: `snapshot(0, 10)` on the featured drop reads `count 4`, the fourth row `RejectingRecipient` at 0.01 ETH; the strict drop at `predict(STRICT_SALT)` reads `strict() true` and `claim()` from key 3 reverts `0x203d82d8`; `cast balance <rejecting>` is `1000000000000000000`; `grep -c 'auto-impersonate' procs/10-chain.yml` → `1`; `grep -c ', true, ' scripts/forge/Seed.s.sol` → `1`; `grep -ci RejectingRecipient scripts/forge/Seed.s.sol` ≥ 2; `grep -c 31338 .gitignore` → `1` | red: `count 3`; no strict drop; 0, 0, 0, 0 |
| 6 | **Shell.** `diff app/src/theme.css docs/brainstorming/design/src/theme.css` empty; `grep -c 'oklch(.47 .09 190)\|oklch(.58 .09 190)' app/src/theme.css` → `2`; `grep -c 'a public work' app/src/layout.html` → `0`; `grep -c 'the create flow arrives' app/src/index.html` → `1`; `git diff main -- app/src/index.html` has no changed line inside `docs()`; `grep -c "^test(" test/inline-scripts.test.mjs` unchanged and the file passes | red: `diff \| wc -l` → 225 (the scaffold's 51 lines against the mockup's 248); 2 (gate); 1; 0; — |
| 7 | **Boot tokens.** `grep -c FEATURED_SALT app/dist/index.html` → `0`, `grep -c f39fd6e51aad88f6 app/dist/index.html` ≥ 1, `grep -c "factoryBlock: '0x" app/dist/index.html` → `1`, on both `make dapp` and `make dapp-nodev`; `grep -c _BLOCK app/build.mjs` ≥ 2 | red: 0, 0, 0; `_BLOCK` 0 |
| 8 | **Paint order.** The bar and ledger are in the document before a 2,500 ms-delayed `eth_getLogs` answers (both times in the handoff); an aborted logs call leaves the table intact under *history unavailable*; no request is issued before `discover()` resolves | — (no logs read today) |
| 9 | **Clean.** `forge build --force` prints `Compiler run successful!` with `grep -c 'Warning ('` and `grep -c 'warning\['` both `0` over the log; `forge test` 64 passed in 5 suites; `forge snapshot --check --no-match-test 'testFuzz_'` exit 0, no `Diff in`; `forge fmt --check` prints nothing and `forge lint` reports no finding — `grep -c 'warning\['` → `0` over its output, never an empty output: after `forge build --force` it prints one build-cache line, `No files changed, compilation skipped` (38 bytes), on `main` too (amended 2026-11-16 at the t01 review, #37: "print nothing" never held; lint reads `src/` only — the script is held by `fmt`); `git status --porcelain` empty after each of build, test, snapshot, `make deploy`, and `make deploy ANVIL_PORT=… CHAIN_ID=31338`; `git diff --stat main -- src/` empty | green except the last deploy: the 31338 deploy leaves `?? broadcast/` (measured) |
| 10 | **Size.** `make dapp-nodev` prints raw and gzip bytes, recorded in the handoff with `ceil(gzip / 24000)` against `main`'s 20,457 / 7,250 / 1 | 20,457 / 7,250 / 1 (measured) |
| 11 | `git diff --stat main` names only the files step 11 lists; `AGENTS.md` § The dapp carries the four bullets (`grep -c 'model.js' AGENTS.md` ≥ 1, `grep -c 'bar-h' AGENTS.md` ≥ 1, `grep -c '_BLOCK' AGENTS.md` ≥ 1, `grep -c 'EXPIRE_SECS' AGENTS.md` ≥ 1) | red: 0, 0, 0, 0 |

## Out of scope

- Every write and the screens that collect their inputs — t02: `tx()`, `ext()`'s tx polling, `wctl`,
  `sctl`, `holdToFire`, `revertMessage` and its table (criterion 1's other half: the 12 + 2 error
  names), the `Claim` button's send and its three lines, `PayFailed` as a sentence, the paste editor
  and the batch cap's use, `#/create` and the `strict` toggle, the add/set/revoke drawer, seed, sweep,
  `setOperator`, `freeze`, ownership, the vault view, `nameSweep` and name resolution, the alpha
  marker and `0.1alpha` (criterion 7). The pull to wire the Claim button while the panel is open is
  real; it is reviewed against t02's plan.
- `#/docs` — t03 (#26 ruled option 1 on 2026-11-16: the engineer's text is a draft and Denizen
  rewrites it in Phase 4; nothing here). The widget, `App.sol`, `Chunks.s.sol`, `tools/chain-doc.mjs`
  — t04. `revertMessage` is t02's; `windows`/`rangeCap`/`isPruned` are M04's.
- **Any change to `src/`** — the AC is `git diff --stat main -- src/` empty. A contract defect the
  reads surface goes in the handoff and a `carried` issue. `test/*.t.sol`, `test/mocks/Mocks.sol`
  (the seed imports it, unchanged), `.gas-snapshot`, `snapshots/`, `docs/REFERENCE.md`,
  `test/fixtures/abi/` (the `snapshot.return` fixture keeps `count 3`: it is an oracle for the codec,
  not a reading of the chain).
- A token drop fixture (the seed is ETH-only; the token form is the model test's), `snapshot` paging
  past 50 rows, an operators fixture, a page size measurement (M04).
- The bar's final height and the accent hue — the Product Owner's at the signoff pass (`MILESTONE.md`
  § Phase 4, *bar height*); this task picks 16 px inside the ruled range and makes it one number.
- Amending `MILESTONE.md`'s wording (criterion 2 said three `Added`; with the fourth row it is four) —
  the architect's bookkeeping at review, not this PR. Done 2026-11-16, with the order and the lint
  wording (the amendments paragraph before § Plan).

## Open questions

None for the Product Owner: #5 and #26 are ruled, decision 3 fixes the two deadline states, and
criterion 6 fixes the bar. Four defaults the engineer takes without asking, each noted in the handoff
if taken differently:

1. **The strict fixture's clock** — default: `evm_increaseTime` + `evm_mine` in `mk/15-seed.mk`,
   guarded to chain ids 31337 and 31338. Alternative: `vm.rpc` inside `Seed.s.sol` — rejected, because
   a cheatcode runs in the simulation before the broadcast sends `add`, which then lands past the
   deadline and reverts `Expired`.
2. **`now`** — default: the max of the latest block's timestamp and the wall clock (step 4). Alternative:
   the wall clock alone — wrong on the dev chain after the clock move.
3. **The page size** — default: `snapshot(0, 50)`. Alternative: 100. Either is one call on anvil; M04
   measures it.
4. **The `RejectingRecipient` row's amount** — default: 0.01 ETH, so `unclaimed` reads 0.51, the
   allocated span 76% and the claimed fill 25% of 1.0 funded. Alternative: seed the drop by 0.01 more
   so `surplus` (`free` before `9327d85`) stays 0.25 — rejected; the baseline is re-run, not quoted,
   and a smaller surplus is a truer picture.

## Context

- The criteria: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 1, 2, 3, 6 (this task's),
  5 (the batch-cap formula the model pins), 10 and 11 (re-measured here as steps 10 and 9), § Out of
  scope, § Phases (Phase 1's row), § Phase 4 (*bar height*), § One-way doors (starting this task fixes
  the `snapshot()`/`allocationOf()` ABI for good).
- Rulings: [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 1 (cumulative `allocated`/`claimed`,
  which is why a row reads by `due` and never by a flag), 3 as ruled (`strict`; the two deadline
  states), 5 (the bar, [#5](https://github.com/dnznlabs/drop/issues/5) ruled 2026-11-15), 11 (the
  seed's salts), 17 (names — later), 18 and [#26](https://github.com/dnznlabs/drop/issues/26) (ruled
  option 1, 2026-11-16: *"Option 1."*), 20 (sentences — t02), 21 (`PayFailed`, the entry stays
  claimable), 24 (alpha — t02), 26 (what seeding copy says — t03); § Findings carried forward 1 and
  [#27](https://github.com/dnznlabs/drop/issues/27) (the cap; the model pins the formula, t02 uses
  it); § Not on the roadmap (`for you` by address).
- The design: `docs/brainstorming/DESIGN_HANDOFF.md` § 2 (the hue and what `drop.css` holds), § 3
  (the shell and routes), § 4.1–4.4 (the three pages and the panel's states, as decision 3 amends
  them), § 5 (amounts; the accent's places), § 6 (the mark — now the bar's), § 8 (chains);
  `docs/brainstorming/design/src/{app.js, drop.css, shell.html, theme.css}` at the lines each step
  names; `docs/design/roster-variants/README.md` and `B-*.png` (what the bar replaces, and the height
  it is measured against).
- The contract: `docs/REFERENCE.md` — § The structs (the read surface), the `claim`, `sweep` and
  `strict()` rows, § Events (the eleven the activity list filters on), § Gas (the cap's two
  constants), § Verifying a deployment (the clone bytes `eth_getCode` sees); `src/Drop.sol` for `_live`
  (the strictly-greater comparison the verdict mirrors) and `snapshot` (an `offset` past the end is an
  empty page, never a revert).
- Carried: [#13](https://github.com/dnznlabs/drop/issues/13) (t03's seeding sentence; the `seeded`
  row here says *from the factory, at create*, which is the same fact), #27 (above), `runner` #32
  (the dust floor).
- Ports, all `dnznlabs/rake` `main` at `bce6b0f`: `app/src/model.js` (shape, header), `test/model.test.mjs`
  (shape, the export-enumeration test), `app/src/index.html` lines 185–186 (`topic`), 372–373
  (`recent`), 493–545 (`load`, `loadDistro`), 1733–1747 (`mine`), `app/build.mjs` lines 29–49
  (`_BLOCK`); the sibling plan and handoff `docs/milestones/m02/tasks/m02-t02/{TASK,HANDOFF}.md`
  there — the handoff's § Deviations 1 (topics are keccaks), § Decisions (one measure; inline widths;
  ambient `Eth`) and § Discoveries (`cast abi-decode` wants the struct's own parentheses; `serve
  --listen` under `devbox run --` picks its own port — run it from `.devbox/nix/profile/default/bin`
  or through `make serve`).
- This repo: `docs/milestones/m01/tasks/m01-t03/{TASK,HANDOFF}.md` (the seed's shape and salts, the
  fixtures, the throwaway-anvil method), `AGENTS.md` § Gotchas (worktrees without `lib/`; lint and
  the cache; the snapshot filter) and § The dapp.
