# Front-end leg — full report

Scope: `app/src/index.html`, `app/src/layout.html`, `app/src/model.js`, `app/src/eth.js`,
`app/src/wallet.js`, `app/src/widget.js`, `app/build.mjs`, `app/inline-scripts.mjs`, at the tree's
HEAD (`136205e`). Every file was read in full.

## What this leg could not do, stated first

- **No browser.** Every finding is argued from source. Where a claim depends on browser behaviour
  I could not derive from the code, it is marked **unverified**.
- **No network.** No CVE feed, no RPC, no gateway.
- **Node was run, outside the repository, for two checks only**. The scratch files were in
  `/tmp/legcheck`, and the working tree was not touched:
  1. The build's inline-and-minify steps (`build.mjs:149–150, 173–175`) were reproduced on the
     in-scope sources. Each of the four resulting `<script>` bodies passes `node --check`, so the
     comment-stripping minifier does not currently corrupt a string or regex literal. That is not a
     finding; it is recorded so the rollup knows it was checked.
  2. `Eth.checksum` from `app/src/eth.js` was imported and given a non-hex topic. This confirms F-01
     (output below).
- `theme.css`, `drop.css` and `host.html` are inlined or read by the build
  (`index.html:12,15`, `build.mjs:187`), but they are not in this scope or in this checkout, so the
  CSS `url()` surface and the host page went unread. The tests the code cites (`test/*.test.mjs`)
  are not in this checkout either. The node tests named below are therefore proposals, placed in the
  files the source says exist.

## Severity scale

Severity is stated as a precondition, and I weighed it knowing that an upload is final: a bug in a
shipped document cannot be patched, only superseded by a new document at a new address.

- **High**: an attacker with a cheap or realistic position gets script execution in the dapp
  origin, or changes what a user signs, with no further user mistake.
- **Medium**: the same class of effect, but the precondition is a privileged position the user has
  not chosen to trust with code (an RPC operator, a wallet's configured endpoint), **or** a realistic
  deception that leads a user to sign something they did not intend, **or** a permanent loss of
  availability for an uploaded document.
- **Low**: display deception, a validation mismatch the preflight or the wallet still catches, or
  defence in depth whose absence is exploitable only together with another bug.
- **Info / Nit**: correctness or consistency issues with no security effect I could construct.

---

## F-01 — Markup injection from log topics into `data-send` (an RPC or wallet endpoint gets script execution) · **Medium**

**Where**
- `index.html:999`: `topicAddr = t => Eth.checksum('0x' + String(t).slice(26))`. The topic is not
  shape-checked.
- `eth.js:195–197`: `checksum` lowercases its input and re-cases it character by character. It does
  not reject non-hex characters, so `"`, `<`, `>`, `=` and spaces pass straight through.
- `index.html:1373–1376`: `decodeActs` builds `a.who`, `a.by` and `a.to` from `l.topics[1|2]` of
  every log the provider returns.
- `index.html:1755–1758`: `operatorsNow()` returns `a.who` verbatim for `kind === 'operator'`
  with `a.on` set (`/1$/.test(l.data)`, `index.html:1375`).
- `index.html:1953`: `wctl('opoff-' + o.toLowerCase(), \`remove operator ${short(o)}\`, …)`.
- `index.html:336–337`: `wctl` writes `key` into `data-cd="${key}"` / `data-send="${key}"`, and
  `label` into `aria-label="${label}" title="${label}"`, **unescaped**. The result reaches the DOM
  through `innerHTML` at `index.html:1718` (`detail`) and through `outerHTML` at `index.html:1453`.
- A second sink with the same root: `minedrops` (`index.html:1600`) feeds `topicAddr` output into
  `listRow`'s `href="#/drops/${d.addr}"` (`index.html:1619`). In that path the `isClone` check on the
  same endpoint has to pass first, so only an attacker who is also the read provider reaches it.

`ext()` and `cp()` shape-check or escape what they print (`index.html:411, 590`). `wctl` is the one
markup builder whose inputs were assumed to be constants, and the operator row breaks that
assumption.

**Confirmed under node** (the real `eth.js`):
```
who = 0x"><imG sRC=X oneRrOr=Alert(DocUmeNT.dOMAIn)>
<button class="del" data-send="opoff-0x"><img src=x onerror=alert(document.domain)>" aria-label="x">
```
`.toLowerCase()` undoes the checksum casing, so the payload arrives intact.

**Who can do it, and what it costs.** Whoever answers this page's `eth_getLogs`:
- the operator of the hard-coded public endpoint (`PUBLIC_RPC`, `index.html:50`), or anyone who
  compromises it;
- or, through `load older` (`index.html:1531`), the endpoint the visitor's wallet forwards to, such
  as a custom RPC the user added from a chain list.

A real chain cannot emit a non-hex topic, so a malicious contract cannot do this; it takes a lying
transport. It costs that party one forged JSON object.

**What they get.** Script in the dapp origin. That origin is shared by every chain's document on the
path-per-chain gateway (`model.js:500–501`). The script can rewrite any `to`, `value` or `data` the
page later hands `Wallet.send`, for example turning `seed` into a transfer to the attacker. It can
re-label buttons, and it can read and poison `localStorage`.

The page goes to some trouble to make a lying endpoint unable to change *where funds go*: `isClone`
(`index.html:481`), `predictLocal` (`index.html:483`) and the `D.lied` check (`index.html:2162`).
This sink turns "can lie about state" back into "can choose what is signed".

**Who must be looking.** The owner, or a vault signer (`OWNS()`), on an unfrozen drop. `opsHTML` is
emitted inside the closed `<details id="ops">` on every owner render. **Unverified**: that an
`<img onerror>` inside a closed `<details>` fires. I expect it to, because images load regardless of
rendering. If it does not, a payload that needs no rendering (for example `<svg><animate onbegin>`)
is the fallback.

**Reproduction (one line).** The read provider returns, for the drop's `eth_getLogs`, one log with
`topics: [keccak('OperatorSet(address,bool)'), '0x000000000000000000000000"><img src=x onerror=alert(document.domain)>']`
and `data: '0x…01'`. The owner opens `#/drops/<addr>`, the history read lands, and
`paintLogBuilt` → `opsHTML` → `wctl` executes it.

**The fix must carry**
- **node test** (`test/model.test.mjs`, after `topicAddr` moves into `model.js` as
  `Model.topicAddr`):
  - `Model.topicAddr('0x' + '0'.repeat(24) + '"><img src=x onerror=1>')` throws (or returns
    `null`), and so does any topic not matching `/^0x0{24}[0-9a-fA-F]{40}$/`.
  - `Model.topicAddr('0x' + '0'.repeat(24) + 'ab'.repeat(20))` returns the checksummed address.
  - A second assertion, over `wctl` lifted from `index.html` the way `nowallet.test.mjs` lifts the
    page's code: `wctl('k"><b>', 'l"><b>', {})` contains no `<b>`. That assertion fails today.
- **recorded browser steps**:
  1. Build `--dev` for 31337. Run anvil on port 8547, and run a 20-line JSON-RPC proxy on 8545 (the
     `PUBLIC_RPC[31337]` the page reads) that forwards everything to 8547 but appends the forged log
     above to every `eth_getLogs` result.
  2. Open the page as the drop's owner (`?rpc=http://127.0.0.1:8545&from=<owner>`), go to
     `#/drops/<addr>` and wait for "reading the logs…" to go away.
  3. **Before the fix:** an alert showing the page's origin.
  4. **After the fix:** no alert. Opening "operators" shows no row for the forged entry (or a row
     reading "malformed address from the provider"), and the console is clean.

---

## F-02 — The widget draws any contract that answers `snapshot()` as a drop, including inside the dapp's own docs page · **Medium** (in-dapp) / **Low** (on third-party hosts)

**Where**
- `widget.js:186–197`: one `eth_call` of `snapshot(0,0)` on `data-drop`. There is no
  `eth_getCode` comparison with the clone code. The dapp's own rule (`index.html:477–481, 705`,
  R-01: "code that is anything else … is not one of this factory's drops, whatever its `snapshot()`
  answers") is not applied.
- `index.html:2518`: `docArg` accepts any well-formed address from the hash
  `#/docs#widget/0x…`.
- `index.html:2297, 2300, 2425`: that address is mounted as a live widget **in the dapp's origin
  and chrome**, captioned `live · the drop at 0x…`.
- `widget.js:17–19, 151–157`: on a third-party host, `data-rpc` is taken from the element. The
  widget's own comment (`widget.js:180–181`) treats `data-*` as possibly user-authored ("a host that
  renders sanitised user HTML keeps `data-*`"). In that model the poster chooses both the contract
  and the endpoint that describes it.

**Who, and what it costs.** Anyone. Deploy a contract whose `snapshot(uint256,uint256)` returns a
chosen name ("Optimism retro round claims"), a balance and counts, then share
`https://<gateway>/<chain>/#/docs#widget/0xThatContract`. The real dapp renders it as a live drop
sheet with a "view the drop →" link. The detail page would refuse the same address as foreign, but
the docs preview already showed it under the project's name.

On a forum or other host that allows `data-*`, a post can also supply `data-rpc` and paint any
figures, plus "claimable" for any `data-for`.

**Effect.** Display deception only: no script, and no transaction the widget sends. That is why it
is not higher.

**Reproduction.** Open `#/docs#widget/<address of any contract that answers snapshot(0,0) with a
valid Snapshot tuple>`. The live sheet shows that contract's chosen name and totals.

**The fix must carry**
- **node test** (`test/widget.test.mjs`): given a stub provider whose `eth_getCode` for `data-drop`
  returns anything other than `0x` + `CLONE_HEAD` + impl + `CLONE_TAIL`, `render(el)` ends in the
  failure state ("not a drop") and never calls `snapshot`. The test fails today because no
  `eth_getCode` is issued. The impl would be substituted into the widget as `__DROP__`; SHAPES
  already has it.
- **recorded browser steps**: deploy a stub with a `snapshot` returning name `FAKE`. Open
  `#/docs#widget/<stub>`.
  - **Before:** two sheets headed `FAKE`.
  - **After:** both sheets show the red failure line "… is not a drop" and no name.

---

## F-03 — `liveCheck` marks a chain live when *any* contract at `CFG.app` answers `chunkCount() > 0`, persists that forever, and links into a document that shares this origin · **Medium, conditional (unverified precondition)**

**Where**
- `index.html:636–646`: for each chain in `NETWORKS`, it calls `chunkCount()` on `CFG.app` through
  that chain's public RPC. Any non-zero answer → `LIVE.add(id)` → `localStorage['drop.live']`.
- `index.html:632`: `LIVE` is read back on every later load and never re-checked.
- `index.html:648, 658, 2506`: a live chain becomes a link from the network menu, from "it may be on
  another network", and from the wrong-chain bar.
- `model.js:500–501`: on gw44 (`drop.dnzn.dev`) every chain is a *path* on **one origin**, as
  `index.html:606–608` itself notes.

**Precondition (unverified, it depends on the Solidity and the deploy method, both outside this
scope).** A party other than DNZN can put a contract at the `App` address on one of `NETWORKS`
where DNZN has not deployed. The build comment `build.mjs:25–26` says deploys are routed through a
keyless CREATE2 proxy. If `App`'s creation code does not bind its uploader, the same address is
reproducible by anyone on a new chain.

**Effect if it holds.** The squatter's `App` serves the squatter's document at
`https://drop.dnzn.dev/<thatchain>/`, on **the same origin** as every real chain's document. The
real page advertises it as "live" and links to it. Same-origin, it can `window.open` the real page
and script it, or rewrite the shared `localStorage` keys (`wallet`, `off`, `drop.recent.*`,
`drop.live`). That is F-01's impact without needing an RPC.

Even if `App` is bound, the page's identity check is still only "answers a number". It should be a
codehash, or an owner/uploader read compared against a constant.

**Reproduction.** On a chain in `NETWORKS` where DNZN has no `App`, deploy any contract at `CFG.app`
whose `chunkCount()` returns 1. Open the network menu on the real page: that chain moves from
"pending deployment" to a link, and stays a link on every later visit.

**The fix must carry**
- **node test** (`test/model.test.mjs`, with the predicate moved into the model as
  `Model.isLiveApp(code, owner)`): the predicate is false for code whose keccak is not the build's
  `App` runtime hash, or for an owner other than the build's constant. It is true only for the
  match. The test fails today because the predicate does not exist and the page uses
  `BigInt(n) > 0n`.
- **recorded browser steps**: on a two-anvil setup (31337 and 31338, both in `CHAINS`), deploy
  `App` on 31337 and a stub answering `chunkCount() = 1` at the same address on 31338. Open the
  31337 page's network menu.
  - **Before:** "anvil-b" is a link.
  - **After:** "anvil-b" is greyed "pending deployment", and `localStorage['drop.live']` does not
    contain 31338.

---

## F-04 — Typed names resolve without ENS normalisation, and the result is confirmed only by a shortened address · **Medium** for `transferOwnership`, **Low** elsewhere

**Where**
- `index.html:557–568`: `resolveAddr` does `String(name).trim().toLowerCase()` and then
  `namehash`. There is no UTS-46 / ENSIP-15 normalisation and no rejection of mixed-script or
  confusable input.
- `index.html:509–513`: `namehash` hashes whatever labels it is given.
- `index.html:581`: the only feedback is `→ ${short(a)}`, i.e. 6 + 4 hex characters.
- The paths that use it:
  - new owner (`index.html:2069`, then `transferOwnership` at `index.html:2007–2014`);
  - operator (`index.html:2038`);
  - create's owner (`index.html:2207`);
  - lookup and load (`index.html:1700, 981`).
- `index.html:549–555`: `nameSweep` paints a forward-confirmed reverse name over every
  `[data-addr]` (owner, operators, recipients). It strips only bidi controls (`index.html:493`), not
  confusables or zero-width characters.

**Who, and what it costs.** An attacker registers an unnormalised or confusable label (fullwidth
characters, Cyrillic look-alikes, a zero-width joiner). The ENS registrar does not enforce
normalisation, so a registration and a reverse record cost a few dollars.

**Effect.**
- An owner who types `ｄｎｚｎ.eth` (or a look-alike) into "change owner" gets
  `→ 0xAbCd…1234`. In the field it is `0xAbCd…1234` in full, but the visible confirmation is the
  short form. The owner then nominates the attacker.
- The two-step transfer limits the damage: the owner keeps every power until acceptance, and can
  withdraw. But the acknowledgement text ("I have checked the address") is the only guard.
- On display, an attacker-owned drop's owner reads as a confusable of a known name.

**Reproduction.** On chain 1, type `vitaIik.eth` (capital i) into the new-owner field. It resolves
to whatever that label's owner set, and the page shows only `→ 0x…`.

**The fix must carry**
- **node test** (`test/names.test.mjs`, over a `Model.normalizeName` the fix introduces):
  - `normalizeName('ｖｉｔａｌｉｋ.eth') === 'vitalik.eth'`;
  - `normalizeName('vit‍alik.eth') === null`;
  - a mixed-script label such as `'vitаlik.eth'` (Cyrillic а) is `null`;
  - and `resolveAddr` is never called with a name that `normalizeName` refused.

  This fails today because no normalisation exists.
- **recorded browser steps**: on Sepolia, register a fullwidth label pointing at address B. As
  owner, type the fullwidth name into "change owner".
  - **Before:** `→ 0xB…` and the acks enable.
  - **After:** "not a normalised name" in red, the acks stay disabled, and if the name normalises
    to a different label the field shows the **full** resolved address beside the name.

---

## F-05 — After a create, the page trusts the receipt's `Created` log over the address it computed itself · **Low**

**Where**
- `index.html:488–491`: `createdIn` takes `topicAddr(l.topics[1])` from the first log whose
  `address` is the factory.
- `index.html:2220`: `const to = createdIn(r.receipt) || D.predicted`. The receipt wins.
- `index.html:245–249`: at the deadline, the receipt can come from **the wallet's** endpoint
  (`POLL_LAGGED`).

**Effect.** A provider that forges the receipt (the read endpoint, or the wallet's endpoint in the
lagged case) navigates the creator to any well-formed address and writes it into `drop.recent.*`
(`index.html:2222`). Example: a look-alike drop the attacker created with `owner` set to the victim,
whose "you own this drop" page then invites a seed.

The funds stay the victim's, since they are the owner, so the effect is confusion, not theft. But
this is exactly the "taking it from a response is trust" pattern. `D.predicted` is CREATE2-exact
from local inputs (`index.html:483–484, 2157`) and should win, with a mismatch reported.

**Reproduction.** A proxy on the read endpoint rewrites the `Created` log's `topics[1]` in the
create receipt to `0x…<another drop>`. After "landed", the hash becomes `#/drops/<another drop>`.

**The fix must carry**
- **node test** (`test/model.test.mjs`, with `createdIn` moved to the model and given the
  predicted address): for a receipt whose `Created` topic names X ≠ predicted P, the result is
  `{ addr: P, mismatch: X }`. It is never X. This fails today because X is returned.
- **recorded browser steps**: with the rewriting proxy, create a drop.
  - **Before:** the page opens the other drop.
  - **After:** it opens the predicted address and shows "the receipt named a different address than
    this page computed".

---

## F-06 — When `decimals()` does not answer, pasted amounts become base units while the help text says "Amounts in <symbol>" · **Low**

**Where**
- `index.html:714–718`: `decimals()` failing (including a transient RPC error, because of
  `.catch(() => null)`) gives `unit.decimals = null`. `symbol()` can still succeed.
- `index.html:1801`: `decOf` returns `null`.
- `model.js:186–188`: `units(text, null)` → `Number(null) === 0` → amounts are read as raw integers.
- `index.html:1856, 1866, 1896`: the paste help says `Amounts in ${unitWord(d)}`, which is the
  token's symbol.

**Effect.** For an ordinary 6- or 18-decimal token whose `decimals()` call failed once, the owner
pastes `0xabc… 100` meaning 100 USDC. The page builds `add([…],[100])`, i.e. 0.0001 USDC.

The row preview does say "100 base units" (`model.js:61`), which is why this is Low rather than
Medium. Still, the instruction and the interpretation disagree, and a `set` paste can lower many
recipients' totals by 10⁶–10¹⁸ in one batch. That is recoverable only before they claim, and a claim
in between is final.

**Reproduction.** Make `decimals()` fail on the read endpoint for one load (a proxy returning an
error for that selector). Open the add drawer, paste `0x… 100`, and send.
`allocationOf` then shows 100 base units.

**The fix must carry**
- **node test** (`test/model.test.mjs`): `Model.parseRows('0x…40hex 100', null, …)` returns
  `ok: false` with a `why` naming the unknown decimals. `units` with `decimals == null` returns
  `null` rather than reading base units. Both fail today.
- **recorded browser steps**: with the `decimals()`-failing proxy, open the add drawer and paste a
  line.
  - **Before:** the button is live and the row reads "100 base units".
  - **After:** the button is locked and the status reads "this token did not report its decimals —
    reload to read them again".

---

## F-07 — Amounts are not bounded by the contract's `uint128` entry fields · **Low** (the outcome depends on the contract, unverified)

**Where**
- `model.js:181–189` (`units`), `model.js:222–225` (`parseRows`) and `model.js:280–283`
  (`parseSet`) accept any non-zero integer.
- `model.js:19`: the entry is `(address,uint128,uint128,uint32)`.
- `add`, `set` and `credit` take `uint256` (`index.html:1871, 1900`).

**Effect.** For a token with a large supply, or `decimals` up to 77 (`index.html:716`), a pasted
amount ≥ 2¹²⁸ builds a `uint256` the page shows faithfully. The contract either reverts, which the
preflight catches and the page reports as an unhelpful `BadEntry`/`reverted`, or (if it narrows
without a check, which I cannot see from here) lists a different amount than the page showed. The
page is looser than the contract's storage.

**Reproduction.** On a token drop of an 18-decimal token, paste
`0x… 400000000000000000000` (4·10²⁰ tokens = 4·10³⁸ base units > 2¹²⁸). Press Add.

**The fix must carry**
- **node test**: `Model.parseRows(line with amount 2n**128n in base units, 0, …)` marks the row
  `bad: 'larger than an entry can hold'`. Same for `parseSet`. Both fail today.
- **recorded browser steps**: paste that line.
  - **Before:** the button is enabled and the preflight error reads "reverted"/BadEntry.
  - **After:** the row is red with "larger than an entry can hold" and the button is locked.

---

## F-08 — History logs are not checked against the request (address, topic set, block range), and `load older` lets the wallet's endpoint overrule the page's own · **Low**

**Where**
- `index.html:1363–1381`: `decodeActs` never checks `l.address === d.addr`, that `topics[0]` is
  one of `ACT_TOPICS`, or that `blockNumber` lies in the requested window.
- `index.html:1531, 1539–1542`: in `older()`, logs from the wallet's provider are merged with the
  public endpoint's, sorted, and stamped `whole: true`.
- `index.html:1755–1758`: `operatorsNow` takes "last `OperatorSet` wins". `meta` (`index.html:878`)
  and `opsHTML` (`index.html:1956`: "This drop has no operators.") state it as fact.

**Effect.** The wallet's forwarding endpoint answers `load older` with an `OperatorSet(op,false)`
dated above the real one. The page then tells the owner that a live operator has been removed and,
because `whole` is true, that "This drop has no operators." A real operator can keep crediting (and
the owner can still revoke), but the owner has been told it is gone. Forged `claimed` and `revoked`
rows likewise change the ages and the "was" figures shown on rows (`index.html:801, 893`).

**Reproduction.** With a wallet whose RPC appends `{address: d.addr, topics:[OperatorSet,
pad(op)], data:'0x…00', blockNumber: head+1}` to `eth_getLogs`, press "load older". The operators
list empties.

**The fix must carry**
- **node test** (`test/day-read.test.mjs` or a new `test/acts.test.mjs`, with `decodeActs`'s
  filter lifted): given a request `{address: A, topics:[T], from: f, to: t}`, a response log whose
  address ≠ A, whose `topics[0]` ∉ T, or whose block ∉ [f, t] is dropped. This fails today.
- **recorded browser steps**: with the appending wallet RPC, press load older.
  - **Before:** the operator row disappears and "This drop has no operators." appears.
  - **After:** the operator row stays.

---

## F-09 — The build derives `DROP` from the local `out/` artifact, and nothing checks the derivation against the chain before an irreversible upload · **Low** (fails closed, but the outage is permanent)

**Where**
- `build.mjs:92–99`: `DROP = create2(factory, 0, keccak(out/Drop.sol/Drop.json bytecode.object))`.
  Any difference between this checkout's compile and the deployed factory's embedded creation code
  (compiler version, optimizer runs, `bytecode_hash`/metadata, remappings, an unlinked
  `__$…$__` placeholder, constructor arguments) yields a different `DROP`.
- `build.mjs:104–109` shape-checks it as an address and nothing more. `--set DROP=` likewise is not
  cross-checked against `DROPFACTORY`.
- On the page, `index.html:691` then refuses the factory ("not this build's DropFactory"), and
  every drop reads `foreign` (`index.html:705`).

**Effect.** The page fails closed, so nobody is misled. But per the deployment model, the uploaded
document is final: a mismatched build, once uploaded, is a dead document at that address until a new
upload. Foundry's broadcast log records the factory's constructor-created contracts
(`additionalContracts`), so the build could take `DROP` from the log it already reads and **refuse**
when the artifact-derived value disagrees.

**Reproduction.** `forge build` with a different `optimizer_runs` from the deploy, then
`node app/build.mjs --chain <id>`, then load the result against the chain. The page shows "… is not
this build's DropFactory".

**The fix must carry**
- **node test** (`test/build.test.mjs`): a fixture broadcast log whose `additionalContracts` names
  `Drop` at X, plus an artifact deriving Y ≠ X → the build exits non-zero with a message naming both.
  This fails today because the build succeeds with Y.
- **recorded browser steps**: build from a mismatched `out/`.
  - **Before:** the build succeeds and the page shows the factory refusal.
  - **After:** the build refuses, and nothing is written to `app/dist`.

---

## F-10 — The wallet's chain is checked, then the preflight runs over the network, then the transaction is sent: a window the page does not close · **Low**

**Where**
- `index.html:273–278`: `readChain()`.
- `index.html:280`: the preflight round trip to the public endpoint.
- `index.html:283`: `Wallet.send(params)`.

`params.chainId` is set (`index.html:272`), but the page's own comment (`index.html:129–130`)
records that at least one wallet ignores the `chainId` field in a call object. Whether those wallets
honour it in `eth_sendTransaction` is **unverified**.

**Effect.** If the user (or a wallet with no `chainChanged` emitter, `wallet.js:366–368`) switches
network during the preflight, `seed` (a bare value transfer to `d.addr`, `index.html:1828–1831`) or
`create{value}` is sent on another chain, to an address that may be an EOA or someone else's
contract there. The wallet's own confirmation names the network, which is why this is Low.

**Reproduction.** Use a wallet without event support. Press seed, then switch the wallet's network
within the preflight's latency.

**The fix must carry**
- **node test** (`test/wallet.test.mjs`): with a stub provider whose `eth_chainId` answers
  `0x7a69` on the first call and `0x1` on the second, `tx()` (lifted) returns
  `{ok:false, stage:'chain'}` and never calls `eth_sendTransaction`. In other words, the chain is
  re-read *after* the preflight. This fails today.
- **recorded browser steps**: hard to reproduce by hand, because it needs the switch inside the
  preflight. Use a dev `?rpc=` provider (`index.html:171–175`) wrapped to change its `eth_chainId`
  answer after the first read.
  - **Before:** the send goes out.
  - **After:** "your wallet is on …" appears and nothing is sent.

---

## F-11 — No CSP and no framing defence on a document whose host the project does not control · **Low** (hardening; partly unverified)

**Where.** `index.html:3–17`: there is no `<meta http-equiv="Content-Security-Policy">`. Every
script is inline and static (`inline-scripts.mjs`), so a hash-based `script-src` plus `connect-src`
limited to `PUBLIC_RPC` hosts is expressible. Nothing checks `window.top !== window`.

**Effect.** This is defence in depth, not a bug on its own. With a CSP, F-01 would not execute and a
gateway-injected script placed after the meta tag would not either. Exfiltration would be bounded by
`connect-src`.

**Unverified:**
- whether a meta CSP survives the "DOMParser swap" loader that `inline-scripts.mjs:4–6` describes;
- whether the gateway injects before or after it.

A meta CSP cannot set `frame-ancestors`, so framing (clickjacking the 3-second holds and the plain
`claim`/`seed` buttons) is only partly addressable in-page. The wallet's own confirmation still
stands between a click and a signature.

**Reproduction.** Inject `<script>alert(1)</script>` after `<head>` in a local copy of the built
document. It runs. Frame the page from another origin: it renders and its buttons respond.

**The fix must carry**
- **node test** (`test/inline-scripts.test.mjs`): over the built `dist/index.html`, the CSP meta is
  present and its `sha256-` list equals the hashes of exactly the document's inline script bodies.
  This fails today because there is no meta.
- **recorded browser steps**: open the built page with a devtools snippet that appends an inline
  `<script>` to `<head>`.
  - **Before:** it runs.
  - **After:** the console shows a CSP violation and nothing runs.

---

## F-12 — `set` refuses a duplicated address that the contract accepts (the page is stricter than the contract) · **Low**

**Where**
- `model.js:259–260` (`pasted` marks `dup`) and `model.js:270` ("an address is on two lines")
  block a `set` paste that names an address twice.
- `index.html:2382` (the docs) states the contract's rule: "An address may appear twice in one
  list, in which case the later total stands."

**Effect.** A legitimate action is blocked. The page's refusal is arguably the safer UX, but it
contradicts the page's own documentation of the contract.

**The fix must carry**
- **node test**: `Model.parseSet('A 1\nA 2', 18, rowOf, …)` returns `ok: true` with one effective
  row whose amount is 2 and `net` computed once. Or, if the stricter rule is kept on purpose, the
  docs test (`test/docs.test.mjs`) asserts that the docs no longer claim the later total stands.
  Either fails today.
- **recorded browser steps**: paste the same address twice in "set".
  - **Before:** "an address is on two lines".
  - **After:** one row showing the later total (or docs that match the refusal).

---

## F-13 — The support form is enabled by "has code" alone · **Low**

**Where.** `index.html:2315, 2440–2441`: `SUPPORT` is "on" if `eth_getCode` is non-empty. The page
already has the means to check an exact clone (as `isClone` does), but does not use it here.

**Effect.** On a chain where something other than DNZN's distribution sits at that address, the page
invites visitors to send ETH to it. This is unverified, and it depends on whether Rake's factory and
its salt binding make that address unsquattable on chains where it is absent. The send goes through
`tx()` and is preflighted, but a plain value transfer to an EOA or a permissive contract passes a
preflight.

**The fix must carry**
- **node test**: a `giveState(code)` predicate is `'on'` only for the expected Rake clone bytes, and
  `'none'` for `0x00`.
- **recorded browser steps**: on anvil, `anvil_setCode` `SUPPORT` to `0x00` and open `#/docs`.
  - **Before:** the form is shown.
  - **After:** "not available on anvil".

---

## Info / Nits (no fix steps beyond the test named)

1. **The `ERRORS` lookup reaches the prototype, and a short `Underfunded` payload throws out of
   `tx()`.** `model.js:175` indexes a plain object with provider-supplied text. Revert data of
   `__proto__` makes `known` the `Object.prototype` value, which is not callable. Separately,
   `0x2a08cb46` with no argument makes `Eth.dec` throw (`model.js:163`). Either exception escapes
   `txError` (`index.html:281, 284`), so `tx()` rejects. `bindWrites` (`index.html:361–370`) has
   already disabled every write control and never re-enables them.
   - *Test:* `Model.revertMessage('__proto__')` and `Model.revertMessage('0x2a08cb46')` both return
     strings.
2. **`walletOn` and `Wallet.asChain` parse chain ids differently.** `index.html:404` uses
   `parseInt(x,16)`; `wallet.js:230` uses `Number(x)`. A provider answering decimal `8453` reads as
   on-chain to `tx()` and off-chain to `minedrops`/`older`.
   - *Test:* one shared parser, asserted equal for `'0x2105'`, `8453` and `'8453'`.
3. **The account is never shape-checked** (`wallet.js:275, 301, 331`). A non-address `a[0]` throws
   inside `Eth.enc` on every `allocationOf`/`isOwner` call (`index.html:721, 746`), so the drop page
   becomes "could not read the drop". This is a DoS by the wallet only, with no markup reach:
   everything that prints `ACC` escapes it or shape-checks it.
   - *Test:* `Wallet` sets `ACC = null` for `['not-an-address']`.
4. **The decoder accepts dirty address words** (`eth.js:41, 169`). `addr(v)` pads but does not
   truncate, so an `address` word with non-zero upper bytes decodes to a 64-hex string. Every
   current consumer either shape-checks or fails, so there is no effect found.
   - *Test:* `Eth.dec(['address'], '0x' + 'f'.repeat(64))` throws.
5. **The bidi strip is partial** (`index.html:469, 493`, `widget.js:81`). It strips U+202A–E and
   U+2066–9, but not U+200E/U+200F/U+061C or zero-width characters, so owner-chosen names and
   symbols can still carry invisible or direction-mark characters.
6. **The docs' per-entry gas disagrees with the cap's constant**: `index.html:2371` says "about
   69,043 gas" while `model.js:35` and the same paragraph's formula use 69,643.
7. **The verdict uses `max(blockTime at load, wall clock)`** (`index.html:676`). A visitor whose
   clock is ahead sees "expired" (and no Claim button) on a strict drop the contract still pays, up
   to the skew. The page is stricter than `_live`. This is not exploitable, but it can hide a
   claimable entry at the edge.
8. **The sweep amounts are the load-time snapshot** (`index.html:1836–1838`). After a seed in
   another tab, `sweep` takes the old surplus. The preflight catches any over-sweep; an under-sweep
   is silent.
9. **`assertInlineScripts` guards execution order, not content** (`inline-scripts.mjs:40–50`).
   `<base href>`, `<link href>`, `<img src>`, `<iframe>`, `<meta http-equiv=refresh>` and CSS
   `url()` (in the unread `theme.css`/`drop.css`) all pass it. Nothing in the in-scope sources uses
   one today, apart from the `data:` favicon. A content guard would make "no host-dependent fetch" a
   build property rather than a habit.

---

## Address provenance (the "computed vs trusted" inventory)

| address | source | check on the page | what a wrong one does |
|---|---|---|---|
| `CFG.factory` | build: broadcast log (`build.mjs:57–77`) or `--set` | code non-empty, and the factory's own `implementation()` equals `CFG.impl` (`index.html:684–691`): self-reported, no codehash | every create is sent to it with `value` (`index.html:2212`) |
| `CFG.impl` | build: **computed** from factory + local artifact (`build.mjs:92–99`), or `--set` | none on chain; it anchors `isClone` and `predictLocal` | if wrong: total fail-closed outage (F-09) |
| `CFG.app` | build: broadcast log / `--set` | none; `liveCheck` trusts `chunkCount()>0` on other chains (F-03) | other chains advertised as live |
| featured drop | **computed** (`index.html:692`) | `isClone` | — |
| route drop (`#/drops/0x…`) | URL | `isClone` (`index.html:705`) | refused as foreign |
| widget preview drop (`#/docs#widget/0x…`) | URL | **none** (F-02) | foreign contract drawn as a drop |
| predicted create address | **computed**, cross-checked with `predict()` (`index.html:2157–2166`) | ✓ | refused (`D.lied`) |
| created address after landing | **receipt log** (F-05) | none | navigates to the attacker's choice |
| "mine" drops | wallet's `eth_getLogs` | `isClone` + owner read (`index.html:1603–1604`) | filtered, but F-01's root cause applies |
| operators | logs only (F-08) | none (no on-chain read of operator status) | wrong list shown as fact |
| token | `snapshot().token` | — | — |
| `SUPPORT` | constant | code non-empty only (F-13) | — |
| ENS/WNS/GNS registries | constants (`index.html:499–503`) | — | — |

## State carried into a send (the "re-read before send" inventory)

| action | committed values | re-read immediately before building? |
|---|---|---|
| claim / claimFor | none / `e.addr` | n/a; the preflight is on the same params |
| seed / give | `value` from the field | n/a |
| add | addresses and amounts; solvency judged on the load-time snapshot | no, but the preflight catches it, and `fresh()` guards the text (`index.html:1881`) |
| set | absolute totals; `was`/`net` from cached `allocationOf` (`ED.rows`) | no: the displayed net can be stale and the sent totals are absolute. A claim between reads makes a total below `claimed` revert at the preflight |
| revoke | addresses | n/a |
| sweep / sweep unclaimed | `owner`, amount from the load-time snapshot | **no** (nit 8) |
| transferOwnership | the typed address; "withdrawing" judged on the load-time `pendingOwner` | no |
| create | salt (from `Wallet.acc()` at prediction time), `value` | the salt is bound to the sender, so a stale one reverts at the preflight |
| chain id | `Wallet.readChain()` | yes, but **before** the preflight round trip, not after (F-10) |
