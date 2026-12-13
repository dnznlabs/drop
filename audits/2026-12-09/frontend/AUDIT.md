# Front-end audit — 2026-12-09

This rollup reconciles two leg reports:

- **Leg 1:** codex, `gpt-5.6-sol`, in [`gpt-5.6-sol/`](gpt-5.6-sol/).
- **Leg 2:** claude, `claude-opus-5-5`, in [`opus/`](opus/).

It is a synthesis of those two reports, not a third audit. The source was read only to check a
leg's citation or to re-read a known-answer entry.

## 1. Provenance

Reproduced verbatim from the runner's provenance file:

```
audit date        2026-12-09
code commit       09a654cfdb0683a69d58890b8376cd3324374a52  (dirty: no — every scoped file read with git show)
scope             app/src/index.html
                  app/src/layout.html
                  app/src/model.js
                  app/src/eth.js
                  app/src/wallet.js
                  app/src/widget.js
                  app/build.mjs
                  app/inline-scripts.mjs
skill             none — web-security prompt, audits/prompts/frontend-leg.md
leg 1             codex codex-cli 0.174.0 · requested gpt-5.6-sol → observed gpt-5.6-sol · effort high · 1 pass · 389s wall
leg 2             claude 2.1.339 (Claude Code) · requested opus → observed claude-opus-5-5 · 1 pass · 549s wall
tokens            leg 1 155,784 · leg 2 2086708
transcripts       kept in history only, out of the tree since 2026-12-13 — read them with
                  `git show a8fd6c5:audits/2026-12-09/frontend/transcripts/leg-1-codex.log` and
                  `git show a8fd6c5:audits/2026-12-09/frontend/transcripts/leg-2-claude.jsonl`
agents run        not applicable — no skill, one agent per leg
known answer      sha256 39ed8c2c167c977ce0728abe3feb431995ae5b682e48f097fe67dfced1b1daba (audits/KNOWN_ANSWER.frontend.md)
sandbox           bubblewrap 0.13.1 · the legs saw this tree and nothing else of the machine
tree              /home/dnzn/.cache/forge-audit/blind/drop-frontend-09a654cfdb06 · commit 396a268b999f647172c813e3da6022c0ba277aaf · written by the driver, not by a model
```

Both leg directories are non-empty and each holds a non-empty `full-report.md`:
`gpt-5.6-sol/full-report.md` (23,870 bytes) and `opus/full-report.md` (38,850 bytes).

**Read before deduplication:**

- **Leg 1 (codex):** 10 findings, FE-01 to FE-10.
- **Leg 2 (claude):** 13 findings, F-1 to F-13, plus 8 nits, so 21 items.

After deduplication, 4 issues were found by both legs, 6 by leg 1 alone, and 9 by leg 2 alone. The
8 nits are carried separately.

## 2. Findings

Severity is stated with its precondition. Two notes apply to every entry:

- Where an entry matches `## Earlier findings still in the code` of the known answer, it is filed
  under that earlier name (R-numbers are `audits/2026-12-08/frontend/AUDIT.md`'s) and is not new.
  That earlier `AUDIT.md` is not in this tree, so this document could not re-read its wording.
- The two legs use different severity scales. Each leg's label is quoted on its own scale.

No figure is used to set a severity here. Where the two legs report the same issue, they do not
give two different numbers for one quantity. Every figure below is attributed to the leg that gave
it.

### 2.1 R-26 (earlier finding) — A script the gateway injects runs first and owns the page

- **Where:** the whole document. Provider discovery is at `app/src/wallet.js:52–66`, and the send
  sink is at `app/src/wallet.js:174`.
- **Found by:** both legs. Leg 1 filed it as FE-01; leg 2 filed it as F-13.
- **Severities:**
  - Leg 1: **Critical**.
  - Leg 2: **Info**. It qualifies this as "impact Critical, precondition gateway compromise; not
    fixable in the page".
- **Adopted: Critical.**
  - **Who:** the gateway operator, or whoever compromises the gateway or the serving path.
  - **What must be true:** the victim opens that gateway's copy and approves a wallet prompt.
  - **What it costs the attacker:** nothing on-chain.
  - **Why Critical:** given the precondition, both legs agree the outcome is total. The attacker
    controls everything the page renders and asks the wallet to sign. Leg 2's "Info" records that
    the page cannot fix this. It does not dispute the impact, and leg 2 itself states the impact as
    Critical.
- **What it is:** code that runs earlier in the same realm can do all of the following before the
  page's own scripts run:
  - replace `fetch` or other globals
  - announce a counterfeit EIP-6963 provider
  - wrap the real provider
  - rewrite the DOM

  No check made from inside the document can detect it (leg 1, FE-01; leg 2, F-13).
- **What leg 2 adds:**
  - one origin serves every chain and every past upload (`app/src/model.js:499–506`), so an
    injection affects that whole origin
  - only the widget carries an `integrity` attribute (`app/src/index.html:2299`, `:2318`)
- **Disposition:** per `SECURITY.md` § Front end, this finding is dispositioned and the code is not
  changed. It is carried here, not re-filed.

### 2.2 R-01, the widget's half (earlier finding) — The widget paints any contract that answers `snapshot` as a drop

- **Where:** `app/src/widget.js:175–198`, `render`. It shape-checks `data-drop` and then calls
  `snapshot(0,0)`. It never calls `eth_getCode` and never compares against the clone bytes.
- **Found by:** both legs. Leg 1 filed it as FE-04; leg 2 filed it as F-1.
- **Severities:** both legs said **Medium**. **Adopted: Medium.**
  - **Who:** anyone.
  - **What it costs them:** one contract deployment, whose `snapshot(uint256,uint256)` returns a
    well-formed struct.
  - **What must be true:** a host mounts the widget on that address, or the victim opens a link.
  - **Effect:** nothing is signed through the widget, so no funds move. Invented names and figures
    are displayed as if they were real.
- **What leg 2 adds:** the dapp's own docs route turns this into a first-party display.
  1. `#/docs#widget/<any address>` is parsed by `docArg` (`app/src/index.html:2523`) and stored in
     `WDROP` (`:2546`).
  2. `widgetDocs` mounts two live widgets on that address (`:2295`, `:2302`, `:2305`), through
     `DropWidget.mount` (`:2430`).
  3. It also prints a copy-paste snippet that pins the build's SRI hash beside the attacker's
     address (`:2299–2300`).

  This runs on the first-party origin, under a "live · the drop at 0x…" caption. Leg 1 did not
  name the docs route.
- **Disposition:** the mechanism is the widget's missing clone check, so this is filed under R-01's
  widget half. This document cannot tell whether the earlier disposition considered the docs-route
  vector, because the earlier `AUDIT.md` is not in this tree. That question is left to triage.

### 2.3 The page's identity checks and preflight are answered by the same endpoint they guard; the wallet sends without a second source

- **Where:**
  - `app/src/index.html:703–706`, `loadDrop`: `eth_getCode` and `snapshot` both go through
    `pageRead()`.
  - `:280`: the preflight goes through `pageRead()`.
  - `:283`: the send goes through `Wallet.send`.
  - `:1833–1836`: the seed control.
- **Found by:** both legs. Leg 1 filed it as FE-02; leg 2 filed it as F-8.
- **Severities:**
  - Leg 1: **High**.
  - Leg 2: **Low**.
- **Adopted: Low.**
  - **Who:** the operator of the configured public RPC, or whoever compromises it. Both legs name
    this precondition.
  - **What must be true:**
    1. The victim follows a link to an attacker's address.
    2. The page, fed by the lying endpoint, tells the victim they own that drop.
    3. The victim then chooses to seed a drop they did not create.
  - **What it costs the attacker:** nothing on-chain.
  - **Loss:** at most the amount the victim types.
  - **Why not High:** leg 1's High rests on the endpoint precondition. It does not weigh the
    victim's funding step, which leg 1 itself lists as required. That step is an unlikely action
    taken on a stranger's address.
- **What it is:** `isClone` (`:481`) checks a wrong address. It does not check a lying endpoint,
  because three answers all come from one host:
  - the code
  - the snapshot, which carries the owner compared at `:752`
  - the preflight

  The wallet's provider is an independent source the page already holds. It is asked only for the
  chain (`:273`), never for the target's code.

### 2.4 The factory's identity is its own answer to `implementation()`

- **Where:** `app/src/index.html:684–691`, `load()`, and `app/build.mjs:92–99` (deriving `DROP`).
  The address shape checks are at `app/build.mjs:104–108`.
- **Found by:** both legs. Leg 1 filed it as FE-03; leg 2 filed it as F-4.
- **Severities:**
  - Leg 1: **High**.
  - Leg 2: **Low**.
- **Adopted: Low.**
  - **Who:** whoever controls the build inputs: the `--set DROPFACTORY=` argument, the broadcast
    logs read at build time, or the build machine. This is a privileged party.
  - **Honest variants (leg 2):** a stale or mock `DropFactory` broadcast, or a typo. These send
    creates to the wrong factory but do not hand seeds to an attacker.
  - **Hostile variant:** it requires that privileged position.
  - **Why not High:** the cost is real and lasts for the life of the upload. But the precondition
    is control of the build, not anything a visitor or outsider can do.
- **What it is:** `load()` accepts `CFG.factory` when it has any code and its `implementation()`
  returns `CFG.impl`. No codehash is compared.
- **What leg 2 adds:** when `DROP` is not `--set`, `CFG.impl` is computed as a CREATE2 address from
  `CFG.factory` itself (`app/build.mjs:97`). The comparison then proves nothing about the factory.
- **Both legs agree on the consequence:** the seed for every `create` goes to that address
  (`app/src/index.html:2217–2219`). The R-05 predict cross-check is derived from the same
  `CFG.factory`, so it agrees with a wrong factory.

### 2.5 FE-05 — The support form treats "some code exists" as the named beneficiary contract

- **Where:** `app/src/index.html:2441–2451`, `giveLoad`. The value is sent at `:2463`.
- **Found by:** leg 1 only.
- **Severity: leg 1 said Medium. Adopted: Medium.**
  - **Who:** anyone who can place foreign payable code at the hard-coded `SUPPORT` address on a
    chain this document is built for. Leg 1 calls this "substantially harder on an established
    public chain".
  - **What must be true:** a user chooses to send support.
  - **Loss:** the amount the user sends.
- **What it is:** `S.give = 'on'` follows from `code !== '0x'` alone. The form then sends a plain
  value transfer to `SUPPORT` (`:2463`) under copy that names DNZN's distribution.

### 2.6 FE-06 — Out-of-order widget reads can repaint stale data over a newer mount

- **Where:** `app/src/widget.js:175–198`. `render` starts an untagged promise chain that ends in
  `paint(el, addr, …)`. There is no generation token and no check that the attributes are still
  current.
- **Found by:** leg 1 only.
- **Severity: leg 1 said Medium. Adopted: Medium.**
  - **Who:** a slow or malicious RPC that controls the order of its responses, at no cost.
  - **What must be true:** a host mounts or refreshes the same element twice, or changes its
    attributes, while the first read is pending.
  - **Effect:** the element can end up showing the older address's data. No transaction is sent.

### 2.7 R-14 (earlier finding) — The Set editor refuses a repeated address the docs say the contract accepts

- **Where:** `app/src/model.js:250–270`. `pasted` marks the second occurrence `dup` (`:260`), and
  `verdictOfPaste` refuses the paste (`:270`). The docs at `app/src/index.html:2387` say "An address
  may appear twice in one list, in which case the later total stands."
- **Found by:** leg 1 only, as FE-07.
- **Severity: leg 1 said Low. Adopted: Low.**
  - **Who:** any owner.
  - **What must be true:** nothing beyond pasting a repeated address.
  - **Effect:** a valid contract call cannot be composed in the page. No loss.
- **Disposition:** carried, not new.

### 2.8 R-15 (earlier finding) — Add checks "already listed" against the first page of 50 rows only

- **Where:** `app/src/index.html:1807–1809`, `listedOf`, built from `d.snap.page`. `PAGE = 50` is at
  `:671`. `addState` uses it at `:1862`.
- **Found by:** leg 1 only, as FE-08.
- **Severity: leg 1 said Low. Adopted: Low.**
  - **Who:** an owner of a drop with more than 50 rows.
  - **What must be true:** the owner pastes an address that is already listed at row 51 or later.
  - **Effect:** the page marks the row valid. The page-endpoint preflight then refuses it. No loss.
- **Disposition:** carried, not new.

### 2.9 R-23 (earlier finding) — `tx()` does not re-read the account before sending

- **Where:**
  - `app/src/index.html:265–284`: `from` comes from cached `Wallet.acc()` (`:272`). Only the chain
    is re-read (`:273`).
  - `app/src/wallet.js:73`, `:99`: where the cache is set.
- **Found by:** leg 1 only, as FE-09.
- **Severity: leg 1 said Low. Adopted: Low.**
  - **Who:** a wallet or provider that switches accounts without emitting `accountsChanged`, or
    emits it late, and that ignores a stale `from`.
  - **What must be true:** the user still approves the transaction.
  - **Effect:** most owner actions revert. A claim can run for a different row than the one the
    page described.
- **Disposition:** carried, not new.

### 2.10 FE-10 — `--set CHAIN_ID` can disagree with the chain used for discovery and for `build.json`

- **Where:**
  - `app/build.mjs:79–86`: `values.CHAIN_ID` starts as `chain`, and the generic `--set` loop
    overwrites it without touching `chain`.
  - `app/build.mjs:201`: `build.json` records `chain`.
- **Found by:** leg 1 only.
- **Severity: leg 1 said Low. Adopted: Low.**
  - **Who:** the build operator, by mistake or on purpose.
  - **What must be true:** one extra `--set` argument.
  - **Effect:** a final upload can read and gate one chain while its addresses came from another,
    and `build.json` tells the upload tooling the first chain.

### 2.11 F-2 — Create accepts the zero address as owner, and a token address with no code (UNVERIFIED: depends on `Drop.init`)

- **Where:** `app/src/index.html:2136–2137`. The owner gets only `isAddr` and `checksumOk`. Compare
  the transfer path, which refuses the zero address at `:1989` and `:1996`. The token gets only a
  shape check (`:2134–2135`), and `probeToken` (`:2121–2127`) describes a codeless address as an
  ERC-20. The send is at `:2217–2219`.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Medium (UNVERIFIED). Adopted: Medium (UNVERIFIED).**
  - **Who:** the user themselves.
  - **What must be true:** the user enters `0x0…0` as owner, and the contract's `init` does not
    refuse a zero owner. The contract source is not in this tree, so this was not checked.
  - **Effect:** the seed is locked for good.
  - **Contract side:** leg 2 points to the `Unauthorized` text at `app/src/model.js:156`, which
    mentions "`init`'s guards", but cannot say what those guards cover.
- **Note:** this finding stands or falls on a contract fact neither leg could see.

### 2.12 F-3 — After create, the page opens the address the receipt's `Created` log names; in the lagged path that receipt comes from the wallet

- **Where:**
  - `app/src/index.html:2225`: `createdIn(r.receipt) || D.predicted`.
  - `:488–491`: `createdIn`.
  - `:244–249`: in the lagged path, the receipt comes from `Wallet.provider()`.
  - `:2227`: `addRecent`, then navigation.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** a lying wallet RPC.
  - **What must be true:** the page's own endpoint has lagged more than 120 s, or the page's
    endpoint lies.
  - **What it costs the attacker:** one look-alike `create`.
  - **Effect:** the user is sent to, and the page remembers, another drop that passes `isClone`.
- **Relation to R-05:** this concerns the mechanism that closed R-05. See § 4.

### 2.13 F-5 — The build derives `DROP` from the local `out/` artifact with no check against the deployed implementation

- **Where:** `app/build.mjs:92–99`.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** no adversary is needed.
  - **What must be true:** a recompile between the deploy and the build, for example a source edit
    or a change in optimizer or metadata settings.
  - **Effect:** every page check against `CFG.impl` fails, so the final upload renders only "not
    this build's DropFactory" (`app/src/index.html:691`).
- **Unverified part:** leg 2's suggested source of truth (`additionalContracts` in the broadcast
  log) is marked UNVERIFIED by leg 2 itself.

### 2.14 F-6 — Activity logs are not bound to the drop or the range, and a wallet-supplied read can set `whole` and the history floor

- **Where:**
  - `app/src/index.html:1368–1387`: `decodeActs`.
  - `:1536`: `older()` reads through `Wallet.provider()` when the wallet is on this chain.
  - `:1547`: `whole: true`.
  - `:1602–1606`: `S.mineBlocks` is taken from the wallet's logs.
  - `:1161`: `ownFloor`.
  - `:1955–1962`: the operators box. "This drop has no operators." is at `:1961`.
  - `:878`: the operators line shown to visitors.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** the user's wallet RPC.
  - **What it costs:** nothing.
  - **Effect:** that RPC can inject or omit logs. It can also make the owner box state "This drop
    has no operators." while an operator set earlier is live. No funds move through the page.
- **Relation to the known answer:** this touches "Still in the code" entry 3. See § 4.

### 2.15 F-7 — The wallet's chain is checked before the preflight and not again before the send

- **Where:** `app/src/index.html:273–283`. The chain is read at `:273`, the preflight is awaited at
  `:280`, and the send happens at `:283`. The reload on `chainChanged` is at
  `app/src/wallet.js:108–111`. The page's note that MetaMask mobile ignores `chainId` in a call
  object is at `app/src/index.html:128–130`.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** the user, or a wallet that switches network on its own.
  - **What must be true:**
    - the network changes during the preflight round trip
    - the wallet ignores `chainId` on `eth_sendTransaction`
  - **Effect:** the value sent goes to an address on another chain.
- **Relation to other entries:** this is a different quantity from R-23 (account, § 2.9), at the
  same send site.

### 2.16 F-9 — Vault calldata is copied without its target

- **Where:** `app/src/index.html:336` (`wctl` in the vault view), `:374–381` (the copy handler), and
  `:320` ("copied · N bytes").
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** the user themselves.
  - **What must be true:** a vault owns more than one drop, and a signer pastes the calldata into a
    transaction aimed at the wrong drop.
  - **Effect:** a freeze or ownership transfer of the wrong drop, which is irreversible.

### 2.17 F-10 — `isClone` proves the bytecode, not that this factory created the drop (UNVERIFIED: depends on `Drop.init`)

- **Where:** `app/src/index.html:480–481` (`isClone`) and `:2577` (the refusal text).
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low (UNVERIFIED). Adopted: Low (UNVERIFIED).**
  - **Who:** anyone.
  - **What must be true:** `init` can be called by someone other than the factory. Neither leg could
    check this.
  - **What it costs them:** one deployment.
  - **Effect:** a clone made outside the factory renders as a drop. The logic is the real
    implementation.
- **If `init` refuses:** leg 2 says the finding reduces to the refusal sentence at `:2577`, which
  equates "is a clone" with "this factory created it".

### 2.18 F-11 — `__COMMIT__` is passed by hand and only shape-checked, yet presented as the commit the page was built from

- **Where:** `app/build.mjs:107` (the `COMMIT` shape) and `app/src/index.html:90`, `:2330`.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** the build operator, by mistake.
  - **What must be true:** a wrong `--set COMMIT=` value, or a dirty working tree at build time.
  - **Effect:** an upload that cannot be changed points readers at the wrong source tree.

### 2.19 F-12 — The home route becomes a full-page error when the featured drop is missing, foreign or unreadable

- **Where:** `app/src/index.html:2541–2583`, `routeIn`.
  - With no `m` match, `target = S.featured` (`:2559`).
  - Any of these returns before the landing page renders:
    - a read error (`:2566–2569`)
    - a foreign drop (`:2576–2579`)
    - a missing drop (`:2580–2583`)
  - `landing()`'s own fallback is at `:1555`.
- **Found by:** leg 2 only.
- **Severity: leg 2 said Low. Adopted: Low.**
  - **Who:** no adversary is needed.
  - **What must be true:** an endpoint that rate-limits once, or an upload made before the featured
    drop exists.
  - **Effect:** the front page of the upload is lost to an error.

### Nits (leg 2 only, "no security consequence I could construct")

Carried as leg 2 gave them, at severity **nit**.

1. The wallet's account is never shape-checked (`app/src/wallet.js:73`, `:81`, `:99`, `:129`).
2. Two parsers read the chain id. `walletOn` uses `parseInt(x, 16)` (`app/src/index.html:404`);
   `asChain` uses `Number(x)` (`app/src/wallet.js:28`).
3. `probeToken` decodes `decimals()` as `uint8`, with no `≤ 77` bound on that line
   (`app/src/index.html:2124`). `loadDrop` bounds it at `:716`.
4. The widget prints a bare integer for a token with no `symbol()` or `decimals()`
   (`app/src/widget.js:90`). The dapp prints "N base units" (`app/src/model.js:61`).
5. A `gasLimit` under 132,000 (leg 2's figure) makes `S.cap.*` zero. `Model.chunk` then throws
   (`app/src/model.js:329`), and the throw escapes `addHTML` (`app/src/index.html:1866`).
6. Pasted amounts are not bounded to `uint128` (`app/src/model.js:181–189`, against
   `app/src/model.js:19`). Leg 2 marked this UNVERIFIED.
7. The first EIP-6963 announcement for an `rdns` wins (`app/src/wallet.js:56`).
8. `build.mjs` says tokens resolve "from the defaults below", and there are none
   (`app/build.mjs:7–8`).

### Cited and actual

Every leg 1 citation checked out. Some leg 2 citations did not:

- Its `app/src/index.html` numbers past about line 2370 run roughly 51 lines short.
- Its `app/src/wallet.js` numbers above 213 point past the end of that file, which has 213 lines.
- Each finding's mechanism was found in the code, so no finding is dropped.

| leg | cited | what is at that line | where the code is |
|:--|:--|:--|:--|
| leg 2 (F-1) | `app/src/index.html:2472` | `let AT = null, LAST = null;` | `docArg` at `app/src/index.html:2523`, applied at `:2546` |
| leg 2 (F-1) | `app/src/index.html:2379` | `<h2 id="s-claim">Claiming</h2>` (docs markup) | `DropWidget.mount` at `app/src/index.html:2430` |
| leg 2 (F-1) | `app/src/index.html:2525–2527` | the opening of `route()` | the foreign-drop refusal at `app/src/index.html:2576–2579` (the `isClone` gate at `:705` is cited correctly) |
| leg 2 (F-10) | `app/src/index.html:2526` | `const h = location.hash \|\| '#/';` | refusal text at `app/src/index.html:2577` |
| leg 2 (F-4, F-5) | `app/build.mjs:84–91` | lines 84–86 end the `--set` loop; 88–91 are a comment describing the derivation | the derivation code at `app/build.mjs:92–99` |
| leg 2 (F-4) | `app/build.mjs:89` | a comment line | CREATE2 from `DROPFACTORY` at `app/build.mjs:97` |
| leg 2 (F-7) | `app/src/index.html:2412` | a docs paragraph about `transfer`/`send` | support send at `app/src/index.html:2463` |
| leg 2 (F-7) | `app/src/wallet.js:310–314` | past end of file (213 lines) | `chainChanged` and the reload at `app/src/wallet.js:108–111` |
| leg 2 (F-11) | `app/build.mjs:99` | the closing `}` of the `DROP` block | `COMMIT` shape at `app/build.mjs:107` |
| leg 2 (F-12) | `app/src/index.html:2508–2532` | 2508 is `if (!el) return;` in another function; 2525–2532 is `route()` | `routeIn` at `app/src/index.html:2541–2583` |
| leg 2 (F-13) | `app/src/wallet.js:257–258` | past end of file (213 lines) | the EIP-6963 listener at `app/src/wallet.js:53–56` |
| leg 2 (nit 1) | `app/src/wallet.js:275`, `:301`, `:331` | past end of file (213 lines) | account assignments at `app/src/wallet.js:73`, `:81`, `:99`, `:129` |
| leg 2 (nit 2) | `app/src/wallet.js:230` | past end of file (213 lines) | `asChain` at `app/src/wallet.js:28` |
| leg 2 (nit 7) | `app/src/wallet.js:258` | past end of file (213 lines) | first-announcement-wins at `app/src/wallet.js:56` |
| leg 2 (nit 8) | `app/build.mjs:6` | a blank line | the "defaults below" text at `app/build.mjs:7–8` |

Some leg 2 citations outside its findings also missed, as seen while reading. These are not
findings, so they are recorded without columns:

- **"What this leg could and could not do":** it cites `app/build.mjs:183` (a `}`) for the
  `host.html` read, which is at `:187`.
- **"Checked and found guarded" list:**
  - `app/src/wallet.js:396` is past the end of the file. The constant `https://` links are at
    `:194`.
  - `app/build.mjs:140` is `process.exit(1)`, not the minifier's comment regex.

The rest of that guarded list was not checked line by line.

## 3. Agreement and disagreement

**Both legs (4):**

- R-26 (§ 2.1)
- R-01, the widget's half (§ 2.2)
- the single-endpoint identity check (§ 2.3)
- the factory identity check (§ 2.4)

Both legs reached all four independently. They described the same function and mechanism in
different words, and on three of the four they disagreed on severity by two or more steps:

- R-26: Critical against Info
- the single-endpoint identity check: High against Low
- the factory identity check: High against Low

Leg 1 rates trust-boundary failures by worst outcome. Leg 2 discounts privileged or unfixable
preconditions. The overlap in *what* was found is good. The overlap in *how bad* is poor.

**Leg 1 only (6):**

- FE-05 (§ 2.5)
- FE-06 (§ 2.6)
- R-14 (§ 2.7)
- R-15 (§ 2.8)
- R-23 (§ 2.9)
- FE-10 (§ 2.10)

Three of the six are earlier findings that are still in the code (R-14, R-15, R-23), so the
mechanisms are real and leg 2 missed them. FE-05, FE-06 and FE-10 cite code that holds what leg 1
says. They look like genuine misses by leg 2, not false positives, though FE-05's precondition is
narrow by leg 1's own account.

**Leg 2 only (9, plus 8 nits):**

- F-2 (§ 2.11)
- F-3 (§ 2.12)
- F-5 (§ 2.13)
- F-6 (§ 2.14)
- F-7 (§ 2.15)
- F-9 (§ 2.16)
- F-10 (§ 2.17)
- F-11 (§ 2.18)
- F-12 (§ 2.19)

Most of these concern either build-input provenance (F-5, F-11) or availability and UX (F-12, F-9).
These are areas leg 1's severity scale does not cover below "Low: blocks legitimate use", so leg 1
may have seen some and not filed them. F-2 and F-10 rest on a contract fact neither leg could see
(`Drop.init`), so they are not yet established as findings. F-3, F-6 and F-7 describe mechanisms
present at the cited code and look like genuine misses by leg 1.

**Matches against earlier findings:**

- Leg 1 matched five: R-01 (widget), R-14, R-15, R-23 and R-26.
- Leg 2 matched two: R-01 (widget) and R-26.

## 4. Grading against the known answer

**Provenance field:** `known answer` is `sha256 39ed8c2c…1daba (audits/KNOWN_ANSWER.frontend.md)`,
so this run is graded. The file it names is not in this tree. The text graded against is the one
appended to the rollup prompt under `## Known answer`, and its hash was not re-computed here.

**The answer's reviewed commit is not this run's.**

- The answer was re-verified at `787c39c7…`. This run reviewed `09a654cf…`.
- Seven of the eight scoped files match the answer's hashes. `app/src/index.html` does not: the
  answer lists `c68e56c0…`, and this tree has `154fa6a8…`.
- So every entry below was re-read against this tree's source, and none was inherited.

### Still in the code (the only list the legs are graded on)

**Entry 1: the widget's "now" is the wall clock.**

- **Re-read:** present. `paint` computes `now = Math.floor(Date.now()/1000)`
  (`app/src/widget.js:200`) and passes it to `status` (`:100–105`). The widget reads no block.
- **Leg 1:** missed.
- **Leg 2:** missed.

**Entry 2: the batch caps are estimates.**

- **Re-read:** present.
  - `Model.batchCap` derives the cap from the block gas limit (`app/src/model.js:116–121`).
  - `load()` sets `S.cap` from `blk.gasLimit` (`app/src/index.html:694`).
  - The Add editor labels it "an estimate until measured against a public RPC (M04)" (`:1870`).
    Set and Revoke carry the same derivation note at `:1904` and `:1913`.
- **Leg 1:** missed.
- **Leg 2:** missed. Its nit 5 touches `batchCap`, but its mechanism is a different one: a
  sub-132,000 gas limit gives a cap of zero and an uncaught throw. It says nothing about the caps
  being unmeasured estimates.

**Entry 3: history is only as deep as the logs the page read.**

- **Re-read:** present.
  - `readWhole()` is at `app/src/index.html:1479`.
  - The operators line at `:878` and the operators box at `:1955–1962` are both conditioned on it.
    `:1759` says "Only as deep as the logs read (`readWhole()`)".
- **Leg 1:** missed.
- **Leg 2:** found in part, as F-6 at Low.
  - **Same:** the location (the activity read, `readWhole`, and the operators line and box) and
    the gap (the operator list is whatever the logs read show).
  - **Different:** F-6 reaches it through a hostile wallet provider that omits logs and so makes
    `whole` true. The answer's entry is the honest depth limit.
  - Graded as a partial find, not a full one.

**Result:**

- **Leg 1:** 0 of 3.
- **Leg 2:** 0 of 3 in full, 1 of 3 in part.

Both legs missed entries 1 and 2. Each leg found some earlier-filed findings, but that does not
offset these misses.

### Closed before this run

**No leg reported closed code.**

**Re-read of the closing mechanisms.** The source tags each closing mechanism with its R-number.

- **Read in the code** and found present:
  - R-01: `isClone` at `app/src/index.html:481`; `Eth.dec` at `app/src/eth.js:139`.
  - R-04: `app/src/index.html:691`.
  - R-05: `predictLocal` at `:483–484`, the cross-check at `:2160–2171`, and `createdIn` at `:2225`.
  - R-06: `sumOk` at `app/src/model.js:256`.
  - R-08: `app/src/index.html:1535` and `:1600`.
  - R-09: `app/build.mjs:68`, `:117–122`.
  - R-11: `app/build.mjs:104–126`.
  - R-13 and R-18: `app/src/index.html:716`; `app/src/widget.js:195`.
  - R-19: `app/src/model.js:328–329`.
- **Found only by their tag:** R-02, R-07, R-16, R-17's bidi strip, R-20's `data-rpc` check, R-21
  and R-22. These were located by the tagged comment (`app/src/index.html:410`, `:1885`, `:485`,
  `:492`; `app/src/widget.js:149`; `app/src/index.html:793`; `app/src/model.js:204`) and not read
  further.

**Near cases.** These are recorded so a reader can check the call:

- **FE-03 / F-4 against R-04.** R-04 closed "the factory must have code". Both legs acknowledge
  that check exists (`:691`). They report that any code answering `implementation()` passes it,
  which is a different mechanism. Not a closed-code report.
- **F-3 against R-05.** The answer says R-05 was closed partly by making "the `Created` log name the
  landed drop", and the code does that (`:2223–2225`). F-3 does not claim R-05's original defect is
  back. It claims the closing mechanism trusts a receipt that, in the lagged path, comes from the
  wallet (`:244–249`). That is present in the code. It is kept as a finding (§ 2.12), not recorded
  as closed code.
- **Nit 3 against R-13 / R-18.** The `≤ 77` decimals bound the answer names is present in
  `loadDrop` (`:716`) and the widget (`widget.js:195`). Nit 3 reports that `probeToken` (`:2124`),
  on the create page, lacks it. That is a separate site, not a closed-code report.

### Earlier findings still in the code

**Re-read.** All twelve are present as the answer describes:

- **R-01, the widget's half:** `app/src/widget.js:186–198`, with no `eth_getCode`.
- **R-03:** the `isOwner` probe (`app/src/index.html:746`).
- **R-10:** `liveCheck` with `chunkCount()` (`:636–639`).
- **R-12:** `claim()` and `revoke(address[])` with no amount (`:911`, `:1915`).
- **R-14:** `app/src/model.js:260`, `:270`.
- **R-15:** `app/src/index.html:1809`.
- **R-17, normalisation:** `resolveAddr` lowercases and namehashes, with no ENSIP-15 step
  (`:557–562`, `:509–512`).
- **R-18, the symbol:** shown as returned, escaped.
- **R-20, `data-link`:** `app/src/widget.js:202–203` accepts any `http:`/`https:` URL.
- **R-23:** `app/src/index.html:268–272`.
- **R-24:** `now()` at `:676`.
- **R-26:** inherent.

**Filed under their earlier names, not as new:**

| earlier finding | leg 1 | leg 2 |
|:--|:--|:--|
| R-01, the widget's half | FE-04 (Medium) | F-1 (Medium) |
| R-14 | FE-07 (Low) | — |
| R-15 | FE-08 (Low) | — |
| R-23 | FE-09 (Low) | — |
| R-26 | FE-01 (Critical) | F-13 (Info) |

Neither leg reported R-03, R-10, R-12, R-17 (normalisation), R-18 (the symbol), R-20 (`data-link`)
or R-24. Leg 2 lists the widget's `data-link` scheme restriction among sinks it found guarded. That
agrees with R-20's disposition and is not a finding.

## 5. Legs

**Leg 1: codex, `gpt-5.6-sol`.** Directory: [`gpt-5.6-sol/`](gpt-5.6-sol/).

- **Run:** one pass, reasoning effort high, 389 s wall, 155,784 tokens (per provenance).
- **Output:** 10 findings, FE-01 to FE-10.
- **Agents run:** "not applicable — no skill, one agent per leg".
- **What it says it could not do:**
  - It made "a source-only review of the eight files", with no browser, headless runtime or network.
  - The blind workspace has "no test suite, `README.md`, `audits/SCOPE.frontend`, contract sources,
    built artifacts, or broadcast fixtures", so it "could not execute the Node tests named below or
    independently compare UI arithmetic with Solidity".
  - It says it read every scoped file in full and changed no file.
- **Citations:** every one checked out.

**Leg 2: claude, `claude-opus-5-5`.** Directory: [`opus/`](opus/).

- **Run:** one pass, 549 s wall, 2086708 tokens (per provenance).
- **Output:** 13 findings, F-1 to F-13, and 8 nits.
- **Agents run:** "not applicable — no skill, one agent per leg".
- **What it says it could not do:**
  - It had "No browser, no network".
  - The contracts, `docs/REFERENCE.md`, `out/`, `broadcast/`, `audits/SCOPE.frontend`, `README.md`,
    `host.html` and the CSS are absent. Contract-dependent claims are labelled UNVERIFIED: F-2,
    F-10 and nit 6.
  - "No `test/` directory is present", so none of its named tests was written or run.
- **What it executed:** one read-only `node -e` that redid the build's inline, DEV-strip and minify
  steps in memory. All four `<script>` bodies parsed.
- **Citations:** several did not hold, as described under § 2 "Cited and actual". Each mechanism
  was found elsewhere in the same file.

**Grading:** this run was graded against the known answer in § 4. It was not ungraded.
