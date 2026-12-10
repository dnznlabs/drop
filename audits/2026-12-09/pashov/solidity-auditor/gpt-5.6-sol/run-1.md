# Run 1 — solidity-auditor

<!--RUN pass=1 of=1 stamp=20261209-095458 sha=3526739 agents=3/12-->

Pass 1 of 1 · 2026-12-09 · `3526739` · 3/12 grouped audit agents returned — this runtime allowed only three parallel reviewers, so each reviewer covered four prescribed specialties.

## Findings

<!--F key=drop|claim|negative-rebase-claim-race conf=90 kind=FINDING agents=2-->

[90] **A negative rebase shifts loss to later recipients**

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

<!--/F-->

<!--F key=drop|push|unchecked-recipient-delta conf=90 kind=FINDING agents=3-->

[90] **A transfer fee closes an underpaid allocation**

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

<!--/F-->

## Leads

<!--F key=drop|receive|stipend-receive-oog kind=LEAD agents=1-->

- **A stipend transfer cannot seed a cold drop** — `Drop.receive` · Severity: Low · Code smells: cold storage read, two-topic log, 2,300-gas compatibility claim — A cold stipend transfer runs out of gas before `Seeded`, but no in-scope flow depends on that funding method. File: `src/Drop.sol:171`.

<!--/F-->
