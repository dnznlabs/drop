# Front-end leg — full report

**What this leg could not do, stated first.**

- **No browser was run.** Every finding below comes from reading the source. Where a claim depends
  on runtime behaviour I could not derive from the code (wallet UX, gateway behaviour, contract
  semantics), it is labelled **unverified**.
- **`audits/SCOPE.frontend` does not exist in this checkout.** The file list came from the prompt
  itself. The eight files it named were read in full: `app/src/index.html` (2,562 lines),
  `app/src/layout.html`, `app/src/model.js`, `app/src/eth.js`, `app/src/wallet.js`,
  `app/src/widget.js`, `app/build.mjs` and `app/inline-scripts.mjs`.
- **No test suite was run, and none was written.** The checkout contains no `test/` directory, so the
  node tests below are specified by name and assertion only.
- **No Solidity was available** (`src/` is not in this checkout). Where a finding depends on what the
  contract does, that dependency is stated and marked unverified.
- The working tree was not touched. This file is the only thing written.

**Severity scale used.**

| Severity | Meaning |
|---|---|
| **Critical** | Direct loss of funds or code execution for an ordinary user doing ordinary things, with no unusual precondition. |
| **High** | Loss of funds, or the official page vouching for attacker-controlled state, where the attacker needs only cheap on-chain setup and a victim who follows a link. |
| **Medium** | Wrong or attacker-shaped output, or code execution, behind a real but narrower precondition: a hostile RPC or wallet, a specific build input, or a mistake the user makes that the page should have caught. |
| **Low** | A defect with limited reach, a display that misleads, or a denial of service the attacker gains little from. |
| **Info** | A structural limit or an observation that has no defect to fix on the page. |

Upload finality is factored in throughout: a defect that ships cannot be patched, so anything that
lets the official document vouch for something false is rated at least one step higher than it would
be on a site that can be redeployed.

Line numbers are each file's own. `index.html` lines are the source file's lines, not the built
bundle's.

---

## F-01 · High · The page renders any contract as a Drop; no identity check exists

**Where.** `app/src/index.html:673-676` (`loadDrop` checks only that code exists), `:2504-2505` (the
route takes any 40-hex address), `:712-725` (`signsFor` / `ownerView`), `:1790-1795` (seed), and
`:855-886` (claim panel). `app/src/eth.js:139`, `:145-146` and `:165` (a decode that does not
fail). `app/src/widget.js:182-193` (same gap in the widget).

**What.** `loadDrop(addr)` runs `eth_getCode`. If the answer is not `0x`, it calls
`snapshot(0,50)`, `pendingOwner()` and `allocationOf(viewer)` on the address and paints the result
as a Drop, under the official document's origin and design. Nothing checks that the address was
created by `CFG.factory`. There is no runtime codehash compared against the clone of
`implementation()`, no `Created` log lookup, and no local CREATE2 derivation.

Calldata that decodes proves only the shape of the reply. `Eth.dec` does not even prove that:
`wordAt` (eth.js:139) returns `0` past the end of the data, so a contract whose fallback returns
nothing decodes to an all-zero "drop" (for example WETH or a Safe proxy). Comments at `:670-672` and
`:709-711` show the author expected a non-drop to fail to decode; it does not.

**Precondition and cost.** The attacker deploys one contract, which costs gas only, and gets a
victim to open `https://<gateway>/<chain>/#/drops/0xFAKE`. That URL is the real document on the
real domain.

**What the fake contract makes the page show and do.**

- `snapshot()` returns any name (for example "Optimism Season 7 — claim"), `token = 0`, a large
  `unclaimed`, and `balance` slightly below it.
- `allocationOf(who)` echoes `(who, 5e18, 0, 0)` for any `who`. Every connected visitor sees "your
  claim · claimable, but the drop no longer holds this amount — a claim fails until it is seeded
  again" (model.js:98-99). If the balance is set high instead, they see "claimable now · Ξ5.0000"
  with a Claim button.
- `owner` is a second contract whose `isOwner(address)` returns 1 for every input. `ownerView`
  (`:722`) then makes every connected visitor `VIEW = 'vault'`. The manage section says "you are a
  signer on 0x…, which owns this drop" (`:1780`) and offers `seed`. Seed is an `sctl`, not a `wctl`
  (`:1792`), so it sends even in vault view. Its input is prefilled with `0.05` (`:1756`), and it is
  a plain ETH transfer to the fake contract (`:1793`).
- If `claim()` reverts with selector `0x2a08cb46` (`Underfunded(uint256)`), the page's own sentence
  is "Ξ… short — seed the drop first" (model.js:144, 160). The page itself then tells the user to
  pay the attacker, and puts the button for it on screen.

So the official UI vouches for fake figures and walks the visitor into sending ETH to the attacker
using only its own strings. The widget has the same gap (`widget.js:186-193`): any contract that
returns `snapshot`-shaped data is drawn as a Drop with a "view the drop →" link into the dapp.

**Reproduction.** Deploy a contract with `snapshot` returning name "Airdrop", balance 1 and
unclaimed 10; `allocationOf(x)` returning `(x,5e18,0,0)`; and owner `V`, where
`V.isOwner(any) = true`. Open `#/drops/<it>` with any wallet connected. The page shows a "your
claim" amber "seed again" verdict, "you are a signer on V", and a live `seed` button prefilled Ξ0.05.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"isDrop refuses a contract that is not a clone of the
  factory's implementation"`. It adds a pure `Model.isDropCode(code, implementation)` and asserts:
  - `false` for arbitrary runtime bytecode;
  - `false` for `'0x'`;
  - `true` for the exact PUSH0-clone runtime built around `implementation`.

  A second assertion goes in `test/abi.test.mjs`: `Eth.dec([Model.SNAPSHOT_T], '0x')` **throws**
  rather than returning zeros. Today that call returns a zero snapshot, so the assertion fails.
- *Browser steps:* on a dev chain (`--dev`, anvil), deploy the fake contract above. Open
  `#/drops/<fake>` with `?rpc=…&from=<anvil account 1>`.
  - Before the fix: the drop page renders with the vault manage section and a seed button.
  - After the fix: the view shows "not a Drop created by this factory" and no claim panel, no manage
    section and no buttons.

  Repeat with `#/drops/<WETH-like contract with an empty fallback>`. Before: an empty "drop". After:
  the same refusal.

---

## F-02 · Medium · Vault detection trusts any `isOwner(viewer) == 1`, even on a genuine drop

**Where.** `app/src/index.html:712-725`, `:1779-1781` and `:1790-1795`.

**What.** This is separate from F-01, because it works on a drop the real factory created. The
drop's owner is chosen by its creator. `signsFor` treats "the owner contract answers
`isOwner(myAddress) == 1`" as proof that the visitor co-controls the drop. A permissive owner
contract therefore puts every visitor in vault view, with the "you are a signer on …" sentence and
the live seed button. ETH seeded into a genuine drop becomes surplus, and the owner can `sweep` it
(`:1800`).

**Precondition.** The attacker creates a real drop through the factory whose owner is a contract
with `isOwner(address) → true` and a `sweep` passthrough. A visitor who believes the page ("you are
a signer") then seeds.

**Reproduction.** Create a drop with `owner = PermissiveVault`, connect as any unrelated account,
and open the drop. The manage section shows "you are a signer on …" and a seed field holding 0.05.

**What the fix must carry.**

- *Node test:* lift the decision into `Model.vaultVerdict(ownerAnswersFor)` in
  `test/model.test.mjs` → `"a vault that claims every address is not a vault"`. Probe `isOwner` for
  the viewer and for a fixed control address (e.g. `0x…dEaD`). Assert `'visitor'` when both answer
  1, and `'vault'` only when the viewer answers 1 and the control answers 0.
- *Browser steps:* on anvil, deploy `PermissiveVault`, create a drop owned by it, and open the drop
  from a second account.
  - Before the fix: the "you are a signer on …" header and a seed button.
  - After the fix: the visitor view with no manage section.

---

## F-03 · Medium · Strings from the RPC and the wallet reach `innerHTML` unescaped through `ext()` and `cp()`

**Where.**

- `app/src/index.html:406-410`: `ext()` interpolates `v` into `href`, `title` and `data-addr`
  unescaped. When no name is known, `text` (usually `short(v)`) is the element body, also unescaped.
- `app/src/index.html:565`: `cp(v)` does the same in `aria-label` and `data-copy`.

**Sinks fed by untrusted strings.**

1. **Transaction hash from the wallet** (`Wallet.send`, wallet.js:174) reaches
   `ext('tx', hash, short(hash))` at index.html:285, 289, 292, 295 and 298. That goes into `txSay`,
   then `innerHTML` (`:262-263`).
2. **Log fields from the read RPC or the wallet.** `l.transactionHash` becomes `a.tx`
   (`:1341`) and then `ext('tx', a.tx, 'tx')` (`:1383`, `:765`). `l.topics[n]` goes through
   `topicAddr` (`:967`), which is `Eth.checksum` of an arbitrary slice. `Eth.checksum`
   (eth.js:183-186) does not validate hex; it only flips letter case. The result becomes
   `a.who`, `a.by` and `a.to` (`:1341-1344`), then `ext('address', a.who, short(a.who))`
   (`:1369-1379`). From operators it also reaches `cp(o)` and `data-send="opoff-${o}"`
   (`:1914`) and `ext` in `meta` (`:846`).
3. **Created logs** from the wallet's provider (`minedrops`, `:1561-1564`) become `addr`, then
   `href="#/drops/${d.addr}"` (`:1583`), if the follow-up `getCode` answers with non-`0x` code.
4. **Account strings from the wallet** (`ACC = a[0]` at wallet.js:73, 99 and 129, unvalidated)
   reach `ext('address', Wallet.acc(), short(Wallet.acc()))` at index.html:1609-1610.

**Precondition.** A hostile or compromised read endpoint (the page's `PUBLIC_RPC` entries are third
parties, `:50`), or a wallet extension or its RPC that returns crafted strings. The wallet's RPC is
the transport for `older()`, `minedrops` and `waitReceipt`. Checksum case-flipping does not stop the
payload: HTML is case-insensitive, and the payload can be ground (about 2²⁰ tries) or written in
letter-free JavaScript.

**Impact.** Script runs in the document's origin. That origin is shared with every chain's copy on
the gateway (`model.js:480`), and it can rewrite what the page shows before the user signs. Without
this bug the RPC can make the page show false state; with it, the RPC executes code. That is a
strict escalation, and it cannot be patched after upload.

**Reproduction.** A read endpoint answers `eth_getLogs` for the drop with a log whose
`transactionHash` is `"><img src=x onerror=alert(document.domain)>`. Opening the drop runs the
alert when the activity list paints (`:1407`).

**What the fix must carry.**

- *Node test:* `test/page.test.mjs` (lift `ext` and `cp`, or a `Model.hexOrNull(v, bytes)` guard)
  → `"ext refuses a value that is not 0x-hex of the expected width"`. Assert:
  - `ext('tx', '"><img src=x onerror=1>', 'tx')` contains no `<img`;
  - `Model.topicAddr('0x' + '0'.repeat(24) + '"><x')` throws;
  - `ext('address', <valid checksummed>, …)` is unchanged.

  Add a wallet case in `test/wallet.test.mjs` → `"an account that is not an address is not
  adopted"`: an `accountsChanged` with `['<b>x']` leaves `acc()` null.
- *Browser steps:* dev build with `?rpc=` pointed at a tiny local proxy in front of anvil that
  rewrites every `eth_getLogs` `transactionHash` to the payload above. Open a drop with history.
  - Before the fix: an alert box appears when "activity" paints.
  - After the fix: the row shows no link (or `tx` as plain text) and no alert.

  Repeat with the proxy rewriting the `eth_sendTransaction` result and pressing `claim`. Before: an
  alert in the status line. After: a refusal line.

---

## F-04 · Medium · "Load older" and "mine" read through the wallet without checking the wallet's chain

**Where.** `app/src/index.html:1441` (the press is offered whenever `Wallet.connected()`), `:1496`,
`:1507` (`whole: true`), `:1561` and `:1565`. Also `:1124` (`ownFloor`) and `:1917`.

**What.** The page's stated rule (#375, `:126-131`, `:208-213`) is that facts about the document's
chain are read from the document's chain. Two reads break it. `older()` and `minedrops()` pass
`Wallet.provider()` to `logs()` without `readChain()` or comparing against `CFG.chainId`. The
chainbar explicitly invites the wrong-chain state: "Reading works; sending does not" (`:2457`).

On a wrong chain:

- `older()` runs `eth_getLogs` for the drop's address **on the other chain**. Drops share addresses
  across chains by design (`:2122`). The result is either another chain's history merged into this
  one's, or nothing at all, and both are stamped `whole: true` (`:1507`).
  - The page then states "every seed, add, set, revoke, claim and sweep" (`:1409`, `:1449`).
  - It states "This drop has no operators." (`:1917`) when an operator set more than a day ago was
    simply never read.
  - Revoked amounts and claim ages come from the wrong chain's logs (`:762-769`).
- `minedrops()` scans the factory on the wrong chain and records `S.mineBlocks[addr]` with the
  **other chain's** block number (`:1565`). That number becomes `ownFloor` for the drop on this
  chain, which moves the history floor (`:1124`, `:1359`).

**Precondition.** None that an attacker controls. A visitor whose wallet is on mainnet opens the
Base page and presses "load older". To get a misleading operator list, the attacker (as owner) adds
an operator more than 24 hours before the victim looks. An operator can only `credit`, so the
harmful part is a false "no operators" assurance on a drop the victim may rely on.

**Reproduction.** Page on chain 84532, wallet on chain 1. Open a drop whose operator was set
48 hours ago and press "load older". The operators box reads "This drop has no operators."

**What the fix must carry.**

- *Node test:* `test/page.test.mjs` → `"a log read through the wallet requires the wallet on the
  page's chain"`. Lift the choice into `logProviderFor(walletChain, pageChain, wallet, page)` and
  assert it returns `page` when `walletChain !== pageChain`. A second assertion: the merged `S.h`
  from such a read is never `whole: true`.
- *Browser steps:* two anvils (31337 and 31338). Create the same drop address on both, and add an
  operator only on 31337, more than a day back (`anvil_increaseTime`). Open the 31337 page with the
  wallet on 31338 and press "load older".
  - Before the fix: "This drop has no operators."
  - After the fix: the press is refused with "switch your wallet to anvil to load older", or reads
    through the page endpoint, and the operator is listed.

---

## F-05 · Medium · The paste editor accepts a mistyped mixed-case address and silently "corrects" it

**Where.** `app/src/model.js:204-205` (`parseRows`) and `:239-240` (`pasted`, used by `set` and
`revoke`). Compare `app/src/index.html:466-468` and `:550`, where every single-address field
enforces EIP-55.

**What.** A pasted line only has to match `^0x[0-9a-fA-F]{40}$`. It is then run through
`Eth.checksum(a)` and listed. A mixed-case address whose checksum **fails** is exactly the typo
EIP-55 exists to catch. The page enforces that check on every other field (`BAD_SUM`). In the editor
that allocates funds it rewrites the address into the checksum of the **typo** and displays that
address as valid.

**Precondition.** The owner pastes a column with one wrong character in a checksummed address. That
is common when transcribing. The page then builds an `add` that allocates funds to an address nobody
holds. Those funds stay owed and unclaimable until the owner notices and revokes. They are lost for
good if the table is frozen or the drop renounced.

**Reproduction.** Paste `0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAee 1`: the valid
`…BeAed` with its last character changed. The row is accepted and the batch is ready to send.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"parseRows refuses a mixed-case address whose checksum
  fails"`. Assert `parseRows('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAee 1', 18, new Set(), 10n**18n)
  .rows[0].bad` contains "checksum" and `ok === false`. Make the same assertion for `parseSet` and
  `parseRevoke`. All-lowercase and all-uppercase inputs still pass.
- *Browser steps:* as owner of a seeded drop, open Manage recipients → add, and paste the line
  above.
  - Before the fix: one clean row and an enabled "Add (1 transaction)".
  - After the fix: the row is marked "checksum does not match" and the button is disabled.

---

## F-06 · Medium · The predicted drop address and the featured address are taken from `factory.predict()`, never derived locally

**Where.** `app/src/index.html:2115-2122` (create), `:2171-2173` (navigation after create), and
`:660-663` (featured).

**What.** The CREATE2 address of a drop is computable: factory, salt and init-code hash of the
clone of `implementation()`. The page has keccak. Even so, `createPredict` displays "will deploy to
X — same address on every chain for this wallet" from the RPC's answer to `predict(salt)`. After a
landed create it navigates to `D.predicted` and stores it in recents. It does not cross-check against
the receipt's `Created` log, which is already in hand (`r.receipt`).

The docs on the same page invite users to "write [the address] into another contract in advance"
(`:2314`). Featured works the same way: `S.featured` is whatever `predict(featuredSalt)` returns.

**Precondition.** A hostile or compromised read endpoint, or a wrong `CFG.factory` from the build
(see F-10). Either one sends the user to an address the attacker controls. The user then writes it
into other contracts, or seeds it through the drop page's seed button, which pays `d.addr` (`:1793`).

**Reproduction.** A proxy answers `predict(bytes32)` with `0xATTACKER…`. The create screen shows
"will deploy to 0xATTACKER…". After the create lands, the page opens `#/drops/0xATTACKER…`.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"predictDrop matches the factory's CREATE2 derivation"`.
  Add `Model.predictDrop(factory, salt, implementation)` (CREATE2 over the clone init-code hash) and
  assert it equals fixture addresses written by `cast compute-address --create2`. A page-level
  assertion: when `predict()`'s answer differs, the create button is disabled with a mismatch
  sentence.
- *Browser steps:* dev build behind a proxy that rewrites `predict`'s return. Open `#/create`.
  - Before the fix: "will deploy to <rewritten>".
  - After the fix: "the endpoint's predicted address does not match this page's derivation",
    Deploy disabled.

  Without the proxy, both the before and after states show the same, correct address.

---

## F-07 · Medium · `Eth.dec` trusts array lengths from return data, so one link can freeze the tab

**Where.** `app/src/eth.js:145-146`, reached from `index.html:676` (`snapshot` on any address,
F-01), `:1633`, `:1651` and `:690`.

**What.** For `T[]`, `len = Number(wordAt(d, at))` with no bound against the data length, followed
by `new Array(len).fill(el)` and a `map` that decodes every element. Reads past the end yield zeros,
so nothing stops the loop. A contract answering `snapshot()` with a page length of 5·10⁷ makes the
page allocate tens of millions of 4-tuples of BigInts. Lengths of 2³² and above throw. The widget
fixed exactly this class (`widget.js:114-122`, "Rake's R12"); the page's decoder did not.

A related case: `decimals()` decoded as `uint8` is not range-checked (`index.html:685`). A token
answering `10_000_000` makes `Model.amount` compute `10n ** 10000000n` on every figure
(`model.js:59`).

**Precondition.** A link to `#/drops/<contract>` (F-01), or a real drop created with a hostile
token. Once visited, the address sits in `drop.recent.<chain>` (`:593`). The "recent" tab reloads it
on every visit (`:1601`), so the freeze keeps coming back on that tab until storage is cleared.

**Reproduction.** A contract whose `snapshot` returns a valid head with the page array's length word
set to `0x2FAF080` (5·10⁷). Opening `#/drops/<it>` hangs the tab.

**What the fix must carry.**

- *Node test:* `test/abi.test.mjs` → `"dec refuses an array length the data cannot hold"`. Assert
  that `Eth.dec(['uint256[]'], '0x' + Eth.pad(32) + Eth.pad(50_000_000))` throws within a fixed
  time. Also assert that a string length past the data throws. A second test in
  `test/model.test.mjs` → `"a decimals answer above 77 is not a unit"`: the token-unit builder
  returns no decimals for 78.
- *Browser steps:* deploy the contract above on anvil and open `#/drops/<it>`.
  - Before the fix: the tab stops responding.
  - After the fix: "could not read the drop … " notice within a second. Then open `#/drops` →
    recent. Before: it hangs again. After: it renders.

---

## F-08 · Medium · A batch click within 400 ms of typing sends the previous paste, not the one on screen

**Where.** `app/src/index.html:1834-1837` (`batches` closes over `clean` from render time), `:1856`
(`order` closes over `st`), `:1872`, `:2040-2043` (400 ms debounce), and `:351-352` (`read(w)` calls
the stale closure).

**What.** `ED.text` updates on every keystroke. The rows, the "why" line, the button's `disabled`
state and the `WRITES` entry are rebuilt only when the debounced repaint fires. A click on
Add/Set/Revoke before then sends the rows parsed from the **previous** text. This applies even when
the new text is invalid: the button is still enabled from the old, valid render.

**Precondition.** The owner edits a line and clicks (or Tab+Enter) within 400 ms. The transaction
then lists amounts or addresses that differ from the textarea. The wallet shows raw calldata only.

**Reproduction.** Paste `0xA… 100` and wait for the row to render. Change `100` to `10` and
immediately press "Add (1 transaction)". The calldata carries 100.

**What the fix must carry.**

- *Node test:* `test/page.test.mjs` → `"a write's args are parsed from the text at the press"`.
  Lift the args builder into a function of `(text, decimals, listed, surplus, cap)`. Assert that
  `addArgs(textNow)` reflects `textNow`, and that the registered write calls it with `ED.text` at
  invocation rather than a captured `clean`.
- *Browser steps:* as owner, open add and paste `0x<addr> 100`, then wait. Select `100`, type `10`,
  and press Enter on the Add button within the same half-second.
  - Before the fix: the wallet prompt's calldata decodes to 100 (`cast calldata-decode`).
  - After the fix: 10.

---

## F-09 · Low · Names: shown without bidi stripping or normalisation, and resolved without normalisation

**Where.** `app/src/index.html:530` (`n.textContent = name`, with no `esc`, so the bidi strip at
`:464` is skipped), `:485-489` (`namehash` with no ENSIP-15 normalisation), and `:536` (only
`toLowerCase`).

**What.** These are two directions of the same gap.

- **Display.** A forward-confirmed reverse name replaces the address text in every ledger,
  owner, operator and activity row. `ext` escapes and bidi-strips a known name (`:408`), but
  `nameSweep` writes the raw string. It keeps U+202E and friends, and anything an unnormalised ENS
  label can hold, such as confusables or zero-width joiners. An attacker can register an
  unnormalised name on chain, because the controller does not normalise (**unverified** against the
  live registrar). Their address then shows in the owner or operator slot as a lookalike of a known
  name.
- **Input.** A name typed or pasted into owner, operator, create-owner or lookup is hashed as-is.
  A zero-width character resolves a different node, which an attacker can register. The result is
  shown only as `→ 0x1234…abcd` (`:557`). The create path sends the seed ETH (`:2167`) to a drop the
  resolved address owns.

**Precondition.** The victim pastes a name string the attacker supplied, or trusts a displayed name.

**Reproduction.** Set the reverse record of `0xEvil` to `dnzn‍.eth`, with a forward record
pointing back. Make `0xEvil` an operator, then view the drop. The operator reads "dnzn‍.eth".

**What the fix must carry.**

- *Node test:* `test/names.test.mjs` → `"a name that is not normalised is neither shown nor
  resolved"`. Assert:
  - `isNormalName('dnzn‍.eth') === false`;
  - `isNormalName('Dnzn.eth') === false`;
  - `isNormalName('dnzn.eth') === true`;
  - the display path passes names through `esc`'s bidi strip.
- *Browser steps:* Sepolia (names are gated to chains 1 and 11155111). In the owner field of
  `#/create`, paste a name with a U+200D in it.
  - Before the fix: "→ 0x…" and Deploy enabled.
  - After the fix: "not a normalised name".

---

## F-10 · Medium · Build: an address and a creation block from two different broadcast scripts can be paired silently

**Where.** `app/build.mjs:57-71` and `:85-88`.

**What.** `deployed()` walks every `broadcast/<script>/<chain>/run-latest.json` in sorted order:

1. Script A (pairable) sets `DROPFACTORY = addrA` and `DROPFACTORY_BLOCK = blkA`.
2. Script B, sorted later, also creates a `DropFactory` (a re-deploy, a fixture or a mock), but its
   log is not pairable. It overwrites `DROPFACTORY = addrB`, and only *records* `DROPFACTORY_BLOCK`
   in `withheld`.

`substitute` consults `withheld` only for a key that is **missing**. `DROPFACTORY_BLOCK` is still
present with `blkA`, so the bundle ships address B with block A, with no message. The same
last-wins overwrite makes any same-named contract in any script silently replace the factory or
`App` address.

**Effect on the page.** `CFG.factoryBlock` feeds `ownFloor` (index.html:1124) and the `mine` scan
(`:1561`).

- If blkA is later than B's creation: drops created in between are missing from "mine", and every
  history read starts too late while `whole` reports it complete (`:1359`). "This drop has no
  operators." can then be false.
- If blkA is earlier: the reads are only wider than needed.

Once uploaded, the bundle is final.

**Precondition.** The operator's broadcast directory holds two scripts that create the same contract
name on one chain, and the later one's log is not pairable. No attacker is needed; this is a
build-integrity defect.

**Reproduction.** Create `broadcast/A.s.sol/31337/run-latest.json` with one `DropFactory` creation
(block 5), and `broadcast/B.s.sol/31337/run-latest.json` with two creations, one of them
`DropFactory`. Run `node app/build.mjs`. The output carries B's address and `0x5`.

**What the fix must carry.**

- *Node test:* `test/build.test.mjs` → `"a name created by two scripts is refused, and a withheld
  block is never filled from another script"`. Run `deployed()` over the two-fixture directory
  above. Assert that the build exits non-zero, naming both files, rather than returning
  `{DROPFACTORY: addrB, DROPFACTORY_BLOCK: '0x5'}`.
- *Browser steps:* build from the two fixtures and serve the dist. Open `#/drops` → mine, with the
  wallet that created a drop at block 3 on the B factory.
  - Before the fix: "nothing on anvil is owned by …".
  - After the fix: the build refuses, so there is nothing to open. Rebuild with
    `--set DROPFACTORY_BLOCK=0x…`, and the drop is listed.

---

## F-11 · Medium (conditional) · `liveCheck` treats any `chunkCount() > 0` at `CFG.app` on another chain as "this app, live"

**Where.** `app/src/index.html:611-621` and `:622-633`, plus `:607`.

**What.** For every chain not yet enabled, the page calls `chunkCount()` at **this** chain's `App`
address on the other chain. A non-zero answer marks that chain `LIVE` and persists it in
`localStorage`. The network menu and "elsewhere" then link users to the same route on that chain
through the gateway, on the **same origin** when it is the `drop.dnzn.dev/<chain>/` scheme
(model.js:480-481).

The page does not compare the runtime codehash, the owner, or anything else. Whether an attacker can
occupy that address on a chain where the project has not deployed depends on how `App` is deployed.
The build notes that salted deploys go "through the keyless proxy" (build.mjs:25-26). If `App`'s
init code does not bind an owner, anyone can reproduce the address on a fresh chain and upload a
document. **Unverified:** contract and deploy script are out of scope.

**Precondition.** `App`'s address is reproducible by a third party on a listed `NETWORKS` chain.

**Impact.** The official page links its users to an attacker's document on the official origin. That
document shares `localStorage` with the real page and can read and write it.

**Reproduction.** On a listed chain where Drop is not deployed, deploy any contract at `CFG.app`
answering `chunkCount() = 1`. Open the network menu: that chain moves from "pending deployment" to a
live link.

**What the fix must carry.**

- *Node test:* `test/page.test.mjs` → `"a chain is live only when its App runs this App's code"`.
  `liveVerdict(code, expectedCodehash, chunkCount)` is false for a matching chunk count with a
  foreign code hash.
- *Browser steps:* two anvils. On 31338, deploy a stub at `CFG.app` returning `chunkCount() = 1`.
  On the 31337 page, open the network menu.
  - Before the fix: "anvil-b" is a link (if listed in `NETWORKS` for the test build).
  - After the fix: it stays "pending deployment".

---

## F-12 · Low · Token unit defaults to 18 decimals on a failed read, and a token's symbol is shown as if it were an asset

**Where.** `app/src/index.html:683-687` and `app/src/model.js:56-63`.

**What.**

- `decimals()` falling back to 18 on *any* failure includes a rate-limit refusal from the public
  endpoint, which this code documents as common (`model.js:378-402`). After such a load:
  - every figure is shown at the wrong scale;
  - the paste editor's `units(v, 18)` builds amounts at that scale (index.html:1821, `:1765`);
  - the claim panel tells a USDC recipient they are owed "< 1 USDC".

  In most cases the contract refuses an over-scaled `add` (Underfunded). A token with more than 18
  decimals is the case where an `add` **succeeds** with amounts 10ⁿ smaller than typed. The widget
  handles this correctly: it prints the raw integer with no unit (`widget.js:85-91`).
- A token's `symbol()` is free text. A real factory drop over a token whose symbol is `ETH` or
  `USDC` renders "1,000 USDC claimable" with nothing beside the figure saying which contract it is.
  The token address appears only in the meta row.

**Precondition.** A transient RPC failure (first part), or a hostile token creator (second part).

**Reproduction.** Make `decimals()` time out once on a 6-decimal token drop. The ticks read
"< 1 USDC" for a 500 USDC balance.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"an unknown decimals is no unit, not 18"`. Assert that
  `Model.amount(500_000_000n, {token:'0x1…', symbol:'USDC', decimals:null})` is the raw integer with
  no symbol, matching the widget, and that `parseRows` with `decimals == null` refuses every line.
- *Browser steps:* dev build with `?cap=` extended (or a proxy) to fail `decimals()` once. Open a
  6-decimal token drop seeded with 500.
  - Before the fix: "< 1 USDC".
  - After the fix: "500000000 (unit unknown — retry)", and the editor refuses amounts.

---

## F-13 · Low · `Model.chunk(rows, 0)` loops forever; the cap comes from the RPC's `gasLimit`

**Where.** `app/src/model.js:309-313` (`i += cap` with `cap === 0`) and `:113-118` (`batchCap`
returns 0 when `gasLimit/2 ≤ 66,000`). Called from `app/src/index.html:665`, `:1825` and `:1836`.

**What.** A read endpoint that answers `eth_getBlockByNumber` with `gasLimit: "0x0"`, or any value
up to 132,000, makes `S.cap.add === 0`. The first line an owner pastes then hangs the tab inside
`addHTML`.

**Precondition.** A hostile or broken read endpoint. The impact is limited to denial of service.

**Reproduction.** Proxy `gasLimit` to `0x0`, open Manage recipients, and paste one line. The tab
hangs.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"chunk refuses a non-positive cap"`. Assert that
  `Model.chunk([1,2], 0)` throws, or returns `[]` within a bounded time.
- *Browser steps:* use the proxy above as described.
  - Before the fix: the tab hangs.
  - After the fix: "the chain's gas limit cannot carry one entry", and the Add button is disabled.

---

## F-14 · Low · Widget: `data-rpc` is believed about its chain, and `data-link` is any https URL, under markup the widget itself treats as untrusted

**Where.** `app/src/widget.js:149-153` (the RPC path never asks `eth_chainId`), `:174-182`, and
`:197-199`.

**What.** The widget's own comment says `data-*` may be "sanitised user HTML" (`:176-177`).

- **`data-rpc`.** Any author of such HTML can name an RPC that returns arbitrary figures. The card
  renders them under the `data-chain` label without confirming the chain. The wallet path does
  confirm it (`:156-158`).
- **`data-link`.** It may point "view the drop →" at any https URL, such as a phishing copy of the
  dapp.

The result is an official-looking Drop card with invented figures and an arbitrary destination link.

**Precondition.** A host that embeds the widget script and lets users post `data-*`-bearing HTML.

**Reproduction.** Post `<div data-drop="0x…" data-rpc="https://evil/rpc" data-link="https://evil/">`.
The card shows "Ξ1,000 claimable", and "view the drop →" goes to evil.

**What the fix must carry.**

- *Node test:* `test/widget.test.mjs` → `"the rpc path refuses an endpoint on another chain"`. Stub
  `fetch` to answer `eth_chainId` with `0x1` against `data-chain="8453"`, and assert that the
  failure text names both chains. The fix decides whether `data-link` is limited to the script's own
  origin; if so, assert that a cross-origin `data-link` falls back to the default.
- *Browser steps:* on a local host page, mount a widget with `data-chain="31337"` and `data-rpc`
  pointing at the 31338 anvil.
  - Before the fix: it renders.
  - After the fix: "endpoint is on anvil-b, this drop is on anvil".

---

## F-15 · Low · Build substitutions are inserted raw into JavaScript and markup, and are not validated

**Where.** `app/build.mjs:76-81` and `:87`; `app/src/index.html:34` and `:90`. Also
`build.mjs:66-67` (`Eth.checksum` of an unvalidated `contractAddress`) and `:162`.

**What.**

- Every `__NAME__` value is spliced verbatim into a single-quoted JS literal (`CFG`, `:34`).
- `CFG.commit` then goes into `innerHTML` (`:90`) and into `${CFG.commit}` inside the docs eyebrow
  (`:2276`).
- `--chain` is spliced as `CHAIN_ID` unchecked.
- `contractAddress` from a broadcast log goes through `Eth.checksum`, which accepts any string
  (eth.js:183-186).
- `--set CHAIN_ID=1 --chain 8453` builds a page that claims chain 1 with chain 8453's addresses.
  `build.json` records `chain: 8453` (`:162`), so an upload guard reading it is satisfied.

The build is operator-run, so this is low. But a value with a quote, `<`, or non-hex ships into a
final upload with no refusal.

**Reproduction.** `node app/build.mjs --set "COMMIT=<img src=x onerror=alert(1)>"`. The footer runs
the handler on load.

**What the fix must carry.**

- *Node test:* `test/build.test.mjs` → `"substituted values are shape-checked"`. Assert refusal
  for:
  - `COMMIT` not matching `^[0-9a-f]{7,40}$`;
  - an address value not matching `^0x[0-9a-fA-F]{40}$`;
  - `*_BLOCK` not hex;
  - `CHAIN_ID` not decimal;
  - `--set CHAIN_ID` differing from `--chain`.
- *Browser steps:* build with the `COMMIT` above and open the page.
  - Before the fix: an alert appears.
  - After the fix: the build exits non-zero and there is no dist.

---

## F-16 · Low · Claim age and revoked figure come from the **first** matching log, not the latest

**Where.** `app/src/index.html:762` (`.find` over `S.acts`, which is ascending, `:1338`), `:769`,
`:858` and `:784`.

**What.** An entry that was claimed, topped up and claimed again shows the oldest claim's age and
transaction. An entry revoked, re-`set` and revoked again shows the **first** revocation's amount.
That amount is printed as the revoked figure in the ledger and the claim panel.

**Reproduction.** set(A,1) → revoke(A) → set(A,5) → revoke(A). The row for A reads "revoked
Ξ1.0000"; the last revocation was Ξ5.

**What the fix must carry.**

- *Node test:* `test/page.test.mjs` → `"logFor answers the latest log of its kind"`. Over
  `[revoked A 1 @ block 10, revoked A 5 @ block 20]`, assert `revokedAmount(A) === 5n`.
- *Browser steps:* perform the four writes above as owner, then load older.
  - Before the fix: the row reads Ξ1.0000.
  - After the fix: Ξ5.0000.

---

## F-17 · Low · The paste splitter reads `1,000` as `1` and ignores the rest of the line

**Where.** `app/src/model.js:202` and `:237`.

**What.** The separator class `[,\s;\t]+` includes the comma, and only the first two fields are
read. `0xA, 1,000` is read as amount `1`. `0xA 1 000` and `0xA 1,234.50` read the same way. Each
row shows its parsed figure, so this is visible, but nothing flags the extra fields. "Paste from a
sheet" is the advertised workflow (index.html:1830), and sheets export thousands separators.

**Reproduction.** Paste `0x<addr>, 1,000` into add. The row shows Ξ1.0000, and Add is enabled.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"a line with fields after the amount is refused in add and
  set"`. Assert that `parseRows('0x… , 1,000', 18, …).rows[0].bad` is set.
- *Browser steps:* paste the line above.
  - Before the fix: Ξ1.0000 and Add enabled.
  - After the fix: "more than an address and an amount on this line".

---

## F-18 · Low · `tx()` re-reads the chain before a send but not the account

**Where.** `app/src/index.html:268-273`.

**What.** `from` is the cached `Wallet.acc()`, set at boot, on connect, or by `accountsChanged`.
The page's own comment says some providers have no event emitter (wallet.js, at `readChain`'s
comment). With such a provider, a wallet whose active account changed sends from a different
account than the page shows. Some wallets ignore `from`.

**Effect.**

- A `claim` signs from account B while the panel said "the drop sends X to A".
- A `create` built with A's salt reverts.

**Precondition.** A wallet without events, or a wallet that ignores `from`.

**What the fix must carry.**

- *Node test:* `test/wallet.test.mjs` → `"readAccount answers the wallet's account now"`. Stub
  `eth_accounts` to change between two calls and assert the second value. A page-level assertion:
  `tx()` refuses when it differs from the displayed account.
- *Browser steps:* use a provider stub without `on`. Connect A, switch to B inside the wallet, and
  press claim.
  - Before the fix: the prompt is from B (or reverts).
  - After the fix: "your wallet's account changed — reload".

---

## F-19 · Low · The page is stricter than the contract in two places

**Where.**

- `app/src/model.js:242` and `:252` (`set` refuses a repeated address). The docs on the same page
  say the contract accepts it and the later total stands (index.html:2333).
- `app/src/index.html:651` (`now()` is `max(blockTime, wall clock)`). A visitor clock running ahead
  turns a still-claimable strict entry into "expired" and hides the Claim button (model.js:93-95).
  The contract judges by `block.timestamp`.

**Effect.** Both block a legitimate action. Neither builds a wrong transaction.

**What the fix must carry.**

- *Node test:* `test/model.test.mjs` → `"parseSet takes the later total for a repeated address"`,
  and `"verdict judges by the block's time"`. The second asserts that
  `verdict(entry, {deadline: T, strict: true, …}, blockTime=T)` is `open` regardless of wall clock.
- *Browser steps:* strict drop with its deadline 10 minutes ahead. Set the OS clock 1 hour ahead and
  open as the recipient.
  - Before the fix: "expired".
  - After the fix: "claimable now".

---

## F-20 · Low (unverified) · The paste editor does not bound amounts to `uint128`

**Where.** `app/src/model.js:178-186` and `:19` (`Entry.allocated` is `uint128`).

**What.** `units()` returns any BigInt, and nothing refuses amounts of 2¹²⁸ or more. Whether the
contract reverts or truncates is not visible here. If it truncates, the page builds a transaction
that succeeds with a different amount than shown. If it reverts, the preflight catches it.

**What the fix must carry.**

- *Node test:* `"parseRows refuses an amount above uint128"`.
- *Browser steps:* paste `0x<addr> 340282366920938463463.374607431768211456` on an ETH drop.
  - Before the fix: the row is accepted.
  - After the fix: "above what an entry can hold".

---

## F-21 · Info · The inline-script guard proves one property and nothing beyond it

**Where.** `app/inline-scripts.mjs:9-46` and `app/build.mjs:139-144`.

**What.** The guard checks that every `<script` open tag is bare. It does not detect:

- a `</script>` inside an inlined source, which would end the script early and render the rest as
  markup;
- inline event-handler attributes;
- `<link href>`, `<img src>`, `<iframe>`, `<base href>` or `<meta http-equiv="refresh">` pointing
  at a third-party host.

None of these is present today; I grepped the sources for `</script`, `/*` inside strings and stray
`__NAME__` tokens and found none. The guard would let the first of them through silently. The
minifier (`build.mjs:110-111`) strips `/*…*/` and `//`-leading lines without parsing, so a future
string containing `/*` would be cut. Nothing does today.

**What the fix would carry.** A `test/inline-scripts.test.mjs` case asserting that
`assertInlineScripts('<script>a="</script><script src=x>"</script>')` throws, plus a fetch-attribute
denylist test. No browser steps are needed.

---

## F-22 · Info · Nothing on the page can defend against the gateway's own script

**What.** A script the gateway injects runs first, in the same origin. It can:

- answer `eip6963:requestProvider` with a provider named "MetaMask" under another `rdns`;
- wrap `fetch`, which carries all reads (index.html:111);
- rewrite the DOM after paint.

A `<meta>` CSP would come after it. That makes F-01, F-03 and F-06 matter more: once code runs, the
only check left is the one the user does in their wallet, and the page's job is to hand the wallet
calldata whose target is derived and not looked up. No test is possible; this is a limit of the
hosting model.

---

## Surface notes (no separate finding)

- **Chain re-read before a send.** `tx()` re-reads the chain at `:273` and refuses on a mismatch,
  and it sends `chainId` in the params. This is sound.

- **Other committed values.** The sweep figures (`s.surplus`, `d.snap.balance`, `d.snap.owner`;
  `:1800-1802`) are carried from the last render. If they are stale they only revert, and the
  preflight eth_call on `latest` (`:280`) catches it first. `set` sends absolute totals, so stale
  rows change only the displayed net. `claim` and `claimFor` carry no values. The `create` salt is
  bound to the account at predict time; a changed account reverts in the preflight
  (`SaltDoesNotStartWith`).

- **The wallet provider.** Beyond F-03 and F-18:
  - `chainChanged` reloads only on an actual change, which is sound.
  - A rejected `wallet_requestPermissions` with a code other than 4001 falls back to
    `eth_requestAccounts`. If that also throws, the rejection escapes `pressed()` and leaves no
    sentence on screen (wallet.js:120-128; index.html:192-197). This is a nit.
  - The menu is built with `textContent` (index.html:418-428), which is sound.

- **Dev build uploaded.** A `--dev` bundle honours `?rpc=&from=` (`:169-175`). A link then makes
  any endpoint the "wallet", which turns F-03 into a link-only XSS. `build.json` records `dev`; the
  upload guard that reads it is out of scope.

