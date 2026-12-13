# m02-t03 — handoff

Branch `m02/t03-docs` · 2026-12-06 · solo mode

`#/docs` is the article, on Rake's skeleton: the rail and seventeen sections from one list, the
Disclaimer first, § Economics with a support form that pays DNZN's distribution on Rake through `tx()`, two
figures, the `Entry` and `Snapshot` declarations pinned to `src/Drop.sol`, and a closing § Contracts
with the chain table. `#/docs#<section>` is the same route. Nothing under `src/` moved.

The text is a draft for the Product Owner's rewrite (decision 18). The tests pin facts and
structure, not sentences.

**Where the figures come from.** Measured on 2026-12-06 on this branch's working tree, through
`devbox run --`, against the dev chain already running on port 8545 (`chainId` 31337). The chain
was **not** freshly deployed: `make dapp-nodev && make chunks && make chain-doc` ran against the
`App` already there, so criterion 10's "after `make deploy`" was not re-run as written.

## Ported from Rake

`dnznlabs/rake` at `a5ab262`, `app/src/index.html`:

- `docs()` 3129–3223: the frame, the section order and headings, the Disclaimer's three paragraphs,
  the Overview's paying-in note and links line, Economics, Credits, and § Contracts.
- `contractChains`, `CTAB_HEAD`, `contractRows` 3066–3077, without `DEPLOYED`: Drop has no address
  of record yet, so a row carries addresses only for the chain the document was built for.
- `giveBind` 3224–3238. Changed: the button is never disabled for a missing wallet, because `tx()`
  already refuses with a sentence; and the form is painted by `giveLoad()` after a read.
- `test/docs.test.mjs` 88–124: the sections test and the Disclaimer test, adapted.

Rake's prose stayed in Rake except where the two contracts do the same thing in the same words
(the immutability paragraph, Credits, the upgrade and reporting lines in Limits).

## Acceptance criteria

| # | Result | Measured |
|:--|:--|:--|
| 1 | met | Headless Chromium, dev build: the landing carries one `a.alpha`, the line under the nav; each of the 17 rail links scrolled its heading to the top of the viewport (the last to 141 px, the page's end) with no repaint of the article; `#/docs#disclaimer` and `#/docs#economics` opened cold landed on their headings; the nav link is `on` and the stamp hidden |
| 2 | met | `node --test test/*.test.mjs` → 240 pass, 0 fail: the 231 plus nine |
| 3 | met | § The corrections, below |
| 4 | met | § The recorded run. `grep -ciw tip app/src/index.html` → 0 |
| 5 | met | With `claimed` misspelt in the page's `STRUCTS`, `test/docs.test.mjs` → one failure, naming the struct test; reverted → all pass (rehearsed before the later text edits) |
| 6 | met | `inflated sha256` `e11ded15…65472af6` equals `sha256sum app/dist/index.html`. Raw 174,589 · gzip 53,611 · `html()` 72,161 · **3 chunks** |
| 7 | met in part | `forge build --force`: no `Warning (`, no `warning[`. `forge fmt --check`: nothing. `forge test`: 69 passed in 5 suites. `forge snapshot --check --no-match-test 'testFuzz_'`: exit 0. `git diff --stat origin/main -- src/`: empty. **Not re-run:** `forge lint`, `FORGE_SNAPSHOT_CHECK=true make test`, a fresh `make deploy`, the 31338 deploy |

## The corrections

Each row of the plan's table, against `src/Drop.sol` through `docs/REFERENCE.md`:

- Disclaimer: first section; alpha, reviewed not audited, no warranty, immutable, the removal rule.
- `claimFor`: owner only, pays the listed address; a renounced drop has no such path (§ Claiming, § Ownership).
- Claiming: an entry has a total and a claimed part and a claim pays the difference; claimable again after a raise or an operator's payment.
- Creating: the `strict` choice, made once, needing a deadline.
- Listing and changing: all three verbs take lists; `set` takes totals and lets the later of two stand.
- Gas: 69,043 per new entry and 13.9M for 200 from `docs/REFERENCE.md` § Gas; the cap formula with `model.js`'s 66,000 and 69,643, 214 at 30M. **The plan's 69,031 and 69,631 were stale**: #50 added 12 gas an entry.
- Revoking: the row stays, `add` refuses it, `set` re-opens it, the claimed part is never taken back.
- "surplus" throughout; "free balance" appears nowhere.
- Ownership: two steps; the zero address renounces in one.
- Limits: points at `SECURITY.md` and the advisory form.
- For developers: the two declarations as declared.

## The recorded run

Dev build, `?rpc=http://127.0.0.1:8545&from=<anvil key 0>`, headless Chromium, both colour schemes.

- **The support form pays DNZN's distribution on Rake**, `0xB611Ff193DA8Fa9391C0A3DAa29C3c9a0F4D5199`,
  ruled by the Product Owner on 2026-12-06 after the first build paid the featured drop. It is
  offered only where that address has code, so on anvil the section reads "The support form is not
  available on anvil: DNZN's distribution is not deployed here." and shows no form.
- With `eth_getCode` answered as non-empty for that address (intercepted in the browser), the form
  appeared and a Ξ0.01 payment landed: transaction
  `0xa5874191421a70ab9f141ff61245025bf243dfeb2a260708c5f34c628cc19737`, block 17, status line
  `send · received — thank you`, and `cast balance` of the address read 0.01 ETH after it. On anvil the address has no code, so
  this proves the path through `tx()` and nothing about Rake.
- No console or page error in either scheme. The two figures were read from screenshots in both.

## Size

| | bytes |
|:--|--:|
| raw | 174,589 |
| gzip payload | 53,611 |
| `html()` | 72,161 |
| chunks | 3 (24,000 · 24,000 · 5,611) |

`addChunk` gas on anvil: 5,283,126 · 5,283,306 · 1,314,165, then `setChunks` 61,447. This task cost
23,425 raw and 7,613 gzip over `main`'s 151,164 / 45,998. The third chunk has 18,389 bytes of room,
which is what `m02-t04`'s widget section draws on.

## Deviations

0. **Two rulings during the build** (2026-12-06): the support form pays DNZN's Rake distribution,
   not the featured drop, replacing step 3's target; and the tag line was removed from the landing
   hero, where it repeated the line under the nav.

1. **Rake's skeleton, by the Product Owner's word** — the plan's amendment. Seventeen sections
   rather than the brief's sixteen: `fund` and `contracts` are added, `revoke` and `freeze` are
   paragraphs of `change`.
2. **The chain table follows `NETWORKS`**, eight chains with Arbitrum, not the brief's seven.
3. **One CSS rule in `drop.css`**: `.dtab tr.off`, which Rake's `theme.css` has and this base
   predates. A candidate for the shared design system.
4. **No `<ul>`** in § Claiming: Rake's article has none and the base styles none.
5. **The Disclaimer's review sentence** says what is true today — Slither on every change, the
   two-model review before mainnet — rather than the README's all-future wording. M03 changes both.
6. **`README.md` has no § Credits**, which Rake's has and keeps in step with its page.

## The Product Owner's review, 2026-12-06

Read on the dev build and changed on his word, in order: the tag line out of the hero; the support
form's target; fig 1 reduced to bare call names, redrawn as owner · operator · drop · recipient with
`credit(to, amount)` and `transfer asset`; fig 2's unclaimed part in the drop page's hatch; no
mention of Runner anywhere on the page (two landing strings went with it, and a test pins it); no
decision cited in the article (pinned); the listing section reworded so 214 reads as a
per-transaction size and not a cap on recipients; a multisig or DAO owner's own delays named in
§ Changing a drop; the article's heading is **Drop Claims**, docs only, as Rake's full name is.
He then accepted the text: "doc looks great - reads great. happy with it." The figures were
re-checked by screenshot in the light scheme only after these changes.

`docs/ROADMAP.md` M04 gains a multisig vault as a recipient claiming through a proposal.

Three more after that acceptance, also on his word: the landing hero is "Claimable on-chain drops."
with a three-sentence paragraph in Rake's register; the landing's claim card no longer says anyone
may claim for a recipient, and its header says four verbs; and **decision 30** — the footer and the
docs eyebrow name the build's commit, linked to its tree on GitHub, and the page no longer reads
`App.version()`. `app/commit.mjs` is state-collection's at `9238a84`. Measured on the dev build:
footer `dnzn labs · 3b58426`, link `…/drop/tree/3b58426`, eyebrow `docs · 3b58426`;
`make dapp-nodev CHAIN_ID=1` on this uncommitted tree exits 2, as it should. 240 node tests pass.
§ Size was re-measured after them, on the uncommitted tree; the `addChunk` gas figures there are
from the build before, and a build from the commit differs only in the hash it carries.

## Not done

- The org's dapp-port checklist line (step 8): another repository, left for a go-ahead.
- `forge lint`, `FORGE_SNAPSHOT_CHECK=true make test` and the two fresh deploys of criterion 11.

## Open

- Whether Drop targets Arbitrum (roadmap).
- A README § Credits to match the page.
