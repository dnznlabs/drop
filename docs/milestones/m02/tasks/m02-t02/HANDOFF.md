# m02-t02 — handoff

PRs: #52, #53, #54, and the one that carries this file · 2026-12-06

Every write the contract has is sent from the page through one path, `tx()`: an `eth_call` preflight
on the exact params, then `eth_sendTransaction`, then the receipt, then a re-read of the chain pinned
to the receipt's block. `#/create` deploys a drop at a predicted address; the owner's section adds,
sets and revokes by pasted list, seeds, sweeps, sets operators, freezes, and transfers or renounces;
a recipient claims from the panel; the alpha marker is in the header, the hero and the footer.

The task grew past its plan in three ways, each on the Product Owner's word during the build, and
each is under § Deviations: Rake's read layer was ported whole, the drop page was reordered with a
paged recipients table and a lookup, and the contract changed twice (decisions 27 and 28).

**Where the figures come from.** Everything below was measured on **2026-12-06** on the commit that
carries this file, through `devbox run --`, against the dev chain on port 8545 (`chainId` 31337)
after a fresh `make deploy`. A row that was not re-run on this commit says so.

## Acceptance criteria

| # | Result | Measured |
|:--|:--|:--|
| 1 | met | Eleven writes landed `status 0x1` from the dev build; hashes in § The recorded run. A create on a used salt left Deploy disabled and sent nothing |
| 2 | **not re-run** | The paste editor's colours and the 215-line two-batch `add` were exercised during the build, not on this commit. `Model.chunk` is pinned in `test/model.test.mjs` |
| 3 | met in part | `grep -c 'arrives in the next task'` → 0; a claim landed and the panel read `claimed` after it. The `PayFailed` sentence was **not re-run** on this commit |
| 4 | met | `'v0.1'` → 0, `VERSION` → 0, `act accordingly` in `layout.html` → 1, `alpha` in `index.html` → 2, `.alpha` in `drop.css` → 4, `theme.css` equal to the mockup's |
| 5 | **differs** | `grep -c 'function ' app/src/model.js` → **21**, not 11: the read layer's helpers and the `set`/`revoke` parsers live in the model. `node --test` → 240 pass, 0 fail |
| 6 | met | `MockVault` in `Mocks.sol` → 2, `VAULT_SALT` in `mk/15-seed.mk` → 2. The `isOwner` reads were **not re-run** |
| 7 | met | `const send` → 0, `eth_sendTransaction` → 1 (inside `tx()`, line 482), `async function tx(` → 1 |
| 8 | met in part | `async function nameSweep` → 1. The anvil name-field line was **not re-run** |
| 9 | met, with one count changed | `forge build --force` prints `Compiler run successful!`, no `Warning (`, no `warning[`. `forge test` → **66** passed in 5 suites, not 64: decisions 27 and 28 added tests. `forge snapshot --check --no-match-test 'testFuzz_'` exit 0, no `Diff in`. `forge fmt --check` prints nothing. `forge lint` was **not run** |
| 10 | recorded | `make dapp-nodev`: raw 146,557 · gzip 44,719 · `ceil(44719 / 24000)` = **2 chunks**, 3,281 bytes under the third. The dev build is 147,645 / 45,114 |
| 11 | **differs** | The diff against the baseline names far more than step 10's files, for the reasons under § Deviations. `AGENTS.md` greps: `tx()` 2, `cap` 5, `isOwner` 2, `alpha` 3 |

## The recorded run

One drop, created from `#/create` with salt #4 and driven through the page by a headless browser
with `?rpc=&from=`. Each hash and status was read from the chain, not from the page; after each
write the four ticks under the bar were compared with `cast balance` and `allocationOf` for the
three rows, and agreed every time. Accounts are anvil's keys 0 to 4.

Drop: `0x0deB8A45A6687dB3ad70B579503E9d8CAB1Fc276`, the address `#c-predict` showed before sending.
Salt #1 was already used by the seed: the page said *a drop already exists at this address for salt
#1*, Deploy stayed disabled, and no `eth_sendTransaction` left the page.

| Write | From | Block | Hash | After, on the page and from cast |
|:--|:--|:--|:--|:--|
| `create` (strict off by default) | 0 | 30 | `0x1e9c0777d53800b0a1f70d11e35f4ca8f8c8d57fd8b1b931657cbcb04199ec49` | all four ticks zero |
| seed 0.05 ETH | 0 | 31 | `0x40ed65078bfe3edac3ff821fe8de9056355a4c97abf22fa6b08e09e14a6575c5` | surplus 0.05, funded 0.05 |
| `add` three rows of 0.01 | 0 | 32 | `0xea63c1a71a8b2de01a68d953528d9ae519a7941110b6046dd6f239d42579d578` | unclaimed 0.03, surplus 0.02 |
| `set` two rows, one up and one down, one transaction | 0 | 33 | `0x81f06f60e0d0a782d35227ebbedf98d4bbd242c2be4b9a0ce0aad23d9da74ff4` | rows 0.02 / 0.005 / 0.01; unclaimed 0.035 |
| `revoke` one row | 0 | 34 | `0x0115c279d108c8aaa582760c9ba737d3c965c84280a6c74ba304a4bbe9ff8b7f` | third row 0 with `revokedAt` set; unclaimed 0.025 |
| `claim` | 1 | 35 | `0xea24b37bd0fd6759a3004d7f649f8eaff721f34e4543681bd1765199fe12b88f` | claimed 0.02, balance 0.03 |
| `setOperator(key 4, true)` | 0 | 36 | `0x1c24cf42b66de71ec2a937910ab81e90e281ad15398b62114beb32f7a8ee34c7` | `isOperator` → true |
| `sweep` the surplus | 0 | 37 | `0xf1d1cc5cf5352c8a94e460e62d61cbe6ca08cc92f45ad6bc918ec6208cc236dc` | surplus 0, balance 0.005 |
| `transferOwnership(key 4)`, three acknowledgements, hold | 0 | 38 | `0x15eb005b6eed8ebbcfb0f3b4ff80bdff45ef906ff71f3cf9761bf0760a1b5438` | `pendingOwner` → key 4 |
| `acceptOwnership`, hold | 4 | 39 | `0x1a7bca5fefe6296e83e4cf43447f8010d01fc4afa26d0b38b37eb71c5c61bafe` | `owner` → key 4 |
| `freeze`, two acknowledgements, hold | 4 | 40 | `0x03336b8ad2c4ff19d152c67a0fd878a2556f9619c10619562f07ea423758cc86` | `frozen` → true |

The browser console logged no error across the run. `claimFor` and renounce were not in this run.

## Deviations from the plan

1. **Rake's read layer, ported whole** (`0f05730`, `207b5ab`, `20e24c1`). Every read goes through the
   page's own endpoint; activity is the last 24 hours first, with `load older` below it; a wrong
   chain is a bar, not a refusal; the network menu and the refresh stamp are Rake's. The checklist of
   what was taken, at which Rake commit, with which tests, is the handbook's `docs/dapp-port.md`.
2. **The drop page reordered** (`d0b0f1b`, `b329c31`): facts above the bar, a paged recipients table
   with an address lookup that reads `allocationOf`, and the owner's writes in one section. `set`
   and `revoke` take a pasted list judged row by row against the chain, as `add` does. The landing's
   featured block lists no recipient rows.
3. **`claimFor` is the owner's alone** (decision 27, `ec9a365`, #54). A renounced drop therefore has
   no push path, and the renounce acknowledgement says so.
4. **`set` takes lists** (decision 28, `67fd7d9`, #54), judged on the batch total. The page sent the
   single-row form until this PR, so `set` from the page reverted on `main` between #54's merge and
   this one. `test/docs.test.mjs` now fails on any `sig:` the contract does not have.
5. **Amounts accept `.5`** as well as `0.5`.

## Decisions

27 and 28 are in `docs/ROADMAP.md` § Decisions with their reasons and what was rejected. Lakos's
second finding on #54, whether operators should also be able to call `claimFor`, was not ruled;
owner-only stands until it is.

## Discoveries

- **A stale dev chain hides a contract change.** `make deploy` against a chain that already holds the
  factory reverts with `CreateCollision`, and the page keeps working against the old contract. Pass
  a fresh `FACTORY_SALT` and `APP_SALT`, or restart `make serve`.
- **`set` cannot be vault-batched past the cap**, as `add` and `revoke` cannot: a vault submits one
  transaction at a time, so the page refuses a paste longer than `S.cap` in the vault view.
- **Rows that give back are sorted first across batches**, because each transaction must leave the
  drop solvent on its own. Within one batch the order does not matter.

## Open questions

- #50: a running claimed total in `snapshot()`, so the figures hold past the first page.
- #27: `S.cap` is `add`'s measured figure applied to `set` and `revoke`, whose per-entry cost is
  unmeasured. The page says so beside the count.
- The page refuses an address on two lines of a `set` paste; the contract accepts it and the later
  amount stands. The page is the stricter of the two, on purpose.
- `MILESTONE.md` criterion 1 still says the landing shows "its first three recipient rows". It shows
  none, on the Product Owner's word; the criterion is the architect's to amend.

## For t03 and t04

- The activity list has no paging: a long history paints in full.
- `add`'s *already listed* check reads only the table's first 50 rows. `set` and `revoke` read each
  pasted address with `allocationOf` and do not have the gap.
- The shipped bundle is 3,281 bytes of gzip under a third chunk. The widget (t04) is a separate file
  and does not spend it; `#/docs` (t03) does.
- The browser harness used for § The recorded run is not in the repo.
