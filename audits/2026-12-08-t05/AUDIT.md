# Audit — 2026-12-08-t05

Rollup of two independent `pashov/solidity-auditor` legs over the Solidity scope. Findings are carried as reported; nothing here is a patch.

## 1. Provenance

```
audit date        2026-12-08-t05
code commit       42513778836ff8bd0c38447d47bd8f735539c99e  (dirty: no)
scope             src/Drop.sol
                  src/App.sol
                  scripts/forge/Deploy.s.sol
                  scripts/forge/DeployApp.s.sol
skill             https://github.com/pashov/skills @ f6c7f0de9cce16f6aa9c57aaac104f0dee90582e  · solidity-auditor VERSION 4 · upstream 4.1
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 468s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 375s wall
tokens            leg 1 109,175 · leg 2 910560
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show 3c488ce:audits/2026-12-08-t05/transcripts/leg-1-codex.log` and
                  `git show 3c488ce:audits/2026-12-08-t05/transcripts/leg-2-claude.jsonl`
agents run        leg 1 1/12 · leg 2 12/12
known answer      sha256 62a69510dee03a7fef2d3732d186206fa4329c5490dd476ec4e8d64c95ecc3ca
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
```

The provenance file does not report the known answer's own reviewed commit, and nothing is supplied
for it here. The provenance also carries a `sandbox` line, which is not among the README's fields. It
is reproduced above as captured.

Input read before deduplication: **leg 1, 3 items** (0 findings, 3 leads; `full-report.md` 2,221
bytes). **Leg 2, 13 items** (2 findings, 11 leads; `full-report.md` 8,675 bytes). Neither leg
directory is empty. They describe **13 distinct issues**: 2 found by both legs, 1 by leg 1 alone and
10 by leg 2 alone.

This rollup ran `sha256sum` on the four scoped files, and each equals the value the known answer
lists for reviewed commit `787c39c7…`: `Deploy.s.sol` `ad6b32c3…`, `DeployApp.s.sol` `fecbff60…`,
`App.sol` `3bb89815…`, `Drop.sol` `65451627…`. So the source at the provenance's `code commit`
(`4251377`, a single-commit scoped tree) is the source the known answer was checked against.

Severity labels in this document are **Low** and **Informational**. Neither leg gave anything above
Low, and no precondition below supports more. Every issue needs one of three things: a trusted role
(the owner or an operator the owner set), a token class the project does not support, or a party that
controls the creator's address on another chain.

---

## 2. Findings

Each entry gives its precondition next to the severity this document adopts: who can do it, what must
already be true, and what it costs them. An entry that matches an earlier audit's finding is filed
under that finding's name from `audits/2026-12-08/AUDIT.md`, as § 4 requires, and is not new.

### 1. F1 (credit side), not fully closed: a short ERC-20 delivery into `credit` is paid for out of the surplus

`src/Drop.sol:282-288`, `Drop.credit`. **Severity adopted: Low.**

- **Found by:** both. Leg 1 filed it as a lead ("A short token delivery consumes the old surplus").
  Leg 2 filed it as finding 1 ("Credit books the full amount when a fee token delivers less").
- **Severities:** leg 1, none given (it is a lead); leg 2, Low. Low is adopted because the
  precondition supports it on its own terms, not because leg 2 said so.
- **Precondition:** *who*: an operator the owner set. *What must be true*: the asset delivers less
  than `amount` from `transferFrom`. That happens with a fee token, or with a token that returns
  `true` and moves nothing. The drop must also hold a surplus over `unclaimed` at least as large as
  the shortfall. *Cost*: gas. The loss is the owner's surplus and is bounded by it.
- **What it is:** `credit` pulls `amount` (`:282`) and then calls `_solvent(unclaimed + a)` (`:288`).
  `_solvent` compares that total with the whole `_balance()` (`:438-439`), not with what this call
  delivered. While there is surplus, the shortfall is covered and `to` is credited the full `a`
  (`:296`). The comment at `:285-287` says the read refuses a fee token, which is true only when the
  surplus is smaller than the shortfall. Leg 2 traces a worked example: balance 1100, unclaimed 1000,
  a 1% fee, and `credit(X, 1000)` delivers 990, passes, and cuts the surplus from 100 to 90.
- **Relation to the known answer:** this is the mechanism of **F1, `credit`'s side**, which the known
  answer lists as *closed* by the `_solvent` read. § 4 explains why this document does not accept that
  closure as complete.

### 2. F3: fee-on-transfer tokens on the way out. `_claim` does not measure what left

`src/Drop.sol:400-412`, `Drop._claim`. **Severity adopted: Low.**

- **Found by:** both, from two angles on the same unmeasured `_push`. In leg 1's lead ("A token fee
  cuts a recipient's final payment", `:411-412`), the recipient receives less than `due` while the row
  closes for the full amount. In leg 2's lead ("A sender-side token fee makes the last claimer fail",
  `:404`), the drop's balance falls by more than `due`, so the last claimer gets `PayFailed`.
- **Severities:** leg 1, none given (lead); leg 2, none given (lead). Low is adopted from the
  precondition.
- **Precondition:** *who*: any recipient who claims, but the condition comes from the owner's choice
  of token. *What must be true*: the drop's token charges a fee on `transfer`, a token class the
  project does not support. *Cost*: none to anyone acting. Nobody gains. Recipients receive less, or
  the last one cannot claim.
- **Earlier name:** F3, `audits/2026-12-08/AUDIT.md`, dispositioned in `SECURITY.md` as an
  unsupported token class. Not new.

### 3. Leg 1 only: a frozen drop with no deadline traps a row whose recipient the token blacklists

`src/Drop.sol:311-313`, `Drop.freeze` (with `revoke` at `:227`, which is `notFrozen`, and `sweep` at
`:319-331`). **Severity adopted: Low.**

- **Found by:** leg 1 only (lead).
- **Severities:** leg 1, none given. Leg 2 did not report it.
- **Precondition:** *who*: nobody acts against the drop. *What must be true*: the token has a
  blacklist, the token's issuer blacklists a listed recipient after the owner calls `freeze`, and the
  drop's `deadline` is 0. *Cost*: not applicable.
- **What it is:** `_push` to the blacklisted address fails, so `claim` reverts and `unclaimed` keeps
  the row. `revoke` is closed after `freeze`. With `deadline == 0`, `sweep`'s cap stays at
  `bal - unclaimed` (`:324`). The row's funds are therefore stuck for good. This is Low because it
  needs an action by the token's issuer on top of two owner choices. The only party who loses is the
  blacklisted recipient, who could not be paid anyway.

### 4. F7: `receive` does not fit the 2,300-gas stipend its NatSpec promises

`src/Drop.sol:169-174`, `Drop.receive`. **Severity adopted: Low.**

- **Found by:** leg 2 only (finding 2).
- **Severities:** leg 2, Low. Leg 1 did not report it.
- **Precondition:** *who*: a contract that seeds an ETH drop with `transfer` or `send`. *What must be
  true*: nothing more. *Cost*: the sender's call reverts, or `send` returns `false`. No funds are lost.
- **What it is:** the NatSpec at `:169` says "Must run under a 2,300-gas `transfer` stipend". A call
  into the clone pays for a cold DELEGATECALL, and the body adds a cold `token` SLOAD (`:172`) and a
  LOG. **Figures from leg 2 only:** the cold DELEGATECALL costs 2,600 gas, and the body costs 3,839
  gas even with the implementation warm. Leg 2 says agents 4, 6 and 9 measured these with Foundry
  PoCs run outside the repo. Leg 1 gives no figure. The numbers were not used to set the severity;
  Low follows from "no funds are lost" alone.
- **Earlier name:** F7, `audits/2026-12-08/AUDIT.md`, decision 26. Not new.

### 5. F6: a not-strict drop takes `credit` after its deadline, and the owner can sweep it

`src/Drop.sol:418-421` (`_live`) and `:329` (`sweep`). **Severity adopted: Low.**

- **Found by:** leg 2 only (lead, "Credit stays open after a non-strict deadline…").
- **Severities:** leg 2, none given. Leg 1 did not report it.
- **Precondition:** *who*: the owner. *What must be true*: the drop is not strict, its deadline has
  passed, and an operator credits it. *Cost*: gas. The owner is a trusted role, and the post-deadline
  sweep is documented behaviour.
- **What it is:** `_live` refuses only on a `strict` drop, so `credit` stays open after the deadline.
  After the deadline `sweep`'s cap is the whole balance (`:329`). A fresh credit can therefore be swept
  away, and the credited recipient then gets `PayFailed`.
- **Earlier name:** F6, `audits/2026-12-08/AUDIT.md`, decision 3. Not new.

### 6. F4: a negative rebase leaves the table unfunded

`src/Drop.sol:433-440`, `_solvent`. **Severity adopted: Low.**

- **Found by:** leg 2 only (lead).
- **Severities:** leg 2, none given.
- **Precondition:** the owner chose a rebasing token, which the project does not support, and its
  balance falls. Nobody acts.
- **What it is:** solvency is checked only when the table is written. After the balance falls, the
  last claimers get `PayFailed`.
- **Earlier name:** F4, `audits/2026-12-08/AUDIT.md`, unsupported token class. Not new.

### 7. Leg 2 only: a party that controls a creator's address on another chain can take the drop address there

`src/Drop.sol:541-542`, `DropFactory.create`. **Severity adopted: Low.**

- **Found by:** leg 2 only (lead).
- **Severities:** leg 2, none given.
- **Precondition:** *who*: whoever controls the creator's address on a second chain. For a
  smart-wallet creator that can be a different party; for an EOA it cannot. *What must be true*:
  someone funds the predicted address on that chain before the real creator calls `create` there.
  Leg 2 says it did not prove that this happens. *Cost*: gas.
- **What it is:** the salt prefix binds only `msg.sender` (`:541-542`). The NatSpec (`:497-499`)
  says "the same creator reaches the same drop address on every chain", which holds only where the
  address belongs to the same party on every chain.
- **Not the known answer's entry 4.** That entry is about the asset being left out of the address.
  This one is about who controls the sender address. They share a function but not a mechanism.

### 8. Leg 2 only: operators keep `credit` rights across an ownership transfer

`src/Drop.sol:351-357`, `acceptOwnership` (the `isOperator` map). **Severity adopted: Informational.**

- **Found by:** leg 2 only (lead). Severities: leg 2, none given.
- **Precondition:** an operator the old owner set, after `acceptOwnership` or a renounce. `credit`
  makes the operator pay, so no theft follows. The new owner has to clear each operator by hand.

### 9. F9: `credit` and `set` clear `revokedAt`, so an operator can re-open a revoked row and `set(row, claimed)` erases the marker

`src/Drop.sol:297` (`credit`) and `:215-219` (`set`). **Severity adopted: Informational.**

- **Found by:** leg 2 only, as two leads: "An operator can re-open a row the owner revoked" and "Set
  to the claimed amount takes back a row with no revoke marker". Both come from the same unconditional
  `revokedAt = 0`. Severities: leg 2, none given for either.
- **Precondition:** an operator the owner set (`credit`), or the owner (`set`). No funds move.
- **Earlier name:** F9, `audits/2026-12-08/AUDIT.md`, by design. Not new.

### 10. F8: a batch fails whole on a row another transaction changed first

`src/Drop.sol:236` (`revoke`) and `:215` (`set`). **Severity adopted: Informational.**

- **Found by:** leg 2 only (lead). Severities: leg 2, none given.
- **Precondition:** a listed recipient claims before the owner's batch lands. The cost is a delay
  only.
- **Earlier name:** F8, `audits/2026-12-08/AUDIT.md`. Not new.

### 11. Leg 2 only: a stETH-style 1–2 wei short delivery makes `credit` revert on an exactly solvent drop

`src/Drop.sol:288`, `Drop.credit`. **Severity adopted: Informational.**

- **Found by:** leg 2 only (lead). Severities: leg 2, none given.
- **Precondition:** an operator credits a rounding token into a drop with no surplus. The result is a
  revert (`Underfunded(1)`), not a loss. This is the refusal the F1 closure was meant to produce,
  firing on a token class the project does not support.

### 12. Leg 2 only: an operator can credit the drop's own address

`src/Drop.sol:273`, `Drop.credit` (paid out through `claimFor`). **Severity adopted: Informational.**

- **Found by:** leg 2 only (lead). Severities: leg 2, none given.
- **Precondition:** both trusted roles acting together. An operator credits `to = drop`, and the
  owner calls `claimFor(drop)`, which moves the credit into surplus for the owner to sweep. Leg 2
  found no outside victim.

### 13. Leg 2 only: a revoke at a timestamp that is a multiple of 2^32 writes a zero marker

`src/Drop.sol:241`, `Drop.revoke`. **Severity adopted: Informational.**

- **Found by:** leg 2 only (lead). Severities: leg 2, none given.
- **Precondition:** a revoke in the exact second where `block.timestamp ≡ 0 mod 2^32`; the first
  such second is in 2106. No funds move. The comment at `:239` ("a wrapped 2106 timestamp is still a
  marker") holds for every second except those.

### Cited and actual

Every citation in both legs was opened and checked: `Drop.sol` `:169`, `:172`, `:215`, `:219`,
`:236`, `:241`, `:273`, `:282-288`, `:297`, `:311-313`, `:329`, `:351`, `:404`, `:411-412`, `:420`,
`:433` and `:541-542`. **Every one holds what the leg says it holds**, so this document has no
cited-and-actual table. No citation runs past the end of a file (`Drop.sol` is 585 lines).

---

## 3. Agreement and disagreement

- **Both legs (2 of 13):** F1's `credit` side (entry 1) and F3 (entry 2). The legs found these
  independently and described them in different terms. For F3 they took opposite angles: leg 1 the
  fee taken from the recipient's side, leg 2 the fee taken from the sender's side.
- **Leg 1 only (1):** the blacklist-after-freeze trap (entry 3). It looks like a genuine miss by
  leg 2, not a false positive. The mechanism is in the code: `revoke` is `notFrozen`, and with
  `deadline == 0` `sweep` reaches only the surplus.
- **Leg 2 only (10):** five earlier findings (F7, F6, F4, F8, and F9, which it reported twice) and
  five new leads (the cross-chain address, operators that persist, the stETH revert, the self-credit
  and the 2106 marker). Leg 1 ran 1 of 12 agents (§ 5), so these are best read as coverage leg 1
  never had. Nothing in leg 1's report suggests they are false positives, and each mechanism is at
  its cited line. Leg 2 itself kept all of them below its finding threshold except F7.
- **Overlap as a measurement:** 2 of 13 distinct issues were found by both legs. Leg 1 found 3 and
  leg 2 found 12. The low overlap follows staffing (1 of 12 agents against 12 of 12) more than any
  difference between the two labs. This run gives **little independent confirmation** beyond the two
  shared items.

---

## 4. Grading against the known answer

The run is graded: provenance gives the known answer's sha256 as `62a69510…`. The reviewed source
matches the known answer's file hashes (see the paragraph on hashes under § 1).

### Still in the code (graded)

Each entry was re-read in the function it names, and all seven mechanisms are present.

| # | entry | re-read | leg 1 | leg 2 |
|:--|:--|:--|:--|:--|
| 1 | `totalClaimed` saturates at `type(uint128).max` (`_claim`) | present, `:405-408`; it saturates rather than wraps, as the entry says | missed | missed |
| 2 | a renounced drop has no push path | present: `transferOwnership(0)` at `:340-344`; `claimFor` `:257`, `revoke` `:227` and `sweep` `:319` are all `onlyOwner` | missed | missed |
| 3 | `set` accepts an address named twice, and the later amount stands | present: no duplicate check in `:207-221`; NatSpec at `:201` | missed | missed |
| 4 | tokens sent to `predict(salt)` before an ETH `create` are stranded | present: `predict` hashes only the factory, the salt and the implementation's init code (`:568-578`) | missed | missed (its cross-chain lead, entry 7, is a different mechanism) |
| 5 | a second `create` with a used salt burns the whole gas limit | present: `create2` at `:551`; NatSpec point 2 at `:525-527` | missed | missed |
| 6 | ETH claims forward all remaining gas, with no cap; the transient lock stops reentrancy | present: `to.call{value:}` at `:459`; `bool private transient locked` at `:116`; `nonReentrant` at `:128-133` | missed | missed |
| 7 | `App`'s owner can replace the page and the widget until `lock()`, which is not called at launch | present: `setChunks` `:116`, `setWidgetChunks` `:131` and `setVersion` `:142` are `onlyOwner` and blocked only by `locked`. `DeployApp.s.sol` names `lock()` only in a comment and never calls it | missed | missed |

**Both legs missed all seven entries.** Neither leg reported anything in `App.sol` or the deploy
scripts. Neither reported the `totalClaimed` saturation, the renounce trap, the duplicate in `set`,
or either `DropFactory` NatSpec property. Nothing else either leg found makes up for this. The graded
score is **0/7 for leg 1 and 0/7 for leg 2**.

### Closed before this run

- **F1, `credit`'s side. The closure does not hold as the known answer states it.** The known answer
  says the `_solvent` read "refuses a credit that delivered less than `amount`". On re-read, `_solvent`
  (`:433-440`) compares `unclaimed + a` with the **whole balance**, not with what this call delivered.
  It refuses a short delivery only when the surplus is smaller than the shortfall. With enough surplus,
  a short delivery is credited in full and the surplus pays the difference. Both legs reported exactly
  this. **Neither leg is recorded as having reported closed code.** This document grades on what the
  source holds and files the issue as entry 1, under its earlier name F1. In the known answer, the
  entry belongs under *Earlier findings still in the code* (partly closed), not under *Closed*. That
  correction is for whoever maintains the known answer; this document does not edit it.
- **F2** (a credit into a swept drop paid older rows first): the closure holds on re-read. A swept
  drop has `bal < unclaimed`, so `_solvent(unclaimed + a)` needs more than `a` to arrive. Neither leg
  reported it.
- **F5** (a token address with no code read as success): closed. `_moved` at `:477` requires
  `asset.code.length != 0`. Neither leg reported it.
- **Anyone could `claimFor`:** closed. `claimFor` is `onlyOwner` at `:257`. Neither leg reported it.
- **`totalClaimed` wrapped, and `credit` could overflow `unclaimed`:** closed. The total saturates at
  `:406-408`, and `_solvent` refuses `next > type(uint128).max` at `:434`. Neither leg reported it.
- **`App`'s append paths, and a pointer to an empty chunk:** neither leg reported it. This was not
  re-read beyond confirming that `App`'s owner-only setters are the three listed under entry 7.

**Result:** with the F1 correction above, no leg reported closed code.

### Earlier findings still in the code

These are filed under their earlier names in § 2. They are not counted as new, and missing one is
not counted against a leg.

| earlier finding | leg 1 | leg 2 |
|:--|:--|:--|
| F3, fee-on-transfer on the way out (`_claim`, `sweep`) | reported (lead) | reported (lead) |
| F4, a rebasing token leaves the table unfunded | not reported | reported (lead) |
| F6, a not-strict drop's owner sweeps the whole balance after the deadline | not reported | reported (lead) |
| F7, a cold `.transfer()` into a drop fails | not reported | reported (finding, Low) |
| F8, a batch fails whole on a row changed first | not reported | reported (lead) |
| F9, `credit` and `set` clear `revokedAt` | not reported | reported (two leads) |

Leg 2 re-found all six earlier findings and the half of F1 that is still open. Leg 1 re-found F3 and
the same half of F1.

---

## 5. Legs

**Leg 1: codex, `gpt-5.6-sol`, effort high, 1 pass.**
[`pashov/solidity-auditor/gpt-5.6-sol/`](pashov/solidity-auditor/gpt-5.6-sol/). Its `agents run`
figure reads "leg 1 1/12". **This leg was not fully staffed.** Its `full-report.md` says: "This
runtime provides four total agent slots, so it could not launch the skill's required 12-agent parallel
phase. The primary reviewer completed the fallback review. The runtime also has no `forge` executable,
so build and execution checks could not run." The leg does not name the 11 agents that did not run.
It ran none of the skill's fan-out and put one reviewer in its place. It produced 0 findings and 3
leads. Its "no findings" was not measured by the skill's method and should not be read as a clean
result.

**Leg 2: claude, `claude-opus-5-5`, 1 pass.**
[`pashov/solidity-auditor/opus/`](pashov/solidity-auditor/opus/). Its `agents run` figure reads
"leg 2 12/12": the leg was fully staffed, and its `run-1.md` records "12/12 agents returned". It
produced 2 findings and 11 leads. Both findings are Low at confidence 75, and each was promoted from
a lead because several agents reached it independently. It reports Foundry PoCs that agents 4, 6 and
9 ran "outside the repo with `forge test --isolate`". It names nothing it could not run.

Both legs were graded against the known answer in § 4.
