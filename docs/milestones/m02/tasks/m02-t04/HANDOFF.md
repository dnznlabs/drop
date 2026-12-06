# m02-t04 — handoff

Branch `m02/t04-widget` · 2026-12-06 · solo mode

`App` serves two documents: `html()` is the dapp, and `request(["widget.js"])` answers `200`,
`application/javascript` and the bytes of `app/dist/widget.js`. The widget shows one drop from two
reads at most (four for a token drop), in two forms (decision 32, ruled after the first build).
The default is the landing's featured block: name, chain · address, the tall bar, the four ticks
(claimed, unclaimed, surplus, funded), *N recipients* with *frozen* and *closed*, the viewer's
amount and status. `data-variant="compact"` is name, a thin bar and *N recipients · X of Y claimed*.
Both link *view the drop →* and carry no alpha mark. It never writes. The build refuses it above
10,240 bytes; it is 9,926. `#/docs#widget` has full and compact side by side and both snippets. Nothing under `src/` moved.

**Where the figures come from.** Measured on 2026-12-06 on this branch's working tree, through
`devbox run --`, against the dev chain already running on port 8545 (`chainId` 31337), after one
`make deploy` on it. The chain had been deployed to before, so its clock is about four hours ahead
of the wall clock (see the strict state below).

## Ported from Rake

All from `dnznlabs/rake` at `a5ab262`.

| File | Taken | Drop's |
|:--|:--|:--|
| `app/src/widget.js` | the IIFE, mounts by attribute, one injected stylesheet, host font and ink, the luminance guess, `esc` (bidi), the bounded decoder that answers `null`, the provider rule, the `http(s)` link check, full and compact, retry | the reads (`snapshot(0, 0)`, `allocationOf`, `decimals`, `symbol`), the sheet, the status, the amounts, `dp-` prefix, `window.DropWidget` |
| `app/build.mjs` 142–194 | the widget built before the page, `WIDGET_MAX`, the SRI substitution, the host page copied, nothing written on a refusal | `substitute()` factored out of the page's inline pass so each refusal names its file |
| `scripts/forge/Chunks.s.sol` | whole | `MAX_CHUNK` stays a constant: Rake's env read serves its runbook, which Drop lacks |
| `app/src/host.html` | the four host styles, port 9, mounting by hand after `predict` | the mounts; every address read from the chain |
| `test/widget.test.mjs` | the unwrap, the colour and bidi checks | the twelve cases of step 6 |
| `widgetDocs()` | `data-rpc` snippet first, wallet second, `integrity` + `crossorigin`, the gateway `src` | no preview input: the live sheet is the featured drop |

**Decision 32.** The first build (8,697 bytes) was one sheet, the link opt-in, the word *alpha* in
its footer, as TASK.md said. Denizen ruled the full form, the compact form, the link always on, and
no alpha mark. The figures below from before the ruling are marked *pre-32*; the node suite, the
build and the host and docs runs were repeated after it.

## Acceptance criteria

| # | Result | Measured |
|:--|:--|:--|
| 1 | met, pre-32 | `make chain-doc`: `widget status 200`, `widget bytes 8697`, `widget sha256 7d300e17…2986fead77`, equal to `sha256sum app/dist/widget.js`. `cast call <App> "request(string[],(string,string)[])(…)" '["widget.js"]' '[]'` → `200`, `("Content-Type", "application/javascript; charset=utf-8")` |
| 2 | met | `wc -c app/dist/widget.js` → 9,926, 314 under (8,697 pre-32). `test/build.test.mjs` pads a copy of `app/` past the budget: exit 1, `the widget is … bytes, … over the 10240-byte budget`, no `dist/` written |
| 3 | met | `grep -cE 'eth_sendTransaction\|eth_requestAccounts' app/src/widget.js` → 0; `grep -c eth_call` → 3; `grep -c localhost` and `grep -c 127.0.0.1` on the non-dev `app/dist/widget.js` → 0, 0 |
| 4 | met, one state by a set clock | § The recorded run |
| 5 | met | `node --test test/*.test.mjs` → 254 pass, 0 fail: the 240 plus twelve widget, one docs, one build. Nothing removed |
| 6 | met | Headless Chromium, `#/docs#widget`: the featured drop full and compact side by side, each linking `#/drops/<featured>`, then the `data-rpc` snippet, then the wallet form, both with the build's `integrity` |
| 7 | met in part | Criterion 10 below. Criterion 11: `forge build --force` no `Warning (`, no `warning[`; `forge fmt --check` nothing; `forge lint` 0 `warning[`; `forge test` 70 passed; `forge snapshot --check --no-match-test 'testFuzz_'` exit 0; `FORGE_SNAPSHOT_CHECK=true make test` exit 0; `git status --porcelain` shows only this task's files. `git diff --stat origin/main -- src/` empty. **Not run:** the 31338 deploy, a deploy on a fresh chain |

## The recorded run

*Pre-32.* Repeated after the ruling: every mount on the host page in both forms and both themes, no
page error; the strict drop now reads *closed* by the wall clock too, which has caught up.

`http://localhost:3000/host?rpc=http://127.0.0.1:8545`, headless Chromium, 1100 px. Each mount's
text, as painted:

| Mount | Theme | Painted |
|:--|:--|:--|
| dark dex, `data-for` the open row | dark (guessed) | `Ξ0.5000 claimable` in the accent |
| light saas, no `data-for` | light | totals only |
| serif, `data-for` the claimed row, `data-link` | light | `Ξ0.2500 claimed`, `open the drop →` |
| revoked row | both | `revoked` in amber |
| the owner, unlisted | both | `not listed`, dim |
| strict drop, its listed row | both | `Ξ0.0500 claimable` by the wall clock; `· closed` and `closed` in red with the browser clock set to the chain's |
| `0x…dEaD` | both | `nothing is deployed at 0x0000…dEaD on anvil · retry` |
| `data-rpc` port 9 | both | loading, then `could not read drop 0x414a…def6 on anvil · retry` |
| no `data-rpc`, no wallet | both | `no wallet and no data-rpc — nothing to read this drop with · retry` |

Every theme guess was right: the dark host and the dark states panel took `dp-dk`, the rest did not.
No page error.

**The strict drop.** Wall clock 1,796,561,195; chain 1,796,575,564; the drop's deadline
1,796,571,961. The contract says expired and the wall clock says three hours to go, because repeated
`make deploy`s have moved this anvil's clock ahead. The widget judges by the wall clock, as step 1
says, so it painted *claimable*. With `page.clock.setFixedTime` at the chain's time the same mount
painted `closed`. On a public chain the two clocks agree to a block; a fresh dev chain gets there an
hour after its seed. Test 7 holds the logic to `Model.verdict`.

**A claim.** The dev dapp at `?from=0x90F7…b906`, the featured drop, *Claim (1 transaction)*:
`done. Ξ0.5000 went to 0x90F7…b906`. The host page reloaded: the totals line went from
`Ξ0.2500 of Ξ0.7600 claimed` to `Ξ0.7500 of Ξ0.7600 claimed`, and the bar's fill with it. The
dex mount's `data-for` is the first row with something left, so it moved on to the rejecting
recipient's `Ξ0.0100 claimable`; `#/docs#widget`'s live sheet read the same totals.

## Size — criterion 10 (pre-32)

`make dapp-nodev && make chunks && make chain-doc`: `inflated sha256` `8124e618…0313773c` equals
`sha256sum app/dist/index.html`.

| | bytes | t03 |
|:--|--:|--:|
| raw | 186,399 | 174,589 |
| gzip payload | 58,094 | 53,611 |
| `html()` | 78,137 | 72,161 |
| chunks | 3 (24,000 · 24,000 · 10,094) | 3 |
| widget | 8,697 raw, 1 chunk | — |

The page carries the widget inline for the live sheet, which is most of the +11,810 raw.

## Open questions, as defaulted

1. **The mount** — Rake's `<div>` per mount with the brief's names, plus `data-for`. Recorded as
   `docs/ROADMAP.md` finding 2.
2. **The link** — ruled always-on (decision 32); `data-link` now only names another copy.
3. **Past the deadline, not strict** — the status stays *claimable*; the totals line gains nothing.
4. **A token whose `symbol()` or `decimals()` fails** — amounts print as the grouped raw integer with
   no symbol; test 8 covers it. A `bytes32` symbol (old tokens) reads as a failure, so the same.

## Deviations

- The status set has a seventh case, `short` (*claimable · drop short*, amber), because `Model.verdict`
  has it — an entry the drop no longer covers after a sweep — and test 7 compares the two key for key.
- A claimed entry shows the claimed amount beside *claimed*; a claimable one shows what is left. No
  case shows the total.
- *claimed in part* reads `claimed in part · claimable`, with what is left.
- `theme.css` keeps Rake's `#wdg.rk` and `.wdgrid .rk` rules; the base is not this task's to edit.
  `drop.css` adds `.wdemo .dp`, pointing the widget's three colours at the page's, so the live sheet
  follows the theme toggle.
- `mk/20-dapp.mk` passes `STRICT_SALT` to the build, for the host page only.
- The snippet's `src` is `https://drop.dnzn.dev/<chain>/widget.js`, Rake's form. It resolves once M05
  publishes it; until then the snippet is right in every byte but the host.

## Added in review

Asked for by Denizen in the same session, after the first build:

- No *read-only* line and no *claims happen on the contract's own page* in the widget; the drop
  page's after-claim line no longer calls a claim final, since `set` or `credit` can add to the entry.
- The owner's manage header links *get the widget →* to `#/docs#widget/<drop>`, and the widget
  section takes that drop, or one typed into Rake's preview field, in place of the featured one.
- A *big table* fixture in `Seed.s.sol` (`BIG_SALT`, low 12 bytes 4): 1,000 rows, 300 claimed, 10 in
  part, 100 revoked. It showed the activity list unpaged (about 48,000 px): the list is now paged 50
  events at a time, and the recipient table's pager is drawn above and below the list as well.
- 14 px under the recipient lookup.
- From Lakos's review: every amount the widget paints is escaped (`A` in `paint`), since a token's
  `symbol()` is its deployer's text; the page's `esc` drops the bidi controls as the widget's does
  (Rake's R15, its page half); and both write the controls as `\u` escape text, as do the tests.

## Not done

- The handbook's `docs/dapp-port.md` line for the widget at `a5ab262`: another repository, not
  edited from this branch.
- The 31338 deploy and a deploy on a fresh chain (criterion 11's last clause).

## Open

- Whether the widget should read the latest block's timestamp for "now" (one more read, the page's
  rule) instead of the wall clock. Step 1 says no; the dev chain is the only place it shows.
