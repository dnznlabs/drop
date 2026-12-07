# m03-t02 — handoff

Branch `m03/t02-invariants` · 2026-12-06 · solo mode

`test/invariant/` holds a stateful suite over `Drop`: `DropHandler` drives the drop's thirteen
state-changing entry points over four configurations (ETH and token, strict and not), and ten
properties hold after every call at `runs = 256`, `depth = 100`, in 20 s on this host. Each property
fails on a one-line fault planted for it. `DropTest` is two contracts over a shared harness. The
one-line edit #14 names **no longer throws on `main`**, so the split is preventive rather than a fix
(§ Deviations). Nothing under `src/` moved.

**Where the figures come from.** Measured on 2026-12-06 on this branch, through `devbox run --`
(forge 1.7.1, solc 0.8.34), on a 10-core host. The method is `rake`'s `test/invariant/` and its
`foundry.toml` comment, read from `rake`'s tree at `a5ab262`, which contains `76eeba1` and
`e35ae13`.

**Baseline**, `main` at `6ced06d`, before the first edit: `forge test` 79 passed across 5 suites;
`grep -c 'function invariant_' -r test/` 0; no `[invariant]` block; `test/Drop.t.sol` 1,140 lines,
one contract; `.gas-snapshot` 77 rows, one per non-fuzz test; `snapshots/DropGasTest.json` 12 keys.

## Step 1 — the split

`test/DropHarness.sol` (abstract: `T0`, the actors, `setUp()`, the helpers, every `private` made
`internal`), `test/Drop.t.sol` (`DropTest`, 17 tests, through `test_creditedEntryUnderOwnerPowers`),
`test/DropGuards.t.sol` (`DropGuardsTest`, 7 tests, from `test_initOnceFactoryOnlyAndNameSetOnce`).
No test renamed, added, removed or edited: the 26 names are identical, and the three files' code lines
sorted against `main`'s differ only in the `contract`, `import`, `pragma` and closing-brace lines.
`forge test --list` names the same 79.

| Build | Result |
|:--|:--|
| `main`: `vm.deal(address(this), 1_000 ether);` deleted from `DropTest.setUp()` | `Compiler run successful` — **#14 does not reproduce** |
| `main`: `eve = makeAddr("eve");` deleted (the issue's line 46) | `Compiler run successful` |
| `main`: `vm.warp(T0);` deleted | `Compiler run successful` |
| split: the `vm.deal` line deleted from `DropHarness.setUp()` | `Compiler run successful` |
| split: `DropTest` + one trivial test | `Compiler run successful` |
| split: `DropTest` − `test_addExistingReverts` | `Compiler run successful` |
| split: `DropGuardsTest` + one trivial test | `Compiler run successful` |
| split: `DropGuardsTest` − `test_revokeThenSetRelists` | `Compiler run successful` |

`.gas-snapshot` was regenerated: all 24 rows of the old `DropTest` changed contract or figure (each lost 36 to 723
gas, the harness's dispatch), and `snapshots/DropGasTest.json` did not move.

## Steps 2 and 3 — the handler and the properties

`test/invariant/DropHandler.sol`: one function per entry point, each one call into the drop (`seed`
on a token drop is a token transfer, as the plan allows). Actors: owner, next owner, stranger, two
operators, five recipients (three EOAs, `RejectingRecipient`, `ReentrantRecipient`), a sweep sink —
disjoint, so each recipient's balance is exactly what it claimed. Every drop call is in `try`/`catch`;
a caught refusal whose selector is not one of `Drop`'s twelve errors counts as `unexpected`, and
`afterInvariant` fails on any. **Ghosts follow the spec, not the drop**: a success the rules forbid
(wrong caller, frozen, nothing due) leaves the ghosts unchanged, so the divergence is what a property
reads. `test/invariant/Drop.inv.t.sol` holds the ten properties in an abstract base and one contract
per configuration.

The ten are the plan's table, in order: `invariant_unclaimedIsWhatIsDue`,
`invariant_balanceCoversUnclaimed`, `invariant_conservation`, `invariant_totalClaimed`,
`invariant_listing`, `invariant_rowsMatchGhosts`, `invariant_frozen`, `invariant_owner`,
`invariant_strictPastDeadlinePaysNothing`, `invariant_lockNotHeldAtRest`. Property 10 runs on a state
snapshot and sends two guarded calls in one transaction (two zero sweeps by the owner, or two due
claims on a renounced drop), since transient storage is cleared between the fuzzer's transactions
and only a second call in the same one can see a lock left held.

## Step 4 — the budget, and CI

| depth | wall | CPU |
|--:|--:|--:|
| 50 | 9.7 s | 35 s |
| 100 | 20.4 s | 82 s |
| 200 | 39.2 s | 145 s |
| 500 | 100.1 s | 369 s |

All forty pass at every depth. **`depth = 100`**: 200 fits the 60 s budget by only 1.5 times on a
10-core host, and CI's runner has fewer. The table is the comment above `[invariant]`.

**`.gas-snapshot` keeps the invariant rows.** `forge snapshot --check --no-match-test 'testFuzz_'`
exits 0 under the default seed, `--fuzz-seed 12345` and `--fuzz-seed 777` (117 rows, 40 of them
invariant rows reading `runs: 256, calls: 25600, reverts: 0`). CI's row count now greps
`^\s+(test|invariant_)` and derives 117. Cost: a snapshot regeneration and CI's snapshot step each
run the invariant suite once more (about 20 s here).

## One recorded campaign per configuration

`INV_SUMMARY=1 … --match-test invariant_conservation`, summed by `tools/invsum.sh`. forge's `-vv`
call summary for the same campaign: every selector's `Reverts` column reads **0** in all four.
Configurations draw the same counts because they share the fuzz seed.

| entry point | drawn | ETH | ETH strict | token | token strict |
|:--|--:|--:|--:|--:|--:|
| `add` | 2,017 | 355 | 307 | 345 | 323 |
| `set` | 1,959 | 523 | 404 | 539 | 383 |
| `revoke` | 1,981 | 218 | 216 | 176 | 180 |
| `claim` | 1,903 | 331 | 264 | 451 | 349 |
| `claimFor` | 2,009 | 299 | 227 | 427 | 322 |
| `credit` | 1,948 | 814 | 677 | 858 | 675 |
| `seed` | 2,045 | 2,045 | 2,045 | 2,045 | 2,045 |
| `sweep` | 2,015 | 1,431 | 1,414 | 1,412 | 1,426 |
| `setOperator` | 1,938 | 1,664 | 1,668 | 1,647 | 1,661 |
| `freeze` | 1,964 | 24 | 23 | 23 | 23 |
| `transferOwnership` | 1,960 | 1,787 | 1,787 | 1,778 | 1,795 |
| `acceptOwnership` | 1,985 | 278 | 280 | 280 | 270 |
| `warp` | 1,976 | 1,976 | 1,976 | 1,976 | 1,976 |

The cells are calls the drop accepted; the rest were refused and counted, except `freeze`, of whose
draws about 1,940 were skipped by the one-in-64 gate. Every entry point was accepted in every
configuration. Of 257 runs per configuration, 23 or 24 ended frozen, 27 to 30 renounced, and 158 to
168 ended past the deadline. `add`, `revoke` and `claim` land least: with five recipients a row is
soon listed, revoked out or claimed out, and those refusals are the drop working.

## Step 5 — one planted fault per property

Each a one-line change to `src/Drop.sol`, run against one configuration, restored; never committed.

| # | Fault | Configuration | Property that failed | Shortest sequence |
|--:|:--|:--|:--|:--|
| 1 | `revoke` drops `unclaimed -= sum;` | ETH | 1 | seed → add → revoke |
| 2 | `_solvent` drops its `Underfunded` refusal | ETH | 2 | add |
| 3 | `_claim` pushes `due + 1` | token | 3 (and 2) | credit → seed → claimFor |
| 4 | `_claim` computes `t = totalClaimed` | ETH | 4 | seed → add → claimFor |
| 5 | `add` drops its `AlreadyListed` refusal | ETH | 5 (and 1, 4, and `afterInvariant` on underflow panics) | seed → add → add |
| 6 | `set` keeps `revokedAt` | ETH | 6 (and 7) | seed → add → revoke → set |
| 7 | `credit` drops its `TableFrozen` guard | ETH | 7 (and 3, 4, 5, 6) | freeze → credit |
| 8 | `acceptOwnership` checks `msg.sender == address(0)` | ETH | 8 (and 2, 3, 4, 5, 6) | acceptOwnership |
| 9 | `_live` never refuses | ETH strict | 9 | warp ×4 → seed → add → warp → claimFor |
| 10 | `nonReentrant` drops `locked = false;` | ETH | 10 | seed → add → claim → add → revoke |

## Deviations

- **#14 did not reproduce on `main`.** The baseline's red-before failed: deleting the `vm.deal` line,
  the issue's line 46 and `vm.warp(T0);` from `DropTest.setUp()` at `6ced06d` all build. `DropTest`
  has changed since the issue was filed, which is enough to move a `via_ir` assembler limit. The split
  was done as planned and every probe builds; the PR can close #14 as no longer reproducing and
  prevented, not as fixed.
- **Not committed.** Step 1 was meant to be its own commit; the split alone is saved as
  `/tmp/claude-1000/s/447667389200/step1.patch` for that commit (scratchpad, not durable).
- **Rare gates go through a hash.** `dice % 64 == 0` landed about one draw in fifteen, because the
  fuzzer draws 0 and edge values far more often than uniform; the same bias kept `warp` small, so
  only one run in ten crossed the deadline. Both now hash the input. The deadline is three days, not
  seven.
- **Added beyond the plan:** `tools/invsum.sh` and a write permission for `out/invsum.log` in
  `foundry.toml`, because forge's `-vv` prints only the last run's logs and criterion 3 needs a whole
  campaign's counts; `afterInvariant` fails on a refusal that is not one of `Drop`'s errors.
- **Forced ETH is not driven** (open question 2's default): it only raises the balance, and property 3
  would need a ghost for it.

## Acceptance criteria

1. Met: 79 tests across `DropTest` and `DropGuardsTest` and the rest; the deletion and the four probes
   build (above), with the caveat that the deletion also built before the split.
2. Met: 40 pass in 20.4 s; the table is in `foundry.toml`.
3. Met: `Reverts` 0 for every selector; the table above.
4. Met: ten rows.
5. Met: `testFuzz_solvencyAcrossInterleavings` unchanged (it is in `DropTest`, byte-identical) and
   passes.
6. Met: the check exits 0 under three seeds; CI's count derives from `forge test --list`.
7. Met: `src/` and `app/` untouched; `snapshots/DropGasTest.json` unchanged.
8. Met locally: `forge build --force` 0 warnings, `forge fmt --check` 0, `forge lint` 0 warnings,
   `make slither` 0 results. CI not yet run. #14 to be closed by the PR.
