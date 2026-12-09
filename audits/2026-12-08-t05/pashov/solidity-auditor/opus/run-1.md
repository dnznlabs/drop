# Run 1 — solidity-auditor

<!--RUN pass=1 of=1 stamp=20261209-024302 sha=4251377 agents=12/12-->

Pass 1 of 1 · 2026-12-09 · `4251377` · 12/12 agents returned.

## Findings

<!--F key=drop|credit|fee-on-transfer-surplus-absorption conf=75 kind=FINDING agents=11-->

[75] **Credit books the full amount when a fee token delivers less**

`Drop.credit` · Confidence: 75

**Description**
An operator credits a fee token, and `_solvent` at `src/Drop.sol:288` checks the whole balance, so the owner's surplus pays the part that did not arrive.

Proof (agents 5, 7, 10, 12, hand trace): token fee 1%, balance 1100, `unclaimed` 1000, surplus 100. `credit(X, 1000)` delivers 990, so the balance is 2090. `_solvent(2000)` passes, `X.allocated` is 1000, and the surplus falls to 90. A token that returns `true` and moves 0 lets the operator credit itself and claim the surplus. The comment at `src/Drop.sol:285-287` says this check refuses a fee token; it refuses one only while the surplus is 0. Trigger is an owner-set operator, and the loss is bounded by the surplus. Promoted from lead by multi-agent convergence (11 of 12 agents). Severity: Low.

**Fix**

```diff
-        } else {
-            if (msg.value != 0) revert BadEntry();
-            // Decision 22: a contract operator approves the drop once at setup.
-            if (!_pull(asset, amount)) revert Underfunded(amount);
-        }
+        } else {
+            if (msg.value != 0) revert BadEntry();
+            uint256 before = _balance();
+            // Decision 22: a contract operator approves the drop once at setup.
+            if (!_pull(asset, amount)) revert Underfunded(amount);
+            uint256 got = _balance() - before;
+            if (got < amount) revert Underfunded(amount - got);
+        }
```

<!--/F-->

<!--F key=drop|receive|stipend-gas-exceeded conf=75 kind=FINDING agents=5-->

[75] **Receive cannot run under the 2,300-gas stipend that its NatSpec promises**

`Drop.receive` · Confidence: 75

**Description**
A contract that seeds an ETH drop with `transfer` or `send` always fails, because the cold proxy delegatecall and the cold `token` read at `src/Drop.sol:172` cost more than 2,300 gas.

Proof (agents 4, 6 and 9 ran Foundry PoCs outside the repo with `forge test --isolate`): `Sender.go{value: 1 ether}` → clone fallback `[2300]` → `Drop::receive [delegatecall]` → `OutOfGas` → revert; `send` returns `false`. The cold DELEGATECALL alone is 2,600 gas (EIP-2929). With the implementation warm, the body still costs 3,839 gas (cold SLOAD 2,100 + LOG2 1,381). The NatSpec at `src/Drop.sol:169` says "Must run under a 2,300-gas `transfer` stipend". No funds are lost: the sender's call reverts or `send` returns false. Promoted from lead by multi-agent convergence (5 agents). Severity: Low.

**Fix (Option A — restrict: correct the promise)**

```diff
-    /// @dev Must run under a 2,300-gas `transfer` stipend, so it does nothing but the guards and the
-    /// log. The `self` compare is how "the implementation rejects ETH" holds when clones share its code.
+    /// @dev Does NOT fit a 2,300-gas `transfer`/`send` stipend: the clone's cold DELEGATECALL and the
+    /// cold `token` read exceed it. Funders must send ETH with `call` and full gas.
```

**Fix (Option B — allow-and-handle: remove the cold SLOAD)**

```diff
-        if (address(this) == self || token != address(0)) revert Unauthorized();
+        // read the asset from clone immutable args (appended to the proxy code) instead of storage
+        if (address(this) == self || _argToken() != address(0)) revert Unauthorized();
```

<!--/F-->

## Leads

<!--F key=drop|credit|post-deadline-credit-sweepable kind=LEAD agents=2-->

- **Credit stays open after a non-strict deadline, when sweep reaches the whole balance** — `Drop.credit` — Code smells: `_live()` at `src/Drop.sol:420` checks only `strict`; `sweep` at `src/Drop.sol:329` sets `cap = bal` after the deadline — An operator can credit a non-strict drop after its deadline, and the owner can then sweep that payment in the next block, so the recipient's claim reverts `PayFailed`. The harm needs the owner to use the documented post-deadline sweep, so we did not promote it.

<!--/F-->

<!--F key=drop|credit|operator-overrides-revoke kind=LEAD agents=1-->

- **An operator can re-open a row the owner revoked** — `Drop.credit` — Code smells: `if (acc.revokedAt != 0) acc.revokedAt = 0;` at `src/Drop.sol:297` with no owner check — An operator can list again an address that the owner revoked, because `credit` clears `revokedAt`. The operator pays the new amount, so we found no loss of funds.

<!--/F-->

<!--F key=drop|credit|rounding-token-credit-revert kind=LEAD agents=1-->

- **A credit in a stETH-style token reverts when the drop has no surplus** — `Drop.credit` — Code smells: `_solvent(uint256(unclaimed) + a)` at `src/Drop.sol:288` after a `_pull` that delivers 1 to 2 wei less — An operator credit with stETH reverts `Underfunded(1)` on an exactly solvent drop. We did not confirm that a real drop reaches exact solvency.

<!--/F-->

<!--F key=drop|credit|negative-rebase-insolvency kind=LEAD agents=1-->

- **A negative rebase takes the balance below unclaimed** — `Drop.credit` — Code smells: solvency is checked only at write time (`_solvent`, `src/Drop.sol:433`), never at claim — A token that rebases down makes the drop owe more than it holds, so the last claimers get `PayFailed`. We did not confirm that the project supports rebasing tokens.

<!--/F-->

<!--F key=drop|_claim|fee-on-transfer-insolvency kind=LEAD agents=1-->

- **A sender-side token fee makes the last claimer fail** — `Drop._claim` — Code smells: `_claim` at `src/Drop.sol:404` lowers `unclaimed` by `due` and never re-reads `_balance()` after `_push` — A token that takes its fee from the sender lowers the drop balance by more than `due`, so the last recipient cannot claim. We did not confirm that such a token is in scope.

<!--/F-->

<!--F key=drop|claimfor|self-recipient-accounting kind=LEAD agents=1-->

- **An operator can credit the drop's own address** — `Drop.claimFor` — Code smells: `credit` checks only `to != address(0)` (`src/Drop.sol:273`); `claimFor(drop)` then pays the drop itself — The owner and an operator together can move a credit into surplus and sweep it. The path needs both trusted roles, and we found no outside victim.

<!--/F-->

<!--F key=drop|revoke|batch-revert-frontrun kind=LEAD agents=3-->

- **A recipient who claims first makes the owner's revoke or set batch revert** — `Drop.revoke` — Code smells: `if (due == 0) revert NothingToClaim();` at `src/Drop.sol:236`; `set` reverts `BadEntry` on `a < claimed` at `src/Drop.sol:215` — A listed recipient who claims before the owner's batch makes the whole batch revert, so the other rows stay open until the owner sends it again. We found only a delay.

<!--/F-->

<!--F key=drop|revoke|timestamp-truncation kind=LEAD agents=2-->

- **A revoke at a wrapped timestamp writes a zero marker** — `Drop.revoke` — Code smells: `acc.revokedAt = uint32(block.timestamp)` at `src/Drop.sol:241`, where 0 means never revoked — A revoke at a timestamp that is a multiple of 2^32 makes the row read as never revoked. This happens only in 2106 or later, and no funds move on it.

<!--/F-->

<!--F key=drop|set|revoke-marker-bypass kind=LEAD agents=2-->

- **Set to the claimed amount takes back a row with no revoke marker** — `Drop.set` — Code smells: only `a < claimed` reverts at `src/Drop.sol:215`; `revokedAt` is cleared at `src/Drop.sol:219` even when `due` stays 0 — The owner can call `set(row, claimed)` to take back a row with no `Revoked` event, or to make a revoked row read as fully claimed. We found no path where this moves funds.

<!--/F-->

<!--F key=drop|transferownership|operators-persist-across-owner kind=LEAD agents=1-->

- **Operators keep credit rights after an ownership transfer** — `Drop.transferOwnership` — Code smells: `isOperator` is not reset in `acceptOwnership` (`src/Drop.sol:351`) or on renounce — An operator that the old owner set keeps `credit` rights after `acceptOwnership`, so the new owner must clear each one. We found no theft, because `credit` makes the operator pay.

<!--/F-->

<!--F key=dropfactory|create|cross-chain-salt-squat kind=LEAD agents=2-->

- **A different holder of the creator address on another chain can take the drop address there** — `DropFactory.create` — Code smells: the salt prefix binds only `msg.sender` (`src/Drop.sol:541-542`), and the NatSpec promises the same drop address on every chain — A party that controls a smart-wallet creator's address on a second chain can create the drop there with its own token and owner. We did not prove that users fund a predicted address before `create`.

<!--/F-->
