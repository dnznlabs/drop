# Run 1 — solidity-auditor

<!--RUN pass=1 of=1 stamp=20261209-023555 sha=4251377 agents=1/12-->

Pass 1 of 1 · 2026-12-09 · `4251377` · manual fallback review completed — the runtime could not launch the required 12-agent parallel phase.

## Findings

_None._

## Leads

<!--F key=drop|credit|short-delivery-uses-surplus kind=LEAD agents=1-->

- **A short token delivery consumes the old surplus** — `Drop.credit` — Code smells: `src/Drop.sol:282-288`, no per-call balance-delta check, total balance masks a short transfer — An operator can supply less than `amount` and use old surplus for a full allocation. Only an owner-approved role can trigger this path.

<!--/F-->

<!--F key=drop|claim|net-receipt-not-verified kind=LEAD agents=1-->

- **A token fee cuts a recipient's final payment** — `Drop._claim` — Code smells: `src/Drop.sol:411-412`, transfer success replaces a recipient balance-delta check, the row closes for the gross amount — A fee-charging token can deliver 90 from a 100-token claim, while `_claim` records all 100 as paid and leaves no remainder.

<!--/F-->

<!--F key=drop|freeze|blacklist-traps-frozen-allocation kind=LEAD agents=1-->

- **A blacklist can trap a frozen allocation** — `Drop.freeze` — Code smells: `src/Drop.sol:311-313`, irreversible table freeze, deadline can be zero, failed token transfer leaves `unclaimed` unchanged — A blacklist after `freeze` traps the allocation because claims fail and the owner cannot revoke or sweep it without a deadline.

<!--/F-->
