# Drop

<!-- Project-specific only. Org-wide rules belong in ../shared/ORG.md. -->

> `../shared` is an optional sibling checkout. Without it, only this file applies.

## Overview

A pull-distribution primitive: a **drop** (one contract address per owner, a factory clone) holds one
asset — ETH or one ERC-20 — and a table of **recipients** and amounts. The owner seeds it and lists the
table; each recipient sends `claim()`, which takes no value, no approval and no arguments, and receives
their entry in the same transaction. The table never promises more than the drop holds. The spec is
`docs/brainstorming/PROJECT_OVERVIEW.md`, the UI contract `docs/brainstorming/DESIGN_HANDOFF.md`,
and the plan `docs/ROADMAP.md`; where this file and those disagree, they win. Rake (`dnznlabs/rake`)
and Runner are the siblings: same factory pattern, same host contract, same dapp
idiom. Runner's queues are Drop's first operator.

## Repo Structure

- `src/` the contracts; `test/` their forge tests and the dapp's node tests; `scripts/forge/` deploy
  and upload scripts; `app/` the single-file dapp and its build; `mk/`, `procs/` the make targets and
  dev-chain processes, composed from the shared fragments; `tools/` dev scripts.
- `docs/ROADMAP.md` the milestones, decisions and findings; `docs/milestones/m<NN>/` one `MILESTONE.md`
  and its `tasks/m<NN>-t<NN>/{TASK,HANDOFF}.md`; `docs/brainstorming/` the frozen pre-implementation
  material; `docs/REFERENCE.md` the contract surface, from M01.

## Commands

`make help` lists them. The ones that matter: `make init` (after every clone, through
`devbox run --`, then check `.git/hooks/` holds `pre-commit`, `commit-msg` and `post-commit`), `make serve`,
`make test`, `make addresses`, `make dapp-nodev && make chunks`, `make chain-doc`, `make slither` (every result triaged in
`SECURITY.md`; the table and `slither.db.json` change together, and the target refuses when their counts
differ; regenerate with `devbox run -- slither . --triage-mode`, or replace one moved entry
from `slither . --json` as `SECURITY.md` says), `make mutate` (hours, never in CI; see below).

## Conventions

- **Solo, not GSD** (`docs/ROADMAP.md` decision 55, from M05). Product Owner Denizen rules, merges and
  signs; his Claude Code session plans, builds and writes the record. M01–M04 ran the roles loop —
  the architect (Lakos) wrote `ROADMAP.md`, `MILESTONE.md` and `TASK.md` and reviewed first, the
  engineer (Elanik) built from `TASK.md` and wrote `HANDOFF.md` — and their records stay as written.
  There is no `.planning/`; never run `init.sh --gsd` here.
- Task IDs are `m<NN>-t<NN>`, the directory is the ID, and `M01` in prose is `m01` in paths. Nothing
  else varies.
- Open rulings are GitHub issues labelled `decision` in the five-line form; takeaways from reviews are
  issues labelled `carried` plus the milestone that closes them; UI questions settled before M02 are
  labelled `design`. The record of a closed ruling is `ROADMAP.md` § Decisions.
- **Port from Rake, do not fork it.** `src/App.sol` and its tests, `app/src/eth.js`,
  `scripts/forge/DeployApp.s.sol` and `tools/chain-doc.mjs` are Rake's at `7681d35`, carried by the
  scaffold. The org's dapp-port checklist lists every dapp surface taken from Rake, at which
  commit, with its tests. Where the two projects share a further surface (the `tx()`/`ext()`/`wctl`/`sctl` idiom,
  `widget.js` and its build gate, `abi-vectors.sh`, the review method, the runbook shape), take
  Rake's file at a named commit and say which in the handoff. Rake-specific prose and decisions stay
  in Rake; a ruling Rake made that applies here is recorded here as inherited, with its number.
- Vocabulary, from the spec: **drop** (contract), **entry** (one allocation), **recipient**,
  **operator**, **seed / add / set / claim / revoke / freeze / sweep** (verbs). "Allocation" and
  "credit" are contract-level words and stay out of the UI's copy.
- `docs/brainstorming/` is frozen. A correction to it is a `ROADMAP.md` decision or finding, not an
  edit.

## Gotchas

- `.gas-snapshot` is tracked and CI runs `forge snapshot --check --no-match-test 'testFuzz_'` with no
  tolerance. Regenerate the same way — `devbox run -- forge snapshot --no-match-test 'testFuzz_'`
  after any change to `src/` or `test/`, through devbox only, after `forge clean` and
  `forge build --force`; the host's forge gives different numbers. **The two `testFuzz_` tests are
  excluded on purpose.** Their gas is a mean and median over 256 seed-drawn inputs and this repo pins
  no `[fuzz] seed`, so their rows reproduce only on the machine that wrote them: measured here, the
  unfiltered check passes under the default seed and diffs exactly those two rows under seeds 12345
  and 777, on identical code. This is not true of fuzz tests as such — `rake` carries eleven unseeded
  fuzz rows that hold under a changed seed — only of tests whose gas tracks the drawn input, and
  these two draw a variable number of operations. Rejected: a `[fuzz] seed`, which would freeze every
  fuzz test in the repo to one input set, M03's invariant suite included; and `--tolerance`, which
  blunts every row to keep two. **`--check` fails a row that is missing from the file** (measured,
  #15): it exits 1 naming the test, so the count is not what proves a row exists. CI's extra
  assertion guards the two things the check cannot see — a `testFuzz` row that crept back in while
  filtered out of the run, and the file drifting from the suite — and its row count is derived from
  `forge test --list --no-match-test 'testFuzz_'`, not hard-coded, since t03. The invariant suite's
  forty rows are kept (m03-t02): each records `runs`, `calls` and `reverts`, which held under seeds
  12345 and 777, so CI counts `^\s+(test|invariant_)` and `reverts: 0` is pinned for free. A
  `.gas-snapshot` regeneration now runs the invariant suite too: about 20 s on this host, about four
  minutes in CI, where the `test` and `gas snapshot` steps each run it.
- **`DropTest` is split** (m03-t02, #14): `test/DropHarness.sol` holds `setUp` and the helpers,
  `test/Drop.t.sol` the table's tests and `test/DropGuards.t.sol` the guards. The single contract had
  thrown solc 0.8.34's *Tag too large for reserved space* under a one-line edit; put a new test in
  the smaller contract or a new file rather than growing one back toward that limit.
- **Slither's compile rebuilds `out/` without the test artifacts**, so run `forge build --force` before
  any test count or `forge snapshot --check` that follows a `make slither`. It costs wall time, not a
  wrong answer: forge rebuilds what is missing. CI orders `slither` last for that reason.
- CI greps the build log for both `warning[` (forge lint) and `Warning (` (solc); the second was
  missing from the fragment and is what lets a solc deprecation through. Keep both.
- Run `forge build --force` immediately before any test count or `forge snapshot --check`, and never
  script `forge lint` ahead of either: after `forge lint` compiles an edited file the cache records it
  as built without writing its artifact, and the next `forge test` silently drops that file's suite
  (`rake` #17).
- A `git worktree add` checks out without `lib/`; run **`make setup`** in the worktree before the
  first `forge` command (`rake` #41). `build`, `test`, `serve` and `deploy` take `libs` as a
  prerequisite, which only *checks* that each path in `LIBS` is non-empty and stops with that
  instruction — it never updates a submodule, because they are pinned to a tag and a target that
  moved them under you is the failure this check exists to make loud.
- **Check that the hooks exist**, after `make init` and in any worktree (they share the main checkout's):
  `ls "$(git rev-parse --git-path hooks)" | grep -v '\.sample'` prints `commit-msg`, `pre-commit` and `post-commit`.
  A clone carries no hooks, so a tree without them commits with no size check and no betterleaks scan,
  silently; m03-t03 landed that way.
- `DeployApp.s.sol` requires `OWNER` and places `App` through the deterministic deployer, so the
  broadcast log records it as `CREATE2`; `mk/10-forge.mk` defaults `OWNER` to the dev sender and
  `addresses` reads both creation types. A real deploy exports `OWNER` and `APP_SALT`.
  `APP_VERSION` is `v1.0`, defaulted in `mk/10-forge.mk` and not in the script, which is Rake's.
- `make chain-doc` writes under `app/chain/` (gitignored), not forge's `out/`, which a build empties.
  It also reads `request(["widget.js"])` and prints the widget's status, bytes and sha256.

<!-- fragment: forge-anvil -->
## Contracts and the dev chain

- `src/` contracts, `test/*.t.sol` their tests, `scripts/forge/` forge scripts (`script` in `foundry.toml`).
- `src/Drop.sol` holds both contracts: `Drop`, the primitive, and `DropFactory`, which deploys the
  implementation in its constructor and creates PUSH0 clones through CREATE2. `snapshot()`,
  `allocationOf()` and `credit(address,uint256)` are fixed (M01 criterion 3, `docs/ROADMAP.md`
  decisions 1 and 25; decision 29 added `Snapshot.claimed`); a rename is a roadmap change
  (decision 6), not an edit. `strict` is chosen once at `create` and has no setter (decision 3).
  Both contracts answer a pure `version()`, `v1.0` (decision 31); Drop's sits at the end of the
  contract so that adding it moved no line Slither's triage names above it.
- `make addresses` lists `App` and `DropFactory`. The implementation is created inside the factory's
  constructor and is not a transaction in the broadcast log; read it with
  `cast call <factory> "implementation()(address)"`.
- `docs/REFERENCE.md` is the contract surface and `test/docs.test.mjs` fails when it drifts from
  `src/Drop.sol`; `tools/abi-vectors.sh` regenerates `test/fixtures/abi/` from `cast`, and the
  fixtures are never hand-edited.
- `test/invariant/` is the stateful suite (m03-t02, `rake`'s method at `76eeba1`): `DropHandler` wraps
  each of the drop's thirteen state-changing entry points in one function making one call, over four
  configurations (ETH and token, strict and not), one `Drop.inv.t.sol` contract each, ten properties
  each. Run it alone with `devbox run -- forge test --match-path 'test/invariant/*'`; `-vv` adds forge's
  call summary, whose `Reverts` column must read 0. **A handler function catches every refusal with
  `try`/`catch` and counts it**, because `fail_on_revert = false` discards a bubbled revert silently and
  a handler that reaches nothing reads as green as one that works; a caught refusal that is not one of
  `Drop`'s errors fails `afterInvariant`. Ghosts follow the spec, not the drop: a success the rules
  forbid leaves them unchanged so a property diverges. For drawn/accepted/refused counts per entry
  point over a whole campaign: `rm -f out/invsum.log`, run one property under `INV_SUMMARY=1`, then
  `tools/invsum.sh`. Its column names are positional: a handler function added later goes into its
  name list in the handler's selector order, in the same change. The budget and its measurements are the comment above `[invariant]`.
- `test/DropGas.t.sol` measures `add`, `set` (raising and re-opening) and `revoke`, the last two on
  rows listed in `setUp()` so the measured call finds them cold; `snapshots/DropGasTest.json` is its record, checked by
  `FORGE_SNAPSHOT_CHECK=true` in CI. A change to `Drop` that moves a figure re-measures, commits the
  file and updates `docs/REFERENCE.md` § Gas in the same PR. Its second contract, `DropPageGasTest`,
  records what a page of `snapshot` costs into the same group; `DropPageCapTest` runs the largest page
  under go-ethereum's `eth_call` cap, which § Gas states and `test/docs.test.mjs` holds `PAGE` under.
- `test/ClaimGas.t.sol` (`rake`'s `PushGas.t.sol` at `a5ab262`) pays a real Safe v1.4.1 and a real
  multisig.software vault clone out of an ETH drop, etched from `test/fixtures/bytecode/` at their
  mainnet addresses and held to their codehashes; `snapshots/ClaimGasTest.json` and `SECURITY.md`
  § ETH claims carry no gas cap are its record. The fixtures are never hand-edited:
  `BLOCK=26283809 devbox run -- tools/bytecode-fixtures.sh` rewrites them and must leave the tree clean.
- `make mutate` (`tools/mutate.sh`, from `rake`'s target at `a5ab262`) runs `slither-mutate` over
  `src/` against the whole suite, twice: `DropFactory` follows `Drop` in one file, and the tool
  silently skips the second contract in a file. Its logs land in `audits/mutation/<sha>/`, and every
  survivor gets a row in `SECURITY.md` § Mutation, either a test that kills it or the reason it is
  equivalent. It edits `src/` in place for hours, so run it in its own worktree and check
  `git status src` afterwards. `test/DropMutation.t.sol` holds the tests the m03-t03 and close-out campaigns added.
- `forge script` prints `Warning: Detected artifacts built from source files that no longer exist`
  when `out/` holds artifacts for a deleted source. It is neither solc's `Warning (` nor lint's
  `warning[`, no CI grep sees it, and one `forge build --force` clears it; do not widen the CI
  assertion for it.
- `mk/*.mk` hold the make targets, included in name order; `procs/*.yml` the `make serve` processes,
  merged in name order. `build`, `test`, `fmt`, `clean` and `deploy` are double-colon targets, so
  extend one by adding a recipe in a new numbered file rather than editing an existing one.
- `make serve` starts anvil and runs `make deploy`: every `scripts/forge/Deploy*.s.sol`, in name order.
- Addresses are read from `broadcast/*/<chain>/run-latest.json`, never hard-coded. `make addresses`
  prints them and flags any with no code on the chain.
- `lib/` are submodules pinned to a tag. `forge install` would move them.
- The toolchain is pinned in `devbox.json`; run forge through devbox. `forge build` must print no
  `warning[` and no `Warning (` line, and lint findings differ across foundry versions.

<!-- fragment: dapp -->
## The dapp

- `app/src/index.html` is the dapp: no dependencies, no network but this chain's public endpoint and
  the wallet's EIP-1193 provider.
  The build inlines `eth.js` (keccak and the ABI subset), `theme.css` and `layout.html` into it.
- `app/src/wallet.js` is shared's `templates/dapp/files/app/src/wallet.js`, **unmodified** (#45):
  discovery, the remembered pick, connect, disconnect, the chain-change reload and the menu's rows.
  `cmp` against the template must stay silent; a change goes to `shared` first and is copied back.
  The page reads it through `Wallet.acc()`, `chain()`, `connected()`, `provider()`, `readChain()`
  and `send()`, and asks the wallet itself only for the network switch. `test/wallet.test.mjs` is
  the template's too. It uses `Model.pickWallet` and `Model.storeKey`, carried in `model.js`.
- `theme.css`, `drop.css` and `layout.html` are the whole look. The script styles nothing: it emits
  classes and looks up ids, and state is a class (`warn`, `bad`, `err`, `on`), never an inline style.
  **One exception, and only this one:** the solvency bar's two span widths are inline percentages,
  because they are a value read from the chain rather than a state. Anything that *is* a state — the
  claimable dot's accent included — is a class.
- `app/src/drop.css` is what Drop adds to the base, inlined after `theme.css`: the solvency bar, the
  recipient glyph, the ticks, the claim panel and the drop page's own rules. The bar's height is
  `--bar-h` on `:root`, declared once so the look can change it in one place. The base already owns
  `.bar` for a taller segmented element, which is why the solvency bar sets `display` and `overflow`
  explicitly rather than inheriting them by accident.
- `app/src/model.js` holds every helper that touches neither the DOM nor a provider — amounts, an
  entry's verdict, solvency, the batch cap, ages — so `test/model.test.mjs` runs it under node and
  the build inlines it unchanged after `eth.js`. `Eth` is ambient in it, exactly as it is for
  index.html's own script: nothing reads `Eth` at module scope, and the test puts it on `globalThis`
  after importing. Anything the page concludes from what it read belongs here, not in a view; the
  decoded snapshot's and entry's field positions are named once, at the top of `index.html`, and the
  model takes named fields so there is no second place for them to drift.
- `app/build.mjs` offers `<NAME>_BLOCK` beside `<NAME>` for every contract a broadcast log created,
  so a `Created` scan has a `fromBlock` and genesis is not it. The block is joined to its contract by
  transaction hash and that join is not always sound, so a log with more than one creation — or with
  fewer receipts than transactions — yields its addresses and **no** block, and a bundle that needs
  one refuses by name with the reason rather than substituting a figure. Keep one creation per
  deploy script.
- `app/build.mjs` inlines `/*@inline file@*/`, substitutes every `__NAME__` token, strips the
  `/*DEV*/` fences unless `--dev`, minifies, and writes `app/dist/` (gitignored). It refuses to emit a
  bundle with an unresolved token, comments included. A deployed contract's token is its name,
  uppercased, between double underscores. Every token has a shape in its `SHAPES`, and a value that is
  not that shape, or a token with none, is refused (m03-t05); so is a name two broadcast logs create.
  `__DROP__`, the implementation, is in no log: the build computes it from `DROPFACTORY` and
  `out/Drop.sol/Drop.json`, so the bundle is built after `forge build` of the deployed source, and a
  wrong one makes the page refuse the factory at boot. The page holds every drop's code to a clone of
  it and computes `predict()` itself.
- `make dapp` is the dev build `make serve` hosts on :3000; `?rpc=<url>&from=<address>` sends without
  a wallet. Reads still go to `PUBLIC_RPC[chain]` (`127.0.0.1:8545` for 31337, `:8546` for 31338),
  so a second dev chain runs on 8546 as 31338, not on an arbitrary port. `?cap=`, `?prune=`, `?win=`
  and `?maxwin=` make anvil refuse `eth_getLogs` the way public endpoints do. `make dapp-nodev` is the bundle that ships.
- Every `<script>` stays inline and attribute-free: `src`, `type="module"`, `defer` and `async` are
  refused by the build (`app/inline-scripts.mjs`), because contract hosting breaks on them silently.
- The build minifier strips leading whitespace on every line, template literals included.
- gzip output depends on the node build's zlib. Build through devbox when the bytes matter.
- **The dev chain's clock moves, once per `make deploy`.** `mk/15-seed.mk` runs `evm_increaseTime
  $(EXPIRE_SECS)` (7,200 s) and `evm_mine` after the seed, guarded to chain ids 31337 and 31338, so
  the strict drop is past its deadline and the claim panel's *expired* state is reachable without a
  write; the featured drop's deadline is 30 days out and survives it. A second `make deploy` against
  the same chain moves it again. A public RPC has no such method, which is why the guard exists. The
  consequence for the page: `now` is the **max** of the latest block's timestamp and the wall clock,
  because an idle anvil is behind the clock and a moved one is ahead of it, and the contract judges
  by `block.timestamp`.
- **Every write goes through `tx()`** in `index.html`: an `eth_call` preflight on exactly the params it
  will send, so a refusal is `Model.revertMessage`'s sentence and nothing is sent; then
  `eth_sendTransaction` (its only call site); then the receipt. A wallet on another chain is refused
  before the preflight, by name. Revert bytes are read from `data`,
  never `message` — the dev `rpcProvider` throws the JSON-RPC error itself (`e.data`), a wallet wraps
  it one deeper (`e.data.data`), and anvil's `message` for a used salt is the four bytes as text.
  Owner writes are `wctl`, anyone's are `sctl`; a landed write re-reads the drop and its logs before
  repainting, never patching from the receipt. That re-read is pinned to the receipt's block and
  retried (`Model.settle`, from state-collection): an endpoint answers `latest` from a head that can
  trail the receipt, which once opened a just-created drop as "nothing is deployed there". Create
  changes the hash only after the receipt and keeps the landed line across it. A landed write also
  resets the owner's section (`resetOwnerUI()` in `reloadDrop`): the drawer and the accordions close
  and what was typed is cleared; a batch that stopped part-way keeps the editor. The operators
  accordion lists each operator the logs show with its own delete icon, and adds one address a call.
- **An entry's `allocated` is its total, claimed part included**, and `set` takes a total. The page
  never shows that total as if it were claimable: a row's figure and the claim panel's are what is
  left to take, an entry claimed in part says the claimed amount beside it, and the `set` editor
  labels each line's total, claimed and claimable-after.
- **Reads are the page's own, wallet or not** (Rake's read layer at `a5ab262`, its #375, #400 and
  #403): every read of this document's chain — state, code, headers, the head, the preflight, the
  receipt, names, the first history read — goes through `pageRead()`, this chain's `PUBLIC_RPC`
  entry. The wallet is asked for its accounts, its chain, `eth_sendTransaction`, `load older`, the
  `mine` scan, and the receipt once at the deadline; nothing else. `load older` and `mine` ask its
  `eth_chainId` first: on another chain the press reads the page's endpoint and `mine` is refused. A wallet on another chain costs
  the writes only, and `chainBar()` says so without blocking the page. Several announced wallets
  make Connect a menu (`wallet` remembers the pick; Disconnect sets `off`).
- **Activity is the last 24 hours first**, for everyone: `head()`, then `readFloor` (a day of
  *time*, found from block timestamps), then Rake's windowed `logs()` walk, which shrinks on a range
  refusal and stops on a wall or a throttle with a line saying which. `load older` reads below it
  through the wallet. The claim age, the revoked figures and the operators line come from those logs,
  so they are as deep as the read; the operators line says so until the read is whole.
  The list is paged `PAGE` (50) events at a time from what was read, as the recipient table is paged
  by `snapshot`; both draw one `pager()` above and below the list.
- **Refresh** is a route entry: the stamp under the nav is the head the view was read at, and the
  icon beside it re-runs `route()`, which clears `HEAD` and the day floor. `ROUTE` retires the
  previous entry's reads, since a refresh does not change the hash.
- **The paste editor refuses what `add` would**, through `Model.parseRows`, in the contract's order,
  before any call, and a mixed-case address whose EIP-55 checksum fails, and a third field on a line.
  A batch sends only while the text is the one it was parsed from (`fresh()`). A batch longer than its verb's cap (`S.cap.add`, `.set`, `.revoke`:
  `Model.batchCap(gasLimit, verb)`, 214 / 459 / 469 on anvil) is sent as `Model.chunk` transactions in
  sequence, stopping at the first that fails. Each cap is the verb's measured cost per entry
  (`docs/REFERENCE.md` § Gas) against half the block, never more than 16,777,216 / 1.1, and is only
  the first split. **The page declares each batch's `gas` itself**, from the endpoint's
  `eth_estimateGas` plus 10%, and splits the batch again while that is over half the block or
  16,777,216 (`Model.fitBatch`), because EIP-7825 refuses a declared limit over 2²⁴, a wallet's own
  margin is unbounded, and a public chain can price an entry far above anvil (Sepolia, five times);
  `tx()` preflights under it. The vault's copy is estimated from the vault, and refused when too big.
- **The view is decided once per detail load**: `owner` (the account is `owner()`), `vault` (the owner
  answers `isOwner(account)` true — every owner write becomes calldata to copy), `pending` (the
  account is `pendingOwner()` — the accept bar), else `visitor`. The `isOwner` probe is a raw
  `pageRead().request`: an EOA answers `0x` and a contract without it reverts empty, and both mean "not a vault".
- **The footer is the build's commit** (decision 30, amending 24): `dnzn labs ·` and the short
  hash, linked to that tree on GitHub, from `CFG.commit`; the docs eyebrow reads the same value.
  `mk/20-dapp.mk` gets it from `app/commit.mjs` (state-collection's at `9238a84`), which refuses a
  tree that is not `HEAD` unless the bundle is a dev one or the chain a dev chain — so **the bundle
  that ships to a public chain is built from a clean checkout**. The page reads no version from the
  chain. The alpha tag line sits in `layout.html` under the nav, on every view, and nowhere else;
  `.alpha` is in `drop.css`. Removing the tag line or the Disclaimer is decision 24's to rule, not a
  cleanup.
- **`#/docs` is Rake's article with Drop's sections** (Rake `docs()` at `a5ab262`): one `SECTIONS`
  list feeds the rail and the `s-<id>` headings, and `#/docs#<id>` is the same route — a hash change
  between two sections scrolls and does not repaint. Where Rake has a section Drop keeps its id,
  order and heading; `fund`, `list`, `claim`, `change` and `operators` are Drop's. The support form
  under Economics pays `SUPPORT`, DNZN's distribution on Rake (the one Rake features), never the
  featured drop; `giveLoad()` paints it only where that address has code, and it sends through `tx()`. `STRUCTS` is a one-line string because the minifier strips leading
  whitespace, and `test/docs.test.mjs` compares it with `src/Drop.sol` byte for byte; the same file
  pins the section list, the Disclaimer's facts, the funding sentence, that the article cites no decision or
  Runner, and that the contracts table
  is built from `NETWORKS`. Its addresses for a chain the document was not built for are `DEPLOYED`'s,
  beside the chain lists and held to the broadcast logs by the same test file; `ENABLED` is its keys, so
  a chain deployed to is added there once. The sentences are the Product Owner's (decision 18): pin facts, not
  wording. The page is three chunks since the docs landed.
- **`app/src/widget.js` is the second document** (Rake's at `a5ab262`, Drop's reads): one IIFE
  that mounts every `[data-drop]` and exposes `window.DropWidget = {mount, refresh}`. It reads
  `snapshot(0, 0)` and, given `data-for` or an account the wallet already exposes, `allocationOf`;
  a token drop adds `decimals()` and `symbol()`. Nothing else — no block, no logs, and neither
  write-side method, which criterion 3 greps the source for, comments included. Through `data-rpc`
  when given, else `window.ethereum`, either only after `eth_chainId` matches `data-chain`. "Now" is the
  wall clock, so on a dev chain whose clock `make deploy` has moved ahead, a strict drop past its
  chain deadline still reads claimable until the wall clock catches up. Two forms (decision 32):
  the default is the landing's featured block, tall bar and four ticks; `data-variant="compact"` is
  a thin bar and one line. Both always link to the drop and carry no alpha mark. Its bar, verdicts and
  amounts are `Model`'s, re-implemented small and held to `Model` by `test/widget.test.mjs`; every
  colour literal is one `theme.css` carries. `app/build.mjs` builds it before the page, refuses it
  above 10,240 bytes (`test/build.test.mjs` plants the overage), and substitutes its `sha384` as
  `__WIDGET_SRI__` for the `#/docs#widget` snippets; the page also inlines it for the live sheets,
  full and compact side by side.
  `app/src/host.html` is the dev-only foil at `:3000/host` (no extension): every state, both themes,
  every address read from the chain. It is never uploaded.
- Node tests are `test/*.test.mjs`.

<!-- fragment: onchain-dapp -->
## The contract-hosted dapp

- `src/App.sol` hosts the dapp: ERC-8244 `html()` returns the document, ERC-5219 `request()` serves
  it to web3:// gateways, and `request(["widget.js"])` the widget. The bytes are SSTORE2 chunks
  uploaded by `scripts/forge/Chunks.s.sol` (Rake's at `a5ab262`), which uploads both documents.
- **`App` has no `addChunk` or `addWidgetChunk`** (decision 41, `d276d63`), which is the one place
  `src/App.sol` and `test/App.t.sol` differ from Rake's. The chunks are written outside it with
  `SSTORE2.write`, by any key, and the owner's `setChunks` and `setWidgetChunks` point at them, so
  nothing served moves until those calls and a run that stops part-way leaves the old page up.
  Both setters and `lock()` refuse a pointer that is not a chunk, and a chunk that holds no bytes.
  `Chunks.s.sol`'s `run()` (`make chunks`) writes and points in one broadcast, which needs the
  broadcaster to own `App`: true on the dev chain, never where the vault owns it. There the route is
  `shared`'s `onchain-dapp` template's at `c2c9a14`, with the widget's list added (m03-t06):
  `make chunks-write` (`write()`, any funded key) prints `POINTERS=` and `WIDGET_POINTERS=`, each
  signer's `make upload-calldata` checks them byte for byte against their own build and prints the
  vault's one `batch` over both setters, and `make upload-verify` confirms it afterwards.
  `app/build.mjs` writes `app/dist/build.json` (`chain`, `dev`) so those targets refuse a dev bundle
  or another chain's. `RUNBOOK.md` § 2 step 4 is the procedure.
- `make deploy` deploys `App` (`scripts/forge/DeployApp.s.sol`), builds the non-dev bundle, uploads
  it, then rebuilds the dev bundle for :3000.
- Any change under `app/` makes the deployed documents stale until `make dapp-nodev && make chunks`.
- The gzip bootstrap in `App.html()` is load-bearing byte for byte and `test_gzipBootstrap` pins it.
  To allow a `<script>` with attributes, change the bootstrap first and re-measure in a real wallet.
- **The shipped bundle carries a Content-Security-Policy** (decision 45, `app/csp.mjs`), written by
  `app/build.mjs` after the minifier, so it is hashed over the final scripts and nothing may edit a
  script after it. A new inline script is covered by its hash automatically; a new origin the page
  fetches is refused unless it is a `PUBLIC_RPC` entry, and a new kind of resource (a font, a frame,
  an image URL) needs its directive. A dev bundle carries none. It is enforced through the bootstrap
  in Chromium (`tools/csp-probe.mjs`); `SECURITY.md` § The page's Content-Security-Policy is the record.
- `make chain-doc` writes the document the chain returns to `app/chain/index.html` and hashes it,
  inflating a gzipped payload beside it. `cast call … "html()(string)"` does not produce it: cast
  escapes the string.
- `lock()` is one-way.
- **`drop.dnzn.dev` is `gw44`** (decision 44): `.github/workflows/deploy-gateway.yml` calls gw44's
  reusable workflow at one pinned commit, which builds with the published `@dnzn/gw44` at the
  exact `gw44-version`, from `deploy/gw44.json` (chain → `App`, the default chain) and
  `deploy/chains.json` (each chain's endpoints, published in the built files). Its `expect` is the
  build's three hash lines, so an edit to either file or to the version re-runs
  `npx --prefer-online @dnzn/gw44@<version> build` (gw44's `docs/DEPLOY.md` § 3) and replaces them
  in the same change. Dispatch only, from `main`; run it `verify-only` to check without deploying, and
  with `widget` off while `App` has no code on a configured chain.

<!-- fragment: design-system -->
## Design: DNZN Base v1

- `app/src/theme.css` and `app/src/layout.html` are DNZN Base v1. The system and its rules are in the
  shared design system's repository: `v1/README.md` and `v1/GUIDELINES.md`. Read both before changing either file.
- A project supplies four slots and inherits everything else unchanged: the mark and wordmark (the
  `<svg>` and name in the nav lockup, and `<title>`), the accent hue (the `250` in both `--accent`
  declarations), the signature data element (`.sig`), and the footer fact (the right-hand footer span).
- The accent appears on the signature element, the focus ring and link hover, and nowhere else.
  Amber means pending, red means error; neither is restyled.
- No webfonts, CDN scripts, icon fonts or remote images. No cards, shadows, gradients or emoji.
- A pattern the base is missing is designed to its rules here and proposed to the shared design system for the
  next version.

<!-- fragment: forge-audit -->
## Audits

- `make audit` runs two independent adversarial reviews (Codex, then Claude) and a rollup into
  `audits/<date>/AUDIT.md`. The method, prerequisites and provenance spec are `audits/README.md`.
- The scope is `audits/SCOPE`, one file per line. Every exclusion is written down with its reason,
  here or in a comment block in that file.
- Audits are append-only: a past `audits/<date>/` is never edited. A wrong finding is corrected in
  the next audit's `AUDIT.md`, marked as superseding.
- `audits/SKILL_PIN` is bumped in its own commit, never alongside an audit.
- `make audit` runs **blind**: the legs read a tree built from committed bytes that holds the scoped
  code and nothing that describes it, inside a bubblewrap sandbox that hides the rest of the machine.
  `BLIND=0` runs them in this checkout instead, and the record such a run leaves has no `BLIND.md` —
  say so when citing it. `SANDBOX=0` keeps the tree and drops the sandbox, and `BLIND.md` says so.
- **Tag the reviewed commit** with the command the run prints at the end. A rebase or a deleted
  branch otherwise leaves the reviewed source unreachable, and the record then names a commit nobody
  can fetch.
- **`make audit-check` before anything is tagged or deployed.** It fails when the scoped source at
  `HEAD` is not byte for byte what the newest audit reviewed; the two ways out are in
  `audits/README.md` § The reviewed source, and editing a past record is not one of them.
- **A test named in `SECURITY.md` must exist.** Names are read as `code` spans that look like forge
  test names, and `make check` fails when the suite does not have one — a claim with no test under
  it is worse than no claim.
