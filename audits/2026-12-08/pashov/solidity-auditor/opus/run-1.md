# Run 1 — solidity-auditor

<!--RUN pass=1 of=1 stamp=20261208-213922 sha=55a8f64 agents=12/12-->

Pass 1 of 1 · 2026-12-08 · `55a8f64` · 12/12 agents returned.

## Findings

<!--F key=drop|credit|unchecked-solvency conf=85 kind=FINDING agents=4-->

[85] **Credit pays into a swept drop, so older rows take the new funds**

`Drop.credit` · Confidence: 85

**Location:** `src/Drop.sol:292-298` (the bound check that replaces `_solvent`), with `src/Drop.sol:330` (`sweep` cap after the deadline) and `src/Drop.sol:421` (`_live` passes a drop that is not strict) · **Severity:** Medium

**Description**
After the owner sweeps a non-strict drop past its deadline, an operator can still `credit` it, and an older recipient who claims first takes the credited funds.

Trace: ETH drop, `strict = false`, deadline D. Row A = 10, so `unclaimed = 10`, balance = 10. At t > D the owner calls `sweep(owner, 10)`: cap = balance, so balance = 0 and `unclaimed` stays 10. The operator calls `credit{value: 10}(B, 10)`. `_live()` passes, and line 292 checks only the `uint128` bound, so `unclaimed = 20` and balance = 10. A calls `claim()` and gets 10. B calls `claim()` and gets `PayFailed`. `add` and `set` refuse the same state through `_solvent`; `credit` is the one write path that adds debt and reads no balance. The comment at line 297 ("Solvency holds by construction") is true only when the drop was solvent before the call. The owner can also sweep the new credit at once, because the post-deadline cap is the whole balance.

**Fix (Option A — validate)**:

```diff
-        if (uint256(unclaimed) + a > type(uint128).max) revert BadEntry();
+        // after _pull: the whole table must be covered, not only the new row
+        _solvent(uint256(unclaimed) + a);
```

**Fix (Option B — ban-path)**:

```diff
         if (frozen) revert TableFrozen();
         _live();
+        uint32 by = deadline;
+        if (by != 0 && block.timestamp > by) revert Expired();
```

<!--/F-->

<!--F key=drop|credit|fee-on-transfer-accounting conf=75 kind=FINDING agents=11-->

[75] **Credit records the requested amount, not the amount the drop receives**

`Drop.credit` · Confidence: 75

**Location:** `src/Drop.sol:282` (`_pull`) and `src/Drop.sol:295-298` (`allocated += a; unclaimed += a`) · **Severity:** Medium

**Description**
An operator credits a fee-on-transfer token or stETH, so `unclaimed` grows by more than the drop receives and the last recipient gets `PayFailed`.

Trace: 1% fee token, balance 1000, `unclaimed` 1000. `credit(B, 100)`: the drop receives 99, so balance = 1099 and `unclaimed` = 1100. B claims 100, balance = 999. A claims 1000 and gets `PayFailed` until someone covers the gap. stETH loses 1–2 wei per transfer, so every credit leaves the drop short. USDT has a fee switch that its issuer can turn on later, and `_push` names USDT as a supported token. `sweep` cap is then 0, so the owner cannot use the surplus to fill the gap; only a new seed can.

**Fix**

```diff
-            if (!_pull(asset, amount)) revert Underfunded(amount);
+            uint256 before = _balance();
+            if (!_pull(asset, amount)) revert Underfunded(amount);
+            if (_balance() - before != amount) revert Underfunded(amount - (_balance() - before));
```

<!--/F-->

<!--F key=drop|credit|missing-code-check conf=75 kind=FINDING agents=3-->

[75] **Credit books a debt on a token address with no code**

`Drop.credit` · Confidence: 75

**Location:** `src/Drop.sol:148-163` (`init` takes any `token_`) and `src/Drop.sol:282` (`_pull` in `credit`) · **Severity:** Low

**Description**
An operator can credit any amount for no payment when `token` has no code, because the call succeeds with empty data and `credit` reads no balance.

Trace: the factory promises one drop address on every chain, but a token address is not the same on every chain, so a drop can name a token that is not deployed on this chain. `_pull` gets `(true, "")` and returns true. `credit` adds `X` to the row and to `unclaimed`. `_balance` would revert on the empty reply, but `credit` never calls it. If a token is later deployed at that address, `add` must cover the phantom `X` (`_solvent(unclaimed + sum)`), so the owner pays for it and the credited row claims real tokens. Gate 3: only an operator (owner-set) can trigger this, so it was demoted and then promoted on agreement between three agents.

**Fix**

```diff
         if (strict_ && deadline_ == 0) revert BadEntry();
+        if (token_ != address(0) && token_.code.length == 0) revert BadEntry();
```

<!--/F-->

<!--F key=drop|-pull|codeless-token-success conf=75 kind=FINDING agents=4-->

[75] **Token calls count an empty reply from a codeless address as success**

`Drop._pull` · Confidence: 75

**Location:** `src/Drop.sol:468-472` (`_pull`) and `src/Drop.sol:457-465` (`_push`, reached from `_claim` at `src/Drop.sol:412`) · **Severity:** Low

**Description**
`_pull` and `_push` accept `ok` with empty data, which an address with no code also returns, so `claim` marks a row paid and sends nothing.

The comment on `_balance` (line 443) relies on a codeless token failing, but only `_balance` fails; `_pull` and `_push` do not check `asset.code.length`. Before the token exists on this chain, a credited recipient who calls `claim()` gets `claimed = allocated`, a `Claimed` event and no tokens, and decision 1 makes that row final.

**Fix**

```diff
     function _pull(address asset, uint256 amount) private returns (bool) {
+        if (asset.code.length == 0) return false;
         (bool ok, bytes memory data) =
```

<!--/F-->

## Leads

<!--F key=drop|receive|stipend-out-of-gas kind=LEAD agents=4-->

- **A clone cannot receive ETH under a 2,300-gas stipend** — `Drop.receive` — Code smells: the comment at `src/Drop.sol:169` says `receive` must run under the `transfer` stipend; a cold DELEGATECALL from the PUSH0 proxy costs 2,600 gas, and the cold SLOAD of `token` plus LOG2 add about 3,500 more. — A contract that seeds an ETH drop with `transfer` or `send` always reverts. No funds are lost, because the sender's call reverts, so this stays a lead. Severity: Informational.

<!--/F-->

<!--F key=drop|-balance|rebasing-balance-insolvency kind=LEAD agents=1-->

- **A token whose balance falls leaves the table unfunded** — `Drop._balance` — Code smells: solvency is checked only in `add` and `set` (`src/Drop.sol:434-441`) against a live `balanceOf`; a negative rebase or a slashing token lowers the balance below `unclaimed` with no call to the drop. — The last recipients then get `PayFailed`. We did not confirm that a deployment uses such a token. Severity: Low.

<!--/F-->

<!--F key=drop|claim|rebasing-balance-insolvency kind=LEAD agents=1-->

- **Claim does not see a balance that fell after listing** — `Drop.claim` — Code smells: `unclaimed` is a stored total and `_claim` (`src/Drop.sol:397-414`) never compares it with the balance. — With a token whose balance shrinks, the recipients who claim last get `PayFailed`. We found no token in scope that the code relies on. Severity: Low.

<!--/F-->

<!--F key=drop|revoke|batch-revert-frontrun kind=LEAD agents=1-->

- **A recipient can make a revoke batch revert by claiming first** — `Drop.revoke` — Code smells: `revoke` reverts the whole batch on one row with `due == 0` (`src/Drop.sol:236`). — A listed recipient who claims before the owner's batch is mined makes the whole `revoke` call revert. The recipient gets only their own entry, so the effect is delay. Severity: Informational.

<!--/F-->

<!--F key=drop|add|credit-frontrun-blocks-add kind=LEAD agents=1-->

- **An operator can make an add batch revert with a 1-wei credit** — `Drop.add` — Code smells: `credit` lists a new address (`src/Drop.sol:285-288`) and `add` reverts the whole batch on `AlreadyListed` (`src/Drop.sol:187`). — An operator who credits 1 wei to one address in a pending `add` batch makes that batch revert. We could not check whether payers can make the out-of-scope Runner operator do this. Severity: Informational.

<!--/F-->

<!--F key=drop|sweep|post-deadline-sweep-strands-claims kind=LEAD agents=2-->

- **Sweep after the deadline leaves open claims unpaid** — `Drop.sweep` — Code smells: on a non-strict drop, claims stay open after the deadline but `sweep` takes the whole balance (`src/Drop.sol:330`) and is not gated by `frozen`. — The owner takes the whole balance, so open claims revert `PayFailed`, also on a frozen drop. The code documents this as intended (decision 3), so it is not a finding. Severity: Informational.

<!--/F-->

<!--F key=drop|set|revoked-marker-cleared kind=LEAD agents=1-->

- **A 1-wei credit clears the revoke marker on a row** — `Drop.set` — Code smells: `set` (`src/Drop.sol:219`) and `credit` (`src/Drop.sol:296`) clear `revokedAt` even when the row then has almost nothing to claim. — An operator can hide the owner's revoke from the page with a 1-wei credit. No funds move, so the effect is on the display only. Severity: Informational.

<!--/F-->
