> **Coverage limitation:** The skill requires 12 simultaneous agents, but this runtime exposed only three parallel reviewer slots. Each reviewer covered four prescribed specialties, and the orchestrator independently reviewed and gated the full scope.

# 🔐 Security Review — drop-close-09a654cfdb06

---

## Scope

|  |  |
| --- | --- |
| **Mode** | filename |
| **Files reviewed** | `src/Drop.sol` · `src/App.sol` · `scripts/forge/Deploy.s.sol`<br>`scripts/forge/DeployApp.s.sol` |
| **Confidence threshold (1-100)** | 75 |

---

## Findings

[90] **1. A negative rebase shifts loss to later recipients**

`Drop._claim` · Confidence: 90

**Severity**
Medium

**Location**
`src/Drop.sol:403` and `src/Drop.sol:418`

**Description**
A recipient can claim first after a negative rebase, so later recipients lose their allocations when the token balance becomes too small.

**Fix**

```diff
 function _claim(address to) private {
     _live();
+    uint256 bal = _balance();
+    if (bal < unclaimed) revert Underfunded(unclaimed - bal);
     Account storage acc = _accounts[to];
```

---

[90] **2. A transfer fee closes an underpaid allocation**

`Drop._push` · Confidence: 90

**Severity**
Medium

**Location**
`src/Drop.sol:463`, `src/Drop.sol:469`, and `src/Drop.sol:482`

**Description**
A fee token can pay less than `due` or debit extra funds, so one claim closes while a claimant or later recipient loses tokens.

**Fix**

```diff
 function _push(address to, uint256 amount) private returns (bool) {
     address asset = token;
     if (asset == address(0)) {
         (bool sent,) = to.call{value: amount}("");
         return sent;
     }
+    uint256 senderBefore = _balance();
+    uint256 recipientBefore = _balanceOf(asset, to);
     (bool ok, bytes memory data) = asset.call(abi.encodeWithSelector(TRANSFER, to, amount));
-    return _moved(ok, data, asset);
+    if (!_moved(ok, data, asset)) return false;
+    return senderBefore - _balance() == amount && _balanceOf(asset, to) - recipientBefore == amount;
 }
```

---

Findings List

| # | Confidence | Title |
|---|---|---|
| 1 | [90] | A negative rebase shifts loss to later recipients |
| 2 | [90] | A transfer fee closes an underpaid allocation |

---

## Leads

_Vulnerability trails with concrete code smells where the full exploit path could not be completed in one analysis pass. These are not false positives — they are high-signal leads for manual review. Not scored._

- **A stipend transfer cannot seed a cold drop** — `Drop.receive` — A cold stipend transfer runs out of gas before `Seeded`, but no in-scope flow depends on that funding method. File: `src/Drop.sol:171`.

---

> ⚠️ This review was performed by an AI assistant. AI analysis can never verify the complete absence of vulnerabilities and no guarantee of security is given. Team security reviews, bug bounty programs, and on-chain monitoring are strongly recommended. For a consultation regarding your projects' security, visit [https://www.pashov.com](https://www.pashov.com)
