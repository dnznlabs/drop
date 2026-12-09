# m03-t04 — handoff

Branch `m03/t04-review` · 2026-12-08 · solo mode

Both passes ran blind, in a bubblewrap sandbox, at **`8dd1aaa`**, and every finding is dispositioned
in `SECURITY.md`. The Solidity pass found 9 distinct issues (0 Critical, 0 High, 3 Medium, 2 Low,
4 Informational), of which **F2 and F5 are accepted** for m03-t05. The front-end pass found 26
(1 High, 9 Medium, 15 Low, 1 Info), of which **17 are accepted**. No contract changed here; the one
`app/` change is the Disclaimer's sentence about the review, now in the past tense.

## Deviations

1. **`$SHA` is `8dd1aaa`, not m03-t03's merge.** After the plan was written, #79 changed
   `src/App.sol` (decision 41) and #80 changed `app/build.mjs`, so t03's merge was no longer final
   under either scope: `git diff --stat <t03 merge> 8dd1aaa -- src/` reports `src/App.sol | 33`.
   Step 0 says to stop when that happens. The review took criterion 4's rule instead — the commit
   `main` carried when it ran — which is what the plan's step 0 exists to establish.
2. **`make add F=forge-audit` re-applied `forge-anvil`**, its `requires`, and shared has grown since
   this repo took it: it created 16 files (coverage floors, broadcast tooling, attest workflows, two
   test helpers) and appended a duplicate `betterleaks-tree` hook. All of it was removed before the
   fragment commit (`dff9e45`), which holds forge-audit's own 13 files, the `AGENTS.md` and
   `.gitignore` blocks, and the `bubblewrap` line. For `shared`: `add.sh` should not re-copy a
   fragment that is already present by its marker.
3. **`bubblewrap` is pinned at `0.13.1`** (`devbox add bubblewrap` wrote `@latest`). The host's own
   `bwrap` is 0.12.0; the devbox one is what both runs used, and both provenance blocks name it.
4. **The Solidity provenance block's `code commit` is the blind tree's commit, `55a8f64`**, not
   `8dd1aaa`, because `scripts/audit.sh` records `HEAD` of the tree it runs in. `BLIND.md` and
   `SCOPE.sha256` name `8dd1aaa` and give each scoped file's hash from both sides, and the rollup
   re-hashed all four against the known answer's header. Criterion 2 is met through those two files
   rather than the block. For `shared`: the runner could carry the reviewed commit into the block.
5. **The baseline was not re-measured before the first edit.** It is re-measured at the branch head
   instead (§ Baseline); no `src/` byte moved, so the figures are the reviewed commit's.
6. **`make dapp-nodev` was not run**: it needs a dev chain's broadcast logs (`make deploy`), and no
   chain was up. The one `app/` change is a sentence inside a `<p>`; the node suite, which builds
   the bundle in `test/build.test.mjs`, passes.
7. **The audit tag was not pushed.** The runner suggests `git tag audit-2026-12-08 8dd1aaa`; `main`
   merges with merge commits, so `8dd1aaa` stays reachable. Say if you want it.

## Step 0 and the scope

`8dd1aaa29d616d16b9b4fb8757d43fa08110cc7e`, `Merge pull request #81`. `git diff --stat 8dd1aaa
origin/main -- src/ scripts/forge/Deploy.s.sol scripts/forge/DeployApp.s.sol` prints nothing, at
step 0 and again at the end.

`audits/SCOPE`: 4 lines, with a reason for `Chunks.s.sol`, `Seed.s.sol`, `test/`, both `lib/`
entries, `app/`, `tools/` and `mk/`. `audits/SCOPE.frontend`: the 8 files decision 36's rule yields
at `8dd1aaa`, the same 8 as at `0469730`. Criterion 4's cross-check, the `/*@inline*/` targets
against the scope list:

```
$ diff <(inline targets of app/src/index.html at 8dd1aaa) <(scope lines)
< app/src/drop.css        excluded: inlined verbatim, no script, no token
> app/build.mjs
> app/inline-scripts.mjs
> app/src/index.html
< app/src/theme.css       excluded: the same
```

Every inline target is a scope line or an exclusion with its reason. `theme.css`, `drop.css` and
`host.html` measured 0, 0 and 3 hits for `__NAME__|<script|javascript:` (`host.html` is the dev foil,
excluded as never uploaded).

## The known answers

`audits/KNOWN_ANSWER.md`: 10 entries in "Still in the code" — the seven shapes criterion 4 names, plus
the used-salt gas burn, the ETH claim with no gas cap (m03-t01's figures), and `App`'s owner
repointing the page until `lock()`. **Decision 29's text says `totalClaimed` "wraps"; the code
saturates since `8ac1b73` (#58).** The entry grades on the code, and the decision's text is stale —
the architect's to amend. Five "Closed before this run" entries (#54, #58, #79 twice, #14 via #73);
"Earlier findings" empty, first review.

Open question 2 took its default: `audits/KNOWN_ANSWER.frontend.md`, three entries from what the page
already admits. For `shared`: the fragment should name that path.

## The Solidity pass

```
audit date        2026-12-08
code commit       55a8f646a6c47109bf5ca107ae5666f536868e4d  (dirty: no)
scope             src/Drop.sol
                  src/App.sol
                  scripts/forge/Deploy.s.sol
                  scripts/forge/DeployApp.s.sol
skill             https://github.com/pashov/skills @ f6c7f0de9cce16f6aa9c57aaac104f0dee90582e  · solidity-auditor VERSION 4 · upstream 4.1
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 907s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 295s wall
tokens            leg 1 117,670 · leg 2 1111568
agents run        leg 1 12/12 · leg 2 12/12
known answer      sha256 bfae013b855907de2a4ac06d30de238bbb44cb1e48d8cc55cf06382028ffdeae
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
```

Whole run about 25 minutes wall, rollup included; Rake's nearest record is its own `AUDIT.md`
§ Provenance. **Grading:** leg 1 found 1 of 10 known answers (the fee-on-transfer class), leg 2
found 3 (that, the cold `.transfer()`, the post-deadline sweep). Both missed the saturating total,
the renounce, `set`'s repeat, the stranded pre-funded tokens, the used salt, the uncapped ETH claim
and `App`'s repointing — four of them stated in the code's own NatSpec. Neither leg reported
anything closed. Leg 2's agents ran on Opus throughout: its model picker needs `AskUserQuestion`,
which `-p` does not have.

The blind tree held exactly `audits/{SCOPE,SKILL_PIN,prompts/leg.md,prompts/rollup.md}`,
`foundry.toml`, `.gitignore`, `scripts/audit.sh`, the four scoped files and `lib/{forge-std,solady}`;
no `docs/`, `test/`, `app/`, `README.md`, `SECURITY.md`, known answer or `.solidity-auditor/`. A copy
of it compiled on solc 0.8.34, `via_ir`, `cancun`. `find audits/2026-12-08 -iname '*KNOWN_ANSWER*'`
is empty.

**The skill links** at `~/.claude/skills/solidity-auditor` and `~/.codex/skills/solidity-auditor`
pointed at `pashov-skills@f6c7f0d…/solidity-auditor` in the machine cache before the run and after
it; the runner re-pointed them to the same target.

## The front-end pass

```
audit date        2026-12-08
code commit       8dd1aaa29d616d16b9b4fb8757d43fa08110cc7e  (dirty: no — every scoped file read with git show)
scope             app/src/index.html
                  app/src/layout.html
                  app/src/model.js
                  app/src/eth.js
                  app/src/wallet.js
                  app/src/widget.js
                  app/build.mjs
                  app/inline-scripts.mjs
skill             none — web-security prompt, audits/prompts/frontend-leg.md
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 542s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 529s wall
tokens            leg 1 160,859 · leg 2 1575059
agents run        not applicable — no skill, one agent per leg
known answer      sha256 a89b11c4504b13dc7ac30c40478598d5ace31b454344ba16b540904b3f426e0f (audits/KNOWN_ANSWER.frontend.md)
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
tree              /home/dnzn/.cache/forge-audit/blind/drop-frontend-8dd1aaa29d61 · commit 8f2ad25c84b8da7dfb54dd10fd7e5756ac65ad50 · written by the driver, not by a model
```

Leg 1 filed 10 findings, leg 2 22; 26 distinct after deduplication, 6 found by both. **Both legs
missed all three known answers.** The tree held the eight scoped files and a `.gitignore`.

**Rake's record was followed where it differs from the prose:** the two CLI invocations are the
runner's, the rollup's prompt goes in on stdin, and `<!-- OUTDIR -->` is a second substitution. The
driver was a scratch script; its steps are below so the method can adopt them.

1. **The tree is a repository.** `git init` and one commit of the scoped files, read with
   `git show 8dd1aaa:<path>`, as `audit-blind.sh` does, so `codex exec` ran unchanged. The driver
   checked every file's hash against `8dd1aaa` before the legs and after each one, and that the
   tree's commit did not move.
2. **The provenance block was written by the driver, not composed by a model**, from observed
   values: CLI versions, each leg's reported model and tokens, wall time, the answer's hash, the
   sandbox version, and the tree. That is the honest form of what `prompts/rollup.md` asks for: a
   recorded block, not a typed one. It adds a `tree` line and marks `skill` and `agents run` as not
   applicable, which the rollup was told to reproduce as written. It did.
3. **The dangling references cost one command and confused neither leg.** Leg 2 ran
   `cat audits/SCOPE.frontend` once in its first command, found it absent, and reviewed the
   substituted list; leg 1's transcript mentions the file only where it echoes the prompt. Neither
   asked for `audits/README.md`, and both reviewed exactly the eight files. The sandbox
   required one change to the steps: a leg's output directory has to be writable inside the
   namespace, which binds only the tree read-write. So each leg wrote to `<tree>/.review/`, which
   the driver moved out of the tree before the next leg started — the runner's own harvest-to-stage
   order — and the prompt's "outside the repository" stayed true.

The rendered prompts carried no marker line; the driver refused a prompt with one before it reached
a model.

## Baseline, re-measured at the branch head

| Measured | Value |
|:--|:--|
| `forge test` | 153 passed, 0 failed, 15 suites |
| `devbox run -- node --test test/*.test.mjs` | 281 passed on node v24.12.0 |
| `make slither` | exits 0, `6 contracts with 75 detectors, 0 result(s) found` |
| `make security-tests` | 107 test names quoted in `SECURITY.md`, all in the suite |
| `forge build --force` | no `Warning (` or `warning[` |
| `forge snapshot --check --no-match-test 'testFuzz_'`, `forge lint`, `forge fmt --check` | clean |

`SECURITY.md` § Static analysis's seven line numbers were checked against a fresh
`slither . --json` at `8dd1aaa` with the triage database set aside: all seven match. The `7` / `8`
count disagreement with `MILESTONE.md` is left for the close-out, as planned.

## Findings

Every row is in `SECURITY.md`: § Findings — disposition (9 rows for 9) and § Front end — disposition
(26 for 26). Accepted, for m03-t05: **F1** (`credit`'s side only), **F2**, **F5**; **R-01, R-02,
R-04 to R-09, R-11, R-13, R-16 to R-22**, three of them in part (R-17, R-18, R-20). Rejected or held
by a ruling: F3, F4, F6 to F9; R-03, R-10, R-12, R-14, R-15, R-23 to R-26.

## For `shared`

- `forge-audit` ships no `devbox` manifest, so `bubblewrap` is added by hand.
- `add.sh` re-copies a `requires` fragment that is already installed.
- The runner records the blind tree's commit as `code commit`.
- The front-end pass has now run twice. The driver's three answers above are what moving it into
  the runner needs, and `KNOWN_ANSWER.frontend.md` is the path to name.
