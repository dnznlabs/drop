# m01-t03 — handoff

PR: [#25](https://github.com/dnznlabs/drop/pull/25) · Branch: `m01/t03-definition-of-done` · 2026-11-15

Decision 3's ruling went in first, as the plan ordered it: `bool public strict`, set once in
`init`/`create` with no setter, gating `claim`, `claimFor`, `credit`, `add` and `set` with a new
`Expired()` once `block.timestamp > deadline`, and `Snapshot.strict` directly after `frozen`. Slot 0
had five free bytes after `initialized`, so the flag landed at offset 26 and nothing below it moved.
Everything after that measures or documents the ABI the amendment produced: `DropStrictTest` pins the
deadline boundary on both sides, `DropGasTest` measures `add` into a committed
`snapshots/DropGasTest.json`, `.gas-snapshot` was regenerated and CI's row count now comes from
`forge test --list` instead of a hand-edited constant, `tools/abi-vectors.sh` writes thirteen `cast`
fixtures that `test/abi.test.mjs` holds `app/src/eth.js` to, and `docs/REFERENCE.md` describes the
whole surface with `test/docs.test.mjs` failing when it drifts. Eight commits, in the plan's order:
`b75fa43`, `9d0480e`, `8c771fa`, `faf7695`, `5dbc497`, `3c19d01`, `45f92a7`, `3fa13e2`.

Every figure below was measured on this machine on 2026-11-15 through `devbox run --` (forge
`1.7.1-dev`, solc `0.8.34`) at `3fa13e2`, the last commit touching code, docs or CI — `git diff
--stat 3fa13e2..HEAD -- src test scripts tools .github AGENTS.md docs/REFERENCE.md .gas-snapshot
snapshots` is empty, so this handoff is the only thing added after it.

## Acceptance criteria

| AC | Result | Evidence |
|:---|:-------|:---------|
| 1 | pass | `forge build --force`: exit 0, `Compiling 38 files with Solc 0.8.34`, `grep -c 'Compiler run successful'` → `1`, `grep -c 'Warning ('` → `0`, `grep -c 'warning['` → `0`. `forge fmt --check` exit 0, no output. `forge lint` exit 0, **zero findings** (`grep -c 'warning\[\|note\['` → `0`) — but not literally silent: it prints `No files changed, compilation skipped`, so "prints nothing" is read as "reports no finding". `grep -ci '^import' src/Drop.sol` → `0` |
| 2 | pass | `snapshot` components → `["token","owner","name","deadline","frozen","strict","balance","unclaimed","count","page"]`. Storage layout: `strict` slot 0 offset 26, `pendingOwner` slot 1 offset 0. `forge inspect Drop methods` → `init(address,address,string,uint32,bool)` and `strict()`; `forge inspect DropFactory methods` → `create(string,address,address,uint32,bool,bytes32)`. `Expired` in the ABI errors → `1`; `grep -c 'error Expired' src/Drop.sol` → `1`; `grep -c '_live()' src/Drop.sol` → `5`. Selectors by `cast sig`: `Expired()` `0x203d82d8`, `init` `0x5dda90c4` (was `0xa09d579e`), `create` `0xc644f911` (was `0xdf9ffa9e`) — the plan's figures exactly |
| 3 | pass | After `forge build --force`: `--list --match-contract DropStrictTest` → `7`, `DropGasTest` → `3`, `--match-contract Drop` → `37`. `forge test` → `Ran 5 test suites … 64 tests passed, 0 failed`. All ten names are the ones steps 3 and 4 list |
| 4 | pass | `git diff origin/main --numstat -- test/Drop.t.sol` → `8 8`. #14 not tripped: the head compiles, 38 files, `Compiler run successful!`. The eight lines are the two helpers, two direct `factory.create` and four `.init` calls |
| 5 | pass | `git ls-files snapshots/DropGasTest.json` prints it; keys `add_1`, `add_10`, `add_100`. `FORGE_SNAPSHOT_CHECK=true devbox run -- make test` exit 0. Against a planted `"add_1": "1"`: `[DropGasTest] Failed to match snapshots: Error: Snapshots differ from previous run` — `forge test` exit **1**, `make test` exit **2** (see § Deviations 3). Restored from a scratch copy, `md5sum` equal, `make test` exit 0 again |
| 6 | pass | `forge snapshot --check --no-match-test 'testFuzz_'` exit 0; `grep -c '' .gas-snapshot` → `62`; `grep -c testFuzz .gas-snapshot` → `0`; `forge test --list --no-match-test 'testFuzz_'` → `62`, the same number |
| 7 | **pass locally; CI pending the PR** | `ci.yml`'s `test` step carries `FORGE_SNAPSHOT_CHECK: "true"`; `grep -c 'ne [0-9][0-9]' .github/workflows/ci.yml` → `0`; `grep -c 'silently ignores'` → `0` in both `ci.yml` and `AGENTS.md`. The step body run as a script: clean → `rows=62 fuzz=0 want=62`, exit 0. One `DropGasTest` row deleted → exit **1** on `No matching snapshot entry found for "DropGasTest::test_addCost1Entry()" in snapshot file`, and **no `rows=` line printed**, so it aborts before the count — which is the direct disproof of the sentence this task deletes. A planted `DropTest:testFuzz_x() (gas: 1)` row → `rows=63 fuzz=1 want=62` and exit **1** on `::error::.gas-snapshot must hold one row per non-fuzz test (62) and no testFuzz row (got 63 / 1)`. `.gas-snapshot` restored from a scratch copy, `md5sum` equal. **CI green on the PR is the one clause not verifiable here: the PR is not open** (the task brief reserved opening it) |
| 8 | pass | `tools/abi-vectors.sh` is mode `100755`; `devbox run -- tools/abi-vectors.sh` prints `abi-vectors: wrote 13 files to test/fixtures/abi`. A second run on a clean tree left `git status --porcelain` empty. `sort test/fixtures/abi/selectors.txt` against the sorted `forge inspect … methods --json` lines of both contracts: `diff` exit 0, 26 lines each side. `grep -c 'strict()'` → `1`. `credit`'s selector reads `0xef6506db`, decision 25's |
| 9 | pass | `node --test test/*.test.mjs` exit 0, `tests 27 / pass 27 / fail 0`; the glob expands to `test/abi.test.mjs test/docs.test.mjs test/inline-scripts.test.mjs`, which pass 9 / 10 / 8 individually. `grep -c '^test(' test/abi.test.mjs` → `9`; `grep -c '^test(\|^  test(' test/docs.test.mjs` → `7` |
| 10 | pass | Functions 23, events 11, errors 12, factory members 6 by `forge inspect … abi --json`; the reference's tables hold exactly 23 / 11 / 12 / 6 rows, and `comm -23` of ABI names against table names is empty for all four. The `solidity` block against `sed -n '15,35p' src/Drop.sol \| sed 's/^    //'`: `diff` exit 0, 21 lines each side |
| 11 | pass | § Gas carries `114,461` / `735,741` / `6,948,612` with separators and **`69,031 gas`** in bold, stated as `(add_100 − add_10) / 90`; `Measured at \`b75fa43\` on 2026-11-15`, and `git log -1 --format=%h -- src/Drop.sol` → `b75fa43`. `grep -ci '22k' docs/REFERENCE.md` → `0`; `grep -ci 'replaces' docs/REFERENCE.md` → `1` |
| 12 | pass | `grep -ci dropfactory AGENTS.md` → `2` (was `0`); `grep -c 'implementation()(address)'` → `1`; `grep -c 'and no \`Warning (\` line'` → `1`. The diff is confined to the two named sections — § Gotchas is lines 56–89 and § Contracts and the dev chain 90–122, and the three changed ranges are 69–73, 93–111 and 120 (see § Deviations 4) |
| 13 | pass | On a fresh `git clone` of this checkout at `3fa13e2`: `ls lib/forge-std \| wc -l` and `lib/solady` → `0` and `0`; `forge build --force` printed `Missing dependencies found. Installing now...` then `Cloning into …/lib/forge-std` and `…/lib/solady`, `Compiling 38 files`, `Compiler run successful!`. `git status --porcelain` empty after each of `forge build --force`, `forge test` (`64 tests passed`), `forge snapshot --no-match-test 'testFuzz_'` and `make deploy` (exit 0) — so `.gas-snapshot` and `snapshots/DropGasTest.json` were both rewritten byte-identically. `node --test` 27/27. `diff foundry.lock` against this checkout: `LOCK IDENTICAL`. `make addresses` printed exactly two lines, `App` and `DropFactory`, with no `(no code …)` note. `cast call <featured> "strict()(bool)"` → `false`. Clone deleted |
| 14 | pass | `git diff --stat origin/main` names 27 files and nothing else — the files step 10 lists, this handoff being the 28th. No path under `app/`, `mk/`, `procs/`, `Makefile`, `foundry.toml`, `README.md`, `docs/ROADMAP.md`, `docs/milestones/m01/MILESTONE.md`, `scripts/forge/Deploy*`, `test/App.t.sol` or `test/mocks/` is touched. `git status --porcelain` empty |

**Dev-chain figures, step 9, at `3fa13e2`** — `docs/REFERENCE.md` § Verifying a deployment quotes the
sizes and the clone shape; t02's `0x1940d96e…9a1E` and 6,881 bytes are historical from step 2 on.
Factory `0x2BE47b89368b77E4795E9347D13f36D9d9bAb9Bc` (997 bytes), implementation
`0xaED6DC9EC56aD6f801e81dB774B8b9e079284D8f` (7,107, matching `forge build --sizes`), featured drop
`0xE2EBff0449156880Bf18EA2c980Bdbf730471Db4` (45 bytes). Its code is
`0x5f5f365f5f37365f73aed6dc9ec56ad6f801e81db774b8b9e079284d8f5af43d5f5f3e6029573d5ffd5b3d5ff3`,
which is the documented PUSH0 proxy with the implementation's address inside it, checked by
reconstructing the string rather than by eye. Sizes read with `cast codesize`, not `cast code | wc
-c`, which counts hex characters.

Tree-wide secret scan: the repo's own `betterleaks-tree` hook, `scanned ~3906659 bytes (3.91 MB)`,
`no leaks found`.

## Deviations from the plan

1. **The PR body carries `Closes #24`, not `Closes #15`.** The plan says `#15` twice (its opening
   paragraph and § Context), but #15 was closed on 2026-11-15 at 21:52 UTC as `COMPLETED`, before
   this branch started; `Closes #15` would be a no-op. #24 is the issue that assigns this task and
   asks for exactly that keyword, and `roles/engineer.md` § Output says the PR closes the task's
   issue. The task still does #15's work — step 5 and step 8 — and the commits say so.
2. **Diff checks read `origin/main`, never bare `main`.** Local `main` in this worktree's repository
   is stale at `2ea4f5e` (the m01-t01 docs merge), an ancestor of `origin/main` and 3,637 lines
   behind it, so every `git diff main` in the plan would have compared against a tree from before
   t01's code landed. #24 warned of this. `origin/main` is `beb4a16`; I re-checked the AC table's
   baseline myself, and `git diff a802b6c beb4a16 -- src test scripts .github AGENTS.md
   .gas-snapshot` is empty, so the "On `main` today" column still describes the code this branch
   starts from. Every step-1 figure it predicts was confirmed before any edit.
3. **AC 5's exit code is 2 through `make`, 1 through `forge`.** The plan states "exit 1, through
   `devbox run -- make test`". Measured, those are two different numbers: `forge test` exits 1 and
   `make test` exits 2, which is make's own convention for a failed recipe. Both are non-zero, so
   the gate works and CI fails on it either way; the criterion's substance holds and only its
   figure was wrong.
4. **`AGENTS.md` is three hunks, not two.** Step 8's check predicts two. § Contracts and the dev
   chain needs two separate edits — the new bullets near the top and the `Warning (` sentence in the
   last bullet — and they sit nine lines apart, so git emits them as separate hunks. AC 12's own
   wording is "confined to" the two sections, which is what I verified.
5. **`test/DropFactory.t.sol` has fifteen call sites, not sixteen.** The plan says "twelve `create`
   and four `init`" in step 2 and "its sixteen call sites" in step 10; measured, the file holds
   twelve `create` and **three** `init` calls. All fifteen were edited; no AC counts this file's
   diff, so nothing else moves.
6. **Two wordings in § Gas.** The plan's step 7 asks the section to say the overview's "~22k per new
   entry" is replaced, while AC 11 requires `grep -ci '22k' docs/REFERENCE.md` → `0`. I kept the
   criterion and named the old estimate without its literal string, describing what it counted (the
   three cold slots at 22,100 gas each) and that it came to about a third of the measurement.
   Separately, the plan asks the section to say 200 recipients is "two transactions on a 30M-gas
   chain"; the derived figure is about 13.9M gas, which fits in one 30M block, so writing "two
   transactions" as arithmetic would have been false. It is written as the practical shape instead:
   under a 30M block but close to half of it, so a list that size is sent as two `add` transactions
   in practice.
7. **The whole-test `.gas-snapshot` rows are 21 gas above the plan's stub figures** (245,212 /
   872,608 / 7,147,788 against 245,191 / 872,587 / 7,147,767), while the three `add` call figures
   match it exactly. That is the harness sensitivity the plan cites as its reason for choosing
   `vm.snapshotGasLastCall` over `gasleft()`: my `DropGasTest` is not byte-identical to the stub's,
   and the whole-test row includes the harness while the cheatcode's figure does not.

## Decisions

The plan's four open questions, each taken on its stated default; none needed the Product Owner.

1. **Where `FORGE_SNAPSHOT_CHECK` lives** — default taken: `env` on CI's `test` step only. `mk/` is
   out of scope, and the local drift did not bite: `forge test` rewrites
   `snapshots/DropGasTest.json` byte-identically unless a figure really moved, so `git status` stays
   clean on an unchanged contract. Nothing to raise.
2. **The `Gas` table's rows** — default taken: 1 / 10 / 100. The curve is linear to within a gas per
   entry across that range, so a fourth row at 200 would be arithmetic the section already labels as
   derived.
3. **The `snapshot.return` fixture's content** — default taken: the featured drop as `Seed.s.sol`
   leaves it, one claimed, one revoked and one open with `strict` false, so the fixture doubles as a
   reading of what M02's first screen decodes.
4. **`Expired` in `credit` before or after the `frozen` check** — default taken: after, so the order
   is operator, frozen, expired. A frozen-and-expired strict drop reports `TableFrozen`, the
   condition the owner chose first and the one with no remedy. `test_strictMutationsAfterDeadlineRevert`
   does not distinguish the two orders; the ordering is pinned by the comment at the call site.

Two further choices inside the plan's latitude. The `strict` tests were checked for the one way this
task could pass for the wrong reason: with `via_ir`, a cached `block.timestamp` can fold across a
`vm.warp`, so every timestamp derives from the `T0` constant, and as a control I flipped `_live()`'s
comparison to `>=` and confirmed `test_strictClaimAfterDeadlineReverts` fails — the deadline-block
assertion really measures the boundary. The same question applied to the oracle test, where a
vacuous byte comparison would pass silently: flipping one byte of `setOperator.calldata.hex` fails
the case that reads it. Both plants were restored by path, never by `git checkout -- .`.

## Discoveries

- `.gas-snapshot` still has no trailing newline (t01's discovery, re-confirmed): `wc -l` reads 61
  where `grep -c ''` reads 62, which is why every count here uses `grep -c ''`.
- `forge lint` is not literally silent even with no findings — it prints `No files changed,
  compilation skipped`. AC 1's "print nothing" only holds for `forge fmt --check`.
- `betterleaks` is not a devbox package in this repo, so `devbox run -- betterleaks dir .` fails
  `not found`. The tree scan is already provided for: `.pre-commit-config.yaml` carries a
  `betterleaks-tree` hook at the `manual` stage running `betterleaks dir . --redact --verbose`, and
  its own comment records why the `--all-files` form scans nothing. Run it with `pre-commit run
  --hook-stage manual betterleaks-tree --all-files`, and read the `scanned ~N bytes` line — a scan
  that measured nothing passes too.
- An anvil was already listening on 8545 during this task, so the dev-chain work used 8597 and left
  it alone. Worth knowing for any task that assumes the default port is free.
- `devbox run` resolving to the project root rather than the caller's cwd did not bite in the clean
  clone: the clone carries its own `devbox.json`, and the `Running script "forge" on …/drop-clean`
  line confirms it ran there. A scratch directory without a `devbox.json` would have been measured
  as this branch.

## Open questions

None. The four the plan listed are answered above on their defaults.

One item is not a question but is outstanding: AC 7's last clause asks for CI green on the PR, and
the PR is not open — the task brief reserved opening it. Everything AC 7 can show locally is shown.
