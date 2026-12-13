# Audit — 2026-12-08

Two independent runs of `pashov/skills` `solidity-auditor`, reconciled. Nothing here is a fix; every
finding is carried on as reported.

## 1. Provenance

```
audit date        2026-12-08
code commit       55a8f646a6c47109bf5ca107ae5666f536868e4d  (dirty: no)
scope             src/Drop.sol
                  src/App.sol
                  scripts/forge/Deploy.s.sol
                  scripts/forge/DeployApp.s.sol
skill             https://github.com/pashov/skills @ f6c7f0de9cce16f6aa9c57aaac104f0dee90582e  · solidity-auditor VERSION 4 · upstream 4.1
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 907s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 295s wall
tokens            leg 1 117,670 · leg 2 1111568
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show ab4fd67:audits/2026-12-08/transcripts/leg-1-codex.log` and
                  `git show ab4fd67:audits/2026-12-08/transcripts/leg-2-claude.jsonl`
agents run        leg 1 12/12 · leg 2 12/12
known answer      sha256 bfae013b855907de2a4ac06d30de238bbb44cb1e48d8cc55cf06382028ffdeae
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
```

## 2. Findings

**Input read, before deduplication:** leg 1 (`gpt-5.6-sol`) — 4 findings + 2 leads = 6 items.
Leg 2 (`opus`) — 4 findings + 7 leads = 11 items. Leads are carried here because each one names a
function and a mechanism. Leg 1's report says "Medium" for every finding. Leg 2 gives a severity for
every finding and every lead. After deduplication there are **9 distinct issues**.

**Citations:** I opened every `file:line` both legs cited (leg 1: 404, 397, 282, 323, 463, 434;
leg 2: 148-163, 169, 187, 219, 236, 282, 285-288, 292-298, 330, 397-414, 412, 421, 434-441, 443,
457-465, 468-472, all in `src/Drop.sol`, which has 578 lines). **Every citation checked out.** Each
line holds the code or comment the leg attributes to it. Two loose fits, which I did not count as
mismatches: leg 1's `_claim (404)` points at `acc.claimed = acc.allocated;`, which is the
bookkeeping write the finding is about, while the payment itself is at 412. Leg 2's `init`
range 148-163 stops at `strict = strict_;`, and the function ends at 167. Because nothing was
mis-cited, this document has no "Cited and actual" table.

KA-n refers to entry n of the known answer's `Still in the code` list (§ 4).

---

### F1. Credit books the requested amount, not the amount that arrived (fee-on-transfer) — Medium

`src/Drop.sol:282` (`credit` → `_pull`), `:292-298` (`allocated += a; unclaimed += a`)

- **Found by:** both legs (leg 1 #3, leg 2 #2).
- **Severities:** leg 1 Medium, leg 2 Medium. **Adopted: Medium.**
- **Precondition:** the drop's creator picked a token that takes a fee on transfer (or stETH's
  1–2 wei rounding, or USDT with its fee switch turned on later; these examples are leg 2's). After
  that, every ordinary operator `credit` leaves the drop short. Nobody has to attack anything and it
  costs nothing extra. Funds are not stolen. The recipients who claim last get `PayFailed` until
  someone re-seeds the drop.
- **What it is:** `credit` calls `_pull(asset, amount)` and then adds `a` to the row and to
  `unclaimed` without reading the balance. The comment "Solvency holds by construction" at 297 is
  only true for a token that delivers exactly `amount`. Leg 2's worked example: with a 1% fee,
  balance 1000 and `unclaimed` 1000, `credit(B, 100)` gives balance 1099 against `unclaimed` 1100.
- KA-1.

### F2. Credit into a drop that was swept after the deadline pays older rows first — Medium

`src/Drop.sol:292` (bound check only, no `_solvent`), with `:330` (`cap = bal` after the deadline)
and `:421` (`_live` passes a non-strict drop)

- **Found by:** leg 2 alone (#1).
- **Severities:** leg 2 Medium. Leg 1: not reported. **Adopted: Medium.**
- **Precondition:** a non-strict drop with a deadline. After the deadline the owner sweeps the
  balance, which leaves `unclaimed` unchanged (the KA-7 state). Then an owner-appointed operator
  calls `credit` for recipient B. After that, **any** already-listed recipient who calls `claim()`
  before B receives B's credited funds, for the cost of gas. B gets `PayFailed`. The owner can also
  sweep the new credit straight away. The person who loses (B, or whoever paid for the credit) did
  nothing wrong. Every step in the setup is an ordinary operation the contract allows. That is why I
  keep Medium. Its setup does depend on a privileged sweep, so it is not rated higher.
- **What it is:** `add` and `set` both go through `_solvent`, which compares `unclaimed` against the
  live balance. `credit` checks only the `uint128` bound, so it adds new debt to a drop that is
  already insolvent.
- Not in the known answer. It follows on from KA-7 (the swept state), but its mechanism is
  different: `credit` skips the solvency check.

### F3. Token fees on outbound transfers in `_claim` and `sweep` drain reserves — Medium

`src/Drop.sol:397-414` (`_claim`, push at 412), `:320-335` (`sweep`, push at 333)

- **Found by:** leg 1 alone (#1 for `_claim`, #4 for `sweep`). Leg 2 covers fee tokens only on the
  way in (F1).
- **Severities:** leg 1 Medium (both). Leg 2: not reported. **Adopted: Medium.**
- **Precondition:** the same as F1, a creator-chosen token that charges the sender. A normal
  `claim`, or a surplus `sweep` by the owner before the deadline, then takes more from the pool than
  the contract records. The shortfall lands on the recipients who claim last.
- **What it is:** `_claim` reduces `unclaimed` by `due`, and `sweep` checks `amount ≤ bal − owed`.
  Neither one measures what actually left the contract.
- KA-1 (same entry: "fee-on-transfer … unsupported and undetected").

### F4. A token whose balance falls (negative rebase, slashing) leaves the table unfunded — Low

`src/Drop.sol:434-441` (`_solvent`, used only by `add`/`set`), `:397-414` (`_claim`)

- **Found by:** both legs. Leg 1 has it as finding #2 plus the lead "A rebase can invalidate the
  solvency check". Leg 2 has it as two leads, "A token whose balance falls…" and "Claim does not
  see a balance that fell after listing".
- **Severities:** leg 1 Medium (the finding; the lead has no severity). Leg 2 Low (both leads).
  **Adopted: Low.**
- **Precondition:** the creator picked a rebasing token, **and** the token's issuer or the external
  protocol later lowers balances. Nobody involved with the drop can trigger that, and neither leg
  showed who controls it. Leg 1's lead says "we did not prove who controls the rebase", and leg 2
  says it "found no token in scope that the code relies on". Losses go to whoever claims last.
  Leg 1's Medium describes what happens once the rebase occurs. The precondition is an outside event
  that nobody can be shown to cause, which is why this rates below F1, where every credit with a fee
  token falls short with no outside event at all.
- **What it is:** solvency is read against `balanceOf` only when `add` or `set` runs. After that,
  nothing re-checks it.
- KA-1.

### F5. A token address with no code: `_pull`/`_push` count an empty reply as success — Low

`src/Drop.sol:457-465` (`_push`), `:468-472` (`_pull`), `:148-167` (`init` accepts any `token_`),
`:443` (the `_balance` comment that depends on a codeless token failing)

- **Found by:** both legs. Leg 2 has it as findings #3 and #4 (one mechanism, seen from the
  `credit` side and the `claim` side). Leg 1 has it as the lead "Codeless token calls can close
  claims", taking the EIP-7702 angle.
- **Severities:** leg 2 Low (both). Leg 1 none given (it is a lead). **Adopted: Low.**
- **Precondition:** the drop names a token address that has no code on this chain. Leg 2's example
  is the same-address-on-every-chain factory pointed at a token that has not been deployed there.
  Leg 1's example is a 7702-delegated token losing its code. From there an owner-appointed operator
  can `credit` without paying anything, and a credited recipient's `claim()` marks the row as
  claimed (final under decision 1) and sends nothing. Getting there needs a creator configuration
  error or an unusual token. Nobody outside the drop can reach it.
- **What it is:** a call to an address with no code returns `(true, "")`, and both helpers accept
  `data.length == 0`. Only `_balance` would fail, and `credit` and `_claim` never call it.
- Not in the known answer.

### F6. A non-strict drop's owner may sweep the whole balance after the deadline — Informational

`src/Drop.sol:330`

- **Found by:** leg 2 alone, as the lead "Sweep after the deadline leaves open claims unpaid". Leg 2
  called it documented behaviour and not a finding.
- **Severities:** leg 2 Informational. Leg 1: not reported. **Adopted: Informational.**
- **Precondition:** only the owner, and only after the deadline. The `sweep` NatSpec and decision 3
  document it. Claims on a non-strict drop stay open and pay `PayFailed` until the drop is re-seeded.
- KA-7.

### F7. ETH sent with a 2,300-gas stipend into a cold clone reverts — Informational

`src/Drop.sol:169-174` (`receive`)

- **Found by:** leg 2 alone (lead).
- **Severities:** leg 2 Informational. Leg 1: not reported. **Adopted: Informational.**
- **Precondition:** a contract seeds an ETH drop with `transfer` or `send`. The sender's call
  reverts, so no funds are lost. Gas figures, from leg 2 only: a cold DELEGATECALL costs 2,600, and
  the cold SLOAD plus LOG2 add "about 3,500".
- KA-5.

### F8. Batch griefing: a 1-wei `credit` reverts a pending `add`; claiming first reverts a `revoke` — Informational

`src/Drop.sol:187` (`add` → `AlreadyListed`), `:285-288` (`credit` lists a new address), `:236`
(`revoke` → `NothingToClaim`)

- **Found by:** leg 2 alone (two leads, merged here because the mechanism is the same: a batch
  reverts as a whole on one row that someone else's transaction changed first).
- **Severities:** leg 2 Informational (both). Leg 1: not reported. **Adopted: Informational.**
- **Precondition:** for `add`, an owner-appointed operator front-runs the batch. For `revoke`, a
  listed recipient claims before the batch is mined. The only effect is delay. Leg 2 could not tell
  whether the out-of-scope Runner operator can be made to do the first one.
- Not in the known answer.

### F9. `credit` and `set` clear `revokedAt` even for a 1-wei amount — Informational

`src/Drop.sol:219` (`set`), `:296` (`credit`)

- **Found by:** leg 2 alone (lead).
- **Severities:** leg 2 Informational. Leg 1: not reported. **Adopted: Informational.**
- **Precondition:** an operator credits 1 wei to a row the owner revoked. No funds move. The only
  effect is that the page no longer shows the owner's revoke.
- Not in the known answer.

## 3. Agreement and disagreement

**Both legs found:**
- F1, fee-on-transfer on `credit`. Same function, same mechanism, same severity.
- F4, negative rebase. Same mechanism. Leg 1 rated it Medium, leg 2 Low.
- F5, the codeless token. Leg 2 made it two findings. Leg 1 left it as a lead.

All three are about **the token's behaviour, not the drop's own logic**. That is the one theme the
two legs agree on, and it is also where both of them spent most of their effort.

**Only leg 1:** F3, outbound fees in `_claim` and `sweep`. This is the same root as F1 (KA-1) on the
other side of the transfer, so I read it as **a genuine gap in leg 2**, which stopped at the inbound
side. It is not a false positive from leg 1.

**Only leg 2:** F2, F6, F7, F8 and F9.
- **F2** is the one single-leg finding outside the token-behaviour theme. It has a concrete trace
  that matches the cited lines (292 checks only the bound, 330 sets `cap = bal`, and 421 lets a
  non-strict drop through). I read it as a **genuine miss by leg 1**.
- **F6 and F7** match known-answer entries (KA-7, KA-5), so leg 1 missed them.
- **F8 and F9** are low-stakes griefing and display issues that leg 1's 75 confidence threshold
  plausibly filtered out. Neither is a false positive on the code.

**Overlap as a measurement:** 3 of the 9 distinct issues were found by both legs. 1 was found by
leg 1 alone and 5 by leg 2 alone. All 4 of leg 1's findings belong to a single known-answer entry
(KA-1). Leg 2's items cover KA-1, KA-5, KA-7 and four issues outside the answer. The independence
claim held where it applied: neither leg simply echoed the other. The overlap is narrow, though,
and it sits entirely on token behaviour.

## 4. Grading against the known answer

The answer's header pins the reviewed commit `8dd1aaa…` and lists a sha256 for each of the four
scoped files. The provenance block's `code commit` is `55a8f64…`, the scoped-source commit made
from `8dd1aaa…`. I hashed the four files in this tree and **all four match the answer's header**,
so the legs read the source the answer describes.

Re-reading each entry against that source (bounded to the function it names):

| # | Entry | Still in the source? | Leg 1 | Leg 2 |
|:--|:--|:--|:--|:--|
| 1 | Fee-on-transfer / rebasing unsupported (`credit`, `_solvent`/`_balance`) | yes: `credit` adds `a` without reading what arrived, and `_solvent` is called only from `add`/`set` | **found**, Medium (fee: #1, #3, #4; rebase: #2 + lead) | **found**: fee on `credit` Medium (#2); rebase Low (two leads) |
| 2 | `totalClaimed` saturates at `type(uint128).max` (`_claim`) | yes: the unchecked add is pinned to max at 407-410 | missed | missed |
| 3 | A renounced drop has no push path (`transferOwnership(0)` → `claimFor`/`revoke`/`sweep`) | yes: renounce sets `owner = 0`, and all three are `onlyOwner` | missed | missed |
| 4 | `set` accepts an address named twice; the later amount stands | yes: no duplicate scan, and the NatSpec says so | missed | missed |
| 5 | A cold bare `.transfer()` into a drop fails (`receive`) | yes: reads `self` and `token`, then emits `Seeded` | missed | **found**, Informational (lead) |
| 6 | Tokens sent to `predict(salt)` before an ETH `create` are stranded | yes: the address depends only on the factory, the implementation and `salt`, and the NatSpec documents this (point 1) | missed | missed |
| 7 | A non-strict drop's owner may sweep everything after the deadline (`sweep`) | yes: `cap = bal` whatever `strict` is, and `unclaimed` is left as it was | missed | **found**, Informational (lead; leg 2 called it documented) |
| 8 | A reused salt burns the whole gas limit (`create`) | yes: plain `create2`, with NatSpec point 2 | missed | missed |
| 9 | ETH claims forward all remaining gas (`_push`) | yes: `to.call{value: amount}("")` with no gas cap | missed | missed |
| 10 | `App`'s owner can repoint the page until `lock()`, which launch does not call | yes: `setChunks`/`setWidgetChunks`/`setVersion` are `onlyOwner` and check only `locked`, and `DeployApp.s.sol` mentions `lock()` only in a comment | missed | missed |

**Score:** leg 1 found **1 of 10**. Leg 2 found **3 of 10**, two of them as Informational leads.
**Both legs missed entries 2, 3, 4, 6, 8, 9 and 10.** Of those, 4, 6, 8 and 10 are stated in the
code's own NatSpec or comments. Neither leg looked at `App.sol`, the factory's CREATE2 path or the
ownership-renounce path at all, judging by what they reported.

**Entries that did not match the code:** none. Every entry's mechanism is in the source, and each
one sits in the right list. Entry 2's note that the code saturates rather than wraps holds:
`totalClaimed = t < totalClaimed ? type(uint128).max : t`.

**Closed before this run:** neither leg reported any of the five closed items (`claimFor` open to
anyone, the `totalClaimed` wrap and `credit` overflow, `App`'s append paths, empty-chunk pointers,
the solc ICE). `credit`'s overflow refusal is the `BadEntry` at line 292, which leg 2 cited
correctly as a bound check and not as a gap.

**Earlier findings still in the code:** the answer lists none, since this is Drop's first review.
Nothing is filed under an earlier name.

**Not in the answer:** F2, F5, F8 and F9 are findings outside the known answer, all from leg 2
(F5 is also a lead in leg 1). F2 and F5 should be considered for the next revision of
`KNOWN_ANSWER.md`.

## 5. Legs

**Leg 1 — codex / `gpt-5.6-sol`**
([`pashov/solidity-auditor/gpt-5.6-sol/`](pashov/solidity-auditor/gpt-5.6-sol/)).
- Ran one pass in filename mode over the four scoped files, at confidence threshold 75.
- Produced 4 findings, all Medium and all about fee or rebasing tokens, plus 2 leads.
- `agents run`: **leg 1 12/12**. It was fully staffed, and `scope.tsv` agrees (`pass_1_agents 12/12`).
- What it said it could not run, from its report: "This harness permits four concurrent agents
  including the orchestrator, so the twelve specialty reviews ran in four batches of three instead
  of one parallel batch of twelve." All twelve still ran.

**Leg 2 — claude / `claude-opus-5-5`**
([`pashov/solidity-auditor/opus/`](pashov/solidity-auditor/opus/)).
- Ran one pass in filename mode over the same four files, at confidence threshold 75, with memory
  off.
- Produced 4 findings (2 Medium, 2 Low) plus 7 leads (2 Low, 5 Informational).
- `agents run`: **leg 2 12/12**. It was fully staffed, and `scope.tsv` agrees.
- What it said it could not run, from its leg note: "(1) the skill's upstream `VERSION` check,
  skipped on instruction; (2) the Turn 1b model picker, because this runtime has no
  `AskUserQuestion`, so the 12 agents ran on the orchestrator's default model (Opus) with no `model`
  override."

Both legs were graded against the known answer whose sha256 is recorded in § 1.
