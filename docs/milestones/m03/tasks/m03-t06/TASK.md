# m03-t06 — The runbook

Milestone: [M03](../../MILESTONE.md) · Phase: 4 — The runbook

When this is done, `RUNBOOK.md` at the repo root is one ordered list, parameterised by network, that
puts `DropFactory`, its implementation and `App` at the same addresses on every chain of criterion 7
and creates DNZN's first drop at the address it predicted **offline, before any transaction**. It has
been **run** on two anvils with different chain IDs, and every address matched the offline prediction
on both. It says what the door requires, each clause a non-empty grep. Criteria 6 and 7 close here.

**Roles.** Solo mode. `TASK.md` is written anyway, as t02's and t04's were, because this task is the
one that turns a document into a procedure and the milestone's own words for an unrehearsed runbook
are "a list of guesses".

**Sequencing.** This task may be drafted while Phase 3 runs (`MILESTONE.md` § Phases) and it does not
wait for t05. **But its two deliverables split on that:** the runbook's *method* reads no finding and
can be written now, while the *salts* and the *rehearsal's addresses* are against the code Phase 3
signs off. So write and rehearse now with the figures below, then re-mine and re-run on the final
`main` — which is where criterion 6 is measured, at Phase 5 close-out. Write nothing into the runbook
as a literal address except the keyless proxy's and the Ops vault's, which no build changes.

## Baseline, measured at `main` `2c25404` on 2026-12-08

Every figure here is a **rehearsal** figure: it is this commit's, not the review commit's, and the
plan's own steps re-measure all of it. `src/` has not moved since `0469730`, so the sizes still read
`Drop` 7,664 runtime, `DropFactory` 1,142 with 9,001 of init code, `App` 7,155.

| Measured | Value at `2c25404` |
|:--|:--|
| `forge inspect DropFactory bytecode` | 9,001 bytes, keccak `0x6b0181dfa04b698d0610c11d66e79154e15f2dc4f3380021f7d99da0ed562fcd` |
| `App` init code **with constructor args** (`OWNER` the Ops vault, `APP_VERSION` `v1.0`) | 7,910 bytes, keccak `0xd725a1324eabac0b25083b87bbb4805bc6356d78bc168c4c368dc530f9e77cfc` |
| `cast create2 --deployer 0x4e59b448… --starts-with 00d7` against the factory hash | found in **1.905878 ms**, 10 threads → `0x00D7C420f2FC139C70F21C6BDa2122114CBBcbF8`, salt `0x82ad3084eb2450e455309e3c4253d39b9f576edab5968eef39af65d29ecf88c4` |
| the same with `--starts-with 00a3` against the `App` hash | found in **4.492569 ms** → `0x00A36e94F9fB6Afa59924726e951E43Ae9F67930`, salt `0x8ad68ee282ddc7b4afb2f05f8500f6af0b1501d2c0973713eaf559dcb12c62da` |
| `mk/10-forge.mk`'s `DEPLOYED` | already selects `"CREATE" or "CREATE2"` — Rake had to fix this and the fix is ported, so nothing to do |
| `app/src/index.html:40` `NETWORKS` | `[1, 8453, 42161, 10, 4326, 4663, 11155111, 84532]` — criterion 7's eight, in that order |
| `App`'s owner-gated surface | `addChunk`, `setChunks`, `addWidgetChunk`, `setWidgetChunks`, `setVersion`, `lock` are all `onlyOwner` |

**Both prefixes are reachable in milliseconds**, so decision 38 costs nothing and the "hours" worry
is settled. Two traps found while measuring, both of which will cost someone an hour otherwise:

1. **`git worktree add` does not populate submodules.** In a fresh worktree `forge inspect
   DropFactory` succeeds — `src/Drop.sol` has no imports — while `forge inspect App` fails with
   `Source "solady/auth/Ownable.sol" not found`. A half-failure reads like a broken contract rather
   than a missing checkout. Run `make setup` (`git submodule update --init --recursive`) first;
   `make libs` only checks. **And the half that succeeds is wrong:** forge's auto-detected
   remappings are in the metadata settings and the metadata hash is in the bytecode, so with `lib/`
   empty `DropFactory` hashes to `0x7b0ccfca…b902` instead of the table's `0x6b0181df…2fcd`, on
   identical `src/`. This plan's first draft carried that hash and a salt mined against it. Read an
   init-code hash only from a tree whose `lib/` is populated, after `forge build --force`.
2. **`--starts-with` is a regex, anchored.** `cast create2` echoes `Regex patterns: ["^00d7"]`.
   Pass plain hex and nothing else. Also: neither `bc` nor `/usr/bin/time` is in the devbox
   environment, and no external timer is needed — `cast create2` prints its own elapsed time, which
   is where both figures above come from.

## Plan

Every command runs from the repo root through `devbox run --` (forge `1.7.1-dev`; `cast` is not on
the host PATH). Branch `m03/t06-runbook` from `origin/main`. Check hooks with
`ls "$(git rev-parse --git-path hooks)" | grep -v '\.sample'` (expect `pre-commit` and
`post-commit`); do not run `make init`; **do** run `git submodule update --init --recursive` in a new
worktree. Two anvils are needed in step 7 — run `ss -ltn` first and pick ports nobody else on this VM
holds; another agent's `make serve` has held 8545.

### Step 0 — Open question 1 is ruled

**Decision 41 ([#76](https://github.com/dnznlabs/drop/issues/76), 2026-12-08): `App` is constructed
with the Ops vault as owner**, so `OWNER` is `0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790` in every
step and the baseline's `App` hash already assumes it. Nothing in this plan waits. The same ruling
sets the upload's shape, which is step 6.4.

### Step 1 — Prove the scripts place through the proxy, on anvil

Decision 12 names Arachnid's keyless deterministic-deployment proxy
`0x4e59b44847b379578588920cA78FbF26c0B4956C`, and both scripts already take their salt from the
environment (`Deploy.s.sol`'s `FACTORY_SALT`, `DeployApp.s.sol`'s `APP_SALT`, each `vm.envOr(…,
bytes32(0))`). Prove Foundry routes a salted `new` to exactly that address rather than assuming it:
on an anvil at a chain ID no other step uses, deploy with a non-zero salt and check three things —
the landed address equals `cast create2 --deployer $PROXY --salt <s> --init-code-hash <h>`, the
broadcast log's `transactionType` is `CREATE2`, and its `to` is the proxy.

Record both addresses and the log lines. `make addresses` already reads `CREATE2`, so it needs no
change; confirm that by running it rather than by reading line 21.

Check: the three equalities hold and are quoted in the handoff.

### Step 2 — `RUNBOOK.md`, the shape

Model it on `rake`'s `RUNBOOK.md` at `origin/main` — **name the commit in the handoff** — and cut it
to what Drop deploys. Rake's headings, with what Drop does with each:

| Rake's section | Drop |
|:--|:--|
| § Not in this runbook | keep. It is where `grep -c 'lock()'` must be the only hit (criterion 6) |
| § Which run is this | keep. One line per run with its commit, so a second run cannot be read as the first |
| § 0 — variables | keep, as step 3 |
| § 1 — the chains | keep, as step 4: the eight-chain table and the proxy check |
| § 2 — the steps | keep, as step 5 |
| § The gateway | **cut.** Drop's gateway is M04's and has no contract of its own here |
| § Record, § Uploads, § Rehearsed on anvil | keep § Rehearsed on anvil (step 7). § Record and § Uploads are filled by M04, and exist here as empty headings with one line saying which milestone fills them |
| § Executed on mainnets | **cut.** M05's, and an empty heading inviting a paste is worse than no heading |

One ordered list, parameterised by network: a reader sets the § 0 variables for a chain and walks the
steps. **No step may say "as above" or "repeat for each chain"** — that is the phrasing that made
`state-collection`'s runbook unrunnable until someone ran it.

Check: `grep -c 'lock()' RUNBOOK.md` and every hit is under § Not in this runbook.

### Step 3 — § 0, the variables

Three groups, and the grouping is load-bearing because it says what a reader may type and what they
may not:

- **Typed per run:** `RPC`, `CHAIN_ID`, the signer flags.
- **Read from the decisions, never from memory:** `PROXY`
  `0x4e59b44847b379578588920cA78FbF26c0B4956C` (decision 12); `OWNER`, the Ops vault (decisions 39 and 41);
  `CREATOR`, the org-wide DNZN Creator key (decisions 11 and 13) — **the runbook states the address
  and says it is unrecoverable and part of every drop address**; `APP_VERSION` `v1.0` (decision 30);
  `FACTORY_SALT` and `APP_SALT` (decision 38, step 5); `DNZN_SALT` as `${CREATOR}` followed by
  eleven zero bytes and `01` (decision 40).
- **Computed by step 5's preflight, never typed:** the factory, implementation, `App` and DNZN drop
  addresses. Each has the command beside it, and the runbook says in as many words that a reader who
  types one of these instead of computing it has not followed the runbook.

`DNZN_SALT` gets its own sentence explaining why it cannot be chosen freely:
`DropFactory.create` reverts `SaltDoesNotStartWith()` unless `uint256(salt) >> 96` equals
`uint160(msg.sender)`, so the top 20 bytes are the Creator key by the code and the low 12 are the
whole choice.

### Step 4 — § 1, the chains, and what the door requires

A table of the eight chains in `app/src/index.html:40`'s `NETWORKS` — 1, 8453, 42161, 10, 11155111,
84532, and M05's stretch pair 4326 and 4663 — each row carrying the `cast code $PROXY --rpc-url
$RPC` command and **the 69 bytes it must answer**. Quote the expected runtime once, above the table,
and have the rows name the check rather than repeat the bytes.

Then, in prose, each a non-empty grep for criterion 7:

- the Creator key is unrecoverable and part of the address (decisions 11 and 13);
- a `cast code` of `predict($DNZN_SALT)` on every chain **before** `create`, so a drop is never
  created over code;
- the EVM each chain must execute: `PUSH0`, `cancun`, and **transient storage, which the reentrancy
  lock uses** — name the opcodes, because "cancun" alone is a claim a chain can half-meet;
- the asset is chosen before the address is funded;
- the commit rule for the bundle that ships (`app/commit.mjs`, decision 30);
- **what to do where the proxy is absent**, which is to send its presigned keyless transaction
  before step 1, so a stretch chain keeps the shared address.

**Performing these against a public endpoint is M04's, per chain.** This step writes the check; it
does not run it. Say that in the section, so a reader of M03's close-out does not read a written
check as a performed one.

### Step 5 — Mine both salts, against the final init code

`APP_SALT` only after step 0; `FACTORY_SALT` does not wait. Both from a tree whose `lib/` is
populated, after `forge build --force` (baseline trap 1).
`cast create2 --deployer $PROXY --starts-with 00d7 --init-code-hash $(cast keccak
$(forge inspect DropFactory bytecode))` for the factory, and the same with `00a3` against `App`'s
init code **with its constructor arguments ABI-appended** — `forge inspect App bytecode` concatenated
with `cast abi-encode "f(address,string)" $OWNER "$APP_VERSION"`, minus the second's `0x`. The
baseline table has both commands' output at `2c25404` as a worked example; the figures are rehearsal
values and are re-measured here.

Record, for each: the init-code hash, the mined salt, the resulting address, and **the commit the
hash was read at**. A salt is tied to one bytecode and, for `App`, to one owner and one version —
write that sentence into § 0 beside the two salts, because it is the sentence that stops someone
reusing them after a `src/` change.

Check: for each salt, `cast create2 --deployer $PROXY --salt <mined> --init-code-hash <hash>`
re-prints the recorded address; both addresses start with their prefix; and both hashes re-read
after a second `forge build --force` equal the recorded ones.

### Step 6 — § 2, the steps

In order, each ending in a read that proves it:

1. **Preflight, nothing broadcast.** Proxy has code; both init-code hashes recomputed from this
   checkout equal the ones § 0 records beside the salts, and the step refuses when either differs,
   because a salt sent with other bytecode lands at an address nobody predicted; the four addresses
   computed offline; `cast code`
   of each is empty; the signer's balance covers the step's gas at the run's ceiling. **The funding
   gate takes a margin above the rehearsal total, not equality** — `state-collection`'s real run came
   in 2.9% above its rehearsal, which left 1.7% of margin where the runbook implied 4.6%. State the
   margin and why it exists.
2. **The factory**, `FACTORY_SALT` exported. The logged address equals the preflight's;
   `implementation()` answers the preflight's implementation; the implementation has code.
3. **`App`**, `OWNER`, `APP_VERSION` and `APP_SALT` exported. Address equals the preflight's;
   `owner()`, `version()` and whether it is locked are read back and recorded.
4. **The document, in one proposal** (decision 41). `make dapp-nodev` against `CHAIN_ID`. Then
   any funded key writes the chunks of both documents **outside `App`** with `SSTORE2.write` and
   prints their pointers; nothing `App` serves moves, and a run that stops part-way costs only its
   gas. Then each signer cuts the same build on their own checkout, compares every pointer's code
   with it byte for byte and in order, and gets the one call the vault signs: its `batch` over
   `setChunks(ptrs, true)` and `setWidgetChunks(ptrs)`, whose calldata is a few addresses. Propose,
   sign, execute as `rake`'s § 4b and 4c; read back `html()` and `widget()` against the build.
   `addChunk` and `addWidgetChunk` are never called. **This is not `rake`'s § 4a**, which sends each
   chunk's bytes through the vault as its own proposal; it is `state-collection`'s later shape, and
   `shared`'s `onchain-dapp` template carries it at `c2c9a14`: `Chunks.s.sol`'s `write()`,
   `tools/upload-calldata.mjs` with its test, `test/Chunks.t.sol`, and the `chunks-write`,
   `upload-calldata` and `upload-verify` targets. Port those, naming the commit in the handoff. The
   template knows one document and Drop has two, so the port adds the widget's list to each, and
   that addition is proposed back to `shared` in the same task. `src/App.sol` does not change: both
   setters already take pointers from calldata and refuse one that is not a chunk.
5. **Explorer verification, named and not run.** Which command, which key, and that it is M04's.
6. **DNZN's `create`**, sent by the Creator key, after a `cast code` of `predict($DNZN_SALT)` comes
   back empty. Read back `snapshot()`, the owner, and the drop's `version()`.
7. **Stop.** What is deliberately not done: `lock()`, any renounce, any public network.

### Step 7 — The rehearsal, criterion 6 verbatim

Two anvils, `--chain-id 31337` and `--chain-id 31338`, each with the keyless proxy's runtime code
at `0x4e59b44847b379578588920cA78FbF26c0B4956C` before step 1. Read `cast code` there first: `rake`'s
rehearsal needed no `anvil_setCode` because anvil already carried it.

**No real key is loaded.** With the real `OWNER` and `DNZN_SALT` (open question 2), the Ops vault has
no code on anvil and `create` reverts unless the sender is the Creator key, so both act through
`anvil_impersonateAccount` and `--unlocked`, funded with `anvil_setBalance`. That proves the
addresses and the calls. It does not prove the vault's propose, sign and execute, and
the record says so in as many words rather than leaving the reader to infer it. Walk the runbook start to
finish on both. What must hold, and these are the criterion's words, not a paraphrase:

- `DropFactory` lands at the address the runbook predicted **offline before any transaction**, and
  the same address on both;
- `implementation()` answers the same address on both;
- `App` lands at its predicted address on both;
- `predict($DNZN_SALT)` answers the same address on both, **equal to the one `RUNBOOK.md` states as
  DNZN's first drop**.

Record it under § Rehearsed on anvil: the commit, both chain IDs, every predicted address beside every
landed one, and the gas each step consumed — the last because step 6's funding gate needs a rehearsal
total to take its margin above.

**Running it is the point.** Every defect `state-collection`'s runbook had was invisible to a reader
and obvious to a runner: it never broadcast one of its own deploy scripts, and a build command was
written for flags that no longer existed. Where the runbook turns out to be wrong, **fix the runbook
and re-run from the top**, and say in the handoff what the first pass got wrong. A rehearsal with no
deviations recorded is a rehearsal nobody believes.

### Step 8 — Docs, handoff, PR

`README.md`'s quick start gains `RUNBOOK.md`. `MILESTONE.md`'s t06 row and criteria 6 and 7 get their
measured output. `HANDOFF.md`: the step-1 equalities; both mined salts with their init-code hashes and
the commit read at; the rehearsal table; the gas totals; every deviation; and open question 1's answer
with what it changed. PR `docs(m03): the runbook, rehearsed on two anvils`.

## Acceptance criteria

1. `RUNBOOK.md` exists at the repo root, is one ordered list parameterised by network, and contains
   no `as above` or `repeat for each chain`: `grep -ciE 'as above|repeat for each chain' RUNBOOK.md`
   → 0.
2. `grep -c 'lock()' RUNBOOK.md` is non-zero and **every** hit is inside § Not in this runbook —
   proved by the line numbers of the hits against the section's range, both quoted.
3. § Rehearsed on anvil records, for chain IDs 31337 and 31338 and from one walk of the runbook on
   each: `DropFactory`'s predicted and landed address, equal and identical across the two;
   `implementation()`, identical across the two; `App`'s predicted and landed address, equal and
   identical; and `predict($DNZN_SALT)`, identical and equal to the address § 0 names. Eight
   equalities, each with the command that printed it.
4. Every address in § Rehearsed on anvil was computed **before** its transaction. The evidence is the
   preflight output quoted above the deploy output in the same record, not an assertion that it was.
5. Both salts are mined against init-code hashes read at a named commit whose `src/` diff to the
   review commit is empty, and `cast create2 --salt <mined> --init-code-hash <hash>` re-prints each
   recorded address. Both addresses start with `00d7` and `00a3` (decision 38).
6. Criterion 7's seven clauses are each a non-empty grep on `RUNBOOK.md`, listed with the matching
   line. The eight-chain table has a row per `NETWORKS` entry — derive the population from
   `app/src/index.html` at the branch head rather than from the eight listed in this plan — each
   naming the `cast code` command and pointing at the 69 expected bytes.
7. The section that writes the per-chain checks states that performing them is M04's.
8. `git diff --stat $(git merge-base origin/main HEAD) -- src/` is empty. Under `test/` and in
   `.gas-snapshot` the only change is step 6.4's ported upload tests and their rows.
   `forge build --force` prints no warning, `forge test` passes at the merge-base's count plus
   those tests,
   `forge fmt --check`, `forge lint` and `make slither` are clean, CI is green.
9. The rehearsal's document step sent **one** transaction from the vault's address on each anvil,
   the `batch` of the two setters, quoted with its calldata length; every chunk was a creation by
   another account; and `html()` and `widget()` afterwards equal the build, by hash.
10. The handoff records at least one deviation found by running the runbook, or states explicitly that
   the first walk had none and that the author expects not to be believed.

Milestone criteria closed: **6** and **7**. Criterion 6 is re-run at Phase 5 on the final `main`;
this task's measurement is the rehearsal, and the plan says which is which.

## Out of scope

- Any change under `src/`, and any under `test/` or `.gas-snapshot` beyond step 6.4's ported upload
  tests. A defect found here is a `decision` issue and stops Phase 3, as Phase 2's rule was.
- Any public network, a funded key, an explorer key, the gateway, name resolution: **M04**. The
  runbook *names* what they need.
- Performing the per-chain proxy checks against a public endpoint: **M04**, per chain.
- `App.lock()` and any renounce. The runbook deploys `App` unlocked and § Not in this runbook says so.
- § Record, § Uploads and anything resembling § Executed on mainnets. Those are M04's and M05's.
- The batch caps per public chain (#66), and the page-size figures against a public endpoint: M04.
- Removing `addChunk` and `addWidgetChunk` from `src/App.sol`, as the template did. They are unused
  after step 6.4 and that is a `src/` change, so it is a `decision` issue if anyone wants it.

## Open questions

1. **Is `App`'s constructor owner the Ops vault, or the deploying EOA with a transfer after the
   upload?** Filed as [#76](https://github.com/dnznlabs/drop/issues/76), labelled `decision`.
   **Ruled 2026-12-08: (a), decision 41, with the upload in one proposal rather than `rake`'s
   § 4a.** The rest of this entry is the question as it was asked.
   *Why it is open.* Decision 39 says the DNZN Ops vault owns `App`. It does not say *when*, and the
   two readings give different addresses, because `OWNER` is inside the init code `APP_SALT` is mined
   against. The precedents disagree: `rake` constructed `App` with the Ops vault and uploaded the
   document through the vault (`RUNBOOK.md` § 4a–4f); `state-collection` deployed with an EOA,
   verified, then transferred.
   *Measured consequence.* `addChunk`, `setChunks`, `addWidgetChunk`, `setWidgetChunks`, `setVersion`
   and `lock` are **all** `onlyOwner` on `src/App.sol`, and `Chunks.s.sol` broadcasts them directly.
   So under the vault reading that script cannot run — every call reverts `Unauthorized` — and the
   document upload is a 2-of-4 proposal batch. That is not a drafting detail; it is most of step 6.4.
   *Options.* (a) Constructor owner is the Ops vault, as `rake`: no window in which an EOA can change
   the live page, the mined `APP_SALT` I measured already assumes it, and the ceremony is proved on
   four chains. Cost: every upload and every later fix is a multisig proposal, and the page is empty
   between deploy and the vault's first execution. (b) Constructor owner is the deploying EOA, upload,
   then transfer, as `state-collection`: faster, one signer for the launch session. Cost: a window
   where one key can rewrite what strangers load, a different `APP_SALT`, and a transfer step that can
   be forgotten — the failure `state-collection` guarded against by putting the transfer inside the
   launch session rather than leaving it as a later send.
   *Recommendation.* (a). The thing being protected is what strangers load from a contract that
   cannot be patched, and (b) buys speed in a session that happens twice.
   *Default if no answer arrives.* **None. This one has no default** — it changes a deployed address
   and both options are defensible, which is the shape a default should not paper over. Step 0 stops.
   *Record.* A decision in `docs/ROADMAP.md` § Decisions amending 39 with the *when*, and a
   `decision` issue, which criterion 1 requires closed before M03 closes.
2. **Does the rehearsal use the real mined salts and the real `OWNER`, or zeros?**
   *Options.* (a) Real: the rehearsal then predicts the **production** addresses, so criterion 6
   proves the exact values M04 will broadcast. Cost: a `src/` change in t05 means re-mining and
   re-running — which the measured 2.3 ms and 4.5 ms make trivial. (b) Zeros, as `rake` chose
   deliberately: the runbook takes the salt as a variable, so the rehearsal proves the method and not
   the address.
   *Recommendation and default.* (a), taken when step 7 starts, with the vault and the Creator key
   impersonated on anvil as step 7 says. It is strictly stronger than (b) and
   `rake`'s reason for (b) — cost of re-mining — is measured here at milliseconds. The handoff says
   which was used, because a reader of § Rehearsed on anvil must not mistake a zero-salt address for
   a production one.
3. **The two anvil ports.** *Default:* read `ss -ltn` and take two free ones, recording which; never
   8545, which another agent's `make serve` has held.

## Context

- [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 6 and 7, § Phases (Phase 4 and the
  sentence permitting this draft during Phase 3), § One-way doors 1 and 2.
- `docs/ROADMAP.md` decisions 11, 12, 13, 14 (the salt and Creator-key rules), 30 (`APP_VERSION`),
  38 (the mined pair and the prefixes), 39 and 41 (the `App` owner, from the constructor, and the
  one-proposal upload), 40 (`DNZN_SALT`).
- `rake`'s `RUNBOOK.md` at `origin/main` for the shape, § 1's chunk-cost table, § 4b and 4c for the vault's
  propose, sign and execute, and § Rehearsed on anvil for the record's form; `rake`
  `docs/milestones/m03/tasks/m03-t06/TASK.md` for the task's own shape and the proxy spike.
- `state-collection`'s `RUNBOOK.md` and its launch record for the two lessons quoted in steps 6.1 and
  7: the funding margin, and that a runbook's defects are invisible to a reader.
- `src/App.sol`'s `onlyOwner` surface, and `../shared/templates/onchain-dapp/` at `c2c9a14` for the
  upload step 6.4 ports.
- `app/src/index.html:40` `NETWORKS`, for step 4's population.
