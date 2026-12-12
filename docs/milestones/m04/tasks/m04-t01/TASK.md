# m04-t01 — Close-out

Milestone: [M04](../../MILESTONE.md) · Phase: 5 — Close-out

When this is done, `MILESTONE.md` has a § Re-run at close-out that records criteria 1 to 11 re-run on
the final `main`, each marked *holds* with its output or *fails* with what is missing. `ROADMAP.md`'s
M04 row is dated, and § Phases, Phase 5 lists what M04 changed in `RUNBOOK.md` and what that means for
M05. M04 is done when the Product Owner merges this task's PR. The PR closes #112 if his signoff line
is in by then.

**Roles.** Team loop since 2026-12-11, 16:00 CST (`MILESTONE.md` status line). The engineer re-runs
the criteria and writes the record. The architect's share is criterion 10's cold follow, recorded on
#112 before this task's PR is reviewed. The Product Owner's share is criterion 9's device facts and
the signoff line.

## Baseline, measured at `main` `d05faa4` on 2026-12-12

| Measured | Value |
|:--|:--|
| `gh issue list --label decision --state open` | empty |
| `gh issue list --label carried --label m04 --state open` | #116 (the phone wallet's first refusal) |
| `gh issue list --label m04 --state open` | #112, #116 |
| `git diff --stat 09a654c d05faa4 -- src/` | empty |
| check runs on `d05faa4` | `security-tests` success, `audit-check` skipped. The `ci` workflow did not run on that docs-only merge |
| criterion 9's open items | listed on #112 (comment 7658541090): the device versions, the name resolved on Sepolia and the signoff (each since ruled, step 4), and the "vault paid" wording |

## Plan

Rehearsed: none of this plan's steps was run end to end; the baseline rows above were run at
`d05faa4`. Each step names its own check.

1. **Branch from the final `main`.** The final `main` is the last merge before this PR, not
   `d05faa4`. Set `BASE=$(git merge-base origin/main HEAD)`, and quote `BASE` as the commit in the
   record's first line. If `main` moves while this PR is open, re-run step 3's criteria 4, 6 and 11
   against the new base, and say so in `HANDOFF.md`.
2. **Write the M05 runbook list first, since it reads only history.** Under § Phases, Phase 5, add
   **What `RUNBOOK.md` changed, for M05**: one line per change M04 made to `RUNBOOK.md`, in the order
   merged. Each line gives the PR, what changed, and what it means for M05. The source is
   `git log --first-parent --format='%h %s' 03f556f..$BASE -- RUNBOOK.md`, read against each merge's diff. Measured at `d05faa4`, that is 21 lines: 6 PR merges (#92, #93, #96, #99, #105, #110) and 15 Run A record commits pushed straight to `main`. The 15 get one line together, naming them as § Record entries that changed no step. That covers
   at least criterion 3's six amendments, Run A's deviations (#99), and both corrections to step 1a's
   note (#105, #110). Criterion 3 also asks for one specific answer: whether any M05 chain both
   prices creation as Sepolia does and enforces 16,777,216 gas per transaction. Answer it from
   `docs/REFERENCE.md` § Gas › On the testnets and the M05 chain list in `ROADMAP.md`. If it can't be
   answered from what was measured, write "not measured", name the reading that would settle it, and
   don't estimate. Check: every merge in that log appears on a line, and the direct commits are named on the one line.
3. **Re-run criteria 1 to 11** on `BASE`, through `devbox run --`, and record each under a new
   § Re-run at close-out after § Acceptance criteria, in M03's form (`m03/MILESTONE.md` § Re-run at
   close-out): the criterion's number, **Holds** or **Fails**, and the output that shows it. A
   criterion about a chain is re-read from the chain, not quoted from § Record. Each criterion's
   command is in its own text. The ones that need care:
   - **1:** scoped to M04. Run `gh issue list --label decision --state open` and record its output as
     it is. At `98d7a28` it prints #120 to #125, M05's D1 to D6, opened when #118 merged, after every
     M04 send. The criterion is a gate before M04's first send, so it **holds** if no open `decision`
     issue lacks the `m05` label: `gh issue list --label decision --state open --json number,labels
     --jq '[.[]|select(all(.labels[].name; .!="m05"))]|length'` → 0. Quote both outputs. The
     architect amended this on 2026-12-12, after opening #120 to #125 changed the reading.
   - **4:** the reads on both chains, through each chain's `PUBLIC_RPC` entry in `app/src/index.html`.
   - **5:** Etherscan's `getsourcecode` and Sourcify's API, for 3 contracts × 2 chains, giving 12
     reads.
   - **3:** not re-run. Its rehearsal was required at the commit Run A deployed, and #96 did it at
     `2989446` (`RUNBOOK.md` § Rehearsed on anvil, Run A's commit). Quote that walk. The walk on the
     file as amended since is criterion 10's cold follow, and step 3's entry for criterion 10 cites
     it, so the two aren't run twice.
   - **6:** `make dapp-nodev` at the last upload's commit (`15f1569`, `RUNBOOK.md` § Uploads' last
     rows), against `make chain-doc` on each chain now. The freeze sub-criterion of 2 is
     `git diff --stat 15f1569 $BASE -- app/`, which must be empty.
   - **9:** the § Phases, Phase 4 table as it stands, plus whatever the Product Owner has supplied on
     #112 by then. A missing item makes this criterion **Fails**, naming the item. Don't write the
     Product Owner's facts or signoff for him.
   - **10:** quote the architect's cold-follow result from #112 with its comment link. If it names a
     command that needed another document, step 6 applies.
   - **11:** `forge test`, `node --test test/*.test.mjs`, `make slither` and `make security-tests`
     on `BASE`, with their counts. Also `git diff --stat 09a654c $BASE -- src/`. **CI:** `ci.yml` skips
     changes that touch only `**.md`, so it won't run on this PR or its merge. Read `ci` on the last
     merge that ran it (`77774da` at `d05faa4`, success). Then show `git diff --stat <that merge> $BASE -- . ':!*.md'`
     is empty, and record `security-tests` on this PR's merge commit.
4. **Amend criterion 9's device clause, as the Product Owner ruled.** On 2026-12-12 Denizen ruled that the device rows record the platform and the wallet, and not their versions. In criterion 9's *What only a device can vouch for*, replace "with the wallet and browser versions recorded" with "with the platform and wallet recorded". In Phase 4's table, add to his device row: desktop, MetaMask in Chrome; phone, MetaMask on iOS. Below the table, record the extra Android run as a line of its own (#112, comment 7658736013): the `set` sent with `cast` and his claim sent through the page, with their hashes. Mark it as outside criterion 9's two rows, so it counts as neither of them. Add the ruling to `ROADMAP.md` § Decisions as the next number after 47. Paraphrase it and name him as the one who ruled; don't quote him. Check: `grep -c 'wallet and browser versions' docs/milestones/m04/MILESTONE.md` → 0.
   **Two more rulings, same step.** Denizen ruled both on 2026-12-12 at 14:00 CST. Paraphrase each and
   name him.
   - **The name check leaves M04.** Remove ", and a name resolved on Sepolia (decision 17)" from
     criterion 9. Record it as decision 49, with its reason as measured that day: his names are on
     mainnet, the WNS registry has no code on Sepolia, `0x5e21…6aCD` holds no name, and the page
     reads names on the document's chain. The check moves to M05 criterion 7.
   - **The signoff.** Under § Phases, Phase 4, add the dated line: Denizen signed off M04 on
     2026-12-12. Mark the milestone done only once criteria 10 and 11 hold in this PR (step 8).
   Check: `grep -c 'a name resolved on Sepolia' docs/milestones/m04/MILESTONE.md` → 0.
5. **Fix the vault row's wording** in § Phases, Phase 4: the vault *received* 0.0002 ETH, it didn't
   pay it. Its balance was 0.04392 ETH at block 12,324,137 and 0.04412 ETH at 12,324,138, the
   `executeQueued` block (`cast balance --block`). Check: `grep -c 'the vault paid' MILESTONE.md` → 0.
6. **Only if the cold follow names a command:** amend `RUNBOOK.md` in this PR so that the command
   needs nothing outside the file, and ask the architect on the PR to follow again. Criterion 10
   holds only on a follow made after the last amendment.
7. **Dispose of #116**, per the open question below. Relabel it `m05` with a one-line reason in a
   comment, or close it with the reason. Check: the carried-and-m04 list prints nothing.
8. **Date the roadmap row and the status line.** `ROADMAP.md`'s M04 row reads **done** with the
   date and this PR. `MILESTONE.md`'s status line reads done. Do this only if every criterion in
   step 3 holds. Otherwise leave both as in progress, and say in the PR what is still missing.

## Acceptance criteria

- § Re-run at close-out has eleven numbered entries, one per criterion, each **Holds** or **Fails**
  with its output. `grep -cE '^(1[01]|[1-9])\. \*\*(Holds|Fails)' docs/milestones/m04/MILESTONE.md` → 11.
- § Phases, Phase 5 has the M05 runbook list, with one line per PR from step 2's `git log`, and the
  M05 answer criterion 3 asks for.
- `gh issue list --label carried --label m04 --state open` prints nothing.
- `grep -c 'the vault paid' docs/milestones/m04/MILESTONE.md` → 0.
- `grep -c 'wallet and browser versions' docs/milestones/m04/MILESTONE.md` → 0, and `ROADMAP.md` § Decisions has the device-row ruling as decision 48.
- The roadmap row and status line read done only if all eleven hold. The PR closes #112 only if the
  signoff line is in.
- `git diff --stat $BASE -- src/ app/` is empty. `RUNBOOK.md` changes only under step 6.

## Out of scope

- **The Product Owner's facts:** the name resolved, the signoff line. If they
  are missing, criterion 9 reads **Fails** and names them.
- **Any byte under `src/` or `app/`**, including a fix for #116. A page change reopens criterion 2's
  freeze and needs a Run B.
- **M05's `MILESTONE.md`**, which is the architect's plan PR. This task's runbook list is one of its
  inputs, and doesn't write it.
- **Anything on mainnet.**

## Open questions

1. **Question.** Is #116, MetaMask iOS refusing the first claim with `must provide an ethereum
   address`, fixed in M04 or carried to M05?
   **Options.** (a) Carry it to M05, relabelled `m05`, and reproduce it there before mainnet. This
   costs nothing now and leaves a known rough edge on the testnets. (b) Fix it in M04. That needs a
   reproduction, an `app/` change, a Run B on both chains with two signing rounds, and a new phone
   run.
   **Recommendation.** (a): the claim went through after a reconnect, no funds were at risk, and M05
   re-runs device acceptance on mainnet anyway.
   **Default.** (a), taken at step 7 if there's no ruling by then.
   **Record.** #116's relabel comment, and this task's PR.

## Context

- `MILESTONE.md` § Acceptance criteria, § Phases (Phase 4's table and Phase 5) and § One-way doors.
- M03's close-out form: `docs/milestones/m03/MILESTONE.md` § Re-run at close-out.
- `RUNBOOK.md` § Which run is this, § Record, § Uploads and § Rehearsed on anvil.
- #112 (criterion 9's open items, and criterion 10's result when posted), #116.
