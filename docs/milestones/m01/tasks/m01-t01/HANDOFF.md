# m01-t01 — handoff

PR: [#11](https://github.com/dnznlabs/drop/pull/11) · Branch: `m01/t01-primitive` · 2026-11-12

`src/Drop.sol` holds `Drop` as the plan specifies it: one file, no imports, `pragma ^0.8.28`, the
table and its append-only enumerable set, `unclaimed` maintained on every mutation, `add`/`set`/
`revoke`, `claim`/`claimFor` through a gas-forwarding `call` for ETH and a return-checked `transfer`
for a token, `credit` under an operator set, `freeze`, `sweep` on both sides of the deadline,
two-step ownership, `snapshot(offset, limit)` and `allocationOf`. Storage landed on slots 0–8 at the
offsets the plan named with `Account` on two slots, and the external surface is exactly the
twenty-two functions criterion 3 fixes. `test/Drop.t.sol` holds the fourteen criterion-2 tests and
the seven guards, twenty-one in all, instantiated through Solady `clone_PUSH0` so t02 can add
`DropFactory` without the core moving; `test/mocks/Mocks.sol` holds the token and the three
recipients. `.gas-snapshot` was regenerated after a `forge clean` and a `forge build --force`, filtered with
`--no-match-test 'testFuzz_'` per the amended step 4, and holds 48 rows with no `testFuzz` row
(§ Deviations 3). The contract and its tests are two commits — `a97a0ef` the contract, `a2e18cb` the
tests and mocks — and **`git diff a2e18cb -- src test` is empty**, so no code moved after them: what
followed is the snapshot, this file, and the amendment's `ci.yml` and `AGENTS.md`. Anchoring on
`src`/`test` rather than on a commit that includes `.gas-snapshot` is deliberate: the snapshot was
regenerated after the architect's amendment, so any claim pinned to the earlier snapshot commit would
read as false the moment it was true of the code.

Two things in the plan's § Plan did not survive measurement and are in § Deviations: the `forge lint`
findings are not where the architect's stub put them, and the reverting-`balanceOf` token had to be
its own contract. One thing in the plan's § Open questions did not survive measurement either, and
it is the only item here that wants a ruling: the 2,300-gas stipend claim in
`test_implementationRejectsEthCloneSeedsUnderStipend` holds **only on a warm `token` slot**, and —
contrary to open question 6's remedy — dropping the `Seeded` event does not buy it back. See
§ Discoveries and § Open questions.

## Acceptance criteria

Every command through `devbox run --` from the repo root, forge `1.7.1-dev`, solc `0.8.34`. The two
`jq` criteria ran as script files (`devbox run -- bash <file>`), as the plan requires, because there
is no host `jq`. `forge build --force` ran immediately before every count, list and snapshot check.

| AC | Result | Evidence |
|:---|:-------|:---------|
| 1 — clean build | pass | `grep '^solc' foundry.toml` → `solc = "0.8.34"`. `forge build --force` → `Compiling 36 files with Solc 0.8.34` / `Compiler run successful!`; `grep -c 'Warning ('` → `0` and `grep -cF 'warning['` → `0` over the build log. `forge lint` → 0 output lines. `forge fmt --check` → 0 output lines. `grep -ci '^import' src/Drop.sol` → `0`, against `wc -l` → `420`. |
| 2 — the suite | pass | `forge test --list --match-contract Drop` parsed to names and `comm -3`'d against a written list: `expected names: 21`, `actual names: 21`, `comm -3` empty. `forge test` → `50 tests passed, 0 failed, 0 skipped` across three suites (`App` 27, `Counter` 2, `Drop` 21), each `Suite result: ok`. |
| 3 — the struct | pass | `snapshot` components → `["token","owner","name","deadline","frozen","balance","unclaimed","count","page"]`; the `page` component's members → `["to","allocated","claimed","revokedAt"]`; `allocationOf`'s output → `["to","allocated","claimed","revokedAt"]`. |
| 4 — the surface | pass | `… select(.type=="function")\|.name' \| wc -l` → `22`; the same list through `grep -ciE 'setname\|setdeadline'` → `0`. |
| 5 — gas | pass | Against the amended criterion: `forge snapshot --check --no-match-test 'testFuzz_'` → exit `0`, and also exit `0` under `--fuzz-seed 12345` and `--fuzz-seed 777`. `.gas-snapshot` rows by `grep -c ''` → `48`; `grep -c testFuzz` → `0`. `wc -l` reads `47`; the file has no trailing newline, so `grep -c ''` is the count that is right. The pre-amendment 50-row unfiltered form is § Deviations 3. |
| 6 — the tree | pass | `git status --porcelain` empty after build, test and snapshot. `git diff --name-only origin/main` → **seven** files: the four the plan names (`.gas-snapshot`, `src/Drop.sol`, `test/Drop.t.sol`, `test/mocks/Mocks.sol`), this handoff, and the two the architect's amendment adds (`.github/workflows/ci.yml`, `AGENTS.md` — § Deviations 3). Counted at this head, against `origin/main` rather than a bare `main`: the earlier form of this row said four plus the handoff, which was true before the amendment merged and false after it. |

Beyond the task's list, the gates CI actually runs: `make fmt` (`forge fmt --check`) silent;
`make test` green including `node --test test/*.test.mjs` → `pass 8 / fail 0`; the tree clean after
both; and `pre-commit run betterleaks-tree --hook-stage manual --all-files --verbose` →
`scanned ~3127011 bytes (3.13 MB) in 69ms` / `no leaks found`, which clears CI's assertion that the
scan read the tree rather than a non-existent staged diff.

## The three decision defaults

All three of #2, #3 and #4 were still open and were built on the plan's stated default. Each is one
function or one guard, and each is pinned by one named test, so a reversal is a bounded change.

| Decision | Default built | Test that pins it |
|:--|:--|:--|
| 2, ownership | two-step: `transferOwnership` sets `pendingOwner`, `acceptOwnership` completes, `transferOwnership(address(0))` renounces in one step | `test_twoStepOwnershipAndRenounce` |
| 3, deadline | claims stay open after it; there is no `Expired()` and no deadline check in `_claim`. The deadline only widens `sweep` from the free balance to the whole balance | `test_sweepBoundedBeforeDeadlineUnboundedAfter` |
| 4, credited funds | the owner is sovereign: a credited row is revocable, the freed ether is sweepable, and `credit` on a frozen drop reverts `TableFrozen` | `test_creditedEntryUnderOwnerPowers` |

## The architect's stub claims, as measured

The brief named four facts from the stub as hypotheses to re-measure rather than quote. Two hold, one
holds in a sharper form than stated, and one is wrong in both directions.

1. **"The full surface compiled with 10/10 paths exercised."** Holds, and more: before writing a
   single body I compiled a signature-only probe of the whole fixed ABI — every struct, event, error
   and function name — under the same `solc 0.8.34` / `via_ir` / `optimizer_runs = 1000` settings.
   It compiled, and already printed `22` functions and the exact `snapshot`, `page` and
   `allocationOf` component names, so criteria 3 and 4 were known to be reachable before any logic
   existed. No name in the plan's surface is reserved (`set`, `name`, `token`, `freeze` and
   `snapshot` are all legal). The finished file compiles with 21/21 tests passing.
2. **"The error must be `TableFrozen` because `event Frozen` + `error Frozen` is solc 2333."**
   Confirmed verbatim. Renaming `TableFrozen` to `Frozen` in the probe gives
   `Error (2333): Identifier already declared.` pointing at the `error` with the `event` as the
   previous declaration. The `frozen` getter alongside both is legal.
3. **"`forge lint` flags `uint32(block.timestamp)` once, needing one scoped disable."** **Wrong, in
   both directions.** With every `forge-lint` directive stripped from the finished contract, `forge
   lint` reports exactly two findings, and neither is the one named: `block-timestamp` on the
   comparison in `sweep`, and `unsafe-typecast` on `uint128(x)` in `_amount`. The
   `uint32(block.timestamp)` in `revoke` draws **no finding at all** — lint special-cases that
   idiom, which matches `runner` `m01-t01` § Discoveries ("`uint32(T0 + 1 days)` warns where
   `uint32(block.timestamp)` did not"). So the count is two, not one, and the `unsafe-typecast`
   disable belongs on the `_amount` cast rather than on the timestamp. See § Deviations 1.
4. **"`vm.deal` is required for every pranked value sender."** Confirmed, and with the exact
   signature the brief described. Probed in an isolated contract: an unfunded pranked `credit{value}`
   sender fails `[FAIL: call reverted as expected, but without data]` against an expected
   `NotOperator` — the sender cannot pay `msg.value`, so nothing reaches the contract. The same test
   with `vm.deal` passes. Every pranked value sender in the suite is funded.

Three structural facts from the stub also re-measured and held exactly: `forge inspect Drop storage`
gives slots 0–8 with `owner`/`deadline`/`frozen`/`initialized` packed on slot 0 at offsets 0, 20, 24
and 25, and `t_struct(Account)…_storage numberOfBytes=64`, two slots; `cast sig
"credit(address,uint256)"` → `0xef6506db`, the selector decision 25 fixes. Deployed size is **6,881
bytes** against the stub's 6,843 — 38 bytes more, which is the bodies differing, not a layout change.

## Deviations from the plan

1. **The two `forge-lint` disables are in different places than § Plan § Lint named.** The plan put
   an `unsafe-typecast` disable on `uint32(block.timestamp)` in `revoke` and a `block-timestamp`
   disable in `sweep`. Measured, `revoke`'s cast draws no finding and `_amount`'s `uint128(x)` does
   (stub claim 3 above). So `sweep` carries the `block-timestamp` disable the plan's own `sweep` row
   prescribes, `_amount` carries the `unsafe-typecast` disable with a line saying why the cast is
   safe, and `revoke` keeps the 2106 comment the plan asked for but not a directive that would
   suppress nothing. Still two disables, still nothing in `exclude_lints`, and `forge lint` is
   silent. Smaller than the alternative, which was leaving a live finding to satisfy the letter of a
   sentence about where it would be.
2. **The reverting-`balanceOf` token is its own contract.** The plan put "a `balanceOf` that can be
   made to revert" on the one `MockERC20`. It cannot go there: `balanceOf` is that mock's public
   mapping getter, and a mapping getter cannot be made to revert without replacing the mapping. It is
   `RevertingBalanceToken` instead — which is also what Rake's own `Mocks.sol` comment prescribes for
   exactly this, having measured a 260,510-gas shift on an unrelated M01 row from growing a shared
   mock. `test_tokenReturnConventions` uses it for the `_balance` bubbling assertion. Nothing else
   about the mock moved: it still carries `mint`, `approve`, the `Ret` three-way return mode, and a
   `transfer`/`transferFrom` that answer a shortfall through the mode rather than reverting.

3. **The two `testFuzz_` rows leave the snapshot, and `ci.yml` plus `AGENTS.md` change with it — a
   deviation against the plan as it stood when this branch was built, now the plan itself.** The
   pre-amendment plan asked for an unfiltered `forge snapshot --check` and a 50-row file (29 + 21).
   Both were green here and **red in CI**, on identical code: all 50 tests passed there too and only
   the two fuzz rows diffed. Cause, measured with a paired control on one tree — default seed 0
   diffs, `--fuzz-seed 12345` exactly 2, `--fuzz-seed 777` exactly 2 — is that this repo pins no
   `[fuzz] seed` and CI passes none, so a row whose μ is a mean over 256 drawn inputs reproduces only
   on the machine that wrote it. Narrower than "fuzz rows": `rake` carries eleven unseeded fuzz rows
   that hold under a changed seed; these two draw a variable number of operations, so the drawn input
   moves the gas. The architect ruled option 2 and amended TASK.md step 4, step 5, the AC and
   § Out of scope plus `MILESTONE.md` criterion 4 ([#12](https://github.com/dnznlabs/drop/pull/12),
   merged as `bc37e08`), which this branch has merged. Rejected and recorded there: a `[fuzz] seed`,
   which would freeze every fuzz test in the repo including M03's invariant suite, and `--tolerance`,
   which blunts every row to keep two. **The two tests still run** — `forge test` is 50 passed — so
   only their gas rows are gone, not their coverage. Re-measured after `forge clean` and
   `forge build --force`: filtered check exit `0` under the default seed and under 12345 and 777;
   `grep -c '' .gas-snapshot` → `48`; `grep -c testFuzz .gas-snapshot` → `0`. CI asserts those two
   counts beside the filtered check, because **`--check` silently ignores tests missing from the
   file** and so would pass a 48-row file unfiltered too — the count is the only guard that the rows
   exist at all.

Nothing else differs. No file outside the four the plan names was touched, plus the two the amendment
adds (`.github/workflows/ci.yml`, `AGENTS.md`); `App.sol`, `App.t.sol`, `Counter.sol`,
`Counter.t.sol`, `app/` and `scripts/forge/` are untouched, and no existing non-fuzz `.gas-snapshot`
figure moved.

## Decisions

The plan's § Open questions each carry a default; these are the ones taken.

1. **Does `freeze` gate `sweep` and `transferOwnership`?** Took the plan's recommended **(a)**:
   `freeze` gates the table — `add`, `set`, `revoke`, `setOperator`, `credit` and a second `freeze`
   all revert `TableFrozen` — and leaves `sweep`, `transferOwnership`, `claim` and `claimFor` alone.
   `test_freezeStopsMutationsNotClaims` asserts all nine. If Denizen rules (b), it is one `notFrozen`
   on two functions and two assertions.
2. **Σ claimed in the struct.** Took **(a)**, no field; `Snapshot` carries `balance` and `unclaimed`
   only, and M02 sums `claimed` over the pages it already loads.
3. **`receive()` on a token drop.** Took the default, refuse: `receive` reverts `Unauthorized` when
   `token != address(0)`, asserted in `test_implementationRejectsEthCloneSeedsUnderStipend`.
4. **The owner as an operator.** Took the default, not by holding the drop:
   `test_operatorCreditsOnly` asserts the owner's own `credit` reverts `NotOperator`.
5. **`revoke` of a row with nothing unclaimed.** Took the default, `NothingToClaim`, for both a
   revoked row and a claimed-out one; `test_revokeThenSetRelists` asserts both and that `claimed` is
   untouched.
6. **`Seeded` in `receive()`.** **Kept the event**, which is the plan's default — but the reasoning
   the plan offered for dropping it does not hold, so this one is in § Open questions below rather
   than settled here.

Two smaller choices the plan left to the body. `_solvent(next)` writes `unclaimed` and then reads the
balance once, so `add`'s shortfall is the batch's and not a row's, as the plan's `add` row requires;
and `snapshot`'s page window is computed as `count - offset` clamped by `limit`, never as
`offset + limit`, so no caller-supplied `limit` can overflow the addition and turn an empty page into
a revert — `test_snapshotPagesAndAllocationOf` covers `(7, 3)` and `(0, 0)`.

## Discoveries

- **The 2,300-gas stipend holds only on a warm `token` slot, and the `Seeded` event is not why.**
  Measured both ways in a throwaway suite. A clone whose `init` ran in an *earlier* call —
  `token` cold — refuses `payable(clone).transfer(1 ether)`: the cold `SLOAD` is 2,100 of the 2,300
  on its own and the guard tips it over. Deleting `emit Seeded` from `receive()` does **not** fix it;
  the cold case still fails. So open question 6's remedy buys nothing, and the real constraint is the
  `token` storage read that a PUSH0 clone cannot avoid, because a plain clone carries no immutable
  args. `test_implementationRejectsEthCloneSeedsUnderStipend` passes because the helper inits the
  clone in the same call, leaving the slot warm; the test now says so in a comment rather than
  implying the general claim. Note this bites only a contract paying by bare `.transfer()`: an EOA's
  plain send is a top-level transaction with no stipend, and the operator path is `credit` by
  decisions 22 and 25.
- **solc 0.8.34 ICEs on `DropTest` under a one-line edit.** Deleting a single `vm.deal` line from
  `test/Drop.t.sol` makes the compile fail with `Internal compiler error: Assembly exception for
  bytecode: Tag too large for reserved space` (`CompilerStack.cpp(1479)`), not a normal error.
  Reproduced twice, and the committed file compiles clean. The test contract is evidently near a
  `via_ir` assembler limit at `optimizer_runs = 1000`, so the next person to grow this suite may get
  an ICE that looks like a toolchain break rather than a size problem; splitting `DropTest` is the
  likely fix when it happens. Not fixed here — nothing in scope is broken.
- **`forge test --list` prints bare names**, indented four spaces with no parentheses and no
  signature, so a `comm` check has to parse that and not a `name(args)` shape. My first parse matched
  zero of twenty-one and reported `actual names: 0`, which is a silent pass away from a wrong
  deliverable had I compared a count instead of using `comm`.
- **`.gas-snapshot`'s diff shows one deletion that is not a change.** `main`'s file had no trailing
  newline, so its last line (`CounterTest:test_incrementEmits() (gas: 35414)`) reads as removed and
  re-added byte-identical. 22 insertions, 1 deletion, and no existing figure moved — worth knowing
  before reading the plan's "only additions" literally.
- **`betterleaks` is not on `PATH` and is not a devbox package**; it arrives through
  `.pre-commit-config.yaml`. The repo already encodes the zero-byte trap in a comment and ships the
  `betterleaks-tree` alias at the `manual` stage for tree mode, and CI already asserts the scanned
  byte count. `devbox run -- betterleaks dir .` fails `not found`; the hook is the way in.
- **A mock that answers success and failure through one function is a silent lie.** Collapsing
  `_ok()` and `_fail()` into one `_answer()` made `Ret.True`'s `transferFrom` return `true` on a zero
  allowance, which turned `test_creditUnderfundedReverts` into the suite's one failure — and would
  have read as a `Drop` bug rather than a mock bug had the expected revert been less specific.

## Open questions

One, and it is the stipend. Everything else the plan left open took its default and is recorded above.

**Question.** Should a drop be toppable-up by a contract's bare `payable(drop).transfer(amount)`,
given that `receive()`'s `token` read costs 2,100 of the 2,300-gas stipend when the slot is cold?

**Options.**
1. Leave it as built — `receive()` keeps the `Seeded` event and the token guard, and a cold bare
   `.transfer()` into a drop fails. Costs nothing now; costs any future integrator who pays a drop
   with `.transfer()` instead of `credit`, and makes "a drop can be seeded by sending it ETH" true
   only for EOAs and warm callers.
2. Drop the `token != address(0)` guard from `receive()`, so an ETH drop's `receive` fits cold.
   Costs open question 3's ruling — a token drop would then accept ETH that nothing can sweep out
   before its deadline — and it is the guard, not the event, that would have to go: removing `Seeded`
   alone was measured and does not make the cold case fit.

**Recommendation.** 1. The stipend path is a legacy shape, both documented operator paths are
`credit` (decisions 22 and 25), and option 2 trades a narrow convenience for stranded funds, which
is the failure the plan refused in `init` for the same reason.

**Default and deadline.** Option 1, which is what is on the branch; the deadline is this PR's merge.
It blocks nothing in t02 or t03, but it fixes what M02's `#/docs` can tell an owner about seeding, so
a reversal after M02 wires the activity list is UI rework.

**Record.** `ROADMAP.md` § Decisions, as a new numbered entry, or as a finding if ruled as built.
