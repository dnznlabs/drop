# Audit — 2026-12-09

Two-leg rollup of the `pashov/skills` `solidity-auditor` run over the Solidity scope, written from
the rollup prompt that `scripts/audit.sh` passes. This document reconciles the two
legs; it does not re-audit the code and proposes no patch.

**Input read, before deduplication:**

- **leg 1** (`gpt-5.6-sol`): **2 findings** and **1 lead**, so 3 items.
- **leg 2** (`opus`): **3 findings** and **14 leads**, so 17 items.

Both `full-report.md` files are non-empty.

The skill files a **lead** below its confidence gate and leaves it unscored. Leads are carried here
because several match known-answer entries. Each one below is marked as a lead.

---

## 1. Provenance

```
audit date        2026-12-09
code commit       3526739fd04d306e6743286288c2d5947c52147b  (dirty: no)
scope             src/Drop.sol
                  src/App.sol
                  scripts/forge/Deploy.s.sol
                  scripts/forge/DeployApp.s.sol
skill             https://github.com/pashov/skills @ f6c7f0de9cce16f6aa9c57aaac104f0dee90582e  · solidity-auditor VERSION 4 · upstream 4.1
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 514s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 361s wall
tokens            leg 1 125,649 · leg 2 981710
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show a8fd6c5:audits/2026-12-09/transcripts/leg-1-codex.log` and
                  `git show a8fd6c5:audits/2026-12-09/transcripts/leg-2-claude.jsonl`
agents run        leg 1 3/12 · leg 2 12/12
known answer      sha256 b7cc4ac80134f2451fb6a3d2046282d4ebb32a0f8e945cc76a7f111e7208ba86
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
```

---

## 2. Findings

Entries are matched on function and mechanism. Where a finding matches an entry in the known
answer's *Earlier findings still in the code*, it carries that earlier name (`audits/2026-12-08/AUDIT.md`)
and is **not new**.

No finding or lead from either leg touches `src/App.sol`, `scripts/forge/Deploy.s.sol` or
`scripts/forge/DeployApp.s.sol`. All are in `src/Drop.sol`.

### Cited and actual

Every citation from both legs was checked against `src/Drop.sol` (592 lines), findings and leads
alike. **Every cited line holds what the leg says it holds.** That covers:

- leg 1: 403, 418, 463, 469, 482 and 171
- leg 2: 89–93, 116, 128–133, 169–174, 187, 202–224, 227–247 (238, 241), 264–307 (270, 284–290,
  295, 297–300, 304), 326–341 (336), 347–351, 353–354, 403–420, 440–447, 463–471, 482–486, 540–570
  (548–549) and 575–586

The table is omitted for that reason.

### All entries are Low

All 15 entries below are adopted at **Low**. Leg 1 gave Medium to entries 1 and 2. That
disagreement is explained in those entries.

---

### 1. F4 (earlier) — a negative rebase leaves the last claimers unfunded

- **Location:** `src/Drop.sol:403` (`_claim`), with the push at `:418`; solvency is checked only in
  `_solvent`, `:440–447`.
- **Found by:** both legs.
  - leg 1 finding #1, "A negative rebase shifts loss to later recipients".
  - leg 2 finding #1, the rebase half of "A token balance that falls by itself makes the last claims
    fail".
- **Severity:** leg 1 **Medium**, leg 2 **Low**. **Adopted: Low.**
  - **Who can do it:** nobody acts. The token does it.
  - **What must already be true:** the creator chose a token whose balance falls without a transfer
    out. The known answer files this as an unsupported token class.
  - **What it costs:** nothing beyond gas. Any recipient who claims early is paid in full.
  - Leg 1's Medium rests on the outcome (later recipients lose). That outcome is real, but the
    precondition is a creator's choice of a token outside the supported class. That is why this
    document does not adopt Medium.
- **What it is:**
  - `_solvent` compares balance against `unclaimed` only when `add`, `set` or `credit` writes the
    table.
  - `_claim` never re-reads the balance.
  - So when the balance falls below `unclaimed`, claims are paid first-come and the last rows revert
    `PayFailed`.
- **Earlier name:** this is F4 from `audits/2026-12-08/AUDIT.md`, which says `_solvent` is read only
  when the table is written. It is dispositioned as an unsupported token class.

### 2. F3 (earlier) — a fee-on-transfer token on the way out

- **Location:** `src/Drop.sol:463–471` (`_push`, called by `_claim` at `:418` and by `sweep` at
  `:339`), and `_moved` at `:482`.
- **Found by:** both legs.
  - leg 1 finding #2, "A transfer fee closes an underpaid allocation".
  - leg 2 finding #1, the fee half: "charges the sender a fee".
- **Severity:** leg 1 **Medium**, leg 2 **Low**. **Adopted: Low.** The precondition is the same as
  entry 1's: the creator chose a fee token, a class the known answer says is unsupported. No other
  party can bring it about on a supported token.
- **What it is:** `_push` treats a successful `transfer` as delivery of exactly `amount`, and nothing
  measures what left or arrived.
  - **Leg 1's version:** the recipient can get less than `due` while the row closes, or the drop is
    debited more than `due`.
  - **Leg 2's version:** the drop is debited more than `due`, so the last claims fail. The leg works
    an example: ten rows of 10, each transfer costing 10.1, so the tenth claim reverts.
- **Earlier name:** this is F3, "fee-on-transfer tokens on the way out: `_claim` and `sweep`: neither
  measures what left". It is dispositioned as an unsupported token class.

### 3. F6 (earlier) — after a non-strict deadline, the owner's sweep takes a credit an operator just paid

- **Location:** `src/Drop.sol:264–307` (`credit`; `_live()` at `:270`; the F2 guard at `:295`),
  against `sweep`'s `cap = bal` at `:336`.
- **Found by:** leg 2 only.
  - Finding #2, "The owner sweeps a credit that an operator pays after a non-strict deadline".
  - Plus the lead "The owner can sweep tokens an operator credited after a non-strict deadline",
    which the leg says is "the `sweep` side" of the same finding.
- **Severity:** leg 2 **Low**; leg 1 none given (it did not report this). **Adopted: Low.**
  - **Who can do it:** the owner, who is trusted.
  - **What must already be true:** the drop is not strict, its deadline has passed, and an operator
    has credited after the deadline.
  - **What it costs the owner:** gas.
- **What it is:**
  - `_live()` gates only strict drops.
  - So `credit` stays open after a non-strict deadline, and `_solvent` passes on the fresh funds.
  - `sweep` may then take the whole balance, including the credit, and the credited recipient's
    claim reverts `PayFailed`.
  - Leg 2's specific complaint is that the operator gets no refusal when it pays.
- **Earlier name:** this is F6, "a not-strict drop's owner may sweep the whole balance after the
  deadline" (decision 3). Leg 2 cites decision 3 itself. Its credit-side angle is the same `sweep`
  mechanism with an operator's funds in the balance, so it is filed under F6 and not as new.

### 4. F7 (earlier) — a cold `transfer`/`send` into an ETH drop runs out of gas

- **Location:** `src/Drop.sol:169–174` (`receive`; the NatSpec at `:169` promises a 2,300-gas
  stipend; the `token` read is at `:172`).
- **Found by:** both legs.
  - leg 1 lead, "A stipend transfer cannot seed a cold drop", which leg 1 rated Low.
  - leg 2 finding #3, "`receive` cannot run on the 2,300-gas stipend that its NatSpec promises".
- **Severity:** leg 1 **Low** (lead), leg 2 **Low**. **Adopted: Low.**
  - **Who:** anyone who seeds from a contract with `transfer`/`send`.
  - **What must be true:** the clone and implementation are cold.
  - **Cost:** none. The call reverts, or `send` returns `false`, so no funds are lost.
- **Figures:** only leg 2 gives gas figures, so they are attributed to it.
  - The cold DELEGATECALL is 2,600 and the cold `token` SLOAD is 2,100.
  - LOG2 is "about 1,381".
  - The trace is `fallback [2292] → Drop::receive [delegatecall] [2144] → OutOfGas`.
  - Leg 1 names the same cause, "cold storage read, two-topic log", but gives no numbers.
  - The legs do not disagree on any figure.
- **Earlier name:** this is F7, "a cold `.transfer()` into a drop fails", in `receive` (decision 26).

### 5. Known answer #4 — funds sent to `predict(salt)` in the wrong asset are stranded

- **Location:** `src/Drop.sol:540–570` (`DropFactory.create`) and `:575–586` (`predict`).
- **Found by:** leg 2 only, as the lead "Funds sent to a predicted address in the wrong asset have
  no exit".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** the sender who pre-funds the address.
  - **What must be true:** they send one asset, then the drop is created with the other.
  - **Who loses:** only that sender. The NatSpec (point 1) documents it.
- **What it is:** `predict` hashes only the factory, the salt and the init code. Tokens sent before an
  ETH `create`, or ETH sent before a token `create`, are invisible to `_balance` and `sweep`.
  - Leg 2 covers both directions.
  - The known answer names the token→ETH direction.

### 6. Known answer #2 (partial) — a renounced drop has no owner path left

- **Location:** `src/Drop.sol:347–351` (`transferOwnership(address(0))`); the strict-drop NatSpec is
  at `:89–93`.
- **Found by:** leg 2 only, as the lead "Renouncing a strict drop leaves its unclaimed balance with
  no exit".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** the owner, by their own choice.
  - **Cost:** gas.
- **What it is:** a renounce sets `owner = address(0)`, after which every `onlyOwner` exit is closed.
  - Leg 2 frames this narrowly: an expired strict drop, where `sweep` is the only exit and claims
    revert `Expired`.
  - The known answer frames it more broadly: any renounced drop loses `claimFor`, `revoke` and
    `sweep` (decision 27).
  - The mechanism is the same; leg 2 reports one consequence of it.

### 7. The owner can revoke or lower an operator-credited row and sweep the payment (new; lead)

- **Location:**
  - `src/Drop.sol:297–306` (`credit`)
  - `:227–247` (`revoke`; `acc.allocated = acc.claimed` at `:238`)
  - `:202–224` (`set`)
  - `:331` (`sweep`'s surplus cap)
- **Found by:** leg 2 only, as three leads that describe one mechanism reached by different paths:
  - "Operator payments carry no protection against owner revoke and sweep" (at `credit`)
  - "The owner can revoke an operator-funded row and sweep the payment" (at `revoke`)
  - "The owner can lower an operator-funded row with `set` and sweep the difference" (at `set`)
- **Severity:** leg 2 **Low** on all three. **Adopted: Low.**
  - **Who:** the owner, who is trusted and chooses every operator.
  - **What must be true:** an operator has credited a row.
  - **Cost:** gas.
- **What it is:** nothing records which part of a row an operator paid. `revoke` or a lowering `set`
  turns that part into surplus, and `sweep` can take it before the deadline.
  - Leg 2 says each time that it did not confirm operators sit outside the owner's trust.
  - This is not in the known answer.

### 8. F8 (earlier) — an operator's credit makes the owner's `add` batch revert

- **Location:** `src/Drop.sol:297–300` (`credit` lists a new row), against `:187` (`add`'s
  `AlreadyListed`).
- **Found by:** leg 2 only, as the lead "An operator can make the owner's `add` batch revert".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** an operator, chosen by the owner.
  - **What must be true:** the operator front-runs a pending `add` with a 1-wei credit to one of
    its rows.
  - **Cost:** 1 wei plus gas.
  - **Effect:** the batch reverts and is retried. No funds are lost.
- **Earlier name:** this is F8, "a batch fails whole on a row another transaction changed first"
  (`add`, `revoke`).

### 9. F9 (earlier) — `credit` clears `revokedAt` on a revoked row

- **Location:** `src/Drop.sol:304`.
- **Found by:** leg 2 only, as the lead "An operator can re-open a row that the owner revoked".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** an operator.
  - **Cost:** the operator pays the full amount it credits. Leg 2 found no gain for it.
- **Earlier name:** this is F9, "`credit` and `set` clear `revokedAt` on any amount". It is by
  design.

### 10. A token with code that answers empty without reverting closes a row unpaid (new; lead)

- **Location:** `src/Drop.sol:463–471` (`_push`) and `:482–486` (`_moved`, line 484).
- **Found by:** leg 2 only, as the lead "A token that fails with an empty answer closes the row with
  no payment".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** a recipient, who is the one who loses.
  - **What must be true:** the creator chose a token that returns nothing and does not revert on an
    insufficient balance, and the drop was swept past its deadline.
  - Leg 2 says it identified no such token.
- **What it is:** `_moved` counts an empty answer from an address with code as success. That is the
  mainnet-USDT path. So a silent failure in `_push` would close the row.
- **Not closed code:** this is not a report of closed F5. F5 is a token address with *no* code, and
  this lead concerns a token *with* code.

### 11. A stETH-style credit can fail by 1–2 wei (new; lead)

- **Location:** `src/Drop.sol:284–290`.
- **Found by:** leg 2 only, as the lead "A stETH credit can fail by 1 wei".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** an operator crediting in a share-based token.
  - **Effect:** the call reverts `Underfunded`, and nothing is lost.
  - Leg 2 did not test against stETH.
- **What it is:** `credit` requires `got >= amount`, and a share token can deliver slightly less.
  This is a side effect of the measurement that closed F1 and C-1, not a reopening of them.

### 12. Every value exit depends on EIP-1153 transient storage (new; lead)

- **Location:** `src/Drop.sol:116` and `:128–133`.
- **Found by:** leg 2 only, as the lead "Every value exit depends on EIP-1153 transient storage".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** the deployer, by deploying to a chain without Cancun.
  - Leg 2 did not check any target chain, nor whether the PUSH0 clone deploy would already fail
    there.

### 13. A contract-wallet creator address can be held by someone else on another chain (new; lead)

- **Location:** `src/Drop.sol:548–549`.
- **Found by:** leg 2 only, as the lead "The holder of a contract-wallet address on another chain can
  claim the same drop address".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** whoever controls the creator's address on a second chain.
  - **What must be true:** the creator is a contract wallet, which leg 2 notes the docs do not
    describe. The docs name an EOA.

### 14. A revoke at `block.timestamp == 2^32` writes the "never revoked" marker (new; lead)

- **Location:** `src/Drop.sol:241`.
- **Found by:** leg 2 only, as the lead "A revoke at timestamp 2^32 writes the 'never revoked'
  marker".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** the owner, revoking in the one second of 2106-02-07.
  - **Effect:** none on funds, because `allocated = claimed` is already set. The dapp would show the
    row as live.

### 15. Cancelling a pending transfer emits `OwnershipTransferStarted(from, from)` (new; lead)

- **Location:** `src/Drop.sol:353–354`.
- **Found by:** leg 2 only, as the lead "A cancelled transfer emits the event of a started transfer".
- **Severity:** leg 2 **Low**. **Adopted: Low.**
  - **Who:** the owner.
  - **Effect:** an indexer misreads a cancel as a transfer to the current owner. Leg 2 found no
    consumer that acts on it.

---

## 3. Agreement and disagreement

### What both legs found

All three of leg 1's items are also in leg 2:

- **F4 rebase** (entry 1): finding in both legs.
- **F3 fee-out** (entry 2): finding in both legs.
- **F7 stipend** (entry 4): a lead in leg 1, a finding in leg 2.

All three are earlier findings already dispositioned in `SECURITY.md`. **Neither leg reported
anything in this scope that is both new and confirmed.**

Leg 2 folds rebase and fee into one finding. Leg 1 splits them. The known answer splits them too,
which is why entries 1 and 2 are separate here.

### Where the legs disagree

The only disagreement is severity. Leg 1 rates both token-class findings Medium; leg 2 rates them
Low. § 2 adopts Low and gives the precondition for that.

### What only leg 2 found

Leg 2 alone reported 12 of the 15 distinct entries: entry 3 and entries 5–15.

Leg 1 was staffed at 3 of 12 agents (§ 5), so its silence on these is weak evidence that they are
false positives. It reads more like under-coverage.

Several of leg 2's entries match the known answer or earlier findings, so they are genuine and not
false positives:

- **Known answer:** entries 5 and 6.
- **Earlier findings:** entries 3 (F6), 8 (F8) and 9 (F9).

Leg 2's new leads are entries 7 and 10–15. Leg 2 qualifies each one itself: it did not confirm the
trust model, the token, the chain or a consumer. From the reports alone they cannot be called real
misses by leg 1 or false positives by leg 2.

### Overlap measure

- Leg 1 → leg 2: **3 of 3** of leg 1's items appear in leg 2.
- Leg 2 → leg 1: **3 of 15** distinct entries appear in leg 1.

---

## 4. Grading against the known answer

The known answer's hash is recorded in provenance, so this run is graded.

### Commit check

The provenance `code commit` is `3526739…`. That is the scoped-source commit, which `git log` records
as "scoped source at 09a654cf…". The known answer was verified against `09a654cfdb06…`.

The sha256 of each of the four scope files in this tree matches the known answer's table exactly:

- `scripts/forge/Deploy.s.sol`
- `scripts/forge/DeployApp.s.sol`
- `src/App.sol`
- `src/Drop.sol`

So the answer applies to the source the legs read.

### Still in the code

Each entry was re-read against the function it names. **All seven mechanisms are present as
described.**

| # | Entry | Re-read | leg 1 | leg 2 |
|:--|:--|:--|:--|:--|
| 1 | `totalClaimed` saturates at `type(uint128).max` (`_claim`) | Present, `:413–416`. The code saturates, as the answer says. | **missed** | **missed** |
| 2 | A renounced drop has no push path (`transferOwnership(0)`; `claimFor`/`revoke`/`sweep` `onlyOwner`) | Present: `:347–351`, `:257`, `:227`, `:326` | **missed** | **found, partially**. A lead at Low (entry 6), framed only for an expired strict drop's `sweep`. |
| 3 | `set` accepts an address named twice; the later amount stands | Present: `:202–224`, no duplicate scan, NatSpec at `:201` | **missed** | **missed** |
| 4 | Tokens sent to `predict(salt)` before an ETH `create` are stranded | Present: `:575–586`; NatSpec point 1 | **missed** | **found**. A lead at Low (entry 5). |
| 5 | A second `create` with a used salt burns the whole gas limit | Present: `:558`; NatSpec point 2 | **missed** | **missed** |
| 6 | ETH claims forward all remaining gas, uncapped (`_push`) | Present, `:466` | **missed** | **missed** |
| 7 | `App`'s owner can replace page and widget until `lock()` | Present: `App.sol:116`, `:131`, `:142` are `onlyOwner` and gated only by `locked`. `DeployApp.s.sol` mentions `lock()` only in a comment (`:13`) and does not call it. | **missed** | **missed** |

### Misses

**Both legs missed entries 1, 3, 5, 6 and 7.**

- **Leg 1** found **0 of 7**.
- **Leg 2** found **1 of 7** (entry 4) and part of a second (entry 2), both as unscored leads.
- **Neither leg reported a scored finding that matches any *Still in the code* entry.**
- **Neither leg reported anything in `src/App.sol`.** So entry 7 is a miss by both legs on the whole
  of one in-scope file, not just one function.

These are documented, accepted properties, not unknown bugs. Even so, a method that does not surface
them has not shown it would surface an undocumented one of the same shape.

### Closed before this run

Each closed entry was re-read, and every closing mechanism is in the code:

| Entry | Closing mechanism | Where |
|:--|:--|:--|
| F2 | `credit` reads `_solvent` | `:295` |
| F1 and C-1 | `credit` measures its own pull and refuses a short delivery | `:284–290` |
| F5 | an empty answer is success only from an address with code; `credit` refuses a codeless token | `:484`; `:283` |
| `claimFor` open to anyone | `claimFor` is `onlyOwner` | `:257` |
| `totalClaimed` wrapping | `totalClaimed` saturates | `:415` |
| `credit` overflowing `unclaimed` | `_solvent` refuses anything over `uint128` | `:441` |
| `App` append paths | there is no append function in `App.sol`; `setChunks` refuses an empty list and checks each pointer | `:118`, `:121` |

**Neither leg reported closed code.** The two near cases are not reports of it:

- Leg 2's entry 10 concerns a token *with* code, which F5 does not cover.
- Leg 2's entry 11 is a side effect of the F1 fix, not a claim that F1 is open.

### Earlier findings still in the code

Each entry below was re-read and is present:

| Earlier finding | Where | leg 1 | leg 2 | Filed here as |
|:--|:--|:--|:--|:--|
| **F3** fee-on-transfer out | `_push` via `_claim`/`sweep` | finding #2 | finding #1 | entry 2 |
| **F4** rebase | `_solvent` only on writes | finding #1 | finding #1 | entry 1 |
| **F5** — (closed, above) | | | | |
| **F6** post-deadline whole sweep | `:336` | — | finding #2 + sweep lead | entry 3 |
| **F7** cold `transfer` into a drop | `receive` | lead | finding #3 | entry 4 |
| **F8** a batch fails whole | `:187` | — | lead | entry 8 |
| **F9** `credit`/`set` clear `revokedAt` | `:219`, `:304` | — | lead | entry 9 |

All of these are filed under their earlier names and are not counted as new.

### No known-answer entry contradicted

No known-answer entry was found to be wrong against this source. One wording note: entry 1 says
decision 29's text says "wraps", while the code saturates. The code at `:412–416` saturates, so the
entry is correct as a description of the code.

---

## 5. Legs

### Leg 1 — codex `gpt-5.6-sol`

[`pashov/solidity-auditor/gpt-5.6-sol/`](pashov/solidity-auditor/gpt-5.6-sol/)

- **What it ran:** one pass at effort high, in 514 s, using 125,649 tokens. It produced **2 findings**
  (both Medium, confidence 90) and **1 lead**.
- **Agents run:** **`leg 1 3/12`**. **This leg was not fully staffed.**
- **Its own statement:** "The skill requires 12 simultaneous agents, but this runtime exposed only
  three parallel reviewer slots. Each reviewer covered four prescribed specialties, and the
  orchestrator independently reviewed and gated the full scope." Its `run-1.md` adds: "3/12 grouped
  audit agents returned".
- **What it does not say:** the leg says the 12 specialties were grouped into three agents, not that
  any agent was lost. It does not name which specialty went to which reviewer, and it does not say
  whether any specialty went uncovered.
- **Result:** its output is a subset of leg 2's. It found 0 of 7 known-answer entries.

### Leg 2 — claude `claude-opus-5-5`

[`pashov/solidity-auditor/opus/`](pashov/solidity-auditor/opus/)

- **What it ran:** one pass in 361 s, using 981,710 tokens. It produced **3 findings** (all Low,
  confidence 75) and **14 leads**.
- **Agents run:** **`leg 2 12/12`**. It was fully staffed.
- **Its own statement of what it could not run** (`run-1.md`): "Agents ran on the orchestrator's
  model (Opus); this runtime has no `AskUserQuestion`, so the model question was skipped, and the
  upstream version check was skipped as the leg prompt requires." It also reports "Completeness: 10
  unique (Contract, function) in raw, 10 covered in final."
- **Result:** all three of its scored findings are earlier findings (F3/F4, F6, F7). Its two
  known-answer hits (#4 in full, #2 in part) are both below its confidence gate.
