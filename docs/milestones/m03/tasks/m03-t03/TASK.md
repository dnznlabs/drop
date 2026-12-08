# m03-t03 — The mutation campaign

Milestone: [M03](../../MILESTONE.md) · Phase: 2 — The code the review will read

When this is done, a `slither-mutate` campaign has run over `src/` against the whole suite m03-t01
and m03-t02 left, its logs are committed under `audits/mutation/<sha>/`, and every mutant the suite
did not catch is either killed by a test added for it or has a row in `SECURITY.md` § Mutation saying
why it is equivalent or accepted. This is criterion 3's last clause and decision 35 (D5, ruled
"now"). Nothing under `src/` moves: **a survivor that exposes a promise `src/` fails to keep is a
stop, a report and a `decision` issue, not a fix.**

**Roles.** Solo mode, as m03-t01 and m03-t02. Plan and build are in one PR, at the Product Owner's
request in session on 2026-12-07 ("just do it here").

**Gate.** m03-t01 (#72) and m03-t02 (#73) merged. Branch `m03/t03-mutation` from `origin/main` at
`0469730`, in its own worktree, because the tool edits `src/` in place for hours.

**Baseline.** `0469730`: `forge test` 129 passed across 13 suites in about 17 s wall;
`slither-mutate` 0.11.5 is on devbox's path; `audits/` does not exist; no make target mentions
mutation.

## Plan

### Step 1 — `make mutate`

From `rake`'s `mk/10-forge.mk` at `a5ab262`: the same two invocations, `--test-cmd 'forge test'`,
`--timeout 300` (the default 30 s is under a slow mutant's compile plus the suite), and a second
run naming `DropFactory` alone into a sibling directory, since it is declared after `Drop` in
`src/Drop.sol` and the tool drops it silently otherwise. Moved into `tools/mutate.sh` behind a
`mk/45-mutate.mk` fragment, because the logs need a provenance header in `rake`'s shape (commit,
branch, command, versions, host, start, wall time, exit) and because `rake`'s `tee` into the output
directory writes to a file the tool's `rmtree` deletes under it. The script restores
`snapshots/*.json`, which `forge test` rewrites under each mutant.

### Step 2 — The campaign

Run on `0469730` before any test is added, so the log is the suite as merged. The `<sha>` is that
commit; criterion 3 accepts it while `src/` is unchanged to the review commit. After the run,
`git status src` must be clean.

### Step 3 — Every survivor

The tool writes a mutated source only for a mutant the suite stayed silent on, so
`audits/mutation/<sha>/` *is* the survivor list. For each, in order of the contract's lines:

- **Killable**: a test that fails on the mutant and passes on `src/`, added to the suite file the
  behaviour belongs in, named for what it pins. Verified by applying the mutant's patch and running
  the one test red, then green on `src/`.
- **Equivalent**: the mutant computes the same observable behaviour (a comment, a
  `>=` where equality is unreachable, a redundant guard). A row saying why.
- **Accepted**: observable but not worth a test (a revert reason's wording no consumer reads). A row
  saying why.

A survivor that shows `src/` wrong is the stop above.

### Step 4 — The record

- `SECURITY.md` § Mutation in `rake`'s shape: the score per contract and overall in the tool's
  `N caught of M`, compile failures and attempted, why there are two logs, then one row per survivor
  (`file:line`, the mutation, the disposition, the test that kills it or the reason).
- The campaign is not re-run after the tests are added; the rows name each test, and the step-3
  red/green is the evidence. A later campaign would be its own directory.
- `AGENTS.md`: a bullet for `make mutate` beside `make slither`. `MILESTONE.md`'s row. `HANDOFF.md`.
- `.gas-snapshot` regenerated if a test was added.

## Acceptance criteria

1. `audits/mutation/0469730/campaign.log` and `campaign-factory.log` exist with their headers, each
   `exit: 0`, and the second shows mutants on `DropFactory`'s lines.
2. `git status src` is clean and `git diff origin/main -- src` is empty.
3. Every file under `audits/mutation/0469730*/` other than the logs and `patches_files.txt` has a
   row in § Mutation, and the row count equals the survivor count stated there.
4. `forge test`, `forge snapshot --check --no-match-test 'testFuzz_'`, the node tests and
   `make slither` pass; CI is green.

## Out of scope

- Raising a score for its own sake: a survivor needs a test or a reason, not both.
- Coverage floors (`rake` decision 56's other two additions): not asked by criterion 3.
- Any `src/` change: a finding goes to a `decision` issue.

## Context

`rake` `SECURITY.md` § Mutation (92 survivors of 847 compiling, all dispositioned, no § Stop) and its
`audits/mutation/e770054/` are the shape. `MILESTONE.md` criterion 3 and decision 35.
