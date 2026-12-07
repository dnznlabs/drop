# m03-t02 — The invariant suite, and `DropTest` split

Milestone: [M03](../../MILESTONE.md) · Phase: 2 — The code the review will read

When this is done, `forge test` holds a stateful suite over `Drop`: one handler drives random
sequences of every state-changing entry point over an ETH drop and a token drop, strict and not,
and after every call a list of properties still holds. Each property is shown failing on a fault
planted for it. `DropTest` is two contracts, and the one-line edit that made solc 0.8.34 throw an
internal error ([#14](https://github.com/dnznlabs/drop/issues/14)) no longer does. This is the
suite m03-t03's mutation campaign runs against, and the one the review is told exists. Nothing
under `src/` moves: **a property that fails is a stop, a report and a `decision` issue, not a fix.**

**Roles.** Solo mode (`MILESTONE.md`, status line). The handbook's `roles/solo.md` lists `TASK.md`
among what solo drops; this plan was written anyway, at the Product Owner's request in session on
2026-12-06, because the task is large enough to need one. The amendment to `solo.md` that would say
so is proposed, not made.

**Gate.** D6 is ruled (decision 34). Independent of m03-t01. Branch `m03/t02-invariants` from
`origin/main`.

**Baseline.** `main` at `6fb885e`, 2026-12-06: `forge test` 79 passed across 5 suites, with wall
time; `grep -c 'function invariant_' -r test/` 0; `foundry.toml` has no `[invariant]` block;
`test/Drop.t.sol` is 1,140 lines and one contract; deleting the line
`vm.deal(address(this), 1_000 ether);` from its `setUp()` makes `forge build --force` fail with *Tag too large for
reserved space*. Re-run all of it on the branch through `devbox run --` before the first edit,
the failing build included, and record it.

## Plan

### Step 1 — Split `DropTest`, first and alone

One commit, before any invariant code, so the gas rows that move are attributable to it.

- `test/DropHarness.sol`: an abstract contract holding `T0`, the actors, `setUp()` and the helpers
  under `// harness`. No test in it.
- `test/Drop.t.sol` keeps `DropTest` with the table's tests, through `test_creditedEntryUnderOwnerPowers`.
- `test/DropGuards.t.sol`: `DropGuardsTest`, the section headed *the guards the surface is not safe
  without*, from `test_initOnceFactoryOnlyAndNameSetOnce` to the end.

**No test is renamed, added, removed or edited**: `forge test --list` names the same 79 under one
more contract. Then prove the limit is gone rather than moved: the same one-line deletion builds, in
the harness where that line now lives; and each of the two contracts builds with one trivial test added
and with one removed. Record the four builds. If either half still throws, split again by the
file's own sections and repeat.

Regenerate `.gas-snapshot` as `AGENTS.md` § Gotchas says; the rows change contract and may change
figure, since a smaller contract dispatches differently. `snapshots/DropGasTest.json` must not move.

### Step 2 — The handler

`test/invariant/DropHandler.sol`, in the shape of `rake`'s `test/invariant/DistributionHandler.sol`
at `76eeba1`: read it and `rake`'s `AGENTS.md` bullets on the suite first. Name that commit in the
handoff. What carries over is the method, not the code:

- It owns the drops, created through the real factory. **Four configurations**: ETH and token,
  each strict and not strict, each with a deadline the warp can pass. One invariant contract per
  configuration, sharing an abstract base, so a failure names its configuration.
- A fixed actor set: the owner, a second owner-to-be, two operators, five recipients (one a
  `RejectingRecipient`, one a `ReentrantRecipient`, both from `test/mocks/Mocks.sol`), a stranger.
- **One handler function per entry point, and each makes exactly one call into the drop**: `add`,
  `set`, `revoke`, `claim`, `claimFor`, `credit`, `seed` (a plain send, or a token transfer),
  `sweep`, `setOperator`, `freeze`, `transferOwnership`, `acceptOwnership`, `warp`. Inputs are
  bounded so that most calls land; batches are one to four rows, repeats allowed (decision 28).
- **Every expected refusal is caught with `try`/`catch` and counted per entry point.** With
  `fail_on_revert = false` a revert that bubbles is silently discarded, and a handler that reaches
  nothing reads as green as one that works. The `Reverts` column must read 0.
- `freeze` and a renounce end most of a run. Draw them rarely (start at one call in 64 and tune
  from the call summary), or the campaign measures a frozen drop. `rake`'s first handler queued one
  action in 51,200 calls for this reason.
- Ghosts, written by the handler only when its call succeeded: value in (seeded, credited), value
  out (claimed per recipient, swept), each row's expected total and claimed part, whether a sweep
  has landed past the deadline, the frozen flag and the rows as they stood when it was set, the
  owner as the last successful ownership call left it, and the high-water marks of `count` and
  `totalClaimed`.

### Step 3 — The properties

Fixed from `src/Drop.sol` at `6fb885e`. Each reads the drop through `snapshot(0, count)` and
`allocationOf`, the surface the page uses, and compares it with the ghosts.

| # | Property | From |
|:--|:--|:--|
| 1 | `unclaimed` equals Σ (`allocated` − `claimed`) over every listed row, and no row has `claimed` above `allocated`. | `add`, `set`, `revoke`, `credit`, `_claim` |
| 2 | The drop's balance is at least `unclaimed`, until a sweep has landed past the deadline. | `_solvent`, `sweep` |
| 3 | Conservation: balance equals value in less value out, per the ghosts; each recipient holds exactly what its row says it claimed. | `_push`, `_pull` |
| 4 | `snapshot().claimed` equals Σ `claimed` over the rows, and never falls. | `_claim`, decision 29 |
| 5 | `count` never falls, every address ever listed is still on a page, exactly once. | decision 1 |
| 6 | Each row matches its ghost: total, claimed part, and `revokedAt` non-zero exactly when its last table write was a `revoke`. | `set`, `revoke`, `credit` |
| 7 | Once frozen: `frozen` stays true, no row's `allocated` or `revokedAt` moves, the operator map does not move, and only `claimed` rises. | `notFrozen`, `credit`'s guard |
| 8 | The owner is the ghost's: it changes only by `acceptOwnership` from the pending owner or a renounce, and a renounced drop stays ownerless. | `transferOwnership`, `acceptOwnership` |
| 9 | A strict drop past its deadline pays nothing: no claim or credit has succeeded with the clock past it. | `_live` |
| 10 | The reentrancy lock is not held at rest: after any sequence, a claim that should succeed does. | `nonReentrant`, transient storage |

Property 7 is stricter than the milestone plan first read: `credit` refuses a frozen drop with
`TableFrozen` (its guard after `NotOperator`), so a claim is the only thing that moves a frozen row. Criterion
3 was corrected with this plan. Saturation of `claimed` past 2^128 is unreachable at the handler's
amounts and stays `test_totalClaimedSaturates`'s.

`afterInvariant` prints the handler's refusal counts under `INV_SUMMARY=1`, as `rake`'s does.

### Step 4 — The budget, and CI

`foundry.toml` gains `[invariant]`, starting from `rake`'s `runs = 256`, `depth = 200`,
`fail_on_revert = false`. Measure the invariant suite's wall time at depth 50, 100, 200 and 500 and
record the table in the comment above the block. The budget is 60 seconds for the invariant suite
on this host; lower `depth` before `runs`. There are four configurations here against `rake`'s one,
so expect to land lower than 200.

`.gas-snapshot` and CI: a `forge snapshot` writes one row per invariant
(`…:invariant_x() (runs: 256, calls: 51200, reverts: 0)`), and CI counts rows against
`forge test --list … | grep -cE '^\s+test'`, which does not see them. Default: keep the rows, since
`reverts: 0` pinned in a checked file is the handler rule enforced for free, and widen CI's pattern
to `'^\s+(test|invariant_)'`. Prove the rows are stable first: the check passes under two other
`--fuzz-seed` values. If a row moves with the seed, exclude `invariant_` from the snapshot beside
`testFuzz_`, in CI and in `AGENTS.md`, and say which was done.

### Step 5 — One planted fault per property

For each of the ten: a one-line change to `src/Drop.sol` in the working tree, the property that
fails, and the shortest sequence forge prints. Never committed. The handoff's table has the fault,
the property, and the calls. A property no single-line fault can fail is not a property; replace it
or cut it and say so. A fault that fails only a property other than its own is recorded as found.

### Step 6 — The docs and the books

- `AGENTS.md`: § Gotchas, one line that `DropTest` was split and why a new test goes in the
  smaller contract or a new file; § Contracts, the suite, how to run it alone, how to read the call
  summary, and the `try`/`catch` rule for a handler function added later.
- `MILESTONE.md`: this row.
- `HANDOFF.md`: the split's four builds; the wall-time table; forge's call summary for one
  campaign per configuration with calls and reverts per selector; the refusal counts; the
  planted-fault table; the snapshot decision of step 4.
- The PR closes #14, and its body says what was measured.

## Acceptance criteria

1. `forge test --list` names the 79 tests it named on `main`, across `DropTest` and
   `DropGuardsTest`; the `vm.deal` deletion and the four probe builds of step 1 compile, recorded.
2. `forge test --match-path 'test/invariant/*'` passes, four configurations, ten properties each,
   within 60 seconds on this host; the wall-time table is in `foundry.toml`.
3. For every handler selector the `Reverts` column reads 0. For one recorded campaign per
   configuration the handoff states, per entry point, how many times it was drawn and how many of
   those calls the drop accepted, and every entry point was accepted at least once.
4. The planted-fault table has ten rows, each with a failing property and its sequence.
5. `testFuzz_solvencyAcrossInterleavings` is unchanged and passes.
6. `forge snapshot --check --no-match-test 'testFuzz_'` exits 0, CI's row count derives from
   `forge test --list` and passes, and the step 4 decision is recorded with its two-seed evidence.
7. After `git fetch`, `git diff --stat $(git merge-base origin/main HEAD) -- src/ app/` is empty; `snapshots/DropGasTest.json` is unchanged.
8. `forge build --force` prints no `Warning (` or `warning[`; `forge fmt --check` exits 0;
   `forge lint` prints no `warning[`; `make slither` exits 0; CI is green; #14 is closed by the PR.

Milestone criterion closed: 3, less its mutation clause, which is m03-t03's. Carried: #14.

## Out of scope

- Any change under `src/`. A broken property is a `decision` issue and stops Phase 3.
- The mutation campaign and the tests that kill its survivors: m03-t03.
- Fee-on-transfer and rebasing tokens: unsupported (`ROADMAP.md` § Not on the roadmap), so the
  token drop uses `MockERC20`. A no-return token is `test_tokenReturnConventions`'s.
- `DropFactory` under the handler: `create` is covered by `DropFactoryTest`, and the handler's
  drops come from it.
- A `[fuzz] seed`: rejected in `AGENTS.md` § Gotchas, and the reason holds.

## Open questions

1. **Four invariant contracts or one.** Default: four, over one abstract base, so a failure names
   its configuration and each has the full depth. The cost is four times the wall time; if the
   60-second budget cannot hold at depth 100, fold strict into a handler-drawn flag and keep two.
2. **Forced ETH** (`selfdestruct` into the drop). Default: not driven. It only raises the balance,
   which no property is weakened by, and property 3 would need a ghost for it. Say so in the handoff.
3. **Where the harness lives.** Default: `test/DropHarness.sol`. `DropStrictTest` and
   `DropFactoryTest` keep their own `setUp`; folding them in is a cleanup nobody asked for.

## Context

- `rake` `test/invariant/` at `76eeba1` and `e35ae13`, its `foundry.toml` comment above
  `[invariant]`, and its `AGENTS.md` bullets on the suite (the handler that reached nothing).
- #14 and `test/DropGas.t.sol`'s header.
- `src/Drop.sol` whole; `ROADMAP.md` decisions 1, 4, 9, 10, 21, 23, 27, 28 and 29.
- `AGENTS.md` § Gotchas on `.gas-snapshot`; the gas-snapshot row-count step in
  `.github/workflows/ci.yml`.
