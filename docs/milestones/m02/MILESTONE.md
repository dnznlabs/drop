# M02 — Dapp and widget on anvil

Status: **done 2026-12-06**, signed off by Denizen (criterion 12) · updated 2026-12-06 (m02-t01 merged 2026-11-16, [#37](https://github.com/dnznlabs/drop/pull/37); m02-t02 merged, with the work that followed it through #61; plans for m02-t03 and m02-t04 written against `main` at `cd35b70`; solo mode ruled 2026-12-06: the architect's and the engineer's work are done in the Product Owner's session, and merging stays his; no decision open; criteria 2 and 11 amended at t01's review, criterion 6 at t01's merge)

The design mockup (`docs/brainstorming/design/drop-dapp.html`, its parts under
`docs/brainstorming/design/src/`) rebuilt as the real dapp on DNZN Base v1 with Rake's idiom ported:
`snapshot()` and `allocationOf()` read from the chain, every write sent through `tx()`, the claim panel
in every state of the design brief § 4.4 as decision 3 amends them, the roster ruling
([#5](https://github.com/dnznlabs/drop/issues/5)) applied, the paste editor refusing what the contract
refuses, `#/docs` with Rake's § Economics and the seeding sentence [#13](https://github.com/dnznlabs/drop/issues/13)
asks for, and the read-only widget served by `App` as its second document — end to end from
`make serve`. It comes second because every view renders the struct M01 fixed (criterion 3 there,
amended once for `strict`), and before M03 because the review covers `App`, the chunk upload and the
paste editor's copy of the contract's rules as well as `Drop`; reviewing before the dapp exists means
reviewing twice (`ROADMAP.md` § Order). Everything stays on anvil: a wallet on a public network and a
`web3://` gateway are M04's acceptance.

It ends on Denizen, not on a check (decision 15, inherited from `rake` decision 14): once the four
build tasks are merged he drives the anvil deployment from a browser wallet and irons out the
experience until he is done finding things, and his dated signoff (criterion 12) is what closes the
milestone. Nothing in M03 starts until that line is dated.

## Acceptance criteria

Every command runs from the repo root through `devbox run --`; versions are the ones `devbox.json`
pins (forge `1.7.1-dev`, solc `0.8.34`, node `v24.12.0`). Measured against `main` at `c226c52` on
2026-11-15 on a fresh worktree with `lib/` initialised: `forge build --force` prints
`Compiler run successful!` with no `Warning (` or `warning[` line; `forge test` 64/64 across 5 suites;
`node --test test/*.test.mjs` 27/27 across three files (`abi`, `docs`, `inline-scripts`); `app/src/`
holds four files (`eth.js`, `index.html`, `layout.html`, `theme.css`) and the page is the scaffold's
placeholder — `grep -c -F` on `app/src/index.html` gives `snapshot` 0, `allocationOf` 0, `claim` 0,
`#/drops` 0, `#/create` 0, `#/docs` 2, `tx(` 0, `wctl` 0, `sctl` 0, `widget` 0, `alpha` 0, `strict` 0.
The dev chain was brought up on spare ports (`ANVIL_PORT=8597 APP_PORT=3097`, because this host
already had an anvil on 8545 and a server on 3000): `make deploy` exit 0, `make addresses` lists `App`
and `DropFactory` and nothing else, `make dapp-nodev` prints `raw 20457 bytes · gzip 7250 bytes`,
`make chain-doc` reads `html()` back at 10,345 bytes from one chunk, inflates to 20,457 bytes with
sha256 `2bce7cfb…` equal to `sha256sum app/dist/index.html`, and reports `widget status 404`; the
featured drop at `predict(FEATURED_SALT)` answers `snapshot(0, 10)` with `name "featured drop"`,
`strict false`, a deadline about 30 days out, `balance 0.75 ETH`, `unclaimed 0.5 ETH`, `count 3` and a
page of three rows — one claimed (0.25 of 0.25), one revoked (`revokedAt` set), one open (0.5) — and
anvil's block gas limit reads 30,000,000. `git status --porcelain` was empty after all of it. So
criteria 1–10 fail today for the reasons each names, 11 holds on the placeholder and is a regression
gate, and 12 is not a measurement. Re-run rather than quote.

1. **Pure helpers are tested.** `node --test test/*.test.mjs` passes and includes `test/model.test.mjs`
   and `test/widget.test.mjs`, both absent today (`ls test/*.test.mjs` prints three files). The model's
   tests cover: the verdict for one `Entry` under one `Snapshot` in every state criterion 3 lists,
   including both deadline-passed states by `strict`; amounts in the drop's unit (`Ξ` with four
   decimals for ETH, grouped integer plus symbol at the token's `decimals()` otherwise, design brief
   § 5), with a floor so a dust amount prints `< Ξ0.0001` rather than `Ξ0.0000` (`runner` #32's finding,
   which Drop otherwise re-finds the first time the solvency strip shows dust); the paste parser's four
   refusals (bad line, duplicate line, already listed, batch over the surplus — `free` until #37's
   `9327d85` renamed the field, 2026-11-16); the batch cap derived from the
   chain's block gas limit; and `revertMessage`, whose table carries one sentence for every error the
   two contracts declare — denominator: `forge inspect Drop abi --json | jq -r '.[]|select(.type=="error")|.name'`
   prints 12 names and `forge inspect DropFactory abi --json` the same way prints 2, and every one of
   the 14 is a key in the table (decision 20). Today no `model.js` exists and `grep -c revertMessage
   app/src/index.html` prints 0.
2. **Reads.** With the dev build up (`make serve`, or without a TTY
   `ANVIL_PORT=8545 APP_PORT=3000 process-compose -f procs/10-chain.yml -f procs/20-dapp.yml up -t=false`;
   the two ports are exported by `mk/`, so a bare `process-compose` fails on `--port` — `rake` #34),
   at `http://localhost:3000/?rpc=http://127.0.0.1:8545&from=<address>`: `#/` shows the featured drop
   (its bar, its first three recipient rows, a status line linking to the drop); `#/drops/<featured>`
   shows the name, the bar with its four ticks, the claim panel, the recipient ledger with one row in
   each of claimed / revoked / claimable, the meta, and an activity list loaded from logs after the
   snapshot — seven rows in block order with tx links: `Seeded`, three `Added`, `Claimed`, `Revoked`,
   then the fourth `Added`. Amended 2026-11-16 (t01 review, #37, head `ae37a6b`): this read "three
   `Added`" from the three-row seed; the `RejectingRecipient` row the task adds makes four, and the
   fourth can only land after the `Revoked` — `add` checks `unclaimed + sum` against the balance, a
   1.0 ether seed is fully allocated after three adds, and only the revoke frees 0.25 for the 0.01
   row (t01 plan, open question 4: seeding 0.01 more was rejected). Measured on the chain's logs:
   `Seeded, Added, Added, Added, Claimed, Revoked, Added`;
   `#/drops` lists `recent` (localStorage) and `mine` (`Created` logs filtered by owner, each confirmed
   against `snapshot().owner`), and its `for you` tab finds a drop by its address only, its empty state
   saying so (`ROADMAP.md` § Not on the roadmap). Every displayed value equals the matching field of
   `cast call <drop> "snapshot(uint256,uint256)(…)" 0 10` and `allocationOf(<viewer>)`. A second anvil
   (`anvil --port 8546 --chain-id 31338`, `make deploy ANVIL_PORT=8546 CHAIN_ID=31338`) puts the
   factory and the featured drop at the same addresses with a different clock; the dapp pointed at
   each names its chain and shows that chain's table. Today `app/src/index.html` has no route but `#/`
   and `#/docs` and reads only `implementation()`.
3. **The claim panel, in every state.** On `#/drops/<addr>` the panel is always present under the bar
   and never dismissable, and each state below is reached on the dev chain and matches the design
   brief § 4.4 as amended here; the fixtures that do not exist today are the seed's to add (Phase 1):
   disconnected (*connect a wallet to look yourself up*) · not listed · claimable (`Claim (1 transaction)`
   as `sctl`, the one sentence naming the amount and the paid address) · claiming (`tx()`'s three
   status lines) · claimed, with the age and the tx · revoked · **deadline passed on a not-strict drop**:
   the entry is still claimable and the verdict says so, with the sweep warning in amber rather than
   the brief's error-coloured "may be swept" verdict, because decision 3's default keeps claims open ·
   **deadline passed on a strict drop**: `Expired` as a sentence, no Claim button, the owner's exits
   named · a recipient that is a contract rejecting ETH: `PayFailed` as a sentence and the entry still
   claimable (the seed lists `RejectingRecipient` from `test/mocks/Mocks.sol` as a fourth row; anvil
   runs with `--auto-impersonate` so `?from=<that address>` can send from the dev build) · RPC
   unreachable (`?rpc=http://127.0.0.1:1`): a read failure, never "nothing is listed". The `.cannot`
   clause is on every state. Today `grep -c claim app/src/index.html` prints 0.
4. **Writes through `tx()`.** From the dev build, each of `create` (the `strict` toggle present,
   default off, refused with no deadline — decision 3), `add`, `set`, `revoke`, `claim`, seed (plain
   ETH to the drop, `sctl`), `sweep`, `setOperator`, `freeze` (two acknowledgements, hold-to-fire),
   `transferOwnership` and `acceptOwnership` (hold-to-fire) lands a receipt with `status 1` and the
   view after each equals `snapshot()` from cast; the handoff lists the hashes. `create` shows the
   predicted address before sending, equal to `predict(salt)`, builds a sender-bound salt (decision 11)
   and **refuses to send when `eth_getCode` of that address is non-empty** (demonstrated by a second
   create with the same salt — `rake` #22). Every write preflights with `eth_call` and renders the
   contract's refusal through criterion 1's table. A connected wallet that is a signer of an owning
   vault (`isOwner(address)` true, probed soft) gets the owner view with every owner write as copy
   calldata (`wctl`), and the copied bytes decode with `cast calldata-decode`. Today `grep -c 'tx('
   app/src/index.html` prints 0.
5. **The paste editor refuses what the contract refuses.** In the add drawer, a line with a bad
   address or a zero amount is marked error, a repeated line amber, an already-listed address dim with
   the sentence that `add()` refuses it and `set` is the path; a batch past the surplus (the contract's
   term since #37's `9327d85`, 2026-11-16; this read "the free balance") shows the
   shortfall in amber and the Add button stays locked until the batch is clean and covered (overview
   § 5, decision 23). A batch longer than the cap is sent as several `add` transactions: the cap is
   `floor((gasLimit / 2 − 66,000) / 69,643)` with `gasLimit` read from `eth_getBlockByNumber` at boot
   and the two constants from `docs/REFERENCE.md` § Gas (69,043 per entry plus about 600 of calldata;
   69,031 and 69,631 before #50 packed the claimed total into `unclaimed`'s slot;
   21,000 base plus 45,000 fixed) — 214 on anvil's 30,000,000, an estimate derived from M01's
   measurement and labelled so in the page's docs, re-measured in M04 against a public RPC. A model
   test pins the formula. Today no paste editor exists. *Amended by m02-t05 (2026-12-06):* `set` and
   `revoke` are measured and each divides by its own cap, 459 and 469 at 30,000,000; every cap is
   also bounded by EIP-7825's 16,777,216 gas a transaction, and `add`'s 214 is unchanged. The
   per-chain figures are [#66](https://github.com/dnznlabs/drop/issues/66)'s, in M04.
6. **The roster ruling is applied.** Per #5 as ruled on 2026-11-15 (option 2, the bar 1.5–2× the
   mockup's height): the landing's featured block, the drop page, the list rows and the widget show
   one solvency bar — funded the rail, allocated the hatched span, claimed the accent fill — with the
   four ticks keeping the numbers, and the mark in `app/src/layout.html` stays the 3×3 cells.
   `grep -cE 'grid-template|\.roster' app/src/drop.css` prints 0, and
   `grep -o '<rect' app/src/layout.html | wc -l` prints 9, one per cell. The recipient rows keep
   their 10 px glyph. Amended 2026-11-16 at t01's merge: this read "the mark … is three stacked bars"
   and asked the `<rect` count for `3`, "one per bar (today 9, the 3×3 mark's cells)" — ruled by
   Denizen 2026-11-16 in #37,
   commit `9327d85` (the lockup and favicon keep the nine cells; the bar stays on the drop itself), which
   reverted the three-bar mark t01 had built at `ae37a6b`; decision 5's "the mark following it" is
   marked superseded in `docs/ROADMAP.md`.
7. **The alpha marker (decision 24).** The footer's version string reads `0.1alpha`, assembled from
   `App.version()` read at boot plus the marker, not hardcoded (`grep -c "'v0.1'" app/src/index.html`
   prints 0); the tag line *alpha software is alpha, act accordingly.* sits in the header and on the
   landing, every view, linking to `#/docs#disclaimer`; the Disclaimer is the first section of `#/docs`
   and says what the README's does; the widget carries the word `alpha` and no link. Today
   `grep -ci alpha app/src/index.html` prints 0. Decision 32 takes the word off the widget and gives
   it the link.
8. **Docs page.** `#/docs` is written for owners and recipients (decision 18) in the design brief
   § 4.7's sections, with Disclaimer first and § Economics in Rake's shape (decision 8): free software,
   MIT, no fee anywhere, and a support form sending plain ETH to the drop the app features, nothing
   pre-filled, shown once that address has read, worded *support* — `grep -ciw tip app/src/index.html`
   prints 0 (0 today too; a regression gate). The seeding section says in one sentence that a wallet,
   or a contract that uses `call`, can send ETH to an ETH drop, and a contract's bare `.transfer()` or
   `.send()` cannot, linking decision 26 — this closes #13. § For developers carries the `Entry` and
   `Snapshot` blocks, and `test/docs.test.mjs` pins them to `src/Drop.sol` the way it pins
   `docs/REFERENCE.md` today; the chain table lists the seven target chains and a dev-chain row as
   *not deployed*. Today the page has no docs section (`grep -c '#/docs' app/src/index.html` is 2,
   both the nav link).
9. **Widget.** Per decision 19: `App.request(["widget.js"])` returns `200`,
   `Content-Type: application/javascript`, and a body byte-equal to `app/dist/widget.js`;
   `scripts/forge/Chunks.s.sol` uploads it (today `grep -c widget scripts/forge/Chunks.s.sol` prints
   0, and `make chain-doc` prints `widget status 404`); `make chain-doc` prints a `widget sha256` equal
   to the build's. `wc -c app/dist/widget.js` is at most 10,240 and `app/build.mjs` refuses a larger
   one with exit 1 (rehearsed by planting a pad). The widget never sends:
   `grep -cE 'eth_sendTransaction|eth_requestAccounts' app/src/widget.js` prints 0 while
   `grep -c eth_call` prints at least 1; `grep -c localhost app/dist/widget.js` prints 0 on the non-dev
   build (brief § 4.8). A dev host page under `make serve` shows the featured drop with the bar, the
   totals line, the viewer's status through `data-for`, and loading, no-code and RPC-failure states.
10. **End to end from the chain.** After `make deploy`, `make dapp-nodev && make chain-doc` prints an
    `inflated sha256` equal to `sha256sum app/dist/index.html`; the handoff records raw, payload and
    `html()` bytes and the chunk count. Today's figures are the placeholder's (20,457 / 7,250 /
    10,345, one chunk). Two chunks are expected — an estimate from Rake's shipped page (122,859 raw,
    38,752 payload, two chunks at `f2234d2`) and this mockup's 110,702 bytes with comments; `App`
    takes chunks of at most 24,575 bytes and the brief sets no other html budget, so a third chunk is
    a measurement, not a failure, and the docs segment is the first thing split if it comes to that.
11. **Clean.** `forge build --force` prints no `Warning (` or `warning[`; `forge fmt --check` prints
    nothing and `forge lint` reports no finding — the test on lint is `grep -c 'warning\['` → `0` over
    its output, never an empty output: run after `forge build --force`, `forge lint` on `main` prints
    one build-cache line, `No files changed, compilation skipped` (38 bytes), and no finding (amended
    2026-11-16, t01 review #37; the task plans had copied "print nothing", which never held on `main`);
    `forge snapshot --check --no-match-test 'testFuzz_'` exits 0
    and `FORGE_SNAPSHOT_CHECK=true make test` passes; `git status --porcelain` is empty after
    `forge build --force`, `forge test`, `forge snapshot --no-match-test 'testFuzz_'`, `make deploy`
    and the 31338 deploy of criterion 2. `git diff --stat c226c52 -- src/Drop.sol` is empty: the
    primitive does not move in this milestone (§ Out of scope).
12. **Signoff.** Phase 4 is closed by Denizen's written signoff, dated, recorded in this file, after a
    pass from a browser wallet against anvil. **This is the one criterion that is not a measurement**,
    and it is deliberate (decision 15): the phase it closes is a subjective pass, so no command can
    settle it; the check is that the line exists and is dated. Criteria 10 and 11 are re-run against
    the code he signs off and the result is recorded under this line; any other criterion whose
    inputs the phase touched is re-run with them. If #26 is ruled option 1 or proceeds on its default,
    the `#/docs` text is his and the line is not dated while the draft stands.

    **Signed off by Denizen on 2026-12-06, in session: "close out m02", then "sign off on it".** The pass was his, from a
    browser wallet against anvil, including the DEV token drop (claimed). He kept the `#/docs` draft
    ("docs are fine - no need to rewrite anything", decision 18 amended) and the bar at `--bar-h`
    32px ("the bar is great, no need to change"). The pass changed two subheadings that wrapped on a
    phone (`88cebc9`). A phone wallet was not exercised: the emulator served the page over `http:`,
    where `phoneLinks()` offers no *open in* links by design, so that is M04's, on Sepolia over
    `https:` (§ Out of scope). Re-run on `m02/signoff-copy` at `88cebc9`, through `devbox run --`:
    - Criterion 10, on 31337: `make dapp-nodev && make chunks && make chain-doc` exit 0; raw 190,110,
      payload 59,375, `html()` 79,845, three chunks, widget 9,770; `inflated sha256` `b15caf71…b0eb8abe`
      equals `sha256sum app/dist/index.html`, widget sha256 `41fd49cc…31e840` equals the file's.
    - Criterion 11: `forge build --force` 0 `Warning (`/`warning[`; `forge fmt --check` exit 0;
      `forge lint` 0 `warning[`; `forge test` 79 passed across 5 suites; `forge snapshot --check
      --no-match-test 'testFuzz_'` exit 0; `FORGE_SNAPSHOT_CHECK=true make test` exit 0; the 31338
      deploy on a fresh chain exit 0 in 21 s; `git status --porcelain` empty. **`git diff --stat
      c226c52 -- src/Drop.sol` is not empty** (64 insertions, 21 deletions): `src/` moved under
      rulings made during the milestone (decisions 27, 28, 29 and 31, and the *surplus* rename in
      `9327d85`), each in its own PR. The clause is superseded by those rulings, not failed by
      drift.
    - Criterion 8's inputs moved (two subheadings): `node --test test/*.test.mjs` 264 passed.

## Out of scope

- **Any change to `src/Drop.sol`.** The struct and the ABI M01 fixed are what this milestone renders;
  a change there is UI rework as well, and Phase 4 is the only exception, priced per item. `App.sol`
  already serves `widget.js` as a second document (12 of its 27 tests cover `request`, the widget and
  `lock`), so no `src/` change is expected at all. The scripts, make files and procs are in scope
  where the tasks list them: `Seed.s.sol` fixtures, `Chunks.s.sol`'s widget upload, `--auto-impersonate`
  in `procs/10-chain.yml`.
- Name resolution *exercised*: the ENS → WNS → GNS code lands with the writes task (decision 17), but
  anvil has no registries, so it is first exercised on Sepolia in **M04**.
- `for you` by enumeration — needs an indexer the overview rules out; v1 finds a drop by its address.
- A browser wallet on a public network, the `web3://` gateway, opening the chain's document over
  `file://` — **M04**. Here the document is proved byte-equal to the build and the signoff pass uses a
  wallet against anvil only.
- The two-model review, `SECURITY.md`, Slither, the stateful invariant suite, the recipient gas
  measurement against real wallet bytecode (`PushGas.t.sol`), the runbook — **M03**. The batch cap of
  criterion 5 and the page size of `snapshot(offset, limit)` are measured against a public RPC in M04
  (`ROADMAP.md` § Findings carried forward).
- Mirroring at dnzn.dev or IPFS, a published widget URL, the DNZN attribution in § Economics — **M05**.
- `App.lock()`; a branch protection rule — ruled out in `ROADMAP.md`.
- The Merkle bulk path and CSV file import — `ROADMAP.md` § Not on the roadmap.

## Needs from the Product Owner

- **The roster — ruled.** [#5](https://github.com/dnznlabs/drop/issues/5), Denizen on GitHub,
  2026-11-15 21:50 UTC: *"Option 2 - but the 'solvency bar' should be 1.5x or 2x the height so it is
  a bit more prominent."* Applied in `m02-t01` (criterion 6); the plan picks the height inside his
  range and the signoff pass adjusts it. The record in `ROADMAP.md` § Decisions, entry 5, is the
  architect's bookkeeping PR and closes the issue.
- **Who writes the final `#/docs` text.** [#26](https://github.com/dnznlabs/drop/issues/26), **ruled option 1 by Denizen on 2026-11-16 ("Option 1."); recorded under `ROADMAP.md` decision 18.** As asked:
  Question: the engineer's text final at review, or a draft he rewrites himself in the signoff phase.
  Options: Rake's shape (`rake` decision 17; costs him the writing and one re-chunk) or engineer-final
  (costs nothing up front; Rake's was rewritten anyway). Recommendation and default: Rake's shape.
  Deadline: the `m02-t01` plan, which fixes the task table below. Record: `ROADMAP.md` § Decisions as
  an addendum to decision 18, and this section.
- **All of Phase 4.** He drives it from a browser wallet against anvil and signs it off (criterion 12).
  The wallet needs the three settings `rake` M02 needed: custom network `http://127.0.0.1:8545`, chain
  ID `31337`, anvil key 0 imported; each presents as "No wallet found." when wrong.
- Merging four docs PRs (one `TASK.md` each) and four code PRs, plus this plan. No credential, funds
  or external action: everything is anvil.

## Phases

In order; each phase's criteria are the next one's preconditions, except that Phase 3's two tasks are
independent of each other. One task per phase otherwise. Task plans are written one ahead;
`m02-t01`'s is the next docs PR after this one merges. The order is what invalidates what: the claim
panel's verdict table with both `strict` states, and the bar that replaces the roster, are read-side
and are what the writes repaint and the widget reuses, so they come first; the writes come before the
docs page, which describes what the page does; the widget decodes the same struct and its build gate
has to see the final bundle, so it lands with the docs, not before the reads.

```mermaid
flowchart LR
  t01[m02-t01 reads] --> t02[m02-t02 writes] --> t03[m02-t03 docs]
  t02 --> t04[m02-t04 widget]
  t03 --> p4[Phase 4 signoff]
  t04 --> p4
```

### Phase 1 — Reading

The dapp is Drop on DNZN Base rather than the placeholder: every screen that only reads, the claim
panel in its read-side states, the bar, and a dev chain with every fixture the panel's states need.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m02-t01](tasks/m02-t01/TASK.md) | `app/src/model.js` (verdict with both `strict` states, amounts with the dust floor, the batch-cap formula) with `test/model.test.mjs`; the mockup's shell and `drop.css` on the scaffold's provider code, accent `oklch(.47 .09 190)`, the roster replaced by the solvency bar and the mark redrawn (#5); `#/`, `#/drops`, `#/drops/<addr>` reading `snapshot()`/`allocationOf()` with activity from logs; the claim panel's read-side states; the seed amended (a strict drop past its deadline, a `RejectingRecipient` row, `--auto-impersonate`); the 31338 drift check; criteria 1 (model half), 2, 3 (read states), 6 | merged 2026-11-16 ([#37](https://github.com/dnznlabs/drop/pull/37), merge `06cce2f`; plan #32 at `f5fafb6`, issued as [#34](https://github.com/dnznlabs/drop/issues/34)); the Product Owner's two commits at merge restored the 3×3 mark and renamed `free` to `surplus` (`9327d85`) and set the favicon black (`3612fce`); carried: [#41](https://github.com/dnznlabs/drop/issues/41) |

### Phase 2 — Writing

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m02-t02](tasks/m02-t02/TASK.md) | `tx()`, `ext()`, `wctl`, `sctl`, `holdToFire`, `revertMessage` and `nameSweep` ported from `rake` at a named commit (`app/src/index.html`, `app/src/model.js` at `bce6b0f`); `claim` with its three lines and `PayFailed`; `#/create` with the `strict` toggle, predict and the `eth_getCode` guard; the add/set/revoke drawer with the paste editor and the batch cap; seed, `sweep`, `setOperator`, `freeze` and ownership behind acknowledgements and the hold; the vault view's copy-calldata; the alpha marker across the page (criterion 7); criteria 3 (the rest), 4, 5 | merged ([handoff](tasks/m02-t02/HANDOFF.md)); followed by #52–#61: the drop page redesign, decisions 27–29, the Slither gate, and the wallet taken from `shared` |

### Phase 3 — Docs and the widget

Independent of each other. Both re-measure criterion 10.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m02-t03](tasks/m02-t03/TASK.md) | `#/docs` per brief § 4.7 with Disclaimer first and § Economics with the support form, the seeding sentence closing #13, the struct block pinned by `test/docs.test.mjs`, the chain table; criteria 7 (the Disclaimer half), 8; criterion 10 measured with the second chunk served for the first time | merged 2026-12-06 (#62), on Rake's section skeleton (plan amended) |
| [m02-t04](tasks/m02-t04/TASK.md) | `app/src/widget.js` from the mockup's sheet with its own decoder, the bar, the totals line and `data-for`; the `WIDGET_MAX` gate in `app/build.mjs` (`rake` `app/build.mjs` at `bce6b0f`); `Chunks.s.sol` uploading it; `tools/chain-doc.mjs` printing its hash; the dev host page; `test/widget.test.mjs`; criterion 9, criterion 11 in full | merged 2026-12-06 ([#64](https://github.com/dnznlabs/drop/pull/64), merge `2592687`), from Rake's widget at `a5ab262`, with a full and a compact form (decision 32); the widget budget's growth is decision 33; criterion 11's two deploys left to t05 |

A close-out task is added here, as `rake` `m02-t06` was, if the reviews carry issues labelled `m02`
that are not one of the four tasks' to close.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m02-t05](tasks/m02-t05/TASK.md) | Close-out: [#27](https://github.com/dnznlabs/drop/issues/27)'s remainder — `set` and `revoke` measured per entry in `test/DropGas.t.sol`, their caps derived in `Model` and stated in `docs/REFERENCE.md` § Gas and `#/docs`, in place of the page's "add's cap; unmeasured" lines. The per-chain figures against a public RPC stay M04's | built 2026-12-06 on `m02/t05-closeout` ([handoff](tasks/m02-t05/HANDOFF.md)): caps 214 / 459 / 469 on anvil; the 31338 and fresh-chain deploys run, after the dev seed's big-table batches were halved to fit EIP-7825; #27 closes, carried as [#66](https://github.com/dnznlabs/drop/issues/66) |

### Phase 4 — Signoff

Last, after t03 and t04 merge. Denizen drives the anvil deployment from a browser wallet, finds what
is wrong with the dapp, the widget and the docs page, and irons it out; a loop, not a fixed list, that
runs as long as he is still finding things and closes on his signoff (criterion 12). He executes it
himself, outside the agent loop, opening PRs for review here; anything he hands off is filed as a row
below and assigned. Scope is decided per item and anything is fair game, `app/` or `src/`, with what
it costs priced when the item is filed: a change under `app/` re-chunks the document
(`make dapp-nodev && make chunks && make dapp`) and re-records criteria 9 and 10; a change under `src/`
re-opens M01's evidence, and a change to the `snapshot()` struct costs t01–t04 over again and is
refused unless the struct is wrong; a tweak that contradicts a ruling supersedes it in `ROADMAP.md`
first.

| Item | Goal | Status |
|:-----|:-----|:-------|
| docs text | `#/docs` rewritten in his register (#26 ruled option 1, 2026-11-16); criterion 8's checks re-run; criterion 10 re-chunked | kept as drafted — ruled by Denizen 2026-12-06 (decision 18 amended) |
| bar height | the solvency bar's height inside the 1.5–2× range he gave on #5, and the accent hue if slate 190 reads too close to Rake (the brief's fallback is 200, never warmer) | kept — `--bar-h` 32px and slate 190, ruled by Denizen 2026-12-06 |

## One-way doors

None that leaves anvil. One sticky door, the mirror of M01's: **starting `m02-t01` fixes the
`snapshot()` and `allocationOf()` ABI for good.** Until then a struct change is a contract edit and
M01's suite; after it, every struct change is UI rework as well, and M03's review reads the pair.
Phase 4 does not reopen that door: it may touch `src/`, but a struct change there costs t01–t04 over
again. `App` stays unlockable throughout; nothing here calls `lock()`.
