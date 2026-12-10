# M03 — Hardening and deploy readiness

Status: **planned 2026-12-06**, nothing started · solo mode, as M02 ended (ruled by Denizen on
2026-12-06, in session: "we are in solo mode - we can write the plan"): the architect's and the
engineer's work are both done in the Product Owner's session, and merging stays his

Everything that has to be true about the contracts before they touch a public network: the
measurements M01 and M02 left open closed in tests, the solvency invariant held by a stateful suite,
a two-model review of the code as it will ship with every finding dispositioned in `SECURITY.md`,
and a rehearsed runbook that puts `DropFactory`, its implementation, `App` and DNZN's first drop at
one address on every target chain. It comes after M02 because the review reads `App` and the page's
copy of the contract's rules as well as `Drop` (`ROADMAP.md` § Order), and M02's signoff is dated
2026-12-06. It comes before M04 because M04 executes the runbook, and a runbook that has not been
rehearsed is a list of guesses.

**The order is the point.** The review reads the code that ships and reads it once, so everything
that could move `src/` comes before it: the rulings (Phase 1), then the measurements and the
invariant suite (Phase 2), either of which may turn up a finding. A change to `src/` after the
review re-opens the review; a change to the `Snapshot` or `Entry` struct re-opens M02's pages as
well. This milestone is also the last point at which a byte of `src/Drop.sol` is free: the factory's
address is its init code, and M04 fixes it on Sepolia.

Rake's M03 is the template, and four things it had to build are already here: Slither is a gate
since #46 (`SECURITY.md` § Static analysis, seven rows); `App` carries the EIP-7702 chunk check
(`rake` `SECURITY.md` F11) because it was ported after that fix; `Deploy.s.sol` already places the
factory through the keyless proxy with `FACTORY_SALT`; and the batch cap is measured for all three
verbs (m02-t05). So this plan is six tasks, not Rake's ten, unless the review finds otherwise.

## Acceptance criteria

Every command runs from the repo root through `devbox run --`; versions are the ones `devbox.json`
pins (forge 1.7.1, solc 0.8.34). Measured against `main` at `f4b3c16` on 2026-12-06: `forge test` 79
passed across 5 suites; `devbox run -- node --test test/*.test.mjs` 264 passed on node v24.12.0,
the pin; `forge build --sizes` gives `Drop` 7,664
bytes of runtime, `DropFactory` 1,142 (init code 9,001) and `App` 7,155; `make slither` triages 7
results; `RUNBOOK.md`, `audits/`, `test/invariant/` and `test/fixtures/bytecode/` do not exist;
`README.md`'s `AUDIT` cell reads `none yet (M03)`; `foundry.toml` has no `[invariant]` block;
`gh issue list --label carried --label m03 --state open` prints #14 alone. So criteria 2, 3, 4, 6
and 7 fail today, 1 and 8 are open, and 5 is a regression gate. Re-run rather than quote.

1. **Nothing is open.** Every row of § Needs from the Product Owner is recorded in `ROADMAP.md`
   § Decisions, numbered on from 34, each saying whether it was ruled or taken by default and on
   what date. `gh issue list --label decision --state open` prints nothing: it prints nothing today
   too, since D1–D6 are asked in session, so this half only bites when Phase 2 or the review files a
   finding as a `decision` issue.
2. **The measurements are closed, in code.**
   - *ETH claim gas (decision 21).* A test deploys a Safe v1.4.1 and a multisig.software vault clone
     from their canonical runtime bytecode, codehash-asserted (`test/fixtures/bytecode/`, provenance
     beside them, from `rake`'s `tools/bytecode-fixtures.sh`), lists both as recipients of an ETH
     drop, and each receives through `claim()` sent by the wallet and through `claimFor` sent by
     the owner. Neither call reverts (`PayFailed` is an error, not an event) and each wallet's
     balance rises by its entry. The handoff and `SECURITY.md` record the gas each `receive`
     consumed. `_push` stays uncapped unless D2 rules otherwise.
   - *Page size.* `snapshot(0, 50)` on a drop of 50 listed rows, and on one of 1,000, is measured
     cold and recorded in `snapshots/DropGasTest.json`; `docs/REFERENCE.md` § Gas states both, the
     marginal cost of a row read, and the largest `limit` that fits a stated `eth_call` gas cap.
     The cap figure is confirmed against its source before it is written (geth's `--rpc.gascap`
     default is 50,000,000 from memory). `test/docs.test.mjs` ties the page's `PAGE` to that table.
   - *The batch cap* is m02-t05's and stands: `Model.batchCap(30000000)` answers 214, `'set'` 459,
     `'revoke'` 469. The per-chain figures are #66's, in M04.
3. **The solvency invariant is a stateful suite.** `forge test --match-path 'test/invariant/*'`
   passes, with one handler driving `add`, `set`, `revoke`, `claim`, `claimFor`, `credit`, seed,
   `sweep`, `setOperator`, `freeze`, the ownership pair and a clock warp, over an ETH drop and a
   token drop, strict and not. It holds at least: `unclaimed` equals the sum of what each listed row
   has left; the balance covers `unclaimed` until a sweep past the deadline; `claimed` equals the
   sum of every row's claimed part and never falls; `count` never falls and no listed address
   leaves the table; a frozen drop's rows change only by a claim (`credit` refuses a frozen drop); the owner changes
   only through `acceptOwnership` or a renounce; the reentrancy lock is never held at rest. The
   task plan fixes the list from `src/Drop.sol`, not from this sentence. The handoff shows the
   suite failing on one planted fault per property, and the handler's refusals counted per entry
   point. `testFuzz_solvencyAcrossInterleavings` stays. `foundry.toml` carries the `[invariant]`
   budget with the wall time measured, and CI's gas-snapshot row count still derives. **A mutation
   campaign has run over `src/` on that suite** (D5, decision 35): its logs are under
   `audits/mutation/<sha>/`, and every surviving mutant is either killed by a test added for it or
   listed in `SECURITY.md` § Mutation with the reason it is equivalent or accepted. `<sha>` is the
   review commit or an ancestor whose diff to it under `src/` is empty.
4. **A two-model review has read the final code and `SECURITY.md` dispositions all of it.**
   `make audit` is complete in the method's own sense (shared `forge-audit`, decision 16):
   `audits/<date>/AUDIT.md` exists, `SCOPE.sha256`'s `# reviewed commit` names the review commit
   and `BLIND.md` ties the blind tree to it file by file (amended 2026-12-09 on #87, ruled by
   Denizen: a blind run's provenance block names its throwaway tree's commit, which is in no clone),
   both leg directories are non-empty, and **the block's `sandbox` line names a bubblewrap version, not
   `none`**: a run with `SANDBOX=0` leaves the checkout and its known answer readable to the legs,
   and does not count. `audits/SCOPE` is D1's, every exclusion reasoned. The front-end pass
   is run by hand over D1's second list and its findings are dispositioned beside the contracts'.
   `SECURITY.md` gains, in Rake's shape (§ Mutation is m03-t03's): § Prior reviews (date, method, scope commit, result,
   called a two-model agent review and never an audit), § Threat model, one disposition row per
   finding, § Invariants the suite holds, § Known shapes, § What the review did not cover, and
   § The reviewed commit, which is the commit `main` carries at close-out or an ancestor whose diff
   to it under `src/` is empty. § Known shapes says at least: fee-on-transfer and rebasing tokens
   are unsupported and not detected (`ROADMAP.md` § Not on the roadmap); `claimed` wraps past 2^128
   (decision 29); a renounced drop has no push path (decision 27); `set` takes a repeated address
   and the last amount stands (decision 28); a cold bare `.transfer()` into a drop fails
   (decision 26); a token sent to `predict(salt)` before an ETH `create` is stranded
   (`DropFactory.create`'s NatSpec, point 1); a not-strict drop's owner may sweep unclaimed rows
   after the deadline. `make security-tests` exits 0. `README.md`'s `AUDIT` cell names the review.
5. **Slither stays a gate.** `make slither` exits 0 on the reviewed commit, and every line number in
   `SECURITY.md` § Static analysis is that commit's.
6. **The runbook is rehearsed, not written.** `RUNBOOK.md` at the repo root is one ordered list
   parameterised by network, from `rake`'s. On two anvils (`--chain-id 31337` and `31338`), with the
   keyless proxy's runtime code at `0x4e59b44847b379578588920cA78FbF26c0B4956C`, running it start to
   finish places `DropFactory` at the address the runbook predicts **offline** before any
   transaction, the same on both; `implementation()` answers the same address on both; `App` lands
   at its predicted address on both; and `predict(<DNZN_SALT>)` answers the same address on both,
   equal to the one `RUNBOOK.md` states as DNZN's first drop. `FACTORY_SALT` and `APP_SALT` are D3's,
   computed against the final init code (**corrected 2026-12-07**: this read D4's, which is the
   drop's salt; D3 is the mined pair). `APP_SALT` is computed against init code that contains
   `OWNER` and `APP_VERSION`, so it holds only for the owner it was mined for — see D3. `grep -c 'lock()' RUNBOOK.md` hits only under § Not in this
   runbook.
   *Rehearsed (m03-t06, at `f1669ed`, real salts and real `OWNER`):* `DropFactory`
   `0x00D7C420…CBBcbF8`, `implementation()` `0x26392381…E4A6ed7`, `App` `0x00a39330…c88e66af` and
   `predict(DNZN_SALT)` `0x0103fFA7…e22E1f24`, each predicted offline and equal on both chains;
   `RUNBOOK.md` § Rehearsed on anvil. `lock()` hits lines 25, 29 and 33, inside § Not in this runbook
   (23–35). The Phase 5 re-run on the final `main` is what closes it.
7. **The runbook says what the door requires.** Each is a non-empty grep on `RUNBOOK.md`: that the
   Creator key is unrecoverable and part of the address (decisions 11 and 13); a `cast code` check
   of `predict(salt)` on every chain before `create`; the EVM each chain must execute (`PUSH0`,
   `cancun`, and transient storage, which the reentrancy lock uses); the asset chosen before the address is funded;
   the commit rule for the bundle that ships (`app/commit.mjs`, decision 30); a table of the
   eight chains in the page's `NETWORKS` (1, 8453, 42161, 10, 11155111, 84532, and M05's stretch
   pair 4326 and 4663), each with the `cast code` command that checks the proxy and the 69 bytes
   it must answer; and what to do where the proxy is absent, which is to send its presigned
   keyless transaction before step 1, so a stretch chain keeps the shared address. The table
   names the check; **performing it against a public endpoint is M04's**, per chain, before the
   first deploy.
   *Written (m03-t06):* each clause's line in `RUNBOOK.md` is in the
   [handoff](tasks/m03-t06/HANDOFF.md#acceptance-criteria); the table has one row per `NETWORKS`
   entry, eight.
8. **Carried out and clean.** `gh issue list --label carried --label m03 --state open` prints
   nothing: #14 is closed by the task that splits `DropTest`, and anything the reviews carry is
   closed or relabelled with a one-line reason in § Carried issues. M02's criteria 10 and 11 are
   re-run on the final `main` and recorded here, with 11's `src/Drop.sol` clause read against this
   milestone's review commit. CI is green on the merge commit.

### Re-run at close-out, 2026-12-09

On `m03/close-out` over `main` `09a654c`, through `devbox run --`. `src/` at `09a654c` is final: the
review, the campaign and the rehearsal all read it, and nothing after it touches `src/`.

1. **Holds.** `gh issue list --label decision --state open` prints nothing.
2. **Holds.** `forge test`: 163 passed across 17 suites, `ClaimGasTest`, `DropPageGasTest` and
   `DropPageCapTest` among them, `FORGE_SNAPSHOT_CHECK=true`; node: 300 passed, the batch caps among
   them.
3. **Holds.** The invariant suite passes in that run. The close-out campaign ran on the reviewed
   commit: `audits/mutation/09a654c/`, 922 of 999 caught, 77 survivors, each with a row in
   `SECURITY.md` § Mutation; the six that needed one have a test (`DropCreditMutationTest`).
4. **Holds.** `make audit` blind at `09a654c`, bubblewrap 0.13.1, both legs non-empty, `09a654c`
   in `SCOPE.sha256`'s `# reviewed commit` and tied file by file in `BLIND.md`:
   [`audits/2026-12-09/AUDIT.md`](../../../audits/2026-12-09/AUDIT.md), 15 findings, all Low; the
   front-end pass beside it, 1 Critical (R-26, the gateway), 4 Medium, 14 Low and 8 nits. Every one
   has a row in `SECURITY.md` § Close-out — disposition; four front-end defects that move no funds
   are carried as #86 → M04, and R-26 with `FE-15`'s CSP as #88 → M04. Tag `audit-2026-12-09`;
   `make audit-check` passes; `make security-tests` exits 0; `README.md`'s cell names the review.
5. **Holds.** `make slither` exits 0 at `09a654c`; § Static analysis cites that commit's lines.
6. **Holds.** `FACTORY_SALT` re-mined against `09a654c`'s init code (`APP_HASH` did not move), and
   `RUNBOOK.md` walked on 31337 and 31338 at `3da56e0`: `DropFactory` `0x00d767F0…fC570C0`,
   `implementation()` `0x0B63F038…C35F5a1`, `App` `0x00a39330…c88e66af` and `predict(DNZN_SALT)`
   `0xbFc7060a…E7209E3`, each predicted offline and equal on both; `RUNBOOK.md` § Rehearsed on anvil.
   The addresses in criterion 6's *Rehearsed* line above are m03-t06's, before m03-t05's last fix.
7. **Holds.** The clauses it greps, in `RUNBOOK.md` §§ Not in this runbook, 1 and 2, are unchanged
   since m03-t06; each grep still hits.
8. **Holds.** `gh issue list --label carried --label m03 --state open` prints nothing. M02's
   criterion 10: after `make deploy` at `09a654c`, `make chain-doc` printed `inflated sha256` equal to
   `sha256sum app/dist/index.html`, three chunks; the byte counts follow the deployment the build
   read, not the commit, and are left out. Criterion 11: no `Warning (` or `warning[`, `forge fmt --check` silent, `forge lint` 0,
   `forge snapshot --check` exits 0, `git status --porcelain` empty, and
   `git diff --stat 09a654c -- src/Drop.sol` empty. CI on the merge commit is read when it lands.

## Out of scope

- Any public network, a funded key, an explorer key. Sepolia and Base Sepolia are **M04**, which
  executes this runbook; the mainnets are **M05**. The runbook *names* what they need.
- The batch caps and the page size against a public endpoint: **M04** (#66).
- A phone wallet over `https:`, name resolution exercised, the `web3://` gateway: **M04**.
- A paid external review: an M05 go/no-go input (decision 16).
- `App.lock()`. The runbook deploys `App` unlocked and says so.
- Any change under `app/` beyond what an accepted finding or an ABI change forces, and the claims
  in `#/docs` and `docs/REFERENCE.md` it makes false. The dapp is signed off.
- The Merkle path, vesting, multi-asset drops: `ROADMAP.md` § Not on the roadmap.

## Needs from the Product Owner

Asked in session, since the loop is solo. **Each default is a commitment**: it stands when the task
that needs it starts, and `ROADMAP.md` records it as taken by default. **D6 is first and gates
Phase 2**: it is the one row that can move a struct, and m03-t01 measures the page that reads them.
D1 and D2 stand on their defaults since m03-t01's plan (decisions 36 and 37). **D3 and D4 are ruled** (2026-12-07, in Telegram; decisions 38 and 40), together with the owner precondition D3 did not name (decision 39), so m03-t06 has everything it needs and its runbook may be drafted while Phase 3 runs. **D5 and D6 are ruled** (2026-12-06,
in session; `ROADMAP.md` decisions 34 and 35).

D3, D4 and D6 touch one-way doors, and a door's ruling ordinarily has no default. These three have
one because the door is *fixed* here and *closed* by M04's first broadcast: until then a different
prefix or salt costs a re-mine and a re-run of the rehearsal, and nothing else. M04's plan asks
D3 and D4 again, without a default, before anything is sent.

| # | Question | Options, with cost | Default |
|:--|:---------|:-------------------|:--------|
| **D1** | What does the review read? | (a) `src/Drop.sol`, `src/App.sol`, `scripts/forge/Deploy.s.sol`, `DeployApp.s.sol` for the two legs; `app/src/model.js`, `index.html` and `widget.js` for the front-end pass; not `Chunks.s.sol` or `Seed.s.sol`, which are owner-run and never shipped (`rake` decision 29). (b) contracts only: cheaper, and the roadmap's reason for M03 following M02 goes unmet. | (a), taken by default 2026-12-06 (decision 36). **The front-end half was amended 2026-12-08** on [#74](https://github.com/dnznlabs/drop/issues/74), ruled by Denizen: that pass reads **every file the build writes into the shipped document and every module the build imports**, which is eight files at `0469730` rather than three. The rule is the decision; the list is derived |
| **D2** | Does an ETH claim get a gas cap after the measurement? | (a) none, decision 21 as it stands: `claim()` is paid for by the recipient, and `claimFor` costs the owner one transaction if a recipient burns it. (b) a cap: a wallet that needs more can never be paid, the shape Rake had to add a pull path to undo. | (a), with the figures in `SECURITY.md` |
| **D3** | Are `FACTORY_SALT` and `APP_SALT` mined for a prefix? | (a) mined, as `rake` decision 37; the prefixes are his to name. Cost is not the issue — Rake measured **2.4 ms per salt**. **`APP_SALT` has a precondition this milestone had not named: `App`'s address depends on `OWNER` and `APP_VERSION` as well as the salt** (`DeployApp.s.sol`'s own comment; `rake` `RUNBOOK.md` § 1f), so a mined `APP_SALT` holds only for one owner. `APP_VERSION` is settled at `v1.0` (decision **30**, which replaced decision 24's `v0.1`; decision 31 is `Drop`'s and `DropFactory`'s own `version()`); who owns `App` was **not** ruled when this row was written — decision 13 names the Ops multisig as the owner passed to `create`, not as `App`'s owner. **Ruled 2026-12-07 as decision 39:** the Ops vault `0x00c0e887…3790`, confirmed by Denizen against its address, as on Rake and State-Collection. (b) zero: nothing to mine, addresses nobody recognises. | **Ruled (a) by Denizen, 2026-12-07:** mined as Rake did, with the architect's proposed pair — `0x00d7…` for `DropFactory`, `0x00a3…` for `App`. Decision 38; m03-t06. The "Rake's `00d1` and `00a9`" fallback this row first carried is **withdrawn**, since Rake's live pair already occupies both prefixes. **The owner half is decision 39**, ruled the same day. Re-asked in M04 |
| **D4** | DNZN's first drop: which salt? | The top 20 bytes are the org-wide Creator key (decision 13). The low 12 are his; `…0001` is proposed. The asset, owner, deadline and `strict` do not enter the address, so the address is predicted now and those are M05's. | **`…0001`, on the default and the architect's recommendation, 2026-12-07.** Decision 40; nothing is mined. Re-asked in M04 |
| **D5** | A mutation campaign before the address is fixed? | (a) M04, as Rake: hours of wall time, after testnets. (b) here, before the review: a surviving mutant is a missing test found while `src/` is still free. | **Ruled (b) by Denizen, 2026-12-06: "now".** Decision 35; m03-t03 |
| **D6** | Is there a change to the primitive he wants before the door? **Asked first; gates m03-t01.** | Anything: a rename, an event, a getter. Free today; a new factory at a new address after M04. | **Ruled none by Denizen, 2026-12-06: "i don't know of anything that we need to change in contracts".** Decision 34 |

Also his: merging one docs PR per task plan and one code PR per task, and the machine the review
runs on. The method asks for `claude` 2.1.268, `codex` 0.158.0 logged in, and `bwrap`; which of
them a host has differs by host (measured on two on 2026-12-06: one had `bwrap` 0.12.0 on `PATH`
and `codex` 0.157.1, the other `codex` 0.158.0 and no `bwrap`), so m03-t04 adds `bubblewrap` to
`devbox.json` and checks all three where it runs, before the first leg.

## Phases

In order. Phase 2's first two tasks are independent of each other; the mutation campaign runs on
the suite they leave. Phase 3 starts when `src/` is final.
The runbook can be drafted while Phase 3 runs, since it reads no finding, but its salts and its
rehearsal are against the code Phase 3 signs off. Task plans are written one ahead.

```mermaid
flowchart LR
  p1[Phase 1 rulings] --> t01[m03-t01 measurements]
  p1 --> t02[m03-t02 invariants]
  t01 --> t03[m03-t03 mutation]
  t03 --> t04[m03-t04 review]
  t02 --> t03
  t04 --> t05[m03-t05 fixes, if any]
  t05 --> t06[m03-t06 runbook]
  t05 --> p5[Phase 5 close-out]
```

### Phase 1 — Rulings

D6 first, then D1–D5. Nothing to build.

### Phase 2 — The code the review will read

No `src/` change is planned. A measurement or a broken invariant that argues for one is a finding,
filed as a `decision` issue and ruled before Phase 3 starts.

| Task | Goal | Status |
|:-----|:-----|:-------|
| m03-t01 | Criterion 2: the claim-gas test against a Safe and a vault clone, from `rake`'s `test/PushGas.t.sol` and bytecode fixtures at a named commit; `snapshot` page gas in `test/DropGas.t.sol` and `docs/REFERENCE.md` § Gas; `.gas-snapshot` regenerated | merged in #72 ([plan](tasks/m03-t01/TASK.md), [handoff](tasks/m03-t01/HANDOFF.md)) |
| m03-t02 | Criterion 3: `test/invariant/` in the shape of `rake`'s m04-t07 (`76eeba1`, `e35ae13`), `foundry.toml`'s budget, the planted-fault record; `DropTest` split so #14 closes | merged in #73 ([plan](tasks/m03-t02/TASK.md), [handoff](tasks/m03-t02/HANDOFF.md)) |
| m03-t03 | Criterion 3's last clause: `make mutate` from `rake`'s `mk/10-forge.mk` at a named commit, `slither-mutate` over `Drop`, `DropFactory` and `App`, with the second run its header says a shared file needs (`DropFactory` is declared after `Drop` in one file); every survivor killed by a new test or dispositioned in `SECURITY.md` § Mutation; logs under `audits/mutation/<sha>/` | built, in review ([plan](tasks/m03-t03/TASK.md), [handoff](tasks/m03-t03/HANDOFF.md)): 883 of 986 caught; 103 survivors, 35 killed by 17 tests, 68 equivalent. `App` re-run at `bbcc853` after decision 41 changed it: 186 of 214 caught, 28 survivors, all equivalent |

### Phase 3 — The review

| Task | Goal | Status |
|:-----|:-----|:-------|
| m03-t04 | Criteria 4 and 5: `bubblewrap` pinned in `devbox.json`; `add.sh forge-audit`, `audits/SCOPE` and `audits/KNOWN_ANSWER.md` (the § Known shapes list, which the legs are not told), `make audit` on the blinded tree, the front-end pass by hand, `SECURITY.md` in full, the README cell | built 2026-12-08 ([plan](tasks/m03-t04/TASK.md), [handoff](tasks/m03-t04/HANDOFF.md)): 9 contract findings, 2 accepted; 26 page findings, 17 accepted, all m03-t05's |
| m03-t05 | Each accepted finding fixed with a test that fails on the review commit, the docs sentences it makes false, then the second two-leg run on the result. **Retires on a clean review** | built 2026-12-09 ([handoff](tasks/m03-t05/HANDOFF.md)): every accepted finding fixed; the re-run at `787c39c` found two more, both fixed, so the review was not clean. **Retired** 2026-12-09 by the Product Owner without a third run |

### Phase 4 — The runbook

| Task | Goal | Status |
|:-----|:-----|:-------|
| m03-t06 | Criteria 6 and 7: `RUNBOOK.md` from `rake`'s at a named commit, cut to what Drop deploys; the salts mined against the final init-code hashes; the two-anvil rehearsal recorded under § Rehearsed on anvil; DNZN's first drop predicted | built 2026-12-08 ([plan](tasks/m03-t06/TASK.md), [handoff](tasks/m03-t06/HANDOFF.md)): `RUNBOOK.md` walked block by block on anvil 31337 and 31338 at `f1669ed`, every address equal to its offline prediction on both. Criterion 6 is re-run on the final `main` at Phase 5 |

### Phase 5 — Close-out

Criteria 1–8 re-run on the final `main` and recorded under § Acceptance criteria; § Carried issues
filled; `ROADMAP.md`'s row dated. No task.

**Done 2026-12-09** (§ Re-run at close-out). m03-t05 retired without a third run, so the Product
Owner asked for the review and the campaign at close-out instead, over the `src/` that ships.

**Estimate, labelled as one:** six tasks, one of which retires on a clean review. Rake's took
twelve days and three two-leg runs; expect one run here and a second only if t04 opens.

## Carried issues

| Issue | Where it lands |
|:------|:---------------|
| [#14](https://github.com/dnznlabs/drop/issues/14) solc ICE on `DropTest` | m03-t02 splits the suite; its PR closes it. |
| [#66](https://github.com/dnznlabs/drop/issues/66) the caps per public chain | M04's, already labelled. Named here so criterion 2 is not read as closing it. |
| [#86](https://github.com/dnznlabs/drop/issues/86) four front-end defects from the close-out review | M04's, before a page is uploaded to a public chain. None moves funds (`SECURITY.md` § Close-out — disposition). |
| [#88](https://github.com/dnznlabs/drop/issues/88) authenticating what the gateway serves (R-26, CF-1) and `FE-15`'s CSP | M04's gateway work, before the dapp is read through a 5219 gateway. |

## One-way doors

None that leaves anvil. Three are *fixed* here and *closed* later:

1. **The runbook fixes the factory's address on every chain.** The keyless proxy, `FACTORY_SALT` and
   the factory's init code decide it: the compiler settings in `foundry.toml` (solc 0.8.34, `via_ir`,
   1,000 runs, `cancun`) and every byte of `src/Drop.sol`, comments excepted only as far as the
   metadata hash allows. The implementation's address follows. After M04's first deploy a one-byte
   change is a new factory that no existing drop follows (decision 14).
2. **The Creator key is part of DNZN's drop's address** (decisions 11 and 13). Lose it and the
   address cannot be reproduced on a chain that does not have it yet.
3. **The `Snapshot` and `Entry` structs.** D6 is the one row that could open them; if it does, M02's
   pages and tests are re-run as the price, and criterion 2's page figures are measured after.

`App.lock()` is not approached.
