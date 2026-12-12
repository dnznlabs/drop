# m04-t01 — handoff

PR: #128 · Branch: `m04/t01-close-out` · 2026-12-12

Live: on merge. Markdown only; nothing users receive changes, and no byte under `src/` or `app/` moves.

I re-ran M04's eleven criteria on `98d7a28` and recorded them in `MILESTONE.md` § Re-run at close-out. After `main` was merged in with #126's amendment, all eleven hold, 10 on the architect's second cold follow. The list of M04's runbook changes for M05, with criterion 3's M05 answer, is under § Phases, Phase 5. The criterion 9 device clause, decisions 48 and 49, the signoff line, the Android line and the vault wording are done as steps 4 and 5 say. #116 is relabelled `m05`. `RUNBOOK.md` gains § Setting up an anvil, for the three commands the cold follow found missing (step 6). The roadmap row and status line read **done 2026-12-12** (step 8).

## Acceptance criteria

Figures measured at `98d7a28` with forge 1.7.1-dev and node v24 from `devbox.json`; chain reads at Sepolia block 12,324,389 and Base Sepolia block 70,917,802 onward. `git diff --stat 98d7a28 HEAD -- src/ app/` is empty.

| AC | Result | Evidence |
|:---|:-------|:---------|
| 11 entries, each Holds or Fails | pass | `grep -cE '^(1[01]\|[1-9])\. \*\*(Holds\|Fails)' docs/milestones/m04/MILESTONE.md` → 11. All eleven hold (§ Re-run, each with its output); 10 on the [second cold follow](https://github.com/dnznlabs/drop/issues/112#issuecomment-7659175425). Criterion 1 under #126's step 3: the plain list prints #120 and #122, and the `m05` jq check prints 0. |
| Phase 5 runbook list and criterion 3's answer | pass | `git log --first-parent --format='%h %s' 03f556f..98d7a28 -- RUNBOOK.md \| wc -l` → 21: six merges (#92, #93, #96, #99, #105, #110), each on a line, and the 15 Run A records on one line. Answer: no measured M05 chain does both; MegaETH's cap is not measured. |
| carried + m04 prints nothing | pass | `gh issue list --label carried --label m04 --state open --json number --jq length` → 0, after #116's relabel ([comment](https://github.com/dnznlabs/drop/issues/116#issuecomment-7658923364)) |
| `the vault paid` → 0 | pass | `grep -c 'the vault paid' docs/milestones/m04/MILESTONE.md` → 0 |
| `wallet and browser versions` → 0; decision 48 | pass | `grep -c 'wallet and browser versions' docs/milestones/m04/MILESTONE.md` → 0; `grep -n '^48\. ' docs/ROADMAP.md` → line 429 |
| `a name resolved on Sepolia` → 0; decision 49; signoff | pass | `grep -c 'a name resolved on Sepolia' docs/milestones/m04/MILESTONE.md` → 0; `grep -n '^49\. ' docs/ROADMAP.md` → line 433; `grep -n 'Signed off' docs/milestones/m04/MILESTONE.md` → line 384 |
| Done only once 10 and 11 hold; closes #112 only with the signoff | pass | Both hold, so the status line and the roadmap's M04 row read **done 2026-12-12**. The signoff line is in, and the PR closes #112. |
| `src/` and `app/` untouched; `RUNBOOK.md` only under step 6 | pass | `git diff --stat 98d7a28 HEAD -- src/ app/` empty. `RUNBOOK.md`'s diff is § Rehearsed on anvil only: the new § Setting up an anvil and four bullets of M04's walk pointing at it. |

## Deviations from the plan

- **Step 2's M05 answer comes from `docs/milestones/m05/MILESTONE.md` § Measured.** The plan named `docs/REFERENCE.md` § Gas › On the testnets and `ROADMAP.md`'s M05 chain list, which hold no mainnet readings. M05's plan merged (#118) before this task started, and it has the six chains' create estimates and caps. I re-read Ethereum, Base, Arbitrum and OP that afternoon, and they matched.
- **Step 6's amendment sits at the end of the file.** The new `sh` block is in § Rehearsed on anvil, where the architect asked for it, but it runs before step 1. A driver that sources every block in order reaches it last; on a public chain its first line stops, after step 7. The text says to run it before step 1.

## Decisions

- **Criterion 1 was first recorded as Fails, literally,** because the open `decision` issues were M05's, opened when #118 merged. Scoping it to M04 was a reinterpretation, so I asked the architect. He amended step 3 (#126, merged 20:09:20Z), and it is recorded under that step.
- **`main` was merged into the branch, not rebased,** so `455888f`, the head the architect followed, stays reachable. The merge resolved `docs/ROADMAP.md`: 48 and 49 here, before #127's note that M05's rulings start at 50.
- **The anvil vault has no executor** (`init`'s fourth argument is zero). The testnets' `TimelockExecutor` isn't on an anvil, and no step queues through it.

## Discoveries

- **The rehearsal block, run as written:** sourced from the file on a fresh anvil (31338), it set up the vault, and 1i's reads gave `threshold 2` over `0x3C44…93BC` and `0x7099…79C8`, `delay 900`, `nonce 0`. Two mnemonic signatures queued a call, `evm_increaseTime`/`evm_mine` passed the delay, and `executeQueued` landed with status `0x1`. On chain id 1 it printed its `STOP`.
- **`ethereum-sepolia-rpc.publicnode.com` sometimes answers `null` to `eth_getTransactionReceipt` for a mined transaction** that `eth_getTransactionByHash` returns. A retry answers. This could read as a missing receipt in criterion 4's check. Seen at least four times today.
- **Building the page at an old commit needs `forge build` first:** `app/build.mjs` derives `DROP` from `out/Drop.sol/Drop.json`, and a fresh worktree stops with `nothing to substitute for __DROP__`. Step 4a runs after steps 2 and 3, which build, so the runbook is unaffected.

## Open questions

None.
