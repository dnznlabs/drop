# Security

> **Purpose:** Security posture for Drop's contracts: how to report a problem, what an ETH claim
> needs from the wallet it pays, the disposition of every result the static-analysis step raises,
> and of every mutant the suite did not catch.

## Reporting a vulnerability

Report it privately, through this repository's **Security** tab → **Report a vulnerability**
(GitHub's private vulnerability reporting). Only the maintainers see the report. Please do not open
a public issue or pull request for a security problem.

Say which contract or page, on which chain, and what you saw; a transaction hash or a failing test
is the fastest route to an answer. There is no bug bounty.

## ETH claims carry no gas cap

`_push` sends ETH with `call` and forwards all remaining gas (`ROADMAP.md` decisions 21 and 37), so a
recipient that is a contract can do whatever its `receive` needs. `test/ClaimGas.t.sol` measures that
against the two wallets a drop is most likely to pay, each the canonical mainnet bytecode, etched at
its mainnet address and held to its codehash (`test/fixtures/bytecode/PROVENANCE.md`):

| recipient | smallest gas cap its `receive` needs | `claimFor`, cold |
|:--|--:|--:|
| an EOA that already exists | — | 29,840 |
| Safe v1.4.1 proxy | 4,029 | 36,169 |
| multisig.software vault clone | 404 | 32,544 |

The cap is what the call must carry on top of the 2,300-gas stipend a value transfer adds; the
`claimFor` figures are `snapshots/ClaimGasTest.json`, the call's execution gas from a state where
the drop, both wallets and both singletons are cold. A Safe costs its claimer 6,329 gas more than an
EOA, a vault clone 2,704. Both wallets also take a `claim()` they send themselves, through
`execTransaction` and `execute`. Nothing measured argues for a cap.

A recipient whose `receive` reverts or burns all the gas it is given costs no one else anything. A
`claim()` it sends itself fails and spends its own gas; a `claimFor` the owner sends fails, reverts
`PayFailed`, and spends one of the owner's transactions. The row is unchanged in both cases and stays
claimable, and no other row is touched, because every claim pays one recipient.

## Static analysis — disposition

**Slither 0.11.5** (nixpkgs, pinned in `devbox.lock`), configured by `slither.config.json` at the
repo root and run by `make slither`, the last CI step. Ported from Rake's gate (#46). **7 results**
with informational and optimization detectors excluded — **1 High, 2 Medium, 4 Low** by Slither's
own impact — and **15** with every detector on; the 8 the configuration excludes are dismissed one
line each below. All on `src/Drop.sol` as of `8ac1b73`. `fail_on: pedantic`, so an untriaged result
is a non-zero exit; `slither.db.json` carries one triage entry per row of this table, and
`make slither` refuses before running Slither when the two counts differ. A change to `src/` that
moves a result's description fails the step until the row and the entry are redone. Regenerate the
database with `devbox run -- slither . --triage-mode`; it matches results by relative source
mapping, so the absolute paths it records are noise. That mode is interactive and re-walks every
result; when a change to `src/` moves one result, replace its entry alone: run
`devbox run -- slither . --json <file>`, where the moved result is the one untriaged member of
`.results.detectors`, and put that object, unedited, in place of the stale entry. The count check
catches a miscount, not a malformed entry, so an entry is only ever Slither's own output.

**A red run blocks nothing.** This repository has no ruleset and no branch protection, so the step
is a CI check whose red the author and the reviewer read, not an enforced gate.

**7 rows for 7 results, and 7 is the whole population.** `filter_paths` filters results, not the
compilation unit: crytic-compile builds Slither's own `--skip` list from `forge config --json`, so
`scripts/forge/` is never compiled and the config's `scripts/forge/(Chunks|Seed)` clause is inert
under `make slither`; it applies only with `--foundry-compile-all`. Compiling everything in that
way (49 contracts) gives the same 7 gated and 15 full results and **zero results naming
`scripts/forge`**, so the shipped `Deploy.s.sol` and `DeployApp.s.sol` are clean and the fast
configuration loses nothing.

Line numbers are `src/Drop.sol` at `8ac1b73`, except row 5's, which moved eight lines when `Drop`
gained `version()` at its end (decision 31); the other six rows sit above that function and did not move. No result is a `fix`: no `src/` byte moves in the PR
that added the step.

| # | Detector | Location | Impact | Disposition | Why |
|---|---|---|---|---|---|
| 1 | `arbitrary-send-eth` | `_push` `:457-465`, call at `:460` | High | `design` | `to` is never chosen by an untrusted caller. `_push` has two call sites: `_claim` (`:412`) pays a listed row, which only the owner (`add`, `set`) or an owner-set operator (`credit`) can list; and `sweep` (`:333`) is `onlyOwner` and bounded to the surplus until the deadline. Paying the listed address is the contract's purpose. Both callers are `nonReentrant`, and the call forwards all gas on purpose (decision 21). |
| 2 | `uninitialized-local` | `revoke` `:228` (`sum`) | Medium | `false positive` | An accumulator whose zero start is its definition; it is subtracted from `unclaimed` after the loop. |
| 3 | `uninitialized-local` | `add` `:181` (`sum`) | Medium | `false positive` | The same: the batch total, zero before the first row, passed to `_solvent`. |
| 4 | `reentrancy-benign` | `credit` `:264-301`, writes after `_pull` `:282` | Low | `design` | The external call is `transferFrom` on the drop's own token, which the owner chose at `create`. `credit` is `nonReentrant`, as are `claim`, `claimFor` and `sweep`, the other paths that move funds; the owner's writes refuse the token as a caller, since it is not the owner. The writes after the call are what the call paid for: listing the row and raising it by the amount that arrived, so solvency holds by construction. `test_tokenReturnConventions` and `test_creditUnderfundedReverts` cover the pull's return handling. |
| 5 | `reentrancy-events` | `DropFactory.create` `:526-556`, `Created` at `:555` after `init` `:554` | Low | `false positive` | No foreign code runs: the callee is the clone the factory placed by CREATE2 a few statements earlier, delegating to the implementation the factory deployed in its constructor. `init` makes no external call; it writes storage and emits `Seeded`. |
| 6 | `timestamp` | `sweep` `:330` | Low | `design` | The deadline is a wall-clock promise, so the comparison is the point; the line already carries `forge-lint: disable-next-line(block-timestamp)`. A validator's few seconds of drift moves when the owner may sweep the whole balance by those seconds, nothing more. |
| 7 | `timestamp` | `_live` `:421` | Low | `design` | The strict deadline, the same comparison as `sweep`'s so the two agree on the block in which a strict drop closes. Same lint marker, same drift argument. |

### The 8 results the configuration excludes

All `Informational`; none is triaged in `slither.db.json`, because the configuration never raises it.

- `assembly` ×4 — `DropFactory.create` and `predict` (the PUSH0 clone and its CREATE2 address),
  `Drop._bubble` (re-throws a callee's revert data), `App._requireChunk` (`extcodesize`). Each is
  the one way to do that thing.
- `cyclomatic-complexity` — `credit` (12): the guards in the documented order and the ETH/ERC-20
  branch; splitting it would scatter the order REFERENCE.md states.
- `low-level-calls` ×3 — `_push`, `_pull`, `_balance`: the ETH send and the return-tolerant ERC-20
  calls (`test_tokenReturnConventions`), which a high-level call cannot express.

## Mutation

Whether the assertions bite. Coverage says a line ran; a mutation campaign says that changing it
makes a test go red. `make mutate` is the campaign (`tools/mutate.sh`), `audits/mutation/0469730/`
is the record, run on `main` at `0469730` with the suite m03-t01 and m03-t02 left (`ROADMAP.md`
decision 35), and every mutant the suite did not catch has a row below: **103 rows for 103
survivors**, out of **986 compiling mutants**.

**Score, per contract and overall**, in the tool's own `N caught of M`:

| contract | caught of compiling | uncaught | compile failures | attempted |
|:--|:--|:--|:--|:--|
| `Drop` | 653 of 719 | 66 | 368 | 1,087 |
| `App` | 186 of 223 | 37 | 155 | 378 |
| `DropFactory` | 44 of 44 | **0** | 44 | 88 |
| **overall** | **883 of 986** | **103** | **567** | **1,553** |

**There are two logs, because the tool drops a contract silently.** `slither-mutate` mutates one
contract per `Mutating contract` section over that contract's own line range, so the second contract
declared in a shared file is never reached. `DropFactory` starts at `src/Drop.sol:496`; the first
run named all three contracts, listed all three under `Preparing to mutate contracts`, and its
mutated lines stop at `:485`. `campaign-factory.log` is the second invocation, naming the factory
alone, and its mutants run from `:496` to `:576`. Each log opens with its commit, command, versions,
host and wall time: 5 h 43 min and 14 min on a 10-core host.

**No survivor is a real defect.** Every `test` row below is the suite having been silent about
behaviour `src/` already gets right, and no `src/` byte moved in this task. 35 survivors got a test,
from 17 tests: 13 new in `test/DropMutation.t.sol`, and four in `test/App.t.sol` taken from `rake`
at `a5ab262`, where the same 10 `App` survivors were found first, since `src/App.sol` is
byte-identical to `rake`'s. The other 68 are `equivalent`, with the reason in the row.

The `Drop` themes: **four event emissions were never asserted** (`Added`, `Set`, `Credited`,
`Swept`); **the reentrancy lock was never the reason re-entry failed** (`_claim` empties the row
before it pays, so a re-entered `claim()` failed `NothingToClaim` with or without the lock, and
`test_reentryMeetsTheLock` now reads the refusal itself); **`snapshot` was only ever read on an ETH
drop that was not frozen**, where `token` and `frozen` default to the right answer; and five
boundaries no test sat on (the `uint128` width in `credit` and `set`, the deadline's own second in
`sweep`, a batch with more amounts than addresses, and a token answering with a word wider than 128
bits, which `_push`'s NatSpec promises is a failure and not a revert).

**How to re-run one row.** Copy the survivor's file over its source and run the named test: it
passes on `src/` and fails on the mutant. All 35 were proved that way. `patches_files.txt` holds
the same 103 changes as one unified diff. Some `ROR` survivor files duplicate the sub-expression
they rewrote; the duplicate is idempotent inside an `&&`, and the rows quote the log.

| mutator | file:line | mutation (as the log prints it) | test or reason |
|:--|:--|:--|:--|
| SBR | `src/Drop.sol:79` | `'bytes4 private constant TRANSFER = 0xa9059cbb' ==> 'bytes4 private immutable TRANSFER = 0xa9059cbb'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| SBR | `src/Drop.sol:80` | `'bytes4 private constant TRANSFER_FROM = 0x23b872dd' ==> 'bytes4 private immutable TRANSFER_FROM = 0x23b872dd'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| SBR | `src/Drop.sol:81` | `'bytes4 private constant BALANCE_OF = 0x70a08231' ==> 'bytes4 private immutable BALANCE_OF = 0x70a08231'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| CR | `src/Drop.sol:129` | `'revert Locked()' ==> '//revert Locked()'` | test `test_reentryMeetsTheLock` |
| CR | `src/Drop.sol:130` | `'locked = true' ==> '//locked = true'` | test `test_reentryMeetsTheLock` |
| ROR | `src/Drop.sol:157` | `'strict_ && deadline_ == 0' ==> 'strict_ && deadline_ <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| MIA | `src/Drop.sol:166` | `'msg.value != 0' ==> 'true'` | test `test_unfundedCreateLogsNoSeeded` |
| ROR | `src/Drop.sol:166` | `'msg.value != 0' ==> 'msg.value > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:166` | `'msg.value != 0' ==> 'msg.value >= 0'` | test `test_unfundedCreateLogsNoSeeded` |
| SBR | `src/Drop.sol:166` | `'msg.value != 0' ==> '1 != 0'` | test `test_unfundedCreateLogsNoSeeded` |
| ROR | `src/Drop.sol:179` | `'to.length != amount.length' ==> 'to.length > amount.length'` | test `test_moreAmountsThanAddressesIsRefused` |
| ROR | `src/Drop.sol:182` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:182` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; uint128 a = _amount(amount[i]); if (row == address(0)) revert BadEntry(); // A revoked ro…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:182` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:182` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/Drop.sol:187` | `'_index[row] != 0' ==> '_index[row] > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| CR | `src/Drop.sol:193` | `'emit Added(row, a)' ==> '//emit Added(row, a)'` | test `test_writesEmit` |
| ROR | `src/Drop.sol:204` | `'to.length != amount.length' ==> 'to.length > amount.length'` | test `test_moreAmountsThanAddressesIsRefused` |
| SBR | `src/Drop.sol:206` | `'uint256 next = unclaimed' ==> 'uint128 next = unclaimed'` | test `test_setPastTheWidthIsBadEntry` |
| ROR | `src/Drop.sol:207` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:207` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; uint128 a = _amount(amount[i]); if (_index[row] == 0) revert NotListed(); Account storage…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:207` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:207` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/Drop.sol:210` | `'_index[row] == 0' ==> '_index[row] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| MIA | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'true'` | equivalent — the write puts zero over a zero, observable in gas only |
| ROR | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'acc.revokedAt > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'acc.revokedAt >= 0'` | equivalent — the write puts zero over a zero, observable in gas only |
| CR | `src/Drop.sol:220` | `'emit Set(row, a)' ==> '//emit Set(row, a)'` | test `test_writesEmit` |
| ROR | `src/Drop.sol:229` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:229` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; if (_index[row] == 0) revert NotListed(); Account storage acc = _accounts[row]; uint128 d…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:229` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:229` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| MIA | `src/Drop.sol:231` | `'_index[row] == 0' ==> 'false'` | test `test_revokeUnlistedIsNotListed` |
| ROR | `src/Drop.sol:231` | `'_index[row] == 0' ==> '_index[row] < 0'` | test `test_revokeUnlistedIsNotListed` |
| ROR | `src/Drop.sol:231` | `'_index[row] == 0' ==> '_index[row] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:236` | `'due == 0' ==> 'due <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:278` | `'msg.value > amount' ==> 'msg.value != amount'` | equivalent — `:277` has already refused `msg.value < amount`, so on this line `!=` and `>` agree |
| MIA | `src/Drop.sol:280` | `'msg.value != 0' ==> 'false'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:280` | `'msg.value != 0' ==> 'msg.value < 0'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:280` | `'msg.value != 0' ==> 'msg.value > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| SBR | `src/Drop.sol:280` | `'msg.value != 0' ==> '0 != 0'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:285` | `'_index[to] == 0' ==> '_index[to] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:292` | `'uint256(unclaimed) + a > type(uint128).max' ==> 'uint256(unclaimed) + a >= type(uint128).max'` | test `test_creditFillsToTheWidth` |
| MIA | `src/Drop.sol:296` | `'acc.revokedAt != 0' ==> 'true'` | equivalent — the write puts zero over a zero, observable in gas only |
| ROR | `src/Drop.sol:296` | `'acc.revokedAt != 0' ==> 'acc.revokedAt > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:296` | `'acc.revokedAt != 0' ==> 'acc.revokedAt >= 0'` | equivalent — the write puts zero over a zero, observable in gas only |
| CR | `src/Drop.sol:300` | `'emit Credited(msg.sender, to, a)' ==> '//emit Credited(msg.sender, to, a)'` | test `test_writesEmit` |
| SBR | `src/Drop.sol:324` | `'uint256 owed = unclaimed' ==> 'uint128 owed = unclaimed'` | equivalent — `unclaimed` is itself a `uint128`, so the local holds every value it can take, and `bal > owed` promotes |
| ROR | `src/Drop.sol:330` | `'by != 0 && block.timestamp > by' ==> 'by > 0 && block.timestamp > by'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:330` | `'by != 0 && block.timestamp > by' ==> 'by != 0 && block.timestamp >= by'` | test `test_sweepAtTheDeadlineIsSurplusOnly` |
| CR | `src/Drop.sol:334` | `'emit Swept(to, amount)' ==> '//emit Swept(to, amount)'` | test `test_writesEmit` |
| CR | `src/Drop.sol:345` | `'return;' ==> '//return;'` | test `test_renounceLogsOnce` |
| CR | `src/Drop.sol:363` | `'s.token = token' ==> '//s.token = token'` | test `test_snapshotReadsTokenAndFrozen` |
| CR | `src/Drop.sol:367` | `'s.frozen = frozen' ==> '//s.frozen = frozen'` | test `test_snapshotReadsTokenAndFrozen` |
| ROR | `src/Drop.sol:381` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:381` | `'for (uint256 i; i < n; ++i) { address row = _listed[offset + i]; Account storage acc = _accounts[row]; s.page[i] = Entry(row, acc.allocated, acc.cla…` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| SBR | `src/Drop.sol:381` | `'for (uint256 i; i < n; ++i) { address row = _listed[offset + i]; Account storage acc = _accounts[row]; s.page[i] = Entry(row, acc.allocated, acc.cla…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:381` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:381` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| SBR | `src/Drop.sol:383` | `'Account storage acc = _accounts[row]' ==> 'Account memory acc = _accounts[row]'` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| SBR | `src/Drop.sol:390` | `'Account storage acc = _accounts[to]' ==> 'Account memory acc = _accounts[to]'` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| ROR | `src/Drop.sol:402` | `'due == 0' ==> 'due <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:426` | `'x == 0 \|\| x > type(uint128).max' ==> 'x <= 0 \|\| x > type(uint128).max'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| SBR | `src/Drop.sol:450` | `'return abi.decode(data, (uint256))' ==> 'return abi.decode(data, (uint128))'` | test `test_balanceAboveTheEntryWidthReads` |
| SBR | `src/Drop.sol:464` | `'return ok && (data.length == 0 \|\| (data.length >= 32 && abi.decode(data, (uint256)) == 1))' ==> 'return ok && (data.length == 0 \|\| (data.length >= 3…` | test `test_wideTransferWordIsAFailure` |
| SBR | `src/Drop.sol:471` | `'return ok && (data.length == 0 \|\| (data.length >= 32 && abi.decode(data, (uint256)) == 1))' ==> 'return ok && (data.length == 0 \|\| (data.length >= 3…` | test `test_wideTransferWordIsAFailure` |
| ROR | `src/App.sol:102` | `'resource.length == 1 && _eq(resource[0], "widget.js") && widgetChunks.length != 0' ==> 'resource.length <= 1 && _eq(resource[0], "widget.js") && wid…` | equivalent — `:95` has already returned for `length == 0`, so `<= 1` collapses to `== 1` on every reachable call |
| ROR | `src/App.sol:102` | `'resource.length == 1 && _eq(resource[0], "widget.js") && widgetChunks.length != 0' ==> 'resource.length >= 1 && _eq(resource[0], "widget.js") && wid…` | test `test_multiSegmentWidgetPathIs404` |
| ROR | `src/App.sol:102` | `'resource.length == 1 && _eq(resource[0], "widget.js") && widgetChunks.length != 0' ==> 'resource.length == 1 && _eq(resource[0], "widget.js") && wid…` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| CR | `src/App.sol:115` | `'emit ChunksSet(chunks.length, gzipped)' ==> '//emit ChunksSet(chunks.length, gzipped)'` | test `test_documentMutatorsEmitTheirCounts` |
| MIA | `src/App.sol:121` | `'locked' ==> 'false'` | test `test_setChunksRevertsWhenLocked` |
| ROR | `src/App.sol:122` | `'ptrs.length == 0' ==> 'ptrs.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:124` | `'i < ptrs.length' ==> 'i != ptrs.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:124` | `'for (uint256 i; i < ptrs.length; ++i) { _requireChunk(ptrs[i]); chunks.push(ptrs[i]); }' ==> 'for (uint128 i; i < ptrs.length; ++i) { _requireChunk(…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:124` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:124` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| CR | `src/App.sol:129` | `'emit ChunksSet(ptrs.length, gzipped_)' ==> '//emit ChunksSet(ptrs.length, gzipped_)'` | test `test_documentMutatorsEmitTheirCounts` |
| CR | `src/App.sol:137` | `'emit WidgetChunksSet(widgetChunks.length)' ==> '//emit WidgetChunksSet(widgetChunks.length)'` | test `test_documentMutatorsEmitTheirCounts` |
| ROR | `src/App.sol:144` | `'ptrs.length == 0' ==> 'ptrs.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:146` | `'i < ptrs.length' ==> 'i != ptrs.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:146` | `'for (uint256 i; i < ptrs.length; ++i) { _requireChunk(ptrs[i]); widgetChunks.push(ptrs[i]); }' ==> 'for (uint128 i; i < ptrs.length; ++i) { _require…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:146` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:146` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| CR | `src/App.sol:150` | `'emit WidgetChunksSet(ptrs.length)' ==> '//emit WidgetChunksSet(ptrs.length)'` | test `test_documentMutatorsEmitTheirCounts` |
| MIA | `src/App.sol:154` | `'locked' ==> 'true'` | test `test_setVersionSetsAndEmits` |
| RR | `src/App.sol:155` | `'version = v' ==> 'revert()'` | test `test_setVersionSetsAndEmits` |
| RR | `src/App.sol:156` | `'emit VersionSet(v)' ==> 'revert()'` | test `test_setVersionSetsAndEmits` |
| ROR | `src/App.sol:170` | `'n == 0' ==> 'n <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:171` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:171` | `'for (uint256 i; i < n; ++i) { _requireChunk(chunks[i]); }' ==> 'for (uint128 i; i < n; ++i) { _requireChunk(chunks[i]); }'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:171` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:171` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/App.sol:175` | `'i < w' ==> 'i != w'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:175` | `'for (uint256 i; i < w; ++i) { _requireChunk(widgetChunks[i]); }' ==> 'for (uint128 i; i < w; ++i) { _requireChunk(widgetChunks[i]); }'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:175` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| CR | `src/App.sol:179` | `'emit AppLocked()' ==> '//emit AppLocked()'` | test `test_documentMutatorsEmitTheirCounts` |
| ROR | `src/App.sol:192` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:192` | `'for (uint256 i; i < n; ++i) { out = bytes.concat(out, SSTORE2.read(list[i])); }' ==> 'for (uint128 i; i < n; ++i) { out = bytes.concat(out, SSTORE2.…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:192` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:192` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| SBR | `src/App.sol:199` | `'uint256 n' ==> 'uint128 n'` | equivalent — `n` receives `extcodesize`, at most 24,576 |
| ROR | `src/App.sol:207` | `'n == 0' ==> 'n <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:208` | `'first[0] != 0x00' ==> 'first[0] > 0x00'` | equivalent — a `bytes1` compares as an unsigned byte, so `> 0x00` is `!= 0x00` |
