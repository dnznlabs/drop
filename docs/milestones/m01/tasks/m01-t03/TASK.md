# m01-t03 — Definition of done

Milestone: [M01](../../MILESTONE.md) · Phase: 3 — Definition of done

`Drop` gains the one amendment decision 3's ruling made (2026-11-15, [#3](https://github.com/dnznlabs/drop/issues/3)):
a `strict` flag chosen once at `create`, under which `claim`, `claimFor`, `credit`, `add` and `set`
revert `Expired()` after the deadline, default not-strict — so the ABI this task documents is the ABI
M02 is built against. Then the per-entry cost of `add` is a measured number in `docs/REFERENCE.md`,
pinned by a test, and the reference describes every function, event, error and the two structs of
`Drop` and `DropFactory` with `test/docs.test.mjs` failing when it drifts; the dapp's codec is checked
against `cast` on `Drop`'s own selectors and shapes through `tools/abi-vectors.sh` and
`test/abi.test.mjs`, ported from Rake; `.gas-snapshot` holds the new rows and CI's row count is derived
from the suite instead of edited by hand ([#15](https://github.com/dnznlabs/drop/issues/15));
`AGENTS.md` § Contracts and the dev chain describes the repo as it is after t02; and criteria 4, 5 and
8 are demonstrated on a clone whose `lib/` started empty. M01 criteria 3 (amended), 4, 5 and 8, and the
last task of the milestone — **so this task's PR routes to the Product Owner under
`roles/product-owner.md` § What the Product Owner merges line 5 (the close-out is theirs), whatever the
review finds.** Its body carries `Closes #15`.

**Amended 2026-11-15, after this plan merged (#21, `a802b6c`):** steps 2 and 3 and the figures that
follow from them are the fold-in of decision 3's ruling; everything else is the plan as merged with its
counts moved. The ruling and its record are in [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 3 and
[`MILESTONE.md`](../../MILESTONE.md) criterion 3, in the same PR as this amendment.

**Corrected 2026-11-15, at the M01 close-out, after the #25 review:** six figures in this plan were
wrong and the engineer's [`HANDOFF.md`](HANDOFF.md) § Deviations caught every one; none changed what
was built, and the steps below are left as they ran, with the defect marked here. Each old value was
grepped across the whole repo (`lib/` excluded) on `main` at `c226c52`; the counts and line numbers
are as that commit reads, before this block was inserted, and are stated so the next reader can tell
this list is complete.

1. **AC 5's exit code.** Step 5 says the planted `"add_1": "1"` gives "exit 1, through `devbox run
   -- make test`". Measured: `forge test` exits 1 and `make test` exits 2 (make's own code for a
   failed recipe). Both are non-zero and CI fails either way; the figure was wrong, the gate was not.
   `exit 1, through` — 1 site in this file (line 253), 1 in the handoff quoting it.
2. **"Sixteen" call sites in `test/DropFactory.t.sol` → fifteen.** Step 2 says "twelve `create` and
   four `init`", step 10 "its sixteen call sites". Measured at `c226c52`: `.create` 12 (six with
   `{value|gas: …}`, six bare), `.init(` 4 hits of which the one at line 230 is a comment, so 3 call
   sites — 15. `sixteen` — 1 site in this file, 2 in the handoff; `four \`init\``/`four \`.init(…)\``
   — 2 sites in this file (lines 154 and 156; line 154 is `test/Drop.t.sol`'s count, which is right:
   that file has 4 `.init(` and 2 `factory.create`), 2 in the handoff.
3. **`AGENTS.md` is three hunks, not two.** Step 8's check predicts two; § Contracts and the dev
   chain needs two edits nine lines apart, so git emits three. AC 12's own wording ("confined to the
   two sections") was the right test. `two hunks` — 1 site in this file (line 509), 0 elsewhere.
4. **§ Gas's "two transactions on a 30M-gas chain" was false arithmetic.** Step 7 asks the section to
   say 200 recipients is about 14M gas, "two transactions on a 30M-gas chain"; 13.9M fits one 30M
   block. The engineer wrote a hedged sentence instead (deviation 6); the close-out rewrote it to say
   M02 picks the cap per chain ([#27](https://github.com/dnznlabs/drop/issues/27)). The same step
   also asked for the overview's "~22k" to be named while AC 11 forbids the literal; the engineer kept
   the AC and named what the estimate counted, which stands. `two transactions on a 30M` — 1 site in
   this file (line 428), 1 in the handoff.
5. **`Closes #15` after #15 had closed.** Line 18 says the PR body carries `Closes #15`, and
   § Context (line 648) lists #15 as "closed by this task". Denizen closed #15 by hand on 2026-11-15
   at 15:52 CST, before the branch started, so the keyword would have been a no-op; the PR rightly
   carried `Closes #24`, the task issue, and did #15's work in steps 5 and 8. `Closes #15` — 1 site
   in this file (line 18), 2 in the handoff quoting it; `#15` — 9 mentions in this file, the other 7
   describing the work, which are right.
6. **`.init(` count in `test/DropFactory.t.sol`: four hits, three calls.** The fourth (line 230) is
   a comment quoting the call. Already counted in item 2; listed on its own because the two numbers
   were derived from one grep and the comment line is the kind of hit a count must read, not count.

Every command and version below was run on this machine on 2026-11-15 against `main` — at `6a112b9`
(t02 merged, #18) for the plan as merged, and at `a802b6c` for the amendment; `git diff 6a112b9
a802b6c --stat -- src test scripts` is empty, so every source figure holds on both — through
`devbox run --` (forge `1.7.1-dev`, the nixpkgs build of 1.7.1; solc `0.8.34`). **Every acceptance
criterion was run on that `main` first** and is red there for the reason its row states, or marked
already-green as a regression gate; the fixed surfaces were compiled and exercised, not inferred: a stub
of step 2 (the `strict` flag, `Expired`, the two new signatures, the `Snapshot` field) compiled clean,
passed the 54 existing tests unchanged in outcome and the seven of step 3, and its layout, selectors,
sizes and gas are the figures quoted; a `DropGasTest` with the three tests named below ran green on
that stub and wrote `snapshots/DropGasTest.json`; the thirteen `cast` fixtures of step 6 were generated
(the two whose signature moves re-encoded under the new one) and a port of `abi.test.mjs` passed 8/8
against the pre-amendment set on the real `app/src/eth.js`; a port of `docs.test.mjs` went red on a
reference with two function rows (naming the twenty missing) and green on one with every row; and
criterion 8's four commands ran clean on a clone whose `lib/` was empty. Where a figure can go stale it
is labelled with what measured it; re-run rather than quote.

**Gate: t02 merged** — it is (#18, `6a112b9`). Preconditions this plan rests on, all on that `main`:
`src/Drop.sol` with `Drop` (22 functions, 11 events, 11 errors by `forge inspect`; 23, 11 and 12 after
step 2) and `DropFactory` (`create`, `predict`, `implementation`, `Created`, `DeploymentFailed`,
`SaltDoesNotStartWith`); `forge test` 54 passed (`App` 27, `Drop` 21, `DropFactory` 6); `.gas-snapshot`
52 rows, no `testFuzz` row; `node --test test/*.test.mjs` 8 pass; `app/src/eth.js` byte-identical to
Rake's (`diff` empty).

**Setup.** Branch `m01/t03-definition-of-done` off `main`. In a fresh worktree `lib/` is empty:
`devbox run -- git submodule update --init --recursive`. Verify `ls "$(git rev-parse --git-path hooks)"
| grep -v sample` prints `pre-commit` and `post-commit`; install with `devbox run -- pre-commit install
--install-hooks` if not. Scratch under a directory of your own, never `/tmp` with a generic name — two
agents share it. **Pipelines go in script files run as `devbox run -- bash <file>`:** `jq` is a devbox
package, not a host one, and `devbox run -- bash -c '…'` breaks on `|` and `$VAR`. **Run
`forge build --force` before every count, list and snapshot check, and never script `forge lint` ahead
of one** (AGENTS.md § Gotchas, `rake` #17).

## Plan

Steps 2 and 3 first: everything from step 4 on measures or documents the ABI, and the ABI moves in
step 2.

### Step 1 — Preflight

```bash
devbox run -- forge build --force          # Compiling 36 files with Solc 0.8.34 / Compiler run successful!, no Warning ( or warning[ line
devbox run -- forge test                   # Ran 3 test suites: 54 tests passed, 0 failed
devbox run -- node --test test/*.test.mjs  # pass 8
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

That is the tree you start from. On it today: `grep -c strict src/Drop.sol` prints `0` and `grep -c
'error Expired' src/Drop.sol` prints `0` (plain `grep -c Expired` prints `1` — line 82's comment says
there is no such error, which step 2 makes false and deletes); `ls docs/REFERENCE.md tools/abi-vectors.sh
test/abi.test.mjs test/docs.test.mjs test/DropStrict.t.sol test/DropGas.t.sol test/fixtures snapshots`
reports every one missing; `grep -ci dropfactory AGENTS.md` prints `0`; `grep -n 'ne 52'
.github/workflows/ci.yml` finds the hard-coded row count at line 93; `grep -n 'silently ignores'
AGENTS.md .github/workflows/ci.yml` finds the false sentence #15 names at `AGENTS.md:69` and `ci.yml:86`,
and `AGENTS.md:70` still says `48` where CI says 52. Criterion 3 as amended, criteria 4 (second half),
5 and the clean-clone demonstration fail today; that is what this task changes.

### Step 2 — `strict`: decision 3 as ruled

The ruling, verbatim (Denizen, Telegram, 2026-11-15 15:45 CST): "I think the drop owner should have the
option to decide between strict deadline (no claims can happen after the deadline), or not strict
(claims can happen after the deadline until the owner sweeps). default to not-strict". The shape below is
the architect's call inside it, recorded in `ROADMAP.md` § Decisions 3; what the ruling fixes is the
choice, the owner making it, and the default. **This is the only change to `src/Drop.sol` in the task**,
and every line of it was compiled and run in a stub on 2026-11-15; the figures are that stub's.

**The flag.** `bool public strict;` declared directly after `bool private initialized;`, with natspec
saying what it gates and that it is set once. `forge inspect Drop storage-layout` then shows slot 0 as:

```
| owner        | address | 0 | 0  | 20 |
| deadline     | uint32  | 0 | 20 | 4  |
| frozen       | bool    | 0 | 24 | 1  |
| initialized  | bool    | 0 | 25 | 1  |
| strict       | bool    | 0 | 26 | 1  |
| pendingOwner | address | 1 | 0  | 20 |
```

(measured on the stub; on `main` today the same table without the `strict` row — slot 0 has five free
bytes after it, so nothing below moves, and `pendingOwner` stays at slot 1). Quote the table in
`HANDOFF.md`. No setter: strictness is part of what the recipient was promised at `create`, like the
deadline itself (t01: "the deadline is immutable from create"). Delete the comment at line 82 ("there is
no `Expired` error") and say instead that claims stay open after the deadline unless `strict`.

**The error.** `error Expired();` after `PayFailed()`, selector `0x203d82d8` (`cast sig`). Twelve errors.

**`init`.** The signature becomes `init(address token_, address owner_, string calldata name_, uint32
deadline_, bool strict_)`, selector `0x5dda90c4` (was `init(address,address,string,uint32)`,
`0xa09d579e`). After the two existing `BadEntry` checks: `if (strict_ && deadline_ == 0) revert
BadEntry();` — a strict deadline that never comes is a contradiction, not a drop — then `strict =
strict_;` beside `deadline = deadline_;`. The existing `Unauthorized` and `BadEntry` order is unchanged,
so t01's init tests hold with one extra `false` argument.

**The gate.** One private view, placed before `_amount`:

```solidity
/// @dev The strict deadline. The comparison is `sweep`'s, so the block in which `sweep` first
/// reaches the whole balance is the first block a strict drop refuses in. `strict` implies a
/// non-zero deadline (`init`), so no zero check is needed here.
function _live() private view {
    // forge-lint: disable-next-line(block-timestamp)
    if (strict && block.timestamp > deadline) revert Expired();
}
```

`sweep`'s comparison, `src/Drop.sol:291` today, is `if (by != 0 && block.timestamp > by) cap = bal;` —
strictly greater, so at `block.timestamp == deadline` both a claim and a bounded sweep still go
through, and the first second after it both flip. `_live()` is the first statement of `_claim`
(covering `claim` and `claimFor`), `add` and `set`, and in `credit` it comes directly after the
`frozen` check (operator first, frozen second, expired third — decision 4's order, extended).
`revoke`, `sweep`, `freeze`, `setOperator`, `transferOwnership`, `acceptOwnership`, the views and
`receive` do not call it: the owner's exits and the switch stay open on an expired strict drop, which is
what makes "expired" recoverable by sweep rather than a lock. The lint disable is needed: without it
`forge lint` reports `block-timestamp` on the line, as it does on `sweep`'s (measured — one finding
without, none with).

**`Snapshot`.** `bool strict;` directly after `bool frozen;`, and `s.strict = strict;` after `s.frozen =
frozen;` in `snapshot()`. `forge inspect Drop abi --json | jq -c '.[]|select(.name=="snapshot")|.outputs[0].components|map(.name)'`
then prints `["token","owner","name","deadline","frozen","strict","balance","unclaimed","count","page"]`
(measured) — criterion 3's list as amended. The struct block `docs/REFERENCE.md` quotes (step 7) is
now `src/Drop.sol` lines 15–35, 21 lines.

**`DropFactory.create`.** `create(string calldata name_, address token_, address owner_, uint32
deadline_, bool strict_, bytes32 salt)`, selector `0xc644f911` (was `0xdf9ffa9e`), `strict_` before the
salt so the salt stays last as in every call site; passed straight through to `init`. `predict` is
unchanged: `strict` is not in the address (t02 property 1 gains one more word in the list of what is
not). `forge fmt` breaks the signature one parameter per line; let it.

**Call sites.** Every `create` and `init` in the repo gains the argument, `false` everywhere so no
existing test changes meaning: `test/Drop.t.sol` — `_ethDrop` and `_tokenDrop` (the two helpers, so
the twenty-one tests move through them), the two direct `factory.create(…)` and four `.init(…)` calls in
`test_initOnceFactoryOnlyAndNameSetOnce` — eight lines, nothing else in the file; `test/DropFactory.t.sol`
— twelve `create` and four `init` calls; `scripts/forge/Seed.s.sol` — one `create`, `false` (the
featured drop stays not-strict: the first screen is for the "deadline passed, still claimable" state
and M02's strict state is its own fixture later). **#14 was checked:** those eight edits to
`test/Drop.t.sol` compiled without the ICE on 2026-11-15 (36 files, `Compiler run successful!`), so
keep them to exactly those lines — a further edit to that file is the one thing in this task that may
hit it, and if it does, stop and say so; the split is M03's, not yours.

**Measured cost, forge 1.7.1-dev, solc 0.8.34, stub against `main` at `a802b6c`.** Deployed size
`Drop` 6,881 → 7,107 bytes (+226), `DropFactory` 976 → 997 (+21), by `forge build --sizes`. Per
call, by `vm.snapshotGasLastCall` on a not-strict ETH drop with one listed row, before → after:

| call | slot 0 already read in the transaction | slot 0 cold (`vm.cool` before the call) |
|:--|--:|--:|
| `claim()` | 35,257 → 35,433 (**+176**) | 46,857 → 49,033 (**+2,176**) |
| `claimFor(address)` | 38,058 → 38,234 (+176) | 49,658 → 51,834 (+2,176) |
| `add`, 1 / 10 / 100 rows | 114,285 → 114,461, 735,565 → 735,741, 6,948,436 → 6,948,612 (+176 each; `onlyOwner` already reads slot 0, so there is no cold case) | — |

A recipient's own `claim` transaction is the cold row: `_claim` read no slot-0 word before, and
`strict` is one, so the real per-claim cost of the ruling on a drop that never uses it is about 2,176
gas, of which 2,000 is the cold `SLOAD` — a flag in any slot `claim` did not already read costs the same,
and `claim` reads only the row and `unclaimed`. Rejected: encoding strictness in a high bit of
`deadline` (same slot, same cold read, and the getter lies); gating only `claim` and leaving the owner's
listings open after a strict deadline (the ruling says no claims can happen; a listing nobody can claim
is a trap, so `add`/`set`/`credit` close with it). The `.gas-snapshot` rows move with it:
`test_claimPathsAndRefusals` 565,469 → 566,604 and every `DropTest`/`DropFactoryTest` row by between
−123 and +1,508 (the stub's regenerated file; yours decides).

**Check.** `devbox run -- forge build --force` clean of both warning formats; `forge fmt --check` and
`forge lint` silent; `forge test` 54 passed, 0 failed (3 suites — nothing new yet, nothing broken);
`forge inspect Drop storage-layout` shows the slot 0 table above; `forge inspect Drop methods | grep
-c strict` → `1`; `forge inspect DropFactory methods` shows `create(string,address,address,uint32,bool,bytes32)`;
`git diff --stat main -- src test scripts` names exactly `src/Drop.sol`, `test/Drop.t.sol`,
`test/DropFactory.t.sol`, `scripts/forge/Seed.s.sol`.

### Step 3 — `test/DropStrict.t.sol`

Its own contract, `DropStrictTest`, for #14's reason and because every test here warps past a deadline.
The harness: `T0`, `vm.warp(T0)`, `factory = new DropFactory()`, `owner`/`alice`/`bob`/`operator` by
`makeAddr`, a `_salt()` nonce as `DropTest`'s, and one `_drop(uint32 deadline, bool strict)` that
creates an ETH drop seeded 10 ether, adds `alice` and `bob` at 1 ether each and sets `operator`. Seven
tests, named so:

| test | asserts |
|:--|:--|
| `test_strictClaimAfterDeadlineReverts` | at `deadline` exactly, `claim` pays (the comparison is strict-greater); at `deadline + 1`, `claim` and `claimFor` revert `Expired`, the recipient's balance is 0 and `unclaimed` still counts the row |
| `test_notStrictClaimAfterDeadlinePays` | a `false` drop at `deadline + 365 days`: `claim` and `claimFor` pay, `unclaimed` goes to 0 — the pre-ruling behaviour, pinned |
| `test_strictMutationsAfterDeadlineRevert` | past the deadline on a strict drop: `add`, `set` (owner) and `credit{value}` (operator) revert `Expired`; `revoke`, `sweep` of the whole balance, `setOperator`, `transferOwnership` + `acceptOwnership` and `freeze` all succeed |
| `test_strictBeforeDeadlineBehavesAsNotStrict` | at `deadline − 1` on a strict drop: `add`, `set`, `credit`, `claim`, `claimFor` all succeed with the amounts a not-strict drop pays, `count` 3 |
| `test_strictWithoutDeadlineRefusedAtInit` | `create(…, 0, true, salt)` reverts `BadEntry`; `create(…, 0, false, salt)` succeeds with `deadline() == 0` and `strict() == false` |
| `test_snapshotReportsStrict` | `strict()` and `snapshot(0, 0).strict` read `true` on a strict drop and `false` on a not-strict one; the fields around it (`deadline`, `frozen`, `count`) read as before |
| `test_factoryCreatePassesStrictThrough` | two creates differing only in `strict_` produce `strict()` `true` / `false`; `create` with `true` lands on `predict(salt)` — strictness is not in the address |

Rehearsed: all seven `PASS` on the stub, `forge lint` silent, `forge fmt --check` silent. The `vm.cool`
measurement above is not a test and is not committed.

**Check.** `forge test --match-contract DropStrictTest` 7 passed; `forge test` 61 passed, 4 suites;
`forge test --list --match-contract DropStrictTest | grep -cE '^\s+test'` → `7`.

### Step 4 — `test/DropGas.t.sol`: the cost of `add`

**A new file and a new contract, `DropGasTest`, never a test added to `DropTest`:** `DropTest` sits at
a `via_ir` assembler limit where a one-line edit ICEs solc 0.8.34 ([#14](https://github.com/dnznlabs/drop/issues/14),
m03), and a cost test wants no neighbours whose setup warms state. The contract: `vm.warp(T0)`,
`factory = new DropFactory()`, `owner = makeAddr("owner")`, `vm.deal(address(this), 1_000 ether)` in
`setUp`; a `_drop()` helper that creates an ETH drop seeded 500 ether with `deadline == 0`, `strict_ ==
false`, under a sender-bound salt whose low 12 bytes are a `uint96 nonce` incremented per call (a fixed
salt makes the second `create` in one test revert `DeploymentFailed` — the stub hit it); a `_rows(n)`
helper that builds `address[] to` and `uint256[] amount` of `n` fresh addresses at 1 ether each,
**derived as `for (uint160 i = 1; i <= n; ++i) to[i - 1] = address(i)`** — `address(uint160(0x1000 +
i))` from a `uint256` draws `forge lint`'s `unsafe-typecast`, and lint does read `test/` (measured: one
finding with the cast, none with the `uint160` counter); and one `_measure(n, name)`:

```solidity
Drop d = _drop();
(address[] memory to, uint256[] memory amount) = _rows(n);
vm.prank(owner);
d.add(to, amount);
vm.snapshotGasLastCall(name);          // lib/forge-std/src/Vm.sol:2419 at the pinned rev
assertEq(d.snapshot(0, 0).count, n);
```

Three tests, **one measurement each**: `test_addCost1Entry` → `_measure(1, "add_1")`,
`test_addCost10Entries` → `_measure(10, "add_10")`, `test_addCost100Entries` → `_measure(100,
"add_100")`. Two measurements in one test read differently (the second drop finds the factory's slots
warm: 115,174 against 115,182 on the stub's `gasleft()` form) and a third ran out of the test's ether,
so each `n` is its own test, each starting from a fresh transaction.

**Why `vm.snapshotGasLastCall` and not `gasleft()` around the call.** It records the gas of the last
external call alone — the `CALL` into the clone, its `DELEGATECALL` hop and `add`'s execution — and
writes it to **`snapshots/DropGasTest.json`** as `{"add_1": "…", "add_10": "…", "add_100": "…"}`, a
file this task commits. `gasleft()` around the call also counts the caller's argument encoding and
memory growth (884 / 2,691 / 20,933 gas more at 1 / 10 / 100 on the stub), and its result moved by 13
gas when an unrelated test was deleted from the same file, because `via_ir` laid the harness out
differently. The cheatcode's figure is the contract's; the file is the record `docs/REFERENCE.md`
quotes and `test/docs.test.mjs` pins (step 7); and with `FORGE_SNAPSHOT_CHECK=true` in the
environment `forge test` **fails** when a figure differs from the file — measured: a planted
`"add_1": "1"` gives `[DropGasTest] Failed to match snapshots: Error: Snapshots differ from previous
run`, exit 1, through `devbox run -- make test` as CI runs it; restored, exit 0. The file is
byte-stable across runs (same `md5sum` after `forge test`, after `forge snapshot --check`), and
`forge clean` leaves `snapshots/` alone (measured) — so criterion 8's clean tree holds with it tracked.
Rejected: three constants in the test asserted with `assertEq` — harness-sensitive by those 13 gas, and
a second place to edit; a tolerance assertion — lets the documented figure drift silently; and
`console.log` alone — a log is not a record.

**Measured on the step 2 stub, forge 1.7.1-dev, solc 0.8.34, 2026-11-15; re-run, these are the figures
step 7 publishes if yours agree:**

| key | gas of the `add` call | whole-test row in `.gas-snapshot` |
|:--|--:|--:|
| `add_1` | 114,461 | 245,191 |
| `add_10` | 735,741 | 872,587 |
| `add_100` | 6,948,612 | 7,147,767 |

Each is 176 above the pre-amendment stub (114,285 / 735,565 / 6,948,436): `_live()`'s warm read, a
constant. Marginal cost per additional entry `(add_100 − add_10) / 90` = **69,031** (remainder 81, so
the curve is linear to within one gas per entry; `(add_10 − add_1) / 9` is also 69,031, remainder 1),
unchanged by the amendment. The overview's "~22k per new entry" (`PROJECT_OVERVIEW.md:69`, frozen) is
about a third of it: a new row writes three cold slots — the `Account`, the `_listed` element and the
`_index` entry — at 22,100 each, plus the `Added` log; nothing here changes that, the struct is fixed
(criterion 3) and the enumerable set is decision 1's.

**Check.** `devbox run -- forge build --force` clean of both warning formats; `forge fmt --check` and
`forge lint` silent; `forge test --match-contract DropGasTest -vv` three `PASS` lines; `cat
snapshots/DropGasTest.json` shows the three keys; `git add snapshots/DropGasTest.json`.

### Step 5 — `.gas-snapshot` and CI

Regenerate in this PR, after a clean build, filtered (AGENTS.md § Gotchas):

```bash
devbox run -- forge clean
devbox run -- forge build --force
devbox run -- forge snapshot --no-match-test 'testFuzz_'
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

`grep -c '' .gas-snapshot` then prints **62**: the 52 rows of `main`, `DropStrictTest`'s seven and
`DropGasTest`'s three (measured with the stub: `forge test --list --no-match-test 'testFuzz_' | grep
-cE '^\s+test'` → 62, and the regenerated file 62 rows). `git diff --stat main -- .gas-snapshot` shows
the ten additions, the `App` rows untouched, every `Drop` and `DropFactory` row changed by step 2's
gate, plus the last-line rewrite the missing trailing newline produces (t01 handoff § Discoveries).

**`.github/workflows/ci.yml`, two steps, and this is where #15 closes.** The hard-coded `52` has to move
anyway (a third time: 48 at t01, 52 at t02, 62 here), which is the case for deriving it.

- The `test` step gains `env: FORGE_SNAPSHOT_CHECK: "true"` so step 4's figures are checked on every
  run; `make test` is unchanged (`mk/` is out of scope).
- The `gas snapshot` step: replace the hard-coded `52` with a count derived from the suite, and replace
  the comment's false sentence. Measured at #11's review and again here: **`forge snapshot --check`
  fails a row missing from the file** (`No matching snapshot entry found for "…"`, exit 1 — the
  unfiltered check on today's `main` prints it twice, once per `testFuzz_` test), so the count does not
  guard existence; it guards a `testFuzz` row that crept back in while filtered out of the run, and the
  file drifting from the suite. The step becomes:

  ```yaml
      - name: gas snapshot
        # The two `testFuzz_` tests are excluded: their gas is a mean over 256 seed-drawn inputs and
        # the repo pins no `[fuzz] seed`, so their rows reproduce only on the machine that wrote them.
        # `--check` already fails a row that is missing from the file (drop #15); the count below
        # guards the two things it cannot: a testFuzz row that crept back in while filtered out of the
        # run, and a file that drifted from the suite. Derived, so adding a test never edits this step.
        run: |
          devbox run -- forge snapshot --check --no-match-test 'testFuzz_'
          rows=$(grep -c '' .gas-snapshot)
          fuzz=$(grep -c testFuzz .gas-snapshot || true)
          want=$(devbox run -- forge test --list --no-match-test 'testFuzz_' 2>/dev/null | grep -cE '^\s+test')
          echo "rows=$rows fuzz=$fuzz want=$want"
          if [ "$rows" -ne "$want" ] || [ "$fuzz" -ne 0 ]; then
            echo "::error::.gas-snapshot must hold one row per non-fuzz test ($want) and no testFuzz row (got $rows / $fuzz)"
            exit 1
          fi
  ```

  `forge test --list` prints each test indented four spaces under its file and contract, so
  `^\s+test` counts tests and nothing else (measured: 52 on `main`, 0 of them `testFuzz`; 62 on the
  stub); the step runs after `build`, so the list is of a compiled tree. Nothing else in CI moves.

**Check.** Run the new step's body locally as a script: `rows=62 fuzz=0 want=62`, exit 0. Then the red
demonstration, in your scratch and not committed: delete one `DropGasTest` row from a copy of
`.gas-snapshot` and run the body against it — the check exits 1 on `No matching snapshot entry` before
the count is reached; append a fake `DropTest:testFuzz_x() (gas: 1)` row — exit 1 on `fuzz`. Quote both
outputs in `HANDOFF.md`. CI green on the PR with both steps listed.

### Step 6 — `tools/abi-vectors.sh`, `test/fixtures/abi/`, `test/abi.test.mjs`

Port from `dnznlabs/rake` `main` at `bce6b0f` (2026-11-15): `tools/abi-vectors.sh` and
`test/abi.test.mjs`, structure and comments kept, cases replaced by `Drop`'s. Say the commit in the
handoff (AGENTS.md § Conventions, "port, do not fork"). The script writes one `.hex` per case and a
`selectors.txt` of `signature 0xselector` lines; the test asserts `Eth.enc`, `Eth.dec`, `Eth.decCall`
and `Eth.sel` against them, so the codec is checked against an oracle that is not itself. The cases,
every `cast` call below run on cast 1.7.1 and the set regenerated to the same bytes twice (the two that
carry `strict` re-run under the amended signature on 2026-11-15 and encoding without error):

| fixture | cast |
|:--|:--|
| `create.args` | `cast abi-encode "f(string,address,address,uint32,bool,bytes32)" "featured drop" 0x0000000000000000000000000000000000000000 $A0 1794762040 false $SALT` — the create flow's call, a dynamic string first, the `bool` fifth as `Seed.s.sol` sends it |
| `add.calldata` | `cast calldata "add(address[],uint256[])" "[$A1,$A2,$A3]" "[250000000000000000,250000000000000000,500000000000000000]"` — the seed's table, two dynamic arrays |
| `set.calldata` | `cast calldata "set(address,uint256)" $A3 600000000000000000` |
| `revoke.calldata` | `cast calldata "revoke(address[])" "[$A2]"` |
| `claimFor.calldata` | `cast calldata "claimFor(address)" $A1` |
| `credit.calldata` | `cast calldata "credit(address,uint256)" $A3 100000000000000000` — decision 25's selector, `0xef6506db` |
| `sweep.calldata` | `cast calldata "sweep(address,uint256)" $A0 250000000000000000` |
| `setOperator.calldata` | `cast calldata "setOperator(address,bool)" $A1 true` — the one `bool` argument in a write |
| `renounce.calldata` | `cast calldata "transferOwnership(address)" 0x0000000000000000000000000000000000000000` |
| `snapshot.args` | `cast abi-encode "f(uint256,uint256)" 0 50` |
| `snapshot.return` | `cast abi-encode "f((address,address,string,uint32,bool,bool,uint256,uint256,uint256,(address,uint128,uint128,uint32)[]))" "(0x00…00,$A0,\"featured drop\",1794762040,false,false,750000000000000000,500000000000000000,3,[($A1,250000000000000000,250000000000000000,0),($A2,0,0,1792170040),($A3,500000000000000000,0,0)])"` — the featured drop as t02's seed leaves it: one claimed, one revoked, one open; `frozen` then `strict`, both `false` |
| `allocationOf.return` | `cast abi-encode "f((address,uint128,uint128,uint32))" "($A2,0,0,1792170040)"` |
| `selectors.txt` | `cast sig` over the 26 signatures of both contracts: `DropFactory`'s three, then `Drop`'s 23 — `init(address,address,string,uint32,bool)`, `add(address[],uint256[])`, `set(address,uint256)`, `revoke(address[])`, `claim()`, `claimFor(address)`, `credit(address,uint256)`, `setOperator(address,bool)`, `freeze()`, `sweep(address,uint256)`, `transferOwnership(address)`, `acceptOwnership()`, `snapshot(uint256,uint256)`, `allocationOf(address)`, `owner()`, `pendingOwner()`, `token()`, `name()`, `deadline()`, `frozen()`, `strict()`, `unclaimed()`, `isOperator(address)` |

`A0`–`A3` are anvil's first four accounts and `SALT` the featured salt, as Rake's script defines
them; `ENTRY='(address,uint128,uint128,uint32)'` and `SNAPSHOT` built from it, as Rake's
`BENEFICIARY`. **`selectors.txt` is complete, not a spot check:** sorted, it is byte-equal to
`{ forge inspect Drop methods --json; forge inspect DropFactory methods --json; } | jq -r
'to_entries[]|"\(.key) 0x\(.value)"' | sort` (measured pre-amendment: `diff` empty, 25 lines each;
26 after step 2) — that is the AC below, and it is what lets `docs.test.mjs` treat the fixture as the
whole function surface.

`test/abi.test.mjs`: Rake's nine tests with Drop's shapes — `create` arguments byte-equal to cast with
the selector prefix checked (`0xc644f911`); `add` calldata byte-equal; the static and `bool` writes
byte-equal (`set`, `revoke`, `claimFor`, `credit`, `sweep`, `setOperator`, renounce, `snapshot(0, 50)`);
`snapshot.return` decodes to its ten fields with `page` deep-equal to the three `Entry` tuples
(`uint128` and `uint32` members as `BigInt`, `frozen` and `strict` as `false`); `allocationOf.return`
decodes to one `Entry`; `add.calldata` decodes through `decCall` and `revoke`'s signature returns `null`
for it; every `selectors.txt` line matches `Eth.sel` and there are exactly 26; `enc` throws on an
argument-count mismatch (Rake's cases with `set(address,uint256)` and `add`); and the written-fixtures
list is exactly the twelve `.hex` names above. Rehearsed 8/8 on today's `eth.js` with the pre-amendment
fixtures; the amendment adds one `bool` to a static position in two of them and the codec already
encodes `bool` (`setOperator`) — **if a case fails, the fixture or the test is wrong before `eth.js`
is** (M02 owns `app/`).

**Check.** `devbox run -- tools/abi-vectors.sh` prints `abi-vectors: wrote 13 files to
test/fixtures/abi`; a second run leaves `git status --porcelain` unchanged; `devbox run -- node --test
test/*.test.mjs` passes with `abi.test.mjs` among the files.

### Step 7 — `docs/REFERENCE.md` and `test/docs.test.mjs`

`docs/REFERENCE.md` on Rake's shape (`docs/REFERENCE.md` at `bce6b0f`), headings exactly: `# Contract
reference`, `## Drop`, `### Functions`, `### Events`, `### Errors`, `### The structs`, `## DropFactory`,
`## Gas`, `## Verifying a deployment` — the test reads them. Every table is three cells per row, one
row per name, the name in backticks with its full signature:

- `### Functions` — the 23 functions `forge inspect Drop abi` prints, `| function | caller | effect |`,
  with `init` as `factory`, the views as `view`, the rules in one line each from t01's function table
  (`TASK.md` step 2) as built — `revoke` of a row with nothing unclaimed reverts, `set` re-opens a
  revoked row, `claim` has no deadline check unless `strict` (then `Expired` after it — decision 3 as
  ruled), `sweep` and `transferOwnership` survive `freeze` and an expired strict deadline (t01 handoff
  § Decisions 1, 3, 5; step 2 here). `strict()`'s row says it is set once at `create`.
- `### Events` — the 11, `| event | emitted by | when |`, with `Seeded`'s `from` being the factory on a
  `create{value}` (t02 handoff § Decisions 2) and `Credited` named as the event Runner joins on.
- `### Errors` — the 12, `| error | thrown by | when |`, with `Underfunded(uint256 shortfall)`'s
  shortfall being the batch's, `TableFrozen` spelt so because `Frozen` is the event, and `Expired`
  thrown by `claim`, `claimFor`, `credit`, `add`, `set` when `strict && block.timestamp > deadline`.
- `### The structs` — one `solidity` block holding **`src/Drop.sol` lines 15–35 verbatim**: `struct
  Entry {` through the `}` that closes `struct Snapshot`, the two natspec lines between them included,
  dedented by the first line's four spaces and nothing else trimmed. `Account` is not in it (storage, not
  ABI). The test diffs this block against the source byte for byte.
- `## DropFactory` — `| member | caller | effect |`: `create`, `predict`, `implementation`, `Created`,
  `DeploymentFailed`, `SaltDoesNotStartWith`, with the three properties t02's natspec states (address
  from factory and salt only — not the name, token, owner, deadline or `strict`; a used salt burns the
  gas limit; the seed rides `init`).
- `## Gas` — one sentence saying what measured it, then the table and the figure, in this form so the
  test can read it: `Measured at \`<sha>\` on <YYYY-MM-DD> with \`forge test --match-contract
  DropGasTest\`, forge 1.7.1 / solc 0.8.34`, where `<sha>` is `git log -1 --format=%h -- src/Drop.sol`
  (your step 2 commit — the figure is a function of the contract's bytes and the pin, not of this PR);
  a table `| new entries in one \`add\` | gas |` with rows `1`, `10`, `100` carrying
  `snapshots/DropGasTest.json`'s three values with thousands separators; then **the marginal figure in
  bold, `**69,031 gas**` if your measurement agrees**, stated as `(add_100 − add_10) / 90`, integer
  division. Say in prose, labelled as what each is: that the figure is execution gas of the call
  through the clone and excludes the transaction's 21,000 base and its calldata (an estimate: about 600
  gas per entry for an address and a wei amount at 16 gas a non-zero byte, varying with the bytes);
  that a transaction adding `n` fresh entries therefore costs about `21,000 + 45,000 + 69,000 × n`
  (derived from the three figures, not measured as a transaction); that 200 recipients is about 14M
  gas, two transactions on a 30M-gas chain; and that this replaces the overview's "~22k per new entry,
  200 recipients ≈ 5M gas" — say replaces, do not repeat the old figure as if current. One more
  sentence, from step 2's table, labelled measured: a `claim` on a not-strict drop costs about 2,176
  gas more than it did before the `strict` flag, the cold read of the flag. M02 picks the batch cap per
  chain from this number (MILESTONE § Out of scope); the roadmap record is the architect's at close-out.
- `## Verifying a deployment` — Rake's two commands with Drop's names, and the clone bytes as
  measured on your dev chain in step 9: `cast code <drop>` returns
  `0x5f5f365f5f37365f73<implementation>5af43d5f5f3e6029573d5ffd5b3d5ff3`, 45 bytes. **The t02 figures
  are historical after step 2:** the implementation was 6,881 bytes at `25e3efe` and the factory sat at
  `0x1940d96e…9a1E` on a fresh anvil; the stub's implementation is 7,107 bytes, and both the factory's
  and the featured drop's dev-chain addresses move (the factory's CREATE2 init code embeds `Drop`'s, and
  `predict` hashes the factory's address). Quote what step 9 prints, labelled with your head.

`test/docs.test.mjs`, on Rake's at `bce6b0f` (its first four tests; the `#/docs` page tests are M02's),
reading sources like `inline-scripts.test.mjs` does, with a `table(heading)` that takes **the first
table after the heading, up to the next heading** — Rake's parser stops at the first blank line and a
sentence between heading and table defeats it (rehearsed; fixed before the port). Six tests:

1. the `solidity` block equals `src/Drop.sol` from `struct Entry {` to the `}` after `struct Snapshot {`,
   dedented by the first line's indent;
2. every `Drop` function `test/fixtures/abi/selectors.txt` names (its 26 lines less `create`,
   `predict`, `implementation`, asserted to be 23) is in `### Functions`, the missing ones listed in
   the message;
3. and 4. `### Events` and `### Errors` have exactly the names `src/Drop.sol` declares inside
   `contract Drop` — the lines indented four spaces opening `event ` / `error ` between `contract Drop`
   and `contract DropFactory` (11 and 12 after step 2) — in both directions, nothing undeclared and
   nothing missing;
5. `## DropFactory` carries `create`, `predict`, `implementation` and the factory's declared event and
   errors by the same regex;
6. `## Gas` rows are `1`, `10`, `100` and each gas cell is `snapshots/DropGasTest.json`'s value through
   `Number(v).toLocaleString('en-US')`; the bold marginal is `Math.floor((add_100 − add_10) / 90)`
   formatted the same way; and the section matches `/Measured at \`[0-9a-f]{7,40}\` on \d{4}-\d{2}-\d{2}/`.

Plus Rake's row-shape test over the four tables (three non-empty cells, no duplicate name). Rehearsed:
red with a message naming twenty missing functions against a two-row table, green against full tables.

**Check.** `devbox run -- node --test test/*.test.mjs` passes with `docs.test.mjs` among the files;
then the planted red, once, in `HANDOFF.md`: change one character inside `struct Entry` in a scratch
copy of the test's input, or delete one `### Errors` row — the test fails naming it; restore, `git diff
--stat -- src` shows only step 2's `src/Drop.sol`.

### Step 8 — `AGENTS.md`

Two sections, in the file's one-line voice.

**§ Contracts and the dev chain** (`AGENTS.md:88–99`, the `forge-anvil` fragment) gains, in Rake t03's
shape:

- `src/Drop.sol` holds both contracts: `Drop`, the primitive, and `DropFactory`, which deploys the
  implementation in its constructor and creates PUSH0 clones through CREATE2. `snapshot()`,
  `allocationOf()` and `credit(address,uint256)` are fixed (M01 criterion 3, `ROADMAP.md` decisions 1
  and 25); a rename is a roadmap change (decision 6), not an edit. `strict` is chosen once at `create`
  and has no setter (decision 3).
- `make addresses` lists `App` and `DropFactory`. The implementation is created inside the factory's
  constructor and is not a transaction in the broadcast log; read it with `cast call <factory>
  "implementation()(address)"`.
- `docs/REFERENCE.md` is the contract surface and `test/docs.test.mjs` fails when it drifts from
  `src/Drop.sol`; `tools/abi-vectors.sh` regenerates `test/fixtures/abi/` from `cast` and the fixtures
  are never hand-edited.
- `test/DropGas.t.sol` measures `add`; `snapshots/DropGasTest.json` is its record, checked by
  `FORGE_SNAPSHOT_CHECK=true` in CI. A change to `Drop` that moves a figure re-measures, commits the
  file and updates `docs/REFERENCE.md` § Gas in the same PR.
- The last bullet's "`forge build` must print no `warning[` line" becomes "no `warning[` and no
  `Warning (` line" — the second is solc's and CI greps for both.
- The placeholder page under `app/` reads the factory's `implementation()` until M02 replaces it.
- `forge script` prints `Warning: Detected artifacts built from source files that no longer exist` when
  `out/` holds artifacts for a deleted source (reproduced 2026-11-15 by deleting a scratch contract).
  It is neither solc's `Warning (` nor lint's `warning[`, no CI grep sees it, and one `forge build
  --force` clears it; do not widen the CI assertion for it.

**§ Gotchas, the snapshot entry (`AGENTS.md:69–71`)** — #15's fix, folded here because the task edits
this file and the CI step it describes, and M01 cannot close with #15 open. The sentence from
"**`--check` silently ignores**" to the end of the bullet becomes: `--check` fails a row that is
missing from the file (measured, #15), so CI's extra assertion guards two other things: a `testFuzz`
row that crept back in while filtered out of the run, and the file drifting from the suite — its row
count is derived from `forge test --list --no-match-test 'testFuzz_'`, not hard-coded, since t03. The
"48" goes with it.

Rejected: a new section for the contracts (the scaffold's § Contracts is where an agent looks); a
snapshot bullet in § Contracts (the § Gotchas entry already carries the rule — one source).

**Check.** `git diff main -- AGENTS.md` is two hunks, one inside § Gotchas' snapshot bullet and one
inside § Contracts and the dev chain; `grep -ci dropfactory AGENTS.md` ≥ 2 against `0` on `main`;
`grep -c 'silently ignores' AGENTS.md .github/workflows/ci.yml` prints `0` for both.

### Step 9 — criteria 4, 5 and 8 on a clean clone

The long-lived checkouts have had `lib/` since day one; CI initialises it before forge runs. The path
only a bare clone reaches — forge installing the submodules itself — is the one criterion 8 is for, and
`forge snapshot` as criterion 8 named it **dirtied the tree on this repo**: unfiltered it writes the two
`testFuzz_` rows back (measured on a clean clone of `main`: ` M .gas-snapshot`, 2 insertions). The
filtered form is the one every other document names, and criterion 8 now says so (#21). On your
branch's final head, in your scratch:

```bash
git clone <your checkout> <scratch>/drop-clean && cd <scratch>/drop-clean && git checkout <head>
ls lib/forge-std | wc -l; ls lib/solady | wc -l        # 0 and 0 — submodules not initialised
devbox run -- forge build --force                     # Missing dependencies found. Installing now... / Cloning into … forge-std / … solady / Compiling 3x files / Compiler run successful!
git status --porcelain                                # empty
devbox run -- forge test                              # 64 passed, 0 failed (54 + DropStrictTest 7 + DropGasTest 3)
git status --porcelain                                # empty — snapshots/DropGasTest.json rewritten byte-identical
devbox run -- forge snapshot --no-match-test 'testFuzz_'
git status --porcelain                                # empty — .gas-snapshot rewritten byte-identical
devbox run -- node --test test/*.test.mjs             # pass 8 + abi + docs
diff foundry.lock <your checkout>/foundry.lock && echo LOCK IDENTICAL
```

Then `make deploy` against a throwaway anvil on a spare port (t02's step 7 script, `ANVIL_PORT=8597`
or another you own): exit 0, `make addresses` lists `App` and `DropFactory` and nothing else with no
`(no code …)` note, `cast call <factory> "implementation()(address)"` has code of the size `forge build
--sizes` reports for `Drop` (7,107 on the stub), the featured drop at `predict(FEATURED_SALT)` has the
45 clone bytes of step 7, `cast call <drop> "strict()(bool)"` returns `false`, and `git status
--porcelain` is empty afterwards (`broadcast/*/31337/`, `app/dist/`, `cache/` and `out/` are ignored).
**Record the factory, implementation and featured-drop addresses and the two code sizes in
`HANDOFF.md`, labelled with your head** — they are the figures `docs/REFERENCE.md` § Verifying a
deployment quotes, and t02's (`0x1940d96e…9a1E`, 6,881) are historical from step 2 on. Measured on a
clone of `main` at `6a112b9` on 2026-11-15, before the amendment: every line above as stated
(`Installing now...` printed, 36 files, 54 tests, lock identical, deploy exit 0, both addresses, impl
6,881, clone 45 bytes, tree clean after each). Delete the clone. Needs network: forge fetches
`forge-std` and `solady` at the revs in the tracked `foundry.lock`.

**Check.** `HANDOFF.md` shows the `Installing now...` line and an empty `git status --porcelain`
after each of `forge build --force`, `forge test`, `forge snapshot --no-match-test 'testFuzz_'` and
`make deploy`, the two `make addresses` lines, the three addresses and two sizes, `LOCK IDENTICAL`,
and the node and forge counts.

### Step 10 — the tree

`git diff --stat main` names exactly: `src/Drop.sol`, `test/Drop.t.sol` (the eight lines of step 2),
`test/DropFactory.t.sol` (its sixteen call sites), `scripts/forge/Seed.s.sol` (one line),
`test/DropStrict.t.sol`, `test/DropGas.t.sol`, `snapshots/DropGasTest.json`, `.gas-snapshot`,
`.github/workflows/ci.yml`, `tools/abi-vectors.sh`, `test/fixtures/abi/*` (thirteen files),
`test/abi.test.mjs`, `docs/REFERENCE.md`, `test/docs.test.mjs`, `AGENTS.md`, and your `HANDOFF.md`.
Nothing under `app/`, `mk/`, `procs/`, `Makefile`, `foundry.toml`, `README.md`, `docs/ROADMAP.md`,
`docs/milestones/m01/MILESTONE.md`, `scripts/forge/Deploy*.s.sol`, `test/App.t.sol`, `test/mocks/`.
`git status --porcelain` empty after everything above.

## Acceptance criteria

M01 criteria 3 (as amended), 4, 5 and 8, and the task's own. Every command through `devbox run --` from
the repo root, pipelines as script files, `forge build --force` immediately before each count.
**Baseline: `main` at `a802b6c`, 2026-11-15** (`src/`, `test/` and `scripts/` identical to `6a112b9`,
where the pre-amendment rows were first run) — each row says what it prints there, so a reviewer can
see the criterion is a change and not a restatement.

| # | Criterion | On `main` today |
|:--|:--|:--|
| 1 | `forge build --force` prints `Compiler run successful!` and no `Warning (` or `warning[` line (`grep -c` of each over the log → `0`, `grep -c 'Compiler run successful'` → `1`); `forge lint` and `forge fmt --check` print nothing; `grep -ci '^import' src/Drop.sol` → `0` | already green — regression gate (36 files; both greps 0) |
| 2 | **M01 criterion 3, amended.** `forge inspect Drop abi --json \| jq -c '.[]\|select(.name=="snapshot")\|.outputs[0].components\|map(.name)'` → `["token","owner","name","deadline","frozen","strict","balance","unclaimed","count","page"]`; `forge inspect Drop storage-layout` shows `strict` at slot 0 offset 26 and `pendingOwner` at slot 1 offset 0; `forge inspect Drop methods` lists `init(address,address,string,uint32,bool)` and `strict()`, `forge inspect DropFactory methods` lists `create(string,address,address,uint32,bool,bytes32)`; `forge inspect Drop abi --json \| jq -r '.[]\|select(.type=="error")\|.name' \| grep -c Expired` → `1`; `grep -c 'error Expired' src/Drop.sol` → `1` and `grep -c '_live()' src/Drop.sol` → `5` (the definition and four call sites — `add`, `set`, `credit`, `_claim`; `claim` and `claimFor` share the last) | red: nine components, no `strict` row (slot 0 ends at offset 25), `init(address,address,string,uint32)` / `create(string,address,address,uint32,bytes32)`, 0, 0, 0 |
| 3 | `forge test --list --match-contract DropStrictTest \| grep -cE '^\s+test'` → `7`, the names step 3 lists; `forge test` reports `0 failed` over **64** tests in 5 suites; `forge test --list --match-contract DropGasTest \| grep -cE '^\s+test'` → `3`, the names `test_addCost1Entry`, `test_addCost10Entries`, `test_addCost100Entries`; `forge test --list --match-contract Drop \| grep -cE '^\s+test'` → `37` (t02's 27, unchanged by `comm` against a written list, plus 7 plus 3) | red: 54 tests, 3 suites; `DropStrictTest` and `DropGasTest` list nothing |
| 4 | `git diff main --stat -- test/Drop.t.sol` reports 8 insertions and 8 deletions (the helpers and six call sites), and `forge build --force` on the head compiles it (#14 not tripped) | — (no diff) |
| 5 | `snapshots/DropGasTest.json` is tracked (`git ls-files snapshots/DropGasTest.json` prints it) with keys `add_1`, `add_10`, `add_100`; `FORGE_SNAPSHOT_CHECK=true devbox run -- make test` exits 0, and exits 1 against a planted `"add_1": "1"` (restored after; shown in the handoff) | red: no `snapshots/` |
| 6 | `forge snapshot --check --no-match-test 'testFuzz_'` exits 0; `grep -c '' .gas-snapshot` → `62` and `grep -c testFuzz .gas-snapshot` → `0`; `forge test --list --no-match-test 'testFuzz_' \| grep -cE '^\s+test'` → `62`, the same number — the CI step's `want` | red: 52 rows, 52 listed; the check exits 0 only because the ten rows do not exist yet |
| 7 | `.github/workflows/ci.yml`: the `test` step has `FORGE_SNAPSHOT_CHECK: "true"` in its `env`; the `gas snapshot` step compares `rows` to a `want` derived from `forge test --list` and `grep -c 'ne [0-9][0-9]' .github/workflows/ci.yml` → `0`; `grep -c 'silently ignores' .github/workflows/ci.yml AGENTS.md` → `0` and `0`; the PR's CI is green with both steps; the handoff quotes the step body exiting 1 locally on a copy missing one row and on a copy with a planted `testFuzz` row | red: `rows -ne 52` hard-coded at line 93; the false sentence at `ci.yml:86` and `AGENTS.md:69`; no `FORGE_SNAPSHOT_CHECK` |
| 8 | `tools/abi-vectors.sh` is executable and `devbox run -- tools/abi-vectors.sh` prints `abi-vectors: wrote 13 files to test/fixtures/abi`; a second run leaves `git status --porcelain` empty; `sort test/fixtures/abi/selectors.txt` is byte-equal to the sorted `forge inspect … methods --json` lines of both contracts (`diff` empty, `wc -l` 26 on both sides); `grep -c 'strict()' test/fixtures/abi/selectors.txt` → `1` | red: no script, no fixtures (`ls` fails) |
| 9 | `node --test test/*.test.mjs` passes and names `test/abi.test.mjs` and `test/docs.test.mjs` among its files; `grep -c "^test(" test/abi.test.mjs` ≥ 9 and `grep -c "^test(\|^  test(" test/docs.test.mjs` ≥ 7 | red: 8 tests from one file; neither file exists |
| 10 | **M01 criterion 5.** `forge inspect Drop abi --json \| jq -r '.[]\|select(.type=="function")\|.name' \| sort` (23 lines) is a subset of the backticked names in `### Functions` — the AC script strips signatures and `comm -23` is empty; the same for `.type=="event"` (11) against `### Events` and `.type=="error"` (12) against `### Errors`, and for `DropFactory`'s six against `## DropFactory`; the `solidity` block in `docs/REFERENCE.md` is byte-equal to `sed -n '15,35p' src/Drop.sol \| sed 's/^    //'` (`diff` empty, 21 lines) | red: `docs/REFERENCE.md` does not exist (and `main`'s ABI is 22 / 11 / 11, block 15–34) |
| 11 | **M01 criterion 4, second half.** `docs/REFERENCE.md` § Gas quotes the three values of `snapshots/DropGasTest.json` with separators, states the marginal as `(add_100 − add_10) / 90` in bold, says `Measured at \`<sha>\` on <date>` where `<sha>` equals `git log -1 --format=%h -- src/Drop.sol`, and `grep -ci '22k' docs/REFERENCE.md` → `0` while `grep -ci 'replaces' docs/REFERENCE.md` ≥ 1 | red: no file; the only "~22k" in the repo is `PROJECT_OVERVIEW.md:69` (frozen) |
| 12 | `grep -ci dropfactory AGENTS.md` ≥ 2; `grep -c 'implementation()(address)' AGENTS.md` ≥ 1; `grep -c 'and no \`Warning (\` line' AGENTS.md` → `1`; `git diff main -- AGENTS.md` is confined to § Gotchas' snapshot bullet and § Contracts and the dev chain | red: 0, 0, 0 (the fragment's line 98 reads "must print no `warning[` line") |
| 13 | **M01 criterion 8, on a clone whose `lib/` started empty** (`Installing now...` in the handoff): `git status --porcelain` empty after each of `forge build --force`, `forge test`, `forge snapshot --no-match-test 'testFuzz_'` and `make deploy`; `foundry.lock` identical to the tracked one; `make addresses` on that deploy lists exactly `App` and `DropFactory` with no `(no code …)` note (criterion 6 re-shown); `cast call <featured> "strict()(bool)"` → `false` (criterion 7 re-shown under the new ABI) | green on `main` with the filtered snapshot (measured 2026-11-15) except the last call, which reverts there (no `strict()` selector) |
| 14 | `git diff --stat main` names only the files step 10 lists; `git status --porcelain` empty after the whole list | — |

When these pass, every M01 criterion is met: 1 (t01), 2 (t01 + t02), 3 (t01, amended and re-shown
here), 4 and 5 (this task), 6 and 7 (t02, re-shown here), 8 (this task). The architect then closes M01
in `MILESTONE.md` and `ROADMAP.md`, records the `add` figure and the per-claim cost of `strict` in
`ROADMAP.md` § Findings carried forward with their `carried` issue for M02, and lists the open `carried`
issues (#13 → m02, #14 → m03) in the close-out.

## Out of scope

Any change to `src/` beyond step 2 — if the snapshot, the reference or the clean clone exposes a defect
there, it is a finding in `HANDOFF.md`, not a fix; the struct (as amended) and the ABI are fixed. A
setter for `strict`, a per-call override, or gating `revoke`/`sweep`/`freeze`/`setOperator`/ownership
by the deadline (the ruling is about claims; the owner's exits stay open). `test/Drop.t.sol` and
`test/DropFactory.t.sol` beyond the call-site edits step 2 names, `test/App.t.sol`, `test/mocks/` — the
ICE of #14 is M03's to split. Anything under `app/`, including `eth.js` (a failing `abi.test.mjs` case
is a fixture or test defect first; if it is genuinely the codec, stop and say so — M02 owns the file);
**M02's claim panel gains a strict state** ("expired — the owner may sweep" with no claim button) and a
`strict` toggle in the create flow, default off — M02's plan carries both, nothing here. `mk/`,
`Makefile`, `procs/`, `foundry.toml`, `README.md`, `docs/ROADMAP.md`, `docs/milestones/m01/MILESTONE.md`
and `PROJECT_OVERVIEW.md:69` (frozen; the roadmap record and the close-out are the architect's, and the
decision 3 record travels with this amendment). `.github/workflows/ci.yml` beyond the two steps step 5
names. A `make snapshot` or `make vectors` target. A tolerance on either gas check. The `#/docs` page
and its tests (M02, decision 18). The smart-wallet recipient gas measurement and `SECURITY.md` (M03).
Measuring `add` as a whole transaction on anvil (the derived figure is labelled derived; M02 measures
what it needs per chain). Re-measuring t02's dev-chain addresses in t02's documents (historical;
step 9 records the new ones in this task's handoff and reference). #13 (m02): nothing here. A `[fuzz]
seed`.

## Open questions

Each with the default you take if no answer arrives before it matters; none needs the Product Owner,
and the Product Owner sees them at review because this PR is theirs (line 5). Say in `HANDOFF.md` which
default you took.

1. **Where `FORGE_SNAPSHOT_CHECK` lives.** Default: `env` on CI's `test` step only; locally
   `forge test` rewrites `snapshots/DropGasTest.json` and `git status` shows the drift. Alternative:
   export it in `mk/10-forge.mk`'s `test::` recipe so `make test` checks locally too — `mk/` is out of
   scope here; raise it in the handoff if the local drift bites you.
2. **The `Gas` table's rows.** Default: the three the criterion names, 1 / 10 / 100. Alternative: a
   fourth at 200, the overview's figure. Not added: the curve is linear to a gas per entry (measured),
   so the 200 figure is arithmetic the section already states as derived.
3. **The `snapshot.return` fixture's content.** Default: the featured drop as `Seed.s.sol` leaves it
   (one claimed, one revoked, one open, `strict` false), so the fixture doubles as a reading of what
   M02's first screen decodes. Alternative: Rake's synthetic values. Either is an oracle; this one is
   also a document.
4. **`Expired` in `credit` before or after the `frozen` check.** Default: after (operator, frozen,
   expired), so a frozen-and-expired strict drop reports `TableFrozen`, the condition the owner chose
   first and the one with no remedy. Alternative: expired first. Either refuses the funds; only the
   name differs.

## Context

- The ruling: [#3](https://github.com/dnznlabs/drop/issues/3) (Denizen, Telegram 2026-11-15 15:45
  CST, quoted in step 2), recorded in [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 3 with the
  proceeded default marked superseded, and in [`MILESTONE.md`](../../MILESTONE.md) criterion 3 (the
  component list and its one amendment) — both in the PR that carries this amendment.
- The criteria: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 3 (amended), 4, 5 and 8 (8
  amended in #21: filtered snapshot), 6 and 7 (re-shown); § Out of scope (the batch cap is M02's, from
  criterion 4's number).
- Carried: [#15](https://github.com/dnznlabs/drop/issues/15) (closed by this task — step 5 and step
  8), [#14](https://github.com/dnznlabs/drop/issues/14) (why `DropStrictTest` and `DropGasTest` are
  their own contracts, and why step 2's edits to `test/Drop.t.sol` stop at the call sites; M03),
  [#13](https://github.com/dnznlabs/drop/issues/13) (M02; nothing here).
- Rulings: [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 1 (the `Account` slot, the set), 3 (as
  ruled: `strict`), 4 (the order of `credit`'s guards, extended in step 2), 6 (names), 7 (table not
  Merkle — "cost per entry is measured in M01"), 18 (`docs/REFERENCE.md` is the contract reference;
  `test/docs.test.mjs` pins the struct block), 25 (`credit`'s selector); § Findings carried forward
  (the `add` figure's destination, architect's).
- t01: [`TASK.md`](../m01-t01/TASK.md) step 2 (the function rules the reference restates) and step 4
  (why the filter); [`HANDOFF.md`](../m01-t01/HANDOFF.md) § Decisions (the defaults as built) and
  § Discoveries (the trailing newline, `forge test --list`'s bare names). t02: [`TASK.md`](../m01-t02/TASK.md)
  step 2 (the factory's natspec properties — `strict` joins the list of what is not in the address) and
  step 7 (the throwaway-anvil script step 9 reuses); [`HANDOFF.md`](../m01-t02/HANDOFF.md) § Deviations 2
  (the row count edited by hand — what step 5 ends) and § Discoveries (`AGENTS.md:70` stale; the dev-chain
  addresses as they were before step 2).
- Ports, all `dnznlabs/rake` `main` at `bce6b0f` (2026-11-15): `tools/abi-vectors.sh`,
  `test/abi.test.mjs`, `test/docs.test.mjs` (first four tests and the table parser, fixed as step 7
  says), `docs/REFERENCE.md` (shape), and `docs/milestones/m01/tasks/m01-t03/TASK.md` step 3 with its
  `HANDOFF.md` AC 3 (the clean-clone method and what it printed there).
- Forge: `lib/forge-std/src/Vm.sol` at the pinned rev — `snapshotGasLastCall(string)` line 2419,
  `startSnapshotGas`/`stopSnapshotGas` 2369–2385; `FORGE_SNAPSHOT_CHECK` is read by `forge test`
  (measured through `devbox run -- make test`); `vm.cool(address)` is what produced step 2's cold
  column (not committed).
