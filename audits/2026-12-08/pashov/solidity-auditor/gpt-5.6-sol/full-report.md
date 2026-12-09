# 🔐 Security Review — drop-8dd1aaa29d61

> **Orchestration limitation:** This harness permits four concurrent agents including the orchestrator, so the twelve specialty reviews ran in four batches of three instead of one parallel batch of twelve.

---

## Scope

|  |  |
| --- | --- |
| **Mode** | filename |
| **Files reviewed** | `src/Drop.sol` · `src/App.sol` · `scripts/forge/Deploy.s.sol`<br>`scripts/forge/DeployApp.s.sol` |
| **Confidence threshold (1-100)** | 75 |

---

## Findings

[90] **1. [Medium] Token fees break claim accounting**

`Drop._claim (src/Drop.sol:404)` · Confidence: 90

**Description**
A taxed token pays a recipient less than `due` or takes extra pooled tokens, while `_claim` records the full payment.

**Fix (Option A — validate both balance changes)**

```diff
+ address asset = token;
+ uint256 poolBefore = _balance();
+ uint256 recipientBefore = asset == address(0) ? 0 : _tokenBalance(asset, to);
  if (!_push(to, due)) revert PayFailed();
+ if (
+     asset != address(0)
+         && (poolBefore - _balance() != due || _tokenBalance(asset, to) - recipientBefore != due)
+ ) revert PayFailed();
```

**Fix (Option B — restrict supported tokens)**

```diff
  function init(address token_, address owner_, string calldata name_, uint32 deadline_, bool strict_)
      external
      payable
  {
+     if (token_ != address(0) && !supportedStandardToken[token_]) revert BadEntry();
```

---

[75] **2. [Medium] A negative rebase makes recipients race**

`Drop._claim (src/Drop.sol:397)` · Confidence: 75

**Description**
A negative rebase reduces the pooled balance, so the first recipient gets paid and a later recipient gets nothing.

**Fix (Option A — restrict supported tokens)**

```diff
  function init(address token_, address owner_, string calldata name_, uint32 deadline_, bool strict_)
      external
      payable
  {
+     if (token_ != address(0) && !supportedNonRebasingToken[token_]) revert BadEntry();
```

**Fix (Option B — store proportional rights)**

```diff
- mapping(address => Account) private _accounts;
+ mapping(address => ShareAccount) private _accounts;
+ uint256 private totalShares;
```

---

[75] **3. [Medium] Credit trusts the requested token amount**

`Drop.credit (src/Drop.sol:282)` · Confidence: 75

**Description**
A taxed token gives the drop less than `amount`, so a later claimant spends tokens reserved for another recipient.

**Fix (Option A — reject a short transfer)**

```diff
+ uint256 balanceBefore = _balance();
  if (!_pull(asset, amount)) revert Underfunded(amount);
+ if (_balance() - balanceBefore != amount) revert BadEntry();
```

**Fix (Option B — credit the received amount)**

```diff
+ uint256 balanceBefore = _balance();
  if (!_pull(asset, amount)) revert Underfunded(amount);
+ a = _amount(_balance() - balanceBefore);
```

---

[75] **4. [Medium] A taxed sweep consumes recipient reserves**

`Drop.sweep (src/Drop.sol:323)` · Confidence: 75

**Description**
A sender-fee token takes reserved funds when the owner makes a valid sweep, so later recipients cannot collect their full allocations.

**Fix (Option A — validate the debit)**

```diff
  if (amount > cap) revert Underfunded(amount - cap);
+ uint256 balanceBefore = bal;
  if (!_push(to, amount)) revert PayFailed();
+ if (by == 0 || block.timestamp <= by) {
+     if (balanceBefore - _balance() != amount) revert PayFailed();
+ }
```

**Fix (Option B — restrict supported tokens)**

```diff
  function init(address token_, address owner_, string calldata name_, uint32 deadline_, bool strict_)
      external
      payable
  {
+     if (token_ != address(0) && !supportedStandardToken[token_]) revert BadEntry();
```

---

Findings List

| # | Confidence | Title |
|---|---|---|
| 1 | [90] | [Medium] Token fees break claim accounting |
| 2 | [75] | [Medium] A negative rebase makes recipients race |
| 3 | [75] | [Medium] Credit trusts the requested token amount |
| 4 | [75] | [Medium] A taxed sweep consumes recipient reserves |

---

## Leads

_Vulnerability trails with concrete code smells where the full exploit path could not be completed in one analysis pass. These are not false positives — they are high-signal leads for manual review. Not scored._

- **Codeless token calls can close claims** — `Drop._push (src/Drop.sol:463)` — Code smells: a call to an address without code succeeds with empty data, and `_push` treats it as payment. An EIP-7702 token can lose its delegated code, but we did not complete a live token exploit.
- **A rebase can invalidate the solvency check** — `Drop._solvent (src/Drop.sol:434)` — Code smells: the contract checks `balance >= unclaimed` only when allocations change. A negative rebase can break the check later, but we did not prove who controls the rebase.

---

> ⚠️ This review was performed by an AI assistant. AI analysis can never verify the complete absence of vulnerabilities and no guarantee of security is given. Team security reviews, bug bounty programs, and on-chain monitoring are strongly recommended. For a consultation regarding your projects' security, visit [https://www.pashov.com](https://www.pashov.com)
