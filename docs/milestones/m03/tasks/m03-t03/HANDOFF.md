# m03-t03 — handoff

Branch `m03/t03-mutation` · 2026-12-08 · solo mode

A `slither-mutate` campaign ran over `src/` on `main` at `0469730` against the whole suite: **883 of
986 compiling mutants caught, 103 survivors**, and every survivor has a row in `SECURITY.md`
§ Mutation. 35 are killed by 17 tests (13 new in `test/DropMutation.t.sol`, 4 from `rake`'s
`test/App.t.sol` at `a5ab262`) and 68 are equivalent, each with its reason. No survivor showed `src/`
wrong, so there is no stop and no `decision` issue. Nothing under `src/` moved.

**Where the figures come from.** Measured 2026-12-07/08 in the worktree `/dnznlabs/drop-t03`
through `devbox run --` (forge 1.7.1, solc 0.8.34, slither 0.11.5), on a 10-core host. Each log
under `audits/mutation/0469730/` opens with its own provenance.

**Baseline**, `0469730`: `forge test` 129 passed across 13 suites in 17 s; no `audits/`; no make
target mentioned mutation.

## Step 1 — `make mutate`

`mk/45-mutate.mk` calls `tools/mutate.sh`: `rake`'s two invocations (`mk/10-forge.mk` at
`a5ab262`), the same `--test-cmd 'forge test' --timeout 300`, the second naming `DropFactory` alone
into the sibling `0469730-factory/`, which is empty because the factory had no survivor. Two
departures from `rake`'s target, both in the script's header:

- **The log is written aside and moved in.** `rake`'s target `tee`s into the output directory, but
  `slither-mutate` `rmtree`s that directory when it starts
  (`slither/tools/mutator/__main__.py:243-245`), so the tee writes to a file that is deleted under it.
  `rake`'s committed logs carry a hand-written header, which suggests they were assembled the same way.
  This is worth a `rake` issue; none is filed from here.
- **The header is written by the script** (commit, branch, command, versions, host, start, wall
  time, exit), in the shape of `rake`'s `campaign.log`. The campaign itself ran from a scratch copy of
  the script, whose only differences are absolute paths and `devbox run --` before each tool.
- `snapshots/*.json` are restored at the end, because `forge test` rewrites them under each mutant.

## Step 2 — the campaign

| run | wall | mutated lines |
|:--|--:|:--|
| `Drop,DropFactory,App` | 20,552 s (5 h 43 min) | `App`, then `Drop` up to `:485` |
| `DropFactory` | 856 s | `:496`–`:576` |

The first run listed `DropFactory` under `Preparing to mutate contracts` and emitted no section for
it, the same gap `rake` found. `git status src` was clean after both.

## Step 3 — every survivor

- **`App`: 37**, the same 37 `rake` dispositioned at `e770054`, because `src/App.sol` is
  byte-identical to `rake`'s. `test/App.t.sol` is now `rake`'s at `a5ab262`, which adds exactly the
  four tests that kill 10 of them (`test_setChunksRevertsWhenLocked`, `test_setVersionSetsAndEmits`,
  `test_multiSegmentWidgetPathIs404`, `test_documentMutatorsEmitTheirCounts`); the other 27 keep
  `rake`'s reasons.
- **`Drop`: 66.** 25 killed by the 13 tests in `test/DropMutation.t.sol`, 41 equivalent.
- **`DropFactory`: 0.**

Two mocks are new in `test/mocks/Mocks.sol`: `ProbingRecipient`, which re-enters and keeps the
answer without reverting (`ReentrantRecipient` cannot tell `Locked` from `NothingToClaim`), and
`WideWordToken`, whose transfer answers a word above 2^128.

**Every kill was proved.** Each of the 35 survivor files was copied over its source and its named
test run alone: 35 of 35 fail on the mutant, and all pass on `src/`. One test per survivor, run in `DropMutationTest` or `AppTest`. The campaign was not re-run;
`SECURITY.md` says how to re-run one row.

The finding worth reading: **`test_reentrantClaimReverts` never tested the lock.** `_claim` zeroes
the row before it pays, so a re-entered `claim()` fails `NothingToClaim` with the lock gone, and the
test's comment ("hits `Locked`") was true of the code, not of anything the test asserted. The CEI
order is a second defence, so this was a missing test rather than a missing guard.

## Deviations

- Plan and build in one PR, at the Product Owner's request.
- The script, not the make recipe, holds the invocations (Step 1).

## Acceptance criteria

1. Both logs exist with headers, `exit: 0`; the factory's shows `:496`–`:576`. **Met.**
2. `git diff origin/main -- src` is empty. **Met.**
3. 103 survivor files, 103 rows, the count stated in § Mutation. **Met.**
4. `forge test` 146 passed across 14 suites; `.gas-snapshot` regenerated, 144 rows, equal to the
   derived count, and only `AppTest`'s rows moved besides the 17 new; `forge snapshot --check`,
   `forge fmt --check`, the node tests (266) and `make slither` pass; no `warning[` or `Warning (`.
   **Met**, CI on the PR.
