# M01 — The contract

Status: in progress · updated 2026-11-15 (decisions 1 and 3 ruled, 3 superseding its proceeded default; 2 and 4 proceeded on their defaults; m01-t01 merged (#11) and m01-t02 merged (#18), so criteria 1, 2, 6 and 7 hold on `main` and 3 holds as it read before the amendment; m01-t03 plan merged (#21) and amended for decision 3)

`Drop` and `DropFactory` built from `brainstorming/PROJECT_OVERVIEW.md` § 5 under the rulings in
[`ROADMAP.md`](../../ROADMAP.md) § Decisions, every test in the overview's definition of done (§ 10)
passing, a gas snapshot committed with the per-entry cost of `add` measured, and the factory deployed
into `make serve` so M02 has a chain to read. It comes first because it is the only immutable thing on
the roadmap: everything M02 renders is the `snapshot()` struct and `allocationOf()`, so both have to be
final before a line of UI is wired. The shape is Rake M01's and Runner M01's, three tasks in three
phases; the plans port from Rake's `m01-t01`–`t03` where the surface is the same (factory, salts,
clones, `snapshot`, CI) and are written fresh where it is not (the table, solvency, `claim`, `credit`,
`freeze`, `sweep`).

## Acceptance criteria

Every command runs from the repo root through `devbox run --`; versions are the ones `devbox.json`
pins (forge `1.7.1`, solc `0.8.34`). Measured against the scaffold on 2026-11-10 (branch
`chore/scaffold` at `b3e3b2e`, before any contract exists): `forge build --force` prints
`Compiler run successful!` with no `Warning (` or `warning[` line; `forge test` 29/29 (`Counter` 2,
`App` 27); `node --test test/*.test.mjs` 8/8; `.gas-snapshot` 28 rows by `wc -l` (29 by `grep -c ''`;
the file has no trailing newline, so count with the latter); `forge snapshot --check` exit
0; `forge fmt --check` silent; `make addresses` lists `App` and `Counter`; `make chain-doc` reads
`html()` back at 10,881 bytes from one chunk and reports `widget status 404`; the tree is clean after
all of it. So criteria 1, 4 (first half), 6 and 8 already hold on the placeholder and are regression
gates here; 2, 3, 5 and 7 fail today, which is what makes them criteria. Re-run rather than quote.

1. **Clean build.** `grep '^solc' foundry.toml` prints `solc = "0.8.34"`, and `forge build --force
   2>&1` prints `Compiler run successful!` with no line matching `Warning (` and none matching
   `warning[`. `forge fmt --check` exits 0 and `forge lint` prints no finding. `src/Drop.sol` imports
   nothing (overview § 10: "no imports in the core file"); `grep -c '^import' src/Drop.sol` prints 0.
2. **The definition of done is a test suite.** `forge test --list --match-contract 'Drop'` lists one
   test per overview § 10 item, named as the table says, and `forge test` reports `0 failed` across
   every suite. Today: `No tests found in project!` for that match.

   | Overview § 10 item | Test | Task |
   |:--|:--|:--|
   | solvency invariant `unclaimed == Σ (allocated − claimed)` fuzzed across every interleaving of add / set / revoke / claim / credit / sweep | `testFuzz_solvencyAcrossInterleavings` (M03 turns it into a stateful `invariant_` suite; here it is one fuzzed sequence) | t01 |
   | enumerable-set consistency through add/revoke interleavings | `testFuzz_setConsistentThroughAddRevoke` | t01 |
   | `add` on an existing address reverts | `test_addExistingReverts` | t01 |
   | `set` on a missing entry reverts; `set` below `claimed` reverts (decision 1) | `test_setMissingOrBelowClaimedReverts` | t01 |
   | `add`/`set` past the free balance revert with the shortfall | `test_addSetPastFreeRevertsWithShortfall` | t01 |
   | `claim` vs `claimFor`, double claim, revoked, not listed | `test_claimPathsAndRefusals` | t01 |
   | `sweep` bounded by free before the deadline and unbounded after (decision 3) | `test_sweepBoundedBeforeDeadlineUnboundedAfter` | t01 |
   | reentrancy from an ETH recipient's `receive` | `test_reentrantClaimReverts` | t01 |
   | recipient that rejects ETH → `PayFailed`, entry still claimable (decision 21) | `test_rejectingRecipientPayFailedStaysClaimable` | t01 |
   | `freeze` makes every owner and operator mutation revert, claims still succeed | `test_freezeStopsMutationsNotClaims` | t01 |
   | operator can `credit` and nothing else; a credited entry claims once for everything (decision 1) | `test_operatorCreditsOnly` | t01 |
   | `credit` with insufficient value / allowance reverts (decision 22) | `test_creditUnderfundedReverts` | t01 |
   | *(decision 2)* `transferOwnership` then `acceptOwnership`; a stranger's accept reverts; `transferOwnership(address(0))` renounces in one step | `test_twoStepOwnershipAndRenounce` | t01 |
   | *(decision 4)* owner revokes a credited entry before claim; `credit` on a frozen drop reverts with a named error | `test_creditedEntryUnderOwnerPowers` | t01 |
   | CREATE2 address stability across chains | `test_create2AddressStableAcrossChains` | t02 |
   | salt front-running rejection (decision 11) | `test_saltFrontRunningRejected` | t02 |
   | a pre-funded predicted address is counted at `init`; a token drop seeded by transfer before `create` passes `add` | `test_prefundedAddressCountsAtInit` | t02 |

3. **The struct is what the rulings say it is.** `forge inspect Drop abi --json | jq -c
   '.[]|select(.name=="snapshot")|.outputs[0].components|map(.name)'` prints
   `["token","owner","name","deadline","frozen","strict","balance","unclaimed","count","page"]`, and the
   `page` component's members are `to, allocated, claimed, revokedAt` (decision 1, ruled 2026-11-11:
   cumulative).
   `allocationOf(address)` returns the same per-entry tuple. No `pendingOwner` in the struct (its own
   getter, decision 2). After t01 merges, the struct is fixed, with one amendment: `strict`, directly
   after `frozen`, added by decision 3 as ruled on 2026-11-15
   ([#3](https://github.com/dnznlabs/drop/issues/3)) and built in m01-t03 step 2 — before M02 starts,
   so the door in § One-way doors is still open when it is used.
4. **Gas is tracked and the per-entry cost of `add` is a number.** `.gas-snapshot` is tracked,
   `forge snapshot --check --no-match-test 'testFuzz_'` exits 0, `.github/workflows/ci.yml` runs that
   exact command (the two fuzz tests spend gas in proportion to the seed-drawn input, so their rows
   reproduce on no second machine; t01 step 4, amended 2026-11-12), and a test measures `add` for
   1, 10 and 100 new entries so that the marginal cost per entry is stated in `docs/REFERENCE.md`
   with the commit it was measured at and labelled as measured. The overview's "~22k per new entry,
   ~5k per update; 200 recipients ≈ 5M gas" is replaced by the figure, not repeated. Today: the
   snapshot holds the placeholder's 28 rows and no such figure exists.
5. **`docs/REFERENCE.md` matches the contract.** Every external function
   `forge inspect Drop abi --json | jq -r '.[]|select(.type=="function")|.name'` prints appears in
   its function table, every event and custom error has a row, and the `Entry` and `Snapshot` struct
   blocks are byte-equal to the ones in `src/Drop.sol`, pinned by `test/docs.test.mjs` under
   `node --test`. Today: the file does not exist.
6. **The dev chain carries the factory.** With anvil up (`make serve`, or
   `ANVIL_PORT=8545 APP_PORT=3000 process-compose -f procs/10-chain.yml up -t=false` without a TTY),
   `make addresses` lists `DropFactory` with no `(no code …)` note and does not list `Counter`;
   `cast call <factory> "implementation()(address)" --rpc-url http://127.0.0.1:8545` returns an address
   whose `cast code` is non-empty. Today the list is `App` and `Counter`.
7. **The dev chain carries a featured drop.** A `Seed.s.sol` on Rake's model creates one drop per
   `make serve` at a `FEATURED_SALT` whose top 20 bytes are `SENDER`: an ETH drop, seeded, with a
   small table of which one entry is claimed and one revoked, so M02's first screen has data. A salt
   that already has code is left alone (`rake` #22). Today: nothing.
8. **Clean tree.** `git status --porcelain` is empty after `forge build --force`, `forge test`,
   `forge snapshot --no-match-test 'testFuzz_'` and `make deploy`, on a clone whose `lib/` started
   empty. Amended 2026-11-15 (m01-t03 plan): the unfiltered `forge snapshot` this read as before
   writes the two `testFuzz_` rows back and leaves ` M .gas-snapshot` — measured on a clean clone of
   `main` at `6a112b9` — so the command named is the one criterion 4, CI and `AGENTS.md` use.

## Out of scope

- The dapp, and any change under `app/` or to `App.sol` beyond compiling it — M02. One exception,
  the same Rake and Runner made: `app/build.mjs` refuses a bundle with an unresolved token and the
  scaffold's placeholder page reads `__COUNTER__`, so the task that removes `Counter` swaps that
  page's rows for the factory, or `make deploy` and with it `make serve` stops working. The same
  exception covers one line of `app/build.mjs`: its address lookup takes only `CREATE` entries from
  the broadcast log, and a factory placed through the deterministic deployer is recorded as `CREATE2`
  (as `App` already is), so without that line the build refuses the bundle (measured 2026-11-12,
  m01-t02 step 4). Nothing else under `app/` moves before M02. The roster ruling (#5) is M02's.
- Measuring the gas a smart-wallet recipient needs to receive an ETH claim against real wallet
  bytecode — M03, reusing Rake's `test/fixtures/bytecode/` and `PushGas.t.sol` method. M01 ships no
  cap: `claim` forwards all remaining gas (decision 21) and says so where it can be changed.
- The stateful invariant suite (`test/invariant/`, Rake `m04-t07`'s shape) — M03. M01's fuzzed
  sequence is its seed.
- The batch cap on `add`/`revoke` as a UI figure — M02 picks it per chain from criterion 4's number.
- The independent review, `SECURITY.md`, Slither, the runbook — M03. Any network other than anvil —
  M04.
- `App.lock()`, and a branch protection rule on `main` — ruled out in `ROADMAP.md`.

## Human-in-the-loop requirements

- Rulings on `ROADMAP.md` decisions 1–4 ([#1](https://github.com/dnznlabs/drop/issues/1),
  [#2](https://github.com/dnznlabs/drop/issues/2), [#3](https://github.com/dnznlabs/drop/issues/3),
  [#4](https://github.com/dnznlabs/drop/issues/4)), each with a default that proceeds when
  `m01-t01`'s plan is written. Decision 1 is the one that shapes the struct; the other three cost a
  function or a check each if ruled late.
- Merging the roadmap PR, three docs PRs (one `TASK.md` each) and three code PRs. Everything else in
  this milestone is local to anvil and needs no credential, funds or external action.

## Phases

In order; each phase's acceptance checks are the next one's preconditions. One task per phase: the
primitive is one file by design (overview goal 8), and splitting its core across tasks would put the
table and the solvency term — the two that interact — in different PRs. Task plans are written one
ahead, as the loop requires; `m01-t01`'s is the next docs PR after this roadmap merges.

### Phase 1 — The primitive

`Drop` tested on its own, instantiated through test-side Solady PUSH0 clones so the factory can
follow without the core moving: the table and its enumerable set, `unclaimed` maintained on every
mutation, `add`/`set`/`revoke`, `claim`/`claimFor` through a gas-forwarding `call` for ETH and a
return-checked transfer for a token, `credit` under an operator set, `freeze`, `sweep` before and
after the deadline, two-step ownership (decision 2), `snapshot(offset, limit)` and `allocationOf`,
the events and the errors of overview § 5 under decisions 1–4.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m01-t01](tasks/m01-t01/TASK.md) | `src/Drop.sol` (`Drop`) with the fourteen t01 tests of criterion 2 plus the guards those paths are not safe without (init once and factory-only, the implementation rejects ETH, no `receive` on the factory, `name` set once, `BadEntry` on a zero address or zero amount, operators are owner-set and revocable, the deadline is immutable from create); criteria 1 and 3; `.gas-snapshot` regenerated so CI stays green | merged 2026-11-15 (#11, `00229ba`); plan amended by #12 |

### Phase 2 — Factory and the dev chain

A drop reaches an address the same way on every chain, and `make serve` brings one up with data in it.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m01-t02](tasks/m01-t02/TASK.md) | `DropFactory` in the same file: CREATE2, PUSH0 clones, sender-bound salt (decision 11), `implementation` deployed in the constructor, `create(name, token, owner, deadline, salt)` payable with the ETH seed riding `init`, `predict`; the three t02 tests of criterion 2 plus the guards (the factory and the implementation refuse ETH, `init` once through the factory, a token drop refuses value out of `create`) and the t01 suite re-pointed at `create`; `scripts/forge/Deploy.s.sol` deploys the factory through the deterministic deployer; `Seed.s.sol` and `mk/15-seed.mk` on Rake's model; `Counter.sol`, its test and its page rows go; criteria 6 and 7; `.gas-snapshot` regenerated | merged 2026-11-15 (#18, `6a112b9`) |

### Phase 3 — Definition of done

The milestone's remaining checks become machine-enforced.

| Task | Goal | Status |
|:-----|:-----|:-------|
| [m01-t03](tasks/m01-t03/TASK.md) | decision 3 as ruled: `strict` chosen once at `create` (default off), `Expired()` on `claim`/`claimFor`/`credit`/`add`/`set` after a strict deadline, `Snapshot.strict`, with its own test contract; then `.gas-snapshot` regenerated and the `add` cost test; `docs/REFERENCE.md` with `test/docs.test.mjs`; `tools/abi-vectors.sh` and `test/abi.test.mjs` ported from Rake against `Drop`'s selectors; `AGENTS.md` § Contracts updated for the two contracts; criteria 3 (amended), 4, 5 and 8 demonstrated on a clean clone; closes #15 | plan merged 2026-11-15 (#21), amended the same day for decision 3's ruling; last task, PR to the Product Owner (line 5) |

## One-way doors

None that cannot be undone: nothing leaves anvil. One sticky door, named so it is paid for knowingly:
**merging `m01-t01` fixes the `snapshot()` and `allocationOf()` ABI that M02 is built against.** It
stays changeable until M02 starts; after that every struct change is UI rework as well, which is why
decision 1 is asked before the plan rather than during the review. The factory's byte-identical
deploy through the keyless proxy is the real one-way door, and it belongs to M03 and M05, not here.
