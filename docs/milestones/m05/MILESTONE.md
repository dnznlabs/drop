# M05 — Mainnet

Status: **done 2026-12-13** — deployed on Base and Ethereum, served through `drop.dnzn.dev`,
public at `v1.0`, accepted and signed off by Denizen (§ Phases, Phase 5). Closed with #116, #129,
#132 and criterion 8's cold read (#138) carried, and #137 out by decision 62 (decision 64).
Solo (decision 55): Denizen signs with both keys, the session prepares, reads back and records.

`RUNBOOK.md` executed on the mainnets, so that `DropFactory`, its implementation, `App` and DNZN's
drop sit at the addresses already live on Sepolia and Base Sepolia. The page is served from `App`
through `drop.dnzn.dev` (the mirrors come after mainnet, decision 58). The featured drop is live: DNZN's
`…0001` drop, `DNZN // DROP EXAMPLE`, is owned by the Ops vault, funded, and claimed by a wallet
that is not a vault owner (decision 51). It comes now
because M04 ran the runbook on two public chains and folded every surprise back in. Nothing under
`src/` moves, and the address family has been fixed since M04's first factory broadcast.

**Three things decide the rest, so they are asked first:** which chains (D1), who the first user is
(D2), and whether a paid review goes before the first mainnet broadcast (D3). D3 is the one that
could invalidate everything after it. After a mainnet factory broadcast, a finding in `src/` is a
disclosure or a new factory on every chain, never a fix.

## Measured, 2026-12-12

Read-only calls through each chain's public endpoint. Nothing was sent.

| chain | id | block gas limit | Ops vault `0x00c0…3F790` | keyless proxy | factory, `App` | a 24,000-byte create | the per-transaction cap an estimate reports |
|:--|--:|--:|:--|:--|:--|--:|:--|
| Ethereum | 1 | 60,000,000 | 45 bytes, 2 of 4, `delay()` 3600 | 69 bytes | no code | 4,896,150 | 16,777,216 |
| Base | 8453 | 40,000,000 | the same | 69 bytes | no code | 4,896,150 | 16,777,216 |
| Arbitrum One | 42161 | 1,125,899,906,842,624 | the same | 69 bytes | no code | 4,896,323 | 50,000,169 |
| OP Mainnet | 10 | 40,000,000 | the same | 69 bytes | no code | 4,896,150 | 16,777,216 |
| MegaETH | 4326 | 10,000,000,000 | the same | 69 bytes | no code | **248,785,859** | an empty revert |
| Robinhood Chain | 4663 | 1,125,899,906,842,624 | the same | 69 bytes | no code | 4,896,150 | 50,000,000 |
| *Sepolia, for comparison* | 11155111 | 200,000,000 | 45 bytes, `delay()` 900 | | live | **37,229,846** | 50,000,000 |

Sources and probes:
- The endpoints are `app/src/index.html`'s `PUBLIC_RPC` entries.
- The create probe is init code `0x615dc06000f3`, which deploys 24,000 zero bytes, sent through
  `eth_estimateGas`.
- The cap column is what an estimate of an endless loop (`0x5b600056`) reports.

**What this settles for M04 criterion 3's open question:** none of the four main chains prices
creation as Sepolia does. Their 24,000-byte create estimates within 200 gas of Base Sepolia's
(4,896,150), and Sepolia's is 37,229,846. So a chunk at `MAX_CHUNK` fits under 16,777,216 on all
four. MegaETH has a gas model of its own, about 51 times that figure on a 10-billion block. Its
public endpoint answers an empty revert, not a cap, so the runbook's gates and chunk size are
unproven there.

**The vault's `delay()` is 3600 on every mainnet**, against 900 on the testnets. Step 1i reads it,
so each signing round waits an hour.

## Needs from the Product Owner

Each item is also a `decision` issue, opened when this plan merges, and each ruling is recorded in
`ROADMAP.md` § Decisions, numbered on from the last decision M04 records.

| # | Question | Options, with cost | Recommendation, and the default |
|:--|:--|:--|:--|
| **D1** | Which chains, in what order? | (a) The four main chains (Ethereum, Base, Arbitrum, OP), Base first. Each costs a Run A, one upload round and one Run B round per page fix. (b) (a) plus Robinhood Chain: it measures like Arbitrum, and the page already names it in `PUBLIC_RPC`. That's one more round. (c) (b) plus MegaETH: its gas model needs its own runbook reading (248.8M for a 24,000-byte create) and probably a smaller `MAX_CHUNK`, which is a runbook task before it can run. | **(b), Base first.** Base priced creation like Base Sepolia, and its fees are the lowest, so the first mainnet surprise is cheapest there. MegaETH goes to M06 unless you want it now. **Default (b).** Phase 2 waits on this. |
| **D2** | Who is the first user, and what does its drop hold? | (a) A DNZN token distribution, on the chain the token lives on, owned by the Ops vault. (b) A drop for State holders, built from a snapshot of holders. That needs the snapshot's block and source agreed, and a table of possibly thousands of rows: about 70,700 gas a row, measured on Base Sepolia. (c) DNZN's own `…0001` drop made the first user, so the featured drop is the real one (see D5). | **(c) carrying (a):** the featured drop is the first user's, and the page features something real on launch day. The asset, chain and table are yours. **No default:** Phase 4 doesn't start without this. |
| **D3** | A paid review before the first mainnet broadcast (decision 16)? | (a) No. Launch on M03's two-model review, Slither and the 90-day alpha rule (decision 24). It costs nothing, and the exposure is DNZN's own funds while the first user is ours. (b) Yes, before Phase 2. That costs a vendor, weeks, and a new address family on every chain, testnets included, if it finds something that changes `src/`. (c) After launch and before any third-party user: a finding means a new factory, and earlier drops stay where they are. | **(a), with (c) as the trigger.** Order a paid review before a drop not owned by DNZN holds funds. **Default (a).** It gates Phase 2's first broadcast. |
| **D4** | Which key writes, and with what budget? | The writer pays steps 2, 3 and 4a. Measured on Base Sepolia (RUNBOOK.md § Record): about 3.6M gas for the two creates, plus about 15.9M for four chunks at today's page size. That's about 19.5M per chain, **an estimate** for mainnet. Base fees read 2026-12-12: Ethereum 0.054 gwei, Base 0.005 gwei, Arbitrum 0.020 gwei, OP 605 wei. At those, Ethereum costs about 0.0011 ETH. The L2s' L1 data fee on about 62 KB of chunks is **not measured**. The Creator key needs step 6's create, about 118,000 gas, on each chain. | **0.01 ETH per chain** on a fresh writer key that you name, which is about nine times the estimate at Ethereum's fee (0.00105 ETH), and leaves room for a fee spike and the L1 data fee nobody has measured. Plus the Creator key topped up per chain, and `GAS_CEILING` set per chain as on the testnets. The key and its funding are yours. **No default.** |
| **D5** | DNZN's mainnet drop at `…0001` (step 6): name, asset, deadline, `strict`? | The address doesn't depend on any of them (decision 40), but each chain's asset is fixed at `create`, forever. (a) Per D2(c): the first user's asset on its chain, and ETH with the same name elsewhere. (b) ETH everywhere, `DNZN // DROP`, no deadline, not strict, with the first user on a drop of its own. | **(a)** if D2 is (c), otherwise **(b)**. **Default (b).** It gates step 6 on each chain. |
| **D6** | Does the repository go public before the first mainnet upload? | (a) Yes. The page's footer links its build commit (decision 30), and that link answers 404 to everyone until then. It costs the going-public steps and the identity scan. (b) No: the footer link stays broken on mainnet. | **(a).** Going public is a one-way door; the hygiene checks precede it. **Default (b)** until you say go, and the footer's 404 is recorded. |

**Ruled 2026-12-12:**
- D1: (b), Base first, taken by default (decision 50). Narrowed to Base and Ethereum, Base first (decision 56).
- D2 and D5: the ETH example drop at `…0001` for the three team EOAs, Ξ0.001 a row, funded by the
  vault (decision 51). His row is his UAT wallet `0x3578…902B`, which also serves as criterion 7's
  name check once #126 adds it.
- D3: (a), with (c) as the trigger, taken by default (decision 52).
- D4: `dnzn-deployer`, with the Creator key for step 6, and he runs both (decision 53).
- D6: public after mainnet verification (decision 54).

The options above are kept as they were asked.

**Signing rounds, at the least:** one upload `batch` per chain, so four under D1(a) and five under
(b), each with two signatures and an hour's delay. Add one more per chain for every Run B. D2's drop
adds one round, and more if the vault calls `add` in batches.

## Acceptance criteria

Every command runs from the repo root through `devbox run --`, with `RPC` and `CHAIN_ID` set per
chain as `RUNBOOK.md` § 0 sets them. "Each chain" means each chain D1 rules.

1. **Nothing is open before the first send.** D1 to D6 are recorded in `ROADMAP.md` § Decisions.
   `gh issue list --label decision --state open` prints nothing. Each door in § One-way doors has
   its dated go line before its transaction appears in `RUNBOOK.md` § Record.
2. **The runbook is right for mainnet before it runs.**
   - Every item on M04's list for M05 (`m04/MILESTONE.md` § Phases, Phase 5) is either a
     `RUNBOOK.md` change or has a one-line reason it isn't.
   - § 0 holds D5's values for mainnet.
   - `deploy/chains.json` names the D1 chains. `RAKE_CHAINS` (`app/src/model.js`) is left alone:
     it lists the chains Rake's gateway serves, not Drop's, and #100 fixed the dead links that
     confusing the two caused.
   - The two-anvil rehearsal is replaced by a rehearsal **on anvil forks of each D1 chain**
     (`anvil --fork-url`), at the commit to be deployed. It prints the four addresses unchanged, and
     its `cast estimate` readings fall within 1% of the live chain's.
3. **The four addresses carry code on each chain, and they are M03's.** The same reads as M04
   criterion 4, with each transaction's hash and `gasUsed` read back with `cast receipt`.
4. **Verified.** For each of the three contracts on each chain: the chain's Etherscan-family
   `getsourcecode` names the contract, and Sourcify answers `exact_match`.
5. **The document on chain is the build, and `drop.dnzn.dev` serves it** (decision 58). Per chain,
   `make chain-doc` equals `make dapp-nodev` at the upload commit, as in M04 criterion 6. A browser opens the page
   with the featured drop's figures equal to `snapshot(0, 0)` through `drop.dnzn.dev`, in M04
   criterion 6's form: its deploy run is green against the pinned file hashes. Its served bytes are
   the gateway's shell, so a hash of them proves nothing.
6. **The example drop is live** (decision 51). On each chain, `…0001` answers `snapshot` with
   `DNZN // DROP EXAMPLE`, ETH, no deadline and not strict, and `owner()` is the Ops vault. Its three
   rows, Ξ0.001 each, were added by a vault proposal, it is funded by the vault, and `snapshot(0, 0)`'s solvency figures equal
   the rows' total. On one chain, the architect's row is claimed through the served page and read
   back with `cast receipt`. That EOA isn't among the vault's `getOwners()`, read on Base on
   2026-12-12, while Elanik's and his UAT wallet are. The claim is sent on his OK, like any send from
   the architect's wallet.
   - **One operator `credit` on Base** (decision 57). There is a USDC drop owned by his UAT
     wallet, and `isOperator(0x9a54…4529)` reads `true`. That EOA's `approve` and `credit` of 1
     USDC both have status 1. Afterwards, `allocationOf(0x3578…902B)` reads 1,000,000 allocated, and
     the drop's USDC balance rose by 1,000,000 in the `credit` transaction. His `claim()` of that row
     through the served page lands, and claimed then equals allocated.
7. **Accepted from wallets, and signed off in writing.** The driver's no-wallet rows pass on every
   D1 chain through `drop.dnzn.dev`. The Product Owner's desktop and phone rows run on one chain,
   with the platform and wallet recorded, not their versions (decision 48, M04). On Ethereum, a wallet holding his `.eth` and `.wei` names connects and the wallet pill shows its name (decision 17's order). This moved here from M04 criterion 9 on 2026-12-12 (decision 49). #116 is reproduced or closed. The signoff is a dated
   line under § Phases.
8. **The runbook is amended by what happened.** M04 criterion 10, unchanged. A second reader then
   follows the final file cold on the forks of criterion 2, and names no command that needed another
   document.
9. **Carried out and clean.** `gh issue list --label carried --label m05 --state open` prints
   nothing. `README.md` § Release Info and § Contracts name the mainnet addresses and verifier
   links. `forge test`, the node tests, `make slither` and `make security-tests` pass on the final
   `main`. `git diff --stat 09a654c -- src/` is empty. `ci` is green on the last merge that ran it
   (`ci.yml` skips Markdown-only changes), and nothing outside `*.md` has changed since then.

## Out of scope

- **Any byte under `src/`.** A finding that needs one is D3(c)'s trigger and a new factory, not a
  fix here.
- **`App.lock()`, a renounce or an owner change** on `App` or any drop. Branch protection is
  revisited at the go/no-go and isn't required.
- **Runner's reward-sink integration**, the roadmap's second user. It waits for Runner's mainnet and
  doesn't block this milestone.
- **MegaETH**, which goes to M06 (decision 50).
- **A real first user**, meaning a token distribution or a State-holder drop. The example drop is
  featured until one replaces it (decision 51).
- **The alpha marks' removal:** 90 days after this milestone closes (decision 24).
- **A Merkle source, or any M06 work.**

## Phases

Each phase finishes before the next starts.

### Phase 1 — Ruled and rehearsed

D1 to D6 ruled. The runbook amended for mainnet and rehearsed on forks of each D1 chain. The
gateway configured for the D1 chains with `verify-only`. Criteria 1 and 2.

### Phase 2 — Deployed

Run A on each chain in D1's order, the first chain's record committed before the next chain starts,
then step 5 on each and step 6 on each. Criteria 3 and 4. **Denizen runs every step that signs with
`dnzn-deployer` or the Creator key** (decision 53). The session prepares each run, reads it back
against the chain and writes the record (decision 55).

### Phase 3 — Served

The upload `batch` per chain and the gateway's mainnet deploy.
Criterion 5. The chunk writes are his, signed with `dnzn-deployer`. The session builds each vault
proposal, and the vault owners sign it.

### Phase 4 — The example drop

The `…0001` drop's rows added by a vault proposal the session builds, then funded and claimed.
Criterion 6. Then, on Base, the USDC drop and its operator `credit` (decision 57): his create and
`setOperator` from the page, the architect's `approve` and `credit` on his OK, and his claim.
Then decision 54's repository go/no-go.

### Phase 5 — Accepted and closed

The driver on each chain, his device rows and signoff, and the close-out. Criteria 7 to 9.

**Device rows** (criterion 7), verified by Denizen on mainnet, 2026-12-13:

| device | platform | browser | wallet |
|:--|:--|:--|:--|
| desktop | macOS | Chrome | MetaMask |
| phone | iOS | Chrome | MetaMask |

The UAT wallet's example-drop claim on Ethereum went through the served page
(`RUNBOOK.md` § The example drop's rows).

**The driver's no-wallet rows** (criterion 7), 2026-12-13, `node tools/uat/run.mjs read --roster
0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3 --control 0x0B63F03853535bF026407B74EC62B580CC35F5a1`
at `21acd84`, through `https://drop.dnzn.dev/` (Ethereum) and `/8453/` (Base): PASS on both. The
featured drop's figures against `snapshot` at the page's block, its three rows, `#/docs` and both
widget forms on footer commit `5c58f18`, the same with every `eth_getLogs` refused, and the control
row failing on a planted figure (here the implementation's empty snapshot, since the featured drop
is the only one on a mainnet). On Ethereum the roster and activity show `dxnzn.wei` and `lakos.wei`
in place of addresses.

**Criterion 9 on `main` at `8e114d0`:** `forge test` 163 passed, node tests 323 passed, `make
slither` 0 results, `make security-tests` 113 names all in the suite, `git diff --stat 09a654c --
src/` empty, `ci` green on `f95d84a` with only Markdown changed after it until `21acd84`.
`gh issue list --label carried --label m05 --state open` prints nothing.

**Carried out** (decision 64): #116, unreproduced on the mainnet phone row; #129 and #132, the
runbook's known gaps; #138, criterion 8's cold read, which follows them. #137 left by decision 62.

**Signed off** by Denizen, 2026-12-13, in session: "its released ... carry anything forward and
close out m05".

Tasks are written as each phase comes up, while the phase before it is still being built.

## One-way doors

In the order they close. Each needs a dated go line here before its first transaction.

1. **The first mainnet factory broadcast**, on D1's first chain. From then on, a finding in `src/` is
   a disclosure or a new factory on every chain. It comes after D3 and after M03's review of
   `09a654c`. *Go:* Denizen, 2026-12-12, Base then Ethereum (decision 56).
2. **`App` on each chain.** Its init code holds the Ops vault and `v1.0` (decisions 39 and 41).
   *Go:* with door 1.
3. **Step 6 on each chain.** DNZN's `…0001` drop is placed with D5's asset fixed at `create`, and
   that address on that chain never becomes anything else. *Go:* Denizen, 2026-12-12.
4. **The example drop, funded.** Real funds sit in an immutable contract, and only its owner's
   documented powers move them.
5. **The repository going public** (decision 54), after criterion 4's verification and the example
   drop's. It can't be withdrawn: what is public stays copied.
   *Go:* Denizen, 2026-12-13, frozen that day; before M05 closes (decision 63).
   *Flipped* 2026-12-13 about 07:40Z. Read back after: `pull_request_creation_policy`
   `collaborators_only` (set before the flip); private vulnerability reporting `enabled`; secret
   scanning and push protection `enabled`; fork pull request workflows need approval for
   `all_external_contributors`. The interaction limit is the organisation's, `collaborators_only`,
   expiring **2027-05-27**: renew it by 2027-05-20, or the door opens without M01.

`App.lock()` isn't approached.
