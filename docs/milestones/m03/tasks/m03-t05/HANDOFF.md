# m03-t05 — handoff

Branch `m03/t05-fixes` · 2026-12-09 · solo mode

Every finding m03-t04 accepted is fixed with a test that fails at `8dd1aaa`: F2 and F5 in `src/Drop.sol`
(`41c7007`), and 17 front-end rows in `app/` (`1ee3e9a`). The second two-leg run, at `787c39c`
(tag `audit-2026-12-08-t05`), found nothing above Low in the contracts and two new, real issues,
both fixed after it with tests that fail at `787c39c`: F1's `credit` side was not closed (`e8deca2`),
and log topics reached unescaped attributes (FE-1, `310c956`). `SECURITY.md` § Re-run — disposition
has all 31 rows.

## Deviations

1. **The review was not clean, so by the milestone's rule this task does not retire on its own
   evidence.** The two issues the re-run found are fixed, and the code they touched has not been
   reviewed again. Ruled 2026-12-09 after the merge: the Product Owner retired the task without
   a third run.
2. **F1's first fix was wrong.** `41c7007` relied on `_solvent`'s whole-balance read to refuse a
   short delivery; with a surplus in the drop it does not. Both legs found it. `e8deca2` measures
   the pull itself, which also needed a code check before the first `balanceOf` so a codeless token
   still answers `Underfunded` (F5's test).
3. **R-01's widget half is not fixed**: the widget has no keccak and 287 bytes of budget, so it
   cannot check the clone. The re-run filed it again as FE-8.
4. **The browser steps were not run** for any front-end row; each has its node test.
5. **`make dapp-nodev` was not run**: it needs a dev chain's broadcast logs. The node suite, which
   builds the bundle, passes.
6. **The first re-run hit Codex's usage limit** and was re-run whole once it reset; nothing from the
   failed attempt is kept.
7. **The branch was rebased onto `main`** after #82 and #83 merged, so the commits the re-run read
   (`f0ba8b7`, `77416fe`, `787c39c`) are reachable through the `audit-2026-12-08-t05` tag, which is
   pushed. `SECURITY.md` cites the rebased commits.

## Baseline, at the branch head

- `forge test`: 158 passed (16 suites); `node --test`: 301 passed.
- `forge snapshot --check --no-match-test 'testFuzz_'` clean; `snapshots/ClaimGasTest.json` moved
  by 3 gas on each row (`_moved`); `snapshots/DropGasTest.json` did not move.
- `make slither`: 0 untriaged; five `slither.db.json` entries replaced with Slither's own output,
  and § Static analysis's rows moved to the new lines.
- `make check`: every test `SECURITY.md` names exists.

## For `shared`

- The front-end pass ran by hand a second time, with the same driver; moving it into the runner is
  still the open item from m03-t04.
