# Run 1 — solidity-auditor

<!--RUN pass=1 of=1 stamp=20261209-100309 sha=3526739 agents=12/12-->

Pass 1 of 1 · 2026-12-09 · `3526739` · 12/12 agents returned. Agents ran on the orchestrator's model (Opus); this runtime has no `AskUserQuestion`, so the model question was skipped, and the upstream version check was skipped as the leg prompt requires. Completeness: 10 unique (Contract, function) in raw, 10 covered in final.

## Findings

<!--F key=drop|receive|stipend-gas-exceeded conf=75 kind=FINDING agents=5-->

[75] **`receive` cannot run on the 2,300-gas stipend that its NatSpec promises**

`Drop.receive` · Confidence: 75

**Location:** `src/Drop.sol:169-174` (NatSpec at 169, guard at 172) · **Severity:** Low

**Description**
A contract that seeds an ETH drop with `transfer` or `send` always fails, because the clone's cold DELEGATECALL (2,600 gas) alone uses more than the 2,300-gas stipend.

Proof, from four independent scratch Foundry tests outside the repo (agents 5, 6, 8, 9; agent 7 the same): with the clone and the implementation cold, `payable(drop).transfer(1)` traces `fallback [2292] → Drop::receive [delegatecall] [2144] → OutOfGas`. The body alone (cold SLOAD of `token`, 2,100, plus LOG2 `Seeded`, about 1,381) also exceeds 2,300. With warm accounts the same call passes. No funds are lost: `transfer` reverts the sender, and `send` returns `false` to it.

**Fix (Option A — correct the promise, agents 7, 8, 9)**:

```diff
-    /// @dev Must run under a 2,300-gas `transfer` stipend, so it does nothing but the guards and the
-    /// log. The `self` compare is how "the implementation rejects ETH" holds when clones share its code.
+    /// @dev Does NOT fit a 2,300-gas `transfer`/`send` stipend: the clone's cold DELEGATECALL (2,600)
+    /// and the cold `token` read (2,100) exceed it. Seed with a full-gas `call`, or warm the
+    /// implementation and the `token` slot with an EIP-2930 access list.
+    /// The `self` compare is how "the implementation rejects ETH" holds when clones share its code.
```

**Fix (Option B — remove the cold storage read, agents 5, 6)**: take `token` out of `receive` (for example an ETH-only implementation). This alone does not clear the 2,600-gas cold DELEGATECALL of the PUSH0 proxy, so Option A is still needed.

<!--/F-->

<!--F key=drop|credit|post-deadline-credit-sweepable conf=75 kind=FINDING agents=3-->

[75] **The owner sweeps a credit that an operator pays after a non-strict deadline**

`Drop.credit` · Confidence: 75

**Location:** `src/Drop.sol:264-307` (`_live()` at 270, F2 guard at 295) against `src/Drop.sol:336` (`sweep` cap) · **Severity:** Low

**Description**
In a non-strict drop, `credit` stays open after the deadline, so the owner's next `sweep` takes the operator's payment and the credited recipient gets `PayFailed`.

Trace (agent 11, confirmed by agents 1 and 9): `deadline = T`, `strict = false`, at `T+1` bal = unclaimed = 10. The operator calls `credit{value: 5}(alice, 5)`: `_live()` passes because `strict` is false, and `_solvent(15)` passes with bal = 15. The owner calls `sweep(owner, 15)`: `block.timestamp > deadline`, so `cap = bal = 15`. Alice's `claim` then pays from an empty balance and reverts `PayFailed`. The F2 guard (295) refuses a credit only after a sweep has already happened, never before one. The trigger is the owner, a trusted role, and the full post-deadline sweep is documented (decision 3). The defect is that the paying operator gets no refusal, unlike the strict drop and unlike the swept drop. Four agents raised it (agent 5 at `Drop.sweep`, listed separately under Leads), so the convergence rule promoted it.

**Fix**

```diff
         _live();
+        // A non-strict drop is sweepable in full after its deadline, so refuse funds it would not keep.
+        // forge-lint: disable-next-line(block-timestamp)
+        if (deadline != 0 && block.timestamp > deadline) revert Expired();
```

<!--/F-->

<!--F key=drop|_claim|balance-drift-insolvency conf=75 kind=FINDING agents=5-->

[75] **A token balance that falls by itself makes the last claims fail**

`Drop._claim` · Confidence: 75

**Location:** `src/Drop.sol:403-420` (push at 418); the solvency check runs only in `_solvent`, `src/Drop.sol:440-447` · **Severity:** Low

**Description**
A token that rebases down or charges the sender a fee lowers the drop balance below `unclaimed`, so the recipients who claim last get `PayFailed`.

`_solvent` checks `balance >= unclaimed` only when `add`, `set` or `credit` writes a row. `credit` measures what arrives (F1), but `_claim` and `sweep` assume that `_push(to, due)` lowers the balance by exactly `due`. Example (agent 10): unclaimed = bal = 100, ten rows of 10, and each transfer costs the drop 10.1. After nine claims bal = 9.1 and unclaimed = 10, so the tenth claim reverts. A negative rebase (for example stETH after a slashing) gives the same result without any claim. The early claimers are paid in full and the last claimers absorb the whole shortfall. The token is chosen by the creator, and no agent confirmed a listed token with this behaviour. Five agents raised it (1, 3, 4, 10, 12), so the convergence rule promoted it.

**Fix**

```diff
 /// @title Drop
 /// @notice A pull-distribution primitive: one asset — ETH or one ERC-20 — and a table of recipients
+/// @dev Unsupported assets: tokens whose balance can fall without a transfer out (negative rebase)
+/// and tokens that take a fee from the sender on top of the amount. Solvency is checked only when a
+/// row is written, so such a token makes the last claims revert `PayFailed`.
```

<!--/F-->

## Leads

<!--F key=drop|sweep|post-deadline-credit-sweep kind=LEAD agents=1-->

- **The owner can sweep tokens an operator credited after a non-strict deadline** — `Drop.sweep` — `src/Drop.sol:326-341` (cap = bal at 336) · Severity: Low — Code smells: `credit` accepts operator funds after a non-strict deadline while the balance covers `unclaimed`; after the deadline `sweep` sets `cap = bal`. — This is the `sweep` side of the `Drop.credit` finding. We did not confirm that the design forbids it, because operators are owner-set and trusted.

<!--/F-->

<!--F key=drop|revoke|operator-credit-reclaim kind=LEAD agents=2-->

- **The owner can revoke an operator-funded row and sweep the payment** — `Drop.revoke` — `src/Drop.sol:227-247` (`acc.allocated = acc.claimed` at 238) · Severity: Low — Code smells: `credit` books operator money into a row; `revoke` sets `allocated = claimed` on it, so the payment becomes surplus; `sweep` sends surplus to any address the owner chooses; nothing records which part of the balance an operator paid. — The owner can take an operator's credited payment before the deadline. The gate rejects owner-only harm, and we did not confirm that operators are outside the owner's trust.

<!--/F-->

<!--F key=drop|set|operator-funds-owner-sweepable kind=LEAD agents=1-->

- **The owner can lower an operator-funded row with `set` and sweep the difference** — `Drop.set` — `src/Drop.sol:202-224` · Severity: Low — Code smells: `set` lowers any row to as low as `claimed`, also a row that `credit` funded; trace: operator `credit(alice, 100e18)`, owner `set([alice],[1])`, owner `sweep(owner, 100e18 - 1)` passes because `cap = bal - owed`. — The same class as the `Drop.revoke` lead, by `set`. We did not confirm that operators are untrusted under decision 23.

<!--/F-->

<!--F key=drop|credit|operator-credit-reclaim kind=LEAD agents=1-->

- **Operator payments carry no protection against owner revoke and sweep** — `Drop.credit` — `src/Drop.sol:297-306` · Severity: Low — Code smells: `credit` adds the operator's funds to a row and keeps no record of who paid; `revoke(to)` or `set(to, claimed)` turns them into surplus for `sweep`. — The owner can take funds an operator credited to a recipient. We did not confirm that operators are outside the owner's trust.

<!--/F-->

<!--F key=drop|credit|operator-overrides-revoke kind=LEAD agents=1-->

- **An operator can re-open a row that the owner revoked** — `Drop.credit` — `src/Drop.sol:304` · Severity: Low — Code smells: `credit` clears `revokedAt` (`if (acc.revokedAt != 0) acc.revokedAt = 0;`) and adds to the revoked row with no owner check; `revoke` is `onlyOwner`. — A revoked recipient can claim again after any operator credits them. We did not find a case where the operator gains value, because the operator pays the full amount.

<!--/F-->

<!--F key=drop|credit|operator-blocks-add kind=LEAD agents=1-->

- **An operator can make the owner's `add` batch revert** — `Drop.credit` — `src/Drop.sol:297-300` against `src/Drop.sol:187` · Severity: Low — Code smells: `credit` lists a new `to` with no owner approval; `add` reverts the whole batch with `AlreadyListed` when any row is listed. — An operator that credits 1 wei to an address in a pending `add` batch makes the whole batch revert. We did not confirm that an operator is untrusted, because the owner chooses every operator.

<!--/F-->

<!--F key=drop|credit|rebasing-token-rounding kind=LEAD agents=1-->

- **A stETH credit can fail by 1 wei** — `Drop.credit` — `src/Drop.sol:284-290` · Severity: Low — Code smells: `credit` requires `got >= amount` from the measured balance; stETH-like share tokens can deliver 1 to 2 wei less than `amount`. — An operator credit in stETH can revert `Underfunded(1)`. We did not test against a real stETH contract.

<!--/F-->

<!--F key=drop|_push|silent-transfer-failure kind=LEAD agents=1-->

- **A token that fails with an empty answer closes the row with no payment** — `Drop._push` — `src/Drop.sol:463-471`, `_moved` at `src/Drop.sol:482-486` · Severity: Low — Code smells: `_moved` treats an empty answer from a token with code as success; `_claim` writes `claimed = allocated` before the push and checks no balance after a post-deadline sweep. — If the token returns nothing and does not revert when its balance is too low, a recipient who claims after a sweep loses the row and gets nothing. We did not identify such a token.

<!--/F-->

<!--F key=drop|claim|evm-opcode-chain-dependency kind=LEAD agents=1-->

- **Every value exit depends on EIP-1153 transient storage** — `Drop.claim` — `src/Drop.sol:116` (`bool private transient locked`), `src/Drop.sol:128-133` · Severity: Low — Code smells: `nonReentrant` uses TLOAD/TSTORE on `claim`, `claimFor`, `credit` and `sweep`; `add`, `set` and `receive` do not; the factory promises the same address on every chain. — On a chain without Cancun, a drop could accept seeds and rows while every `claim` and `sweep` reverts. We did not check which target chains lack Cancun, or whether the PUSH0 clone deploy already fails there.

<!--/F-->

<!--F key=drop|revoke|timestamp-truncation-sentinel kind=LEAD agents=1-->

- **A revoke at timestamp 2^32 writes the "never revoked" marker** — `Drop.revoke` — `src/Drop.sol:241` · Severity: Low — Code smells: `acc.revokedAt = uint32(block.timestamp)` uses 0 to mean "never revoked"; at `block.timestamp == 2^32` (2106-02-07) the cast gives 0. — The dapp then shows the revoked row as live. No funds move, because `revoke` already set `allocated = claimed`.

<!--/F-->

<!--F key=drop|transferownership|event-state-mismatch kind=LEAD agents=1-->

- **A cancelled transfer emits the event of a started transfer** — `Drop.transferOwnership` — `src/Drop.sol:353-354` · Severity: Low — Code smells: `transferOwnership(owner)` sets `pendingOwner = address(0)` but emits `OwnershipTransferStarted(from, from)`. — An indexer that reads the event shows the owner as the pending owner after a cancel. We did not find a consumer that acts on this value.

<!--/F-->

<!--F key=drop|transferownership|renounce-locks-strict-funds kind=LEAD agents=1-->

- **Renouncing a strict drop leaves its unclaimed balance with no exit** — `Drop.transferOwnership` — `src/Drop.sol:347-351` against NatSpec at `src/Drop.sol:89-93` · Severity: Low — Code smells: `transferOwnership(address(0))` has no check on `strict`; after a strict deadline `claim`/`claimFor`/`credit` revert `Expired` and `sweep` reverts `NotOwner`. — The NatSpec says an expired strict drop "is recoverable by `sweep`", but after a renounce the unclaimed balance stays in the drop forever. Only the owner's own choice causes it.

<!--/F-->

<!--F key=dropfactory|create|cross-chain-address-squat kind=LEAD agents=1-->

- **The holder of a contract-wallet address on another chain can claim the same drop address** — `DropFactory.create` — `src/Drop.sol:548-549` · Severity: Low — Code smells: the salt prefix binds the address to `msg.sender` only; the address omits `owner_` and `token_`; a smart-contract wallet address can have a different controller on another chain. — Whoever controls the creator's contract-wallet address on a second chain can create that drop address there with their own owner and token. We did not confirm that a contract wallet creates drops, because the docs name an EOA.

<!--/F-->

<!--F key=dropfactory|create|prefunded-address-asset-mismatch kind=LEAD agents=2-->

- **Funds sent to a predicted address in the wrong asset have no exit** — `DropFactory.create` — `src/Drop.sol:540-570`, `predict` at `src/Drop.sol:575-586` · Severity: Low — Code smells: `predict(salt)` does not depend on the token; ETH sent before a token-drop `create`, or tokens sent before an ETH-drop `create`, stay in the drop because `receive`, `_balance` and `sweep` see only the chosen asset. — The NatSpec documents this, and only the sender loses.

<!--/F-->
