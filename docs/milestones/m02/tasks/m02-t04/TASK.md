# m02-t04 — The widget: `widget.js` served by `App`, and the host page

Milestone: [M02](../../MILESTONE.md) · Phase: 3 — Docs and the widget

When this is done `App` serves two documents from one address: `html()` is still the dapp, and
`request(["widget.js"])` returns `200`, `application/javascript` and a body byte-equal to
`app/dist/widget.js` (decision 19). The script shows one drop on any page from two reads at most:
its name and chain, the solvency bar, a totals line, and — given `data-for` or a connected wallet —
that address's own amount and status. It never sends a transaction, which is the security argument
and not a limitation. The build refuses a widget over 10,240 bytes; a dev-only host page under
`make serve` shows it in every state; and `#/docs#widget` gains the live sheet and the snippet.
Today `make chain-doc` prints `widget status 404` and no `widget.js` exists.

**Roles.** Solo mode, ruled by Denizen on 2026-12-06 in session: the architect's and the engineer's
work are both done in his session. Merging stays his.

**Gate: `m02-t03` merged.** The milestone calls the two tasks independent, and in content they are.
They are sequenced because both edit `docs()` and both re-measure criterion 10, and one session
builds both: branch `m02/t04-widget` from `origin/main` after t03's PR has merged.

**Merge.** This plan's PR and the task's PR are both the Product Owner's.

**Baseline.** Measured 2026-12-06 on `main` at `cd35b70`, through `devbox run --`; re-run on
`origin/main` at t03's merge and record the differences. `forge test` 69 passed in 5 suites;
`node --test test/*.test.mjs` 231 passed; `make dapp-nodev` prints
`raw 151164 bytes · gzip 45998 bytes`. `ls app/src` holds no `widget.js` and no `host.html`;
`grep -ci widget` gives `app/build.mjs` 0, `scripts/forge/Chunks.s.sol` 0, `app/src/index.html` 1.
`tools/chain-doc.mjs` already requests `widget.js`, reports its status, and hashes a `200`
(112–125). `src/App.sol` already has `addWidgetChunk`, `setWidgetChunks`, `widget()` and `request`,
and is byte-identical to Rake's (`diff -q` is silent). `test/fixtures/abi/selectors.txt` gives
`snapshot(uint256,uint256)` `0x37c3071a` and `allocationOf(address)` `0xa4f82f27`. `procs/20-dapp.yml`
serves `app/dist` whole, so a file written there is reachable at `:3000/<name>`. For scale: Rake's
`app/src/widget.js` is 18,166 bytes of source and builds to 8,549.

## Plan

The port source is `dnznlabs/rake` at `a5ab262`: `app/src/widget.js`, `app/src/host.html`,
`app/build.mjs` 142–194, `scripts/forge/Chunks.s.sol`, `test/widget.test.mjs`, and `widgetDocs()`
in `app/src/index.html`. Take each file at that commit and say so in the handoff. `shared`'s dapp
template has no widget, so Rake is the source. What is Rake's own — its `Snapshot`, the queued
change, the delay, its two variants' content — is replaced, not adapted.

### Step 1 — `app/src/widget.js`

Rake's skeleton, kept: one IIFE and one classic script; the mounts found by attribute; one
stylesheet injected once; font and ink inherited from the host, with rules at reduced opacity of
`currentColor`; the light-or-dark guess with `data-theme` to override; `esc` that drops the nine
bidi controls; a decoder that answers `null` for anything too short, non-hex or internally
inconsistent rather than throwing; `document.currentScript.src` read at load.

The mount, and what it reads:

```html
<div data-drop="0x…"        the drop to read
     data-chain="8453"      the chain it is on; defaults to 1
     data-rpc="https://…"   optional: read through this endpoint instead of the wallet
     data-for="0x…"         optional: show this address's own amount and status
     data-theme="dark|light"
     data-link              optional: "open the drop →"
></div>
```

- **Reads.** `eth_call` of `snapshot(0, 0)`: the totals need no rows, and the contract returns an
  empty page for a zero limit (`src/Drop.sol:377–380`). With an address to look up, a second
  `eth_call` of `allocationOf(address)`. A token drop costs two more, `decimals()` and `symbol()`.
  Nothing else. Both selectors are literals, compared against the fixture by a test.
- **The provider.** `data-rpc` when given. Otherwise `window.ethereum`, and only after `eth_chainId`
  agrees with `data-chain`: a wallet on another chain is a failure state, never a silent read of
  another chain's address. Neither is a failure state too.
- **The viewer.** `data-for` when given. Otherwise, on the wallet path only, the first address
  `eth_accounts` returns, if any. The widget never calls `eth_requestAccounts`: it shows what an
  already-connected wallet allows and never prompts.
- **The sheet.** Name, then chain · short address. The bar: funded the rail, allocated the hatched
  span, claimed the accent fill — the same three quantities as `Model.solvency`
  (`funded = balance + claimed`, `allocated = unclaimed + claimed`). The totals line:
  *N recipients · X of Y claimed*, with *· frozen* and, past a strict deadline, *· closed*. The
  viewer's amount and status on the right of that line. A dim line: *read-only · claims happen on
  the contract's own page*. The word `alpha`, no link (decision 24).
- **The viewer's status** is the page's verdict in small: not listed, claimable, claimed, claimed in
  part, revoked, closed (strict and past the deadline). The amount shown is what is left to take,
  never the total. "Now" is the wall clock; the widget reads no block.
- **States.** Loading; nothing deployed at that address (`0x` back); the read failed; wallet on
  another chain; no provider. Each is a sentence, and a failure is never drawn as an empty drop.
- **Amounts.** The page's rule in small: `Ξ` with four decimals and the dust floor for ETH, grouped
  integer plus symbol at the token's decimals otherwise.
- **Colour.** The accent is Drop's (`oklch(.47 .09 190)` light, `oklch(.58 .09 190)` dark);
  amber and red are `theme.css`'s. Every colour literal in the file is one `theme.css` carries.
- The class prefix is `dp-` and the stylesheet's id `dp-css`.

### Step 2 — The build gate

Port Rake's widget block into `app/build.mjs`: the widget is substituted and minified **before** the
page, refused with exit 1 above `WIDGET_MAX = 10240` naming the overage, hashed to
`__WIDGET_SRI__` (`sha384-…`) for the page's snippet, and written to `app/dist/widget.js`, raw and
never gzipped. `app/src/host.html` is substituted, not minified, and written to
`app/dist/host.html`. The build's last line gains the widget's bytes, budget and headroom. Port the
block only: Drop's `build.mjs` has not taken Rake's later split into `broadcast.mjs`, `values.mjs`
and `version.mjs`, and this task does not start that.

`/*DEV*/` fences are stripped from the widget as from the page, and the non-dev `dist/widget.js`
holds no `localhost`.

### Step 3 — Upload

`scripts/forge/Chunks.s.sol` becomes Rake's at `a5ab262`: it uploads `app/dist/widget.js` through
`addWidgetChunk` and `setWidgetChunks` after the dapp's chunks and logs `widget bytes`. `mk/` needs
no new target: `make chunks` runs the one script. `make deploy` then serves both documents, and
`make chain-doc` prints `widget status 200` and a `widget sha256`.

### Step 4 — The host page

`app/src/host.html`, from Rake's: a dev-only foil, never uploaded, at `:3000/host.html` after
`make dapp`. Several hosts with different fonts and backgrounds, light and dark, each mounting the
featured drop, so inheritance is seen rather than assumed. Then one mount per state: `data-for` a
claimable recipient, a claimed one, the revoked one, an unlisted address; the strict drop past its
deadline; an address with no code; `data-rpc` at a dead port; and one with no `data-rpc`, which
reads through the wallet or says there is none. Addresses come from the build's substitution, not
from literals.

### Step 5 — `#/docs#widget`

t03 left the section's prose. Add `widgetDocs()` in Rake's shape: the live sheet (the widget inlined
into the dapp with `/*@inline widget.js@*/`, mounted on `S.featured` through `pageRead()`'s
endpoint), then the snippet — the `data-rpc` form first, the wallet form second — with the
`integrity` attribute from `__WIDGET_SRI__` and a templated endpoint. The snippet's `src` names the
gateway form Rake's does; a published URL is M05's. No `localhost` in shipped copy.

### Step 6 — Tests

`test/widget.test.mjs`, from Rake's, loading the source into a `vm` context with a stub document:

1. the decoder reads `test/fixtures/abi/snapshot.return.hex` and `allocationOf.return.hex`;
2. a zero-limit snapshot, with its empty page, decodes;
3. too short, non-hex, and a length that overruns the body each decode to `null`;
4. a name that is not valid UTF-8 renders rather than failing the mount;
5. the two selector literals are the fixture's;
6. the bar's two widths equal `Model.solvency`'s percentages over a table of snapshots, an
   underfunded one included;
7. the viewer's status equals `Model`'s verdict over a table: not listed, claimable, claimed,
   claimed in part, revoked, strict and past the deadline, not strict and past it;
8. amounts agree with `Model`'s formatter over a table, dust and an 18- and a 6-decimal token
   included;
9. every colour literal is one `theme.css` carries;
10. the source has no `eth_sendTransaction` and no `eth_requestAccounts`, and has `eth_call`;
11. one classic script, no module surface; `esc` drops each of the nine bidi controls;
12. the word `alpha` is in the sheet and the sheet has no `href` to `#/docs`.

`test/docs.test.mjs` gains one: the widget section leads with the `data-rpc` snippet and offers the
wallet form second. A build test plants a pad that takes the widget past 10,240 and asserts exit 1.

### Step 7 — The recorded run

`make serve` on spare ports. `make chain-doc`: `widget status 200`, and `widget sha256` equal to
`sha256sum app/dist/widget.js`. `cast call <App> "request(string[],(string,string)[])" '["widget.js"]' '[]'`
shows the `Content-Type`. The host page opened in a browser: every mount of step 4 in its state,
both themes. One claim sent from the dapp, the host page reloaded, and the totals line and that
recipient's status follow. The handoff carries the output and what was seen, state by state.

### Step 8 — Size and clean

`wc -c app/dist/widget.js` at most 10,240, recorded with the headroom. `make dapp-nodev && make
chunks && make chain-doc`: the `inflated sha256` equals the build's, and raw, gzip, `html()` bytes
and the chunk count are recorded again — the page now carries the widget inline. Then criterion
11's list in full.

### Step 9 — Docs

`AGENTS.md`: § The dapp gains the widget's bullet (the reads, the provider rule, the budget, the
host page, that it agrees with `Model` by test) and loses "prints `widget status 404` until M02
ships a widget" from § Gotchas; § The contract-hosted dapp says `make chunks` uploads both. The
handbook's `docs/dapp-port.md` gets the widget's line at `a5ab262`.

## Acceptance criteria

1. `App.request(["widget.js"])` answers `200`, `application/javascript`, and bytes equal to
   `app/dist/widget.js`; `make chain-doc` prints matching `widget sha256`.
2. `wc -c app/dist/widget.js` ≤ 10,240, and the build exits 1 on a planted pad (test and rehearsal).
3. `grep -cE 'eth_sendTransaction|eth_requestAccounts' app/src/widget.js` prints 0;
   `grep -c eth_call` prints at least 1; `grep -c localhost app/dist/widget.js` prints 0 on the
   non-dev build.
4. The host page shows every state of step 4, in both themes, recorded in the handoff.
5. `node --test test/*.test.mjs` passes with `test/widget.test.mjs`'s twelve, the docs test and the
   build test added; nothing removed or weakened.
6. `#/docs#widget` shows the live sheet for the featured drop and both snippets, the `data-rpc` one
   first, with the build's `integrity` value.
7. Criterion 10 re-measured and recorded; criterion 11 in full; `git diff --stat origin/main -- src/`
   is empty.

Milestone criteria closed: 1 (the widget half), 6 and 7 (the widget's part) and 9. Criterion 10 is
re-measured and 11 holds.

## Out of scope

- A compact variant. Rake has one; the brief gives Drop one sheet. Add it when a host asks.
- Recipient rows in the widget. The brief's sheet has totals and the viewer, not the table.
- A published widget URL, mirroring, the gateway exercised — M04 and M05.
- Bringing `app/build.mjs` level with Rake's or `shared`'s split build. Worth its own issue.
- Any change to `src/App.sol`; `lock()`.

## Open questions

1. **The mount.** The brief's snippet puts `data-drop` on the `<script>` tag; Rake moved to a
   `<div>` per mount plus one script, which allows several widgets a page and one `integrity`
   value. Default: Rake's form with the brief's attribute names. The brief is frozen, so the
   difference is recorded as a finding in `docs/ROADMAP.md` by this task's PR.
2. **The link.** The brief calls *open the drop →* the widget's one control; Rake made its link
   opt-in (`data-link`), because the script cannot know which copy of the dapp a host trusts.
   Default: Rake's opt-in, recorded with question 1. Denizen may rule the brief's always-on link.
3. **Past the deadline, not strict.** The page warns in amber that the owner may sweep. The widget
   has one line. Default: the viewer's status stays *claimable* and the totals line gains nothing;
   the sweep warning is the page's to give.
4. **A token whose `symbol()` or `decimals()` fails.** Default: the amounts print as raw integers
   with no symbol and the sheet still renders. A test covers it.

## Context

- Decisions 9, 19, 24, 29 in `docs/ROADMAP.md`; the design brief § 4.8; milestone criteria 6, 7, 9.
- Rake's widget history, for why it is shaped as it is: `rake` `m02-t05` and commit `ff092c7`
  (the snippet names the gateway and pins its bytes).
