# Security

> **Purpose:** Security posture for Drop's contracts: how to report a problem, what an ETH claim
> needs from the wallet it pays, and the disposition of every result the static-analysis step raises.

## Reporting a vulnerability

Report it privately, through this repository's **Security** tab → **Report a vulnerability**
(GitHub's private vulnerability reporting). Only the maintainers see the report. Please do not open
a public issue or pull request for a security problem.

Say which contract or page, on which chain, and what you saw; a transaction hash or a failing test
is the fastest route to an answer. There is no bug bounty.

## ETH claims carry no gas cap

`_push` sends ETH with `call` and forwards all remaining gas (`ROADMAP.md` decisions 21 and 37), so a
recipient that is a contract can do whatever its `receive` needs. `test/ClaimGas.t.sol` measures that
against the two wallets a drop is most likely to pay, each the canonical mainnet bytecode, etched at
its mainnet address and held to its codehash (`test/fixtures/bytecode/PROVENANCE.md`):

| recipient | smallest gas cap its `receive` needs | `claimFor`, cold |
|:--|--:|--:|
| an EOA that already exists | — | 29,840 |
| Safe v1.4.1 proxy | 4,029 | 36,169 |
| multisig.software vault clone | 404 | 32,544 |

The cap is what the call must carry on top of the 2,300-gas stipend a value transfer adds; the
`claimFor` figures are `snapshots/ClaimGasTest.json`, the call's execution gas from a state where
the drop, both wallets and both singletons are cold. A Safe costs its claimer 6,329 gas more than an
EOA, a vault clone 2,704. Both wallets also take a `claim()` they send themselves, through
`execTransaction` and `execute`. Nothing measured argues for a cap.

A recipient whose `receive` reverts or burns all the gas it is given costs no one else anything. A
`claim()` it sends itself fails and spends its own gas; a `claimFor` the owner sends fails, reverts
`PayFailed`, and spends one of the owner's transactions. The row is unchanged in both cases and stays
claimable, and no other row is touched, because every claim pays one recipient.

## Static analysis — disposition

**Slither 0.11.5** (nixpkgs, pinned in `devbox.lock`), configured by `slither.config.json` at the
repo root and run by `make slither`, the last CI step. Ported from Rake's gate (#46). **7 results**
with informational and optimization detectors excluded — **1 High, 2 Medium, 4 Low** by Slither's
own impact — and **15** with every detector on; the 8 the configuration excludes are dismissed one
line each below. All on `src/Drop.sol` as of `8ac1b73`. `fail_on: pedantic`, so an untriaged result
is a non-zero exit; `slither.db.json` carries one triage entry per row of this table, and
`make slither` refuses before running Slither when the two counts differ. A change to `src/` that
moves a result's description fails the step until the row and the entry are redone. Regenerate the
database with `devbox run -- slither . --triage-mode`; it matches results by relative source
mapping, so the absolute paths it records are noise. That mode is interactive and re-walks every
result; when a change to `src/` moves one result, replace its entry alone: run
`devbox run -- slither . --json <file>`, where the moved result is the one untriaged member of
`.results.detectors`, and put that object, unedited, in place of the stale entry. The count check
catches a miscount, not a malformed entry, so an entry is only ever Slither's own output.

**A red run blocks nothing.** This repository has no ruleset and no branch protection, so the step
is a CI check whose red the author and the reviewer read, not an enforced gate.

**7 rows for 7 results, and 7 is the whole population.** `filter_paths` filters results, not the
compilation unit: crytic-compile builds Slither's own `--skip` list from `forge config --json`, so
`scripts/forge/` is never compiled and the config's `scripts/forge/(Chunks|Seed)` clause is inert
under `make slither`; it applies only with `--foundry-compile-all`. Compiling everything in that
way (49 contracts) gives the same 7 gated and 15 full results and **zero results naming
`scripts/forge`**, so the shipped `Deploy.s.sol` and `DeployApp.s.sol` are clean and the fast
configuration loses nothing.

Line numbers are `src/Drop.sol` at `8ac1b73`, except row 5's, which moved eight lines when `Drop`
gained `version()` at its end (decision 31); the other six rows sit above that function and did not move. No result is a `fix`: no `src/` byte moves in the PR
that added the step.

| # | Detector | Location | Impact | Disposition | Why |
|---|---|---|---|---|---|
| 1 | `arbitrary-send-eth` | `_push` `:457-465`, call at `:460` | High | `design` | `to` is never chosen by an untrusted caller. `_push` has two call sites: `_claim` (`:412`) pays a listed row, which only the owner (`add`, `set`) or an owner-set operator (`credit`) can list; and `sweep` (`:333`) is `onlyOwner` and bounded to the surplus until the deadline. Paying the listed address is the contract's purpose. Both callers are `nonReentrant`, and the call forwards all gas on purpose (decision 21). |
| 2 | `uninitialized-local` | `revoke` `:228` (`sum`) | Medium | `false positive` | An accumulator whose zero start is its definition; it is subtracted from `unclaimed` after the loop. |
| 3 | `uninitialized-local` | `add` `:181` (`sum`) | Medium | `false positive` | The same: the batch total, zero before the first row, passed to `_solvent`. |
| 4 | `reentrancy-benign` | `credit` `:264-301`, writes after `_pull` `:282` | Low | `design` | The external call is `transferFrom` on the drop's own token, which the owner chose at `create`. `credit` is `nonReentrant`, as are `claim`, `claimFor` and `sweep`, the other paths that move funds; the owner's writes refuse the token as a caller, since it is not the owner. The writes after the call are what the call paid for: listing the row and raising it by the amount that arrived, so solvency holds by construction. `test_tokenReturnConventions` and `test_creditUnderfundedReverts` cover the pull's return handling. |
| 5 | `reentrancy-events` | `DropFactory.create` `:526-556`, `Created` at `:555` after `init` `:554` | Low | `false positive` | No foreign code runs: the callee is the clone the factory placed by CREATE2 a few statements earlier, delegating to the implementation the factory deployed in its constructor. `init` makes no external call; it writes storage and emits `Seeded`. |
| 6 | `timestamp` | `sweep` `:330` | Low | `design` | The deadline is a wall-clock promise, so the comparison is the point; the line already carries `forge-lint: disable-next-line(block-timestamp)`. A validator's few seconds of drift moves when the owner may sweep the whole balance by those seconds, nothing more. |
| 7 | `timestamp` | `_live` `:421` | Low | `design` | The strict deadline, the same comparison as `sweep`'s so the two agree on the block in which a strict drop closes. Same lint marker, same drift argument. |

### The 8 results the configuration excludes

All `Informational`; none is triaged in `slither.db.json`, because the configuration never raises it.

- `assembly` ×4 — `DropFactory.create` and `predict` (the PUSH0 clone and its CREATE2 address),
  `Drop._bubble` (re-throws a callee's revert data), `App._requireChunk` (`extcodesize`). Each is
  the one way to do that thing.
- `cyclomatic-complexity` — `credit` (12): the guards in the documented order and the ETH/ERC-20
  branch; splitting it would scatter the order REFERENCE.md states.
- `low-level-calls` ×3 — `_push`, `_pull`, `_balance`: the ETH send and the return-tolerant ERC-20
  calls (`test_tokenReturnConventions`), which a high-level call cannot express.
