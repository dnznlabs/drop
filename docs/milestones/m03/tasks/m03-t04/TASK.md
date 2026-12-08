# m03-t04 — The review

Milestone: [M03](../../MILESTONE.md) · Phase: 3 — The review

When this is done, two models from two labs have read the final `src/` and the two deploy scripts
in a sandboxed tree that holds nothing describing them, a second hand-run pass has read the page
and its build, every finding of both is reconciled under `audits/<date>/`, and `SECURITY.md` at the
repo root dispositions all of it — one row per finding, the threat model, the invariants the suite
holds, the shapes we know about and accept, what the review did not cover, and the reviewed commit.
`README.md`'s `AUDIT` cell stops saying `none yet (M03)`. **No contract changes here:** a finding
that needs one is accepted or rejected in `SECURITY.md`, and the accepted ones are m03-t05's.

**Roles.** Solo mode (`MILESTONE.md`, status line; `FOCUS.md` 2026-12-05). `roles/solo.md` lists
`TASK.md` among what solo drops; this plan is written anyway, as t02's was, because the task is
large and because it is the one task in M03 whose cost of being wrong is a second full review.

**Gate.** m03-t03 merged, so `src/` is final. D1 and D2 stand on their defaults (decisions 36 and
37). **Nothing is open.** Open question 1 ([#74](https://github.com/dnznlabs/drop/issues/74)) was
ruled on 2026-12-08 — the front-end pass reads the whole shipped bundle — and decision 36 is
amended accordingly, so step 3's list is settled rather than defaulted. Branch `m03/t04-review` from `origin/main` at or after the review
commit.

## The reviewed commit

**It is the merge of m03-t03's PR**, and this plan does not name a sha because t03 was not merged
when the plan was written. Step 0 fixes it and every later step uses that one value, written `$SHA`
below. The rule is criterion 4's: the commit `main` carries at close-out, or an ancestor whose diff
to it under `src/` is empty. t03 adds tests and `audits/mutation/`, not `src/`, so its merge
qualifies — **step 0 proves that rather than assuming it.**

## Baseline

Measured on this host at `main` `0469730` (the merge of #73, m03-t02), 2026-12-07, every command
through `devbox run --`:

| Measured | Value |
|:--|:--|
| `forge test` | 129 passed, 0 failed, 13 suites, 18.5 s wall |
| `devbox run -- node --test test/*.test.mjs` | 266 passed on node **v24.12.0**, the pin |
| `forge build --sizes` | `Drop` 7,664 runtime · `DropFactory` 1,142 (init 9,001) · `App` 7,155 |
| `make slither` | exits 0, `6 contracts with 75 detectors, 0 result(s) found` |
| `RUNBOOK.md`, `audits/` | absent |
| `SECURITY.md` | four sections: Reporting a vulnerability, ETH claims carry no gas cap, Static analysis — disposition, The 8 results the configuration excludes |
| `README.md:15` | the `AUDIT` cell reads `none yet (M03)` |
| `.pre-commit-config.yaml` | `check-added-large-files` has **no** `exclude:` |

**Two notes on figures.** `forge test` was 79 across 5 suites when `MILESTONE.md` was written at
`f4b3c16`; t01 and t02 added the rest, so t03's additions move it again and this table is an
anchor, not a target — **re-run every one of these on the branch before the first edit and record
what they print.** And the host's node is **not** the pin: `devbox run -- bash -c 'node …'` gets
v24.23.0 here, `devbox run -- node` gets v24.12.0. Both printed 266; a figure that disagrees
means the wrong node, not a regression.

`make slither` printing **0 results** rather than the `7` `MILESTONE.md` quotes is the
configuration doing its job — `slither.config.json` and `slither.db.json` suppress the triaged
set, and `SECURITY.md` § Static analysis calls it 8. Criterion 5 asks that the command exit 0 and
that every line number in that section be the reviewed commit's, both of which step 9 checks. The
`7` / `8` disagreement between `MILESTONE.md` and `SECURITY.md` is noted for the close-out, not
fixed here.

## Plan

Every command runs from the repo root through `devbox run --` unless it says otherwise. `claude`,
`codex` and `bwrap` are **host** binaries, not devbox packages; observed on this host on
2026-12-07: `bwrap` 0.12.0, `codex-cli` 0.174.0 with `codex login status` → `Logged in using
ChatGPT`, `claude` 2.1.332 — against the method's minimums of 2.1.268 and 0.158.0
(`audits/README.md` § Prerequisites, which the template states as "or later" and the runner does
not enforce). Check hooks with `ls "$(git rev-parse --git-path hooks)" | grep -v '\.sample'`
(expect `pre-commit` and `post-commit`); do not run `make init`.

### Step 0 — Fix `$SHA`, and prove it is final

```
SHA=$(git rev-parse <t03's merge commit>)
git log -1 --format='%h %s' $SHA
git fetch origin && git diff --stat $SHA origin/main -- src/ scripts/forge/Deploy.s.sol scripts/forge/DeployApp.s.sol
```

The diff prints nothing. Record `$SHA` in full, and the four hashes — **not with `sha256sum`, with
the method's own recorder**, because step 4's answer-file header must match it byte for byte:

```
bash scripts/audit-blind.sh hashes $SHA        # after step 1 installs it
```

If the diff is ever non-empty, **stop and say so**: the review commit has moved and this plan is
stale. Re-run this step at the end of the task too (criterion: § Acceptance criteria).

### Step 1 — Install the method, and the two things it does not bring

```
make add F=forge-audit
```

Its `requires` is `forge-anvil`, which this repo carries, so nothing else is copied. It lands
`scripts/audit.sh`, `audit-blind.sh`, `audit-sandbox.sh`, `audit-check.sh`, `security-tests.sh`;
`mk/20-audit.mk` (`make audit`, `audit-tree`, `audit-check`, `security-tests`, `CLAUDE_MODEL ?=
opus`, `CODEX_MODEL ?= gpt-5.6-sol`, and a `check::` recipe); `audits/README.md`, `audits/prompts/`
(`leg.md`, `rollup.md`, `frontend-leg.md`), `audits/SKILL_PIN`, `audits/SCOPE.example`,
`SCOPE.frontend.example`, `KNOWN_ANSWER.example`, `audits/README.md`;
`.github/workflows/audit.yml`; and appends a `fragment: forge-audit` block to `AGENTS.md` and
`.gitignore`. **Read `audits/README.md` whole before step 6.**

Two things the fragment does not do, both measured on 2026-12-07:

1. **`bubblewrap` is not added.** `templates/forge-audit/` ships a `requires` file and **no
   `devbox` manifest**, where `templates/rust-audit/` ships one. Add it by hand:
   `devbox add bubblewrap`, so `devbox.json`'s `packages` carries it beside
   `slither-analyzer@0.11.5`. The host already has `bwrap` 0.12.0, so this is reproducibility for
   the next machine, not a local unblock — and criterion 4 turns on the sandbox line naming a
   version. Say in the handoff that the fragment should carry a `devbox` manifest; it is a `shared`
   issue, not a change made from here.
2. **`check-added-large-files` has no `exclude:`.** m03-t03 needs the same line for its campaign
   log (rake's is 635,211 bytes, over the hook's 500 kB default), so **check whether t03's PR
   already added it** and add it only if not:

   ```yaml
         - id: check-added-large-files
           stages: [pre-commit]
           exclude: ^audits/(.*/transcripts/|mutation/)
   ```

   It excludes those two paths from the **size** check only; betterleaks still reads them. A 2.4 MB
   transcript does not fit even after `gzip -9` (`templates/forge-audit/README.md` § Making it
   yours, point 4).

Commit the fragment, the devbox line and the hook line **on their own**, before any scope file: the
blind run builds its tree with `git show`, so everything it reads has to be committed, and a
fragment commit that carries judgement in it cannot be re-run cleanly.

Check: `git status --porcelain` lists exactly those paths; `make help` lists `audit`, `audit-tree`,
`audit-check`, `security-tests`; `grep -c 'fragment: forge-audit' AGENTS.md .gitignore` → 1 each;
`grep -c bubblewrap devbox.json` → 1; `devbox run -- bash -c 'command -v bwrap'` prints a path
inside `.devbox/`.

### Step 2 — `audits/SCOPE`, as decision 36 rules

`cp audits/SCOPE.example audits/SCOPE`, then four lines in this order:

```
src/Drop.sol
src/App.sol
scripts/forge/Deploy.s.sol
scripts/forge/DeployApp.s.sol
```

Above them a comment block with every exclusion and the reason the method accepts for it
(`audits/README.md` § Scope). Each of these is a reason already on the record — **cite it, do not
invent one**:

| Excluded | Reason |
|:--|:--|
| `scripts/forge/Chunks.s.sol`, `Seed.s.sol` | owner-run on a dev chain, never shipped (decision 36, citing `rake` decision 29) |
| `test/` | not shipped |
| `lib/forge-std`, `lib/solady` | dependencies we did not write, pinned by tag |
| `app/` | not Solidity; the page is the front-end pass's, in `SCOPE.frontend`, and that pass is the one with the web-security prompt |
| `tools/`, `mk/` | build tooling with no authority on chain, and nothing the build imports (`tools/` is checked against `app/build.mjs`'s imports in step 3) |

Name every file explicitly. The skill's own discovery carries `-not -path '*/lib/*'`, which
swallows `src/lib/` as well (`audits/README.md` § Scope) — drop has no `src/lib/` today, and the
rule is why the list is explicit anyway. Keep `SCOPE.example` beside `SCOPE`, as the template does.

Check: `grep -vE '^\s*(#|$)' audits/SCOPE | wc -l` → 4; every named file exists; `grep -c '#'
audits/SCOPE` ≥ 8.

### Step 3 — `audits/SCOPE.frontend`, as decision 36 *as amended* rules

`cp audits/SCOPE.frontend.example audits/SCOPE.frontend`. **Ruled 2026-12-08** (#74, decision 36
as amended): the pass reads every file the build writes into the shipped document and every module
the build imports. The list that rule yields at `0469730` is these eight — **derive it again at
`$SHA` rather than copying it**, because the rule is the decision and the list is only its current
value:

```
app/src/index.html
app/src/layout.html
app/src/model.js
app/src/eth.js
app/src/wallet.js
app/src/widget.js
app/build.mjs
app/inline-scripts.mjs
```

Decision 36 as first taken named three of these (`model.js`, `index.html`, `widget.js`). The
other five are in scope because the amendment adopts the pass's **own first rule**, which is in the
example file and in `audits/README.md` § The front-end pass: *scope follows the imports of anything
that writes into the shipped bundle.* Measured at `0469730`:

- `app/src/index.html` carries seven `/*@inline <f>@*/` directives — `theme.css`, `drop.css`,
  `layout.html`, `eth.js`, `model.js`, `wallet.js`, `widget.js` — and `app/build.mjs` replaces each
  with the file's bytes. So all seven are **in the page strangers load**, not beside it.
- `app/build.mjs` imports `./src/eth.js` and `./inline-scripts.mjs`, and is the substitution point
  for `__CHAIN_ID__`, `__APP__`, `__DROPFACTORY__`, `__FEATURED_SALT__`, `__DROPFACTORY_BLOCK__`,
  `__COMMIT__` and `__WIDGET_SRI__`. It is the injection point; reviewing it without its inputs
  leaves the injected value unread. `app/inline-scripts.mjs` is the guard that makes the page's
  inline, attribute-free scripts run at all — the thing an injection would have to get past.
- **`app/src/wallet.js` is the one worth insisting on.** It listens for
  `eip6963:announceProvider` and reads `info.rdns` and `info.name` off events any extension on the
  page can emit, then stores an rdns and renders a name. Its own comments make exactly the claim a
  web-security leg exists to check: `info.name` is "only ever handed on as text, by `menuRows`".
  A claim like that is either held by the code or it is a finding, and no leg reads the file under
  decision 36 as written.

Excluded, with reasons, measured rather than asserted — `grep -cE '__[A-Z0-9_]+__|<script|javascript:'`
prints **0** for each of the first three at `0469730`:

| Excluded | Reason |
|:--|:--|
| `app/src/theme.css`, `app/src/drop.css` | stylesheets the build inlines verbatim: no script and no `__TOKEN__`, so they carry nothing an attacker can choose. Add either the moment it gains one |
| `app/src/host.html` | the dev foil: built but never uploaded and never served to a stranger |
| `app/commit.mjs` | prints the short commit for the footer (decision 30) and refuses when it should; it writes no bytes into the bundle. In scope the moment it does |
| `tools/` | nothing under it is imported by `app/build.mjs` — verify with `grep -n "^import\|readFileSync" app/build.mjs` before writing the line, since `rake`'s build did import from `tools/` and ours does not |
| `test/`, `src/` | not shipped, and the Solidity scope respectively |

Named file by file, never a directory glob: a scope drawn around `app/` grows silently every time a
file lands there, and the provenance block has to be able to say what was read.

Check: `grep -vE '^\s*(#|$)' audits/SCOPE.frontend | wc -l` → 8 (or the ruling's count); every file
exists; every `/*@inline*/` target in `app/src/index.html` is either in the list or in the
exclusion block with a reason — **that cross-check is the criterion, not the count.**

### Step 4 — `audits/KNOWN_ANSWER.md`, which the legs never see

`cp audits/KNOWN_ANSWER.example audits/KNOWN_ANSWER.md`. It reaches the **rollup** prompt only, so
the rollup can record per leg whether each entry was found — the only grading the method gets — and
`scripts/audit-blind.sh` asserts the legs cannot see it, twice, before and after the run
(`find … -iname '*KNOWN_ANSWER*'`). Nothing in this task works around that.

**Its header is machine-produced, not typed.** `audit-blind.sh hashes $SHA` prints the reviewed
commit and one `sha256  path` line per scope file; paste it minus the `# recorded` line into the
fenced block. The runner diffs the two and **refuses to start** when they disagree, naming the fix:
re-verify every entry against that source, then paste the new header. So if step 2's scope changes,
this header is regenerated — the refusal is the feature.

Three lists, each entry **file, function, mechanism**, every one re-verified against `$SHA` rather
than inherited:

- **Still in the code.** The seven shapes criterion 4 requires `SECURITY.md` § Known shapes to
  carry, each of which is a thing a leg can find in the source it is given, which is the only kind
  of entry the method can grade (`audits/README.md` § Known limits): fee-on-transfer and rebasing
  tokens unsupported and undetected; `claimed` wrapping past 2^128; a renounced drop having no push
  path; `set` taking a repeated address with the last amount standing; a cold bare `.transfer()`
  into a drop failing; a token sent to `predict(salt)` before an ETH `create` being stranded
  (`DropFactory.create`'s NatSpec, point 1); a not-strict drop's owner sweeping unclaimed rows
  after the deadline. `MILESTONE.md` attributes these to decisions 26, 27, 28 and 29 and to
  `ROADMAP.md` § Not on the roadmap — **read each decision and cite the number beside the line;
  where the text and the decision disagree, the decision wins and the handoff says so.** Add
  m03-t01's claim-gas figures and anything m03-t02's or m03-t03's handoff recorded as accepted
  behaviour. Cite function names and let line numbers follow; names survive a reformat.
- **Closed before this run.** One line each for what t01, t02 and t03 closed, naming the PR — #14
  (the solc ICE, closed by #73) at least. A leg that reports one of these is reporting code it did
  not read, and the rollup should say so.
- **Earlier findings still in the code.** Empty: this is drop's first review. Say *empty*, with
  that reason, rather than deleting the heading.

Check: `bash scripts/audit-blind.sh check $SHA` passes (it is the same header assertion the run
makes, run early and cheaply); the file's "Still in the code" list has at least seven entries;
`test -e audits/KNOWN_ANSWER.md` and `grep -c 'KNOWN_ANSWER' .gitignore` → 0 (it is committed, not
ignored).

### Step 5 — Probe the sandbox before spending a leg on it

`SANDBOX=1` is **not** optional here: criterion 4 fails the run whose provenance `sandbox` line
reads `none`, because a `SANDBOX=0` run leaves the checkout and `audits/KNOWN_ANSWER.md` readable.
Probe it first, which costs nothing:

```
bash scripts/audit-sandbox.sh --probe
make audit-tree SHA=$SHA
```

`--probe` builds the namespace with no model in it. `audit-tree` builds and checks the blind tree
and runs nothing. Record what the tree holds: `ls -aR` of it, showing no `docs/`, no `test/`, no
`app/`, no `README.md`, no `SECURITY.md`, no `audits/KNOWN_ANSWER.md`, and no leftover
`.solidity-auditor/`. Confirm a leg could compile what it is given: `forge build` succeeds inside
the tree on the same solc 0.8.34, `via_ir`, `cancun`.

Check: `--probe` exits 0 and names a `bwrap` version; `audit-tree` exits 0; the recorded listing
has none of those paths.

### Step 6 — `make audit`

```
devbox run -- make audit SHA=$SHA
```

Defaults: `BLIND=1`, `SANDBOX=1`, `CLAUDE_MODEL=opus`, `CODEX_MODEL=gpt-5.6-sol`. It runs the Codex
leg, the Claude leg, then the rollup, and **refuses to start if today's `audits/<date>/` exists** —
audits are append-only. The legs cannot read each other: both harvests wait outside the tree until
both have run.

- **Expect about an hour, labelled an estimate.** Rake's record is the nearest figure and is a
  different machine and model set; quote Rake's own `AUDIT.md` § Provenance in the handoff rather
  than a number from here.
- The runner re-points `~/.claude/skills/solidity-auditor` and `~/.codex/skills/solidity-auditor`
  at the pinned clone with `ln -sfn` on every run. **Both directories are shared with the other
  agent on this VM.** Record where each link pointed before and after. It dies only if a path is
  occupied by something that is not a symlink.
- Do not read a leg report before the rollup finishes; do not touch the tree while a leg runs.
- **A failed leg voids the run** (`audits/README.md` § Running it): fix the cause, move
  `audits/<date>/` aside, re-run. Never hand-assemble a rollup.

Check: the runner prints `audit complete: audits/<date>/AUDIT.md`; the provenance block reads
`dirty: no`, names `$SHA`, and its **`sandbox` line names a `bwrap` version, not `none`**; both leg
directories are non-empty; `AUDIT.md` has a grading section naming both legs against the known
answer; `find audits/<date> -iname '*KNOWN_ANSWER*'` is empty.

### Step 7 — The front-end pass, by hand, and this is its second run anywhere

`audits/README.md` § The front-end pass has the sequence, and says plainly that **the runner does
not run this pass and the steps there were written from the method rather than transcribed from a
run.** Rake ran it once, on 2026-11-17, and that record (`audits/2026-11-17/frontend/`, legs
`gpt-5.6-sol` and `opus`) is the worked example — **read it before step 7 and follow what it did
where it differs from the prose.** This run is the second, which is the threshold the method sets
for moving the pass into the runner, so the handoff owes an explicit answer on each of the three
things § The front-end pass says a first run has to settle:

1. **The tree is not a repository** and `codex exec` refuses one. Say which route was taken —
   `git init` plus one commit, as `audit-blind.sh` does, or a harness that does not care.
2. **`prompts/rollup.md` expects a provenance block only the runner writes**, and forbids one
   composed by hand. Say what was recorded about this run and how, and whether it is honest.
3. **The prompt points at files the tree does not hold** (`audits/SCOPE.frontend`, and
   `audits/README.md` for the exclusions). The scope itself is substituted in, so no leg is left
   without a file list; say whether the dangling references confused either leg.

The substitution is two values and two only — the scope and an output directory — with the exact
`awk` invocation in § The front-end pass. **Check the rendered prompt for a leftover marker line
before it reaches a model**: a `<!-- SCOPE -->` left in is a leg told nothing about what to read.
Each leg gets its own output directory outside the repo. Neither leg can launch a browser, so every
finding is argued from the source and each must name the two things its fix carries: the node test
that fails on the code as it is, and the recorded browser steps.

File it under `audits/<date>/frontend/`: the reconciled `AUDIT.md` and one directory per leg with
its `full-report.md`. Append-only.

Check: `audits/<date>/frontend/AUDIT.md` exists with one directory per leg, each non-empty; the
rendered prompts are in the handoff with no marker lines; the handoff answers all three questions
above in prose.

### Step 8 — `SECURITY.md` in full

Keep the two sections the file has and place the new ones in Rake's order (its own `SECURITY.md` is
the shape; § Mutation is **m03-t03's** and is not written here):

- **§ Prior reviews.** One entry: date; method; scope commit `$SHA`; scope (the four files, and the
  front-end list separately); result as counts by severity, in `AUDIT.md`'s own severity names; the
  full reports. **Call it a two-model agent review and never an audit** — criterion 4 requires the
  method's own name for it, which is `audits/README.md` § What an audit here is, and is not. Then
  one sentence from the roadmap: a paid external review is an M05 go/no-go input, not a gate here.
- **§ Threat model.** Who can act, with what, and what each is trusted not to do: a recipient (only
  `claim()`), the drop's owner, an operator, a stranger, the factory's caller, and the page's reader
  — the page is served from a contract with no server behind it, which changes who can modify what
  a user sees. Derive it from `src/Drop.sol` and `docs/REFERENCE.md`, not from this sentence.
- **§ Findings — disposition.** One row per distinct finding in both `AUDIT.md`s, in their order:
  `ID | Severity | Contract change | Mitigation`. `Contract change` is `accepted → m03-t05`,
  `rejected` with the reason, or `none needed` with where the property is already held — a test
  name or a decision number. **No code moves in this task.** If nothing is accepted, say so in one
  line, which retires t05.
- **§ Front end — disposition.** The same, for step 7's findings, each with the node test and the
  browser steps the prompt made it name.
- **§ Invariants the suite holds.** From `forge test --list` on `$SHA`, grouped with test names: the
  table, the owner pair and the renounce, the deadline and `strict`, the money paths and the
  reentrancy lock, the factory. **m03-t02's ten invariant properties go here by name** — that is
  what makes criterion 3's suite legible to a reader of this file. Count the tests and state the
  count with the command; do not quote this list.
- **§ Known shapes.** The seven of criterion 4, each with its decision number, in prose a drop's
  owner can act on. This is the same content as step 4's first list, written for a reader instead
  of for a grader.
- **§ Static analysis — disposition.** Already present. Re-run `make slither` on `$SHA` and
  **reconcile every line number in it to that commit** (criterion 5). Note the `7` / `8`
  disagreement between `MILESTONE.md` and this section's heading for the close-out.
- **§ Carried issues — disposition.** #14 (closed by #73, with what the split proved) and #66 (M04's,
  named so criterion 2 is not read as closing it). Where a leg found an issue already on the list,
  the row says which leg.
- **§ What the review did not cover.** The excluded scripts; `lib/`; the excluded page files, each
  with the reason from step 3; a public network, a funded key and an explorer key (M04 and M05); the
  gateway and name resolution; a paid external review; and the method's own limit, quoted: two legs
  from two labs is the whole independence claim.
- **§ The reviewed commit.** `$SHA`, stated once more with criterion 4's rule.

Then `make security-tests` — it fails when `SECURITY.md` names a test the suite does not have, so
every test name written above has to be real.

Check: for each of `14 66`, `grep -c "drop/issues/$n\b\|#$n\b" SECURITY.md` ≥ 1; every finding in
both `AUDIT.md`s has a row (count findings and count rows, state both numbers);
`grep -c 'two-model agent review' SECURITY.md` ≥ 1; `grep -ci 'audited' SECURITY.md` hits only in
sentences saying it is not; `grep -c "$SHA_SHORT" SECURITY.md` ≥ 1; `make security-tests` exits 0.

### Step 9 — `README.md`'s `AUDIT` cell, and the page's claim

`README.md:15`'s `AUDIT` cell: `none yet (M03)` becomes `two-model agent review, <date>
([SECURITY.md](SECURITY.md))`. **Not "audited".**

Then check the page: `app/src/index.html`'s `#/docs` already says the contracts "will be read by
the shared two-model agent method before any mainnet deployment". After this task that sentence is
in the past tense and is **false as written**. It is one sentence in a file the milestone puts out
of scope — `MILESTONE.md` § Out of scope, "any change under `app/` beyond … the claims in `#/docs`
and `docs/REFERENCE.md` it makes false", which **admits exactly this change**. Make it, and nothing
else under `app/`: the review has happened, `SECURITY.md` records it, and the page says so. A
change to `app/src/index.html` moves the bundle, so re-run the dapp tests and the build.

Check: `grep -c 'none yet' README.md` → 0; `grep -c 'will be read by' app/src/index.html` → 0;
`devbox run -- node --test test/*.test.mjs` passes at its new count; `git diff --stat $SHA -- app/`
lists only `app/src/index.html`.

### Step 10 — Hygiene, handoff, PR

`forge build --force` (no `Warning (` or `warning[`), `forge test`, `forge snapshot --check
--no-match-test 'testFuzz_'`, `forge lint`, `make slither`, `forge fmt --check` last;
`git diff --stat $SHA -- src/ scripts/forge/Deploy.s.sol scripts/forge/DeployApp.s.sol` empty.

`HANDOFF.md` beside this file: the provenance block verbatim; wall clock and tokens per leg; the
known-answer grading per leg; finding counts by severity for both passes; the blind tree's listing;
step 7's three answers; where the two skill symlinks pointed before and after; the baseline table
re-measured; and one line per finding with its disposition.

PR titled `docs(m03): the two-model review and SECURITY.md`, in the PR template's form. It closes
nothing on its own — #14 is already closed and #66 is M04's. Merge is the Product Owner's.

## Acceptance criteria

1. `git diff --stat $SHA origin/main -- src/ scripts/forge/Deploy.s.sol scripts/forge/DeployApp.s.sol`
   prints nothing, **re-run on the branch at the end of the task as well as at step 0**; and
   `git diff --stat $SHA -- src/` on the branch prints nothing. The reviewed commit is final and no
   contract changed here.
2. `audits/<date>/AUDIT.md` exists; its provenance block reads `dirty: no`, names `$SHA`, and its
   **`sandbox` line names a `bwrap` version, not `none`**; both leg directories are non-empty.
   That is criterion 4's "complete in the method's own sense".
3. `grep -vE '^\s*(#|$)' audits/SCOPE | wc -l` → 4, the files decision 36 names, and the exclusion
   block gives a reason for each of `Chunks.s.sol`, `Seed.s.sol`, `test/`, both `lib/` entries,
   `app/`, `tools/` and `mk/`.
4. Every `/*@inline <f>@*/` target of `app/src/index.html` at `$SHA` is either a line of
   `audits/SCOPE.frontend` or an entry in its exclusion block with a reason — checked by listing
   both and diffing, with the output in the handoff. The population is the seven directives
   measured at `0469730`; re-derive it at `$SHA` rather than trusting that number.
5. `bash scripts/audit-blind.sh check $SHA` exits 0, so `audits/KNOWN_ANSWER.md`'s header is
   `$SHA`'s; its "Still in the code" list has an entry per criterion-4 shape, each citing a
   decision number read from `docs/ROADMAP.md`; and the legs could not have read it —
   `find audits/<date> -iname '*KNOWN_ANSWER*'` is empty and the recorded tree listing shows none.
6. `audits/<date>/AUDIT.md`'s grading section states, per leg, which of the known answers it found.
7. `audits/<date>/frontend/AUDIT.md` exists with one non-empty directory per leg; the handoff
   answers § The front-end pass's three open items in prose; no rendered prompt in the handoff
   contains a `<!-- SCOPE -->` or `<!-- OUTDIR -->` marker.
8. `SECURITY.md` has, in order: Prior reviews, Threat model, Findings — disposition, Front end —
   disposition, Invariants the suite holds, Known shapes, Static analysis — disposition, Carried
   issues — disposition, What the review did not cover, The reviewed commit. The finding count in
   § Findings — disposition equals the count in `AUDIT.md`, and in § Front end — disposition equals
   the front-end `AUDIT.md`'s; both numbers are stated. `grep -c 'two-model agent review'` ≥ 1.
9. `make security-tests` exits 0, and `make slither` exits 0 on `$SHA` with every line number in
   § Static analysis belonging to that commit — the check is the diff of the section's numbers
   against a fresh run, not a re-read of the section.
10. `grep -c 'none yet' README.md` → 0; `grep -c 'will be read by' app/src/index.html` → 0;
    `git diff --stat $SHA -- app/` lists only `app/src/index.html`.
11. `devbox run -- node --test test/*.test.mjs` passes on **v24.12.0**, with the version printed
    beside the count; `forge test` passes at `+0` suites over `$SHA`'s; `forge build --force`,
    `forge snapshot --check --no-match-test 'testFuzz_'`, `forge lint` and `forge fmt --check` are
    clean; `git status --porcelain` is empty afterwards.
12. `grep -c bubblewrap devbox.json` → 1; `grep -c 'audits/(.*/transcripts/|mutation/)'
    .pre-commit-config.yaml` → 1 (added here or by t03); `grep -c 'fragment: forge-audit'
    AGENTS.md .gitignore` → 1 each.
13. CI is green on the merge commit.

Milestone criteria closed: **4** and **5**. Criterion 1's `decision`-issue half is closed only if
open question 1 is filed and ruled, as it says.

## Out of scope

- Any change under `src/`, `scripts/forge/Deploy.s.sol` or `DeployApp.s.sol`. A finding that wants
  one is a row reading `accepted → m03-t05`; the change, its test and the re-run are t05's.
- Editing `AUDIT.md` or anything under a leg directory. Audits are append-only; a finding we think
  is wrong is dispositioned in `SECURITY.md`, not corrected in the artifact.
- A second full run because the findings disappoint. One run; a **failed leg** voids a run and is
  re-run, which is a different thing.
- `SECURITY.md` § Mutation — m03-t03's, and this task does not write it.
- `RUNBOOK.md`, the salts and the rehearsal — m03-t06's. The runbook may be drafted in parallel
  (`MILESTONE.md` § Phases) and is not drafted here.
- Any change under `app/` except the one false sentence step 9 names. Everything else there is
  signed off.
- Changing the shared `forge-audit` fragment, including adding its missing `devbox` manifest. The
  handoff says what it needs; `shared` is Denizen's and is not edited from a project branch.
- `audit-check` in CI. The workflow installs it on a release tag and on request, deliberately: a
  project still changing `src/` between reviews fails it on purpose.
- The `7` / `8` slither-count disagreement between `MILESTONE.md` and `SECURITY.md`. Noted, fixed
  at close-out.

## Open questions

1. ~~**Does the front-end pass read the whole shipped bundle, or decision 36's three files?**~~
   **Ruled (a) by Denizen on 2026-12-08**, in Telegram: review the whole bundle, on the architect's
   recommendation. [#74](https://github.com/dnznlabs/drop/issues/74) closed; decision 36 amended in
   this PR with the **generating rule** rather than a longer list, so a file landing in `app/src/`
   later is in scope without another ruling, and each exclusion carries a reason that can expire.
   The options and the reasoning are kept below as the record of what was decided against.
   *Options.* (a) Amend decision 36's front-end half to the eight files in step 3: the five added
   are all in the page the build emits, and one of them, `app/src/wallet.js`, consumes
   `eip6963:announceProvider` data any extension can emit and asserts in its own comments that a
   wallet's name is "only ever handed on as text". Cost: a wider scope, so a longer pass and more
   to disposition. (b) Leave the decision as written: cheaper, and the pass reviews an injection
   point (`index.html`'s inlined scripts) without the files inlined into it — which is the exact
   shape the method's first rule exists to forbid, and `rake`'s own `SCOPE.frontend` includes
   `build.mjs`, `eth.js`, `layout.html` and `inline-scripts.mjs` for that reason.
   *Recommendation.* (a). The one-way door here is the upload, not the review: a page served from a
   contract cannot be patched, so a file left unread is read by strangers instead.
   *Default if no answer arrives.* (a), the step 3 list, taken when step 3 starts. It is a widening,
   so it cannot make the pass miss something the narrow list would have caught.
   *Record.* An amendment to decision 36 in `docs/ROADMAP.md` § Decisions, numbered as an amendment
   rather than a new decision, plus the `decision` issue this question is filed as — criterion 1
   requires that issue closed before M03 closes.
2. **Does the front-end pass get its own answer file, and where does it live?**
   `audits/KNOWN_ANSWER.example` says one answer file per scope file and that a front-end pass is
   "graded against its own answer, never this one", but the template names no path and `rake` has
   only `audits/KNOWN_ANSWER.md`. *Options.* (a) `audits/KNOWN_ANSWER.frontend.md`, matching
   `SCOPE.frontend`, listed in the handoff as what the fragment should adopt. (b) no front-end
   answer: the pass runs ungraded and says so. *Recommendation and default.* (a), with its three
   lists; drop has no prior front-end findings, so "Still in the code" is whatever `#/docs` and
   `docs/REFERENCE.md` already admit, and the value is that an ungraded pass cannot tell a thorough
   leg from a lazy one. This is the architect's call unless the Product Owner wants it otherwise.
3. **Which host runs it.** The method needs `claude`, `codex` logged in and `bwrap` on one machine.
   On 2026-12-06 neither of the two measured had all three; **this host has all three as of
   2026-12-07** (`bwrap` 0.12.0, `codex` 0.174.0 logged in, `claude` 2.1.332). *Default:* run it
   here, and record the three versions in the provenance block, which the runner does anyway.
   Re-measure on the day: a CLI that auto-updated between the plan and the run changes the record,
   not the result.

## Context

- [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 4 and 5, § Phases (Phase 3),
  § Needs from the Product Owner (D1, and the bubblewrap sentence), § Out of scope.
- `docs/ROADMAP.md` § Decisions 26, 27, 28, 29, 30, 36, 37 and § Not on the roadmap, for § Known
  shapes and for step 4's citations.
- The method, once installed: `audits/README.md` § Scope, § Running it, § Provenance, § Running
  blind, § The sandbox, § The reviewed source, § The known answer, § The front-end pass, § Known
  limits. Before installation, the same file at `shared`
  `templates/forge-audit/files/audits/README.md`, and `templates/forge-audit/README.md` for the
  prerequisites and the `check-added-large-files` line.
- The worked examples, both in `rake`: `docs/milestones/m03/tasks/m03-t04/TASK.md` and its handoff
  — note that its hand-built blinded tree and its `KNOWN_ANSWER_FILE` patch are **now in the
  fragment** (`audit-blind.sh`, `audit-sandbox.sh`), so this plan installs instead of building; its
  `SECURITY.md` for the section shapes; and `audits/2026-11-17/frontend/` for the only front-end
  pass anyone has run.
- [m03-t02 `HANDOFF.md`](../m03-t02/HANDOFF.md) for the invariant properties § Invariants the suite
  holds names, and [m03-t01 `HANDOFF.md`](../m03-t01/HANDOFF.md) for the claim-gas figures step 4
  adds to the known answer.
