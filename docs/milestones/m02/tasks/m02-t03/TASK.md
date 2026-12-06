# m02-t03 — `#/docs` against the contract as built, and the third chunk

Milestone: [M02](../../MILESTONE.md) · Phase: 3 — Docs and the widget

When this is done `#/docs` is the design brief § 4.7's article rebuilt on the contract that exists:
the Disclaimer first, then the brief's fifteen sections, each reachable as `#/docs#<section>`;
§ Economics in Rake's shape with a support form that sends plain ETH to the drop the app features;
the seeding sentence decision 26 asks for; the two figures redrawn in `theme.css`'s voices; and
§ For developers carrying the `Entry` and `Snapshot` declarations byte for byte from `src/Drop.sol`,
pinned by a test. The mockup's text was written before decisions 1, 2, 3, 27, 28 and 29, so most of
this task is correcting it rather than copying it. The text is a draft: Denizen rewrites it in the
signoff phase (decision 18), so the tests pin facts, never sentences. Nothing under `src/` moves.

**Roles.** Solo mode, ruled by Denizen on 2026-12-06 in session: the architect's and the engineer's
work are both done in his session. Merging stays his.

**Gate: open.** Branch `m02/t03-docs` from `origin/main`. `m02-t02` and the work that followed it
(#52–#61) are merged.

**Amended 2026-12-06, on the Product Owner's word at the start of the build:** "review the structure
and layout of the rake docs first … carry same layout/format/sections where they align and replace
drop specifics where they don't". Rake's `docs()` at `a5ab262` is therefore the skeleton, not only
the frame: its section order and headings, its Disclaimer in three paragraphs, its Overview with the
paying-in note and the links line, its Economics with the support form, its Credits, and its closing
§ Contracts with the status table. Steps 1, 4 and 5 and criteria 1 and 2 below are amended to match;
open question 1 is answered by it.

**Amended again the same day:** the support form of step 3 pays DNZN's distribution on Rake,
`0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199` — the one Rake features, through which all of DNZN's
incoming funds pass — not `S.featured`, and is shown only where that address has code. The tag line
leaves the landing hero and stays under the nav.

**Merge.** This plan's PR and the task's PR are both the Product Owner's.

**Baseline.** Measured 2026-12-06 on `main` at `cd35b70`, through `devbox run --`:
`forge build --force` prints no `Warning (` or `warning[` line; `forge test` 69 passed in 5 suites;
`node --test test/*.test.mjs` 231 passed; `make dapp-nodev` prints
`raw 151164 bytes · gzip 45998 bytes`, which `Chunks.s.sol` cuts at 24,000 into **two** chunks with
2,002 bytes to spare. In `app/src/index.html` (2,295 lines) `docs()` is the scaffold's placeholder
(2152–2162: one paragraph, the contracts table, one `cast` line); `routeIn` matches the docs route
by `h === '#/docs'` (2224, 2225), so the tag line's own link, `#/docs#disclaimer`
(`layout.html:15`, `index.html:1500`), is not the docs route today. `grep -ci -F` on the page gives
`disclaimer` 1, `support` 1, `docgrid` 0, `s-economics` 0. `app/src/theme.css` already carries
`.docgrid`, `.rail`, `.fig` and its voices, `.snip` and `.wdemo`; `app/src/drop.css` carries none of
them. `test/docs.test.mjs` (161 lines) pins `docs/REFERENCE.md` only. Re-run rather than quote.

## Plan

One commit per step where the step stands alone. The port source for the page's frame and its tests
is `dnznlabs/rake` at `a5ab262`: `docs()` in `app/src/index.html` (the rail, the eyebrow, the
section anchors, the support form at 3146–3147 and 3224 on) and `test/docs.test.mjs` 88–189. Name
the commit in the handoff. Rake's prose stays in Rake.

### Step 1 — The route and the frame

- `routeIn` treats `#/docs` and `#/docs#<id>` as one route: the nav link is `on` for both, `chrome`
  hides the stamp for both, and after `docs()` paints, an id scrolls `#s-<id>` into view and no id
  scrolls to the top. A hash change between two sections does not repaint the page.
- `docs()` paints `.docgrid` with the sticky `.rail` and `<article class="doc">`. The eyebrow is
  `docs · <version>` from the same value the footer shows (decision 24: `App.version()` plus the
  marker), and reads `docs` alone until that read answers.
- One `SECTIONS` list feeds both the rail and the headings, so they cannot disagree. Seventeen, in
  Rake's order: `disclaimer`, `what`, `economics`, `credits`, `why`, `how`, `create`, then Drop's
  five task sections where Rake has three — `fund` (Rake's *Receiving funds*), `list`, `claim`
  (Rake's *Distributing funds*), `change` (Rake's *Changing*: `set`, `revoke`, `freeze`, `sweep`),
  `operators` — then `owner`, `widget`, `limits`, `developers`, `contracts`. The brief's separate
  *Revoking* and *Freezing* are paragraphs of `change`.
- No new CSS is expected. A rule the frame turns out to need goes in `drop.css` and is named in the
  handoff as a candidate for `design-base`.

### Step 2 — The text

Start from the mockup's `docs()` (`docs/brainstorming/design/src/app.js` 615–700) and correct it
against `src/Drop.sol` and `docs/REFERENCE.md`. Where they disagree with the mockup, they win. The
corrections known today:

| Section | The mockup says | The contract does |
|:--------|:----------------|:------------------|
| Disclaimer | absent | First section. Says what `README.md` § Disclaimer says: alpha; reviewed by the two-model method and Slither, never audited; no warranty; immutable, so a found bug is a new address; and when the marks come off. Same tense as the README, which changes when M03 lands |
| Overview, Claiming | anyone may send a claim for you | Only the owner may `claimFor`, and it still pays the listed address (decision 27). A renounced drop has no push path, and the text says so |
| Claiming | the amount sent is the listed amount; a claim is final | An entry has a total and a claimed part; `claim()` pays what is left (decision 1). A later `set` or an operator's payment can make a claimed entry claimable again |
| Creating | the deadline unlocks `sweep` | Also the `strict` choice, made once at create: a strict drop refuses claims after the deadline, a not-strict one keeps them open until the owner sweeps (decision 3). `strict` needs a deadline |
| Listing | `set` changes one unclaimed entry | `add`, `set` and `revoke` all take lists; `set` takes each row's **total**, claimed part included, and accepts an address twice with the later amount standing (decision 28) |
| Listing | 200 recipients ≈ 5M gas | 69,031 gas per new entry, 200 ≈ 13.9M (`docs/REFERENCE.md` § Gas). State the batch cap and its derivation here: `floor((gasLimit / 2 − 66,000) / 69,631)`, 214 at a 30M block, an estimate until M04 measures it. `set` and `revoke` are split at `add`'s cap and the text says their own cost is not yet measured (#27) |
| Revoking | a revoked address is listed again with `add` | `revoke` sets the total to what was claimed and keeps the row; `add` refuses a listed address, so `set` is what re-opens it. A claimed part is never taken back |
| Freezing, Limits | "free balance" | The page's word is **surplus** (#37, `9327d85`) |
| Ownership | immediate | Two-step: `transferOwnership` nominates, `acceptOwnership` completes (decision 2) |
| Limits | not yet audited | Points at `SECURITY.md` and the private reporting form it names |
| For developers | the mockup's two structs | The declarations as they are in `src/Drop.sol`, step 4 |

Three additions the mockup does not have:

- **The seeding sentence** (decision 26, #13), in § Creating a drop: a wallet, or a contract that
  uses `call`, can send ETH to an ETH drop; a contract's bare `.transfer()` or `.send()` cannot.
  It links decision 26 in `docs/ROADMAP.md`. A token drop refuses ETH outright.
- **Reads are the page's own**, one paragraph in § Overview replacing the placeholder's "through the
  wallet's own connection", which stopped being true at the read-layer port: the page reads this
  chain's public endpoint, and the wallet is asked only to sign and send.
- **The contracts table and the `cast` line** from the placeholder move under § For developers.

Vocabulary: `credit` and `allocationOf` appear only as code, in § Operators and § For developers.
The prose says entry, recipient, pays into. `grep -ciw tip app/src/index.html` stays 0.

§ The widget carries its prose and the security sentence (the widget never sends a transaction, so a
claim can only start on the contract's own page). The live sheet and the snippet are `m02-t04`'s.

### Step 3 — § Economics and the support form

Free software, MIT, no fee on create, on listing or on a claim (decision 8); the only cost is gas.
Under it, the support form: one amount field and one `sctl` control that sends plain ETH to
`S.featured` through `tx()`, the same path the seed write uses. Nothing is pre-filled. It is shown
only once `S.featured` has read, has code, and its `snapshot().token` is the zero address; otherwise
the section says the form is unavailable on this chain and why, and names no address. A support
payment lands as surplus in the featured drop, and the text says that in one sentence.

### Step 4 — Figures, the struct block, the chain table

- **Fig 1**, the sequence: owner, recipient, drop, token; seed, `add` checked against the balance,
  `allocationOf` free at any time, `claim()`, the transfer. **Fig 2**, solvency, redrawn as the bar
  the page shows: funded the rail, allocated inside it, claimed inside that, surplus named. Both are
  `.fig` SVGs using only `theme.css`'s voices (`.m .d .q .pa .bg .t0`), so both themes own their
  colour. No inline colour.
- **The struct block**: `Entry` and `Snapshot` exactly as `src/Drop.sol` declares them, dedented.
  It is authored once in the page, not generated at build time.
- **The chain table** (`.dtab`), in Rake's shape under § Contracts: chain, factory, app, status.
  One row per chain in `NETWORKS`, status from `enabled` — the network menu's own list and answer,
  so the two cannot disagree — plus this build's chain when it is a dev chain, with `CFG`'s
  addresses. Nothing is deployed to a public chain, so those rows carry a dash and *pending
  deployment*; an address of record arrives in M04, not here.

### Step 5 — Tests

Extend `test/docs.test.mjs`, reading `app/src/index.html` as text the way it reads the reference:

1. the rail and the headings are the same seventeen sections in one order, `disclaimer` first;
2. the Disclaimer says the four things decision 24 names and when the marks come off;
3. the page's struct block equals the two declarations in `src/Drop.sol`, byte for byte;
4. the seeding sentence names `.transfer()` and `.send()` and links decision 26;
5. the chain table is built from `NETWORKS` and `enabled`, and the docs hold no literal address;
6. the page has no whole word `tip`, and `docs()` holds no `localhost`;
7. the docs route takes a section id, and the support form sends through `tx()` and names no
   address when it is unavailable.

### Step 6 — The recorded run

`make serve` on spare ports, then from the dev build: every rail link scrolls to its section;
`#/docs#disclaimer` opened cold lands on the Disclaimer; the support form sends 0.01 ETH to the
featured drop, the receipt is `status 1`, and `cast call <featured> "snapshot(uint256,uint256)(…)" 0 0`
shows the balance up by that amount with `unclaimed` unchanged. Pointed at a chain where the featured
address has no code (`?rpc=` at a bare anvil on 8546), the form is absent and the section says why.
Both themes checked by eye for the two figures. The handoff lists the hash.

### Step 7 — Size and clean

`make deploy`, then `make dapp-nodev && make chunks && make chain-doc`: the `inflated sha256` equals
`sha256sum app/dist/index.html`. Record raw, gzip and `html()` bytes and the chunk count. **Three
chunks are expected**: the page has 2,002 bytes of gzip to spare and this text will not fit in it.
A third chunk is a measurement, not a failure (criterion 10). Then criterion 11's list in full.

### Step 8 — Docs

`AGENTS.md` § The dapp gains a bullet for `#/docs`: the one `SECTIONS` list, the `#/docs#<id>`
route, what `test/docs.test.mjs` pins, and that the text is Denizen's after signoff. The handbook's
`docs/dapp-port.md` gains the line for what was taken from Rake at `a5ab262`.

## Acceptance criteria

1. `#/docs` and `#/docs#<id>` are one route; all seventeen ids scroll to their section, and the tag
   line's link lands on the Disclaimer from a cold load.
2. `node --test test/*.test.mjs` passes with the seven tests of step 5 added; none of the 231 is
   removed or weakened.
3. Every row of step 2's table is true of the page, checked against `src/Drop.sol` in the handoff,
   one line each.
4. The support form sends through `tx()`, is absent without a featured ETH drop, and the recorded
   run's hash and before/after balances are in the handoff. `grep -ciw tip app/src/index.html` is 0.
5. The struct block test fails when one character of either declaration is changed in the page
   (rehearsed, then reverted).
6. `make chain-doc`'s `inflated sha256` equals the build's; raw, gzip, `html()` bytes and the chunk
   count are recorded.
7. Milestone criterion 11 holds in full. `git diff --stat origin/main -- src/` is empty.

Milestone criteria closed: 7 (the Disclaimer half), 8, and 10 as first measured with the docs.

## Out of scope

- The widget, its live sheet and its snippet — `m02-t04`.
- The final text. This is the draft decision 18 describes; do not polish what will be rewritten.
- Measuring `set` and `revoke` per entry, and per-verb caps — #27's remainder, the close-out task.
- Real rows in the chain table, the DNZN attribution in § Economics, a published URL — M04 and M05.
- Any change to `src/`, to `tx()`, or to the read layer.

## Open questions

1. **Arbitrum.** The page's `NETWORKS` has eight chains, with 42161, because the read layer came
   from Rake; the brief and criterion 8 name seven. **Answered by the amendment:** the table follows
   `NETWORKS` as Rake's does, so it lists what the network menu lists, Arbitrum included as *pending
   deployment*. Whether Drop deploys there is still a roadmap decision, and taking it out is one
   edit to `NETWORKS`.
2. **The Disclaimer's tense.** "Reviewed by the two-model method and Slither" is not yet true: Slither
   gates CI since #60, the two-model review is M03. Default: the README's wording, future tense for
   the review, and M03 changes both in one PR.
3. **A third chunk's deploy cost.** Not a criterion. Record the `addChunk` gas of each chunk so M04
   has the figure.

## Context

- Decisions 8, 18, 24, 26, 27, 28, 29 in `docs/ROADMAP.md`; milestone criteria 7, 8, 10, 11.
- #26 (who writes the final text), #13 (closed; the sentence is still owed to the page), #27.
- The bundle budget: `docs/dapp-port.md` in the handbook, § Bundle size.
