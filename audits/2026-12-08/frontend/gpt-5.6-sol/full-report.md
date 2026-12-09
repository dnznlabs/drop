# Front-end security review — independent leg

## Review constraints and execution evidence

I read all eight scoped files in full. I did not launch a browser or use the network, as required. The blind copy contains only those eight files: the referenced `../README.md`, the `test/` suite, `theme.css`, `drop.css`, and `host.html` are absent. Therefore I could not read the README's unrehearsed-run notes, run the project tests, or run `app/build.mjs` end to end. Running the build would also have written into the repository, which this leg forbids.

The source files `model.js`, `eth.js`, `wallet.js`, `widget.js`, `build.mjs`, and `inline-scripts.mjs` all passed `node --check`. Targeted, non-writing Node probes confirmed that:

- `Eth.dec(['address'], '0x')` returns the zero address rather than rejecting the short return data (`app/src/eth.js:139`, `app/src/eth.js:173`).
- `assertInlineScripts` accepts a value that closes one bare script, inserts an event-handler element, and opens another bare script, because both script tags remain attribute-free (`app/inline-scripts.mjs:36`).
- salt text `9007199254740993` becomes the same JavaScript `Number` as `9007199254740992`, and `Model.salt(sender, 2n ** 96n)` produces a 65-hex-digit value after `0x`, not a `bytes32` (`app/src/model.js:189`).

## Severity scale

- **Critical:** broad, direct compromise or irreversible loss under the stated deployment assumptions, without another meaningful user decision capable of containing it.
- **High:** arbitrary page-origin code execution or direct loss of user funds under a realistic stated precondition and ordinary use.
- **Medium:** a material transaction-intent, state-integrity, or address-integrity failure requiring timing, a compromised auxiliary component, or additional setup.
- **Low:** a reproducible contract/UI correctness or availability failure without a demonstrated direct loss path.

## Findings

### F-01 — The HTTP gateway can execute unauthenticated code before the application and take over every wallet interaction

**Location:** `app/src/index.html:10` (first executable script); transaction construction and send are at `app/src/index.html:272` and `app/src/index.html:283`.

**Severity: High.** A third-party gateway able to alter the HTTP body, which is an explicit hosting assumption, can do this at no on-chain cost. A visitor must then trust and approve a wallet prompt induced or relabelled by the altered page. The injected code can replace the visible transaction intent, call the injected provider directly, read accounts, alter all rendered chain state, and persist same-origin state. The wallet confirmation remains an independent last line of defence, so I do not rate this Critical.

The top-level document has no trusted code running before line 10 that could authenticate its bytes. A gateway-inserted `<script>` before that line executes in the same global object and origin as `Wallet`, the DOM, and the later click handlers. CSP cannot close this boundary because the gateway also chooses the response headers, and an integrity attribute cannot authenticate the top-level document from inside itself. The widget documentation correctly uses SRI for a subresource (`app/src/index.html:2245`), but there is no equivalent protection for this document.

**One-line reproduction:** have the gateway prepend a script that captures the Claim button click and calls `ethereum.request({method:'eth_sendTransaction', params:[{from:account,to:attacker,value:'0x...'}]})`; the injected request replaces or accompanies the transaction the page describes.

**Fix requirements:** this cannot be fixed by a patch inside the served document. The delivery design must add an authenticator outside the gateway-controlled response—for example, a trusted/web3 client that retrieves the on-chain bytes, verifies the expected address/hash, and only then executes them, or a separately trusted loader that verifies the complete artifact before placing it in an execution context. The ordinary HTTP URL must not be presented as an authenticated transaction UI unless the gateway itself is trusted.

**Node test:** impossible as a closure test in the project's `node --test` suite. A Node assertion over the source artifact cannot prove what an HTTP intermediary serves after upload. A Node test may pin the artifact hash for a trusted loader, but closure additionally requires the loader/browser test below.

**Recorded browser steps:** (1) start from a known uploaded document and record its on-chain hash; (2) serve it through a test gateway that prepends a script setting a visible `gateway-injected` marker and replacing a Claim click with a transaction to a test attacker address; (3) open the gateway URL, connect a test wallet, and click Claim; (4) on the current design, observe the marker and the attacker transaction prompt; (5) repeat through the authenticated delivery path and verify the modified document is rejected before any page script runs and no wallet request occurs.

### F-02 — A codeless or wrong configured factory is treated as valid, and Create can transfer its ETH seed to it

**Location:** `app/src/index.html:660`, `app/src/index.html:2117`, and `app/src/index.html:2165`; the permissive short-data decoder is at `app/src/eth.js:139`.

**Severity: High.** The precondition is that the build contains a wrong `CFG.factory`—through a bad `--set`, a malformed/ambiguous broadcast input, or release error—and a user creates an ETH drop with a seed. If the address is an attacker-controlled EOA, the attacker receives the seed; if it is an unspendable address, the seed is lost. The attacker or failure needs no valid factory implementation.

There is no `eth_getCode` or runtime-code identity check for `CFG.factory`. An `eth_call` to an EOA returns `0x`; `wordAt` turns the missing word into zero, so `predict(bytes32)` appears to return `0x000...000`. `createPredict` then sees no code at the predicted address and enables Create. The preflight at line 280 also accepts a successful `0x` response from the EOA, after which `Wallet.send` submits `create(...)` and any seed value to the wrong address. The receipt can have status 1 even though no drop was created.

The build makes this precondition easier to reach than it should: `app/build.mjs:67` silently overwrites an earlier deployment with a later creation of the same uppercased name, and `app/build.mjs:80` lets `--set` replace it, without a runtime identity carried into the application.

**One-line reproduction:** build with `DROPFACTORY` set to an EOA, open Create, enter a nonzero ETH seed, and click Deploy; `predict()` decodes from `0x` as zero, the preflight succeeds, and the transaction transfers the seed to the EOA.

**Fix requirements:** refuse to enable any factory-dependent view or write until `eth_getCode(CFG.factory)` is nonempty and its runtime code hash equals a chain-specific value pinned in the artifact; reject ABI return data that is shorter or structurally invalid instead of zero-filling it. The build must also reject duplicate named deployments and validate that `DROPFACTORY` is exactly a 20-byte address. A cleanly decoded ABI answer alone is not an identity check.

**Node test:** add `factory-identity.test.mjs` over `app/src/index.html`'s factory bootstrap/create gate and `app/src/eth.js`. Mock `eth_getCode` as `0x` and `predict` as `0x`, assert the factory is marked untrusted, Create remains disabled, and `eth_sendTransaction` is never called; repeat with nonempty wrong-code hash and expect the same refusal. Separately assert `Eth.dec(['address'], '0x')` throws.

**Recorded browser steps:** (1) serve a build whose factory setting is a test EOA; (2) connect a funded test wallet on the configured chain; (3) open Create, fill a name/owner, and enter `0.01` ETH as the seed; (4) currently observe an enabled Deploy button and a wallet transaction to the EOA; cancel it; (5) after the fix, repeat and verify the page shows a factory identity failure, never enables Deploy, and opens no wallet prompt.

### F-03 — Any ABI-compatible contract can impersonate a Drop in both the application and widget

**Location:** `app/src/index.html:673` and `app/src/index.html:676`; the widget equivalent is `app/src/widget.js:185` and `app/src/widget.js:187`.

**Severity: High.** Any attacker can deploy one contract with nonempty code and compatible return shapes, then lure a user to `#/drops/<attacker contract>` or provide it as a widget's `data-drop`. The cost is one deployment and social delivery of the address. The fake can name the victim as owner, display arbitrary balances/recipients, and make preflights succeed. In the full app the victim can then seed ETH directly to the fake contract (`app/src/index.html:1792`) or sign apparent management calls to attacker code. The widget cannot send, but it independently vouches for the same fabricated state on third-party sites.

`loadDrop` establishes only that some code exists, then trusts `snapshot`, `pendingOwner`, and `allocationOf`. The widget establishes only that the call did not return exactly `0x`, then decodes the same interface. Neither checks factory provenance, a locally derived address, clone runtime bytes, implementation address, or code hash. ABI shape proves only that the responder chose bytes that decode.

**One-line reproduction:** deploy a contract whose `snapshot` returns `owner=victim`, a reassuring name and surplus, whose `receive` accepts ETH, then send the victim `#/drops/<fake>`; the page renders owner controls and Seed sends ETH to the fake.

**Fix requirements:** before rendering a Drop as trusted or enabling any action, verify an identity invariant tied to the configured, authenticated factory—for example, exact clone runtime bytes and implementation target plus a locally derived CREATE2 address/factory record. The widget must perform the same check or visibly label arbitrary compatible contracts as unverified and omit the authoritative “Drop” presentation. A factory event obtained from the same untrusted RPC is not sufficient by itself unless checked against locally pinned code/address facts.

**Node test:** add `drop-identity.test.mjs` over `loadDrop` and the widget decoder/render gate. Feed nonempty fake bytecode plus perfectly decodable `snapshot`/`allocationOf` responses and assert the app exposes no Seed/Manage/Claim control and the widget renders an “unverified contract” failure. Feed the expected clone runtime/implementation fixture at its derived address and assert normal rendering.

**Recorded browser steps:** (1) deploy the minimal fake contract described above on a test chain; (2) open its address in the dapp with the victim test account connected; (3) currently observe the supplied name, balances, and owner controls and click Seed far enough to see the fake address in the wallet prompt; (4) mount the same address in the widget and observe the fabricated sheet; (5) after the fix, verify both surfaces refuse/label the contract and the dapp creates no transaction prompt.

### F-04 — Provider-controlled hashes and accounts reach `innerHTML` as raw attributes and markup

**Location:** `app/src/index.html:406` and `app/src/index.html:409`; provider paths include `app/src/index.html:283`, `app/src/index.html:1341`, and `app/src/wallet.js:73`.

**Severity: High.** An attacker must control a configured public RPC response or an injected EIP-1193 provider. A malicious public RPC can trigger this on an ordinary read with no wallet approval; a malicious provider can trigger it after a send. The result is arbitrary script execution in the gateway origin, from which the attacker can replace the transaction UI and make wallet requests. Controlling a public endpoint is a substantial precondition, but the prompt explicitly treats all provider return data as untrusted.

`ext` interpolates `v` without escaping into `href`, `title`, and `data-addr`, and also accepts a caller-supplied body without escaping. A log's `transactionHash` is copied at line 1341, passed to `ext` by `histRows` at line 1383, and assigned to `innerHTML` at line 1407. A send result follows line 283 to `ext` at line 285 and `txSay`'s `innerHTML` at line 263. Wallet account arrays are also accepted as `a[0]` without checking array shape or address syntax, and later reach `ext` on the drops list (`app/src/index.html:1609`). Log topics are sliced/checksummed without first proving 32-byte hex.

**One-line reproduction:** return `transactionHash: '"><img src=x onerror=globalThis.pwned=1><a x="'` in an otherwise valid `eth_getLogs` result; activity rendering creates the image and executes its handler.

**Fix requirements:** validate every provider identifier at ingress—accounts as an array of exact 20-byte hex addresses, transaction/block hashes as exact 32-byte hex, topics as exact 32-byte hex—and reject the whole malformed result. `ext` must still be safe by construction: build nodes/set `href` and `textContent`, or contextually escape every attribute and body value, so a missed validator cannot become DOM execution.

**Node test:** add `provider-markup.test.mjs` over `ext`/the activity renderer and `wallet.js`. Supply the payload above as a transaction hash, a quote-bearing account, and short/nonhex topics. Assert each is rejected, the produced representation contains no `<img` or event attribute, and wallet state remains disconnected for a malformed account list. Also assert valid 20/32-byte values still render and link correctly.

**Recorded browser steps:** (1) point a development build at a mock JSON-RPC endpoint; (2) have `eth_getLogs` return one structurally plausible event with the malicious `transactionHash`; (3) open the fake drop's activity and currently observe a marker set by the injected handler; (4) after the fix, reload and verify the activity shows a malformed-provider error, the marker is absent, and the DOM contains no injected element; (5) repeat with a mock wallet returning the same payload from `eth_sendTransaction` and verify it is refused before status rendering.

### F-05 — Unvalidated build substitutions are direct, persistent HTML/JavaScript injection

**Location:** `app/build.mjs:77`, `app/build.mjs:85`, and `app/src/index.html:34`; the insufficient guard is `app/inline-scripts.mjs:36`.

**Severity: High.** An attacker must influence a release build argument, release metadata, or a parsed broadcast field. The cost is build-input access rather than an on-chain transaction. Once the resulting immutable artifact is uploaded, every visitor executes the payload and the same gateway cache/address cannot be patched.

`substitute` inserts every value byte-for-byte into all matching contexts. In `CFG` those contexts are single-quoted JavaScript strings inside an inline HTML script; the same `commit` is later inserted into markup at line 90. There are no per-key validators and no JavaScript/HTML contextual encoding. Broadcast `contractAddress` values pass through `Eth.checksum`, which itself does not validate length or hex characters (`app/src/eth.js:183`). The inline-script guard only rejects attributes on `<script>` opening tags; closing the current script, inserting an event-handler element, and reopening a bare script passes it. The targeted Node probe did exactly that.

**One-line reproduction:** run the otherwise normal release build with `--set 'COMMIT=</script><img src=x onerror=alert(document.domain)><script>'`; substitution creates an executing image handler and `assertInlineScripts` accepts both bare script tags.

**Fix requirements:** define and enforce a schema before substitution: decimal chain ID, exact checksummed/20-byte addresses, exact `bytes32` salts, canonical hex block, fixed-length hexadecimal commit, and `sha384-...` SRI. Reject unknown `--set` keys, duplicate named broadcast deployments, malformed broadcast addresses, control characters, and any value outside its schema. Serialize CFG as data with an inline-script-safe encoder that escapes `<`, `>`, `&`, U+2028, and U+2029; do not use raw replacement in HTML contexts. The guard should also assert that substitution cannot change the script-tag count or create executable non-script markup.

**Node test:** add `build-substitution.test.mjs` over exported validation/substitution helpers. For every CFG key, inject quotes, backticks, `</script>`, an event-handler element, bidi/control characters, overlong hex, and the wrong type; assert the build exits before creating/updating `dist`. Build a valid fixture and assert the parsed CFG exactly equals the input data, the script-tag count is unchanged, and no substituted bytes form markup.

**Recorded browser steps:** (1) build a temporary artifact with the reproduction value and normal values for all other keys; (2) open it and currently observe the alert/marker before app boot; (3) apply the fix and repeat the same build command; (4) verify the build refuses with a key-specific validation error and no artifact is produced; (5) open a valid artifact and verify normal boot.

### F-06 — CREATE2 addresses are accepted from `predict()` instead of derived locally

**Location:** `app/src/index.html:660` and `app/src/index.html:2117`; only the salt is computed locally at `app/src/model.js:189`.

**Severity: Medium.** A compromised/lying read RPC or wrong ABI-compatible factory must answer `predict` with an attacker-chosen address. The user can then be shown and redirected to the wrong location even though the wallet sent `create` to the configured factory. This can misdirect later funding or integration work; the signed create transaction itself still names the factory, which limits the immediate effect.

The featured address and every create-screen address come directly from `predict(bytes32)`. After a successful receipt, the route uses cached `D.predicted` at line 2171 rather than deriving the deployed address or checking the receipt. The page already has the sender-bound salt, factory address, and known deployment construction available as project constants in principle, but does not use them as a check.

**One-line reproduction:** make the read RPC answer `predict(salt)` with address B while the real authenticated factory's CREATE2 formula yields A; the page displays B before the send and opens B after the successful create at A.

**Fix requirements:** implement the factory's CREATE2/clone address formula locally from the authenticated factory/deployer, salt, and pinned init-code/implementation hash; use that result as the authority. If `predict()` is retained, compare it and stop on disagreement. Derive the featured address the same way. After create, verify the expected runtime code at the locally derived address before navigating.

**Node test:** add `address-derivation.test.mjs` over a pure helper in `model.js`, with independent fixtures for factory, sender, salt number, init-code hash, and expected address. Assert byte equality to the fixture and assert a mocked `predict()` disagreement is an error, never the displayed/cached address.

**Recorded browser steps:** (1) use a test RPC shim that changes only the return from `predict` to B while forwarding the create transaction to the real test factory; (2) enter a create draft; (3) currently observe B and, after confirmation, navigation to B; (4) after the fix, verify the page displays local A, reports the RPC mismatch, disables Deploy, and never navigates to B.

### F-07 — Amount-less claim and revoke writes can succeed for a different amount than the page showed

**Location:** claim amount/rendering is `app/src/index.html:856` and the send definition is `app/src/index.html:879`; revoke amount/rendering is `app/src/model.js:295` and its calldata carries only addresses at `app/src/index.html:1870`.

**Severity: Medium.** A drop owner/operator/recipient must change an allocation after the page's read and before the user's send. That costs a normal state-changing transaction. The stale user's transaction can still succeed, because `claim()`, `claimFor(address)`, and `revoke(address[])` carry no expected amount. The recipient can receive less than the displayed claim, or an owner can revoke less than the displayed amount, while the status line treats the intended operation as successful.

`bindWrites` reads cached closures and `tx` preflights the exact calldata, but the preflight only proves that the amount-less call currently succeeds; it does not compare the current allocation to the amount the UI promised. No `allocationOf`/snapshot re-read occurs immediately before constructing these writes. A post-read owner reduction from 10 to 1 makes a stale Claim labelled 10 succeed for 1. The same issue exists for `claimFor`; a partial claim before stale Revoke changes what the revoke actually withdraws.

**One-line reproduction:** load a claim showing 10 units, have the owner set the allocation to 1 from another account, then click Claim without refreshing; the preflight and transaction succeed and pay 1 while the click was made against a 10-unit display.

**Fix requirements:** immediately before enabling the wallet request, re-read `allocationOf` and the deadline/frozen state at one block, compare the exact effect to the displayed confirmation, and abort/repaint if it changed. This closes the known stale-page window. Full protection against a mempool change requires a contract method carrying a minimum/expected amount or state version; the UI should state that limitation if the contract cannot provide it.

**Node test:** add `fresh-write.test.mjs` over the write preparation function. Mock the initial row as 10 and the immediate pre-send row as 1; assert no `eth_sendTransaction` call occurs, the view is repainted to 1, and the user must click again. Cover `claim`, `claimFor`, and `revoke`; cover unchanged state and assert one send with the displayed effect.

**Recorded browser steps:** (1) open a test drop where the connected recipient has 10 units; (2) in a second wallet, reduce that row to 1 after the first page has painted; (3) on the stale page click Claim; (4) currently observe a successful 1-unit claim despite the 10-unit display; (5) after the fix, observe a “state changed” repaint to 1 and no wallet prompt until Claim is pressed again. Repeat with a partial claim between an owner's Revoke display and click.

### F-08 — The Set editor refuses duplicate addresses even though the documented contract rule accepts them

**Location:** `app/src/model.js:242` and `app/src/model.js:252`; the contract rule represented by this same front end is stated at `app/src/index.html:2333`.

**Severity: Low.** Any owner can trigger this by pasting the same valid listed address twice. No attacker or funds are required; the UI blocks a transaction the documented contract accepts, so the user must manually normalize the list or bypass the page.

The shared `pasted` helper marks a repeated key as `dup`, and `verdictOfPaste` rejects every duplicate for Set. The documentation says Set permits the same address twice and the later total stands. This is not merely stricter presentation: the button is locked and valid calldata cannot be submitted through the application.

**One-line reproduction:** paste `0x1111...1111 1` and `0x1111...1111 2` into Set for an existing row; the page says “an address is on two lines” and disables Set although the later total is valid contract input.

**Fix requirements:** make `parseSet` model the contract's duplicate semantics exactly, including the order and net/surplus arithmetic when the later total replaces the earlier one. Do not weaken Add's duplicate refusal, which is a different contract rule.

**Node test:** add a case to `model.test.mjs` for `Model.parseSet` with one existing row and two lines for the same address. Assert `ok === true`, preserved calldata order (or an explicitly equivalent last-write normalization), the final total equals the second line, and `net`/solvency equals the contract fixture. Keep a companion test asserting `parseRows` for Add still rejects duplicates.

**Recorded browser steps:** (1) open an owned, unfrozen test drop with one listed address at 3 units; (2) open Manage recipients → Set; (3) paste that address with 1 and then 2 on two lines; (4) currently observe the disabled button and duplicate warning; (5) after the fix, observe an enabled Set action with the final/net figures matching the contract, submit on the test chain, and verify the row ends at 2.

### F-09 — Add validates “already listed” against only the first 50 rows

**Location:** `app/src/index.html:1766`, `app/src/index.html:1768`, and `app/src/index.html:1821`.

**Severity: Low.** A user must operate a drop with more than 50 entries and paste an address outside the first snapshot page. The UI incorrectly labels it as a valid new entry. The exact preflight should stop the eventual send, so the demonstrated cost is a blocked workflow and misleading validation rather than gas or asset loss.

`listedOf` constructs its set only from `d.snap.page`, whose limit is `PAGE = 50`. Unlike Set/Revoke, Add performs no `allocationOf` lookup for pasted addresses. The comment explicitly delegates the missed case to the contract. That leaves the page looser than `AlreadyListed`: it builds the transaction and only the later preflight discovers the refusal.

**One-line reproduction:** on a 51-recipient drop, paste recipient 51 into Add with a positive amount; the editor reports a new valid entry, then preflight returns `AlreadyListed`.

**Fix requirements:** resolve every syntactically valid Add address with `allocationOf` (bounded/concurrent as the other editors are), and keep the action disabled while any row is unread or already listed. The snapshot page may remain a cache, but cannot be the authority for membership.

**Node test:** add `add-membership.test.mjs` over the Add editor state loader. Provide a snapshot whose first page omits address 51 and mock `allocationOf(address51)` as a listed row; assert the row is marked existing, `parseRows`/the action is not OK, and no preflight/send is attempted. Assert a zero row becomes eligible.

**Recorded browser steps:** (1) create/load a test drop with 51 recipients; (2) open Manage recipients → Add; (3) paste the 51st address and an amount; (4) currently observe a valid summary followed by a preflight failure when Add is clicked; (5) after the fix, observe “already listed” before the button enables and no RPC preflight or wallet prompt.

### F-10 — Salt numbers lose precision above 2^53 and are not bounded to their 96-bit field

**Location:** `app/src/index.html:2087`, `app/src/index.html:2097`, and `app/src/model.js:189`.

**Severity: Low.** A creator must deliberately use a salt number above JavaScript's safe-integer range or above `uint96`. No attacker is required. Adjacent displayed salt numbers can map to the same `bytes32`, breaking the promised deterministic index; values above 96 bits produce malformed overlong bytes and block a legitimate action. External systems using the exact displayed number can derive a different address.

`createCheck` converts the string to `Number` and checks only `Number.isInteger(n) && n >= 1`. `createPredict` passes that rounded number to `Model.salt`. In Node, `9007199254740993` became `9007199254740992`, producing the latter salt. `2^96` made `Model.salt` return one extra hex digit; the ABI encoder for `bytes32` does not truncate or reject it.

**One-line reproduction:** enter salt # `9007199254740993`; the page computes the salt ending `...20000000000000`, identical to # `9007199254740992`, rather than `...20000000000001`.

**Fix requirements:** parse the input string directly as `BigInt`, require canonical decimal syntax and `1 <= n <= 2^96 - 1`, and make `Model.salt` independently enforce a 20-byte sender and 96-bit number, returning exactly 32 bytes or throwing.

**Node test:** extend `model.test.mjs` for `Model.salt` and the create validator. Assert exact, distinct salts at `2^53`, `2^53+1`, and `2^96-1`; assert `0`, negative/nondecimal text, malformed senders, and `2^96` are rejected; assert every accepted result matches `/^0x[0-9a-f]{64}$/`.

**Recorded browser steps:** (1) connect a test wallet and open Create; (2) enter `9007199254740993`; (3) currently compare the shown prediction with an independent exact-BigInt derivation and observe the mismatch/collision with `9007199254740992`; (4) after the fix, verify the two inputs produce distinct predicted addresses; (5) enter `2^96` and verify the page refuses it before any RPC call or wallet prompt.

## Required surface accounting

This section records the reviewed paths without assigning an overall score or posture.

- **Markup sinks:** on-chain drop names are escaped before `innerHTML` in the dapp (`app/src/index.html:1684`) and widget (`app/src/widget.js:205`); token symbols flow through escaped amount output (`app/src/index.html:748`, `app/src/widget.js:200`). URL attributes in the widget are restricted to HTTP(S) before escaping (`app/src/widget.js:197`). Provider identifiers are the exception described in F-04. Build-time strings are the exception described in F-05.
- **Contract identity:** the configured factory is build-provided and unauthenticated (F-02); arbitrary route/widget contracts are checked only for code/ABI shape (F-03). `CFG.app` is build-provided and only used for live detection/docs, with no identity check (`app/src/index.html:614`). The snapshot-provided token, owner, and pending owner are trusted as statements by whatever contract answered; this becomes dangerous when the responder is not authenticated. The hardcoded support address is enabled by code existence alone (`app/src/index.html:2391`) and then receives a plain payment, so a release should pin its intended identity per chain as well.
- **Address derivation:** the sender-bound salt is assembled locally, subject to F-10. Featured and newly created Drop addresses are taken from `predict` rather than derived (F-06). Route addresses and widget `data-drop` are caller-controlled, by design, but are not authenticated (F-03). Registry, explorer, and support addresses are hardcoded; token/owner addresses come from snapshot responses.
- **UI/contract arithmetic:** deadline uses the documented strict `now > deadline` comparison and enforces the `uint32` ceiling (`app/src/model.js:318`). Amount parsing is integer/BigInt-based. The demonstrated mismatches are duplicate Set rows (F-08), Add membership beyond the first page (F-09), and the salt field bound/precision (F-10). Batch caps can be zero for a very low or malicious `gasLimit`; `Model.chunk(rows, 0)` would not advance (`app/src/model.js:309`), so the editor should also explicitly refuse a zero cap rather than loop if such a block response is accepted.
- **Pre-send freshness:** the wallet chain is re-read at `app/src/index.html:273`, and every transaction is preflighted with its exact parameters at line 280. Typed values such as seed, owner, and create fields are read when clicked. Amount-less effect calls remain stale as described in F-07. Set/Add stale solvency normally becomes a preflight refusal rather than a different successful parameterized transaction.
- **Wallet/provider input:** account arrays are not shape-validated, hashes/topics are not validated, and their markup impact is F-04. `Wallet.readChain` replaces stale chain state with the latest answer before each send. Promise resolution itself cannot occur twice, while route tokens prevent late route reads from painting over a later route; malformed values and event ordering still have to be rejected at ingress rather than trusted.
- **Build:** substitutions, broadcast selection, and the inline-script assertion were reviewed. F-05 covers executable substitution. `assertInlineScripts` does enforce the stated narrow property—no attributes on detected script opening tags—but it is not and cannot currently serve as a general HTML-injection guard.
- **Gateway headers:** permissive `Access-Control-Allow-Origin` exposes the immutable document bytes cross-origin, but those bytes are already public on chain and no secret response data is present in these files. It does not mitigate the executable response-body injection in F-01.
