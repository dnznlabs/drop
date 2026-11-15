# m01-t03 — Definition of done

Milestone: [M01](../../MILESTONE.md) · Phase: 3 — Definition of done

The per-entry cost of `add` is a measured number in `docs/REFERENCE.md`, pinned by a test, and the
reference describes every function, event, error and the two structs of `Drop` and `DropFactory` with
`test/docs.test.mjs` failing when it drifts; the dapp's codec is checked against `cast` on `Drop`'s own
selectors and shapes through `tools/abi-vectors.sh` and `test/abi.test.mjs`, ported from Rake;
`.gas-snapshot` holds the new rows and CI's row count is derived from the suite instead of edited by
hand ([#15](https://github.com/dnznlabs/drop/issues/15)); `AGENTS.md` § Contracts and the dev chain
describes the repo as it is after t02; and criteria 4, 5 and 8 are demonstrated on a clone whose
`lib/` started empty. M01 criteria 4, 5 and 8, and the last task of the milestone — **so this task's PR
routes to the Product Owner under `roles/product-owner.md` § What the Product Owner merges line 5 (the
close-out is theirs), whatever the review finds.** Its body carries `Closes #15`.

Every command and version below was run on this machine on 2026-11-15 against `main` at `6a112b9`
(t02 merged, #18), through `devbox run --` (forge `1.7.1-dev`, the nixpkgs build of 1.7.1; solc
`0.8.34`). **Every acceptance criterion was run on that `main` first** and is red there for the reason
its row states, or marked already-green as a regression gate; the fixed surfaces were compiled and
exercised, not inferred: a `DropGasTest` with the three tests named below ran green and wrote
`snapshots/DropGasTest.json`; the thirteen `cast` fixtures of step 4 were generated and a port of
`abi.test.mjs` passed 8/8 against them on the real `app/src/eth.js`; a port of `docs.test.mjs` went
red on a reference with two function rows (naming the twenty missing) and green on one with every row;
and criterion 8's four commands ran clean on a clone whose `lib/` was empty. Where a figure can go
stale it is labelled with what measured it; re-run rather than quote.

**Gate: t02 merged** — it is (#18, `6a112b9`). Preconditions this plan rests on, all on that `main`:
`src/Drop.sol` with `Drop` (22 functions, 11 events, 11 errors by `forge inspect`) and `DropFactory`
(`create`, `predict`, `implementation`, `Created`, `DeploymentFailed`, `SaltDoesNotStartWith`);
`forge test` 54 passed (`App` 27, `Drop` 21, `DropFactory` 6); `.gas-snapshot` 52 rows, no `testFuzz`
row; `node --test test/*.test.mjs` 8 pass; `app/src/eth.js` byte-identical to Rake's (`diff` empty).

**Setup.** Branch `m01/t03-definition-of-done` off `main`. In a fresh worktree `lib/` is empty:
`devbox run -- git submodule update --init --recursive`. Verify `ls "$(git rev-parse --git-path hooks)"
| grep -v sample` prints `pre-commit` and `post-commit`; install with `devbox run -- pre-commit install
--install-hooks` if not. Scratch under a directory of your own, never `/tmp` with a generic name — two
agents share it. **Pipelines go in script files run as `devbox run -- bash <file>`:** `jq` is a devbox
package, not a host one, and `devbox run -- bash -c '…'` breaks on `|` and `$VAR`. **Run
`forge build --force` before every count, list and snapshot check, and never script `forge lint` ahead
of one** (AGENTS.md § Gotchas, `rake` #17).

## Plan

### Step 1 — Preflight

```bash
devbox run -- forge build --force          # Compiling 36 files with Solc 0.8.34 / Compiler run successful!, no Warning ( or warning[ line
devbox run -- forge test                   # Ran 3 test suites: 54 tests passed, 0 failed
devbox run -- node --test test/*.test.mjs  # pass 8
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

That is the tree you start from. On it today: `ls docs/REFERENCE.md tools/abi-vectors.sh
test/abi.test.mjs test/docs.test.mjs test/DropGas.t.sol test/fixtures snapshots` reports every one
missing; `grep -ci dropfactory AGENTS.md` prints `0`; `grep -n 'ne 52' .github/workflows/ci.yml` finds
the hard-coded row count at line 93; `grep -n 'silently ignores' AGENTS.md .github/workflows/ci.yml`
finds the false sentence #15 names at `AGENTS.md:69` and `ci.yml:86`, and `AGENTS.md:70` still says
`48` where CI says 52. Criteria 4 (second half), 5 and the clean-clone demonstration fail today; that is
what this task changes.

### Step 2 — `test/DropGas.t.sol`: the cost of `add`

**A new file and a new contract, `DropGasTest`, never a test added to `DropTest`:** `DropTest` sits at
a `via_ir` assembler limit where a one-line edit ICEs solc 0.8.34 ([#14](https://github.com/dnznlabs/drop/issues/14),
m03), and a cost test wants no neighbours whose setup warms state. The contract: `vm.warp(T0)`,
`factory = new DropFactory()`, `owner = makeAddr("owner")`, `vm.deal(address(this), 1_000 ether)` in
`setUp`; a `_drop()` helper that creates an ETH drop seeded 500 ether with `deadline == 0` under a
sender-bound salt whose low 12 bytes are a `uint96 nonce` incremented per call (a fixed salt makes the
second `create` in one test revert `DeploymentFailed` — the stub hit it); a `_rows(n)` helper that
builds `address[] to` and `uint256[] amount` of `n` fresh addresses at 1 ether each, **derived as
`for (uint160 i = 1; i <= n; ++i) to[i - 1] = address(i)`** — `address(uint160(0x1000 + i))` from a
`uint256` draws `forge lint`'s `unsafe-typecast`, and lint does read `test/` (measured: one finding
with the cast, none with the `uint160` counter); and one `_measure(n, name)`:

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
quotes and `test/docs.test.mjs` pins (step 5); and with `FORGE_SNAPSHOT_CHECK=true` in the
environment `forge test` **fails** when a figure differs from the file — measured: a planted
`"add_1": "1"` gives `[DropGasTest] Failed to match snapshots: Error: Snapshots differ from previous
run`, exit 1, through `devbox run -- make test` as CI runs it; restored, exit 0. The file is
byte-stable across runs (same `md5sum` after `forge test`, after `forge snapshot --check`), and
`forge clean` leaves `snapshots/` alone (measured) — so criterion 8's clean tree holds with it tracked.
Rejected: three constants in the test asserted with `assertEq` — harness-sensitive by those 13 gas, and
a second place to edit; a tolerance assertion — lets the documented figure drift silently; and
`console.log` alone — a log is not a record.

**Measured on the stub, forge 1.7.1-dev, solc 0.8.34, `src/Drop.sol` last changed at `8690e80`
(2026-11-15); re-run, these are the figures step 5 publishes if yours agree:**

| key | gas of the `add` call | whole-test row in `.gas-snapshot` |
|:--|--:|--:|
| `add_1` | 114,285 | 251,226 |
| `add_10` | 735,565 | 878,619 |
| `add_100` | 6,948,436 | 7,153,780 |

Marginal cost per additional entry `(add_100 − add_10) / 90` = **69,031** (remainder 81, so the curve
is linear to within one gas per entry; `(add_10 − add_1) / 9` is also 69,031, remainder 1). The
overview's "~22k per new entry" (`PROJECT_OVERVIEW.md:69`, frozen) is about a third of it: a new row
writes three cold slots — the `Account`, the `_listed` element and the `_index` entry — at 22,100 each,
plus the `Added` log; nothing here changes that, the struct is fixed (criterion 3) and the enumerable
set is decision 1's.

**Check.** `devbox run -- forge build --force` clean of both warning formats; `forge fmt --check` and
`forge lint` silent; `forge test --match-contract DropGasTest -vv` three `PASS` lines; `cat
snapshots/DropGasTest.json` shows the three keys; `git add snapshots/DropGasTest.json`.

### Step 3 — `.gas-snapshot` and CI

Regenerate in this PR, after a clean build, filtered (AGENTS.md § Gotchas):

```bash
devbox run -- forge clean
devbox run -- forge build --force
devbox run -- forge snapshot --no-match-test 'testFuzz_'
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

`grep -c '' .gas-snapshot` then prints **55**: the 52 rows of `main` plus `DropGasTest`'s three
(measured with the stub: `forge test --list --no-match-test 'testFuzz_' | grep -cE '^\s+test'` → 55,
and the regenerated file 55 rows). `git diff --stat main -- .gas-snapshot` shows only additions, plus
the last-line rewrite the missing trailing newline produces (t01 handoff § Discoveries).

**`.github/workflows/ci.yml`, two steps, and this is where #15 closes.**

- The `test` step gains `env: FORGE_SNAPSHOT_CHECK: "true"` so step 2's figures are checked on every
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
  `^\s+test` counts tests and nothing else (measured: 52 on `main`, 0 of them `testFuzz`); the step
  runs after `build`, so the list is of a compiled tree. Nothing else in CI moves.

**Check.** Run the new step's body locally as a script: `rows=55 fuzz=0 want=55`, exit 0. Then the red
demonstration, in your scratch and not committed: delete one `DropGasTest` row from a copy of
`.gas-snapshot` and run the body against it — the check exits 1 on `No matching snapshot entry` before
the count is reached; append a fake `DropTest:testFuzz_x() (gas: 1)` row — exit 1 on `fuzz`. Quote both
outputs in `HANDOFF.md`. CI green on the PR with both steps listed.

### Step 4 — `tools/abi-vectors.sh`, `test/fixtures/abi/`, `test/abi.test.mjs`

Port from `dnznlabs/rake` `main` at `bce6b0f` (2026-11-15): `tools/abi-vectors.sh` and
`test/abi.test.mjs`, structure and comments kept, cases replaced by `Drop`'s. Say the commit in the
handoff (AGENTS.md § Conventions, "port, do not fork"). The script writes one `.hex` per case and a
`selectors.txt` of `signature 0xselector` lines; the test asserts `Eth.enc`, `Eth.dec`, `Eth.decCall`
and `Eth.sel` against them, so the codec is checked against an oracle that is not itself. The cases,
every `cast` call below run on cast 1.7.1 and the whole set regenerated to the same bytes twice:

| fixture | cast |
|:--|:--|
| `create.args` | `cast abi-encode "f(string,address,address,uint32,bytes32)" "featured drop" 0x0000000000000000000000000000000000000000 $A0 1794762040 $SALT` — the create flow's call, a dynamic string first |
| `add.calldata` | `cast calldata "add(address[],uint256[])" "[$A1,$A2,$A3]" "[250000000000000000,250000000000000000,500000000000000000]"` — the seed's table, two dynamic arrays |
| `set.calldata` | `cast calldata "set(address,uint256)" $A3 600000000000000000` |
| `revoke.calldata` | `cast calldata "revoke(address[])" "[$A2]"` |
| `claimFor.calldata` | `cast calldata "claimFor(address)" $A1` |
| `credit.calldata` | `cast calldata "credit(address,uint256)" $A3 100000000000000000` — decision 25's selector, `0xef6506db` |
| `sweep.calldata` | `cast calldata "sweep(address,uint256)" $A0 250000000000000000` |
| `setOperator.calldata` | `cast calldata "setOperator(address,bool)" $A1 true` — the one `bool` argument |
| `renounce.calldata` | `cast calldata "transferOwnership(address)" 0x0000000000000000000000000000000000000000` |
| `snapshot.args` | `cast abi-encode "f(uint256,uint256)" 0 50` |
| `snapshot.return` | `cast abi-encode "f((address,address,string,uint32,bool,uint256,uint256,uint256,(address,uint128,uint128,uint32)[]))" "(0x00…00,$A0,\"featured drop\",1794762040,false,750000000000000000,500000000000000000,3,[($A1,250000000000000000,250000000000000000,0),($A2,0,0,1792170040),($A3,500000000000000000,0,0)])"` — the featured drop as t02's seed leaves it: one claimed, one revoked, one open |
| `allocationOf.return` | `cast abi-encode "f((address,uint128,uint128,uint32))" "($A2,0,0,1792170040)"` |
| `selectors.txt` | `cast sig` over the 25 signatures of both contracts: `DropFactory`'s three, then `Drop`'s 22 — `init(address,address,string,uint32)`, `add(address[],uint256[])`, `set(address,uint256)`, `revoke(address[])`, `claim()`, `claimFor(address)`, `credit(address,uint256)`, `setOperator(address,bool)`, `freeze()`, `sweep(address,uint256)`, `transferOwnership(address)`, `acceptOwnership()`, `snapshot(uint256,uint256)`, `allocationOf(address)`, `owner()`, `pendingOwner()`, `token()`, `name()`, `deadline()`, `frozen()`, `unclaimed()`, `isOperator(address)` |

`A0`–`A3` are anvil's first four accounts and `SALT` the featured salt, as Rake's script defines
them; `ENTRY='(address,uint128,uint128,uint32)'` and `SNAPSHOT` built from it, as Rake's
`BENEFICIARY`. **`selectors.txt` is complete, not a spot check:** sorted, it is byte-equal to
`{ forge inspect Drop methods --json; forge inspect DropFactory methods --json; } | jq -r
'to_entries[]|"\(.key) 0x\(.value)"' | sort` (measured: `diff` empty, 25 lines each) — that is the AC
below, and it is what lets `docs.test.mjs` treat the fixture as the whole function surface.

`test/abi.test.mjs`: Rake's nine tests with Drop's shapes — `create` arguments byte-equal to cast with
the selector prefix checked; `add` calldata byte-equal; the static and `bool` writes byte-equal (`set`,
`revoke`, `claimFor`, `credit`, `sweep`, `setOperator`, renounce, `snapshot(0, 50)`); `snapshot.return`
decodes to its nine fields with `page` deep-equal to the three `Entry` tuples (`uint128` and `uint32`
members as `BigInt`, `frozen` as `false`); `allocationOf.return` decodes to one `Entry`; `add.calldata`
decodes through `decCall` and `revoke`'s signature returns `null` for it; every `selectors.txt` line
matches `Eth.sel` and there are exactly 25; `enc` throws on an argument-count mismatch (Rake's cases
with `set(address,uint256)` and `add`); and the written-fixtures list is exactly the twelve `.hex`
names above. Rehearsed 8/8 on today's `eth.js` with these fixtures, so the codec needs no change —
**if a case fails, the fixture or the test is wrong before `eth.js` is** (M02 owns `app/`).

**Check.** `devbox run -- tools/abi-vectors.sh` prints `abi-vectors: wrote 13 files to
test/fixtures/abi`; a second run leaves `git status --porcelain` unchanged; `devbox run -- node --test
test/*.test.mjs` passes with `abi.test.mjs` among the files.

### Step 5 — `docs/REFERENCE.md` and `test/docs.test.mjs`

`docs/REFERENCE.md` on Rake's shape (`docs/REFERENCE.md` at `bce6b0f`), headings exactly: `# Contract
reference`, `## Drop`, `### Functions`, `### Events`, `### Errors`, `### The structs`, `## DropFactory`,
`## Gas`, `## Verifying a deployment` — the test reads them. Every table is three cells per row, one
row per name, the name in backticks with its full signature:

- `### Functions` — the 22 functions `forge inspect Drop abi` prints, `| function | caller | effect |`,
  with `init` as `factory`, the views as `view`, the rules in one line each from t01's function table
  (`TASK.md` step 2) as built — `revoke` of a row with nothing unclaimed reverts, `set` re-opens a
  revoked row, `claim` has no deadline check, `sweep` and `transferOwnership` survive `freeze` (t01
  handoff § Decisions 1, 3, 5).
- `### Events` — the 11, `| event | emitted by | when |`, with `Seeded`'s `from` being the factory on a
  `create{value}` (t02 handoff § Decisions 2) and `Credited` named as the event Runner joins on.
- `### Errors` — the 11, `| error | thrown by | when |`, with `Underfunded(uint256 shortfall)`'s
  shortfall being the batch's, and `TableFrozen` spelt so because `Frozen` is the event.
- `### The structs` — one `solidity` block holding **`src/Drop.sol` lines 15–34 verbatim**: `struct
  Entry {` through the `}` that closes `struct Snapshot`, the two natspec lines between them included,
  dedented by the first line's four spaces and nothing else trimmed. `Account` is not in it (storage, not
  ABI). The test diffs this block against the source byte for byte.
- `## DropFactory` — `| member | caller | effect |`: `create`, `predict`, `implementation`, `Created`,
  `DeploymentFailed`, `SaltDoesNotStartWith`, with the three properties t02's natspec states (address
  from factory and salt only; a used salt burns the gas limit; the seed rides `init`).
- `## Gas` — one sentence saying what measured it, then the table and the figure, in this form so the
  test can read it: `Measured at \`<sha>\` on <YYYY-MM-DD> with \`forge test --match-contract
  DropGasTest\`, forge 1.7.1 / solc 0.8.34`, where `<sha>` is `git log -1 --format=%h -- src/Drop.sol`
  (`8690e80` today — the figure is a function of the contract's bytes and the pin, not of this PR);
  a table `| new entries in one \`add\` | gas |` with rows `1`, `10`, `100` carrying
  `snapshots/DropGasTest.json`'s three values with thousands separators; then **the marginal figure in
  bold, `**69,031 gas**` if your measurement agrees**, stated as `(add_100 − add_10) / 90`, integer
  division. Say in prose, labelled as what each is: that the figure is execution gas of the call
  through the clone and excludes the transaction's 21,000 base and its calldata (an estimate: about 600
  gas per entry for an address and a wei amount at 16 gas a non-zero byte, varying with the bytes);
  that a transaction adding `n` fresh entries therefore costs about `21,000 + 45,000 + 69,000 × n`
  (derived from the three figures, not measured as a transaction); that 200 recipients is about 14M
  gas, two transactions on a 30M-gas chain; and that this replaces the overview's "~22k per new entry,
  200 recipients ≈ 5M gas" — say replaces, do not repeat the old figure as if current. M02 picks the
  batch cap per chain from this number (MILESTONE § Out of scope); the roadmap record is the
  architect's at close-out.
- `## Verifying a deployment` — Rake's two commands with Drop's names, and the clone bytes as
  measured on t02's dev chain: `cast code <drop>` returns
  `0x5f5f365f5f37365f73<implementation>5af43d5f5f3e6029573d5ffd5b3d5ff3`, 45 bytes (featured drop
  `0x5F90…2DDd`, implementation `0xEc38…297b` at 6,881 bytes, on the clean-clone run of 2026-11-15).

`test/docs.test.mjs`, on Rake's at `bce6b0f` (its first four tests; the `#/docs` page tests are M02's),
reading sources like `inline-scripts.test.mjs` does, with a `table(heading)` that takes **the first
table after the heading, up to the next heading** — Rake's parser stops at the first blank line and a
sentence between heading and table defeats it (rehearsed; fixed before the port). Six tests:

1. the `solidity` block equals `src/Drop.sol` from `struct Entry {` to the `}` after `struct Snapshot {`,
   dedented by the first line's indent;
2. every `Drop` function `test/fixtures/abi/selectors.txt` names (its 25 lines less `create`,
   `predict`, `implementation`, asserted to be 22) is in `### Functions`, the missing ones listed in
   the message;
3. and 4. `### Events` and `### Errors` have exactly the names `src/Drop.sol` declares inside
   `contract Drop` — the lines indented four spaces opening `event ` / `error ` between `contract Drop`
   and `contract DropFactory` (11 and 11 today) — in both directions, nothing undeclared and nothing
   missing;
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
--stat -- src` empty.

### Step 6 — `AGENTS.md`

Two sections, in the file's one-line voice.

**§ Contracts and the dev chain** (`AGENTS.md:88–99`, the `forge-anvil` fragment) gains, in Rake t03's
shape:

- `src/Drop.sol` holds both contracts: `Drop`, the primitive, and `DropFactory`, which deploys the
  implementation in its constructor and creates PUSH0 clones through CREATE2. `snapshot()`,
  `allocationOf()` and `credit(address,uint256)` are fixed (M01 criterion 3, `ROADMAP.md` decisions 1
  and 25); a rename is a roadmap change (decision 6), not an edit.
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

### Step 7 — criteria 4, 5 and 8 on a clean clone

The long-lived checkouts have had `lib/` since day one; CI initialises it before forge runs. The path
only a bare clone reaches — forge installing the submodules itself — is the one criterion 8 is for, and
`forge snapshot` as criterion 8 names it **dirties the tree on this repo**: unfiltered it writes the two
`testFuzz_` rows back (measured on a clean clone of `main`: ` M .gas-snapshot`, 2 insertions). The
filtered form is the one every other document names, and this PR amends criterion 8 to say so. On your
branch's final head, in your scratch:

```bash
git clone <your checkout> <scratch>/drop-clean && cd <scratch>/drop-clean && git checkout <head>
ls lib/forge-std | wc -l; ls lib/solady | wc -l        # 0 and 0 — submodules not initialised
devbox run -- forge build --force                     # Missing dependencies found. Installing now... / Cloning into … forge-std / … solady / Compiling 3x files / Compiler run successful!
git status --porcelain                                # empty
devbox run -- forge test                              # 57 passed, 0 failed (54 + DropGasTest 3)
git status --porcelain                                # empty — snapshots/DropGasTest.json rewritten byte-identical
devbox run -- forge snapshot --no-match-test 'testFuzz_'
git status --porcelain                                # empty — .gas-snapshot rewritten byte-identical
devbox run -- node --test test/*.test.mjs             # pass 8 + abi + docs
diff foundry.lock <your checkout>/foundry.lock && echo LOCK IDENTICAL
```

Then `make deploy` against a throwaway anvil on a spare port (t02's step 7 script, `ANVIL_PORT=8597`
or another you own): exit 0, `make addresses` lists `App` and `DropFactory` and nothing else with no
`(no code …)` note, `cast call <factory> "implementation()(address)"` has a 6,881-byte code, the
featured drop at `predict(FEATURED_SALT)` has the 45 clone bytes of step 5, and `git status
--porcelain` is empty afterwards (`broadcast/*/31337/`, `app/dist/`, `cache/` and `out/` are ignored).
Measured on a clone of `main` at `6a112b9` on 2026-11-15: every line above as stated (`Installing
now...` printed, 36 files, 54 tests, lock identical, deploy exit 0, both addresses, impl 6,881, clone
45 bytes, tree clean after each). Delete the clone. Needs network: forge fetches `forge-std` and
`solady` at the revs in the tracked `foundry.lock`.

**Check.** `HANDOFF.md` shows the `Installing now...` line and an empty `git status --porcelain`
after each of `forge build --force`, `forge test`, `forge snapshot --no-match-test 'testFuzz_'` and
`make deploy`, the two `make addresses` lines, `LOCK IDENTICAL`, and the node and forge counts.

### Step 8 — the tree

`git diff --stat main` names exactly: `test/DropGas.t.sol`, `snapshots/DropGasTest.json`,
`.gas-snapshot`, `.github/workflows/ci.yml`, `tools/abi-vectors.sh`, `test/fixtures/abi/*` (thirteen
files), `test/abi.test.mjs`, `docs/REFERENCE.md`, `test/docs.test.mjs`, `AGENTS.md`, and your
`HANDOFF.md`. Nothing under `src/`, `scripts/`, `app/`, `mk/`, `procs/`, `Makefile`, `foundry.toml`,
`README.md`, `docs/ROADMAP.md`, `docs/milestones/m01/MILESTONE.md`, `test/Drop.t.sol`,
`test/DropFactory.t.sol`, `test/App.t.sol`, `test/mocks/`. `git status --porcelain` empty after
everything above.

## Acceptance criteria

M01 criteria 4, 5 and 8, and the task's own. Every command through `devbox run --` from the repo
root, pipelines as script files, `forge build --force` immediately before each count. **Baseline:
`main` at `6a112b9`, 2026-11-15** — each row says what it prints there, so a reviewer can see the
criterion is a change and not a restatement.

| # | Criterion | On `main` today |
|:--|:--|:--|
| 1 | `forge build --force` prints `Compiler run successful!` and no `Warning (` or `warning[` line (`grep -c` of each over the log → `0`, `grep -c 'Compiler run successful'` → `1`); `forge lint` and `forge fmt --check` print nothing; `grep -ci '^import' src/Drop.sol` → `0` | already green — regression gate (36 files; both greps 0) |
| 2 | `forge test` reports `0 failed` over **57** tests in 4 suites; `forge test --list --match-contract DropGasTest \| grep -cE '^\s+test'` → `3`, the names `test_addCost1Entry`, `test_addCost10Entries`, `test_addCost100Entries`; `forge test --list --match-contract Drop \| grep -cE '^\s+test'` → `30` (t02's 27, unchanged by `comm` against a written list, plus 3) | red: 54 tests, 3 suites; `DropGasTest` lists nothing |
| 3 | `snapshots/DropGasTest.json` is tracked (`git ls-files snapshots/DropGasTest.json` prints it) with keys `add_1`, `add_10`, `add_100`; `FORGE_SNAPSHOT_CHECK=true devbox run -- make test` exits 0, and exits 1 against a planted `"add_1": "1"` (restored after; shown in the handoff) | red: no `snapshots/` |
| 4 | `forge snapshot --check --no-match-test 'testFuzz_'` exits 0; `grep -c '' .gas-snapshot` → `55` and `grep -c testFuzz .gas-snapshot` → `0`; `forge test --list --no-match-test 'testFuzz_' \| grep -cE '^\s+test'` → `55`, the same number — the CI step's `want` | red: 52 rows, 52 listed; the check exits 0 only because the three rows do not exist yet |
| 5 | `.github/workflows/ci.yml`: the `test` step has `FORGE_SNAPSHOT_CHECK: "true"` in its `env`; the `gas snapshot` step compares `rows` to a `want` derived from `forge test --list` and `grep -c 'ne 5[0-9]' .github/workflows/ci.yml` → `0`; `grep -c 'silently ignores' .github/workflows/ci.yml AGENTS.md` → `0` and `0`; the PR's CI is green with both steps; the handoff quotes the step body exiting 1 locally on a copy missing one row and on a copy with a planted `testFuzz` row | red: `rows -ne 52` hard-coded at line 93; the false sentence at `ci.yml:86` and `AGENTS.md:69`; no `FORGE_SNAPSHOT_CHECK` |
| 6 | `tools/abi-vectors.sh` is executable and `devbox run -- tools/abi-vectors.sh` prints `abi-vectors: wrote 13 files to test/fixtures/abi`; a second run leaves `git status --porcelain` empty; `sort test/fixtures/abi/selectors.txt` is byte-equal to the sorted `forge inspect … methods --json` lines of both contracts (`diff` empty, `wc -l` 25 on both sides) | red: no script, no fixtures (`ls` fails) |
| 7 | `node --test test/*.test.mjs` passes and names `test/abi.test.mjs` and `test/docs.test.mjs` among its files; `grep -c "^test(" test/abi.test.mjs` ≥ 9 and `grep -c "^test(\|^  test(" test/docs.test.mjs` ≥ 7 | red: 8 tests from one file; neither file exists |
| 8 | **M01 criterion 5.** `forge inspect Drop abi --json \| jq -r '.[]\|select(.type=="function")\|.name' \| sort` (22 lines) is a subset of the backticked names in `### Functions` — the AC script strips signatures and `comm -23` is empty; the same for `.type=="event"` (11) against `### Events` and `.type=="error"` (11) against `### Errors`, and for `DropFactory`'s six against `## DropFactory`; the `solidity` block in `docs/REFERENCE.md` is byte-equal to `sed -n '15,34p' src/Drop.sol \| sed 's/^    //'` (`diff` empty, 20 lines) | red: `docs/REFERENCE.md` does not exist |
| 9 | **M01 criterion 4, second half.** `docs/REFERENCE.md` § Gas quotes the three values of `snapshots/DropGasTest.json` with separators, states the marginal as `(add_100 − add_10) / 90` in bold, says `Measured at \`<sha>\` on <date>` where `<sha>` equals `git log -1 --format=%h -- src/Drop.sol`, and `grep -ci '22k' docs/REFERENCE.md` → `0` while `grep -ci 'replaces' docs/REFERENCE.md` ≥ 1 | red: no file; the only "~22k" in the repo is `PROJECT_OVERVIEW.md:69` (frozen) |
| 10 | `grep -ci dropfactory AGENTS.md` ≥ 2; `grep -c 'implementation()(address)' AGENTS.md` ≥ 1; `grep -c 'and no \`Warning (\` line' AGENTS.md` → `1`; `git diff main -- AGENTS.md` is confined to § Gotchas' snapshot bullet and § Contracts and the dev chain | red: 0, 0, 0 (the fragment's line 98 reads "must print no `warning[` line") |
| 11 | **M01 criterion 8, on a clone whose `lib/` started empty** (`Installing now...` in the handoff): `git status --porcelain` empty after each of `forge build --force`, `forge test`, `forge snapshot --no-match-test 'testFuzz_'` and `make deploy`; `foundry.lock` identical to the tracked one; `make addresses` on that deploy lists exactly `App` and `DropFactory` with no `(no code …)` note (criterion 6 re-shown) | green on `main` with the filtered snapshot (measured 2026-11-15); **red as criterion 8 was written** — unfiltered `forge snapshot` leaves ` M .gas-snapshot` |
| 12 | `git diff --stat main` names only the files step 8 lists; `git status --porcelain` empty after the whole list | — |

When these pass, every M01 criterion is met: 1 and 3 (t01), 2 (t01 + t02), 4 and 5 (this task), 6 and
7 (t02, 6 re-shown here), 8 (this task). The architect then closes M01 in `MILESTONE.md` and
`ROADMAP.md`, records the `add` figure in `ROADMAP.md` § Findings carried forward with its `carried`
issue for M02, and lists the open `carried` issues (#13 → m02, #14 → m03) in the close-out.

## Out of scope

Any change to `src/` — if the snapshot, the reference or the clean clone exposes a defect there, it is
a finding in `HANDOFF.md`, not a fix; the struct and the ABI are fixed. `test/Drop.t.sol`,
`test/DropFactory.t.sol`, `test/App.t.sol`, `test/mocks/` — the ICE of #14 is M03's to split. Anything
under `app/`, including `eth.js` (a failing `abi.test.mjs` case is a fixture or test defect first; if it
is genuinely the codec, stop and say so — M02 owns the file). `mk/`, `Makefile`, `procs/`,
`foundry.toml`, `README.md`, `docs/ROADMAP.md`, `docs/milestones/m01/MILESTONE.md` and
`PROJECT_OVERVIEW.md:69` (frozen; the roadmap record and the close-out are the architect's).
`.github/workflows/ci.yml` beyond the two steps step 3 names. A `make snapshot` or `make vectors`
target. A tolerance on either gas check. The `#/docs` page and its tests (M02, decision 18). The
smart-wallet recipient gas measurement and `SECURITY.md` (M03). Measuring `add` as a whole transaction
on anvil (the derived figure is labelled derived; M02 measures what it needs per chain). #13 (m02):
nothing here. A `[fuzz] seed`.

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
   (one claimed, one revoked, one open), so the fixture doubles as a reading of what M02's first screen
   decodes. Alternative: Rake's synthetic values. Either is an oracle; this one is also a document.

## Context

- The criteria: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 4, 5 and 8 (8 amended in
  the PR that carries this plan: filtered snapshot), 6 (re-shown); § Out of scope (the batch cap is
  M02's, from criterion 4's number).
- Carried: [#15](https://github.com/dnznlabs/drop/issues/15) (closed by this task — step 3 and step
  6), [#14](https://github.com/dnznlabs/drop/issues/14) (why `DropGasTest` is its own contract; M03),
  [#13](https://github.com/dnznlabs/drop/issues/13) (M02; nothing here).
- Rulings: [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 1 (the `Account` slot, the set), 6
  (names), 7 (table not Merkle — "cost per entry is measured in M01"), 18 (`docs/REFERENCE.md` is the
  contract reference; `test/docs.test.mjs` pins the struct block), 25 (`credit`'s selector); § Findings
  carried forward (the `add` figure's destination, architect's).
- t01: [`TASK.md`](../m01-t01/TASK.md) step 2 (the function rules the reference restates) and step 4
  (why the filter); [`HANDOFF.md`](../m01-t01/HANDOFF.md) § Decisions (the defaults as built) and
  § Discoveries (the trailing newline, `forge test --list`'s bare names). t02: [`TASK.md`](../m01-t02/TASK.md)
  step 2 (the factory's natspec properties) and step 7 (the throwaway-anvil script step 7 reuses);
  [`HANDOFF.md`](../m01-t02/HANDOFF.md) § Deviations 2 (the row count edited by hand — what step 3 ends)
  and § Discoveries (`AGENTS.md:70` stale; the real dev-chain addresses).
- Ports, all `dnznlabs/rake` `main` at `bce6b0f` (2026-11-15): `tools/abi-vectors.sh`,
  `test/abi.test.mjs`, `test/docs.test.mjs` (first four tests and the table parser, fixed as step 5
  says), `docs/REFERENCE.md` (shape), and `docs/milestones/m01/tasks/m01-t03/TASK.md` step 3 with its
  `HANDOFF.md` AC 3 (the clean-clone method and what it printed there).
- Forge: `lib/forge-std/src/Vm.sol` at the pinned rev — `snapshotGasLastCall(string)` line 2419,
  `startSnapshotGas`/`stopSnapshotGas` 2369–2385; `FORGE_SNAPSHOT_CHECK` is read by `forge test`
  (measured through `devbox run -- make test`).
