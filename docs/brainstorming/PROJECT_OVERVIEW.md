# Drop — Project Overview

**Owner:** DNZN LABS
**Status:** Pre-implementation. UI mockup v0.1 exists (`drop-dapp.html`, built on the shipped Rake app's base by way of Runner's mock); no contract drafted, nothing deployed, nothing audited.
**Audience:** Engineering (human or agent) picking this up for implementation. This document says what it has to do and why, what's already been decided, and what's been learned. It does not prescribe the build.
**Siblings:** Rake (`../rake-distro/`, repo `dnznlabs/rake`) — push split. Runner (`../runner/`, repo `dnznlabs/runner`) — task queue. Same factory pattern, same renderer-contract assembly, same `theme.css` base, same app idiom (`ext()`, `tx()` preflight-then-send, `wctl`/`sctl`, visitor/owner/vault views, `#txs`). Runner's queues are Drop's first operator.

---

## 1. Problem

Every project eventually has to hand a specific list of addresses specific amounts: a season's contributor rewards, refunds on an over-subscribed mint, a contest's winners, grants, gas for new wallets, rewards a keeper earned. The list is tens to low hundreds of addresses, it changes while it's being assembled, and the recipients should come and get it rather than be pushed at.

The tooling for this is built for the other case. Uniswap's MerkleDistributor, Sablier Airdrops, thirdweb: a 32-byte root on chain, the list on IPFS or a server, a claim UI on a second domain. Right for a million addresses. Wrong for forty: the contract cannot say who is in it, cannot know what it owes, and changing one entry means re-rooting everything and invalidating every proof in the wild. Push-multisend (Disperse) solves a different problem and pays gas to addresses that may never come back.

The primitive underneath is small: a table of `address → amount` in the contract, funded before it's published, with one pull call. We want that as a factory-deployed, immutable contract with an on-chain UI — the Rake treatment.

DNZN LABS needs this twice: GRIT distributions to denizens, and a reward sink for Runner so runners collect across jobs with one claim instead of being paid per execute.

## 2. Goals

1. **One address per drop.** A project deploys a drop, seeds it, lists recipients. The address is the drop's identity and its record.
2. **The list is in the contract.** Readable by anyone from the same place the money is. No root, no IPFS, no file, no second domain.
3. **Solvent by construction.** The drop never owes more than it holds. Every write that could break that is refused by the contract, not by the UI.
4. **The claim is the whole recipient surface.** `claim()`: no arguments, no value, no approval, one transfer to the listed address. Nothing for a recipient to supply and nothing for a phisher to imitate.
5. **Owner-editable until frozen.** Add, set, revoke per address, cheaply, while the list is being assembled. Freeze turns the list from a promise into a record.
6. **Composable as a sink.** Another contract (a Runner queue) can credit recipients, funds arriving with the credit. One claim collects everything.
7. **Zero ceremony.** Connect → create → seed → paste a list → done. No accounts, no off-chain state.
8. **Minimal and immutable.** Single-file contract, factory + clones, no upgradeability, no admin keys, no DNZN infrastructure.
9. **Served from chain.** Dapp from a renderer contract's `html()`; docs from a second renderer; same split as Rake and Runner.

## 3. Non-goals

- Not for a million addresses. No Merkle root in v1 (see §6 for the v1.1 question). Listing cost is linear in recipients and documented as such.
- Not a vesting or streaming contract. One amount per address, claimable at once.
- No multi-asset drops. One drop, one asset (ETH or one ERC-20), fixed at create.
- No claim fee, ever. No factory fee on `claim`. (Factory fee on `create` is an open question, §6.)
- No timelock on owner actions. The owner is trusted with unclaimed funds until `freeze`; a revoke delay would notify the address being revoked.
- No cross-chain anything. Same address on many chains via CREATE2, each chain independent.
- No off-chain database. Activity and history are event logs, loaded after the snapshot.
- No fee-on-transfer or rebasing token support.

## 4. Users and stories

**Owner**
- As an owner I create a drop with a name, an asset, an owner address and an optional deadline, and get a deterministic address I can fund before deploying.
- As an owner I seed the drop (ETH with the create, or a token transfer to the address), then paste a list of addresses and amounts. The add reverts if I haven't seeded enough.
- As an owner I fix a mistake: `set` an amount, `revoke` an entry, before it's claimed. I cannot touch a claimed entry.
- As an owner I `freeze` the table when the list is final, so recipients can rely on it.
- As an owner I `sweep` the free balance any time, and the unclaimed balance after the deadline.
- As an owner I name an operator contract that may credit recipients into my drop.
- As an owner I transfer ownership (immediate).

**Recipient**
- As a recipient I open the drop's page, connect, and see exactly what's listed for me — or that nothing is.
- As a recipient I send `claim()` and receive my amount in the same transaction. I never approve anything and never send value.
- As a recipient who is a contract, I must accept ETH or an ETH claim reverts; my entry stays claimable.
- As anyone, I can `claimFor(address)` to pay a recipient's gas; it still pays them.

**Integrator**
- As a Runner queue, I'm set as an operator and call `credit{value}(runner, reward)` on each successful run instead of paying out directly. The runner claims once for everything.
- As a site, I embed the read-only widget to show a drop's roster and a visitor's status, linking to the contract page to claim.
- As Rake, a beneficiary that can't receive a push could be credited to a drop instead of locked (v1.1 of Rake, not v1 of Drop).

## 5. What's been decided

These were worked through and should not be relitigated without reason.

- **Table, not Merkle, in v1.** `address → amount` on chain. Per-address edits, contract-side enumeration and solvency are the product; a root gives up all three. Cost: ~22k gas per new entry, ~5k per update; 200 recipients ≈ 5M gas. Accepted and documented. Drop is for small, living lists.
- **Per-owner clone, not a global singleton.** Factory + PUSH0 minimal-proxy clones, CREATE2, sender-bound salt, lifted from multisig.software / Rake / Runner. Immutable args: token, owner. Funds isolated per drop; the address is the identity.
- **Solvency invariant.** `unclaimed` is the sum of live, unclaimed allocations and is maintained on every mutation. `add`/`set` revert unless `balance ≥ unclaimed + delta`. `sweep` moves only `balance − unclaimed`; after `deadline`, also unclaimed. Fee-on-transfer and rebasing tokens break this and are unsupported, not detected.
- **Nothing is additive except `credit`.** `add` reverts on an existing address. `set` overwrites explicitly. A pasted line twice is refused, not doubled. `credit` is additive because the funds arrive with it — see operators.
- **Owner is trusted for unclaimed funds. No timelock on revoke.** A delay gives the address being revoked notice to claim, which defeats revocation. `freeze()` is the trust signal: renounce edit rights permanently, cut off operators, claims continue. Frozen + no deadline = unclaimed held forever; the UI says so before you freeze.
- **Claimed is final.** Revoke after claim is impossible. The entry stays in the table, marked, as the record. A revoked address can be re-listed with `add`.
- **`claim()` carries nothing.** No fee, no value, no approval, no arguments. `claimFor(address)` for gas sponsorship. This is load-bearing: a factory that mints claim pages is a phishing kit the moment a claim can take money. The contract-hosted page is the one place a transaction originates; the widget never sends one.
- **Operators: `credit(to, amount)` and nothing else.** Owner-set, revocable, cut off by `freeze`. `credit` pulls `amount` in with the call (ETH `payable`; ERC-20 `transferFrom` from the operator) and increments the entry. Solvency holds by construction. An operator cannot `set`, `revoke`, `sweep`, `freeze`. The owner can still revoke a credited entry before claim — the drop's owner is sovereign over its unclaimed funds. Don't invent a second accounting class for credited entries.
- **ETH is first-class.** Pull is the right mode for refunds, contract-wallet recipients and gas seeding. ETH claims go through a gas-forwarding `call`, not `transfer`; a recipient that can't receive gets `PayFailed` and its entry stays claimable.
- **Enumeration is an enumerable set.** Parallel `address[]` + index map, swap-and-pop on revoke. Copy Solady's `EnumerableSetLib` pattern exactly; don't hand-roll it. `snapshot(offset, limit)` paginated. No unbounded loops in state-changing functions.
- **Deadline is optional and gates sweep of unclaimed.** Zero = claims open forever. Not a claim deadline per se: after it, claims still succeed until the owner sweeps. The UI warns at create when it's blank.
- **Ownership transfer is immediate**, behind Rake's acknowledgement-and-hold pattern. The drop's guarantees run to recipients, not to the owner.
- **Human labels on chain.** `name` per drop. No per-entry labels in v1 — addresses and amounts are already public and permanent; notes would make a payroll table out of it.
- **`snapshot()`** returns token, owner, name, deadline, frozen, balance, unclaimed, count, and a page of entries in one call. `allocationOf(address)` answers the recipient's one question without a signature. These two are the dapp's and the widget's entire read contract.
- **Widget is read-only.** Roster, totals, and — given `data-for` or a provider — one address's status. Its one control is a link to the contract page. It never sends a transaction. Same `Snapshot` as the page, templated RPC URL (no localhost in shipped copy).
- **UI follows the shipped Rake app, by way of Runner's mock.** `theme.css` (DNZN Base v1) verbatim with the accent hue changed; `src/drop.css` for what Drop adds; one chain per build with the wrong-chain notice; every address through `ext()`; every write through `tx()`; owner writes through `wctl` (calldata in the vault view), permissionless ones (`claim`, seed) through `sctl`; irreversible writes (`freeze`, transfer) behind acknowledgements and a 3 s hold. See `DESIGN_HANDOFF.md`.
- **Revert reasons are sentences.** Every custom error the page can provoke maps to one line, as Rake's `Model.revertMessage` does.

## 6. Open questions

- **Merkle bulk path, v1.1.** A second allocation source: `root` + `rootTotal` (owner-declared, enforced against for solvency) + `claim(amount, proof)`. Additive to the table ABI. Gate on whether proof verification and tree handling fit the html budget without bloating every page; if it drags a hashing lib into the table path, defer. **Decide after v1 ships, not before.**
- **Factory fee on `create`.** Rake's precedent decides; answer them together. Never on `claim`.
- **`credit` for ERC-20 drops.** `transferFrom(operator, drop, amount)` requires the operator to hold an allowance on the token for the drop. Fine for a contract operator that approves once at setup. Confirm Runner's ERC-20-reward story (it's ETH-only in v1) before designing further; ETH `credit{value}` is the v1 case.
- **Batch cap on `add`/`revoke`.** Arrays are unbounded by the contract; the block gas limit is the cap. Should the UI chunk at N? Measure gas per entry and pick N per chain.
- **Roster rendering past a few hundred.** The page shows 255 cells + a "+N" cell and paginates the ledger. Confirm `snapshot(offset, limit)` page size against RPC gas caps (~1,000 entries per call is a safe guess; measure).
- **ETH claim gas forwarding.** Forward all remaining gas to the recipient's `receive`? A griefing recipient burns only their own gas. Lean: forward all, document. Same question as Runner's; answer together.
- **Deadline semantics.** As decided, deadline only unlocks sweep. Should `claim` also refuse after it (`Expired()`), so "deadline" means what it says? Leaning no: a claim that still works after the owner forgot to sweep is kinder than one that doesn't. Confirm.
- **Name.** "Drop" is the working name. Collides with everything. Alternatives in the denizen register: Dole, Ration, Chit, Tab, Ledger, Till, Roster, Allot, Cut. `drop.wei` to be checked. Lockup `DROP DNZN LABS` in the mock.
- **Rake held-funds integration.** Rake's `release` gap (a beneficiary that can't receive is permanently locked) has a fix now: credit to a drop. That's a Rake change; note it there.

## 7. Constraints and limitations

- Contracts are immutable once deployed. Bugs are mitigated in the dapp or by redeploy under a new factory, never by upgrade.
- The table is public and permanent. Addresses and amounts remain in chain history. A revoke is a visible mark against an address. Say so, and don't add per-entry notes.
- Until frozen, the owner can revoke any unclaimed entry and sweep the free balance at any time. The UI shows the frozen state on every surface; the docs say "read it before you rely on it."
- Listing cost is linear in recipients. Mainnet at 200 entries is real money. Documented, not solved.
- A recipient that can't receive ETH can't claim ETH. Surfaced in the UI; the recipient's contract is the thing to fix.
- Fee-on-transfer / rebasing tokens violate the solvency assumption and are unsupported.
- Name resolution is always a mainnet call regardless of active chain. Bounded by a timeout, never blocks a write.
- The UI cannot use `localStorage` inside some preview sandboxes; in production it's fine and required for theme + recent list.

## 8. Research and findings

**Prior art**
- **Uniswap MerkleDistributor** — the canonical root-on-chain, list-off-chain pattern. Immutable list, constant deploy cost, claimant supplies `(index, amount, proof)`. Our differentiation: editable, enumerable, solvent, no proof to supply.
- **Sablier Airdrops (Merkle Instant / LL / LT)** — factory of Merkle campaigns, list pinned to IPFS by CID, tree built by Sablier's interface and API. Leaves aren't validated at the contract level; users trust the interface. The claim UI is on sablier.com. Closest in shape (factory + campaigns); opposite in where the list lives.
- **thirdweb AirdropERC20 / Disperse** — push-multisend. Owner pays all gas; no claim, no table.
- **TON airdrop guidance** — double-spend marker contracts per claimant. Interesting as a reminder that "claimed" state is the whole problem on sharded chains; irrelevant on the EVM.
- **Rake Distro / Runner** (siblings) — factory, clones, snapshot-as-data-contract, renderer-contract UI, on-chain labels, widget. Drop reuses all of it and inherits the multisig.software `SECURITY.md` lessons: singleton-funds trap (no `receive` on factory/implementation), sender-bound salt for pre-funded addresses, atomic-retry hazards.
- **multisig.software (Src Co / z0r0z)** — the architectural model for all three. One file, no imports, five audits.

**Design findings from this session**
- The solvency invariant is the differentiator, and it's cheap: one slot, maintained on every mutation, fuzzed. It's exactly what a Merkle distributor cannot offer. Lead with it.
- Owner-editable and Merkle are in tension: every edit re-roots. That, not gas, is why v1 is a table. A root can be bolted on later as an additive bulk source; a table cannot be bolted onto a root.
- Operators generalize the Runner integration. Don't special-case Runner; a `credit` role with funds-attached semantics makes Drop the claim layer for the whole family, and makes "additive" safe in the one place it appears.
- No claim fee is a security property, not a pricing choice. The argument for 8244 here is that the claim UI lives in the contract's trust domain, so the drop address *is* the verification. A claim that takes money undoes that.
- Revoke before claim, never after; no delay on revoke; freeze as the trust signal. These three together are the owner model, and they're simpler than Rake's timelock because the guarantees run the other way.
- The vocabulary that holds up: **drop** (contract), **entry** (one allocation), **recipient**, **operator**, **seed / add / set / claim / revoke / freeze / sweep** (verbs). "Allocation" and "credit" stay as contract-level words.

## 9. Artifacts in hand

| File | What |
|---|---|
| `drop-dapp.html` | UI mockup v0.1, assembled from the Rake/Runner parts. Landing, drops, one drop with the claim panel and the add/set/revoke drawer, create, docs with the widget sheet. The who-pill offers three demo identities: the owner, a recipient, and a signer on the owner vault. Every write walks `tx()`'s three status lines against demo data. |
| `src/theme.css` | DNZN Base v1 — Rake's `theme.css`, one hue changed (`oklch(.47 .09 190)` / `.58 .09 190`). |
| `src/drop.css` | What Drop adds: roster, claim panel, recipient rows, solvency strip, paste editor, widget sheet, the `.drop` rule drops, the `.hrow` mobile fix that is a base candidate. |
| `src/app.js`, `src/shell.html`, `build.mjs` | The script in Rake's idiom, the `layout.html` shell, and the concatenation. (The v0.1 mock was assembled by hand from these parts; `build.mjs` to be copied from Runner.) |
| `DESIGN_HANDOFF.md` | Design brief for the full UI pass. |
| `PROJECT_OVERVIEW.md` | This document. |
| `../rake-distro/`, `../runner/` | Siblings: contract draft, mockups, design base, handoffs. |

## 10. Definition of done (v1)

- `forge build` clean at `solc 0.8.34`, `optimizer_runs` high, no imports in the core file.
- Test suite covering at minimum: solvency invariant (`unclaimed == Σ allocation[live, unclaimed]`) fuzzed across every interleaving of add / set / revoke / claim / credit / sweep; enumerable-set consistency through add/revoke interleavings; `add` on an existing address reverts; `set` on a missing or claimed entry reverts; `add`/`set` past the free balance revert with the shortfall; `claim` vs `claimFor`, double claim, revoked, not listed; `sweep` bounded by free before deadline and unbounded after; reentrancy from an ETH recipient's `receive`; recipient that rejects ETH → `PayFailed`, entry still claimable; `freeze` makes every owner and operator mutation revert, claims still succeed; operator can `credit` and nothing else; `credit` with insufficient value / allowance reverts; CREATE2 address stability across chains; salt front-running rejection.
- Gas snapshot committed; per-entry cost of `add` documented per chain.
- At least one independent security review, findings dispositioned in a `SECURITY.md` in the multisig style.
- Deployed via SafeSummoner to Ethereum, Base, OP Mainnet, Mega, Robinhood, Sepolia, Base Sepolia at the same address.
- Dapp served from a renderer contract and mirrored at `dnzn.dev` and IPFS. Widget script published.
- First user live: a GRIT distribution to denizens or a State holder drop, owned by the Ops multisig. Runner's reward-sink integration as a second user once Runner ships.
