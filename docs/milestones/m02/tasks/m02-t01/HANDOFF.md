# m02-t01 — handoff

PR: #<n> · Branch: `m02/t01-reads` · 2026-11-16

The dapp is Drop rather than the scaffold's placeholder, and everything it paints is read from the
chain through one model. `app/src/model.js` holds every helper that touches neither the DOM nor a
provider and `test/model.test.mjs` pins it under node; the look is the mockup's `theme.css` byte for
byte plus a new `drop.css` with the solvency bar where the roster stood; `#/`, `#/drops` and
`#/drops/<addr>` read `snapshot(0, 50)` and `allocationOf(<viewer>)`, with the activity list coming
off `eth_getLogs` after the table is already painted; the claim panel is present on every load in
every state a read can reach, with its Claim button disabled until t02; and the seed now carries a
strict drop past its deadline and a recipient that refuses ETH, so those states need no write to
reach. Nothing writes to the chain from the page.

Eight commits, in the plan's order, with step 8 cherry-picked from the branch it was built on:
`d056c2d` the model and its tests · `ae0749c` the shell · `a3b2320` the read path, bar, routes, panel
and activity · `50079d2` the `_BLOCK` tokens and the salt pass-through · `f77307c`, `63f77ef`,
`a3af889` the seed fixtures, the clock and the impersonation flag · `9279ac2` three defects the
browser pass found.

**Where the figures come from.** Every chain figure below was read on **2026-11-16** against a dev
chain on port **8611** (`chainId` 31337) seeded by `make deploy`, with a second chain on **8612**
(31338) for step 9. The page was driven in Playwright's chromium from a directory outside the repo.
The last commit that touches anything a measurement reads is `9279ac2`; `git diff --stat 9279ac2 --
app/ src/ mk/ procs/ scripts/ test/` is empty at the head this handoff is committed in, so the
figures stand without re-measuring. Re-run rather than quote.

## Acceptance criteria

| # | Criterion | Result | Evidence |
|:--|:--|:--|:--|
| 1 | Criterion 1, model half | **pass** | `node --test test/*.test.mjs` → **43 tests, 43 pass, 0 fail** across four files, which is `main`'s 27 plus this file's 16; `grep -c '^test(' test/model.test.mjs` → **16**; `grep -c 'function ' app/src/model.js` → **5**; `Object.keys(Model).sort()` is the seven names of step 1, asserted by test 1 itself. The verdict is covered in every state step 6's table lists — tests 3–10 plus a sixteenth for `short` (§ Deviations 2) — amounts with the dust floor (`< Ξ0.0001` for `1n`, `Ξ0.0000` for `0n`, and `Ξ0.1999` for `199999999999999999n`, which is the truncation), the token form at both 18 and 6 decimals, and `batchCap(30000000) === 214` from a `Number` and a `BigInt`. |
| 2 | Criterion 2 | **pass** | `#/` paints the featured block with the bar, its **first three** rows and *4 recipients · Ξ0.5100 unclaimed · view the drop →*. `#/drops/<featured>` paints name, bar, four ticks, panel, a four-row ledger with one claimed, one revoked and two claimable, the meta, and the activity list. Every value equals the chain: § The chain state has both `cast call` outputs pasted, and § The bundle has the page's own DOM readings beside them. `#/drops` listed below. 31338 in § Step 9. |
| 3 | Criterion 3, read states | **pass** | The panel is under the ticks on every load (`.ticks.compareDocumentPosition(.claim)` says *following* in all ten detail loads) and has **no close control** (query for one returns nothing). Eight states reached: § The panel's states, with each `?from=`. `grep -c 'what a claim cannot do' app/src/index.html` → **1**, present in every state including disconnected (`cannot=true` on all ten). `?rpc=http://127.0.0.1:1` paints `.notice.err` *could not read the factory at 0x2BE47b89…b9Bc: Failed to fetch* — a read failure, never *nothing is listed*. |
| 4 | Criterion 6 | **pass** | One bar on `#/`, `#/drops/<addr>` and the list rows, funded the rail, allocated hatched, claimed the accent fill, with the four ticks. `grep -cE 'grid-template\|\.roster' app/src/drop.css` → **0** over `grep -c ''` → **68**; `grep -o '<rect' app/src/layout.html \| wc -l` → **3** [measured at `ae37a6b`; **9** since `9327d85`, the Product Owner's commit at merge that kept the 3×3 mark — criterion 6 as amended 2026-11-16 asks for 9]; `grep -c 'bar-h' app/src/drop.css` → **2** and `getComputedStyle(bar).height` is **`16px`** on every detail load, **`6px`** for `.bar.mini` in a list row; `grep -c 'glyph.c' app/src/drop.css` → **3**. |
| 5 | The fixtures | **pass** | After `make deploy`: `snapshot(0,10)` reads `count` **4** with the fourth row `0x9fE46736…a6e0` at **0.01 ETH** and the first three unchanged; `strict()` **true** with `deadline()` **1794849734** against a latest block timestamp of **1794853337**; `claim()` from key 3 reverts **`0x203d82d8`** (`Expired()`); `cast balance <rejecting>` → **1000000000000000000**; `grep -c 'auto-impersonate' procs/10-chain.yml` → **1**; `grep -c ', true, ' scripts/forge/Seed.s.sol` → **1**; `grep -ci RejectingRecipient scripts/forge/Seed.s.sol` → **2** (the criterion wants ≥ 2: the import and the `new`); `grep -c 31338 .gitignore` → **1**. |
| 6 | Shell | **pass** | `diff app/src/theme.css docs/brainstorming/design/src/theme.css` → **empty**; `grep -c 'oklch(.47 .09 190)\|oklch(.58 .09 190)' app/src/theme.css` → **2**; `grep -c 'a public work' app/src/layout.html` → **0**; `grep -c 'the create flow arrives' app/src/index.html` → **1**; `git diff -U0 main -- app/src/index.html` produces **no hunk inside `main`'s lines 128–138**, which is `docs()`, and `diff <(git show main:app/src/index.html \| sed -n '128,138p') <(sed -n '590,600p' app/src/index.html)` is empty — see § Discoveries 1 for why that check earned its keep. `test/inline-scripts.test.mjs` unchanged and passing. |
| 7 | Boot tokens | **pass** | On both `make dapp` and `make dapp-nodev`: `grep -c FEATURED_SALT app/dist/index.html` → **0**, `grep -c f39fd6e51aad88f6 app/dist/index.html` → **1**, `grep -c DROPFACTORY_BLOCK app/dist/index.html` → **0**, `grep -c "factoryBlock: '0x" app/dist/index.html` → **1**. `grep -c _BLOCK app/build.mjs` → **3**. The refusal path was exercised too: with no broadcast log, `make dapp` exits non-zero with *nothing to substitute for `__DROPFACTORY__`, `__DROPFACTORY_BLOCK__` on chain 31337*, and `__FEATURED_SALT__` is absent from that list, which is the `--set` pass-through working. |
| 8 | Paint order | **pass** | With `eth_getLogs` on the drop delayed **2,500 ms** at the transport: the bar is in the document at **117 ms**, the first ledger row at **124 ms**, the first activity row at **2,926 ms**, and `#acts` reads *reading the logs…* in between — the table precedes the logs by ~2.8 s. Aborted instead of delayed: `#acts` reads *history unavailable*, and the ledger still has its **4** rows, the bar and all **4** ticks. No request is issued before `discover()` resolves — structurally, since every call goes through `P` and `P` is null until then. |
| 9 | Clean | **pass** | `forge build --force` → exit 0, `Compiler run successful!`, **38 files**, `grep -c 'Warning ('` **0** and `grep -c 'warning\['` **0**. `forge test` → **64 passed in 5 suites**, unchanged from `main`. `forge snapshot --check --no-match-test 'testFuzz_'` → **exit 0**, no `Diff in` and no `No matching snapshot entry`. `forge fmt --check` → exit 0, **0 bytes**. `forge lint` → exit 0 (§ Deviations 4). `git status --porcelain` **empty** after each of build, test, snapshot, `make deploy`, and the 31338 deploy. `git diff --stat main -- src/` **empty**. |
| 10 | Size | **pass** | `make dapp-nodev` → **raw 69,845 bytes · gzip 21,907 bytes**, so `ceil(21907 / 24000)` = **1 chunk**, against `main`'s 20,457 / 7,250 / 1. The dev build is 70,293 / 22,093. The milestone sets no budget for this task; the figure to carry is that one chunk still holds the whole page with **2,093 bytes** of gzip headroom, and t02's writes plus t03's docs will spend it. |
| 11 | Scope and docs | **pass** | `git diff --stat main` names **14** files and only the ones step 11 lists: `.gitignore`, `app/build.mjs`, `app/src/{drop.css,index.html,layout.html,model.js,theme.css}`, `mk/{15-seed.mk,20-dapp.mk}`, `procs/10-chain.yml`, `scripts/forge/Seed.s.sol`, `test/model.test.mjs`, `AGENTS.md` and this handoff. `AGENTS.md` § The dapp carries the four bullets: `grep -c 'model.js'` **1**, `grep -c 'bar-h'` **1**, `grep -c '_BLOCK'` **1**, `grep -c 'EXPIRE_SECS'` **1**. Nothing under `src/`, `test/*.t.sol`, `test/mocks/`, `.gas-snapshot`, `snapshots/`, `docs/REFERENCE.md`, `tools/`, `foundry.toml` or `.github/` — each diffed and empty. |

## The chain state

`make deploy` against 8611, read back at latest block timestamp **1794853337**:

```
factory   0x2BE47b89368b77E4795E9347D13f36D9d9bAb9Bc
featured  0xE2EBff0449156880Bf18EA2c980Bdbf730471Db4
strict    0x8dC53289D42343383599213710F4b4Cc92bBD545
rejecting 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0   (balance 1000000000000000000)
```

`cast call $FEATURED "snapshot(uint256,uint256)(…)" 0 10`:

```
(0x0000…0000, 0xf39Fd6e5…2266, "featured drop", 1797438134, false, false,
 750000000000000000, 510000000000000000, 4,
 [(0x70997970…79C8, 250000000000000000, 250000000000000000, 0),
  (0x3C44CdDd…93BC,                  0,                  0, 1794846136),
  (0x90F79bf6…b906, 500000000000000000,                  0, 0),
  (0x9fE46736…a6e0,  10000000000000000,                  0, 0)])
```

`allocationOf` for the four anvil keys the panel's states use, same call shape, returns the matching
row for keys 1–3 and `(0x15d34AAf…6A65, 0, 0, 0)` for key 4 — an entry that is not there reads as
zeros rather than reverting, which is why the `none` state is a read and not an error.

The strict drop: `strict()` **true**, `deadline()` **1794849734**, which the seed's clock move put
**3,603 s** in the past; `claim()` from key 3 reverts `0x203d82d8`.

## The bundle, and what the page printed

The bar and the ticks, read out of the DOM on `#/drops/<featured>` and matching `Model.solvency`
fed the snapshot above:

```
.bar        height 16px   .alloc width 76%   .claimed width 25%
ticks       Ξ1.0000 funded · Ξ0.7600 allocated · Ξ0.2500 claimed · 1/4 recipients claimed
meta free   Ξ0.2400
```

Which is the plan's step-3 check to the character. `funded` is `balance + claimed` = 0.75 + 0.25;
`allocated` is `unclaimed + claimed` = 0.51 + 0.25; `free` is `balance − unclaimed` = 0.24. [Note,
2026-11-16: the field and the meta row are `surplus` since `9327d85`, the Product Owner's commit at
merge; the figures above were measured at `ae37a6b` under the old name and are unchanged by the rename.]

## The panel's states

Ten detail loads, each its own browser context, each with **zero console errors and zero failed
requests** except the last, where both are the point:

| `?from=` | drop | verdict | amount | the sentence under it |
|:--|:--|:--|:--|:--|
| *(none)* | featured | *connect a wallet to look yourself up* | `—` | none; the verdict is the sentence |
| key 1 `0x7099…79C8` | featured | *claimed · 2h ago · tx* | Ξ0.2500 | *done. Ξ0.2500 went to 0x7099…79C8; a claim is final…* |
| key 2 `0x3C44…93BC` | featured | *revoked — the owner withdrew this allocation…* | Ξ0.2500 | none |
| key 3 `0x90F7…b906` | featured | *claimable now* | Ξ0.5000 | *you pay the gas; the drop sends Ξ0.5000 to 0x90F7…b906…* + `Claim (1 transaction)` **disabled**, `title="arrives in the next task"` |
| key 4 `0x15d3…6A65` | featured | *nothing is listed for this address* | `—` | *if you expect to be here, check with whoever runs the drop…* |
| rejecting `0x9fE4…a6e0` | featured | *claimable now* | Ξ0.0100 | same as key 3, at its own amount |
| key 3 | **strict** | *expired — the deadline on this drop was strict…* | Ξ0.0500 | none, and **no button** |
| `?rpc=…:1` | featured | — | — | `.notice.err` in place of the whole view |

Light and dark were both captured for `open` and `expired`; the verdict, amount and sentence are
identical and only the palette moves. `2h ago` is the seed's 7,200 s clock move, read from the
`Claimed` log's own block (§ Discoveries 2).

**The ninth state, `short`, is not reachable on this dev chain** and the plan's step-6 check does not
give it a `?from=` either: it needs `balance < due`, which only a sweep produces, and `sweep` is
t02's. It is covered by the sixteenth model test instead, which is § Deviations 2.

## The list

`#/drops`, driven by clicking each tab, with both drops opened first so `recent` is a real visit:

- **key 0** (the owner) — `mine` lists exactly two rows, *featured drop · anvil · 0xE2EB…1Db4 · 4
  recipients · Ξ0.5100 unclaimed* and *strict drop · anvil · 0x8dC5…D545 · 1 recipient · Ξ0.0500
  unclaimed*, each with a `.bar.mini`; `recent` lists the same two in visit order; `for you` shows
  its by-address empty state.
- **key 1** — `mine` reads *nothing on anvil is owned by 0x7099…79C8.*, copy and not a spinner;
  `recent` lists both, the featured one carrying *· Ξ0.2500 claimed*; `for you` its empty state.
- **key 3** — the featured row carries *· Ξ0.5000 claimable* with class `st ok`, an accent `.dot`
  computing to `oklch(0.47 0.09 190)`, and a `.bar.mini` of height `6px`.

Zero console errors across every tab of every context.

## The activity list

Seven rows on the featured drop, in block order then `logIndex`:

```
seeded    Ξ1.0000 from the factory, at create
added     Ξ0.2500 → 0x7099…79C8
added     Ξ0.2500 → 0x3C44…93BC
added     Ξ0.5000 → 0x90F7…b906
claimed   Ξ0.2500 → 0x7099…79C8
revoked   Ξ0.2500 ← 0x3C44…93BC
added     Ξ0.0100 → 0x9fE4…a6e0
```

Seven, as the plan expects — but not in the plan's order, which is § Deviations 1. The strict drop's
list is `seeded` and one `added`.

## Step 9 — drift across 31338

A second anvil on 8612, `make deploy ANVIL_PORT=8612 CHAIN_ID=31338 APP_PORT=3112`:

| | 31337 | 31338 |
|:--|:--|:--|
| factory | `0x2BE47b89…b9Bc` | `0x2BE47b89…b9Bc` |
| featured | `0xE2EBff04…1Db4` | `0xE2EBff04…1Db4` |
| strict | `0x8dC53289…D545` | `0x8dC53289…D545` |
| latest block timestamp | 1794853337 | 1794853876 |
| featured `deadline()` | **1797438134** | **1797438675** |
| strict `deadline()` | 1794849734 | 1794850275 |
| eyebrow on the page | `0xE2EB…1Db4 · anvil` | `0xE2EB…1Db4 · anvil-b` |

Same three addresses, each chain its own clock and its own deadlines, 541 s apart. Neither page
presents the two as one drop, and the point is enforced rather than asserted: the 31337 bundle
pointed at 8612 refuses with *Your wallet is on anvil-b. This app lives on anvil. Switch network.*
and reads nothing. `git status --porcelain` is empty after the 31338 deploy, which is the one red
item in criterion 9's baseline — `.gitignore` now carries `/broadcast/*/31338/`.

## Deviations from the plan

1. **The featured drop's activity is `seeded, added, added, added, claimed, revoked, added`, not
   `seeded` + four `added` + `claimed` + `revoked`.** Seven rows either way, and every row the plan
   names is there; the order differs because the fourth row cannot be added with the first three.
   `add` checks the whole table's solvency against the balance, and 0.25 + 0.25 + 0.5 + 0.01 against
   a 1 ether seed is `Underfunded(0.01 ether)`. Revoking first frees the 0.25 the new row is listed
   against, so the rejecting recipient is added after the revoke. The alternative is to seed the drop
   by 0.01 more, which open question 4 rejected for a reason that still holds. Plan hunk: step 7's
   **Check**, the clause *"four `added`"*; the figures in § The activity list are what it reads now.
2. **`test/model.test.mjs` has sixteen tests, not fifteen.** The plan enumerates fifteen by name and
   stops at the tenth verdict case; criterion 1 asks for *"the verdict in every state step 6's table
   lists"*, and `short` is one of that table's eight rows. The sixteenth, *verdict: short, when the
   drop no longer holds what is due*, is the only place `short` is covered, because the state is
   unreachable on the dev chain (§ The panel's states). The plan's own check is phrased as 27 **plus**
   the number of `test(` calls, so the arithmetic still holds at 43. Plan hunk: step 1's test list.
3. **`drop.css`'s narrow-width `.hrow` override uses the `grid` shorthand**, not the longhand the
   mockup used. The plan says to keep the mockup's two `@media` blocks *and* that nothing in the file
   may contain `grid-template`, which criterion 6 greps for; the mockup's second block contains it.
   `grid:auto-flow/72px 1fr` sets the same two columns, and the base's `.hrow` declares no rows or
   areas for the shorthand to reset, so the rule is the mockup's semantics with a token the criterion
   allows. Plan hunk: step 2's `drop.css` bullet and criterion 6's grep.
4. **`forge lint` prints 37 bytes, not nothing.** The output is `No files changed, compilation
   skipped` — a build-cache line, no findings, exit 0. Read as "silent" in the sense the criterion
   means. Plan hunk: step 10 and criterion 9, both of which say *silent*.
5. **`AGENTS.md`'s "never an inline style" sentence needed amending**, which step 11 does not list.
   The bar's two widths are inline percentages by the plan's own instruction, so the repo's stated
   convention and the code it describes would otherwise contradict each other. The amendment names
   the one exception and says why it is one — a value read from the chain, not a state — and says
   explicitly that anything that is a state, the claimable dot included, stays a class.
6. **`make setup` and a `libs` check, in `d50dbc9` — outside the plan entirely, and in this PR on
   Denizen's instruction.** He hit the empty-`lib/` failure while testing the PR: `solady/utils/
   Base64.sol not found` from `src/App.sol:6`, three layers from its cause, and asked for a standard
   target here rather than in a follow-up. Criterion 11's file list grows by two, `README.md` and
   `mk/10-forge.mk`, on the same instruction. **The reason it is a check and not a prerequisite is
   measured, in a clone of this branch at `d50dbc9` with an empty `lib/`:**

   | command | what it does to the pins |
   |:--|:--|
   | `make build` (the `libs` check) | stops — `lib/forge-std is empty … Run 'make setup' first`, exit 2 |
   | the same tree, immediately after | `lib/` still empty, `git submodule status` still `-bf647bd` / `-acd959a` — the pins untouched |
   | bare `forge build` | `Missing dependencies found. Installing now...`, clones from the remotes, and `lib/forge-std` lands at **`15b2df9` (v1.17.0-11-g15b2df9)** against the pinned **`bf647bd` (v1.16.2)** — `+` in `git submodule status`, ` M lib/forge-std` in the worktree |

   The middle row is the one that makes it a measurement: a guard that fired *and left the tree
   alone* is what distinguishes stopping from installing, and without that reading the first row
   alone cannot tell them apart. `forge`'s install moved the pin by a minor version and eleven
   commits unasked — which is why `build`, `test`, `serve` and `deploy` take a check that only reads,
   and `setup` is the one target that writes `lib/`. (The solady half of the third row is unmeasured:
   its clone was still running when the capture closed the pipe. `forge-std` is the measured case.)

## Decisions

- **The model takes named snapshot and entry objects, not positional tuples.** `Eth.dec` answers
  arrays, and the plan says to name those positions *once, at the top of `index.html`*. The seven
  exports leave no room for a position map, so naming them in the model would be the second place
  they could drift. `index.html` owns `SNAP_AT`, `ENTRY_AT` and one `named()` helper; the model reads
  fields. Test 2 still decodes the committed `snapshot.return` fixture positionally, because that
  test is about the type string and not about the model's input shape.
- **The claimable dot's accent is a class.** The mockup used `style="background:var(--accent)"`
  because the base's `.dot` is amber for a warning. Inline styles here are reserved for the bar's
  chain-read widths, so this is `.dot.ac` in `drop.css`, reusing the `.ac` modifier the ticks and the
  claim amount already carry. Measured: `oklch(0.47 0.09 190)`.
- **The solvency bar sets `display` and `overflow` explicitly.** The base already owns `.bar` for a
  72 px segmented element (`theme.css`), so the solvency bar inherits `display:flex` by accident.
  It is harmless over absolutely-positioned children, which is exactly why inheriting it silently is
  the kind of thing that breaks the next change to either.
- **`app/build.mjs` carries the receipt pairing inline rather than as a new module.** The port it
  comes from keeps it in its own file; criterion 11 names the files this task may touch and a new
  module is not one of them.
- **The `EXPIRE_SECS` bullet went in § The dapp**, where the plan puts it, rather than in § Contracts
  and the dev chain where a reader might look first. The page is what depends on the moved clock —
  `now` is the max of block time and wall clock because of it — so the bullet says that, there.

## Discoveries

1. **A two-anchor splice deleted `docs()`, and only criterion 6's grep caught it.** Replacing
   index.html's block between `/* ---- state ---` and `addEventListener('hashchange', route)` removed
   `docs()`, which this task must not touch, because it sat inside that range. Every other check
   passed: the inlined scripts parsed (nothing calls `docs()` at parse time), `node --test` passed,
   and the tree was clean. Restored byte-identical from `main`. The lesson for the next person
   rewriting a view block: a syntax check cannot see a function that is simply gone, and an anchor
   pair describes a region rather than a list of its contents.
2. **`eth_getLogs` returns no timestamp, and an age computed without one reads as the whole epoch.**
   The claimed verdict printed *claimed · 20773d ago* until the blocks a drop's logs name were read
   for their own timestamps. It now does that once per distinct block, in parallel, and prints an age
   only when it has one. Anything that wants a log's age on a public chain pays the same extra round
   trip.
3. **`revoke` zeroes the entry's `allocated`, so what was revoked is not in the struct.** A revoked
   row showed `Ξ0.0000` — struck through, in the ledger, and 28 px tall in the panel — which is a
   true reading of the wrong thing. Only the `Revoked` log still carries the figure, so both sites
   take it from there and show an em dash until the log has been read. The mockup never hit this: its
   mock entries kept `amount` beside a `revoked` flag, where the contract keeps neither. **Worth the
   architect's eye for t02:** the same shape will bite anything that wants to show a revoked
   amount without reading logs.
4. **The local `main` ref was 23 commits behind after a fetch**, so the first `git diff main` gate ran
   against a pre-M01 tree and reported a Counter scaffold this branch had never touched.
   `git fetch` moves `origin/*` and nothing else, and a worktree created from `origin/main` never
   consults the local ref, so the staleness is invisible from inside the work. `git rev-parse main
   origin/main` before trusting any gate phrased against a local ref; `git diff --stat 3db3577
   origin/main` is docs-only, which is what let the plan's measured baseline stand.

## Open questions

None for the Product Owner. The four defaults the plan names were all taken as written:

1. **The strict fixture's clock** — `evm_increaseTime` + `evm_mine` in `mk/15-seed.mk`, guarded to
   31337 and 31338. Taken. The guard also funds the rejecting recipient, for the reason step 8 gives.
2. **`now`** — the max of the latest block's timestamp and the wall clock. Taken, and it earns its
   keep twice on this chain: the seed moves the clock 7,200 s forward, and an idle anvil then falls
   behind the wall clock again.
3. **The page size** — `snapshot(0, 50)`. Taken. One call on anvil; the ticks already say *of the
   first N* when `count` exceeds the page, so a drop past 50 rows reads honestly before M04 measures
   what a public RPC will return.
4. **The `RejectingRecipient` row's amount** — 0.01 ETH. Taken, giving `unclaimed` 0.51, the
   allocated span 76% and the claimed fill 25% of 1.0 funded, with `free` at Ξ0.2400 [`surplus` since
   `9327d85`, 2026-11-16; same figure].

## The review round — 2026-11-16, at `ae37a6b`

Three fixes in one commit, driven on a dev chain of this branch's own (anvil 8631, `make deploy`,
the bundle served on 3031) with chromium through Playwright. **Every reading below is paired with a
control taken the same way on a build with the two fixes backed out**, because a check that passes
on an empty list or on a race that never happened looks exactly like a check that passes:

| what | before (control build) | after |
|:--|:--|:--|
| `#/drops` row, `?from=` key 2 — the revoked viewer | `Ξ0.5100 unclaimed · Ξ0.0000 revoked` | `Ξ0.5100 unclaimed · revoked` |
| `.list-row .st` for that row | `{"text":"Ξ0.0000 revoked","cls":"st amber"}` | `{"text":"revoked","cls":"st amber"}` |
| `#/drops/<strict>` then `#/drops` 5 ms later | hash `#/drops`, `.drop` present, `.tabs` absent | hash `#/drops`, `.tabs` present, `.drop` absent |
| the funded tick's `title` | `null` | `balance Ξ0.7500 + claimed Ξ0.2500` |

**The blocker, and it is the third site of Discovery 3.** `listRow` took `d.mine.allocated`, which
`revoke` zeroes, so the row read a figure that is not the revoked amount and is not a balance
either. A list row reads no per-drop logs, so the real amount is not reachable there at all — the
row prints the word alone, the way the ledger's amount cell reads `—` before its `Revoked` log
lands. The ledger (`rcpRow`) and the claim panel already did this; the list row was missed because
§ The list drove keys 0, 1 and 3.

**The same run is the control for the two states that keep their figures:** key 1 still reads
`Ξ0.2500 claimed`, key 3 `Ξ0.5000 claimable` on the featured drop and `Ξ0.0500 expired` on the
strict one. So the change is scoped to `revoked` and did not quietly strip every figure.

**The stale route.** `route()` awaited `loadDrop` and then painted, so a navigation during the read
painted the drop over the view that had replaced it. Each await in the route now re-reads the hash
through `moved(h)` and drops the paint if it moved — the error and `missing` branches too, which
paint notices and had the same hole.

**The funded tick's `title`.** `funded` is `balance + claimed` (step 1), the one tick figure that
matches no single chain read, so the title names both terms.

**Gates after the fix:** `make test` → forge 64 passed / 0 failed in 5 suites, `node --test` 43
passed / 0 failed; `make fmt` → clean; `make dapp-nodev` → raw 70,135 bytes, gzip 21,990.

**The fourth review item is not in this push.** AGENTS.md's "the one inline style the base allows"
sentence against five mockup-copied inline declarations in `index.html` (334, 362, 496, 527, 605) is
a convention question rather than a defect: four are spacing on a specific element in a specific
place and the fifth is a tint inside a block this task copied from the mockup verbatim. Either the
five move into `drop.css` or the sentence narrows, and which one is a ruling. Filed rather than
guessed.

## For t02

- The panel is painted by `claimHTML(d)` from `Model.verdict(entry, snap, now, viewer)`. The `open`
  state already renders the button, disabled with `title="arrives in the next task"`; wiring it is
  replacing that one element and adding the three `tx()` lines under `.acts`. Nothing else in the
  panel needs to move.
- `send`, `waitReceipt` and `POLL_MS` are untouched in `index.html`, as the plan asked.
- `S.cap` is already `Model.batchCap(latest block gasLimit)` — **214** on anvil's 30,000,000 — read
  at boot and carried for the paste editor.
- The three addresses a write will want are in § The chain state; the rejecting recipient is funded
  with 1 ETH and impersonable, so a `claim()` from it fails with `PayFailed()` and leaves its entry
  claimable, which is t02's sentence to write.
- Gzip headroom against the one-chunk boundary is **2,093 bytes** at `make dapp-nodev`. The writes,
  the drawer and `#/create` will not fit inside it; a second chunk is a measurement, not a failure,
  but it is worth knowing before the budget conversation.
