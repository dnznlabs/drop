# Brainstorming reference set

Pre-implementation material for Drop: the project overview, the design brief, and the UI mockup with
its source parts. Received from Denizen on 2026-11-10 (files dated 2026-11-08) and frozen as received;
edit nothing here. Decisions made from it belong in [`../ROADMAP.md`](../ROADMAP.md) § Decisions and
the real docs.

## What is what

Read in this order. Where two disagree, § Conflicts says which wins.

| File | Role |
|---|---|
| `PROJECT_OVERVIEW.md` | **Product spec.** Problem, goals, non-goals, user stories, what has been decided (§ 5), open questions (§ 6), constraints, prior art, definition of done (§ 10). Authoritative for the contract. |
| `DESIGN_HANDOFF.md` | **Design brief.** Hard constraints, DNZN Base inheritance, shell, pages, the claim panel's states, the roster, the mark, the widget. Authoritative for the UI. |
| `design/drop-dapp.html` | Mockup v0.1, assembled. Open in a browser; hash-routed; three demo identities in the who-pill. Source of truth for layout, copy and states. |
| `design/src/{shell.html, theme.css, drop.css, app.js}` | The mockup's parts, as the overview § 9 lists them. `build.mjs` was not in the handoff folder; the overview says it is Runner's, and this repo's `app/build.mjs` is the fragment's. |

## Lineage

The mockup was built on the *shipped* Rake app (`dnznlabs/rake` `app/src/`) by way of Runner's mock:
DNZN Base v1 `theme.css` verbatim with the accent hue moved from 230 to 190, and one script in Rake's
idiom (`ext()`, `tx()`, `wctl`/`sctl`, `#txs`, visitor/owner/vault views). The scaffold this repo starts
from is the `onchain-dapp` fragment in `../shared/templates` layered with `../design-base`, with Rake's
`App.sol`, `eth.js` and dev-chain tooling carried at `7681d35` (see `ROADMAP.md` § Order). M02 ports
the rest of the idiom from Rake rather than from the mockup's inlined copy of it.

## Conflicts

Places where the spec disagrees with itself or with a sibling's standing ruling. Each is either ruled
in `ROADMAP.md` § Decisions or open as a `decision` issue there.

1. **Entry lifecycle.** § 5 fixes `Entry { to, amount, claimedAt, revoked }` and says "claimed is
   final", `add` "reverts on an existing address" and `set` on a claimed entry reverts. § 5 also says
   `credit` "increments the entry" and § 4 has Runner crediting a runner "on each successful run"
   so the runner "claims once for everything". Those cannot both hold: after the first claim the
   entry is terminal, so the second credit has nowhere to go, and the same recipient cannot be
   listed again next season without a new drop. Ruled before M01 (`ROADMAP.md` decision issue).
2. **Revoked rows.** § 5 says a revoked entry "stays in the table, marked, as the record" and that a
   revoked address "can be re-listed with `add`", while the same section says enumeration is "an
   enumerable set … swap-and-pop on revoke" and `add` refuses an existing address. One of the two
   models has to go; folded into the lifecycle ruling above.
3. **Owner as an immutable arg.** § 5 lists "Immutable args: token, owner" and § 4 has the owner
   transferring ownership. The owner is storage; only the token is immutable.
4. **Ownership transfer.** § 4 and § 5: "immediate", behind the page's acknowledgement-and-hold.
   Rake ruled two-step on 2026-10-27 (`rake` decision 21) and Runner inherited it on 2026-10-30
   (`runner` decision 4) for a reason the overview does not weigh: the page's acknowledgements
   protect only callers who use the page. Raised as a decision before M01.
5. **Deployer.** § 10 says "Deployed via SafeSummoner". Rake superseded SafeSummoner on 2026-10-30
   (`rake` decision 33: Arachnid's keyless deterministic-deployment proxy). Drop inherits 33; the
   line here is not re-ruled.
6. **Name.** § 6 lists "Drop" as a working name "that collides with everything" with nine
   alternatives. Denizen created the repository as `dnznlabs/drop` with the description
   `DNZN // DROP` on 2026-11-10; the roadmap reads that as the ruling and records it as such.
7. **Factory fee on `create`.** § 6 defers to "Rake's precedent". Rake has none: `rake` decision 1
   put no fee or tip in the contract and Runner's decision 2 followed. Drop inherits both; the
   question is closed, not open.

## Gaps

Things the spec does not say that a plan has to. Each lands in a milestone or a task, not here.

- **`Entry.amount` is `uint96`** — about 7.9 × 10²⁸, which is 79 billion units of an 18-decimal
  token. Fine for ETH and GRIT; too small for a token with a large supply. Decided with the lifecycle
  (conflict 1), since the packing changes with the model.
- **Credited funds and the owner's powers.** `freeze` cuts operators off and `revoke`/`sweep`
  reach credited entries like any other (§ 5, "the drop's owner is sovereign over its unclaimed
  funds"). For Runner that means a queue's reward guarantee is only as good as the drop's owner, and
  a frozen drop makes every `credit` — and so every `execute` that pays through it — revert. Not a
  Drop defect; a condition on the integration that Runner's docs and `#/docs` § Operators must state.
- **Batch cap on `add`/`revoke`** and **`snapshot(offset, limit)` page size** are measurements, not
  rulings: M01 measures gas per entry and M02 picks the chunk and page sizes from it.
- **`deadline` after create.** § 4 sets it at create; nothing says whether the owner may extend or
  clear it. The plan takes the smaller surface — immutable from create — unless ruled otherwise.
- **The roster.** The brief's signature element (§ 5) is a grid of square cells per recipient, on the
  landing, the drop page, the list rows, the widget and the mark. Denizen's note on 2026-11-10: the
  boxes "look lame" on the drop page and the landing and need a pass. Open as a `design` issue; the
  mark in this repo's `layout.html` is the brief's until that closes.
