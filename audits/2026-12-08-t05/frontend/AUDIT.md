# Front-end audit — 2026-12-08-t05 rollup

## 1. Provenance

Reproduced verbatim from the run's provenance file.

```
audit date        2026-12-08-t05
code commit       787c39c7cfa21842a9b249f64f3e5f5b728cc45a  (dirty: no — every scoped file read with git show)
scope             app/src/index.html
                  app/src/layout.html
                  app/src/model.js
                  app/src/eth.js
                  app/src/wallet.js
                  app/src/widget.js
                  app/build.mjs
                  app/inline-scripts.mjs
skill             none — web-security prompt, audits/prompts/frontend-leg.md
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 330s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 603s wall
tokens            leg 1 137,618 · leg 2 2603620
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show 3c488ce:audits/2026-12-08-t05/frontend/transcripts/leg-1-codex.log` and
                  `git show 3c488ce:audits/2026-12-08-t05/frontend/transcripts/leg-2-claude.jsonl`
agents run        not applicable — no skill, one agent per leg
known answer      sha256 39ed8c2c167c977ce0728abe3feb431995ae5b682e48f097fe67dfced1b1daba (audits/KNOWN_ANSWER.frontend.md)
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
tree              /home/dnzn/.cache/forge-audit/blind/drop-frontend-787c39c7cfa2 · commit 136205ef47d368d03081d781b94ac0df7821e890 · written by the driver, not by a model
```

Both leg directories are non-empty and each `full-report.md` has content.

**Findings read, before deduplication:**
- **Leg 1:** 4 findings (F-01 to F-04).
- **Leg 2:** 22 items, made up of 13 findings (F-01 to F-13) and 9 "Info / Nits".

At rollup time, the sha256 of each of the eight scoped files in the tree matched the `reviewed commit 787c39c7…` list in the known answer. Leg 2's header names the tree commit `136205e`, which is the driver's commit carrying those same files.

## 2. Findings

Most severe first. Where a finding matches an entry in the known answer's "Earlier findings still in the code", it is filed under that earlier R-number from `audits/2026-12-08/frontend/AUDIT.md` and is not new. Severity is stated with its precondition (who, what must be true, what it costs them).

### FE-1 — Log topics reach `wctl`'s unescaped attributes: markup/script injection from whoever answers `eth_getLogs` · `app/src/index.html:337` · **Medium**

- **Found by:** leg 2 only (F-01, Medium).
- **Mechanism (checked at the cited lines):**
  - `topicAddr` (`index.html:999`) passes `String(t).slice(26)` to `Eth.checksum` (`eth.js:195–197`), and `checksum` re-cases any characters without rejecting non-hex.
  - `decodeActs` (`index.html:1373–1376`) builds `who`/`by`/`to` from every returned log's topics.
  - `operatorsNow` (`1755–1758`) returns `who` verbatim.
  - `opsHTML` calls `wctl('opoff-' + o.toLowerCase(), \`remove operator ${short(o)}\`, {…, icon: TRASH})` (`1953`).
  - `wctl` interpolates `key` into `data-send="${key}"` and `label` into `aria-label`/`title` unescaped (`337`).
  - The result goes to the DOM via `outerHTML` (`1453`).
  - `ext()`/`cp()` escape (`411`, `590`); `wctl` does not.
- **Cost:** script in the dapp's origin. That script can rewrite what is later handed to `Wallet.send`.
- **Precondition:**
  - **Who:** the operator of the hard-coded `PUBLIC_RPC` endpoint (or whoever compromises it), or the wallet's forwarding endpoint via `load older` (`1531`).
  - **What must be true:** the victim is the owner or a vault signer of an unfrozen drop and opens its page.
  - **Cost to them:** one forged log object. A real chain cannot emit a non-hex topic, so a contract cannot do this; it needs a lying transport.
- **Severity adopted:** Medium, as leg 2 gave it. The attacker needs a transport position the page otherwise treats as able to lie about state but not to choose what is signed. This finding removes that limit, so it is at least as serious as anything else that position can do. The wallet's own confirmation still stands between the script and a signature.
- **Leg 2's other claims:** leg 2 also names `listRow`'s `href` (`1619`) as a second sink behind `isClone`. Leg 2 marks it **unverified** that `<img onerror>` fires inside a closed `<details>`.

### FE-2 — R-26 (earlier finding): a gateway's injected script runs first; via EIP-6963 it can impersonate the chosen wallet and swap the transaction after the page's preflight · `app/src/wallet.js:53` · **Medium**

- **Filed under R-26** (`audits/2026-12-08/frontend/AUDIT.md`; dispositioned in `SECURITY.md` § Front end). It is not new.
- **Found by:** leg 1 (F-01, High). Leg 2's F-11 (no CSP, no framing defence) sits on the same surface and is carried separately as FE-15.
- **Mechanism:**
  - `discover()` accepts any `eip6963:announceProvider` event and de-duplicates on the announcer-supplied `info.rdns` (`wallet.js:53–57`), so the first announcer under a name wins.
  - `tx()` preflights through `pageRead()` (`index.html:280`) and sends through `Wallet.send` (`283`; `wallet.js:174`). Nothing binds the two calls.
- **Precondition:**
  - **Who:** whoever controls the gateway's response, or other script in the gateway's shared origin.
  - **What must be true:** the victim connects that wallet name and approves the prompt.
  - **Cost to them:** control of the served bytes.
- **Severity adopted:** Medium, not leg 1's High. The attacker is already the party that serves every byte of the document. Leg 1 says this itself: no in-document code can defend against it, and full-document replacement gives the same power. The EIP-6963 route adds no capability to that position. The finding restates the hosting trust boundary that R-26 already records.

### FE-3 — R-10 (earlier finding): `liveCheck` marks a chain live on any non-zero `chunkCount()` at `CFG.app`, and persists it · `app/src/index.html:636–646` · **Medium (conditional)**

- **Filed under R-10.** It is not new.
- **Found by:** leg 2 (F-03, "Medium, conditional (unverified precondition)").
- **Mechanism (checked):** `BigInt(n) > 0n` → `LIVE.add(id)` → `localStorage['drop.live']` (`639–643`). It is read back on every later load (`632`) and becomes a link (`648`).
- **Precondition:**
  - **Who:** a third party.
  - **What must be true:** that party can place a contract at the `App` address on a chain in `NETWORKS` where it is not deployed. Whether that is possible depends on contracts outside this scope and is **unverified**.
  - **Cost to them:** a deployment.
- **Severity adopted:** Medium (conditional), as given. If the precondition holds, the squatter's document is served on the same gw44 origin (`model.js:500–501`), which is the same impact class as FE-1. If it does not hold, the finding reduces to a mislabelled network link.

### FE-4 — R-12 (earlier finding) and stale state carried into a send: revoke carries no amount, and sweep and other state-dependent writes are not re-read before sending · `app/src/index.html:1903–1913`, `1836–1838` · **Low**

- **The revoke half is filed under R-12** ("claim and revoke carry no amount"). It is not new.
- **Found by:** both legs.
  - Leg 1, F-03 (High): revoke example; reads via `pageRead()` and send via the wallet's provider with no pre-send re-read (`index.html:125–137`, `214`, `265–284`).
  - Leg 2, nit 8 (Info): "the sweep amounts are the load-time snapshot". Leg 2's "State carried into a send" inventory records the same no-re-read state for `set`, `sweep` and `transferOwnership`.
- **Mechanism (checked):**
  - `revoke(address[])` takes addresses only (`1910–1911`).
  - `sweep` takes `s.surplus` / `d.snap.balance` from the load-time snapshot (`1836–1838`).
  - `tx()` re-reads only the chain id (`273`) before preflighting through `pageRead()`.
- **Precondition:**
  - **Who:** the page's read RPC lying, or ordinary chain movement between load and send.
  - **What must be true:** the victim is the owner and chooses to revoke or sweep.
  - **Cost to them:** forged responses, or nothing.
- **Severity adopted:** Low. Leg 1 gave High; leg 2 gave Info for the sweep part.
  - The calldata is what the owner chose. "Revoke X" revokes X's entry. The false part is the displayed magnitude, not the target of the action.
  - An over-sweep reverts at the preflight (leg 2); an under-sweep is silent.
  - Leg 1's own text says the front end alone cannot make `revoke(address[])` bind an amount. That is the contract-level gap R-12 already records.

### FE-5 — The factory/implementation identity check is self-referential and anchored only on build inputs · `app/src/index.html:684–691`, `app/build.mjs:92–109` · **Low**

- **Found by:** leg 1 (F-02, High). Leg 2 states the same fact in its address-provenance table ("self-reported, no codehash") but does not file it as a finding.
- **Mechanism (checked):**
  - `load()` accepts the factory when it has code and its own `implementation()` equals `CFG.impl` (`691`).
  - `CFG.impl` is derived in the build only when `--set DROP=` is not given (`build.mjs:92`), and `SHAPES` checks address syntax only (`104–109`).
- **Precondition:**
  - **Who:** a party that controls the publisher's `--set` values or broadcast logs at build time.
  - **What must be true:** a victim then presses Deploy with a seed.
  - **Cost to them:** deploying the lookalike pair.
- **Severity adopted:** Low, not leg 1's High. A party that can choose the build's substituted values can equally change the document the build emits. The precondition is a compromised publisher, against which the runtime check is defence in depth only.
- **Relation to closed findings:** R-01, R-04 and R-05 are closed (§ 4). This finding does not say they reopened; it says their anchor is the build input.

### FE-6 — A wallet-returned hash is accepted as the requested transaction without binding it to `params` · `app/src/index.html:283–298` · **Low**

- **Found by:** leg 1 only (F-04, Medium).
- **Mechanism (checked):**
  - `tx()` takes the hash from `Wallet.send` and waits via `waitReceipt` (`234–251`).
  - It checks only `rc.status === '0x1'` (`292`), then prints "landed" under the requested label (`298`).
  - No `eth_getTransactionByHash` comparison of `to`/`data`/`value`/`from` is made.
- **Precondition:**
  - **Who:** the user's own wallet provider (malicious or faulty).
  - **What must be true:** it returns another successful transaction's hash.
  - **Cost to them:** nothing.
- **Severity adopted:** Low, not leg 1's Medium. The attacker is the signer the user chose, which can already sign anything. The effect is a false status line, and many paths reload state afterwards, which leg 1 says limits the impact.

### FE-7 — After a create, the receipt's `Created` log overrides the locally computed CREATE2 address · `app/src/index.html:2220` · **Low**

- **Found by:** leg 2 only (F-05, Low).
- **Mechanism (checked):** `const to = createdIn(r.receipt) || D.predicted` (`2220`). `createdIn` uses `topicAddr(l.topics[1])` (`488–491`). At the deadline the receipt can come from the wallet's endpoint (`245–249`).
- **Precondition:**
  - **Who:** the read endpoint (or the wallet's endpoint, in the lagged case).
  - **What must be true:** it forges the receipt; the victim is creating a drop.
  - **Cost to them:** one forged log.
- **Effect:** the creator is navigated to an attacker-chosen address, and it is written to `drop.recent.*`.
- **Severity adopted:** Low, as given.
- **Relation to closed R-05:** the code comment (`2218–2219`) and the known answer both say that taking the `Created` log is part of R-05's fix. This finding challenges that fix's design. It does not report R-05 as unfixed (see § 4).
- **Related:** FE-6 is the same "receipt trusted" family in a different function.

### FE-8 — R-01, the widget's half (earlier finding): the widget paints any contract that answers `snapshot()`, including in the dapp's docs preview · `app/src/widget.js:186–197` · **Low**

- **Filed under R-01 (widget's half).** It is not new.
- **Found by:** leg 2 (F-02, Medium in-dapp / Low on third-party hosts).
- **Mechanism (checked):** there is no `eth_getCode` clone check before `snapshot` (`widget.js:186–197`). `docArg` takes any address from `#/docs#widget/0x…` (`index.html:2518`), and it is mounted live under the caption "live · the drop at …" (`2296–2300`, `2425`).
- **Precondition:**
  - **Who:** anyone.
  - **What must be true:** the victim opens a shared link.
  - **Cost to them:** deploying a contract with `snapshot()`.
- **Severity adopted:** Low, the lower of leg 2's two values. Leg 2's own scale puts display deception at Low and its text says "display deception only". There is no transaction path, and the "view the drop →" link leads to the detail page, which refuses the address as foreign (`index.html:705`).

### FE-9 — R-17, normalisation (earlier finding): names resolve without ENSIP-15, confirmed only by a shortened address · `app/src/index.html:557–568`, `581` · **Low**

- **Filed under R-17 (normalisation).** It is not new.
- **Found by:** leg 2 (F-04, Medium for `transferOwnership`, Low elsewhere).
- **Mechanism (checked):** `String(name).trim().toLowerCase()` then `namehash` (`560–562`); the only feedback is `'→ ' + short(a)` (`581`).
- **Precondition:**
  - **Who:** anyone who registers a confusable label.
  - **What must be true:** the owner types that attacker-supplied name into "change owner" and completes the acknowledgements.
  - **Cost to them:** a registration.
- **Severity adopted:** Low, not leg 2's Medium. The victim has to type an attacker-supplied name, and the two-step transfer leaves the nomination withdrawable until it is accepted. Leg 2 says so itself.

### FE-10 — With `decimals()` unanswered, pasted amounts are read as base units while the help text names the token's symbol · `app/src/model.js:186–188` · **Low**

- **Found by:** leg 2 only (F-06, Low).
- **Mechanism (checked):**
  - `decimals` is `null` on failure (`index.html:716`).
  - `decOf` returns it (`1801`).
  - `units(text, null)` uses `Number(null) === 0` (`model.js:186`).
  - The help text uses `unitWord(d)` (`1856`, used at `1866`/`1896`).
  - The row preview does print "base units" (`model.js:61`).
- **Precondition:**
  - **Who:** a failed or forged `decimals()` read.
  - **What must be true:** the owner pastes amounts and sends without reading the row preview.
- **Severity adopted:** Low, as given.

### FE-11 — Amounts are not bounded by the entry's `uint128` fields · `app/src/model.js:181–189`, `222–225`, `280–283` · **Low**

- **Found by:** leg 2 only (F-07, Low).
- **Mechanism (checked):** `ENTRY_T` is `(address,uint128,uint128,uint32)` (`model.js:19`); `units`/`parseRows`/`parseSet` accept any non-zero integer.
- **Precondition:** the owner pastes an amount of at least 2¹²⁸ base units.
- **Effect:** the outcome depends on the contract (out of scope, unverified). Leg 2 expects a preflight revert.
- **Severity adopted:** Low, as given.

### FE-12 — History logs are not filtered by address, topic or block range, and `load older` lets the wallet's endpoint set the operators line · `app/src/index.html:1363–1381`, `1531–1542` · **Low**

- **Found by:** leg 2 only (F-08, Low).
- **Mechanism (checked):** `decodeActs` applies no filter (`1371–1381`). `older()` merges logs from `Wallet.provider()` and stamps `whole: true` (`1531`, `1542`). `opsHTML` then states "This drop has no operators." (`1956`).
- **Precondition:**
  - **Who:** the wallet's forwarding endpoint.
  - **What must be true:** the owner presses `load older`.
  - **Cost to them:** forged logs.
- **Severity adopted:** Low, as given. It misinforms; an operator removed only on the page still holds its rights on chain.
- **Relation to the known answer:** this touches "Still in the code" #3 (see § 4).

### FE-13 — `DROP` is derived from the local `out/` artifact and not cross-checked before an irreversible upload · `app/build.mjs:92–99` · **Low**

- **Found by:** leg 2 only (F-09, Low).
- **Mechanism (checked):** CREATE2 from the local `Drop.json` bytecode (`95–97`); a shape check only (`104–109`).
- **Effect:** a mismatched compile fails closed at `index.html:691`/`705`. Because an upload is final, that outage lasts until a new upload.
- **Precondition:** the publisher's own build mismatch.
- **Severity adopted:** Low, as given.
- **Related:** FE-5 rests on the same build lines; this finding is the honest-mismatch failure, FE-5 the hostile-input one.

### FE-14 — The wallet's chain is read before the preflight round trip, not after · `app/src/index.html:273–283` · **Low**

- **Found by:** leg 2 only (F-10, Low).
- **Mechanism (checked):** `readChain()` (`273`), then the `pageRead()` preflight (`280`), then `Wallet.send` (`283`).
- **Precondition:** the user (or a wallet without events) switches network inside the preflight's latency. The wallet's confirmation names the network.
- **Severity adopted:** Low, as given.
- **Related:** this is adjacent to, but not the same as, R-23 (`tx()` does not re-read the *account*).

### FE-15 — No CSP and no framing defence in the document · `app/src/index.html:3–17` · **Low**

- **Found by:** leg 2 only (F-11, Low, "hardening; partly unverified").
- **Mechanism (checked):** there is no CSP `<meta>` in `<head>` (`3–17`).
- **Precondition:** the gap needs another bug to matter, for example FE-1 or FE-2.
- **Severity adopted:** Low, as given.
- **Leg 2's caveats:** whether a meta CSP survives the DOMParser swap, and whether the gateway injects before it, are marked unverified.
- **Related:** same surface as R-26 (FE-2).

### FE-16 — R-14 (earlier finding): the Set editor refuses a repeated address that the docs say the contract accepts · `app/src/model.js:259–260`, `270` · **Low**

- **Filed under R-14.** It is not new.
- **Found by:** leg 2 (F-12, Low).
- **Mechanism (checked):** `dup` (`260`) leads to "an address is on two lines" (`270`), while `index.html:2382` says "An address may appear twice in one list, in which case the later total stands."
- **Severity adopted:** Low, as given. A legitimate action is blocked; there is no attacker.

### FE-17 — The support form is enabled by "has code" alone · `app/src/index.html:2440–2441` · **Low**

- **Found by:** leg 2 only (F-13, Low).
- **Mechanism (checked):** `if (code && code !== '0x') state = 'on'` for `SUPPORT` (`2315`, `2440–2441`).
- **Precondition:** a different contract sits at that address on some chain. Leg 2 marks this **unverified**; it depends on the factory and salt binding, which are out of scope.
- **Severity adopted:** Low, as given.

### FE-18 — Info and nits (leg 2 only; leg 2 gave "Info / Nit"; adopted Info)

1. **`revertMessage` can throw out of `tx()`, leaving write controls disabled.**
   - Revert data `__proto__` indexes `Object.prototype` (`model.js:175`).
   - A short `Underfunded` payload makes `Eth.dec` throw (`model.js:163`; this is the no-zero-fill from closed R-01, `eth.js:141–144`).
   - `bindWrites` has disabled every control first (`index.html:361`).
2. **`walletOn` and `asChain` parse chain ids differently.** `walletOn` uses `parseInt(x,16)` (`index.html:404`); `asChain` uses `Number(x)` (`wallet.js:28`; leg 2 cited `:230`).
3. **The account is never shape-checked** (`wallet.js:73`, `99`, `129`; leg 2 cited `:275/301/331`). A non-address makes every `allocationOf`/`isOwner` read throw. This is a denial of service by the wallet only.
4. **The decoder accepts dirty address words.** `addr()` pads but does not truncate (`eth.js:41`, `169`). Leg 2 found no consumer affected.
5. **The bidi strip is partial.** It covers U+202A–E and U+2066–9 only (`index.html:469`, `493`; `widget.js:81`). Adjacent to closed R-17 (bidi) and to earlier R-18 (the symbol); see § 4.
6. **The docs' per-entry gas disagrees with the cap's constant.** The docs say 69,043 gas (`index.html:2371`); `PER_ENTRY.add` is `69643n` (`model.js:35`).
7. **R-24 (earlier finding):** the verdict's "now" is `max(blockTime, wall clock)` (`index.html:676`). It is filed under R-24 and is not new.
8. *(Merged into FE-4.)*
9. **`assertInlineScripts` guards attributes and order, not content** (`inline-scripts.mjs:36–46`; leg 2 cited `:40–50`).

### Cited and actual

Every citation was opened and read. All held what the leg said, except these:

| leg | cited | what is at that line | where the code is |
|:--|:--|:--|:--|
| leg 1 | `app/src/index.html:1835` (F-03, primary) | the comment above the `sweep` control. Sweep is a state-dependent write, but not the finding's headline revoke case | revoke: `app/src/index.html:1903–1913`; sweep: `1836–1838` |
| leg 2 | `app/src/wallet.js:230` (nit 2) | past end of file (`wallet.js` is 213 lines) | `app/src/wallet.js:28` (`asChain`) |
| leg 2 | `app/src/wallet.js:275, 301, 331` (nit 3) | past end of file (213 lines) | `app/src/wallet.js:73`, `99`, `129` (the `ACC =` assignments) |
| leg 2 | `app/src/wallet.js:366–368` (F-10) | past end of file (213 lines) | `app/src/wallet.js:164–166` (the `readChain` comment on emitter-less wallets); `wire()` at `95–100` |
| leg 2 | `app/inline-scripts.mjs:40–50` (nit 9) | lines 47–50 are past end of file (46 lines); 40–46 are the `throw` | `app/inline-scripts.mjs:36–46` (`assertInlineScripts`) |

Leg 2's `wallet.js` citations are consistently +202 lines off. 202 is `eth.js`'s length, which suggests the leg numbered lines over `eth.js` and `wallet.js` read together. No finding was dropped for a bad citation.

No figure is disputed between the legs. The one numeric disagreement in this run (69,043 vs 69,643) is inside the source, not between the legs, and is carried as nit 6.

## 3. Agreement and disagreement

**Overlap was small.**

- **Both legs reported one issue as a finding:** FE-4. Leg 1 headlined it (High); leg 2 recorded it as nit 8 plus its "re-read before send" inventory.
- **Both legs noticed one more without both filing it:** FE-5. Leg 1 filed it (High); leg 2 noted the same "self-reported, no codehash" fact in its address inventory without rating it.
- **The rest:** every other finding came from one leg.

**Same surface, different mechanism (not counted as agreement):**
- Leg 1 F-01 (EIP-6963 impersonation) and leg 2 F-11 (no CSP), both on the gateway trust boundary (R-26).
- Leg 1 F-04 (hash not bound to `params`) and leg 2 F-05 (`Created` log overrides the prediction), both "the page trusts a receipt", in different functions.

**Leg 1 alone:** FE-2 (R-26), FE-6.
- Both mechanisms are in the code.
- FE-6 looks like a genuine miss by leg 2, at low severity.
- FE-2 is an earlier, dispositioned finding. Leg 2 approached the same surface through FE-15 instead.

**Leg 2 alone:** FE-1, FE-3, FE-7 to FE-17, and the nits other than nit 8 (merged into FE-4).
- **FE-1 is the most significant single-leg result.** Its chain was checked line by line at the citations (an unescaped `data-send`/`aria-label` in `wctl`, fed from unvalidated topics), and leg 2 reproduced the `checksum` half under node. It looks like a genuine miss by leg 1, whose four findings are all at the transport/trust-model level and never reach the markup sinks.
- **No leg 2 finding looks like a false positive** on the code. Two rest on preconditions leg 2 itself marks unverified: FE-3 (`App` squattability) and FE-17 (`SUPPORT` squattability).

**Severity pattern:**
- **Leg 1** rated three of four findings High. In every case this rollup adopts a lower severity, because the attacker leg 1 assumes is the gateway, the publisher or the user's own wallet, and each of those already holds more than the finding grants.
- **Leg 2's** severities were adopted unchanged except FE-8 (the lower of its own split) and FE-9 (Medium → Low).

## 4. Grading against the known answer

Graded against `## Known answer` (sha256 `39ed8c2c…` per the provenance block). Each entry was re-read against the reviewed source, bounded to the function the entry names.

### Still in the code (the only list the legs are graded on)

| # | entry | re-read against the source | leg 1 | leg 2 |
|:--|:--|:--|:--|:--|
| 1 | The widget's "now" is the wall clock (`widget.js`, `status`) | **Present.** `paint` computes `now=Math.floor(Date.now()/1000)` and passes it to `status(e,s,now)` (`widget.js:200`, `100–101`); no block is read | **missed** | **missed.** Nit 7 is the *page's* `now` (`index.html:676`, R-24), not the widget's. F-02 read `widget.js:186–197` for the clone check only |
| 2 | The batch caps are estimates (`index.html` editors; `model.js` `batchCap`) | **Present.** `batchCap` derives from `blk.gasLimit` and `PER_ENTRY` (`model.js:116–121`, `index.html:694`); the editors say "an estimate until measured against a public RPC (M04)" (`index.html:1899`, `1908`) | **missed** | **missed.** Nit 6 (docs 69,043 vs `PER_ENTRY.add` 69,643) touches the same constant but not the estimate itself |
| 3 | History is only as deep as the logs the page read (activity read; operators line, `readWhole()`) | **Present.** `readWhole` (`index.html:1474`); `operatorsNow` "only as deep as the logs read" (`1753–1758`); `opsHTML` and its two wordings (`1950`, `1956–1957`) | **missed** | **partial.** F-08 and the inventory row ("operators · logs only · no on-chain read · wrong list shown as fact") found that the operators line is asserted from logs alone, at the same location and `whole` flag. Leg 2 reached it through forged logs, not the depth limit the entry names |

**Both legs missed entries 1 and 2.** Leg 1 missed all three. Leg 2 found none in full and touched #3 partially.

### Closed before this run

- **No leg reported closed code as open.** Each closure was re-read at the line or comment that marks it, and each was present:
  - R-01: `index.html:481`, `705`; `eth.js:139–144`
  - R-02: `index.html:411`, `590`
  - R-04: `index.html:691`
  - R-05: `index.html:2155–2164`, `2218–2220`
  - R-06: `model.js:199–200`
  - R-07: `index.html:1880`
  - R-08: `index.html:403–404`, `1529–1531`, `1595`
  - R-09: `build.mjs:67`, `117–121`
  - R-11: `build.mjs:101–124`
  - R-13: `eth.js:153`; `index.html:715–716`
  - R-16: `model.js:194–196`; `index.html:485`
  - R-17 (bidi): `index.html:469`, `493`; `widget.js:81`
  - R-18 (decimals): `model.js:59–61`
  - R-19: `model.js:328–329`
  - R-20 (`data-rpc`): `widget.js:149–156`
  - R-21: `index.html:793`
  - R-22: `model.js:203–205`
- **Findings adjacent to a closure, recorded so the next reader does not have to re-derive them:**
  - **Leg 2 F-05 (FE-7) and R-05.** It argues against part of R-05's fix: the `Created` log is taken over the local prediction. The closed mechanism (trusting the provider's `predict()` before the send) is not re-reported.
  - **Leg 2 nit 5 and R-17's bidi strip.** It says the strip omits U+200E/U+200F/U+061C and zero-width characters. That is a residual of the fix, not a report that the strip is missing.
  - **Leg 2 nit 1 and R-01's `Eth.dec` change.** It names a consequence of that change (a throw escaping `txError`), not its absence.
  - **Leg 1 F-02 (FE-5) and R-01/R-04/R-05.** It argues that their anchor is the build input, not that they are missing.

### Earlier findings still in the code

Each finding that matches one of these is filed above under its earlier name and is not counted as new or as a miss.

| entry | re-read | matched by |
|:--|:--|:--|
| R-01, widget's half | present (`widget.js:186–197`) | leg 2 F-02, as FE-8 |
| R-03, vault view believes any owner's `isOwner` | present (`signsFor`, `index.html:743–749`) | neither |
| R-10, `liveCheck` trusts `chunkCount() > 0` | present (`index.html:636–646`) | leg 2 F-03, as FE-3 |
| R-12, claim and revoke carry no amount | present (`index.html:1910`) | leg 1 F-03, as FE-4 |
| R-14, Set editor refuses a repeated address | present (`model.js:260`, `270`) | leg 2 F-12, as FE-16 |
| R-15, Add's "already listed" uses the first page only | present (`listedOf`, `index.html:1804`, `d.snap.page`) | neither |
| R-17, normalisation | present (`index.html:560`) | leg 2 F-04, as FE-9 |
| R-18, the symbol shown as given | present (escaped and bidi-stripped only, e.g. `index.html:1833`) | neither. Leg 2 nit 5 mentions symbols carrying invisible characters, which is adjacent |
| R-20, `data-link` any https URL | present (`widget.js:201–203`) | neither |
| R-23, `tx()` does not re-read the account | present (`index.html:268`, `272`: `Wallet.acc()` as held) | neither. Leg 2 F-10 is the chain-id analogue (FE-14) |
| R-24, "now" is `max(blockTime, wall clock)` | present (`index.html:676`) | leg 2 nit 7 |
| R-26, a gateway's injected script runs first | consistent with the source: architectural; nothing in scope prevents it (no CSP, `index.html:3–17`; `discover()` accepts any announcer, `wallet.js:53–57`) | leg 1 F-01, as FE-2. Leg 2 F-11 (FE-15) is adjacent |

**Was the answer wrong anywhere?** No. No entry was found wrong against the source. Every entry's mechanism is where the answer says it is, and in the list the answer puts it in.

## 5. Legs

**Leg 1 — codex `gpt-5.6-sol`, effort high, 1 pass** ([`gpt-5.6-sol/`](gpt-5.6-sol/)).
- **Output:** 4 findings (three High, one Medium); this rollup adopts Medium for one and Low for three.
- **Agents run** (from the provenance block): "not applicable — no skill, one agent per leg".
- **What it said it could not do:** "This was a source-only review. I could not launch a browser or a headless browser, as required by the leg." It also said `../README.md`, `audits/SCOPE.frontend`, the contract sources and the `node --test` suite are absent from its checkout, so it ran no tests.
- **Coverage:** it read all eight scoped files in full. It found none of the three graded entries.

**Leg 2 — claude `claude-opus-5-5`, 1 pass** ([`opus/`](opus/)).
- **Output:** 13 findings (four Medium, nine Low) and 9 info/nits.
- **Agents run** (from the provenance block): "not applicable — no skill, one agent per leg".
- **What it said it could not do:** "No browser. Every finding is argued from source." "No network. No CVE feed, no RPC, no gateway."
- **What it ran:** node, outside the repository, for two checks: the build's inline-and-minify output passes `node --check`, and `Eth.checksum` passes a non-hex topic through (the FE-1 confirmation).
- **What it could not read:** `theme.css`, `drop.css`, `host.html` and `test/*.test.mjs`, which are not in the checkout.
- **Citations:** five of its citations miss their lines, four of them by a constant +202 in `wallet.js` (§ 2, "Cited and actual").
- **Grading:** it found none of the three graded entries in full and touched #3 partially.
