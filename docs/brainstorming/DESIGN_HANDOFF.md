# Drop — Design & UI Handoff

**For:** Claude Design
**From:** DNZN LABS
**Status:** Mockup v0.1. Built on the *shipped* Rake app (`rake/app/src/{index.html, theme.css, layout.html, model.js, eth.js}`) by way of Runner's mock, not on the old prototype. `drop-dapp.html` is assembled from the same parts Runner's `build.mjs` concatenates. Treat it as a direction, not a spec; everything is up for revision except §1 and §2.

---

## 0. What this is

Drop is a small on-chain primitive. A **drop** is a contract address that holds one asset — ETH or a token — and a table of who may take how much of it. The owner seeds it and lists recipients; each **recipient** claims their own entry with one call, `claim()`, that takes nothing from them. The table lives in the contract, is readable by anyone, and cannot promise more than the drop holds.

The product's job is to make two facts legible in under a second: *this is what is listed for you, and here is why this page cannot take anything from you.* The claim panel is the hero; the roster is the identity.

The audience is Rake's and Runner's, plus one role: **recipients are strangers to the dapp**, arriving from a link with a wallet, deciding whether a "claim your airdrop" page is the real thing. Every surface a recipient sees earns that decision with facts, in the declarative register Rake's docs use. The strongest fact is structural and should be said once per surface: the only transaction this page ever originates for a recipient is `claim()`, and it carries no value and no approval.

Two surfaces in v1: the dapp and a read-only widget (§4.8).

---

## 1. Hard constraints

As Rake's and Runner's, restated.

- **Pure HTML/CSS/JS, zero external dependencies.** Served from a contract's `html()` view through ERC-5219 gateways and web3:// clients.
- **One chain per build.** `CFG.chainId` is substituted at build; the network pill shows the chain the app lives on, and a wallet on another chain is a notice with a switch button, not a silent read. There is no chain picker.
- **Size.** Rake's assembled page is 116 KB with comments; Runner's 108; this mock is 111. The budget is whatever the renderer contract returns in one call per chain; the docs segment is the first thing to split out if it's tight.
- **System type stacks only.** Mono for chrome, data, numbers; sans for prose.
- **Mark is inline SVG**, `currentColor`; the favicon is a data URI carrying `--ink`'s two hexes.
- **Light / Dark / System** via `html.dark`, key `theme`, set before paint.
- **No build step beyond concatenation.** Comments are stripped by tooling.
- **Hash routing**: `#/`, `#/drops`, `#/drops/0x…`, `#/create`, `#/docs`, `#/docs#section`.
- **Accessible floor:** `:focus-visible` ring, `prefers-reduced-motion`, AA in both themes, semantic headings, every address copyable by keyboard.

---

## 2. Inheritance from DNZN Base v1 (`theme.css`)

`theme.css` is Rake's, verbatim, with the one change the base permits: the accent hue.

| Slot | Rake | Runner | Drop |
|---|---|---|---|
| `--accent` | `oklch(.47 .09 230)` / dark `.58 .09 230` (baize) | `… 145` (moss) | `oklch(.47 .09 190)` / `.58 .09 190` (slate) |
| Mark + wordmark | R-with-bar · `RAKE` | four tally cells · `RUNNER` | 3×3 roster · `DROP` |
| Signature data element | the rake bar | the tally | the **roster** (§5) |
| Footer | `dnzn labs · <version>` + github/robot icon links | same | same |

Tints derive from the one hue by the base's formula (`color-mix(in oklab, var(--accent), var(--paper) 25% / 50%)`), so nothing else is re-declared. Everything Drop adds lives in `src/drop.css` under its own heading: the roster and its ticks, the recipient row's glyph and status classes, the claim panel, the "cannot" clause, the solvency strip, the paste editor's rows, the `.drop` page's rule drops (mirroring `.distro` and `.queue`), the featured block on the landing, the widget sheet, and the `.hrow` mobile fix that is a base candidate (now in all three projects — promote it).

Why slate: between Rake's baize and Runner's moss on the wheel, so the three read as a family on one page; cool enough that *claimable* doesn't read as a success toast; far from amber (revoked) and error (expired). If it reads too close to Rake at a glance, 200 is the next candidate; don't go warmer.

---

## 3. Shell

`layout.html`'s frame, unchanged: `.frame` (960 max, 24 side padding, footer pinned), `nav` with the lockup and the three pills (theme, network, who), `main#view`, `footer` with `#ver` and `#flinks`. The who-pill in the mock carries three demo identities so both roles and the vault view can be reviewed from one file; drop it in production.

```
DROP  DNZN LABS                          drops   docs   [◑] [⬡ mainnet] [connect]
──────────────────────────────────────────────────────────────────────────────────
#/                 Landing
#/drops            Drops — for you / mine / recent · create +
#/drops/0x…        One drop
#/create           Create a drop (one step)
#/docs[#section]   Documentation, owner- and recipient-facing
──────────────────────────────────────────────────────────────────────────────────
dnzn labs · v0.1                                                    [github] [robot]
```

No per-entry route. A recipient is a row, not a page; the deep link is the drop, and the connected wallet picks the row out.

---

## 4. Pages

### 4.1 Landing `#/`

Rake's `.landing > .hero` split. Left: `h1` (short noun phrase — "A table of who gets what, that pays on request."), `p.prose` (muted, four sentences, declarative), `.actions` with `Create a drop` (btn) and `Read the docs` (btn sec). Right, `.side`: the **featured drop** standing where Rake's live widget stands — eyebrow, roster, its first three recipient rows, a status line linking to the drop — then `view a drop` and the load field.

Below, four `.sechead` sections in the base's 64px rhythm:
1. **use cases** — `.uses`, three blocks: contributor rewards · refunds and prizes · a rewards sink.
2. **how a drop moves** — `.lfig`, drawn wide (912 units) and tall (360) from one set of rows, as Rake's fee path: owner and operator on the left, the drop box with a small roster in the middle, recipient and "everyone else" on the right, the amount arrow in the accent.
3. **how it works** — `.verbs`, four: seed · add · claim · revoke, each with its `.who` line. (Freeze and sweep are in the docs; four verbs is the grid.)
4. **what a drop cannot do** — `.uses` again (same component, same voice), three blocks: *take anything from a recipient* · *promise more than it holds* · *change after it is frozen*; the sechead's right-hand span says *enforced by the contract, not by this page*. A `p.help` under it names the one thing an unfrozen drop *can* do: revoke.

### 4.2 Drops `#/drops`

Rake's `list()`: `eyebrow('drops')`, `.tabs` with `for you` (default when connected; drops that list the wallet) · `mine` (owned; needs a wallet) · `recent` (default disconnected), and `create +` as `.tab.new` at the far end. Rows are `.list-row`: name, `chain · address(copy, ↗) · N recipients · X unclaimed · frozen? · your amount + status (accent when claimable)`, an accent dot when the viewer can claim, a 120px **mini roster** (first 24 cells). Empty states are `.notice` + the load field; the *for you* empty state says a drop finds you by its address, since the page cannot enumerate drops without an indexer.

### 4.3 One drop `#/drops/0x…`

`.drop` (the `.distro` treatment: section rules dropped, row rules kept):
1. `eyebrow`: address (copy, ↗) · chain.
2. `h1` name.
3. **Roster** `.sm` + four ticks (funded · allocated · claimed in the accent · `claimed/listed` recipients).
4. **Claim panel** (§4.4) — always present, directly under the roster. It is the hero.
5. `.sechead` **recipients** with the count line on the right (*24 listed · 10 claimed · 0 revoked — the table as the contract holds it*).
6. **Recipient ledger** — `.row.rcp` per entry: glyph (a 10px roster cell) + address (copy, ↗) + `— you` as `.nt` when it's the viewer; `.sub`: `.st` status (accent *claimable*, dim *claimed · 13d ago · tx*, amber *revoked*, error *deadline passed*); `.n` amount in the drop's unit. The viewer's own row is hoisted to the top and gets `.on`'s ink left rule. Eight rows, then `show all N recipients` as a `.link`. A revoked row strikes its amount.
7. `.meta`: token · owner (· you) · table (*open — the owner may add, set and revoke* / **frozen** in ink bold) · deadline (amber when passed) · unclaimed · free · operators (*may credit, nothing else*) when any.
8. `#txs` — the one status line every write reports into.
9. `.actions` owner bar: `Add recipients` / `Close` (hidden when frozen) · `seed Ξ0.05` (sctl) · `sweep <free>` (wctl, when free > 0 and not frozen-before-deadline) · `sweep unclaimed <X>` (after the deadline) · status: *you own this drop* / *· the table is frozen* / the vault sentence. Visitors get one status line: *only the owner lists recipients · each recipient claims their own*.
10. **Add drawer** (§4.5) when open.
11. `.sechead` **activity** — `.hist` rows: kind (`claimed` and `credited` in ink, `revoked` amber, `swept` error, `added` / `set` / `seeded` / `frozen` / `operator` muted) · what · `block N · tx (copy, ↗)`.

### 4.4 Claim panel

Rake's drawer box (1px ink), but always open and never dismissable — it answers the one question a stranger came with:
1. `.hd` — eyebrow `your allocation · allocationOf(0x44C1…81bD)` + verdict, and on the right the amount at 28px (accent when claimable, dim when nothing).
2. Verdict states: **claimable now** (accent) · **claimed · 13d ago** (ink) · **nothing is listed for this address** (dim) · **revoked — the owner withdrew this allocation before it was claimed** (amber) · **the deadline has passed — unclaimed allocations may be swept** (error) · disconnected: *connect a wallet to look yourself up* (dim).
3. `.acts` — `Claim (1 transaction)` as `sctl` (only in the claimable state) and its one sentence: *you pay the gas; the drop sends Ξ0.0120 to 0x44C1…81bD in the same transaction*. Claimed: a sentence saying it's final. Not listed: *check with whoever runs the drop — the table above is the whole list, and nothing on this page can add you to it*.
4. `#txs` lives in the page, under the meta, not in the panel — the panel repaints on success.
5. Always, the `.cannot` clause: three guarantees on one line under a mono-bold heading — *take anything from you · pay anyone else · be changed by this page*.

**States to design:** disconnected · not listed · claimable · claiming (the three `tx()` lines) · claimed · revoked · deadline passed · recipient-is-a-contract-that-rejects-ETH (`PayFailed` as a sentence, entry still claimable) · RPC unreachable (distinct from not listed — never say "nothing listed" when the read failed).

### 4.5 Add recipients (owner drawer)

Rake's drawer. Three modes as `.tabs` inside it: **add · set · revoke**.
- **add / set**: one `field()` with a `textarea.paste` (*one line per recipient: an address, then an amount*; placeholder shows the unit), then the parsed rows as `.prow`s — address (copy, ↗) with an inline reason when a line is bad (error) or duplicated (amber) or already listed (dim), the amount, a `×`. Then `.solv`: *to allocate* (or *net change*) · *free in the drop* with the shortfall in amber · *after* (allocated of funded). Then `.acts`: `Add (1 transaction)` / `Set (1 transaction)` as `wctl`, locked until the batch is clean and covered, and the status sentence — the contract's refusal reason in words (*an address is already listed — add() refuses it; use set to change an amount*; *120 GRIT short — seed the drop first; the contract refuses an allocation it cannot cover*).
- **revoke**: the open, unclaimed entries as checkbox `.prow`s; `Revoke (1 transaction)` (`wctl`, sec) + *N selected · X back to free*.
- Then `details.danger` **freeze the table**: two acknowledgements in turn, hold-to-fire; the help names the no-deadline consequence when it applies. Hidden once frozen.
- Then `details.danger` **ownership**: Rake's three acknowledgements, hold-to-fire, immediate.

In the vault view every owner write is *copy calldata for your vault*.

### 4.6 Create `#/create`

One step. Disconnected → the `.notice` about the sender-bound salt. `field()` rows: name · token (blank = ETH; the `.res` line says *ETH · recipients claim ether* or the resolved symbol and decimals) · owner (resolving) · `.two` deadline (optional; blank is an amber status: *no deadline: what is never claimed can never be swept*) + seed `ethIn` (ETH drops only; a token drop's field is disabled with *send the token after*) · salt #. `#c-predict` status *will deploy to 0x… — same address on every chain for this wallet*. `.actions` Deploy + status, `#txs`.

### 4.7 Docs `#/docs`

Rake's `docs()` frame and register: `.docgrid` with the sticky `.rail`, `eyebrow('docs · version')`, `h1`, sections reachable as `#/docs#section`. Owner- and recipient-facing, not a contract reference: Overview · Economics · Credits · Purpose · Mechanism (fig 1 sequence, fig 2 solvency strip) · Creating a drop · Listing recipients · Claiming · Revoking · Freezing · Operators · Ownership · The widget (live sheet + snippet) · Limits · For developers (the structs in `pre`, the chain `.dtab`). Figures are hand-drawn `.fig` SVGs in the page's voices (`.m .d .q .pa .bg`, `.t0`) so `theme.css` owns their colour in both themes.

### 4.8 Widget

Read-only, as Rake's. One sheet: `.wdg` with name + chain·address, the roster `.sm`, a totals line (*24 recipients · 1,260 of 2,980 GRIT claimed · frozen*), and — given `data-for` or a provider — the viewer's own amount and status on the right of that line. Its one control is a link: *open the drop →*. A dim line says *read-only · claims happen on the contract's own page*. It never sends a transaction; the docs say so in one sentence and it is the security argument, not a limitation.

Snippet: `<script src=… data-drop data-chain data-rpc [data-for]>`. Templated RPC URL. No localhost in shipped copy.

---

## 5. Visual system

**Signature element: the roster.** One square cell per recipient in a grid, 4px gaps, 1px outline, columns = clamp(recipients, 16, 48) so a dozen reads as a dozen and three hundred fits in a strip:

| state | outline | fill |
|---|---|---|
| listed, unclaimed | ink | none |
| claimed | accent | accent, full |
| revoked | amber | none; a 1.5px amber diagonal |
| the viewer | ink, plus a 2px ink outline offset 1px | per state |
| past 255 | dim, `+N` in dim text, two columns wide | — |
| empty drop | dashed dim | — |

Sizes: full on the landing (featured: 3px gaps), `.sm` on the drop page (3px gaps), 10px glyph in rows, 120px × 12-column mini in lists, the mark is 3×3. The accent appears in: claimed fills, the *claimable* word, the claimed tick, the claim amount when claimable, the amount arrow in the figures, focus rings, link hover. Nothing else.

**Amber / error.** Amber is *withdrawn or short*: a revoked cell, row and status, a duplicate paste line, a reserve shortfall, a passed deadline in the meta, a blank deadline at create. Error is *cannot proceed*: a bad paste line, the deadline-passed verdict, `swept` in a history. Frozen is **ink bold**, not a colour: it's a fact, not a warning.

**Boxes.** Two in the whole dapp: the drawer (base) and the claim panel (Drop). The panel is boxed because it must read as an answer, not a claim.

**Amounts.** In the drop's own unit: `Ξ` prefixed, four decimals for ETH; grouped integer + symbol for a token, at the token's decimals. Tabular. The `.ethin` control for ETH input; token amounts come through the paste box.

**Motion.** The claimed cell's fill, `scaleY` over 250ms. The hold button's 3s fill is the base's. Off under reduced-motion.

**Avoid.** Everything on Rake's list, plus anything that makes *claimable* read as a celebration or a prize — this page will be imitated by phishers, and the real one should look like a ledger, not a reward screen.

---

## 6. Mark

Three by three roster cells in a 16px square: four filled (top-left corner and down the first column), five outlined. `currentColor`. Lockup `[mark] DROP` with `DNZN LABS` small and dim; the sub-label is the sanctioned reduction under 460px, as Rake's brand sheet draws it. Explore whether 2×3 or a single filled column reads better at 16px; keep it a grid, not a droplet.

---

## 7. Names

Rake's: forward resolution on `change` (one request per field, not per keystroke), reverse display by a `nameSweep` over every `data-addr` the page printed, ENS → WNS → GNS, forward-confirmed only, mainnet and Sepolia only — elsewhere the field says *names resolve on mainnet and Sepolia*. The paste box resolves names line by line on `change`, not on input.

---

## 8. Chains

One per build (§1). Docs list the seven target chains in the `.dtab`; a dev chain gets its own row.

---

## 9. Not in v1, designed later

- **Merkle bulk source** — a second claim path with a proof. Would add a "prove your entry" state to the claim panel and a root line to the meta. Gate on html size.
- **CSV import** beyond paste (file picker) — paste covers the sheet workflow.
- **Per-entry notes** — deliberately out (public, permanent).

---

## 10. Reference material

- `drop-dapp.html` — assembled mock; `src/{shell.html, theme.css, drop.css, app.js}` are its parts, with Runner's `build.mjs`.
- `../runner/` and `../rake-distro/` and the Rake repo's `app/src/` — the shell, the base and the idiom this follows. Diff `src/theme.css` against Rake's to see the one line that differs.
- The structs — the data contract for every read:

```solidity
struct Entry {
    address to;       uint96 amount;
    uint32 claimedAt; bool revoked;
}
struct Snapshot {
    address token;   address owner;   string name;
    uint32 deadline; bool frozen;
    uint256 balance; uint256 unclaimed;
    uint256 count;   Entry[] page;    // offset, limit
}
```

---

## 11. Deliverables

1. Landing, drops, one drop with the claim panel and the add/set/revoke drawer, create, docs — desktop and ~390px.
2. The claim panel in every §4.4 state, both themes.
3. The roster in all six cell states at full / `.sm` / 10 / mini, at 4, 24, 37 and 300 recipients, and the mark.
4. Token sheet delta from the base: the accent line only, with the derived tints shown beside Rake's and Runner's.
5. Figure style target for the two `.fig` SVGs and the `.lfig` drop path (wide and tall).
6. The widget sheet at 320 and 600 wide, both themes, with and without a viewer status.
7. Empty, loading and error states for: list, drop, claim panel, paste editor, name field, RPC-unreachable read, wrong chain, no wallet.
