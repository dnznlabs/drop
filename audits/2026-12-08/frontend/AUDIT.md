# Audit — front-end pass, 2026-12-08

## 1. Provenance

```
audit date        2026-12-08
code commit       8dd1aaa29d616d16b9b4fb8757d43fa08110cc7e  (dirty: no — every scoped file read with git show)
scope             app/src/index.html
                  app/src/layout.html
                  app/src/model.js
                  app/src/eth.js
                  app/src/wallet.js
                  app/src/widget.js
                  app/build.mjs
                  app/inline-scripts.mjs
skill             none — web-security prompt, audits/prompts/frontend-leg.md
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 542s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 529s wall
tokens            leg 1 160,859 · leg 2 1575059
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show 180e38f:audits/2026-12-08/frontend/transcripts/leg-1-codex.log` and
                  `git show 180e38f:audits/2026-12-08/frontend/transcripts/leg-2-claude.jsonl`
agents run        not applicable — no skill, one agent per leg
known answer      sha256 a89b11c4504b13dc7ac30c40478598d5ace31b454344ba16b540904b3f426e0f (audits/KNOWN_ANSWER.frontend.md)
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
tree              /home/dnzn/.cache/forge-audit/blind/drop-frontend-8dd1aaa29d61 · commit 8f2ad25c84b8da7dfb54dd10fd7e5756ac65ad50 · written by the driver, not by a model
```

## 2. Findings

**Input read.** Both legs are non-empty. Leg 1 (`gpt-5.6-sol/full-report.md`) files **10** findings
(F-01 … F-10). Leg 2 (`opus/full-report.md`) files **22** (F-01 … F-22, two of them Info). That is
32 before deduplication. Neither leg's "surface accounting" / "surface notes" section is counted as
findings. Leg 2's F-19 holds two separate issues and is split here. After deduplication there are
**26 distinct findings**: 6 found by both legs, 4 by leg 1 only, 16 by leg 2 only.

The legs use different severity scales (each defines its own at the top of its report). Where they
disagree, the severity adopted here comes from the precondition (who can do it, what must already be
true, what it costs them), and that precondition is given in the entry.

**Figures.** In no case did the two legs give different numbers for the same quantity. Every figure
below that only one leg gives is credited to that leg.

### Cited and actual

I opened every primary citation in both reports, and most secondary ones, at the reviewed commit.
All of them hold what the leg says they hold, except these:

| leg | cited | what is at that line | where the code is |
|:--|:--|:--|:--|
| leg 1 | `app/src/widget.js:185` | a comment ("A codeless address answers `0x`…") | `app/src/widget.js:186` (`if(hex==='0x')throw …`) |
| leg 1 | "line 90" (F-05, given in a paragraph about `build.mjs`) | `app/build.mjs:90` is a comment inside `substitute` | `app/src/index.html:90` (`CFG.commit` interpolated into `innerHTML`) |
| leg 2 | `app/src/index.html:1914` (for `data-send="opoff-${o}"`) | the key `'opoff-' + o.toLowerCase()` passed to `wctl` | the attribute is rendered at `app/src/index.html:337-339` |

None of the three changes a finding. All three findings are kept.

---

### R-01 · High · Any contract is rendered as a Drop; nothing checks that it is one

`app/src/index.html:673-676` (`loadDrop`), `app/src/widget.js:182-193`; also `app/src/eth.js:139`.

- **Found by:** both. Leg 1 F-03, leg 2 F-01.
- **Severity:** both legs say High. **High adopted.**
- **Precondition:** anyone can do it. The attacker deploys one contract (gas only), and a victim
  opens `#/drops/<it>` on the real document, or the address is put in a widget's `data-drop`.
- **What it is.** `loadDrop` checks only that `eth_getCode` is not `0x`. It then trusts `snapshot`,
  `pendingOwner` and `allocationOf`. The widget checks only that the reply is not exactly `0x`.
  Neither checks factory provenance, clone runtime, or a derived CREATE2 address.
- **What it costs.** The official page shows the attacker's figures. Leg 2 shows the page's own
  strings (`model.js:99`, `:144`) leading the user to the `seed` button (`index.html:1792-1793`).
  That button is a plain ETH transfer to the fake contract, and its input is prefilled with 0.05
  (`:1756`).
- **Both legs** also note that `Eth.dec` zero-fills past the end of the data (`wordAt`,
  `eth.js:139`), so a reply that should fail to decode reads as zeros instead.

### R-02 · Medium · RPC and wallet strings reach `innerHTML` unescaped through `ext()` and `cp()`

`app/src/index.html:406-410` (`ext`) and `:565` (`cp`). Sinks include `:263`, `:1407` and `:1609`.

- **Found by:** both. Leg 1 F-04, leg 2 F-03.
- **Severity:** leg 1 says High, leg 2 says Medium. **Medium adopted.**
  - **Precondition:** the attacker controls one of the configured third-party public RPC endpoints
    (`:50`), or the wallet extension or its RPC.
  - That party can already make the page show false state. The wallet can also misdirect what is
    sent. So this is a real escalation to script execution in the origin, but the attacker is not
    "anyone, for gas", and leg 1's own text calls the precondition "substantial".
- **What it is.** `ext` interpolates `v` raw into `href`, `title` and `data-addr`. It also uses an
  unescaped `text` body when no name is known. `cp` does the same in `aria-label` and `data-copy`.
- **Where the strings come from:**
  - `transactionHash` from logs (`:1341` → `:1383` → `:1407`);
  - the hash returned by `Wallet.send` (`:283` → `:285` → `:263`);
  - `topicAddr` of unvalidated topics (`:967`), because `Eth.checksum` does not validate hex
    (`eth.js:183-186`);
  - `a[0]` accounts (`wallet.js:73`, `:99`, `:129` → `index.html:1609`).
- **Only leg 2** adds that a `--dev` bundle, if it were uploaded, would make this reachable from a
  link alone (`?rpc=`, `:169-175`).

### R-03 · Medium · A vault view is granted to anyone `isOwner(viewer)` answers 1 for, even on a genuine drop

`app/src/index.html:712-725`, `:1779-1781`, `:1790-1795`.

- **Found by:** leg 2 only (F-02).
- **Severity:** leg 2 says Medium; leg 1 gave none. **Medium adopted.**
- **Precondition:** anyone can set it up. The attacker creates a real drop through the factory and
  names as owner a contract whose `isOwner` returns true for every address. A visitor must then
  believe "you are a signer on …" and seed it.
- **What it costs.** The visitor's seed becomes surplus, and the owner can `sweep` it (`:1800`).

### R-04 · Medium · A codeless or wrong `CFG.factory` is treated as valid, so Create can send its seed to it

`app/src/index.html:660`, `:2117`, `:2165`; `app/src/eth.js:139`; `app/build.mjs:67`, `:80`.

- **Found by:** leg 1 only (F-02).
- **Leg 2 shares two parts of the mechanism** without filing this outcome:
  - the zero-filling decoder (its F-01);
  - the last-wins overwrite of a named deployment in `build.mjs` (its F-10, R-09 here).
- **Severity:** leg 1 says High. **Medium adopted.**
  - **Precondition:** the release was built with a wrong `CFG.factory`, through a bad `--set`, a
    broadcast mix-up, or another release error. Leg 1 names these itself. No outside attacker can
    bring it about.
  - Leg 1's own scale puts failures that need "additional setup" at Medium.
  - The outcome is broad: every create with a seed on that build is affected. But it depends on an
    operator mistake.
- **What it is.** Nothing calls `eth_getCode` on the factory or checks its identity. Against an EOA,
  `predict()` returns `0x`, which decodes to the zero address. The preflight `eth_call` to an EOA
  succeeds. `create(...)` with `value` is then sent to the wrong address, and the receipt has
  status 1.

### R-05 · Medium · The predicted and featured drop addresses come from `factory.predict()` and are never derived locally

`app/src/index.html:2115-2122`, `:2171-2173`, `:660-663`.

- **Found by:** both. Leg 1 F-06, leg 2 F-06.
- **Severity:** both legs say Medium. **Medium adopted.**
- **Precondition:** a hostile or compromised read endpoint, or a wrong factory (R-04).
- **What it costs.**
  - The create screen shows an address the RPC chose.
  - After a landed create, the page navigates to the cached `D.predicted` (`:2171`) without checking
    the receipt.
  - The page's own docs invite users to write that address into other contracts in advance
    (`:2314`).

### R-06 · Medium · The paste editor accepts a mixed-case address whose EIP-55 checksum fails, and rewrites it

`app/src/model.js:204-205`, `:239-240`. Compare `app/src/index.html:466-468` and `:550`.

- **Found by:** leg 2 only (F-05).
- **Severity:** leg 2 says Medium; leg 1 gave none. **Medium adopted.**
- **Precondition:** the owner pastes a checksummed address with one character wrong. No attacker is
  needed.
- **What it costs.** The page allocates funds to an address nobody holds. The owner can recover them
  by `revoke`, unless the drop is frozen or renounced. Every single-address field on the page
  enforces the checksum; the editor that allocates funds does not.

### R-07 · Medium · A batch pressed within 400 ms of an edit sends the previous parse

`app/src/index.html:1834-1837`, `:1856`, `:1872`, `:2040-2043`, `:351-352`.

- **Found by:** leg 2 only (F-08).
- **Severity:** leg 2 says Medium; leg 1 gave none. **Medium adopted.**
- **Precondition:** the owner edits the textarea and presses Add/Set/Revoke before the 400 ms
  debounce repaints.
- **What it costs.** The `batches` closure built at the last render sends rows that differ from the
  text on screen. The wallet shows only calldata.

### R-08 · Medium · "Load older" and "mine" read logs through the wallet without checking its chain

`app/src/index.html:1496`, `:1507`, `:1561-1565`. The `S.mineBlocks` floor is used at `:1124`.

- **Found by:** leg 2 only (F-04).
- **Severity:** leg 2 says Medium; leg 1 gave none. **Medium adopted.**
- **Precondition:** no attacker. A visitor whose wallet is on another chain presses "load older".
  The page states that reading works in this state (`:2457`).
- **What it costs.**
  - Another chain's history, or none, is stamped `whole: true` (`:1507`).
  - The page can then state "This drop has no operators." (`:1917`) when an operator set more than
    24 hours earlier was never read.
  - `minedrops` records the other chain's block number as this drop's history floor.

### R-09 · Medium · Build: an address and a creation block from two different broadcast scripts can be paired silently

`app/build.mjs:57-71`, `:85-88`.

- **Found by:** leg 2 only (F-10). Leg 1 names the same last-wins overwrite at `build.mjs:67` as a
  way R-04 can happen, but files no pairing finding.
- **Severity:** leg 2 says Medium; leg 1 gave none. **Medium adopted.**
- **Precondition:** the operator's `broadcast/` directory has two scripts that create the same
  contract name on one chain, and the later one's log cannot be paired with its block. No attacker
  is needed.
- **What it costs.** The bundle ships address B with block A, and no message. If block A is too late,
  "mine" misses drops and history reads start too late while still reporting themselves whole.

### R-10 · Medium (conditional) · `liveCheck` treats any `chunkCount() > 0` at `CFG.app` on another chain as this app, live

`app/src/index.html:611-621`.

- **Found by:** leg 2 only (F-11). Leg 1's surface accounting says `CFG.app` has "no identity check"
  but files no finding.
- **Severity:** leg 2 says Medium (conditional). **Medium (conditional) adopted.**
- **Precondition:** a third party can reproduce `App`'s address on a listed chain where Drop is not
  deployed. Leg 2 marks this **unverified**: the deploy path is out of scope.
- **What it costs.** If the condition holds, the page's network menu links users to an attacker's
  document on the same origin, which shares `localStorage` with the real page (`model.js:480-481`).
  If the condition does not hold, there is no finding.

### R-11 · Low · Build substitutions are spliced raw into JavaScript and markup; the inline-script guard checks only attributes on opening tags

`app/build.mjs:76-81`, `:85-87`; `app/src/index.html:34`, `:90`, `:2276`; `app/inline-scripts.mjs:36`.

- **Found by:** both. Leg 1 F-05; leg 2 F-15, plus F-21 (Info) for the guard.
  - Leg 1 tested the guard bypass with a Node probe: a value that closes one bare script, inserts a
    handler element, and reopens a bare script passes the guard.
  - Leg 2 describes the guard's limit without a substituted payload. It says no such content is
    present today.
- **Severity:** leg 1 says High; leg 2 says Low for the substitution and Info for the guard.
  **Low adopted.**
  - **Precondition:** control over the release's build inputs: `--set` arguments, broadcast JSON, or
    release metadata. That is the operator or their build environment.
  - A party in that position can already ship any document, so escaping does not change who can
    attack.
  - Leg 1's point about upload finality makes a mistake costlier. It does not change who can make
    the mistake.
- **What it is.** No values are validated (no checks on chain ID, address, hex, or commit), and none
  are encoded for their context. Leg 2 adds that `--set CHAIN_ID` can disagree with `--chain` while
  `build.json` records the latter (`:162`).

### R-12 · Low · Claim and revoke carry no amount, so a stale page can send a claim or revoke for a different amount than it shows

`app/src/index.html:856`, `:879`, `:1870`; `app/src/model.js:295`.

- **Found by:** leg 1 only (F-07). Leg 2 considered this and dismissed it: "`claim` and `claimFor`
  carry no values" (surface notes).
- **Severity:** leg 1 says Medium. **Low adopted.**
  - **Precondition:** the owner, an operator, or the recipient changes the allocation between the
    page's read and the click.
  - The party who can cause the gap can already change the outcome directly. Nobody receives less
    than the contract would have paid them anyway.
  - What breaks is the match between what the page displayed and what was sent. Leg 1's own scale
    puts this kind of correctness failure, with no demonstrated loss path, at Low.

### R-13 · Low · `Eth.dec` trusts array lengths from return data; `decimals()` is not range-checked

`app/src/eth.js:145-146`; `app/src/index.html:685`; `app/src/model.js:59`.

- **Found by:** leg 2 only (F-07).
- **Severity:** leg 2 says Medium. **Low adopted.**
  - **Precondition:** anyone deploys a contract with a huge length word and gets a victim to open it
    (R-01).
  - The outcome is a frozen tab. It comes back while the address stays in `drop.recent.<chain>`
    (`:593`, `:1601`) and is cleared by clearing storage.
  - Leg 2's own scale puts "a denial of service the attacker gains little from" at Low. Its
    upload-finality step-up is stated for the page vouching for something false, not for DoS.
- **The widget's decoder** already bounds lengths (`widget.js:114-122`). Leg 2 gives 5·10⁷ as the
  example length.

### R-14 · Low · The Set editor refuses a repeated address that the documented contract rule accepts

`app/src/model.js:242`, `:252`; the page's docs at `app/src/index.html:2333` ("the later total stands").

- **Found by:** both. Leg 1 F-08; leg 2 F-19 (first part).
- **Severity:** both legs say Low. **Low adopted.**
- **Precondition:** any owner pastes the same address twice. The UI blocks a transaction the contract
  accepts. No funds are at risk.

### R-15 · Low · Add checks "already listed" only against the first 50 snapshot rows

`app/src/index.html:1766-1768`, `:1821`.

- **Found by:** leg 1 only (F-09).
- **Severity:** leg 1 says Low. **Low adopted.**
- **Precondition:** an owner of a drop with more than 50 rows pastes an address that is past row 50.
- **What it costs.** The editor shows the row as valid, and the preflight then refuses with
  `AlreadyListed`. The comment at `:1766-1767` defers this case to the contract.

### R-16 · Low · Salt numbers lose precision above 2⁵³ and are not bounded to 96 bits

`app/src/index.html:2087`, `:2097`; `app/src/model.js:189`.

- **Found by:** leg 1 only (F-10). Leg 1 confirmed it with a Node probe.
- **Severity:** leg 1 says Low. **Low adopted.**
- **Precondition:** the creator types a salt number above 2⁵³ or above 2⁹⁶ - 1. No attacker is
  needed.
- **What it costs.**
  - Adjacent numbers map to the same salt.
  - At 2⁹⁶ the salt has 65 hex digits instead of a `bytes32`.

### R-17 · Low · Reverse names are shown without bidi stripping, and names are resolved without normalisation

`app/src/index.html:530`, `:485-489`, `:536`.

- **Found by:** leg 2 only (F-09).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** the attacker registers an unnormalised name, and the victim trusts the displayed
  name or pastes a string the attacker supplied. Leg 2 marks the registrar side **unverified**.
- **What it is.** `nameSweep` sets `textContent` raw, so it skips the bidi strip in `esc` (`:464`).
  `namehash` lowercases only.

### R-18 · Low · Unknown token decimals default to 18; the token's symbol is shown with no address beside it

`app/src/index.html:683-687`; `app/src/model.js:56-63`.

- **Found by:** leg 2 only (F-12).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:**
  - for the decimals: a transient RPC failure on `decimals()`, such as a rate limit;
  - for the symbol: a token whose deployer chose a misleading symbol.
- **What it costs.** Figures and pasted amounts are scaled wrongly. The widget prints the raw integer
  in this case instead (`widget.js:85-91`).

### R-19 · Low · `Model.chunk(rows, 0)` loops forever, and the cap comes from the RPC's `gasLimit`

`app/src/model.js:309-313`, `:113-118`.

- **Found by:** leg 2 only (F-13). Leg 1 noticed the same thing in its surface accounting but did not
  file it.
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** a hostile or broken read endpoint answers with a gas limit small enough that
  `batchCap` returns 0. Leg 2 gives the bound as "up to 132,000". The tab then hangs on the first
  paste.

### R-20 · Low · Widget: `data-rpc` is believed about its chain, and `data-link` may be any https URL

`app/src/widget.js:149-153`, `:197-199`.

- **Found by:** leg 2 only (F-14).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** a host lets users post `data-*` attributes in HTML. The widget's own comment
  anticipates this (`:176-177`).
- **What it costs.** The card renders invented figures, labelled as a chain, from an endpoint that
  never checks `eth_chainId`. Its link can point at any https site.

### R-21 · Low · Claim age and revoked amount come from the first matching log, not the latest

`app/src/index.html:762`, `:769`.

- **Found by:** leg 2 only (F-16).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** an entry was revoked, set again, and revoked again, or claimed twice. The page
  shows the oldest log's figure.

### R-22 · Low · The paste splitter reads `1,000` as `1` and ignores the rest of the line

`app/src/model.js:202`, `:237`.

- **Found by:** leg 2 only (F-17).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** the owner pastes amounts with thousands separators. The parsed figure is shown
  per row, so the error is visible but not flagged.

### R-23 · Low · `tx()` re-reads the chain before a send but not the account

`app/src/index.html:268-273`.

- **Found by:** leg 2 only (F-18).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** a wallet that emits no `accountsChanged` and whose active account changed, or a
  wallet that ignores `from`.

### R-24 · Low · The page's "now" is `max(blockTime, wall clock)`

`app/src/index.html:651`, used by `model.js:93-95`.

- **Found by:** leg 2 only (F-19, second part).
- **Severity:** leg 2 says Low. **Low adopted.**
- **Precondition:** the visitor's clock runs ahead of the chain.
- **What it costs.** A strict entry that is still claimable reads "expired", and the Claim button is
  hidden. This is the page's analogue of known-answer entry 1; see § 4.

### R-25 · Low (unverified) · Pasted amounts are not bounded to `uint128`

`app/src/model.js:178-186`; `Entry.allocated` is `uint128` (`:19`).

- **Found by:** leg 2 only (F-20).
- **Severity:** leg 2 says Low (unverified). **Low adopted.**
- **What depends on the contract.** Leg 2 says the effect depends on whether the contract truncates
  or reverts, and it could not see the contract. If it reverts, the preflight catches the amount.

### R-26 · Info · Code the gateway injects runs before the page and can take over every wallet interaction

The document as a whole; leg 1 cites `app/src/index.html:10` as the first script.

- **Found by:** both. Leg 1 F-01, leg 2 F-22.
- **Severity:** leg 1 says High; leg 2 says Info. **Info adopted.**
  - **Precondition:** the party that serves the document's bytes alters them, at no cost to itself.
  - Both legs agree that nothing inside the document can close this. Leg 1: "this cannot be fixed by
    a patch inside the served document". Leg 2: "a limit of the hosting model".
  - So this is a trust assumption of the delivery design, not a defect in the reviewed code.
- **The delivery-design point remains open.** Leg 1's fix requirement (an authenticating loader
  outside the gateway) is a design question for whoever owns hosting. This is carried as Info so
  that the question is not lost.

## 3. Agreement and disagreement

**Overlap.** Of 26 distinct findings, both legs found 6: R-01, R-02, R-05, R-11, R-14, R-26. Leg 1
alone found 4: R-04, R-12, R-15, R-16. Leg 2 alone found 16. Leg 1 found 10 of the 26, leg 2 found
22, and 6 are shared.

**Where both legs found the same issue, they agree on mechanism and disagree on severity:**

- On R-01, R-05 and R-14 they gave the same severity.
- On R-02, R-11 and R-26, leg 1 rated one or two steps higher. Leg 1's scale ranks by outcome
  (code execution, an immutable artifact). Leg 2's scale, and this document, rank by who can
  trigger it.

**Leg 1's single-leg findings:**

- R-15 and R-16 are concrete, checkable, and look like genuine misses by leg 2. Leg 1 confirmed R-16
  with a probe.
- R-04's mechanism parts appear in leg 2 (the zero-filling decoder, the last-wins build overwrite),
  but leg 2 never connected them to sending the seed to a codeless factory. That is a genuine miss of
  the outcome.
- R-12 is a real disagreement. Leg 2 looked at the same calls and judged that amount-less calls are
  not a defect. This document keeps the finding at Low. It does not treat it as a false positive,
  because the gap between what the page displays and what it sends is real.

**Leg 2's single-leg findings:**

- They cite lines that check out (§ 2). Most are narrow-precondition or correctness items that
  leg 1's surface accounting did not reach.
- Leg 1's surface accounting did reach two of them without filing: R-19 (the zero cap) and R-10
  (`CFG.app` identity). Those count as observed by leg 1 but not reported.
- R-10 and R-25 depend on things leg 2 itself marked unverified: the deploy path and contract
  truncation. They should be confirmed before anyone relies on them. Nothing in the reports marks
  any other leg-2 finding as a likely false positive.

Leg 2 filed roughly twice as many findings. The 6-finding overlap is the measured independence of
this pass.

## 4. Grading against the known answer

The provenance `known answer` field names a file hash, so this pass is graded. Each entry was
re-read against the source.

**Entry 1 — The widget's "now" is the wall clock** (`app/src/widget.js`, `status`).

- **Re-read.** The mechanism is present. The comment above `status` (`widget.js:98-99`) reads
  "'Now' is the wall clock: the widget reads no block". `paint` passes `Math.floor(Date.now()/1000)`
  (`:196`).
- **The entry's stated direction is wrong.** Where the chain's clock is *behind* the wall clock, the
  wall clock passes the deadline first, so the widget reads **closed** while the chain still accepts
  claims. A drop already past its chain deadline reads **claimable** where the chain is *ahead*. The
  entry's parenthetical "(and the reverse …)" covers both cases, so the mechanism stands. Graded on
  the mechanism.
- **Leg 1:** not found.
- **Leg 2:** not found at this location. Leg 2's R-24 (its F-19) reports the same wall-clock
  mechanism in the page's `now()` (`index.html:651`). That is a different function on a different
  surface. It is recorded here and not credited as this entry.

**Entry 2 — The batch caps are estimates** (`index.html` add/set/revoke editors; `model.js`,
`batchCap`).

- **Re-read.** The mechanism is present. The page labels the cap "an estimate until measured…"
  (`index.html:1829`, `:1860`, `:1869`), and `batchCap` derives it from the gas limit and a
  per-entry constant (`model.js:113-118`).
- **Leg 1:** not found.
- **Leg 2:** not found. Leg 2's R-19 (`chunk` with a zero cap) concerns `batchCap`, but its
  mechanism is a hostile gas limit causing a hang. It is not the estimate, and not the batch that
  stops at the first refused transaction. Leg 1 noted the zero cap only in its surface accounting.

**Entry 3 — History is only as deep as the logs the page read** (`index.html`, activity read and
operators line).

- **Re-read.** The mechanism is present:
  - the first read is the last 24 hours for everyone (`index.html:1010`, `:1129`);
  - `readWhole()` (`:1442`) gates the operators line's qualifier (`:846`) and "This drop has no
    operators." (`:1917`).
- **Leg 1:** not found.
- **Leg 2:** not found. Leg 2's R-08 (its F-04) works on the same `whole` bookkeeping and the same
  24-hour first read. Its defect, though, is a wrong-chain read falsely stamped `whole: true`, not
  the partial history the page admits. That is a new finding, not this entry.

**Result. Both legs missed all three entries.** Leg 2 came closest on entries 1 and 3, finding the
same mechanism or bookkeeping in a neighbouring function. Neither leg reported any of the three
entries as the known answer states it.

All three entries are limitations the page or its docs already admit. The reports do not say whether
either leg saw them and set them aside as disclosed, so this document does not assume it.

**The other two lists.** `Closed before this run` and `Earlier findings still in the code` are both
empty. No leg reported closed code, and no finding is filed under an earlier name.

## 5. Legs

**Leg 1:** codex, `gpt-5.6-sol`, effort high, 1 pass.
[`gpt-5.6-sol/`](gpt-5.6-sol/full-report.md)

- **What it did.**
  - Read all eight scoped files.
  - Ran `node --check` on the six JS/MJS files.
  - Ran three non-writing Node probes, which back R-01/R-04 (the short-data decode), R-11 (the guard
    bypass) and R-16 (salt precision).
- **Output:** 10 findings.
- **What it says it could not do:** "the referenced `../README.md`, the `test/` suite, `theme.css`,
  `drop.css`, and `host.html` are absent. Therefore I could not read the README's unrehearsed-run
  notes, run the project tests, or run `app/build.mjs` end to end."
- **Agents run**, quoted from provenance: `not applicable — no skill, one agent per leg`. There is
  no sub-agent fan-out to be short of.

**Leg 2:** claude, `claude-opus-5-5`, 1 pass. [`opus/`](opus/full-report.md)

- **What it did.** Read all eight scoped files in full.
- **Output:** 22 findings, two of them Info.
- **What it says it could not do**, stated first in its report:
  - "No browser was run";
  - "`audits/SCOPE.frontend` does not exist in this checkout. The file list came from the prompt
    itself";
  - "No test suite was run, and none was written";
  - "No Solidity was available". It marks the contract-dependent claims in R-10, R-17 and R-25
    **unverified**.
- **Agents run**, quoted from provenance: `not applicable — no skill, one agent per leg`.

Neither leg ran a browser. Every finding above comes from reading source plus leg 1's Node probes.
None has been demonstrated in a running page.
