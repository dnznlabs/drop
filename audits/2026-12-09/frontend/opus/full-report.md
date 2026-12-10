# Front-end leg — full report

Tree: `drop-frontend-09a654cfdb06` at `396a268` (branch `master`, clean at start and at end).

## What this leg could and could not do — read first

- **No browser, no network.** Every finding below is argued from source. Where a claim depends on
  behaviour I could not see, it is labelled **UNVERIFIED** with the reason.
- **The contracts are not in this tree.** `src/`, `docs/REFERENCE.md`, `out/` and `broadcast/` are
  absent. Every comparison of page validation against contract arithmetic is made against what the
  page's own comments say the contract does. A finding that depends on the contract says so.
- **`audits/SCOPE.frontend` and `README.md` are not in this tree.** The scope I reviewed is the
  eight-path list in the prompt. `app/src/host.html`, `theme.css` and `drop.css` are referenced by
  the build and are absent too. `app/build.mjs:183` would throw on the missing `host.html` before it
  writes anything.
- **No `test/` directory is present**, so there is no `node --test` suite to extend. The node tests
  named below follow the file names the source comments cite (`test/model.test.mjs`,
  `test/widget.test.mjs`, `test/wallet.test.mjs`, `test/nowallet.test.mjs`, `test/build.test.mjs`).
  Each one says what it must assert. None of them was written or run.
- **The one thing I executed:** a read-only `node -e` that redid the build's inline step, DEV-fence
  strip and minify in memory, without substitution, then checked that each of the four resulting
  `<script>` bodies parses with `new Function`. All four parse, and no `Q.` reference survives the
  production strip. Nothing was written to disk.

## Severity scale

Each severity is stated with its precondition.

- **Critical:** an unprivileged attacker moves or locks other people's funds, or runs script in the
  origin, with no help from the victim beyond normal use.
- **High:** the same outcome, but it needs a modest precondition, such as the victim following a
  link or signing what the page tells them to sign.
- **Medium:** the first-party page states something false that a user plausibly acts on with money
  or irreversible writes, or a value or ownership loss that depends on the contract's behaviour.
- **Low:** a false or misleading statement with limited consequence, loss of availability of a final
  upload, or a defence that holds today only because of an unrelated check.
- **Info:** architectural exposure the page cannot fix by itself, recorded so the rollup can weigh
  it.
- **Nit:** correctness or consistency problems with no security consequence I could construct.

## What was checked and found guarded

These are sinks I traced and found held. The rollup can use this list to tell a sink the other leg
flagged from one this leg missed.

- Every `innerHTML` and template sink in `index.html` that takes chain or provider text goes through
  `esc` (`index.html:469`), which strips bidi controls and escapes `& < > "`. This covers:
  - the drop name (`:1557`, `:1624`, `:1725`)
  - token symbols, through `amt()`, at every call site I found
  - revert and node messages (`:312`, `:315`)
  - poll errors (`:288`)
  - every `e.message` sink (`:1645`, `:1681`, `:1789`, `:2176`, `:2517`)
- Every address or hash that reaches an `href`, `title` or `data-*` attribute passes `ext`
  (`:408–415`), which shape-checks before building the URL. Explorer bases are constants.
  `chainHref` output is escaped (`:648`, `:658`, `:2460`).
- The widget's `data-link` is limited to `http:` and `https:` (`widget.js:202–203`) and escaped
  (`:207`). Its `data-drop` and `data-for` are shape-checked (`:182–183`). Its error text goes
  through `esc` (`:173`).
- Wallet names and phone links are built as nodes with `textContent` (`index.html:423–433`). The
  link `href`s have a constant `https://` prefix (`wallet.js:396`).
- Build substitutions are shape-checked before splicing (`build.mjs:96–126`). The shapes exclude
  quotes and angle brackets, and a token with no declared shape fails the build.
- I found no `</script` and no `<!--` inside any inlined JS file. I found no `/*` inside a string
  literal that the minifier's comment regex (`build.mjs:140`) would eat. No template-literal line
  begins with `//`.

I found no markup-injection path. The findings below are about identity, trust and arithmetic.

---

## F-1 · Medium · The docs widget preview renders any contract as a drop on the first-party origin, bypassing the clone check

**Where:**
- `app/src/index.html:2472` (`docArg` accepts any 40-hex address after `#/docs#widget/`)
- `index.html:2295`, `:2302`, `:2305` (`widgetDocs` mounts `.wdg[data-drop=WDROP]`)
- `index.html:2379` (`DropWidget.mount`)
- `app/src/widget.js:175–198` (`render` reads `snapshot` with no code check)

**What happens.** The drop page refuses any address whose code is not this factory's clone
(`index.html:705`, `:2525–2527`). That refusal is the review's R-01. The docs route does not apply
it.

`#/docs#widget/0xANY` sets `WDROP` and mounts two live widget sheets on that address. Each sheet
reads `snapshot(0,0)` through `PUBLIC_RPC` (or `window.ethereum` on a chain without one) and paints
whatever answers. That covers:

- the name (escaped, so text only)
- claimed, unclaimed, surplus and funded figures
- the recipient count
- "frozen" and "closed"

The section is captioned "live · the drop at 0x…" on the app's own origin. The copy-paste snippets
in the same section (`:2299–2300`) embed the attacker's address beside the build's SRI hash, so the
page hands out an integrity-pinned embed of a fake drop.

The widget itself has no identity check either. For a third-party host that is the host's
responsibility. For the dapp's own docs page it is the project vouching for the contract.

**Precondition and cost.** Anyone can deploy a contract whose `snapshot(uint256,uint256)` returns a
well-formed struct, for one deployment's gas. The victim must open a link. Nothing is signed through
this view, so nothing moves directly. The harm is a first-party page showing invented solvency
under an attacker-chosen name, such as `"Season 3 rewards — claim at <phishing domain>"`, at a URL
that stays valid for as long as this upload is served.

**Reproduction.** Deploy a contract that answers `snapshot` with `name="Official airdrop — claim at
example.invalid"` and `balance=10^24`. Open `<gateway>/<chain>/#/docs#widget/<that address>`. Both
sheets show `Ξ1,000,000.0000 funded` under that name.

**Node test.** Add to `test/widget.test.mjs`: render a mount against a stub provider where
`eth_getCode` returns `0x6080…` (not the clone) and `eth_call snapshot` returns a valid struct.
Assert that the element ends in the `.dp-err` state and that its text contains no part of the
returned name.

This needs a fix that gives the widget the clone bytes. `build.mjs:153` already runs `substitute`
over `widget.js`, so a `__DROP__` token in the widget would carry the implementation address. The
widget can then compare `eth_getCode` against `5f5f365f5f37365f73‖impl‖5af43d5f5f3e6029573d5ffd5b3d5ff3`.

A second assertion goes in a lifted `widgetDocs` test (the way `test/nowallet.test.mjs` lifts from
`index.html`): for a `WDROP` that `loadDrop` reports `foreign`, the HTML contains no `class="wdg"`.

**Browser steps.**
1. Start on anvil with the dev build. In a terminal, deploy any contract with a `snapshot` that
   returns a fixed struct, for example a Foundry `MockSnapshot`.
2. Open `http://…/#/docs#widget/<mock address>` and scroll to "The widget".
3. **Now:** two sheets render the mock's name and figures under "live · the drop at 0x…", and the
   snippet shows `data-drop="<mock>"`.
4. **After the fix:** the sheets show the widget's red failure line ("… is not a drop …"), and the
   preview caption and snippet fall back to the featured drop or are withheld.

---

## F-2 · Medium (UNVERIFIED — depends on `Drop.init`) · Create accepts the zero address as owner, and a codeless "token"

**Where:**
- `app/src/index.html:2136–2137`: owner is checked only with `isAddr` and `checksumOk`. The zero
  address passes both.
- `index.html:2134–2135`, `:2121–2127`: the token is checked only for shape. `probeToken` describes
  an address with no code as "an ERC-20 — it did not answer…".

**What happens.** The transfer path refuses the zero owner (`:1989`, `:1996`). The create path does
not.

`create(name, token, 0x0, deadline, strict, salt)` is sent with the ETH seed as `value`
(`:2217–2219`). If `init` does not refuse a zero owner, the drop is born ownerless. Per the page's
own text (`:1978–1981`), nobody can then add, set, revoke, freeze or sweep, so the seed is locked
for good.

The preflight (`:280`) only saves the user if the contract reverts. The `Unauthorized` text
(`model.js:156`, "`init`'s guards") suggests some guard exists, but which conditions it covers is
not visible from here.

The codeless token is the same shape of problem. The token is fixed for the drop's life, and a
mistyped address (an EOA, or a token on another chain) gives a drop that can never be seeded
usefully. The page describes it as an ERC-20.

**Precondition.** The user typed or pasted `0x000…000` into owner, for example after a spreadsheet
default or a failed name resolution pasted back. Cost: the seed. Self-inflicted, but the page
endorses it with a live Deploy button.

**Reproduction.** On `#/create`, set name `x`, owner `0x0000000000000000000000000000000000000000`,
seed `1`, salt `1`. Deploy becomes enabled. If the contract accepts it, the drop page then shows
`owner 0x0000…0000`, no manage section for anyone, and `Ξ1.0000` surplus forever.

**Node test.** Lift `createCheck`'s rule into `Model` (or test it lifted from `index.html`, as
`nowallet.test.mjs` does). Assert that `owner = ZERO` yields a refusal string (`'the zero address
cannot own a drop'`) and a disabled button.

A second assertion: for a token address where a stub `eth_getCode` answers `0x`, the create check
refuses with "no contract at that address on <chain>".

**Browser steps.**
1. Connect a wallet on anvil and open `#/create`.
2. Fill in name `x` and owner `0x0000000000000000000000000000000000000000`. Leave token blank,
   seed `0.01`, salt `7`.
3. **Now:** "will deploy to 0x…" appears and Deploy is enabled.
4. **After the fix:** the status line reads the zero-owner refusal in red and Deploy stays disabled.
   Repeat with the token set to an EOA, such as the connected account. **Now:** "an ERC-20 — it did
   not answer…". **After:** a "no contract at that address" refusal.

---

## F-3 · Low · After create, the page believes the receipt's `Created` log over the address it computed itself, and in the lagged path that receipt is the wallet's

**Where:**
- `app/src/index.html:2225` (`createdIn(r.receipt) || D.predicted`)
- `:488–491` (`createdIn`)
- `:244–249` and `:294–296` (the receipt returned to the caller can come from `Wallet.provider()`)
- `:2227` (`addRecent(to)` and `location.hash = …`)

**What happens.** The page computes the drop's address locally (`predictLocal`, `:483–484`). It
cross-checks the factory's `predict()` against it and refuses to send on disagreement (`:2167–2171`).
That is the "addresses that can be computed are computed locally" rule, done right.

After the write lands, though, it discards that result and takes whatever address the receipt's
first `Created` log from `CFG.factory` names in `topics[1]`.

When the page's endpoint has not produced the receipt within 120 s, the receipt comes from the
wallet's provider (`:247–248`). The wallet's receipt is then also trusted for `status === '0x1'`
(`:292`) and for `blockNumber`, which pins every later read (`:293`, `:731–737`).

A wallet endpoint that lies can send the user to any address. That address is written permanently
into `drop.recent.<chain>` in localStorage (`:618`). If it is a genuine clone created by the
attacker, perhaps with the same name, it passes `isClone`. The user lands on "their new drop", owned
by someone else.

The likely next action is to copy that address — the docs invite writing a drop's address into
other contracts — or to send the token to it. The ownerBar's token instructions only show for the
owner, but the address is printed with a copy button (`:1724`).

**Precondition.** The wallet's RPC lies, and the page's own endpoint lags by more than 120 s (or the
page's endpoint itself lies). Cost to attacker: one `create` of a look-alike drop.

**Reproduction.** Use a dev provider that answers `eth_getTransactionReceipt` from the wallet with
`{status:'0x1', blockNumber, logs:[{address:factory, topics:[topic(Created), pad(0xATTACKER), …]}]}`
while the page's endpoint returns `null`. After Deploy, the hash becomes `#/drops/0xATTACKER`.

**Node test.** Lift `createdIn` and the post-create choice into a function, for example
`landedDrop(receipt, predicted)`. Assert that:
- a receipt whose log names an address other than `predicted` yields `{ to: predicted, mismatch:
  true }`, never the log's address;
- a receipt with no `Created` log yields `predicted`;
- in the lagged branch, `tx()` reports `stage: 'pending'` rather than `ok: true` unless the page's
  own provider confirms the receipt. Assert this on a stub where the wallet returns a receipt and
  the page's provider returns `null`.

**Browser steps.**
1. Use a dev build with `?rpc=` pointed at a local proxy that answers receipts for the "wallet" and
   withholds them from the page endpoint. This needs the proxy, so it is a scripted setup step.
2. On `#/create`, deploy salt 1.
3. **Now:** after about 120 s, "landed in block N · your wallet's endpoint has it…" appears, and the
   page opens `#/drops/<address the proxy named>`.
4. **After the fix:** it opens `#/drops/<the address shown as "will deploy to">`, or says the
   receipt disagrees with the computed address and opens nothing.

---

## F-4 · Low · The factory's identity is its own answer to `implementation()`, and that answer is compared to a value derived from the same address

**Where:**
- `app/src/index.html:684–691`
- `app/build.mjs:84–91`

**What happens.** `load()` accepts `CFG.factory` when its code is non-empty and
`implementation()` returns `CFG.impl`. No codehash is compared. Any contract can return a constant.

`CFG.impl` is either `--set DROP=` or CREATE2-derived *from `CFG.factory`* (`build.mjs:89`). So a
wrong factory address produces a matching wrong `impl`, and the check proves nothing about the
factory.

Every write that names the factory sends to it: `create{value: seed}` at `:2217`. The R-05 predict
cross-check is computed from the same `CFG.factory` and `CFG.impl`, so it agrees with a wrong
factory too.

The factory address reaches the page from a broadcast log (`build.mjs:63–78`, the first creation
named `DropFactory` across every script dir on that chain) or from `--set`. Either is "trust", not
"derived".

**Precondition.** A wrong build input: a stale or mock `DropFactory` broadcast on the target chain,
a typo in `--set DROPFACTORY=`, or a compromised build machine. Cost: every create's seed goes to
whatever is at that address, for the life of an upload that cannot be patched.

**Reproduction.** Build with `--set DROPFACTORY=<a contract whose implementation() returns
CREATE2(itself, 0, keccak(Drop initcode))>`. The page loads normally and Deploy sends
`create{value}` to it.

**Node test.** Add to `test/build.test.mjs`: the build computes the expected factory runtime from
`out/DropFactory.sol/DropFactory.json` `deployedBytecode`, with the `implementation` immutable
patched to `DROP`. It emits that runtime's keccak as a new shaped token, `__FACTORY_CODEHASH__`.

Assert that:
- the build refuses when the artifact is missing;
- a lifted `factoryOk(code, impl)` from `index.html` returns false for code whose keccak differs,
  even when `impl` matches;
- it returns true for the exact runtime.

**Browser steps.**
1. Use a dev build against anvil with `--set DROPFACTORY=<mock factory address>`, where the mock
   returns the derived implementation.
2. Open `#/`.
3. **Now:** the landing page renders and `#/create` offers Deploy.
4. **After the fix:** the page shows "… is not this build's DropFactory" and nothing below it.

---

## F-5 · Low · The build derives `DROP` from the local `out/` artifact with no evidence it matches the deployed implementation, and a mismatch bricks a final upload

**Where:** `app/build.mjs:84–91`

**What happens.** `DROP` is `CREATE2(factory, 0, keccak(out/Drop.sol/Drop.json bytecode.object))`.
That artifact is whatever was last compiled on the build machine. Any difference from what the
factory deployed breaks the derivation:

- a source edit since deploy
- a different optimizer run count or profile
- a metadata-hash setting
- a library placeholder, which `Eth.hexBytes` would silently parse as zero bytes because
  `parseInt` returns `NaN`

Every page check that depends on `CFG.impl` then fails:

- `load()` throws "not this build's DropFactory" (`index.html:691`), and the whole app is a
  one-line error
- every drop reads `foreign` (`:705`)

The build has no network, so it cannot notice. The upload is final.

The broadcast log the build already reads records the implementation. Foundry writes contracts
created inside a transaction under `transactions[i].additionalContracts`, with their address. That
field is read nowhere. (UNVERIFIED that the deploy script's log carries it. I have no broadcast file
here.)

**Precondition.** None adversarial. A recompile between deploy and build is enough. Cost: an upload
that renders nothing but an error, permanently.

**Reproduction.** Deploy, change one comment in `Drop.sol` with a metadata hash enabled, run
`forge build`, then `node app/build.mjs --chain <id>`. Open the dist: "… is not this build's
DropFactory".

**Node test.** Add to `test/build.test.mjs`: given a fixture `run-latest.json` whose `DropFactory`
transaction lists `additionalContracts[0].address = X`, and an artifact that derives `Y ≠ X`, the
build exits non-zero and names both. When they agree it emits `X`. When neither `--set DROP` nor
`additionalContracts` exists, it refuses rather than trusting the artifact alone.

**Browser steps.**
1. Build against a broadcast fixture with a mismatched artifact.
2. **Now:** the build succeeds, and opening `dist/index.html` against the chain shows "… is not
   this build's DropFactory" with no landing page.
3. **After the fix:** the build refuses, so there is no dist to open. Rebuild with a matching
   artifact and the landing page renders.

---

## F-6 · Low · Activity logs are not bound to the drop or to the requested range, and a wallet-supplied block sets the history floor and the "complete" claim

**Where:**
- `app/src/index.html:1368–1387` (`decodeActs` keeps every log returned, with no check of
  `l.address`, its block against the window, or `removed`)
- `:1536` (`older()` reads through `Wallet.provider()`)
- `:1547` (`whole: true` unconditionally)
- `:1602–1606` (`minedrops` writes `S.mineBlocks[addr] = l.blockNumber` from the wallet's logs)
- `:1161` (`ownFloor` reads that value)
- `:1955–1962` (`opsHTML`)

**What happens.** The history list, the "revoked" figures (`revokedAmount`, `:801`), the claim ages
(`since`, `:797`) and the operator list are all built from logs.

The **operator list appears in the meta block, read by visitors** (`:878`), **and in the owner's
manage box** (`:1958–1961`).

A wallet endpoint, which this page treats as untrusted, can do three things:

1. **Inject logs** from any address or block. This produces fake "claimed Ξ… → 0x…" rows, fake
   revoked amounts, and fake operators labelled "may credit, nothing else".
2. **Omit logs.** It answers `[]` to every window of `load older`. `older()` then sets
   `whole: true`, and the owner box states "**This drop has no operators.**" while an operator set
   before the last 24 hours is still live and able to `credit`.
3. **Move the floor.** After the "mine" tab is opened, `S.mineBlocks` holds the wallet's
   `blockNumber`. A value near the head makes `readFloor` start at the head and makes `whole` true
   on the very first read (`:1396`).

The owner then decides whether to freeze, or whether to remove an operator, on a false
"no operators".

**Precondition.** The user's wallet points at a dishonest or broken RPC. Most public wallet RPCs are
third parties. Cost: nothing for the endpoint. Funds are not moved by the page.

**Reproduction.** Use a wallet RPC that answers `eth_getLogs` with `[]`. On a drop with an
`OperatorSet(op, true)` older than a day, press "load older". The owner box then reads "This drop
has no operators."

**Node test.** Add to `test/model.test.mjs`, after moving the filter into `Model` as
`keepLogs(logs, address, a, b, topics)`. Assert that it drops:
- a log whose `address` differs from the drop's;
- a log whose block is outside `[a, b]`;
- a log with `removed: true`;
- a log whose `topics[0]` is not in the requested set.

A second test lifts `ownFloor` and asserts it never exceeds `CFG.factoryBlock`'s replacement by a
value that came from the wallet. Concretely: `S.mineBlocks` is only written from a page-provider
read.

**Browser steps.**
1. Use the dev build with `?rpc=` set to a proxy that returns `[]` for `eth_getLogs` and forwards
   everything else. Pick a drop whose `setOperator(op, true)` happened more than 24 h of chain time
   ago; on anvil, warp time with `cast rpc evm_increaseTime`.
2. Connect as owner, open `#/drops/<drop>` and press "load older".
3. **Now:** the operators box reads "This drop has no operators."
4. **After the fix:** it still lists the page-provider's operator, or says the history is
   incomplete. A proxy that injects a foreign-address log shows no extra row.

---

## F-7 · Low · The wallet's chain is checked before the preflight and not again before the send

**Where:** `app/src/index.html:273–283`

**What happens.** The order is: `readChain()`, then compare, then `await` the preflight
`eth_call` (a network round trip on the page's endpoint), then `Wallet.send(params)`.

A chain switch inside that window is only caught by the `chainChanged` reload (`wallet.js:310–314`).
That reload races the already-issued `eth_sendTransaction`. `params.chainId` is set, but the page's
own comment (`:128–130`) records that at least one wallet ignores `chainId` in a call object. If it
does so on `eth_sendTransaction`, the transaction is signed on the other chain.

For `create{value}` (`:2217`), seed (`:1833–1836`) and support (`:2412`), that sends value to an
address that may be empty on that chain.

**Precondition.** The user, or a wallet auto-switching per site, changes network during the
preflight, on a wallet that ignores `chainId` in the send. Cost: the value sent. Narrow, but the
remedy is one more read.

**Reproduction.** On a slow page endpoint, press Deploy and switch the wallet's network while
"checking the call against the chain…" is showing. The send prompt appears for the new chain.

**Node test.** Add to `test/wallet.test.mjs`, or a lifted `tx` test: use a stub wallet whose
`eth_chainId` answers the build's chain on the first call and another chain on every later call.
Assert that `tx()` returns `{ ok: false, stage: 'chain' }` and that the stub's
`eth_sendTransaction` was never called.

**Browser steps.**
1. Use the dev build with `?rpc=` set to a proxy that delays `eth_call` by 5 s. Connect a wallet
   (MetaMask with a custom network works) on the right chain.
2. Press seed. During "checking the call against the chain…", switch the wallet's network.
3. **Now:** a send prompt for the other chain may appear, depending on the wallet, or the page
   reloads mid-prompt.
4. **After the fix:** the status line reads "your wallet is on <other> — this app lives on <chain>"
   and no prompt appears.

---

## F-8 · Low · The identity checks are answered by the same endpoint they guard, and value-bearing sends have no second source

**Where:**
- `app/src/index.html:703–705` (`eth_getCode` through `pageRead()`)
- `:706` (`snapshot`, through the same provider)
- `:752` (owner comparison)
- `:1831–1836` (seed)

**What happens.** `isClone` is a good check against a wrong *address*, such as an attacker's link
to a look-alike contract. It is not a check against a lying *endpoint*, because the code and the
snapshot come from one `PUBLIC_RPC` host. That is a third party: publicnode, `mainnet.optimism.io`
and others.

If that host lies, it can return clone code and `owner = <victim>` for an attacker's contract at
`#/drops/0xATTACKER`. The victim is then shown "you own this drop" with a live **seed** button that
sends ETH to `0xATTACKER` (`:1834`).

The preflight goes through the same endpoint, so it agrees. The wallet's own endpoint is an
independent source the page already holds, and it is never asked.

**Precondition.** The public endpoint is compromised or malicious, and the victim follows a link.
Cost: the seed amount.

**Reproduction.** Use a dev provider that answers `eth_getCode(0xATTACKER)` with the clone bytes
and `snapshot` with `owner=<connected account>`. Open `#/drops/0xATTACKER`, enter seed `1` and
press seed. 1 ETH goes to `0xATTACKER`.

**Node test.** Add to a lifted `tx` test: for any send with `value > 0` whose `to` is a drop, assert
that `tx()` first calls `eth_getCode(to)` on the **wallet** provider. When that answer differs from
the page provider's (stub them to differ), assert `{ ok: false, stage: 'preflight' }` with no
`eth_sendTransaction`.

**Browser steps.**
1. Use the dev build with `?rpc=` set to an honest anvil, so the wallet is honest. Patch
   `PUBLIC_RPC[31337]` to a proxy that rewrites `eth_getCode` and `snapshot` for one address.
2. Open that address as described above and press seed.
3. **Now:** the send prompt appears.
4. **After the fix:** the status line reads that the wallet's endpoint disagrees about the code at
   that address, and no prompt appears.

---

## F-9 · Low · Vault calldata is copied without its target, so a vault owning several drops can submit an irreversible write to the wrong one

**Where:**
- `app/src/index.html:336` (`wctl` in vault view)
- `:374–381` (copies `Eth.enc(w.sig, args)` only)
- `:320` ("copied · N bytes")

**What happens.** In the vault view every owner write is "copy calldata for your vault". This
includes `freeze()`, `transferOwnership(addr)`, `sweep(owner, x)` and `setOperator`. The clipboard
receives only the calldata. The status line does not name `w.to`.

A Safe signer who owns two drops pastes `freeze()` or `transferOwnership(...)` into a transaction to
whichever drop address they have to hand. Both are irreversible or ownership-moving, and both are
valid on any drop the vault owns.

The page knows the target (`w.to`) and drops it.

**Precondition.** A vault owning more than one drop, and a signer who copies the address from
somewhere else. Cost: freezing or transferring the wrong drop.

**Reproduction.** As a vault signer on drop A, open "freeze the table", tick both boxes and copy the
calldata. The clipboard holds `0x62a5af3b` and nothing tells the signer it must go to A.

**Node test.** Lift `copyCalldata`, or the `[data-cd]` handler, into a testable function. Assert
that its output names the target (`{ to: d.addr, data }`, or a status string containing the full
`d.addr`). Assert also that the copied text, if a single string, is the
`to=<addr> data=<hex> value=0` form a Safe transaction builder accepts.

**Browser steps.**
1. On anvil, make a Safe-like contract with `isOwner(acc)` returning true the owner of two drops.
2. Open drop A, open freeze, tick both boxes and press "copy calldata for your vault".
3. **Now:** the status reads "copied · 4 bytes".
4. **After the fix:** it reads "copied · submit to 0x<A full address> · 4 bytes", or the clipboard
   holds both the address and the data.

---

## F-10 · Low (UNVERIFIED — depends on `Drop.init`) · `isClone` proves the bytecode, not that this factory created the drop, and the refusal text claims the latter

**Where:** `app/src/index.html:480–481`, `:2526`

**What happens.** The 45-byte clone is public. Anyone can deploy it, with any deployer and any salt,
pointing at `CFG.impl`. Whether such a clone can then be initialised by its deployer depends on
`init`'s guard. If the guard is only "not yet initialised" rather than "caller is the factory", an
attacker gets a drop the page treats as one of the factory's, outside the factory's `Created` log
and outside "mine".

Consequences are limited: the logic is the real implementation. But the page's sentence at `:2526`
("not a drop this page's factory created — its code is not a clone of …") equates the two, so a
reader takes "is a clone" as "came from the factory".

**Precondition.** `init` callable by a non-factory caller. Cost: one deploy.

**Reproduction.** Deploy the clone bytes directly with `cast send --create`, call `init(...)`, then
open `#/drops/<it>`. It renders as a drop.

**Node test.** If the contract allows this, assert that a lifted `loadDrop` with a stub returning
clone code but no `Created(…, addr)` log from `CFG.factory` yields `{ foreign: true }`. Otherwise,
change the `:2526` wording and assert the new string in `test/docs.test.mjs`. That test pins facts,
so assert the fact "code is not a clone of <impl>" rather than the claim about the factory.

**Browser steps.**
1. Deploy the bare clone on anvil and attempt `init`.
2. If it succeeds, open the drop page. **Now:** it renders. **After:** the foreign notice appears.
3. If `init` reverts, no browser step applies. This finding then reduces to the wording.

---

## F-11 · Low · `__COMMIT__` is typed by hand, not derived, but the page presents it as fact in a document that cannot be corrected

**Where:**
- `app/build.mjs:99` (shape only)
- `app/src/index.html:90`, `:2330`

**What happens.** The footer links "the commit this page was built from", and the docs eyebrow
prints it. Nothing in the build reads `git rev-parse HEAD` or refuses a dirty tree. Any 7–40 hex
string passes.

A stale `--set COMMIT=` in a deploy script points every reader, including reviewers comparing
source, at the wrong tree, permanently.

**Precondition.** Operator error, or a dirty working tree at build time. Cost: the audit trail for a
final upload.

**Reproduction.** `node app/build.mjs --set COMMIT=deadbeef …` succeeds, and the footer links
`…/tree/deadbeef`.

**Node test.** Add to `test/build.test.mjs`: the build derives `COMMIT` from git. A `--set COMMIT`
that differs from `HEAD` exits non-zero. A tree with uncommitted changes under `app/` or `src/`
exits non-zero unless `--dev`.

**Browser steps.**
1. Build with a wrong `--set COMMIT` and open `dist/index.html`.
2. **Now:** the footer shows the wrong hash.
3. **After the fix:** the build refuses, so there is nothing to open. Building at a clean `HEAD`
   shows `HEAD`'s short hash.

---

## F-12 · Low · The home route is a full-page error whenever the featured drop is missing, foreign or unreadable

**Where:** `app/src/index.html:2508–2532` (the `!m` case shares the drop route's early returns)

**What happens.** `landing()` has its own fallback, "could not read the featured drop."
(`:1555`). It is unreachable for these cases:

- the featured address has no code
- its code is not a clone
- the endpoint throws once, for example on a throttle

`routeIn` returns first with "could not read a drop at … nothing is deployed there" or "could not
read the drop at …". The hero, the create button, the load field and the explanation are all
replaced.

`FEATURED_SALT` is a build input that nothing checks against the chain. An upload made before the
featured drop exists shows an error as its home page until that drop is created. A public endpoint
that rate-limits shows the same.

**Precondition.** None adversarial. A rate-limited endpoint is enough. Cost: the front page of a
final upload.

**Reproduction.** Build with a `FEATURED_SALT` whose drop was never created and open `#/`.

**Node test.** Lift `routeIn`'s branch selection into a function, for example
`homeOutcome(d | error)`. Assert that `missing`, `foreign` and a thrown read all select `landing`
with `S.drop = null`, never the drop-route notice.

**Browser steps.**
1. On anvil, build with `--set FEATURED_SALT=0x<sender><n not yet used>` and open `#/`.
2. **Now:** a red "could not read a drop at … nothing is deployed there" with no landing page.
3. **After the fix:** the landing renders, with "could not read the featured drop." in the side
   column.

---

## F-13 · Info (impact Critical, precondition gateway compromise; not fixable in the page) · A gateway-injected script owns the page, and every upload on an origin shares it forever

**Where:**
- the document as a whole
- `app/src/index.html:10` (the first inline script)
- `:604`, `:609`, `:631` (localStorage keys)
- `model.js:499–506` (gw44 serves every chain under one origin)

**What happens.** A script the gateway places before ours runs first, in our origin. It can:

- replace `fetch`, `BigInt`, `JSON` or `TextDecoder`, which every RPC read and decode depends on
- announce a fake EIP-6963 wallet under any `rdns`, which `wallet.js:257–258` accepts and
  `pickWallet` remembers
- pre-declare a global `const Eth` or `const Model`, which makes our first `<script>` fail with a
  redeclaration `SyntaxError`, leaving a page that renders and never runs

No check our code runs can detect a script that ran before it.

Separately, the canonical gateway serves every chain's copy and **every past upload** from one
origin (`drop.dnzn.dev/<chain>/…`). An injection bug in any one upload is therefore permanent and
origin-wide: localStorage, and any same-origin window the victim has open. The upload cannot be
withdrawn.

The `integrity` attribute protects the widget's bytes only (`index.html:2299`, `:2318`). The
document itself has no equivalent.

**Precondition.** A malicious or compromised gateway, or an injection bug in any upload on that
origin. Cost to such an attacker: nil.

**What a fix can be.** Not a patch to this file. The page cannot defend itself here. The mitigations
are out of band:

- publish the document's keccak and chunk addresses, so a reader can check them against `App`
  through a second gateway or a `web3://` client;
- give each upload its own origin (host-per-version) rather than path-per-chain;
- keep localStorage free of anything that gates a write, which is true today.

**Node test.** Not possible. Nothing in this file can observe code that ran before it. A
`test/build.test.mjs` assertion can at least pin that `dist/build.json` (or a sibling) records
`keccak256(index.html)`, so the published hash comes from the build, not from a person.

**Browser steps.**
1. Serve `dist/index.html` through a local proxy that inserts
   `<script>const Eth = 1;</script>` after `<head>`.
2. **Now:** the page shows "reading the chain…" for ever, and the console shows a redeclaration
   `SyntaxError`.
3. There is no "after" for the page. The recorded step is the out-of-band check: compute
   `keccak256` of the served bytes and compare it with the published hash. It differs.

---

## Nits

None of these has a security consequence I could construct.

1. **The wallet's account is never shape-checked.** See `wallet.js:275`, `:301`, `:331`. Every sink
   it reaches is escaped or fails closed: `ext` falls back to an escaped span, and `Model.salt`
   leads to a predict mismatch. But `Wallet.acc()` is used as `from` and in `Eth.enc` unvalidated.
   *Node test:* in `test/wallet.test.mjs`, assert that an `accountsChanged` with `['<b>']` leaves
   `acc()` null.
2. **Two different parsers read the chain id.** `walletOn` uses `parseInt(x, 16)`
   (`index.html:404`) and `Wallet.asChain` uses `Number(x)` (`wallet.js:230`). A wallet answering a
   decimal number reads as two different chains. Today this fails closed. *Node test:* both accept
   `'0x2105'` and `8453` as 8453.
3. **`probeToken` decodes `decimals()` as `uint8` without a bound** (`index.html:2124`), so a token
   answering `300` prints "300 decimals" at create. `loadDrop` bounds it to `≤ 77` (`:716`).
4. **The widget prints a bare integer for a token with no `symbol()` or `decimals()`**
   (`widget.js:90`), where the dapp prints "N base units" (`model.js:61`). Two readings of one
   figure.
5. **A `gasLimit` under 132,000 from the endpoint makes `S.cap.*` zero.** Opening "Manage
   recipients" then throws out of `addHTML` (`index.html:1866`) and the drawer never paints.
   `Model.chunk` throws by design (`model.js:329`). The caller should catch it.
6. **Pasted amounts are not bounded to `uint128`** (`model.js:181–189`), the width of
   `Entry.allocated` (`model.js:19`). UNVERIFIED whether the contract uses checked casts. If it
   does, the preflight catches it.
7. **The first EIP-6963 announcement for an `rdns` wins** (`wallet.js:258`), and a remembered
   `rdns` is then picked silently on load. A later, genuine extension with that `rdns` is
   unreachable.
8. **`build.mjs:6` says tokens resolve "from the defaults below".** There are no defaults.
   `FEATURED_SALT` and `COMMIT` must be passed.

## Addresses the page uses: computed or trusted

| address | source | kind | a wrong one makes the page… |
|---|---|---|---|
| `CFG.factory` | broadcast log / `--set` (`build.mjs:63–82`) | trusted | send every create and its seed there (F-4) |
| `CFG.impl` | CREATE2 from `CFG.factory` and local artifact, or `--set` | derived, from a trusted root | refuse every drop and the factory (F-5) |
| `CFG.app` | broadcast log / `--set` | trusted | mislist live chains, and print a wrong `web3://` widget path |
| featured drop | `predictLocal(FEATURED_SALT)` (`index.html:692`) | derived | show the wrong featured drop, or an error page (F-12) |
| predicted create address | `predictLocal(Model.salt(acc, n))`, cross-checked against `predict()` | derived and checked | refuse to send — correct |
| drop after create | receipt `Created` log (`:2225`) | trusted (wallet, in the lagged path) | open, and remember, another drop (F-3) |
| drop from URL / recents / "mine" | hash / localStorage / wallet logs, then `isClone` | checked by code, through the page endpoint | show "foreign" — correct, except F-1 and F-8 |
| docs widget drop | hash (`docArg`) | **unchecked** | render a fake drop first-party (F-1) |
| token, owner, pending | `snapshot()` / `pendingOwner()` | trusted to the clone | — |
| operators | logs | trusted to the log source | list fake operators, or deny real ones (F-6) |
| ENS / WNS / GNS registries, SUPPORT, explorers, RPCs | constants in source | fixed | — |
