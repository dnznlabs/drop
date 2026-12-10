# Front-end adversarial review

## Execution constraints

This was a source-only review of the eight files named in the prompt. I did not launch a browser or headless runtime, and I made no network requests. The blind workspace contains no test suite, `README.md`, `audits/SCOPE.frontend`, contract sources, built artifacts, or broadcast fixtures, so I could not execute the Node tests named below or independently compare UI arithmetic with Solidity beyond contradictions and contract behavior stated by the in-scope front-end itself. I read every scoped file in full. No repository file was changed.

## Severity scale

- **Critical:** an attacker can cause arbitrary page behavior or wallet prompts, including direct loss, for ordinary visitors under a deployment threat the prompt says must be assumed.
- **High:** a practical trust-boundary failure can cause a wallet to send value or a transaction to an unauthenticated target, given compromise or control of one named dependency or build input.
- **Medium:** an attacker can make the UI authenticate or display false contract state, or can redirect value under a narrower/pre-existing condition, but the reviewed component does not itself complete an arbitrary theft.
- **Low:** a reachable mismatch or race blocks legitimate use, produces a wrong-account/wrong-state action, or predictably reaches a revert without normally losing principal.

## FE-01 — A gateway script that runs first owns the wallet UI and cannot be contained by this document

**Location:** `app/src/wallet.js:52` (provider discovery); the eventual privileged sink is `app/src/wallet.js:174`.

**Severity: Critical.** A gateway operator, compromised gateway, or intermediary able to prepend the script described in the review premise needs only to get a visitor to open that gateway copy and approve the transaction it presents. It needs no on-chain privilege and pays no on-chain cost. Because its code runs before the page in the same realm and origin, it can register capturing handlers, replace DOM methods, announce a counterfeit EIP-6963 provider before `discover()`, wrap an existing provider, rewrite displayed transaction details, or replace the document after these scripts render. The reviewed page later hands transaction parameters to the selected provider at line 174. No check performed by code in the same already-compromised realm can establish that the earlier code was absent.

The attacker-controlled value is the prepended script itself. Its path is: gateway mutates the response -> script executes before `index.html`'s scripts -> it controls browser globals/events/DOM and provider discovery at `wallet.js:52-66` -> the visitor sees attacker-controlled UI or the attacker invokes/wraps the real provider -> a malicious transaction reaches `eth_sendTransaction` at `wallet.js:174`. Shape checks, escaping, clone checks, and the inline-script build guard all run too late to constrain this actor.

**One-line reproduction:** prepend `<script>addEventListener('click',async()=>{let [from]=await ethereum.request({method:'eth_requestAccounts'});ethereum.request({method:'eth_sendTransaction',params:[{from,to:ATTACKER,value:'0x2386f26fc10000'}]})},{capture:true,once:true})</script>` to the served bytes, open the page, and click its first action.

**Fix closure requirements:**

- **Node test:** a document-local Node test is impossible: any verifier loaded in these bytes is equally replaceable by the earlier same-realm script. After adding an external trusted loading boundary (for example, a pinned native/web3 client or a separately trusted loader that verifies a signed/hash-pinned complete document before parsing), add `test/document-authenticity.test.mjs`; it must assert that a one-byte change and a prepended script both cause the *outer loader* to refuse the document before any document script executes.
- **Recorded browser steps:** start from a trusted copy of the proposed outer loader, configure a test gateway to return the exact uploaded document and confirm it opens; then configure the gateway to prepend the reproduction script, reload from a clean profile, click the same action, and record that the loader shows an integrity failure before the page or any wallet prompt appears. A recording that merely shows an in-page warning is not closure, because the prepended script can forge it.

## FE-02 — The same unauthenticated RPC vouches for target bytecode and preflight, while the wallet sends without checking either

**Location:** `app/src/index.html:703` (drop bytecode read); the send path is `app/src/index.html:280-284`.

**Severity: High.** An attacker who controls or compromises the configured public RPC response path (including a gateway-injected wrapper around `fetch`) and can give a victim a `#/drops/<attacker-address>` link can cause direct ETH loss when the victim uses the seed control. The attacker needs an address that can receive ETH; it does not need to deploy clone code there because the wallet endpoint is never asked for that code. The victim must connect and confirm the wallet transaction, whose destination is visible but is presented by the page as an authenticated drop.

`pageRead()` chooses the configured public endpoint even when a wallet exists. `loadDrop()` asks that endpoint for `eth_getCode` at line 703 and accepts the exact clone bytes at line 705, then believes snapshot/owner data returned by the same endpoint. The owner UI exposes a payable seed action at `index.html:1833-1836`. At click time `tx()` preflights the exact transaction through that same endpoint at line 280, then immediately sends it through the wallet at line 283. The wallet is asked only for its chain ID, not for target code or a corroborating call. A lying RPC can therefore return expected clone bytes, a snapshot naming the victim as owner, and a successful preflight for an address that is actually an EOA or hostile contract; the real wallet then sends ETH to that actual address.

The exact clone comparison is useful against an honest endpoint, but it is not an identity check independent of the party supplying all the compared bytes.

**One-line reproduction:** have the page RPC return the expected clone runtime and owner snapshot for an attacker EOA and return success to `eth_call`, open `#/drops/<EOA>`, enter `0.05` under seed, and confirm the wallet transaction.

**Fix closure requirements:**

- **Node test:** add `test/front-end-send-identity.test.mjs` around `loadDrop()`/`tx()` with distinct page and wallet providers; the page provider must lie exactly as above while the wallet provider returns `0x` for the target. Assert that the seed never reaches `Wallet.send` and the UI reports the code disagreement. Also assert the positive case where both independently return the expected clone bytes. If the chosen fix verifies account/state proofs instead, the test must corrupt the proof and assert the same refusal.
- **Recorded browser steps:** run two local JSON-RPC stubs on the same chain: the configured page endpoint reports clone code and a favorable snapshot for an EOA, while the injected wallet reports the chain's real `0x` code. Open that EOA's drop route, enter a seed, and click. Record the current build offering/sending the transaction; after the fix, repeat from a clean load and record a refusal before the wallet confirmation dialog, with the EOA balance unchanged.

## FE-03 — A build-supplied factory is authenticated only by an interface answer

**Location:** `app/src/index.html:684-691`; the untrusted address is admitted by `app/build.mjs:104-108`.

**Severity: High.** An attacker who can influence the final build's `--set DROPFACTORY=...` value or the broadcast log consumed before the irreversible upload can substitute a payable malicious factory. The attacker must deploy that contract and have it return the configured implementation address; it can then keep any ETH seed supplied to create. Address-shape validation is the only build-time restriction, and the upload's finality makes one successful substitution permanent.

At build time `DROPFACTORY` and `DROP` are independently accepted if they are 20-byte hex strings. At runtime `load()` requires only nonempty factory code and an `implementation()` return equal to `CFG.impl`. A hostile contract can satisfy that call, implement `predict(bytes32)` to return the page's locally derived address, accept `create(...)` and emit no real clone. Its payable `create` passes the page RPC preflight, and `tx()` sends the creation seed to the hostile factory. The locally derived child address does not authenticate the factory bytecode that is about to receive the call.

**One-line reproduction:** build with `--set DROPFACTORY=<malicious payable contract> --set DROP=<the value its implementation() returns>`, create an ETH drop with a seed, and observe the malicious factory retain the seed without deploying the expected clone.

**Fix closure requirements:**

- **Node test:** add `test/factory-identity.test.mjs` over the `load()` identity predicate. Feed nonempty malicious runtime whose `implementation()` mock returns `CFG.impl`; assert rejection unless the runtime code hash (and, if applicable, immutable/deployer-derived address) equals the factory artifact expected by the build. Include the genuine factory as the passing vector. Add a build-side assertion that independently supplied factory/implementation values must match artifact-derived identity data.
- **Recorded browser steps:** deploy the minimal malicious factory to a local chain, build with its address, and open the create route. Record that the current page enables a seeded create and the value reaches the malicious factory. After the fix, reload the new document and record a factory-identity error before the create form becomes actionable; verify balances and that no wallet prompt appears.

## FE-04 — The standalone widget renders any ABI-compatible contract as a Drop

**Location:** `app/src/widget.js:186-197`.

**Severity: Medium.** Anyone able to supply a widget mount's `data-drop` value can deploy or point to a contract that implements the four read selectors and returns invented data. This is especially relevant to the source's own stated case where sanitized user HTML retains `data-*` attributes. The attacker pays one contract deployment (or operates the selected `data-rpc`) and can make a third-party host display a fabricated name, balances, recipient count, and claim status as if they came from this project. The widget sends no transaction, so the immediate effect is authenticated-looking misinformation rather than a write.

`render()` shape-checks the address, then calls `snapshot(0,0)` directly. Unlike the dapp's `loadDrop()`, it never calls `eth_getCode` and never compares runtime bytes with the expected clone/implementation. Successful decoding is treated as identity. Optional token metadata calls are likewise made to the token address the unauthenticated response supplies.

**One-line reproduction:** mount `<div data-drop="<ABI-compatible impostor>" data-rpc="<honest RPC>">` where the impostor's `snapshot` returns name `Official Drop` and arbitrary totals; the widget paints them on load.

**Fix closure requirements:**

- **Node test:** add `test/widget-identity.test.mjs` over `widget.js`'s `render/provider` flow. Mock a contract that returns a valid snapshot but has foreign runtime code and assert that the widget paints an identity failure and makes no metadata/allocation calls. Assert that the exact expected clone runtime passes. The widget will need a verifiable implementation/factory input or a build-pinned per-chain identity for this assertion to be meaningful.
- **Recorded browser steps:** deploy one ABI-compatible impostor and one genuine clone on a local chain; mount both with the same RPC. Record the current widget rendering both. After the fix, hard-reload and record the genuine clone rendering while the impostor shows a stable “not this factory's drop” failure with no fabricated totals.

## FE-05 — The support form equates “some code exists” with the named beneficiary contract

**Location:** `app/src/index.html:2441-2451`; value is sent at `app/src/index.html:2463`.

**Severity: Medium.** An attacker must arrange for foreign code to exist at the hard-coded `SUPPORT` address on a chain for which this document is built (straightforward on an attacker-controlled/private chain; substantially harder on an established public chain) and get a user to send support there. The attacker pays that deployment and receives the user's chosen ETH amount.

`giveLoad()` enables copy that says the payment goes to “DNZN's distribution” after only `eth_getCode != 0x`. It does not check clone bytes, implementation, owner, code hash, or an address derived for the current chain. `giveBind()` then sends a plain value transfer to that address. Thus existence, not identity, controls a funds-transfer affordance.

**One-line reproduction:** on a configured local/custom chain, place a payable foreign contract at `0xB611...5199`, open Docs -> Economics, and send support; the page labels it DNZN's distribution and transfers the ETH.

**Fix closure requirements:**

- **Node test:** add `test/support-identity.test.mjs` over `giveLoad()`. Supply `0x`, arbitrary nonempty runtime, and the exact expected distribution runtime/derived address; assert that only the final case sets `S.give = 'on'` and binds the send button.
- **Recorded browser steps:** start a local chain fixture with arbitrary code at `SUPPORT`, open Economics, enter an amount, and record the current enabled send. After the fix, repeat and record “support form unavailable/identity mismatch” with no actionable button and no wallet prompt; then repeat with the genuine distribution fixture and record the positive path.

## FE-06 — Out-of-order widget reads can repaint stale contract data over a newer mount

**Location:** `app/src/widget.js:175-198`.

**Severity: Medium.** A slow or malicious RPC needs a host to call `DropWidget.mount`/`refresh` twice for the same element (or change its attributes while the first automatic mount is pending). By controlling response order at no on-chain cost, it can make the element finish with the older address's name, amounts, and status after the newer address already rendered. A relying reader can therefore be shown the wrong distribution; the widget itself cannot send a transaction.

Each `render(el)` captures `addr`, `cid`, and `who`, starts an untagged promise chain, and later calls `paint(el, addr, ...)`. There is no generation token and no check that `data-drop`, `data-chain`, or the render invocation is still current before `paint`. The older promise can win last and overwrite `innerHTML` produced by the newer invocation.

**One-line reproduction:** mount address A with its snapshot response held, change the same element to address B and mount again, answer B first and A second; the final DOM displays A even though `el.dataset.drop` is B.

**Fix closure requirements:**

- **Node test:** add `test/widget-race.test.mjs` with controllable provider promises. Invoke `mount` for A and then B on one element, resolve B and then A, and assert the final DOM and link contain only B. Repeat with a retry racing a prior failure. The current code must fail the first assertion.
- **Recorded browser steps:** use a local RPC proxy with per-address response gates, mount A, switch the element to B and press a host “refresh widget” control, release B and then A, and record the stale overwrite. After the fix, repeat and record B remaining visible after A resolves.

## FE-07 — The Set editor rejects duplicate rows that the in-scope documentation says the contract accepts

**Location:** `app/src/model.js:250-270`; the contradictory contract rule is stated at `app/src/index.html:2387`.

**Severity: Low.** Any owner can trigger this with an otherwise valid paste containing the same listed address twice; no attacker privilege or cost is required. The result is a disabled legitimate action, not loss of funds. The prompt explicitly treats a stricter page rule as a finding.

`pasted()` marks the second occurrence `dup`, and `verdictOfPaste()` refuses the whole paste. `parseSet()` uses that helper. The in-scope docs state that `set` permits an address twice and the later total stands. This is not merely presentation: a valid contract operation cannot be composed or copied for a vault through this UI. If duplicate rows become accepted, the displayed net/surplus arithmetic must also process them sequentially or collapse to the last effective total; summing every row against the same old allocation would be wrong.

**One-line reproduction:** in Change amounts, paste the same listed address on two lines with totals `8` then `12`; the UI reports “an address is on two lines” instead of allowing the documented later-total-wins call.

**Fix closure requirements:**

- **Node test:** add `test/model-set-duplicates.test.mjs` over `Model.parseSet`. For an existing allocation of 10, parse duplicate totals 8 then 12 and assert `ok === true`, encoded row order preserves the contract rule (or is safely collapsed to final 12), and displayed `net` is +2 rather than 0 or +4. Include claimed and revoked-row cases.
- **Recorded browser steps:** open an unfrozen owned drop with one known row at total 10, open Manage recipients -> Set, paste that address at 8 and 12, and record the current disabled Set control. After the fix, record an enabled control and “+2” net/after figures, submit on a local chain, and refresh to show final total 12.

## FE-08 — Add checks only the first 50 recipients, so an existing later row is painted as a valid new entry

**Location:** `app/src/index.html:1807-1809` and `app/src/index.html:1862`.

**Severity: Low.** An owner of a drop with more than 50 rows needs only to paste an already-listed address from row 51 or later. The page enables an invalid batch and reaches preflight, which the contract is expected to refuse. The user loses no principal because the preflight precedes send, but the page is knowingly looser than the contract and blocks the intended workflow behind an avoidable error.

`listedOf(d)` builds its set solely from `d.snap.page`, whose load limit is `PAGE = 50`. `addState()` passes that incomplete set to `Model.parseRows`. In contrast, Set and Revoke explicitly call `allocationOf` for every pasted address. The comment at line 1807 acknowledges that the contract refusal is being used as the net, which is exactly the UI/contract validation mismatch this review was asked to report.

**One-line reproduction:** own a 51-recipient drop, paste recipient 51 into Add with a funded amount, and click Add; the editor first marks it valid, then preflight returns `AlreadyListed`.

**Fix closure requirements:**

- **Node test:** add `test/add-existing-beyond-page.test.mjs` over `listedOf/addState` and the drawer's row-read flow. Give the snapshot only rows 1-50, make `allocationOf(row51)` return a listed entry, and assert Add stays disabled with “already listed” before `tx()` or preflight is called.
- **Recorded browser steps:** create a local 51-row drop, open Manage recipients -> Add, paste row 51 with a valid amount, and record the current initially-valid state followed by the preflight refusal. After the fix, repeat and record the row being marked already listed and the Add control remaining disabled, with no wallet prompt.

## FE-09 — The account shown and authorized by the UI is not re-read immediately before send

**Location:** `app/src/index.html:265-284`; account state is cached at `app/src/wallet.js:73` and `app/src/wallet.js:99`.

**Severity: Low.** A wallet/provider that changes accounts without emitting `accountsChanged`, emits it late, or ignores the transaction object's stale `from` can make a user send from an account different from the one the page used to choose its view and calculate its action. A normal contract authorization check limits most owner actions to a revert, but a create can burn gas on a sender-bound stale salt and a claim can execute the current signer's row while the page described the cached account's row. The provider controls this condition; the user must still approve the wallet transaction.

`tx()` checks only that cached `Wallet.acc()` is non-null. It constructs `from` from that cache, re-reads the chain, preflights as the cached account, and sends. There is no `eth_accounts` read next to the chain re-read. Event delivery is an optimization, not a reliable read-before-commit guarantee, especially under the prompt's explicitly untrusted-provider model.

**One-line reproduction:** connect as A, silently switch the test provider's active signer to B without an event, have it ignore stale `from`, and click Claim; the page describes A while the chain executes B's claim.

**Fix closure requirements:**

- **Node test:** add `test/wallet-account-at-send.test.mjs` around `tx()` with a provider that initially returns A and returns B immediately before send without an event. Assert no preflight/send occurs under mismatched cached state; after the UI refreshes/rebuilds for B, assert preflight and send both use B. A malicious provider can still lie consistently, but the fix must close silent/delayed normal changes.
- **Recorded browser steps:** use a test provider with a “switch without event” control, load a drop where A and B have different claim amounts, connect as A, silently switch to B, and click Claim. Record the current A-labelled page reaching a B transaction. After the fix, repeat and record the first click refusing/refreshing to B before any confirmation; then click again and verify the wallet and page both name B's action.

## FE-10 — `--set CHAIN_ID` can disagree with the chain used for discovery and upload metadata

**Location:** `app/build.mjs:79-86`; the artifact metadata continues to use the separate value at `app/build.mjs:199-203`.

**Severity: Low.** A mistaken or malicious build operator who can add one `--set` argument can make an irreversible document describe and read one chain while its addresses were discovered from another and `build.json` tells downstream upload tooling the original chain. Runtime identity checks often turn this into refusal rather than loss, but matching deterministic addresses can let the mismatch persist and log floors/history come from the wrong deployment.

`chain` controls the broadcast-log directory and final `build.json`. `values` starts with `CHAIN_ID: chain`, but the generic `--set` loop permits overwriting `values.CHAIN_ID` without updating `chain`. Its decimal shape remains valid, so substitution succeeds. For example, `--chain 1 --set CHAIN_ID=8453` scans chain-1 broadcast logs, emits a page that selects Base endpoints and requires Base in the wallet, then records `{ "chain": "1" }` for upload.

**One-line reproduction:** build with `--chain 1 --set CHAIN_ID=8453` against fixtures containing chain-1 addresses and inspect `CFG.chainId` versus `dist/build.json.chain`.

**Fix closure requirements:**

- **Node test:** add `test/build-chain-id.test.mjs` over the build argument/substitution path. Assert that overriding `CHAIN_ID` separately is refused (or atomically changes discovery, substitution, and metadata to the same canonical value), and assert `CFG.chainId === build.json.chain` for every successful build.
- **Recorded browser steps:** build the mismatched fixture, serve it locally with instrumented chain-1 and Base endpoints, and record the current artifact being labelled/upload-targeted as chain 1 while making Base reads. After the fix, record the mismatched command failing before `dist` changes; then make a normal Base build and record all reads, wallet gating, displayed chain, and `build.json` agreeing on Base.
