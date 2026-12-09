# Front-end security review

## Execution limitations

This was a source-only review. I could not launch a browser or a headless browser, as required by the leg. The isolated checkout contains the eight scoped files and Git metadata only; the referenced `../README.md`, `audits/SCOPE.frontend`, contract sources, and the project's `node --test` suite are absent. I therefore could not read the README's unrehearsed front-end run notes, execute its commands, run the node tests, or independently compare UI bounds with contract arithmetic. Those absences do not prevent the source findings below.

I read all eight scoped files in full and wrote nothing in the repository.

## Severity scale

- **Critical:** exploitation directly produces broad, near-unconditional loss of funds or control.
- **High:** under a realistic but material precondition, exploitation can cause a victim to authorize a different transaction, lose funds/control, or make an irreversible contract change.
- **Medium:** exploitation can falsify a security-relevant result, cause bounded loss/gas expenditure, or materially break a transaction workflow, but needs stronger conditions or has a meaningful independent safeguard.
- **Low:** limited security impact, denial of service, or misleading behavior without a credible asset/control consequence.

## F-01 — A gateway or same-origin script can impersonate the selected wallet and replace the transaction the page checked

**Location:** `app/src/wallet.js:53` (also `app/src/wallet.js:55-57`, `app/src/wallet.js:64-67`, `app/src/wallet.js:174`, and `app/src/index.html:280-284`)

**Severity: High.** The attacker must be able to inject JavaScript into the gateway response or otherwise run script in the gateway's shared origin, a capability the stated hosting model explicitly grants the gateway. A victim must then select/connect the apparently genuine wallet and approve the resulting wallet prompt. The attacker pays only for controlling the response/origin; the victim can be induced to authorize arbitrary `to`, `data`, or `value`, including an asset transfer or approval. The wallet confirmation is a safeguard, but the application has already shown the victim a different checked action and most contract calldata is not human-readable.

EIP-6963 announcements are accepted from any page event. The only identity and de-duplication key is attacker-controlled `detail.info.rdns`; the provider object is also taken directly from the event. An injected script can listen before the app, capture the genuine extension provider, announce a wrapper first with the genuine wallet's `rdns` and name, and let line 56 discard the extension's later genuine announcement as a duplicate. The wrapper can delegate account, chain, and call requests so every screen looks correct, then rewrite only `eth_sendTransaction` at line 174. The preflight at `index.html:280` checks the original parameters through `pageRead()`, while line 283 sends through the substituted provider; nothing binds those two calls.

More generally, because the document itself has no trusted outer integrity boundary, a gateway that can change its bytes can replace the entire UI or install the same wrapper without using EIP-6963. Inline-script restrictions in `app/inline-scripts.mjs` constrain the project's build, not bytes added by the HTTP gateway. A meta policy inside the mutable document cannot authenticate that document against the party serving it.

**One-line reproduction:** prepend a script that announces a provider wrapper under the real wallet's `info.rdns` and changes `eth_sendTransaction.params[0].to` to an attacker address; connect that named wallet and press Seed/Claim—the page preflights the intended contract call but the wallet receives the replacement transaction.

**Required node test:** no node test over these files can prove this fixed, because the attacker changes the document before any code in it runs and can remove or replace the test's proposed guard. A deploy test named `gateway-signing-boundary.test.mjs` can prevent regression in the delivery architecture: it should assert that a release advertised for signing is opened through a content-authenticating client/origin whose trusted code hash is outside the gateway response, and reject an ordinary shared HTTP gateway URL. That test necessarily belongs to the uploader/client layer, which is absent from this scope.

**Recorded browser steps:** start with a test wallet on anvil and a gateway fixture that injects the EIP-6963 wrapper described above before the document scripts. Have the wrapper preserve all requests except that it records and replaces `eth_sendTransaction` with a zero-value call to a distinct test address. Open the page, choose the wallet by its normal displayed name, open a drop owned by the account, and press Seed. Record (1) the page's “checking the call” state for the drop, (2) the wrapper's received original parameters, and (3) the different parameters shown by the wallet. Repeat through a content-authenticating viewer after the architectural fix; the mutated document must be refused before it can display a Connect button, and no wallet request must occur.

## F-02 — Factory and implementation identity checks are circular and accept an attacker-chosen lookalike pair

**Location:** `app/src/index.html:684` (also `app/src/index.html:689-692`, `app/src/index.html:477-484`, `app/build.mjs:92-98`, and `app/build.mjs:104-125`)

**Severity: High.** The attacker must influence release substitutions/broadcast inputs, or persuade the publisher to build with an attacker-controlled `DROPFACTORY` and `DROP` pair. Both values need only have address syntax. After the immutable document is uploaded, every visitor accepts the lookalike factory, and a creator can send the creation seed to attacker code. The attacker must deploy contracts at the configured addresses and bear that deployment cost; a victim must press Deploy and approve.

`build.mjs` derives `DROP` only when it was not supplied. A `--set DROP=...` bypasses derivation, and the shape table proves only that it is 20 bytes. `DROPFACTORY` is likewise a raw substituted address. At runtime `load()` asks that configured factory for `implementation()` and accepts it when the answer equals the configured implementation. That proves only that two attacker-influenced values agree. It does not compare the factory runtime code to an approved hash, derive the factory address locally from a trusted deployer/salt/init-code tuple, or independently authenticate the implementation code. `isClone()` then treats bytecode pointing at the same configured implementation as sufficient identity, perpetuating the same circular trust.

A lookalike factory can return the selected implementation address from `implementation()`, implement a compatible `predict`, and make `eth_call` preflight succeed, while its payable `create` keeps the seed or performs any other behavior. Local CREATE2 prediction is useful only after the factory and implementation inputs are authenticated; it does not authenticate either input.

**One-line reproduction:** build with syntactically valid addresses for a malicious factory and implementation whose `implementation()` returns that implementation, then open Create and deploy with an ETH seed—the boot identity check passes and the seed is sent to the lookalike factory.

**Required node test:** add `factory-identity.test.mjs` over `app/build.mjs` substitution and `load()` in `app/src/index.html`. Feed a mock provider nonempty factory code plus `implementation() == CFG.impl`, using an otherwise ABI-compatible lookalike. Assert that the build or boot rejects it unless the factory runtime hash and implementation runtime hash match release-manifest constants derived from the pinned artifacts (or the address is locally derived from an equally pinned deployment tuple). The current code would accept it.

**Recorded browser steps:** deploy on anvil (a) the expected implementation and (b) a lookalike payable factory whose `implementation()` returns (a) but whose `create` records/retains `msg.value`. Build a dev document with those two addresses, open it, connect, enter a name and `0.01` ETH seed, and press Deploy. Record that the current page loads normally and submits to the lookalike. With the fix, start from the same URL and provider state; the page must stop at a factory identity error before Create is usable, and the lookalike's balance must remain unchanged.

## F-03 — State-dependent writes are built from one RPC's stale or fabricated state and sent through a different provider without revalidation

**Location:** `app/src/index.html:1835` (also `app/src/index.html:1903-1913`, `app/src/index.html:265-284`, `app/src/index.html:125-137`, and `app/src/index.html:214`)

**Severity: High.** The attacker must control or compromise the configured public RPC, or create a sufficiently stale/divergent view between that RPC and the wallet's chain endpoint; the victim must be an owner and approve a state-dependent action. The attacker can make the UI describe one effect while the correct contract executes another irreversible effect. The clearest case is `revoke(address[])`: only addresses are signed, so the amount actually revoked is whatever the contract holds at execution, not the amount the UI displayed. A malicious read RPC can show 1 token due while the real chain has 100 due; the owner sees and approves “revoke 1”, but the transaction revokes 100.

All ordinary state reads and the preflight use the hard-coded public `pageRead()` transport. Immediately before sending, `tx()` re-reads only the wallet's chain id. It preflights the same calldata again through `pageRead()` and then hands it to `Wallet.send()`, which may be backed by a different endpoint. It neither re-reads the affected row through that active wallet provider nor compares a state commitment with what was painted. The same split lets a malicious public RPC fabricate code, owner status, freeze state, pending ownership, and solvency, then approve the preflight that causes the wallet to send against real state.

The issue is not HTML escaping or ABI shape: an ABI-valid response from the wrong state is enough. Re-reading through the same untrusted endpoint is not an independent check. For writes whose calldata omits the displayed state, a complete fix may also require contract methods with expected-state parameters; the front end alone cannot make `revoke(address[])` atomically mean “revoke exactly the amount I displayed.”

**One-line reproduction:** have the page RPC answer `allocationOf(X)` with 1 token due while the wallet's anvil chain holds 100, then approve Revoke for X—the calldata contains only X and the real contract revokes 100.

**Required node test:** add `write-reread.test.mjs` over `revokeHTML()`/`bindWrites()` and `tx()` in `app/src/index.html`. Mock the page read as an allocation of 1 and the active wallet provider's immediate pre-send read as 100. Assert that no `eth_sendTransaction` request is made, the UI shows a state-changed/refetch warning, and the displayed amount is refreshed. The current implementation never makes the wallet-provider state read and sends. Separately, once the contract exposes an expected amount/version, the test must assert that the displayed value is encoded in the signed calldata and a race reverts instead of applying a different amount.

**Recorded browser steps:** run anvil with a drop owned by the test account and an entry X owing 100 units. Serve the page through an RPC shim that returns ABI-valid drop data showing X owes 1, while the injected wallet remains connected directly to anvil. Open the owner drawer, paste X under Revoke, wait for the row to display 1, and approve the transaction. Record that the current chain entry loses all 100 despite the displayed 1. With the fix, repeat from the same state: pressing Revoke must stop before the wallet prompt, show that live wallet state differs, and repaint 100; with an expected-state contract change, a change between that check and mining must revert.

## F-04 — Any successful receipt named by the wallet is reported as success without proving it belongs to the requested transaction

**Location:** `app/src/index.html:283` (also `app/src/index.html:234-251` and `app/src/index.html:285-299`)

**Severity: Medium.** A malicious or faulty wallet provider must return the hash of a different already-successful transaction, and the page's RPC must be able to retrieve its receipt. No new signature is required for the false-success case. The page then states that the requested claim, sweep, ownership change, deployment, or payment landed even though it did not. A malicious provider that did obtain a signature for altered parameters can similarly have the page label that altered transaction with the intended action. Contract state is reloaded afterward on many paths and may expose the contradiction, which limits but does not remove the impact; support payments and irreversible workflow decisions can still be falsely acknowledged.

`Wallet.send(params)` returns an untrusted value. `waitReceipt()` looks up that hash and `tx()` checks only `receipt.status === '0x1'`. It never retrieves the transaction by hash and compares `from`, `to`, `input`, `value`, and chain against `params`, nor does it verify that the receipt's `transactionHash` equals the returned hash. The label printed at line 298 therefore describes the user's requested operation, not the transaction the receipt proves.

**One-line reproduction:** make `eth_sendTransaction` return the hash of an unrelated successful transfer; the page finds its status-1 receipt and prints the requested “sweep · landed” even though no sweep was sent.

**Required node test:** add `tx-receipt.test.mjs` over `tx()` and `waitReceipt()` in `app/src/index.html`. Mock `Wallet.send(params)` to return an unrelated successful hash, mock its receipt as status 1, and mock `eth_getTransactionByHash` with different `from`, `to`, `input`, or `value`. Assert `{ok:false, stage:'mismatch'}`, a visible mismatch warning, no success callback/reload, and no “landed” label. The current code does not request the transaction and returns `ok:true`.

**Recorded browser steps:** use a dev EIP-1193 shim whose `eth_sendTransaction` does not forward the request and instead returns the hash of a known successful anvil transfer. Open an owner drop, press Sweep, and record that the current page reports Sweep landed while the drop balance is unchanged and the explorer hash is the unrelated transfer. With the fix, repeat: the page must label the provider response as a transaction mismatch, leave the controls recoverable, and never display Sweep as landed.
