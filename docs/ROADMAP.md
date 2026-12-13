# Drop · roadmap

Proposed 2026-11-10 · approved 2026-12-05 by Denizen · M02 done 2026-12-06, M03 done 2026-12-09

A pull-distribution primitive: one address per drop, one asset, an on-chain table of recipients and
amounts that can never exceed what the drop holds, `claim()` with no arguments and no value, owner
edits until `freeze`, operators that may `credit` with funds attached, and a dapp and widget served
from the chain. The spec is `brainstorming/PROJECT_OVERVIEW.md`; the UI contract is
`brainstorming/DESIGN_HANDOFF.md`. Where anything here disagrees with them, they win — except where
§ Decisions records a ruling that supersedes them.

Milestones run in order. A milestone is done when every acceptance criterion in its `MILESTONE.md` is
demonstrably met — a command someone else can run and watch pass, not a judgement call.

| Milestone | Goal | Status |
|:----------|:-----|:-------|
| [M01 — The contract](milestones/m01/MILESTONE.md) | `Drop` + `DropFactory` built from the overview under the rulings, every test in the definition of done (§ 10) passing, gas snapshot committed with the per-entry cost of `add` measured, deployed into `make serve` | **done 2026-11-15** — t01 ([#11](https://github.com/dnznlabs/drop/pull/11)), t02 ([#18](https://github.com/dnznlabs/drop/pull/18)), t03 ([#25](https://github.com/dnznlabs/drop/pull/25)) merged; every criterion re-run and passing on `main` at `c226c52` ([MILESTONE.md](milestones/m01/MILESTONE.md), the *holds at* lines); `add` measured at **69,031 gas** per entry; carried #13, #27 → M02, #14 → M03 |
| [M02 — Dapp and widget on anvil](milestones/m02/MILESTONE.md) | The mockup rebuilt on DNZN Base with Rake's idiom ported: `snapshot()` and `allocationOf()` read, the writes sent through `tx()`, the claim panel in every state of the brief § 4.4, the roster ruling ([#5](https://github.com/dnznlabs/drop/issues/5)) applied, the paste editor refusing what the contract refuses, `#/docs` with Rake's § Economics, the read-only widget as `App`'s second document; end to end from a local chain; ends on Denizen's signoff | **done 2026-12-06** — t01 ([#37](https://github.com/dnznlabs/drop/pull/37)) through t05 ([#67](https://github.com/dnznlabs/drop/pull/67)) merged; signed off by Denizen (criterion 12), criteria 10 and 11 re-run under the line ([MILESTONE.md](milestones/m02/MILESTONE.md)); the caps per chain carried as #66 → M04 |
| [M03 — Hardening and deploy readiness](milestones/m03/MILESTONE.md) | The two-model review dispositioned in `SECURITY.md`; Slither as a gate; the solvency invariant as a stateful suite; the open measurements closed in code (ETH claim gas, batch cap, page size); a rehearsed runbook for a same-address deploy through the keyless proxy, predicting DNZN's first drop offline | **done 2026-12-09** — t01 through t06 merged, t05 retired without a third run; the close-out reviewed and mutated the final `src/` at `09a654c` (15 contract findings, all Low; tag `audit-2026-12-09`) and rehearsed `RUNBOOK.md` on it, criteria 1–8 re-run ([MILESTONE.md](milestones/m03/MILESTONE.md) § Re-run at close-out); #86 and #66 carried → M04 |
| [M04 — Testnets](milestones/m04/MILESTONE.md) | The runbook executed on Sepolia and Base Sepolia at one address, the dapp read through a 5219 gateway, an ERC-20 test drop claimed from a stranger's wallet, a multisig vault listed as a recipient and claiming through a multisig proposal (the Ops vault on Sepolia; noted by Denizen 2026-12-06), Denizen accepts from a browser wallet | **done 2026-12-12** — both testnets deployed 2026-12-11 ([RUNBOOK.md](../RUNBOOK.md) § Record), accepted from wallets and signed off by Denizen 2026-12-12; criteria 1–11 re-run in m04-t01, #128 ([MILESTONE.md](milestones/m04/MILESTONE.md) § Re-run at close-out); #116 and #129 carried → M05 |
| [M05 — Mainnet](milestones/m05/MILESTONE.md) | The runbook on Ethereum, Base, Arbitrum and OP Mainnet at one address, MegaETH and Robinhood Chain as a stretch row; the first user live — a token distribution or State-holder drop owned by the Ops multisig; Runner's reward-sink integration as the second user once Runner ships | **done 2026-12-13** — Base and Ethereum only (decision 56), the example drop live and claimed on both, public at `v1.0` (decision 63), accepted and signed off by Denizen ([MILESTONE.md](milestones/m05/MILESTONE.md) § Phases, Phase 5); #116, #129, #132 and #138 carried (decision 64) |
| M06 — Merkle bulk path | Optional, after mainnet, as the overview § 6 gates it: a second allocation source (`root`, `rootTotal`, `claim(amount, proof)`), additive to the table ABI, only if proof verification fits the html budget. Decided after v1 ships, not before | not started |

`MILESTONE.md` files for M02–M06 are written as each becomes next, from the shape M01 sets; M01's is
written now because it is what the engineer starts from.

## Order

Strictly sequential, and M01 is first because it is the only immutable thing on the list. Everything
in M02 reads the `snapshot()` struct, so the struct must be final before a line of UI is wired. That is
why decisions 1–4 below are asked before M01 starts, not before M05 ships. Decision 5 — the roster —
is `app/` only and is asked now so the design pass Denizen wants happens before M02 builds the page,
not after.

M03 follows M02 rather than M01 because the review covers `App`, the chunk upload and the paste editor's
copy of the contract's rules as well as `Drop`; reviewing before M02 means reviewing twice. **M02 ends
on Denizen, not on a check:** its last phase is a free-form pass over the dapp by him on anvil, closed
by a dated signoff, exactly as Rake M02 Phase 5 (`rake` decision 14, inherited as decision 15 here).
Nothing in M03 starts until that line is dated.

**One cross-project gate, on Runner.** Runner's queues are Drop's first operator, and Runner's
reward-sink task is Runner's to plan; M01–M04 need nothing from Runner. M05's second user waits for
Runner's mainnet, and does not block Drop's. Rake's held-funds integration (a beneficiary that cannot
receive a push credited to a drop instead of locked) is a Rake change for Rake's next version, noted in
§ Not on the roadmap and nowhere else here.

**Rake is ported, not forked.** The repo starts from the shared `onchain-dapp` fragment layered with
the shared design system, and the scaffold PR carried from `rake` at `7681d35` what is reusable as it stands:
`src/App.sol` and its 27 tests (the widget as a second document, the EIP-7702 pointer check —
`rake` `SECURITY.md` F11), `scripts/forge/DeployApp.s.sol` (`OWNER` required, F3; placed through the
deterministic deployer), `app/src/eth.js` whole, `tools/chain-doc.mjs`, and the make targets that
follow. M01 takes Rake's factory, clone, salt and `snapshot()` tests from its `m01-t01`–`t03`; M02
takes the codec fixtures (`tools/abi-vectors.sh`, `test/abi.test.mjs`), the `model.js` pattern, the
`tx()`/`ext()`/`wctl`/`sctl`/`nameSweep`/`revertMessage`/`holdToFire` idiom, `widget.js` with its
build gate, and the mockup's `drop.css` and views; M03 takes the review method, `PushGas.t.sol`'s
wallet fixtures, the Slither gate and the runbook. Each at a named Rake commit, said in the handoff.
Rejected: cloning the Rake repository and deleting `Distribution` — it drags five milestones of
Rake-specific docs, decisions and gas rows into a project whose history should start at its own spec.

## Decisions

Open before M01, each a `decision` issue assigned to the Product Owner in the five-line form. Each
touches the `snapshot()` struct or the external ABI, which cannot change after M02 starts without
paying for M02 again; the fifth is the design pass. The default on each proceeds if the issue is
unanswered when `m01-t01`'s plan is written.

1. **Entry accounting.** [#1](https://github.com/dnznlabs/drop/issues/1). Cumulative
   `allocated`/`claimed` per address, or the overview's one-shot `amount`/`claimedAt`/`revoked`.
   Recommended and default: cumulative — the overview's own `credit` and Runner story need it, and it
   removes the revoked-row contradiction and the `uint96` ceiling. **Ruled by Denizen on 2026-11-11
   over Telegram: option 2, cumulative.** Per address `uint128 allocated`, `uint128 claimed` in one
   slot plus the enumerable set; `claim()` pays `allocated − claimed`; `credit` adds to `allocated`
   with the funds attached; `revoke` sets `allocated = claimed`, so a claimed amount is never taken
   back; rows never leave the set. Supersedes overview § 5's one-shot `amount`/`claimedAt`/`revoked`.
2. **Ownership transfer.** [#2](https://github.com/dnznlabs/drop/issues/2). Immediate (overview § 5)
   or two-step (`rake` 21, `runner` 4). Recommended and default: two-step. **Proceeded on the default (two-step) 2026-11-12, when the `m01-t01` plan merged (#8); built so in #11. Issue #2 closed 2026-11-15 as proceeded; a contrary ruling reopens it, cost one function and one test.**
3. **`claim()` after the deadline.** [#3](https://github.com/dnznlabs/drop/issues/3). Claims stay open
   until the owner sweeps (overview's lean), or `Expired()`. Recommended and default: stay open;
   the deadline is immutable from create. ~~Proceeded on the default (claims stay open; the deadline
   unlocks `sweep`) 2026-11-12, when the `m01-t01` plan merged (#8); built so in #11. Issue #3 closed
   2026-11-15 as proceeded.~~ **Superseded. Ruled by Denizen on 2026-11-15, 15:45 CST, over Telegram:
   "I think the drop owner should have the option to decide between strict deadline (no claims can
   happen after the deadline), or not strict (claims can happen after the deadline until the owner
   sweeps). default to not-strict".** Neither option as the issue posed them: the owner chooses at
   `create`, and the default is the proceeded behaviour. Shape (the architect's, inside the ruling):
   `bool strict` set once in `init`/`create` with no setter, refused with `deadline == 0`; on a strict
   drop with `block.timestamp > deadline` (`sweep`'s comparison), `claim`, `claimFor`, `credit`, `add`
   and `set` revert `Expired()`, while `revoke`, `sweep`, `freeze`, `setOperator` and ownership stay
   open; `Snapshot` gains `strict` after `frozen`, so M01 criterion 3's list is amended once, before
   M02. Built in `m01-t03` step 2 ([plan](milestones/m01/tasks/m01-t03/TASK.md)); the cost, measured
   on the stub, is about 2,176 gas per `claim` on a not-strict drop (one cold `SLOAD` of the flag) and
   226 bytes of implementation. Reopened and closed by the PR that carries this record.
4. **Credited funds under the owner's powers.** [#4](https://github.com/dnznlabs/drop/issues/4). The
   owner stays sovereign (overview § 5) and the Runner trust condition is written down on both sides;
   the Runner-side fallback is carried to Runner. Recommended and default: that. **Proceeded on the default (credited funds sit under the owner's ordinary powers) 2026-11-12, when the `m01-t01` plan merged (#8); built so in #11. Issue #4 closed 2026-11-15 as proceeded; the Runner-side note is carried to Runner's roadmap when its reward-sink task is scoped.**
5. **The roster.** [#5](https://github.com/dnznlabs/drop/issues/5), labelled `design`. The brief's
   grid of boxes on the landing and the drop page is replaced; three variants are rendered in
   `docs/design/roster-variants/`. Recommended and default: one solvency bar (funded ⊃ allocated ⊃
   claimed), the mark following it. Deadline is M02's first dapp task. **Ruled by Denizen on
   2026-11-15 (GitHub, #5 comment 15:50 CST): "Option 2 - but the 'solvency bar' should be 1.5x or 2x
   the height so it is a bit more prominent." Applied by M02 criterion 6 and m02-t01; the height inside
   that range is his to pick at M02's bar-height check. Issue #5 closed 2026-11-15.** *Picked at the signoff, 2026-12-06:* "the bar is great, no need to change" — `--bar-h` 32px stands. *Superseded in
   part, 2026-11-16:* "the mark following it" above — ruled by Denizen 2026-11-16 in #37, commit
   `9327d85` ("the lockup and favicon keep the nine cells, the bar stays on the drop itself"): the mark
   stays the 3×3 cells in `app/src/layout.html` and the favicon, and the solvency bar stands as ruled.
   The three-stacked-bars mark m02-t01 built at `ae37a6b` was reverted in that commit; M02 criterion 6
   and the t01 plan carry the same note.

Inherited from Rake and Runner, or adopted from the overview, recorded here so nothing is re-ruled;
approving this roadmap is the ruling on each.

6. **Names.** `Drop` is the project and the repo; `Drop` and `DropFactory` are the contracts, in
   `src/Drop.sol`. The lineage names the type, not the project (`rake` decision 3), and here the two
   coincide: a drop is the type. The overview § 6's nine alternatives are closed by Denizen creating
   `dnznlabs/drop` as `DNZN // DROP` on 2026-11-10; `drop.wei` is checked in M05, not before.
7. **Table, not Merkle, in v1.** Overview § 5, verbatim. Cost per entry is measured in M01 and
   documented per chain; Drop is for small, living lists. The Merkle bulk path is M06, gated as § 6
   gates it.
8. **No fee anywhere.** No claim fee (overview § 3, a security property), and no factory fee on
   `create`: the overview defers to "Rake's precedent" and Rake has none (`rake` decision 1, `runner`
   decision 2). `#/docs` carries Rake's § Economics in shape: free software, MIT, a "support" form that
   sends plain ETH to the drop the app features, nothing pre-filled, worded "support" and never "tip".
9. **`claim()` carries nothing, and the widget never sends a transaction.** Overview § 5. `claimFor(address)`
   is the one sponsorship path and still pays the listed address; since decision 27, only the owner
   may send it. The claim page is the contract's
   own; a factory that mints claim pages is a phishing kit the moment a claim can take money.
10. **No timelock on owner actions; `freeze` is the trust signal.** Overview § 3 and § 5. A revoke
    delay notifies the address being revoked. Reopened only by a concrete attack.
11. **Sender-bound salts only; open salts are refused.** `rake` decision 10, verbatim, with its
    operating rule: one creator EOA calls `create` on every chain with the same salt and passes the
    real owner as a parameter.
12. **The factory is placed through Arachnid's keyless deterministic-deployment proxy**
    (`0x4e59b44847b379578588920cA78FbF26c0B4956C`); the Safe singleton factory is the fallback.
    `rake` decision 33. Supersedes overview § 10's "via SafeSummoner", which Rake superseded on
    2026-10-30. The brainstorming folder stays frozen.
13. **DNZN's drop is created by the org-wide DNZN Creator key.** `rake` decision 32. The owner passed
    to `create` is the Ops multisig.
14. **The primitive is not upgradeable; `App` is, until `lock()`, and `lock()` is not called at
    launch.** `rake` decision 5 and its § Not on the roadmap entry.
15. **A free-form UI/UX pass driven by Denizen closes M02.** `rake` decision 14, same shape: he
    executes it himself, anything is fair game priced per item, closed by a dated signoff.
16. **The M03 review is the shared `forge-audit` two-model method; a paid review is an M05 go/no-go
    input, not a gate.** `rake` decision 20.
17. **Name display priority is ENS → WNS → GNS, winner alone.** `rake` decision 13; the design brief
    § 7 already agrees. Mainnet and Sepolia only.
18. **`#/docs` is written for owners and recipients; the contract reference is `docs/REFERENCE.md`.**
    Design brief § 4.7 and `rake` decision 17; `test/docs.test.mjs` pins the struct block against
    `src/`. **Who writes the final text — ruled by Denizen on 2026-11-16 ([#26](https://github.com/dnznlabs/drop/issues/26), GitHub, 08:15 CST): "Option 1."** The engineer drafts the page in M02; Denizen rewrites it in his own register in the signoff phase, with criterion 8's checks re-run and criterion 10 re-chunked. Rejected: engineer-final text (saves the rewrite; Rake's was rewritten anyway). *Amended by Denizen on 2026-12-06, in session, at the signoff:* "docs are fine - no need to rewrite anything." The engineer's draft stands as the final text and M02 criterion 12 is dated on it.
19. **The widget is read-only and is served by `App` as a second on-chain document.** Design brief
    § 4.8 and `rake` decision 12; the build gates it at 10,240 bytes; `lock()` covers both and requires
    only the dapp.
20. **Revert reasons are sentences.** Every custom error the page can provoke maps to one line
    (overview § 5); the paste editor's refusals and `tx()`'s preflight share the table.
21. **ETH claims forward all remaining gas through `call`, never `transfer`.** Overview § 5 and § 6's
    lean, the same answer Runner's `m01-t01` plan takes; a recipient that cannot receive gets
    `PayFailed` and its entry stays claimable. M03 measures it against real wallet bytecode
    (`rake` `PushGas.t.sol`) before anything is capped.
22. **`credit` for an ERC-20 drop is `transferFrom(operator, drop, amount)`.** Overview § 6, resolved
    by `runner` decision 1: Runner's rewards are paid from a vault that can hold an allowance, so a
    contract operator approves once at setup. ETH `credit{value}` is the v1 case either way.
23. **Nothing is additive except `credit`.** Overview § 5: `add` refuses an existing address, `set`
    overwrites explicitly, a pasted line twice is refused. Under decision 1's default this is the rule
    for `allocated`; `credit` adds because the funds arrive with it.

Ruled by Denizen on 2026-11-11 over Telegram, for rake, runner and drop alike, as an org
convention.

24. **Alpha marker: `0.1alpha`, the tag line, the Disclaimer; removed by a test.** "Alpha" is a
    marker, not a version in the contract: `App.version` is a constructor argument that feeds `App`'s
    CREATE2 address and stays `v0.1`. The marker lives in the page's version string (`0.1alpha`, one
    source, read from `App.version` plus the marker rather than hardcoded in `build.mjs` as Rake's
    was), the README's Release Info table, and a Disclaimer section first in `#/docs`, saying: alpha;
    reviewed by the two-model method and Slither, not audited; no warranty; and that the contracts are
    immutable, so a found bug is not patched, it is a new address. The tag line "alpha software is
    alpha, act accordingly." sits in the dapp header and on the landing, every view, linking to that
    section; the widget carries the word `alpha` and no link. An M02 criterion; the README carries it
    from now. Removal: 90 days after M05 closes with no `bug` issue filed and no accepted security
    finding, the marks come off in one PR — a chunk re-upload and a README edit, no redeploy — one
    more reason `lock()` is not called at launch. Rejected: the marker in `App.version` (a new `App`
    address, and removal becomes a redeploy); a README-only disclaimer (the dapp is the surface a user
    reaches without ever seeing the repo).

Ruled by Denizen on 2026-11-11 over Telegram, with `runner` decision 19.

25. **The operator interface Runner credits is `credit(address to, uint256 amount) payable`, and it
    is fixed now.** `runner` decision 19 reserves a per-queue `sink` whose `execute` calls exactly
    that on the drop with the ETH reward attached; Drop builds the function to that signature and
    does not change it without a `runner` decision. ETH is the v1 case (decision 22 covers the
    ERC-20 operator path); a drop is one purpose at one address, so a queue's sink names the drop and
    nothing else — no bucket, season or memo argument. Provenance is the event join: the drop's
    `Credited(operator, to, amount)` and the queue's `Executed(id, runner, …)` share a transaction.
    Rejected: a `bytes32 memo` on `credit`, emitted not stored (cheap, but a second ABI surface for
    a question the join already answers; reopenable from the dapp side).

26. **The `receive()` token guard stays: a token drop refuses ETH, and a cold bare `.transfer()` into
    any drop is the caller's problem.** [#16](https://github.com/dnznlabs/drop/issues/16). Ruled by
    Denizen on 2026-11-15 (GitHub, #16 comments 10:31 and 16:08 CST): "Option 1, drop#11 was merged
    as-is." and "Option 1 as recommended." As built in #11; closes m01-t01's open question 6 (dropping
    `emit Seeded` buys nothing, measured by the engineer). M02's seeding copy says so
    ([#13](https://github.com/dnznlabs/drop/issues/13)). Rejected: dropping the guard so an ETH drop
    fits a cold `.transfer()` — a token drop would then hold ETH nothing can sweep before its deadline.
27. **Only the owner may `claimFor`.** Amends decision 9. Ruled by Denizen on 2026-12-05, in session:
    "you shouldn't be able to pay gas and claim for someone else. only the recipient can claim their
    claim", then "maybe the owner/operator can 'claimFor' then so there is some recourse, but not
    everyone? it would be by request not by any rando". A recipient decides when they are paid; the
    owner's push is the recourse for one who asks, or who cannot send `claim()` themselves. It still
    pays the listed address and stays open on a frozen drop. Rejected: anyone (a stranger chooses a
    recipient's timing); operators as well (an operator "may credit, nothing else", and Runner's
    queues need no more); removing `claimFor` (an address that cannot send its own transaction would
    be stranded until revoked). **A renounced drop has no push path** (ruled 2026-12-06 on the
    review of #54, "option 1"): with no owner nobody can `claimFor` or `revoke`, so a recipient
    that cannot send `claim()` itself is stranded for good, as `sweep` and `revoke` already end at
    a renounce. The code stands, and the page's renounce copy says so. Rejected: opening
    `claimFor` to anyone once there is no owner (a branch and an asymmetry for a gesture that is
    meant to be final).
28. **`add`, `set` and `revoke` all take lists; there is no single form.** Ruled by Denizen on
    2026-12-06, in session, on #51: "option 1 yeah". `set(address[],uint256[])` replaces
    `set(address,uint256)`, so an owner or a script changes many rows in one transaction, with one
    balance read per batch as `add` has. Each amount still replaces the row's (decision 23: nothing
    is additive except `credit`). A list of one is the single case. **An address named twice is
    where the three verbs differ:** `add` refuses it (`AlreadyListed`, the first pass lists it),
    `revoke` refuses it (`NothingToClaim`, the first pass empties it), and `set` accepts it, the
    later amount standing. That is deliberate: detecting a repeat costs a scan of the batch, and
    the last write winning is the only sensible rule for a verb whose job is to overwrite. `set`
    still refuses a zero amount, so `revoke` remains the only way to take an entry back. Rejected: a single and a list
    form of each verb (six functions that must refuse identically, for the sake of typing a call
    by hand); an additive owner path (reading a row before setting it is one call).

29. **The drop keeps a running claimed total, and `snapshot()` returns it.** Ruled by Denizen on
    2026-12-06, in session, on #50: option 1, packed. `totalClaimed` is a `uint128` sharing
    `unclaimed`'s slot (now also `uint128`), `_claim` adds to it, and `Snapshot` gains `claimed`
    directly after `unclaimed`, so funded, claimed and the solvency bar are exact at any table size
    from one read. The cost is 281 gas a claim and 12 an `add` entry (`docs/REFERENCE.md` § Gas).
    This changes the `Snapshot` struct that M01 criterion 3 fixed; nothing is deployed, so it is an
    amendment, not a migration. `totalClaimed` wraps rather than refuse a claim past 2^128 base
    units; an `add`, `set` or `credit` that would take `unclaimed` past 2^128 − 1 reverts.
    Rejected: the dapp paging the whole table and summing (a call per 50 rows on every load), and
    labelling the first page's sums (wrong past 50 rows). Not covered: the *count* of recipients
    claimed and revoked is still read off the page and says so.

30. **The page names its build commit, not a version.** Amends decision 24. Ruled by Denizen on
    2026-12-06, in session: "drop the v1 alpha version and just have the git hash of the deployment
    … the app is what will change and I want to see the hash to know what the active deployment is
    (and link to that hash in github). contracts will be immutable so v1 alpha doesn't buy us much
    in the app side." The footer and the docs eyebrow show the short hash of the commit the bundle
    was built from, linked to that tree on GitHub, as `state-collection` does; `app/commit.mjs`
    (state-collection's, at `9238a84`) refuses to name `HEAD` for a tree that is not `HEAD`, except
    for a dev bundle or a dev chain. The page no longer reads `App.version()` and the string
    `0.1alpha` leaves it. What stays from decision 24: the tag line under the nav, the Disclaimer
    first in `#/docs`, and the removal rule for both. Contract versions are the contracts' own: a
    later factory version is a new factory, and the page may come to serve more than one. **The
    contracts are version 1.0** (the same day: "all the contract versions should be 1.0"):
    `App.version` is `v1.0`, set as `APP_VERSION` in `mk/10-forge.mk`, replacing decision 24's
    `v0.1`; nothing is deployed, so no address of record moves. `Drop` and `DropFactory` carried no
    version of their own until decision 31, the same day, gave both a `version()`.

31. **`Drop` and `DropFactory` answer `version()`, and it is `v1.0`.** Amends decision 30. Ruled by Denizen on
    2026-12-06, in session: "yes add the 1.0 versions". A pure `version()` on both, the name
    `App.version()` already has, so one call asks any of the three contracts. A clone answers what
    its implementation does. The reason is decision 30's: the page may come to serve more than one
    factory version, and asking a drop is better than a table of factory addresses. It is a new
    function on the fixed surface of M01 criterion 3, added while nothing is deployed; no existing
    selector, struct or event changes, and `add`'s measured gas does not move. A later version is a
    new factory with a new string, never an edit to a deployed one.

32. **The widget has a full and a compact form, always links to its drop, and carries no alpha
    mark.** Amends decision 24. Ruled by Denizen on 2026-12-06, in session: "with rake we have two
    versions, regular and compact … i honestly thought the feature as we have it on the main page
    WAS the regular widget … the one you built here, compact. side by side like in rake", "the one
    you built doesn't have a link to the drop?", "drop the "alpha" from it". The default sheet is
    the landing's featured block — the tall bar and its four figures, claimed, unclaimed, surplus
    and funded; `data-variant="compact"` is the name, a thin bar and one line of totals. `#/docs`
    shows both side by side. Both draw *view the drop →* to the copy of the dapp that served the
    script, or to `data-link`'s. The page keeps its alpha marks; the widget, which a host's visitors
    see, has none.
33. **The widget's budget may grow a chunk at a time.** Amends M02 criterion 7. Ruled by Denizen on
    2026-12-06, in session, when the full form left 314 bytes under 10,240: "size is fine - if we
    have to go up another chunk it is what it is". `WIDGET_MAX` stays the gate every build checks;
    a widget that needs more raises it in the same change, by a ruling, never to make a build pass.

Ruled by Denizen on 2026-12-06, in session, on M03's plan ([#70](https://github.com/dnznlabs/drop/pull/70)).

34. **Nothing changes in the primitive before the review.** M03's D6: "i don't know of anything
    that we need to change in contracts". `src/` goes to the review as it stands at M02's signoff;
    a change after it is a finding's, ruled on its own.
35. **The mutation campaign runs in M03, before the review.** M03's D5: "now". A surviving mutant
    is a missing test found while a byte of `src/Drop.sol` is still free. Rejected: M04, as Rake
    ran its, where a survivor that proves to be a bug costs a new factory at a new address.
36. **The review reads the contracts, the two deploy scripts and the page.** M03's D1, taken by
    default on 2026-12-06 when m03-t01 was planned: `src/Drop.sol`, `src/App.sol`,
    `scripts/forge/Deploy.s.sol` and `DeployApp.s.sol` for the two legs; `app/src/model.js`,
    `index.html` and `widget.js` for the front-end pass. Not `Chunks.s.sol` or `Seed.s.sol`, which
    are owner-run and never shipped (`rake` decision 29).
    *Amended 2026-12-08 — the front-end half reads the whole shipped bundle.* Ruled by Denizen in
    Telegram, choosing to review the whole bundle, on the architect's recommendation
    ([#74](https://github.com/dnznlabs/drop/issues/74), raised while planning m03-t04). **The
    front-end pass reads every file the build writes into the shipped document, and every module
    the build imports** — the rule, not the list, because a list goes stale the next time a file
    lands in `app/src/`. Measured at `0469730`: `app/src/index.html` carries seven
    `/*@inline <f>@*/` directives and `app/build.mjs` replaces each with that file's bytes, so the
    uploaded document contains `theme.css`, `drop.css`, `layout.html`, `eth.js`, `model.js`,
    `wallet.js` and `widget.js` inside `index.html`; `build.mjs` imports `./src/eth.js` and
    `./inline-scripts.mjs` and substitutes `__CHAIN_ID__`, `__APP__`, `__DROPFACTORY__`,
    `__FEATURED_SALT__`, `__DROPFACTORY_BLOCK__`, `__COMMIT__` and `__WIDGET_SRI__`. The list the
    rule yields today, and what `audits/SCOPE.frontend` holds, is those eight: `index.html`,
    `layout.html`, `model.js`, `eth.js`, `wallet.js`, `widget.js`, `build.mjs`,
    `inline-scripts.mjs`. The decisive file is **`app/src/wallet.js`**, which reads `info.rdns` and
    `info.name` off `eip6963:announceProvider` events any extension on the page can fire and
    asserts in its own comments that a wallet's name is only ever handed on as text — a claim about
    escaping that the three-file list left unread. **An exclusion needs a stated reason and is
    closed under the same rule**, so a file leaves scope only while the reason holds: `theme.css`
    and `drop.css` are inlined verbatim with no script and no `__TOKEN__` (measured 0 for both, and
    in scope the moment either gains one); `host.html` is built but never uploaded; `commit.mjs`
    prints the footer commit (decision 30) and writes no bytes into the bundle; nothing under
    `tools/` is imported by `app/build.mjs` — unlike `rake`, whose build did. The Solidity half of
    this decision is unchanged. Rejected: leaving the three-file list, which would review the
    injection point without the files injected into it, against the method's own first rule for
    that pass, and `rake`'s `audits/SCOPE.frontend` includes `build.mjs`, `eth.js`, `layout.html`
    and `inline-scripts.mjs` for exactly that reason. **The page is uploaded to a contract and
    served to anyone, with no patch and no cache to purge, which is why the asymmetry decided it.**
37. **An ETH claim keeps no gas cap.** M03's D2, taken by default on 2026-12-06 when m03-t01 was
    planned; decision 21 stands. m03-t01 records what a Safe and a vault clone need in
    `SECURITY.md`. A figure that argues for a cap is a finding and is ruled on its own.
38. **`FACTORY_SALT` and `APP_SALT` are mined for a vanity prefix: `0x00d7…` for `DropFactory`,
    `0x00a3…` for `App`.** M03's D3, ruled by Denizen on 2026-12-07 in Telegram: he is not much
    concerned about vanity, wants what `rake` did, and accepted the architect's proposed pair.
    `rake` decision 37 is the method — `cast create2 --starts-with <hex>` against the final
    init-code hash, `0x00` plus four hex digits, the family the vaults use (`0x00b6…` treasury,
    `0x00c0…` ops). **The prefixes are Drop's own and deliberately not Rake's.** Rake's live
    mainnet pair is `0x00D19609f2349d4160D2BaBAf46b0Cd1eC6d7f8E` and
    `0x00a9F390A6010d045e0d34856048DdD6910d25BA`; reusing `00d1` and `00a9` would give two
    different org contracts the same truncated form every wallet and explorer shows, and in `App`'s
    case two contracts with the same name. That fallback, which this milestone's D3 row originally
    carried, is withdrawn. A mined salt is tied to one bytecode, so both are mined once in m03-t06
    after `src/` is final and before M04's first broadcast; any later `src/` byte mines again, which
    decision 14 makes a new factory anyway. Rake measured the mining at **2.4 ms per salt**, so cost
    is not a consideration. Rejected: zero salts, which gain nothing and leave the house style.
39. **The DNZN Ops vault owns `App`.** The precondition D3 did not name, surfaced by the architect
    on 2026-12-07 and ruled by Denizen the same day in Telegram. The vault is
    `0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790`, `rake`'s and `state-collection`'s owner, measured
    on Ethereum that day at `threshold()` **2** of `ownerCount()` **4**. *His message named "the
    dnzn ops vault" and gave the last four digits `5199`, which belong to a different contract:*
    `0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199` is Rake's DNZN fund distribution, whose own
    `owner()` measured as the vault above on the same read. Both are 45-byte minimal proxies, so a
    code-length check cannot tell them apart. The name was taken over the digits, and **Denizen
    confirmed the vault address the same day**, so this row is settled rather than provisional.
    Why it matters beyond bookkeeping: `App`'s address depends on `OWNER` and `APP_VERSION` as well as `APP_SALT`
    (`scripts/forge/DeployApp.s.sol`; `rake` `RUNBOOK.md` § 1f), so the owner is inside the init
    code `APP_SALT` is mined against — the wrong address here is a wrong salt, a wrong `App`
    address, and after M04's first broadcast a one-way door. `APP_VERSION` is `v1.0` (decision 30).
    Decision 13 is untouched: it names the Ops multisig as the owner passed to `create`, which is a
    drop's owner, not `App`'s.
40. **DNZN's first drop takes salt `…0001`.** M03's D4, on its default on 2026-12-07, which is also
    the architect's recommendation and what Denizen's message of that day accepted. Nothing is
    mined: `DropFactory.create` requires `uint256(salt) >> 96 == uint160(msg.sender)`, so the top 20
    bytes are the org-wide DNZN Creator key by the code rather than by convention (decisions 11 and
    13), and the low 12 bytes are the whole choice. `rake` did the same — `DNZN_SALT=${CREATOR}` plus
    eleven zero bytes and a `01`, giving the unmined `0xB611Ff19…5199`. The asset, owner, deadline
    and `strict` are passed to `init` and do not enter the address, so the address is predictable in
    m03-t06 and those choices stay M05's. Re-asked in M04 without a default, as that milestone's
    plan requires. Rejected: grinding the 96 free bits for a vanity drop address — the factory
    carries the house prefix and a drop address is read from the page, not typed.
41. **`App` is constructed with the Ops vault as owner, and its document arrives in one proposal.**
    M03's D8 ([#76](https://github.com/dnznlabs/drop/issues/76)), ruled by Denizen on 2026-12-08, in
    session: "do what rake did". Amends decision 39 with the *when*. `OWNER` is the vault from the
    constructor, so no single key can ever change what `App` serves, and `App`'s address depends on
    the vault's address rather than on a deploying key that would then have to be kept for every
    later chain. Measured that day: the vault holds 45 bytes of code and answers `threshold()` 2 on
    all eight chains of the page's `NETWORKS`. The upload is not `rake`'s § 4a, which sends each
    chunk's bytes through the vault: in the same message he asked for `state-collection`'s later
    shape, where any funded key writes the chunks outside `App` and the vault signs one small call
    that points at them. Here that call is the vault's `batch` over `setChunks` and
    `setWidgetChunks`. Both setters already took pointers from calldata and refuse one that is
    not a chunk. `addChunk` and `addWidgetChunk` had no caller left
    and are removed (`d276d63`, "remove them if we don't need them"), which is where `src/App.sol`
    stops being `rake`'s file byte for byte. With them gone a chunk can only arrive by pointer, so
    both setters and `lock()` also refuse one that holds no bytes (`EmptyChunk`, `bbcc853`, as the
    template does): a page made of such chunks is empty and `lock()` would freeze it. `App`'s
    mutation rows in `SECURITY.md` are re-run for
    it. The tooling is `shared`'s `onchain-dapp` template's, ported in m03-t06. Rejected: an EOA as
    constructor owner with a transfer after the upload, which leaves a window in which one key can
    rewrite the page and a transfer that can be forgotten.
42. **The address family and its owner are final.** M04's D3, ruled by Denizen on 2026-12-10, in
    session: "d3 yes". Decisions 38, 39, 40 and 41 stand as mined and rehearsed: the prefixes
    `0x00d7…` and `0x00a3…`, the Ops vault as `App`'s owner with `v1.0`, and `…0001` for DNZN's
    drop. This is the re-asking decisions 38 and 40 required, and it is not the go line of M04's
    door 1, which is dated on its own before the factory's first broadcast.
43. **The three contracts' source may be published while the repository is private.** M04's D5,
    ruled by Denizen on 2026-12-10, in session: "d5 yes". `DropFactory`, `Drop` and `App` go to
    Etherscan and Sourcify on the testnets, public from then on under the licence in their headers;
    nothing else in the repository is published by it. Rejected: waiting for M05's going-public
    work, since the bytecode is public from the first broadcast and wallets decode calls through
    Sourcify.
44. **The gateway is `drop.dnzn.dev`, through `gw44`.** M04's D1, ruled by Denizen on 2026-12-10,
    in session: option (a). It is deployed from this repository by the workflow `rake` calls, and
    is the address `app/src/model.js` already compiles in as `GATEWAY_HOME`. The DNS record and the
    Pages settings were set the same day. Rejected: w3link alone, which answers 400 for Sepolia, and a
    throwaway hostname, which leaves the page's own chain links pointing at a host that does not
    exist.
45. **A visitor is promised the stated boundary, and the document carries a CSP.** M04's D2
    ([#88](https://github.com/dnznlabs/drop/issues/88)), ruled by Denizen on 2026-12-10, in session:
    option (b). The boundary is `rake` decision 53's in Drop's own words, with each upload's sha256
    published; the CSP (FE-15) is carried in the page's own bytes, written by `app/build.mjs`, so
    it moves nothing under `src/` and nothing in the gateway. `App`'s gzip bootstrap is in `src/`
    and cannot change in M04, so whether a policy in the inflated document takes effect through it
    is measured in a browser before it is claimed; if it does not fit without restructuring the
    bundle, the fallback is (a) with the reason recorded, as the plan's recommendation said.
    Rejected: no hosted gateway URLs, which leaves most visitors unable to open the page.
46. **The testnet drop is `DNZN // TESTNET DROP`, and the ERC-20 test uses a faucet token.** M04's
    D4, ruled by Denizen on 2026-12-10, in session: drop (a), token (a). Step 6 creates an ETH drop
    with no deadline, not strict, on both testnets; it binds nothing in M05. The token is a
    6-decimal faucet token already on Sepolia, its address read from the issuer on the day and
    recorded with the drop. Rejected: the rehearsal's placeholder name at DNZN's address on two
    public chains, and the repository's own mock, which is only as real as we made it.
47. **The engineer drives the scripted half of M04's wallet acceptance.** Ruled by Denizen on
    2026-12-11, in session: the engineer can run most of the acceptance scripted from her EOA, as
    on `rake`, stopping for what he has to do. Amends M04 criterion 9, which had every wallet row
    sent by him. The engineer sends the ERC-20 drop and its stranger's claim, every write control,
    and the first signature and the `executeQueued` of the vault's claim; Denizen sends the second
    signature, one desktop and one phone claim, and writes the signoff. *Corrected
    2026-12-11:* this record first called the task one named exception to the solo loop. `drop`
    had returned to the team loop at 16:00 CST that day, before this ruling, so the task is an
    ordinary engineer's task and no exception was needed; the architect read the loop from a
    record that had not caught up. Two of her rows and three setup sends go out with `cast`,
    named in criterion 9. Rejected: Denizen sending every row by hand, which spends his session on
    rows a script proves as well, and counting `cast send` rows, which prove the contract and not
    the page.

48. **A device row records its platform and its wallet, not their versions.** Ruled by Denizen on
    2026-12-12, in session, when the record for M04 criterion 9 had none. Amends criterion 9, which
    asked for the wallet and browser versions of each device run: the desktop and phone rows now name
    the platform and the wallet, as § Phases, Phase 4 does (m04-t01).
49. **The name check leaves M04 for M05.** Ruled by Denizen on 2026-12-12, in session. Amends M04
    criterion 9, which asked for a name resolved on Sepolia (decision 17). As measured that day, his
    names are on mainnet, the WNS registry has no code on Sepolia, `0x5e21…6aCD` holds no name, and
    the page reads names on the document's chain, so no Sepolia run could show one. The check moves
    to M05 criterion 7.

48 and 49 are taken by M04's close-out (m04-t01), so M05's rulings start at 50.

50. **M05 deploys to Ethereum, Base, Arbitrum, OP Mainnet and Robinhood Chain, Base first.** M05's
    D1 ([#120](https://github.com/dnznlabs/drop/issues/120)). Proceeded on its default, (b), on
    2026-12-12: the architect told Denizen in session at 13:56 CST that it would, and he did not
    object. Base goes first because it prices creation like Base Sepolia and has the lowest fees,
    so the first mainnet surprise is cheapest there. Rejected: MegaETH now, which prices a
    24,000-byte create at 248.8M gas and needs its own runbook reading; it goes to M06.
    *Narrowed to Base and Ethereum by decision 56.*
51. **The featured mainnet drop is `DNZN // DROP EXAMPLE`, paying ETH to the three team EOAs.**
    M05's D2 and D5 ([#121](https://github.com/dnznlabs/drop/issues/121),
    [#124](https://github.com/dnznlabs/drop/issues/124)). Ruled by Denizen on 2026-12-12: the
    featured drop is an ETH example for Denizen, Elanik
    (`0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`) and the architect
    (`0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529`), and it stays featured until a real first user
    replaces it. It is DNZN's `…0001` drop from step 6 on each chain: no deadline, not strict, owned
    by the Ops vault (decision 13), so its rows are added by a vault proposal. He settled the
    details at 14:08 CST the same day:
    - His row is `0x357836fFcB45307FA7ff2A574F505753c961902B`, his UAT wallet. It holds a `.wei`
      name, so his claim through it also serves as M05 criterion 7's name check. It is a vault
      owner, so it can't be criterion 6's claim from a non-owner.
    - Each row is Ξ0.001, so Ξ0.003 per chain and Ξ0.015 across decision 50's five chains, all
      funded by the vault.

    Rejected: a token
    distribution or a State-holder drop as the first user now, both of which wait for a real one.
52. **No paid review before the first mainnet broadcast. One is ordered before any drop not owned
    by DNZN holds funds.** M05's D3 ([#122](https://github.com/dnznlabs/drop/issues/122)), on
    decision 16. Proceeded on its default, (a) with (c) as the trigger, on 2026-12-12, as decision
    50 did. While the only drop is DNZN's own example, the exposure is DNZN's funds, and the alpha
    rule (decision 24) applies. Rejected: a review before Phase 2, which costs weeks and a new address
    family on every chain if it moves `src/`.
53. **`dnzn-deployer` writes the mainnet steps, the Creator key creates, and Denizen runs both.**
    M05's D4 ([#123](https://github.com/dnznlabs/drop/issues/123)). Ruled by Denizen on 2026-12-12:
    - `dnzn-deployer` (`0x9dD7…fdf1A`, the testnets' writer) signs steps 2 to 4.
    - Step 6's `create` stays with the Creator key `0x68e0…86eE`, since salts are bound to the
      sender (decisions 11, 13, 40).
    - He funds the writer and tops up the Creator key on each chain. 0.01 ETH per chain is an
      estimate.
    - **He runs every step that signs with either key himself.** The engineer prepares those runs,
      reads each step back against the chain, writes the record, does the Run B fixes and builds the
      vault proposals. The architect reviews. `drop` stays on the team loop. *Superseded by decision 55.*

    Rejected: a fresh writer key, which buys nothing the key split does not already give.
54. **The repository goes public only after the mainnet source and the example drop are
    verified.** M05's D6 ([#125](https://github.com/dnznlabs/drop/issues/125)). Ruled by Denizen on
    2026-12-12. Until then, the page's footer link to its commit answers 404 on mainnet, and the
    record says so. Going public is a one-way door with its own go line.
55. **`drop` runs solo from M05 onward: Denizen and his Claude Code session, with no roles loop.**
    Ruled by Denizen on 2026-12-12, in session. Amends decision 53's split and M05's "team loop":
    the session plans, builds, prepares each signing run, reads it back and writes the record, with
    no `TASK.md`/`HANDOFF.md` handoff or architect's first review; Denizen still signs with
    `dnzn-deployer` and the Creator key, rules and merges. The team stays involved outside the loop:
    Elanik and his UAT wallet sign as vault owners, and the architect's EOA
    `0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529` keeps its row and makes criterion 6's non-owner
    claim (decision 51).
56. **M05 deploys to Base and Ethereum only, Base first.** Ruled by Denizen on 2026-12-12, in session.
    Amends decision 50: Arbitrum One, OP Mainnet and Robinhood Chain wait until Base and Ethereum
    have run for a while, as on `rake`, and each is then its own Run A. "Each D1 chain" in M05's
    criteria reads as these two. The address family does not depend on the list, so a later chain
    lands at the same four addresses.
57. **One operator `credit` on Base mainnet, through a separate USDC drop.** Ruled by Denizen on
    2026-12-12 at 17:39 CST, in session. M05 sends one ERC-20 `credit` on Base, on a second drop
    that holds Base's native USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, 6 decimals),
    so that the `transferFrom` path (decision 22) runs once on a mainnet. It can't go on the
    example drop: that drop is ETH (decision 51), its asset is fixed at `create`, and `credit` on
    an ETH drop refuses a token. Three details, each the architect's recommendation, stand unless
    he overrides them in this PR:
    - **His UAT wallet `0x3578…902B` creates and owns the drop, through the served page.** It isn't
      DNZN's drop, so it needs neither the Creator key nor a fixed salt. As an EOA owner it sends
      `setOperator` directly rather than through a vault proposal, and it also exercises `create`
      from the page on a mainnet.
    - **The architect's EOA `0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529` is the operator.** It is
      not among the vault's owners, so the row proves the path for a non-owner. It approves the
      drop for 1 USDC and sends `credit`, both on his OK, as with any send from that wallet. He
      sends it 1 USDC; it holds 0.002 ETH on Base for gas, read 2026-12-12.
    - **The amount is 1 USDC**, credited to one row: his UAT wallet, which he then claims through
      the page.

    Rejected: a vault-owned drop, which turns one `setOperator` into a signing round for a test
    row. Also rejected: Elanik's EOA as the operator, which is a vault owner and so can't prove
    the non-owner path.
58. **The `dnzn.dev` mirror and the IPFS pin leave M05; they come after mainnet.** Ruled by Denizen
    on 2026-12-12, in session, as on `rake`, which shipped mainnet without them. Amends M05's plan:
    criterion 5 is served by `drop.dnzn.dev` alone, Phase 3 drops the mirror and the pin, and their
    one-way door goes with them. Each returns as later work with its own door.
59. **This repository goes public as itself, history and issues included, with its door shut.**
    Ruled by Denizen on 2026-12-13, in session, on the exposure review of that day (389 commits on
    every ref, 133 issues and pull requests, 107 comments, 52 reviews; no secret in any of them,
    with a planted control firing). Decision 54's go line still decides *when*. No row was ruled
    "cannot be public". Fixed forward, in the tree only: the names of repositories that are not
    public yet and the machine-local paths in `AGENTS.md`, `docs/ROADMAP.md` and the milestone
    records; `docs/brainstorming/` stays frozen, and `app/`, `src/` and `test/` are untouched for
    it. The review legs' transcripts move to history only, as `rake` decision 75: each rollup's
    § 1 Provenance names the commit to read its own at, and they are never edited. The 51
    branches besides `main` hold nothing `main` lacks (`git cherry`) and are deleted. Ruled fine as
    they stand: the author address on 26 web merges (with GitHub's private-email setting from now
    on), the signing identity, the record's mentions of where rulings were made, the co-author
    trailers, the commissioned reviews, the endpoint measurements in `RUNBOOK.md`, and the
    append-only `AUDIT.md` files and mutation logs, which keep their paths as evidence.
60. **Ethereum's example drop keeps its Ξ0.005 surplus.** Ruled by Denizen on 2026-12-13, in session.
    Amends criterion 6's "solvency figures equal the rows' total" for that chain: `unclaimed` equals
    the rows' Ξ0.003, and `balance` is Ξ0.008 because the UAT wallet sent Ξ0.005 before the rows were
    added (`RUNBOOK.md` § The example drop's rows). The surplus is backed, not owed, and the owner can
    `sweep` it later; a proposal to return it now would cost another timelock for no change in what a
    recipient can claim.
61. **The architect's claim is sent from his agent's tooling, not through the served page.** Ruled by
    Denizen on 2026-12-13, in session. Amends criterion 6's "claimed through the served page": the
    architect is an agent and has no browser wallet, so his `claim()` on the example drop is a
    `cast send` from his EOA, read back with `cast receipt` as before.
62. **Decision 57's USDC drop and operator `credit` leave M05, carried as #137.** Ruled by Denizen on
    2026-12-13, in session, so the repository goes public without waiting on USDC reaching two
    wallets. Criterion 6's sub-bullet is closed by #137, not by M05. Decision 54's go line is
    otherwise met: the mainnet source is verified and the example drop is live and claimed on both
    chains (`RUNBOOK.md` § The example drop's rows).
63. **The repository goes public before M05 closes, tagged `v1.0`.** Ruled by Denizen on 2026-12-13,
    in session, waiving `going-public` precondition 1 (the mainnet milestone closed). The deployed
    contracts and documents are final for this release, and what is left of M05 is acceptance and
    record: criterion 7's driver rows and signoff (his desktop and phone rows are verified, platform
    and wallet to be written in), #116, criterion 8's cold read and criterion 9's checks. Those
    finish in public. Frozen for going public on 2026-12-13; #136 closed to wait for the next dapp
    update.
64. **M05 closes with its last acceptance items carried.** Ruled by Denizen on 2026-12-13, in session
    ("its released ... carry anything forward and close out m05"). Amends criteria 7 to 9: #116 is
    carried unreproduced rather than reproduced or closed; criterion 8's cold read is #138, after
    #129 and #132 land; the three leave the `m05` label for `carried`, so criterion 9's list prints
    nothing. Every other criterion is met as `MILESTONE.md` § Phase 5 records.

## Findings carried forward

Measurements made during a task that amend the spec but are not rulings, each with a `carried` issue
labelled with the milestone that first acts on it. One still expected: the `snapshot(offset, limit)`
page size against RPC gas caps (M02 measures against anvil, M04 against a public endpoint).

1. **The per-entry cost of `add` is 69,031 gas, not the overview's ~22k.** Measured in m01-t03
   ([#25](https://github.com/dnznlabs/drop/pull/25)) at `b75fa43`, re-run at the M01 close-out on
   `c226c52`: `add` of 1 / 10 / 100 new entries costs 114,461 / 735,741 / 6,948,612 gas of execution
   through the clone (`snapshots/DropGasTest.json`, CI-checked), a marginal `(add_100 − add_10) / 90`
   of **69,031**, linear to within a gas across the range; a transaction listing `n` fresh entries
   is roughly `21,000 + 45,000 + 69,000 × n` plus calldata (derived, not measured). The overview § 5's
   "~22k per new entry, 200 recipients ≈ 5M gas" counted the three cold slots a row writes and not
   the rest of the call; 200 recipients is about 13.9M gas. Spec amended by `docs/REFERENCE.md` § Gas;
   M02 picks the batch cap per chain from it — carried as
   [#27](https://github.com/dnznlabs/drop/issues/27), labelled `m02`. One further figure from the
   same task, recorded with decision 3: `strict` costs a not-strict `claim` about 2,176 gas, the cold
   read of the flag.

2. **The widget mounts on a `<div>`.** Found in m02-t04, from Rake's widget at `a5ab262`. The
   design brief § 4.8 puts `data-drop` on the `<script>` tag. Drop takes Rake's form instead: one
   `<script>` with `integrity`, then a `<div data-drop>` per mount, so a page can show several drops
   under one pinned hash. The brief's attribute names are kept, with `data-for` and `data-variant`
   added; the link and the variants are decision 32's. No milestone acts on it; it is recorded
   because the brief is frozen and the two now differ.

## Not on the roadmap

- **A Merkle root in v1.** Decision 7. A root gives up per-address edits, contract-side enumeration
  and solvency, which are the product; it can be bolted on later as an additive source (M06), and a
  table cannot be bolted onto a root.
- **Vesting, streaming, partial claims, per-entry claim windows.** One amount per address, claimable
  at once. Overview § 3.
- **Multi-asset drops.** One drop, one asset, fixed at create. A second asset is a second drop.
- **A claim fee, a factory fee, a tip field.** Decision 8.
- **A timelock on owner actions.** Decision 10.
- **Fee-on-transfer and rebasing tokens.** They break the solvency assumption and are unsupported,
  not detected; documented in M03's `SECURITY.md`, as `rake` decision 23 ruled for its `reserved`.
- **Per-entry labels or notes.** Addresses and amounts are already public and permanent; notes would
  make a payroll table out of it. Overview § 5. `name` per drop stays.
- **CSV file import beyond paste.** Paste covers the sheet workflow (design brief § 9).
- **Cross-chain anything, an off-chain database or indexer.** Same address on many chains via
  CREATE2, each chain independent; activity is event logs loaded after the snapshot. The `for you`
  list in the dapp therefore finds a drop by its address, never by enumeration.
- **`App.lock()` at launch**, and **a branch protection rule on `main`** — not available on this
  plan; revisit at M05's go/no-go. Same rulings as Rake and Runner.
- **Rake's held-funds integration.** A Rake beneficiary that cannot receive a push credited to a
  drop instead of locked is a change to Rake (`release` → `credit`), for Rake's next factory version;
  it is recorded here so Drop's `credit` ABI is designed with a second contract operator in mind, and
  nowhere else.
- **Re-running Rake's or Runner's rulings.** Where a sibling's decision applies, it is inherited above
  with its number; the question is not asked twice.
