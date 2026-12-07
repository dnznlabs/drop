# m03-t01 — The measurements: ETH claim gas and the page

Milestone: [M03](../../MILESTONE.md) · Phase: 2 — The code the review will read

When this is done, milestone criterion 2 holds. A test pays a real Safe v1.4.1 and a real
multisig.software vault clone out of an ETH drop, through `claim()` and through `claimFor`, and the
gas each wallet's `receive` needs is a recorded figure rather than decision 21's open question.
`snapshot(0, 50)` is measured on a table of 50 rows and on one of 1,000, and `docs/REFERENCE.md`
§ Gas says what a page costs, what one more row costs, and how large a page an `eth_call` gas cap
allows. Nothing under `src/` moves: a figure that argues for a change is a finding, filed as a
`decision` issue and ruled before m03-t04.

**Roles.** Solo mode (`MILESTONE.md`, status line). The handbook's `roles/solo.md` lists `TASK.md`
among what solo drops; this plan was written anyway, at the Product Owner's request in session on
2026-12-06, because the task is large enough to need one. The amendment to `solo.md` that would say
so is proposed, not made.

**Gate.** D6 is ruled (decision 34), so the structs the page reads are final. D1 and D2 stand on
their defaults from the day this plan merges (decisions 36 and 37). Independent of m03-t02: the two
may be built in either order or side by side. Branch `m03/t01-measurements` from `origin/main`.

**Baseline.** `main` at `6fb885e`, 2026-12-06: `forge test` 79 passed across 5 suites;
`devbox run -- node --test test/*.test.mjs` 264 passed; `snapshots/DropGasTest.json` holds 12 keys;
`.gas-snapshot` holds one row per non-fuzz test; `test/fixtures/bytecode/` and
`tools/bytecode-fixtures.sh` do not exist; `app/src/index.html` declares `const PAGE = 50`.
Re-run all of it on the branch through `devbox run --` before the first edit, and record it.

## Plan

### Step 1 — The fixtures, from Rake

Take from `rake` at `a5ab262`, and name that commit in the handoff:

- `tools/bytecode-fixtures.sh`, unchanged but for the test file its header names.
- `test/fixtures/bytecode/`: the four `.hex` files and `PROVENANCE.md` (Ethereum mainnet, block
  26283809). **Copy the files; do not regenerate them blind.** Then prove they are what the script
  writes: `BLOCK=26283809 devbox run -- tools/bytecode-fixtures.sh` leaves `git status` clean. That
  run is an archive request against a public endpoint and carries nothing of ours. If the endpoint
  refuses it, say so in the handoff and rely on the two codehash assertions in step 2, which are
  what actually hold a fixture to the audited contract.

`foundry.toml` needs a read permission for `test/fixtures`, beside the one `app/dist` has.

### Step 2 — `test/ClaimGas.t.sol`

A new file and a new contract, `ClaimGasTest`, never tests added to `DropTest` (#14). Its `setUp`
is `rake`'s `test/PushGas.t.sol` at `a5ab262`: the two singletons and two factories etched **at
their mainnet addresses** (the vault clone's bytecode embeds its implementation's address), both
codehashes asserted, one Safe and one vault clone created through their real factories, and the
clone's whole 45 bytes pinned. Read that file's notice before writing a line: it says why a
measurement here can be vacuous and still look right, and which assertions rule that out.
`test_vaultCloneDelegateCallIsReal` comes across unchanged in substance.

What is Drop's:

| Test | What it does | What it asserts |
|:--|:--|:--|
| `test_claimForPaysASafeAndAVaultClone` | An ETH drop lists both wallets; the owner sends `claimFor` for each, each in a state where the wallet and its singleton are cold. | Both balances rose by the entry; the Safe logged `SafeReceived` itself; `allocationOf` reads claimed in full; no revert. |
| `test_claimPaysASafeAndAVaultClone` | Each wallet sends `claim()` itself. | The same. |
| `test_receiveMinima` | `rake`'s `_minimumCap`, from a state snapshot taken before the first touch: the smallest `gas:` under which a 1-wei push lands, per wallet. | Both are under a stated bound; the figures are logged. |
| `test_claimCostAgainstAnEOA` | `claimFor` to a fresh EOA, to the Safe and to the vault clone, each recorded with `vm.snapshotGasLastCall("ClaimGasTest", …)`. | Recorded, not bounded: the difference from the EOA row is what the wallet costs the sender. |

- **`PayFailed` is an error, not an event**, so there is nothing to look for in the logs: the
  assertion is that neither call reverts and the value arrives, as criterion 2 says.
- **`claim()` sent by the wallet.** The first choice is the wallet's own execution path: a Safe's
  `execTransaction` from its one owner with a pre-validated signature (`v = 1`, `r` the owner,
  from memory: confirm against the singleton's source before relying on it), and the vault's
  equivalent, read from its repository. That is the realistic case and a different one from
  `claimFor`: the wallet and its singleton are already warm when the payment comes back. Where a
  wallet's execution path cannot be driven from the fixture in reasonable effort, `vm.prank` the
  wallet instead and say in the handoff which wallet and why. Either way the push runs the
  wallet's real `receive`.
- **Cold.** Use state snapshots, not sequences of `vm.cool`: `rake` measured that under forge
  1.7.1 only the most recent `vm.cool` survives.
- The Safe and vault recipients are the two the milestone names. A recipient that burns all gas is
  not measured here: it costs `claim()`'s sender their own gas and `claimFor`'s sender one
  transaction, which is decision 21's argument and D2's default.

### Step 3 — The page, in `test/DropGas.t.sol`

A second contract in the same file, `DropPageGasTest`, recording into the same group with
`vm.snapshotGasLastCall("DropGasTest", name)`, so the 1,000-row `setUp` is not paid by the twelve
existing tests. Rows are listed in `setUp()` so the measured call finds them cold, as an `eth_call`
does.

| Key | The call | The table |
|:--|:--|:--|
| `snapshot_0of50` | `snapshot(0, 0)` | 50 rows |
| `snapshot_50of50` | `snapshot(0, 50)` | 50 rows |
| `snapshot_50of1000` | `snapshot(0, 50)` | 1,000 rows |
| `snapshot_1000of1000` | `snapshot(0, 1000)` | 1,000 rows |

**The existing twelve keys must not move by a gas.** The JSON's diff is four added keys.

The marginal cost of a row read is `(snapshot_1000of1000 − snapshot_50of1000) / 950`. **Do not
extrapolate it to the cap**: returning a page allocates memory, and memory cost grows with the
square of the size, so a linear figure overstates the largest page. Instead a test builds a table
large enough and calls `snapshot(0, N){gas: CAP}`: the figure the docs state is the largest `N` that
was *run* under the cap, with the next size tried shown failing or the table's size named as the
limit of the test.

`CAP` is the `eth_call` gas cap the docs name. go-ethereum's `--rpc.gascap` default is 50,000,000
**from memory**: read it from `eth/ethconfig/config.go` on master before writing it, and cite the
file. The caps of the public endpoints the page uses are M04's (#66).

Regenerate `.gas-snapshot` as `AGENTS.md` § Gotchas says. m03-t02 regenerates it too; whichever
merges second rebases and regenerates.

### Step 4 — The docs

- `docs/REFERENCE.md` § Gas gains `### A page of the table`: the four figures, the marginal row in
  bold, the cap and its source, the largest page run under it, and one sentence saying the page
  reads 50 and how far under the cap that is. `add`'s table stays the section's first, since
  `table('## Gas')` reads the first. The *Measured at* line moves to this task's commit and date.
- `SECURITY.md` gains `## ETH claims carry no gas cap`: decision 21 and D2's default, the two
  receive minima, the three `claimFor` costs, and what a recipient that burns gas costs whom.
  m03-t04 folds it into the full document.
- `test/docs.test.mjs`: each new row equals the JSON; the bold marginal is computed from the JSON;
  `PAGE` in `app/src/index.html` is at most the largest page the section states.
- `AGENTS.md` § Contracts: one bullet for `ClaimGasTest` and the fixtures, one clause on
  `DropGas.t.sol`'s second contract.
- `MILESTONE.md`: this row's status. `#/docs` changes only if a sentence there is made false.

### Step 5 — Handoff

`HANDOFF.md` with every figure and where it came from, Rake's commit for each file taken, which
`claim()` path each wallet took, and the fixture regeneration's result.

## Acceptance criteria

1. `forge test --match-contract ClaimGasTest` passes; with either fixture's first byte changed,
   `setUp` fails on the codehash. The handoff shows both.
2. The handoff and `SECURITY.md` state the Safe's and the vault clone's receive minimum and the
   three `claimFor` costs; `snapshots/ClaimGasTest.json` holds the three.
3. `snapshots/DropGasTest.json` has the four new keys and the twelve unchanged;
   `FORGE_SNAPSHOT_CHECK=true make test` and `forge snapshot --check --no-match-test 'testFuzz_'`
   both exit 0.
4. `docs/REFERENCE.md` § Gas carries the page table, the marginal figure, the cap with its source
   and the largest page run under it; `devbox run -- node --test test/*.test.mjs` passes with the new assertions
   added to the 264, nothing removed.
5. After `git fetch`, `git diff --stat $(git merge-base origin/main HEAD) -- src/ app/` is empty, unless a `#/docs` sentence was made false,
   in which case the handoff names it.
6. `forge build --force` prints no `Warning (` or `warning[`; `forge fmt --check` exits 0;
   `forge lint` prints no `warning[`; CI is green.

Milestone criterion closed: 2.

## Out of scope

- Any change under `src/`, a gas cap on `_push` included. A figure that argues for one is a
  `decision` issue.
- The page size or the caps against a public endpoint: M04 (#66).
- Token claims: a token `transfer` runs the token's code, not the recipient's.
- `test/Drop.t.sol` and the invariant suite: m03-t02.

## Open questions

1. **The bound in `test_receiveMinima`.** Default: 100,000, `rake`'s `PUSH_GAS`, so the two
   projects' answers are comparable. Drop has no cap to stay under, so the bound only guards the
   fixture: a minimum near it means the measurement is wrong.
2. **The largest page.** Default: stated as run, per step 3. If building the table that reaches the
   cap takes the suite past a minute, state the largest size that was run and call it a floor.
3. **The mutation campaign (m03-t03) runs over every test.** Default: nothing here is tuned for it;
   if `ClaimGasTest` or the large table makes a campaign impractical, t03's plan excludes them by
   path and says so.

## Context

- `rake` `test/PushGas.t.sol`'s notice and `_minimumCap`'s comment; `rake` `SECURITY.md` F7 for
  what a cold delegatecall adds to a receive.
- `ROADMAP.md` decisions 21, 26 and 36–37; milestone criterion 2 and row D2.
- `test/DropGas.t.sol`'s header; m02-t05's handoff § The measurements, for the cold-and-warm proof.
- `Drop.snapshot` and `Drop._push` in `src/Drop.sol`.
