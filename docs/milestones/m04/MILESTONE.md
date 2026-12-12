# M04 — Testnets

Status: **done 2026-12-12** (§ Re-run at close-out, m04-t01, #128) · planned 2026-12-10 under the solo loop, so the unit of work is a
criterion and § Phases names the review class each was planned with · team loop since 2026-12-11,
16:00 CST, so work started after that is the engineer's, from a task issue, and merges by
`roles/product-owner.md`'s threshold

`RUNBOOK.md` executed for real on Sepolia (11155111) and Base Sepolia (84532), so that
`DropFactory`, its implementation, `App` and DNZN's first drop sit at the addresses M03 predicted on
two public chains; the page served from `App` through a gateway; and the Product Owner accepting it
from wallets, including an ERC-20 drop claimed by a wallet that is not his and the Ops vault claiming
through a proposal. It comes now because M03 made `src/` final and mined the salts against it. It
comes before M05 because every surprise met here is folded into the runbook before it runs where a
surprise costs money and, for an address, is permanent.

**Three things are fixed before anything is sent, and they are Phase 1.** The runbook as merged
is set to fail on gas at its first create on Sepolia, as `rake`'s did (criterion 3). The page would
be uploaded with four known defects and a batch cap above the per-transaction ceiling that M05's
chains appear to enforce (criterion 2). And the gateway the page
already names as its home, `drop.dnzn.dev`, does not exist (D1). Each is cheaper before the first
transaction than after: a page fix after the upload is another signing round on each chain.

Nothing under `src/` moves in this milestone. A `src/` byte is a new factory address and a new
mining run (decisions 14 and 38), which is M03 reopened.

## Acceptance criteria

Every command runs from the repo root through `devbox run --`, with `RPC` and `CHAIN_ID` set per
chain as `RUNBOOK.md` § 0 does. "Both chains" means Sepolia and Base Sepolia, every time.

Measured 2026-12-10 against `main` at `03f556f`, Sepolia at block 12,310,836 through
`ethereum-sepolia-rpc.publicnode.com` and Base Sepolia at block 70,042,149 through
`sepolia.base.org`. On both: the keyless proxy's code hashes to § 1's keccak; `cast code` at
`0x00d767F0555d73105703afc65F3AC15eDfC570C0` (factory), `0x0B63F03853535bF026407B74EC62B580CC35F5a1`
(implementation), `0x00a39330a4bc65aB9C86267daA595af4c88e66af` (`App`) and
`0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` (DNZN's drop) prints `0x`; step 1d's opcode probe
returns `0x…2a`; the Ops vault holds 45 bytes and answers `threshold()` 2, `ownerCount()` 4 and
`delay()` 900, with `nonce()` 22 on Sepolia and 24 on Base Sepolia. After `make setup` and
`forge build --force` on that commit, `FACTORY_HASH` and `APP_HASH` equal § 0's, so the mined salts
still hold. `git diff --stat 09a654c 03f556f -- src foundry.toml scripts app` is empty.
`drop.dnzn.dev` does not resolve. `gh issue list --label carried --label m04 --state open` prints
#66, #86 and #88. So criteria 2 to 11 fail today and 1 is open. Re-run rather than quote.

1. **Nothing is open before the first send.** D1 to D5 of § Needs from the Product Owner are
   recorded in `ROADMAP.md` § Decisions, numbered on from 42 in the order ruled, each with its date.
   `gh issue list --label decision --state open` prints nothing. Each door in § One-way doors
   carries its dated go line before the transaction it covers appears in `RUNBOOK.md` § Record.
2. **The page that ships is fixed before it is uploaded.**
   - *#86.* CF-6, CF-10, CF-16 and CF-19 are each fixed with a node test that fails without the
     fix, and `SECURITY.md` § Close-out — disposition is updated in the same PR.
   - *#66, the half no testnet can show.* `test/model.test.mjs` asserts a property, not a figure:
     for every verb and every block gas limit, the gas limit the page declares for a cap-sized
     batch is at most 16,777,216. The page declares none today: `app/src/wallet.js`'s `send` passes
     no `gas`, so the wallet sets the limit and no test can bound it. The fix is one of #66's two,
     chosen in the PR: the page sends `gas` on a batch, or the cap's ceiling becomes a stated
     fraction of 16,777,216. The test pins whichever it is and names the margin it assumes. Today `Model.batchCap` answers 239 `add` rows at any limit from 33,554,432 up (measured at
     120,000,000 and 199,804,689, the two testnets' limits), which #66 puts at 16,887,316 declared
     on its own measured ratio, before a wallet's margin. This is pinned in a test because **Sepolia
     does not enforce that ceiling**: its block 12,310,850 holds transactions declaring 50,000,000
     and 65,131,516 gas. In 81 sampled blocks each, the highest declared limit on Ethereum was
     16,666,666 and on Base 15,000,000, which is consistent with the ceiling there and is not proof
     of it.
   - *The freeze.* From the commit the first upload is built from until criterion 9's signoff,
     `git diff --stat <upload commit> origin/main -- app/` is empty, or a Run B is recorded in
     `RUNBOOK.md` § Uploads with its reason.
3. **The runbook is right before it runs.** Each of these is a change to `RUNBOOK.md`, reviewed
   before any broadcast, and the two-anvil rehearsal of M03 criterion 6 is re-run on the amended
   file at the commit that will be deployed, with the four addresses unchanged.
   - *Gas comes from the chain's node.* Steps 2, 3 and 4a send through `forge script` with no gas
     flag (`grep -c -- ' -g ' RUNBOOK.md` → 0), and forge sizes a create from its own simulation.
     The node's estimates, 2026-12-10, each create sent through the proxy:

     | create | anvil, § Rehearsed | Sepolia | Base Sepolia |
     |:--|--:|--:|--:|
     | the factory | 1,977,951 | 14,165,927 | 2,011,683 |
     | `App` | 1,568,671 | 11,062,789 | 1,595,907 |
     | a 24,000-byte chunk | 5,243,553 | 37,621,209 | 5,286,166 |

     The chunk row is a probe of random bytes at `MAX_CHUNK`'s default, not the real chunk. Sepolia
     asks about seven times the simulation, which is how `rake`'s first Sepolia create failed.
     Step 1 reads `cast estimate` per create on the chain being deployed, each send carries a limit
     derived from that reading, and step 1h's gate uses the same readings instead of `WRITER_GAS`.
     `CREATOR_GAS` has no reading until the factory exists, so step 6 re-reads it with
     `cast estimate` after step 2 and gates on that. What makes Sepolia price a create this way is
     not established here. Step 1 records it, and Phase 5's list for M05 says whether any M05 chain
     both prices creation so and enforces 16,777,216: there a 24,000-byte chunk at 37,621,209
     cannot be sent, and the factory at 14,165,927 fits only without step 1h's quarter.
   - *Both verifiers.* Step 5 names Etherscan alone (`grep -ci sourcify RUNBOOK.md` → 0). It gains
     Sourcify, a read-back from each verifier's own API with the expected answer beside it, and
     `cast upload-signature` for the clones, which no verifier reports as verified.
   - *The vault is read before it is asked.* Step 1 reads `getOwners()`, `threshold()`, `delay()`
     and the vault's internal `nonce()` from the chain (`grep -c 'getOwners' RUNBOOK.md` → 0).
   - *Step 4c stands alone.* It reads "as `rake`'s `RUNBOOK.md` § 4b and 4c"; the proposal, the
     digest check and `executeQueued` are written here in full.
   - *Step 6 proves who sent it.* Before the send, the salt's top 20 bytes equal `$CREATOR`; after
     it, `cast tx <hash> from` equals `$CREATOR` (`grep -c 'cast tx' RUNBOOK.md` → 0). `rake`'s
     first testnet `create` went out from the wrong account and was recorded as the Creator key's.
   - *Step 6 has testnet values.* § 0 says the drop's name, asset, deadline and `strict` are
     decided in M05; the testnets take D4's.
4. **The four addresses carry code on both chains, and they are M03's.** On both chains:
   `cast code` at the factory is 1,142 bytes; `implementation()` answers
   `0x0B63F03853535bF026407B74EC62B580CC35F5a1`; `cast code` at `App` equals
   `forge inspect App deployedBytecode`; `App` answers `owner()` the Ops vault, `version()` `v1.0`
   and `locked()` `false`; `predict($DNZN_SALT)` answers `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3`
   with 45 bytes of code there, `owner()` the Ops vault and `version()` `v1.0`. Every transaction
   hash and `gasUsed` in § Record is read with `cast receipt`, and the commit § Record names builds
   to § 0's two hashes.
5. **Verified on both verifiers.** For `DropFactory`, `Drop` and `App` on both chains, Etherscan's
   `getsourcecode` names the contract and Sourcify answers `exact_match`: six of each, with the
   twelve reads in § Record.
6. **The document on chain is the build, and the gateway serves it.** Per chain, `make chain-doc`
   prints `inflated sha256` equal to `sha256sum app/dist/index.html` and `widget sha256` equal to
   `sha256sum app/dist/widget.js`, after `make dapp-nodev` at the upload commit. The gateway is
   D1's: its deploy run is green against the file hashes its workflow pins, and a browser opened on
   each chain's URL shows the featured drop with the figures `snapshot(0, 0)` returns to `cast call`
   at the same block. A `curl` of the URL is not the check, since it sees the gateway's shell.
   What w3link answers for each chain is recorded and is not required: it answers 400 for Sepolia
   today, measured on `rake`'s `App`.
7. **#88 is closed by a statement someone can check.** `SECURITY.md` § Threat model says what a
   visitor is promised about the bytes they run, as D2 rules it; the same sentence is in `README.md`
   and `#/docs` wherever the page's URL is given; `RUNBOOK.md` § Uploads carries each upload's
   `html()` and `widget()` sha256 per chain, with the command a visitor runs to compare. FE-15's
   CSP is in the same PR or has its reason there. CF-1's row, which is R-26's
   in the close-out, no longer reads `accepted → M04`.
8. **The caps hold against the public endpoints, and #66 closes.** For each chain, in
   `docs/REFERENCE.md` § Gas: the block gas limit; `cast estimate` from the owner of a funded drop
   for one cap-sized `add`, `set` and `revoke` through the page's `PUBLIC_RPC`, the rows `set` and
   `revoke` need having been added first; and `snapshot(0, 50)` on that drop through the same
   endpoint, with the largest `limit` it answers. The estimate is the measurement: no cap-sized
   batch need be sent. Either the caps and `PAGE` hold or the constants change, re-pinned in
   `test/model.test.mjs` and `test/docs.test.mjs` with `#/docs` re-stated.
9. **Accepted from wallets, and signed off in writing.** Through D1's URL, never `localhost` and
   never `?rpc=`.
   - *Scripted first.* A committed driver opens the served page on both chains without a wallet and
     asserts the rows a script can vouch for: the featured drop's figures, the roster, `#/docs`,
     both widget forms, and the same rows with `eth_getLogs` refused. It exits non-zero on the first
     miss and has one row that must fail. It passes before the wallet session starts.
   - *Who sends what.* Ruled by Denizen on 2026-12-11, in session, as `rake`'s was run: the
     engineer sends every wallet row a script can send, then stops at the rows that are his. Her
     rows go out from her EOA, `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`, through the served
     page in a headless browser with an injected provider (`rake`'s `tools/uat`, ported), so each
     is the page's own transaction. Two rows are sent with `cast` because the page has no control
     for them, and the record says so beside the hash: the operator's `credit`, since the page
     names operators and never acts as one, and the `create` of the drop that is swept, since the
     page refuses a deadline under a day. So are three sends that set a row up and are not rows:
     the faucet mint, the token paid into the drop, and the stranger's gas. His are the second signature on the
     vault's claim, the desktop run, the phone run and the signoff, and nothing else. The driver prints each row it stops at and what it
     waits for.
   - *An ERC-20 drop, claimed by a stranger.* The engineer's. On Sepolia, from the page: a drop of
     D4's token created by her EOA, a row added for a wallet that is neither the owner, the Creator
     key nor a vault owner, and that wallet's `claim()` sent from the page. The stranger is a key
     generated for the run and funded for one transaction. It cannot be her EOA or his UAT wallet
     `0x357836fFcB45307FA7ff2A574F505753c961902B`: the vault's `getOwners()` on Sepolia, read
     2026-12-11, lists both. Afterwards `allocationOf` reads claimed equal to allocated and the
     wallet's token balance rose by that amount.
   - *The Ops vault claims through a proposal.* On Sepolia, the vault is a row of an ETH drop the
     engineer created; one proposal to the drop with value 0 and data `cast sig 'claim()'` is
     signed, queued and executed. The engineer proposes and signs first, on his word in session;
     **the second signature is his**; after the 900 seconds the engineer sends `executeQueued`,
     which anyone may call. Afterwards `allocationOf(<vault>)` reads claimed equal to allocated
     and the vault's balance rose by the entry. This is the first real `executeQueued` in this
     project: M03 rehearsed the `batch` by impersonation and nothing else of the vault's.
   - *Every write control once.* The engineer's, on drops her EOA owns. On Sepolia: `create`, `add`
     through the paste editor, `set`, `revoke`, `setOperator` and a `credit` from that operator,
     `claimFor`, `freeze`, and `sweep` on a drop whose deadline has passed. On Base Sepolia:
     `create`, `add`, `claim`. DNZN's drop, whose owner is the vault, shows calldata with its
     target beside it (CF-16).
   - *What only a device can vouch for.* **His.** One run from a desktop browser wallet and one
     from a phone wallet over `https:`, each connecting and sending one `claim()` on a row the
     engineer's run added for an address he names, with the
     platform and wallet recorded and rows not run counted apart.
   - Every transaction hash is under § Phases, Phase 4, and the signoff is a dated line there. The
     milestone is not done while it is absent.
10. **The runbook is amended by what happened.** Every deviation met on a public chain is a change
    to `RUNBOOK.md` in the same PR as its record. § Record holds one table per chain, § Uploads one
    row per upload, and § Which run is this one line per walk. After the last amendment the
    architect follows the file cold on two anvils and names any command that needed another
    document; the answer is none.
11. **Carried out and clean.** `gh issue list --label carried --label m04 --state open` prints
    nothing: each of #66, #86 and #88 is closed by the PR that meets its criterion, and anything
    new is closed or relabelled `m05` with a one-line reason. `README.md` § Release Info names the
    testnet addresses and both verifiers' links. `forge test`, the node tests, `make slither` and
    `make security-tests` pass on the final `main`, `git diff --stat 09a654c -- src/` is empty, and
    CI is green on the merge commit.

### Re-run at close-out, 2026-12-12

On `m04/t01-close-out` over `main` `98d7a28`, through `devbox run --`; chains read through each
chain's `PUBLIC_RPC` (`ethereum-sepolia-rpc.publicnode.com`, `base-sepolia-rpc.publicnode.com`) at
Sepolia block 12,324,389 and Base Sepolia block 70,917,802 onward. `src/` is `09a654c`'s
(`git diff --stat 09a654c 98d7a28 -- src/` empty) and `app/` is the last upload's.

1. **Holds**, scoped to M04 by m04-t01's amended step 3 (#126). `gh issue list --label decision
   --state open` prints #120 and #122, both M05's (read 2026-12-12 after #126 and #127 merged), and
   `gh issue list --label decision --state open --json number,labels --jq
   '[.[]|select(all(.labels[].name; .!="m05"))]|length'` prints 0. D1 to D5 are decisions 44, 45, 42,
   46 and 43, each dated. Every door's go line was committed before its first transaction: door 1 at
   22:34 CST on 2026-12-10 (`06dbb8f`), before step 2's record at 23:52 (`081d17a`); doors 3 and 4 at
   23:27 (`2db11c7`), before steps 5 and 6 at 00:28 and 00:33; door 5 at 07:12:34Z on 2026-12-11
   (`2e24a20`), five seconds before the gateway's first deploying run. Its run at 04:54Z was
   verify-only.
2. **Holds.** #86 closed by #91: CF-6, CF-10, CF-16 and CF-19 each have a test in
   `test/fixes.test.mjs`, and `SECURITY.md` § Close-out — disposition carries them. #66 closed by
   #109: `test/model.test.mjs`'s `fitBatch: over 2²⁴ or half the block, a smaller count that then
   fits` bounds every declared limit by min(16,777,216, block/2). The freeze:
   `git diff --stat 15f1569 98d7a28 -- app/` is empty, and the two uploads after Run A's
   (`b146e8e`, `15f1569`) are Run Bs with their reasons in `RUNBOOK.md` § Uploads.
3. **Holds, not re-run.** The rehearsal at the commit Run A deployed is #96's walk at `2989446`
   (`RUNBOOK.md` § Rehearsed on anvil, Run A's commit): every `sh` block on two fresh anvils, step 1f
   printing M03's four addresses on both, the page and widget read back equal to the build. The
   amendments since are criterion 10's to follow.
4. **Holds.** On both chains: the factory has 1,142 bytes of code, `implementation()` answers
   `0x0B63F03853535bF026407B74EC62B580CC35F5a1`, and `cast code` at `App` equals
   `forge inspect App deployedBytecode`. `App` answers `owner()` the Ops vault, `version()` `"v1.0"`
   and `locked()` `false`. `predict($DNZN_SALT)` answers `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3`,
   which has 45 bytes of code, `owner()` the Ops vault and `version()` `"v1.0"`. All 43 transaction
   hashes in § Record have a receipt with `status` 1 and the `gasUsed` the record gives. The other
   ten 32-byte values there are digests and `cast keccak`s, not transactions. At `98d7a28`,
   `forge inspect` gives `FACTORY_HASH` `0x2eb9fd5f…c5b5b5c` and `APP_HASH`
   `0xb25f7263…bf068dc`, both § 0's.
5. **Holds.** Twelve reads: Etherscan's `getsourcecode` names `DropFactory`, `Drop` and `App`, and
   Sourcify answers `exact_match` for each, on both chains.
6. **Holds.** At `15f1569`, the last upload, `make dapp-nodev` builds `index.html` `bfc32188…0ddec`
   for Sepolia and `e7e6d9c1…8c101` for Base Sepolia, and `widget.js` `9bac61bd…06e5e` for both.
   `make chain-doc` prints the same `inflated sha256` and `widget sha256` on each chain. The gateway's
   deploying run is green against its pinned hashes (run 48734447525, `2e24a20`). Opened in Chromium
   through `drop.dnzn.dev` on each chain, the page shows the featured drop with `snapshot(0, 0)`'s
   figures at the page's block (`tools/uat/run.mjs read`, PASS on both, with the control row
   failing). w3link answers 400 for Sepolia and 200 for Base Sepolia.
7. **Holds.** `SECURITY.md` § What a visitor is promised carries decision 45's statement, and its
   first sentence is in `README.md` and in the page's `#/docs`. `RUNBOOK.md` § Uploads has both
   sha256 per upload per chain and the visitor's command. The CSP is `app/csp.mjs`, pinned by
   `test/csp.test.mjs`. CF-1's row reads `accepted`. #88 was closed by the architect, citing #92.
8. **Holds.** Re-read through `PUBLIC_RPC` from the owner of `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9`:
   block gas limit 200,000,000 on Sepolia and 120,000,000 on Base Sepolia. Cap-sized estimates:
   `add` of 218 refused on Sepolia and 15,445,612 on Base Sepolia; `set` of 467 9,289,091 and
   5,871,694; `revoke` of 477 refused and 15,443,988. `snapshot(0, 50)` 422,065 on 882 rows and
   427,754 on 1,400. These are `docs/REFERENCE.md` § On the testnets' figures, except `add` on Base
   Sepolia, where 218 fresh addresses differ from the record's. #66 is closed.
9. **Holds.** The Phase 4 table has every engineer row, the vault's claim and both device rows, with
   platform and wallet (decision 48), and every hash in it has a `status` 1 receipt. The name check
   moved to M05 criterion 7 (decision 49). The dated signoff line is under § Phases, Phase 4.
10. **Holds.** The architect's second cold follow, at `455888f`, on two fresh anvils, Run A then
    Run B: no command needed another document, § Setting up an anvil closed the first follow's three
    gaps, and step 1f printed M03's four addresses on both chains
    ([#112](https://github.com/dnznlabs/drop/issues/112#issuecomment-7659175425)). `RUNBOOK.md` is
    unchanged from `455888f` to this PR's head. Three ordering gaps inside the file are carried to M05
    as #129.
11. **Holds.** `gh issue list --label carried --label m04 --state open` prints nothing: #66 and #86
    were closed by their PRs, #88 as in 7, and #116 was relabelled `m05` with its reason. README's
    § Contracts and Deployment Status give the testnet addresses, with Etherscan and Sourcify links
    for all three contracts on both chains. Suites at `98d7a28`: `forge test` 163 passed in 17
    suites; `node --test test/*.test.mjs` 322 passed; `make slither` 0 results; `make security-tests`
    113 quoted names, all in a suite of 133. `git diff --stat 09a654c 98d7a28 -- src/` is empty.
    CI: `ci` doesn't run on a Markdown-only change. It last ran on `77774da` (success), and
    `git diff --stat 77774da 98d7a28 -- . ':!*.md'` is empty. `security-tests` on this PR's merge
    commit is read when the merge lands.

## Out of scope

- **Any mainnet**, and DNZN's real drop: its asset, deadline, `strict` and table are **M05**'s.
  The testnet drop at the same address takes D4's values and binds nothing there.
- **Any byte under `src/`.** A finding that needs one reopens M03 and is a ruling, not a criterion
  here.
- **`App.lock()`, a renounce, any owner change** on `App` or on DNZN's drop. `RUNBOOK.md` § Not in
  this runbook holds.
- **The repository going public.** Criterion 5 publishes the three contracts' source and nothing
  else (D5). The page's footer links its build commit on GitHub (decision 30), and that link
  answers 404 to anyone outside the organisation until the repository is public: accepted on the
  testnets, an **M05** go/no-go input.
- **A mirror at dnzn.dev and IPFS**, the paid review, MegaETH and Robinhood Chain: **M05**.
- **The widget on a host we do not serve.** `rake` proved the embed path and the gateway serves a
  static copy; one row of criterion 9's driver reads it, and a third-party host is M05's if wanted.
- **A native `web3://` client.** Recorded if tried, not required.
- **Runner's reward sink** and the Merkle path: `ROADMAP.md` § Order and § Not on the roadmap.

## Needs from the Product Owner

Asked in session, as M03's were, and **all five are ruled** (2026-12-10, in session; decisions 42
to 46). D1, D2 and D4 carried a default and D3 and D5, each a door, had none. Each door's go line
under § One-way doors is still its own.

| # | Question | Options, with cost | Recommendation and default |
|:--|:---------|:-------------------|:---------------------------|
| **D1** | Which gateway does criterion 6 name? | (a) `drop.dnzn.dev` through `gw44`, deployed from this repository by the workflow `rake` calls: costs a DNS record, the Pages settings and one workflow file, and is the address `app/src/model.js` already compiles in as `GATEWAY_HOME`. (b) w3link alone: costs nothing and fails on Sepolia today, where it answers 400. (c) a throwaway test hostname: works, and leaves the page's own chain links pointing at a host that does not exist. | **(a).** **(a), ruled 2026-12-10.** Decision 44; the DNS record and the Pages settings were set the same day: `drop.dnzn.dev` is a CNAME to `dnznlabs.github.io`, and Pages builds from Actions with HTTPS enforced |
| **D2** | What does M04 promise a visitor about the bytes a gateway serves (#88)? | (a) the boundary `rake` decision 53 drew, stated here in Drop's own words: the gateway a visitor chose is who they trust; `drop.dnzn.dev` is static files that inject nothing, built by a pinned workflow; each upload's sha256 is published so anyone can compare; a native client or a self-run gateway is the authenticated path. Costs three paragraphs and a table. (b) the same plus a CSP carried in the document itself (FE-15): narrows what an injected script can reach where the gateway leaves the bytes alone, and costs a build change and a re-test of every inline script. (c) stop publishing hosted gateway URLs: most visitors then cannot open the page. | **(b) if the CSP fits without restructuring the bundle, otherwise (a) with the reason recorded.** **(b), ruled 2026-12-10,** with (a) the fallback as recommended. Decision 45 |
| **D3** | Are the address family and its owner final? Asked again, as M03's D3 and D4 require. | The prefixes `0x00d7…` and `0x00a3…` (decision 38), the Ops vault as `App`'s owner and `v1.0` (39, 41), and `…0001` for DNZN's drop (40). Free to change until the factory's first broadcast: a re-mine and a rehearsal. Afterwards a change is a second address family on every chain. | **Keep all four, ruled 2026-12-10.** Decision 42 |
| **D4** | What does step 6 create on the testnets, and which token does the ERC-20 drop hold? | *The drop:* (a) `DNZN // TESTNET DROP`, ETH, no deadline, not strict: reads as a test on an explorer and lets the vault-owner controls be exercised. (b) the anvil rehearsal's placeholder: a nonsense name at DNZN's address on two public chains. *The token:* (a) a 6-decimal faucet token already on Sepolia, its address read from the issuer on the day: exercises a real token's decimals and return values. (b) the repository's own mock, deployed by the writer key: no dependency, and only as real as we made it. | **Drop (a), token (a).** **Drop (a), token (a), ruled 2026-12-10.** Decision 46 |
| **D5** | May the three contracts' source be published to Etherscan and Sourcify while the repository is private? | (a) yes, on the testnets: the source is public from then on, permanently, under the licence in its header. (b) not until the repository is public: criterion 5 and M04's close wait for M05's going-public work. | **(a).** The bytecode is public from the first broadcast either way, and wallets decode calls through Sourcify. **(a), ruled 2026-12-10.** Decision 43 |

**Keys and funds.** Gas is the node's estimate, read 2026-12-10; the base fee read the same day was
661,226 wei on Sepolia and 5,000,000 wei on Base Sepolia. Each figure is re-read at step 1's gate.

| key | signs | Sepolia | Base Sepolia |
|:--|:--|:--|:--|
| the writer, his to name | steps 2, 3 and 4a, and D4's mock if chosen | about 136.4M gas: 25.2M for the two creates, measured, and 111.2M for four chunks, **an estimate** scaled from the 6,000, 12,000 and 24,000-byte probes to M03's 60,837-byte page and 9,953-byte widget. 0.2 ETH covers it with a quarter over up to a 1.1 gwei base fee | about 19.3M gas on the same basis, plus the L1 data fee, **not measured**. 0.02 ETH |
| the Creator key | step 6's `create`, 117,743 gas on anvil | holds 0.00998 ETH, nonce 1 | holds 0.00999 ETH, nonce 1 |
| the engineer's EOA, the stranger's key and his wallet | criterion 9 | the engineer's holds 0.1010 ETH, read 2026-12-11; D4's token from its faucet; his wallet needs gas for two claims | the engineer's holds 0.0243 ETH, read 2026-12-11 |

**The stop rule:** `GAS_CEILING` is set before step 1 on each chain, and a base fee above it defers
the send rather than widening the budget.

Also his:

- **The Creator key's backup, confirmed before step 6 runs anywhere**, recorded as the fact, the
  date and the channel. Where `rake` already holds that record for the same key, its date is cited.
  *Confirmed:* a paper backup, three copies, each in a safe; Denizen, 2026-12-10, in session.
- **An Etherscan API key** in the environment for step 5, never committed.
- **The DNS record and the Pages settings** for D1, both admin-only.
- **Signing rounds.** Two signatures and a 900-second wait each: one `batch` per chain for the
  upload, one more per chain for any Run B, and criterion 9's vault claim on Sepolia. Three at the
  least.
- **Criterion 9's three rows that are his, and the signoff line**: the second signature on the
  vault's claim, the desktop run and the phone run.

## Phases

In order, and each must finish before the next starts. The class is the solo loop's review class:
Units started after 2026-12-11, 16:00 CST run the team loop and carry no class.
**A** merges on CI green with the criterion's output on the PR, **B** halts for the architect's
review, **C** needs that review and a go line under § One-way doors.

### Phase 1 — Before anything is sent

Leaves a page, a runbook and a gateway configuration that are each final, and every ruling recorded.

| Unit | Criterion | Class |
|:-----|:----------|:------|
| D1 to D5 ruled and recorded | 1 | B, a change to scope |
| #86's four fixes and #66's property test | 2 | A |
| The threat-model statement and FE-15 | 7 | B, it changes what a document claims |
| The runbook's six amendments and the re-rehearsal | 3 | B |
| `gw44`'s configuration and workflow, run with `verify-only` | 6 | B, a workflow file is reviewed against a run |

### Phase 2 — The runbook, for real

Sepolia end to end, its record committed, then Base Sepolia. Sepolia goes first because it is where
the gas surprise is.

| Unit | Criterion | Class |
|:-----|:----------|:------|
| Run A steps 1 to 4 on Sepolia, then on Base Sepolia | 4, 10 | C |
| Step 5 on both chains | 5 | C |
| Step 6 on both chains, from the Creator key | 4 | C |

### Phase 3 — Served

| Unit | Criterion | Class |
|:-----|:----------|:------|
| The gateway deployed and read from a browser on both chains | 6 | C, it changes what a live domain serves |
| The caps and the page size against the public endpoints | 8 | A |

### Phase 4 — Accepted from a wallet

| Unit | Criterion | Class |
|:-----|:----------|:------|
| The driver, passing on the served page without a wallet | 9 | A |
| The engineer's wallet rows, sent through the driver from her EOA, with their hashes | 9 | A, the engineer's PR; the architect reads the hashes against the chain |
| The second signature, the two device runs and the signoff | 9 | his |

**The driver's run, 2026-12-11/12** (`tools/uat`, #112), through `https://drop.dnzn.dev/`. Every
hash below was read back with `cast receipt` as `status` 1; *page* means the served page sent it
through the injected wallet, *cast* that the page has no control for it.

- **No wallet** (`node tools/uat/run.mjs read`), both chains, PASS: the featured drop's figures
  against `snapshot` at the page's block, the roster of a 50-row page, `#/docs` and both widget
  forms, the same with every `eth_getLogs` refused, and the control row failing on a planted figure.

| row | chain | drop | hashes |
|:--|:--|:--|:--|
| ERC-20 drop, claimed by a stranger | Sepolia | `0x460cE34F1fBB3d21f9501A4E1C85c64e2116A937`, Aave's faucet USDC `0x94a9D9AC8a22534E3FaCa9F4e7F2E2cf85d5E4C8` | create `0xadd139571017d4b49154f4356893f776ab89a324fdbc5db16742330b70c62d8b` (page); faucet mint `0x651176e40347d1e0fbebf2adc5617920e8270e689f489c6579d701218ff7264f`, pay-in `0x5a66d492b3dbf9afd04ad6b8a9ee31617d541521501c300231e47556dbb732da`, the stranger's gas `0xf56e2ee2975f429a6905de59860817d61d34fe034a5fc750cb680ffd68a9e314` (cast); add `0x03b12c6db231945748b2808a1cffb3d933a4b1ec67f4ce7be8cf96fd147aa6e2` (page); claim `0xe54e4312add6f57d827c955c29d8c9aeb94ecdff019954aaf1ded3add22095e9` (page, from the stranger `0x73c312bd254df0d9BC7419712F88B9d8E438b808`): claimed equals allocated, 2.5 USDC, and its balance rose by that |
| every write control | Sepolia | `0xd8a096fBC08d2e5c645018f96606759818b89586` | create `0xa032b2889f6cb2a4ea37f1d3c999c712e4a2988cb3552d41bc37d1028806f1d7`, add `0x8e6814881214644ef5ac4c44b2f56c0c9590a183490e38be6d6b7722cd6f5428`, set `0x95b0a8df2d2d360af81ccf0c839a518842d537ec4ac36db642575debf16deb67`, revoke `0xc2f1e9b0d1e779376f6cbf549aa65ea7fcb02072a8264957e5ed814c5f78e1aa`, setOperator `0x30a341fdb99f1abef8d7351176294b15246c956e1e064eb54b11920dacf53d2e` (page); credit `0x333fcd15f8eb2ef0801c94272ef8ab91db47afac629be59f1525905cfe435374` (cast, from the operator, shown in the page's activity); claimFor `0xb4e90c236949be5682ac3fe787b2f54d0de2a065729cec9b49ca9a84bc9584b8`, freeze `0x47fca96b8fa2070d3f5bf54b9b194a5e47ce29f7719fb51354ee1ceee57893cb` (page) |
| sweep past the deadline | Sepolia | `0xE555e14d46E31aC9aa6adF7216a2CDa9c2b2e1f3` | create `0x2f646be956ebb5fac65e97e5b31f088b3a1174d6c02a13cf865276524412f99c` (cast: the page's create takes a deadline a day out at the least); add `0xffd80e3c4d033a082e8229e3853e17892299bbfda2a6034c399c82122905a4f3`, sweep `0x8e70b7b8609b727d4ccc6bcd7949443c28a7dc783a1d2fc71a5f7f67badf83c0` (page): balance 0 |
| CF-16 | Sepolia | DNZN's `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` | none sent: as a vault owner the page copied 68 bytes of `setOperator` calldata and printed `submit it to this drop, 0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` beside it |
| the vault's claim | Sepolia | `0x2460a855641c353fE97c65Af08E4139CCFeCf44F` | create `0x3756b82749a98aa867a788c65d906f288459fb1c9c04516cf45bf2a0ee1b2a93`, add `0xea70651d7b568e85f4adff1d4c8cfee6222d818b4241ded4c8cecd6743967bad` (page). Proposal: target the drop, value 0, data `0x4e71d92d`, nonce 25, digest `0xf1e353667d605cfe7c48faf1d3131d33ace4294c3e36cc285e5e823713eb8b4c`; queued by the second signer `0xbcd5daad1d14b9f4004fcccb8a70acc4d675991f69f5990ce4f14a6efdf5f605`, `executeQueued` `0x6d6e560ca22f19444bb06bfc232b45e935e98c551452daa64af56bddadba95e3` (cast): the vault received Ξ0.0002, its balance 0.04392 ETH at block 12,324,137 and 0.04412 ETH at 12,324,138, the `executeQueued` block |
| his device rows, for `0x5e21ac17394c4D22A82acB3168682198B9176aCD`; desktop MetaMask in Chrome, phone MetaMask on iOS | Sepolia | desktop `0x6AC371eE339DA836F0ef63BeC4877016CeF0Ed33`, phone `0xC929CCb778b9951f2Ed82Db38f311c44bcaf2074`, Ξ0.0001 each | desktop create `0x8726f78bf9db5bd8ae221738da3209d8a8ceb4301e72beaea4148afe133d3551`, add `0xf3f018e012a1ff48f30fe6866d88142fe068d111ef55b3fca2923a6163d7e50a`; phone create `0x42b0d2b9e80d4d81d7fbbd949da2d3138ad2b0c33fd78931d35b309e75aacc5c`, add `0xcd40df6d8a6cbc7e52098c4ef181b4f025800a26bc1cba1e1f648d28e34a97a1` (page); his claims, desktop `0xb6a81fe49e7b4941d7b2567820fc9f153a10f15acda64db62ccfa42f7bfec3fa`, phone `0x45f0b1da195dbbde1149282132192e770e5f67f4f66da25893314f0266a9912d` (page): both entries claimed in full |
| create, add, claim | Base Sepolia | `0x460cE34F1fBB3d21f9501A4E1C85c64e2116A937` | create `0x0e6c7b1aab57a9830211afc869986cd947d6cbbf623e06a08f33b803c303b555`, add `0xee7d82cf144fa255855b79e2696848afd66afd600bf5af30013800459f066378`, claim `0x611fc8b41fb98d0fa3a0bf56785c0f5fe466f731668b8ecc1df43c0f8d7c75be` (page) |

**Outside criterion 9's two rows, and counted as neither:** a third device run, MetaMask on Android,
2026-12-12 (#112). `set` raised his row on the desktop drop `0x6AC371eE339DA836F0ef63BeC4877016CeF0Ed33`
from Ξ0.0001 to Ξ0.0002, `0x1a2d868d960f40823bf9fe01533fa843a5db29e8726b8faceba5bf4b43c47112` (cast), and
he claimed the second Ξ0.0001 through the page, `0xed5dd635defc149cb988c0a441395d2f085b3df5284f8cdc665e31b463b1e878`.

**Signed off:** Denizen signed off M04 on 2026-12-12 (decision 49 moved the name check to M05).

### Phase 5 — Close-out

Criteria 1 to 11 re-run on the final `main` and recorded here; `ROADMAP.md`'s row dated; what the
runbook changed listed for M05.

**What `RUNBOOK.md` changed, for M05**, in the order merged (`git log --first-parent 03f556f..98d7a28
-- RUNBOOK.md`: 21 lines, six merges and fifteen direct commits):

- **#92** (decision 45): § Uploads gained one row per upload per chain, with both sha256, and the
  visitor's check, which needs no checkout. *M05:* each mainnet upload adds its rows, and the visitor's
  check is the hash a mainnet visitor compares against.
- **#93** (criterion 3's six amendments): step 1h reads gas from each chain's node, and every create is
  sent at twice its reading. Step 5 gained Sourcify, read-backs from each verifier's API and
  `cast upload-signature`. Step 1i reads the vault's owners, threshold, delay and nonce. Step 4c is
  written in full. Step 6 checks the salt's prefix before sending and `cast tx … from` after. § 0
  holds the testnets' values for step 6. *M05:* 1h's reading decides each chain's limits, 1i reads
  `delay()` 3600 on the mainnets, and § 0 needs M05's D5 values for step 6.
- **#96**: § Rehearsed on anvil, Run A's commit, the walk at `2989446`. *M05:* the walk to repeat at
  M05's deploy commit, on forks of each M05 chain (M05 criterion 2).
- **#99** (Run A's deviations): § 0 gained `FEATURED_SALT` and `settle`. Step 1a's dirty-tree check
  ignores `broadcast/`. Step 4a checks the page features DNZN's drop. Step 4c covers the multisig app
  submitting and executing. Run B also runs 1a, 1b and 1f. *M05:* each fixes a stop met on a public
  chain, so a mainnet run hits none of them.
- **The 15 Run A record commits** (`fef82b9`…`3628504`, 2026-12-10/11), pushed straight to `main`:
  § Record entries for steps 1 to 6 on both testnets. They change no step.
- **#105** (Run B at `b146e8e`): § Record for both chains. Step 1a's note: a chain's tracked
  `write-latest.json` must be restored before the next chain builds. *M05:* runs chain after chain
  from one checkout hit the same thing.
- **#110** (Run B for #106 at `15f1569`): § Record for both chains, and 1a's note corrected: restore
  straight after 4a's writes, before 4b, since 4b builds again. *M05:* the order to follow on every
  chain.
- **This close-out** (step 6): § Rehearsed on anvil, § Setting up an anvil, the vault and Creator
  setup the cold follow needed (#112). *M05:* M05 criterion 2 replaces the anvils with forks of each
  M05 chain, where the vault and the Creator key already exist, so its fork rehearsal needs
  impersonation, not this setup.

**Criterion 3's question for M05,** whether any M05 chain both prices creation as Sepolia does and
enforces 16,777,216 gas a transaction: **no measured chain does.** `docs/milestones/m05/MILESTONE.md`
§ Measured, 2026-12-12, priced a 24,000-byte create at 4,896,150 gas on Ethereum, Base and OP Mainnet,
4,896,323 on Arbitrum One and 4,896,150 on Robinhood Chain, against Sepolia's 37,229,846. Each of the
Ethereum, Base and OP Mainnet report 16,777,216 as their cap, and Arbitrum One and Robinhood Chain
about 50,000,000, so a `MAX_CHUNK` chunk fits under either. MegaETH prices the
same create at 248,785,859, and its endpoint answers an empty revert rather than a cap, so for MegaETH
the second half is **not measured**. Reading its per-transaction cap would settle it.

**Estimate, labelled as one:** `rake`'s M04 took twelve days and sixteen tasks, most of them page
work that Drop inherited already built. Expect Phase 1 to be the bulk of this one and Phases 2 to 4
to fit in two or three sittings, unless a testnet finding reopens the page.

## One-way doors

In the order they close. Each needs a go line here, dated, before its first transaction.

1. **The factory's first broadcast, on Sepolia.** It fixes the address family on every chain: the
   keyless proxy, `FACTORY_SALT` and every byte of the init code. What precedes it is M03's review
   of `09a654c` (tag `audit-2026-12-09`); afterwards a finding in `src/` is a disclosure or a new
   factory, never a fix. *Go:* Denizen, 2026-12-10.
2. **`App`'s first broadcast.** Its address holds the Ops vault and `v1.0` inside its init code
   (decisions 39 and 41). *Go:* with door 1.
3. **Publishing the source** to Etherscan and Sourcify (D5). It cannot be withdrawn. *Go:* Denizen, 2026-12-10.
4. **Step 6 on each chain.** The Creator key places `0xbFc7060a…E7209E3` once per chain, with D4's
   asset fixed at `create`; that address on that chain is never anything else. *Go:* Denizen,
   2026-12-10.
5. **The gateway's first deploy.** Reversible in itself, and listed because it is the first time a
   name of ours serves the page to anyone who has the link. *Go:* Denizen, 2026-12-11.

`App.lock()` is not approached.
