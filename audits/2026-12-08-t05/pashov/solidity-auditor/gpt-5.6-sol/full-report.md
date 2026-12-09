# 🔐 Security Review — drop-t05-787c39c7cfa2

> **Degraded orchestration:** This runtime provides four total agent slots, so it could not launch the skill's required 12-agent parallel phase. The primary reviewer completed the fallback review. The runtime also has no `forge` executable, so build and execution checks could not run.

---

## Scope

|  |  |
| --- | --- |
| **Mode** | filename |
| **Files reviewed** | `src/Drop.sol` · `src/App.sol` · `scripts/forge/Deploy.s.sol`<br>`scripts/forge/DeployApp.s.sol` |
| **Confidence threshold (1-100)** | 75 |

---

## Findings

_None — this scan raised no findings._

---

## Leads

_Vulnerability trails with concrete code smells where the full exploit path could not be completed in one analysis pass. These are not false positives — they are high-signal leads for manual review. Not scored._

- **A token fee cuts a recipient's final payment** — `Drop._claim` — Code smells: `src/Drop.sol:411-412`, transfer success replaces a recipient balance-delta check, the row closes for the gross amount — A fee-charging token can deliver 90 from a 100-token claim, while `_claim` records all 100 as paid and leaves no remainder.
- **A short token delivery consumes the old surplus** — `Drop.credit` — Code smells: `src/Drop.sol:282-288`, no per-call balance-delta check, total balance masks a short transfer — An operator can supply less than `amount` and use old surplus for a full allocation. Only an owner-approved role can trigger this path.
- **A blacklist can trap a frozen allocation** — `Drop.freeze` — Code smells: `src/Drop.sol:311-313`, irreversible table freeze, deadline can be zero, failed token transfer leaves `unclaimed` unchanged — A blacklist after `freeze` traps the allocation because claims fail and the owner cannot revoke or sweep it without a deadline.

---

> ⚠️ This review was performed by an AI assistant. AI analysis can never verify the complete absence of vulnerabilities and no guarantee of security is given. Team security reviews, bug bounty programs, and on-chain monitoring are strongly recommended. For a consultation regarding your projects' security, visit [https://www.pashov.com](https://www.pashov.com)
