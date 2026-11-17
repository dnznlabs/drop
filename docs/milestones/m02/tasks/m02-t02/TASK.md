# m02-t02 — Writes through `tx()`, the create flow, the alpha marker

Milestone: [M02](../../MILESTONE.md) · Phase: 2 — Writing

When this is done every write the two contracts offer can be sent from the dev build and lands with a
receipt the page checks: `#/create` deploys a drop at an address shown before sending, with the
`strict` toggle, and refuses a used salt without sending; the claim panel's `Claim` button is live
with its three status lines and `PayFailed` as a sentence; the owner's drawer lists, changes and
revokes recipients through a paste editor that refuses what the contract refuses and splits a long
batch at the chain's cap; seed, sweep, `setOperator`, `freeze` and ownership sit behind their
acknowledgements and the hold; a signer of an owning vault gets every owner write as calldata to copy;
and every surface says the software is alpha. Nothing under `src/` moves, and `#/docs` is still t03's.

**Gate: t01 merged.** Branch `m02/t02-writes` from `origin/main` after `m02-t01`'s PR has merged —
its `app/src/model.js`, `loadDrop`, the claim panel's read-side states, the owner bar's visitor line,
`S.cap`, `S.blockTime` and the fixtures (the strict drop, `RejectingRecipient`, `--auto-impersonate`)
are what this task builds on. Every name below that t01 introduces is taken from its plan
([`m02-t01/TASK.md`](../m02-t01/TASK.md)); where t01's handoff renamed one, the handoff wins and the
difference goes in this task's handoff. *Amended 2026-11-16, at t01's merge (#37, `06cce2f`):* the gate
is open; the Product Owner's commit `9327d85` renamed `Model.solvency()`'s `free` field to **`surplus`**
("what the drop holds beyond what it owes") and kept the 3×3 mark, so every `free` below that named
that field, a variable derived from it, or its copy on the page now reads `surplus`, each marked at
its site; the API this task builds against is `.surplus`.

**Merge.** This plan's PR is the Product Owner's. The task's PR is the architect's to merge at a
first-head approval when the review finds nothing: every criterion below met with evidence, no
deviation that moves a criterion, the scope, the ABI or storage, no open question left open, every
takeaway carried. Any one of those sends it to the Product Owner instead, assigned and
review-requested at the architect's review.

**Baseline.** Every figure below was measured on 2026-11-16 on `main` at `1e34476` — a proxy for the
gate commit, since t01 is in build; **re-run every count on `origin/main` at t01's merge before
relying on it and record the differences in the handoff.** Fresh worktree, `lib/` initialised, through
`devbox run --` (forge `1.7.1-dev`, solc `0.8.34`, node `v24.12.0`), anvil on a spare port
(`ANVIL_PORT=8599 APP_PORT=3099`; this host already runs anvil on 8545 and 8546 and a server on
3000). `forge build --force` compiles 38 files with no `Warning (` or `warning[` line; `forge test` 64
passed in 5 suites; `node --test test/*.test.mjs` 27 passed across `abi`, `docs` and
`inline-scripts`; `make deploy` exit 0 and `make addresses` lists `App` and `DropFactory`;
`make dapp-nodev` prints `raw 20457 bytes · gzip 7250 bytes`; anvil's `gasLimit` reads 30,000,000.
In `app/src/index.html` (170 lines) `grep -ci -F` gives `tx(` 0, `create(` 0, `eth_getCode` 0,
`isOwner` 0, `alpha` 0, `strict` 0, `revertMessage` 0, `wctl` 0, `sctl` 0, `holdToFire` 0, `paste` 0,
`predict` 0, `claimFor` 0, `sweep` 0, `freeze` 0, `setOperator` 0, `acceptOwnership` 0,
`copy calldata` 0, `nameSweep` 0, `version()` 0, and `eth_sendTransaction` 1 and `waitReceipt` 1 —
the scaffold's `send` (line 72) and `waitReceipt` (77–85), which nothing calls. The error denominator:
`forge inspect Drop abi --json | jq -r '.[]|select(.type=="error")|.name'` prints 12 names and
`forge inspect DropFactory abi --json` the same way prints 2 — **14**, listed with their selectors in
step 1. Re-run rather than quote.

The fixed surfaces were exercised, not inferred, on the 8599 chain after `make deploy`: `predict` of a
sender-bound salt, `eth_getCode` empty, `create` not-strict with value (receipt `status 0x1`,
125,750 gas, two logs — `Seeded` on the drop, `Created` on the factory), `eth_getCode` then the
45-byte clone; a strict `create` at `now + 3600`, one `add`, `evm_increaseTime 7200`, after which
`eth_call` of `claim()` and of `add` both answer `0x203d82d8` (`Expired()`) and `sweep` of the whole
balance lands, leaving `snapshot().balance 0 < unclaimed 0.05`; `setOperator`, `transferOwnership`,
`acceptOwnership` from the nominee and `freeze` all `status 0x1`, with `acceptOwnership` from the
wrong account `0x82b42900` and `add` after `freeze` `0x9bf3f1ea`; a `MockVault` whose `isOwner`
answers `0x…01` for one signer, a drop created with it as owner, and a `sweep` calldata copied by hand
and submitted through the vault's `exec` landing with a `Swept` log; a `MockERC20` token drop created
by hand, `create{value}` into it refused `0x1ece0cb3`, plain ETH into it refused `0x82b42900`, `add`
past its token balance refused `0x2a08cb46` with the shortfall word, `add` and `claimFor` landing and
the recipient's token balance reading 100e18; `eth_estimateGas` of one `add` with 214 fresh entries:
**15,157,094** gas. A node stub of `revertMessage` with the 14 keys, a `tx()` driven by a fake provider
throwing anvil's error shape, `batchCap`, `salt` and `units` ran 8 tests green.

**Setup.** As t01's: `devbox run -- git submodule update --init --recursive` in a fresh worktree;
hooks present (`ls "$(git rev-parse --git-path hooks)" | grep -v sample` prints `pre-commit` and
`post-commit`); scratch under a directory of your own, never a generic name under `/tmp`; pipelines
as script files run with `devbox run -- bash <file>`; `forge build --force` before every count and
never `forge lint` ahead of one; the dev chain on ports you own; Playwright chromium from outside the
repo for page evidence. One more: `forge create … --json` prints pretty-printed JSON, so read it with
`jq -r .deployedTo` from a captured file, and put `--constructor-args` **last** — everything after
it is read as an argument.

## Plan

Step 1 first: every sentence the page says about a refusal comes from the model, and the model is what
the tests pin. Step 2 before any write: one path, or there are as many as there are buttons. Step 7's
fixtures before step 8's recorded run.

### Step 1 — `app/src/model.js`: the sentences, the units, the salt, the paste parser

Six new exports, functions, beside t01's seven. Pure: no DOM, no provider, `Eth` ambient as t01's
header states. The export-enumeration test (t01's test 1) is updated to the eleven function names;
`grep -c 'function ' app/src/model.js` → `11` (5 today, t01's), so no comment in the file may carry
that token.

- `revertMessage(data, unit)` — revert bytes as the one line the page shows (decision 20). `data`
  empty or `0x` → *reverted*; a known selector → its sentence; anything else → *reverted (0x…)* with
  the first four bytes. `unit` is a function from wei (BigInt) to the drop's unit (`Model.amount` bound
  to the drop), used by the one error that carries data. The table, keyed by `cast sig` (forge 1.7.1,
  2026-11-16; the test re-derives each with `Eth.sel` from the signatures in `docs/REFERENCE.md`
  § Errors, which `test/docs.test.mjs` already pins to the contract — so the table cannot drift from
  the ABI in either direction):

  | selector | error | sentence |
  |:--|:--|:--|
  | `0x30cd7471` | `NotOwner()` | *only the owner of this drop can do that* |
  | `0x7c214f04` | `NotOperator()` | *only an operator can credit — the owner names one with setOperator* |
  | `0x82b42900` | `Unauthorized()` | *this drop will not take that call from this account* — one line for `init`'s guards, `acceptOwnership` from the wrong account, and ETH into a token drop |
  | `0x0f2e5b6c` | `Locked()` | *another call on this drop is still running — try again* |
  | `0x9bf3f1ea` | `TableFrozen()` | *the table is frozen — nothing can be added, changed or revoked* |
  | `0x1ece0cb3` | `BadEntry()` | *the contract refused an entry: a zero address or amount, a strict drop with no deadline, value into a token drop, or an amount below what a row has already claimed* |
  | `0xa3d582ec` | `AlreadyListed()` | *an address is already listed — add() refuses it; set changes an amount* |
  | `0x665c1c57` | `NotListed()` | *that address was never listed — add is the path for a new one* |
  | `0x969bf728` | `NothingToClaim()` | *nothing to claim for this address — already claimed, revoked, or never listed* |
  | `0x2a08cb46` | `Underfunded(uint256)` | *<unit(shortfall)> short — seed the drop first; the contract refuses an entry it cannot cover*. The word is decoded with `Eth.dec(['uint256'], '0x' + data.slice(10))` |
  | `0x197121f5` | `PayFailed()` | *the payment failed — the receiving address refused it; the entry stays claimable* (decision 21) |
  | `0x203d82d8` | `Expired()` | *expired — the deadline on this strict drop has passed* |
  | `0x30116425` | `DeploymentFailed()` | *a drop already exists at that address — choose another salt #* |
  | `0x0c4549ef` | `SaltDoesNotStartWith()` | *that salt belongs to another wallet* |

  The mockup's shortfall sentence says "an allocation it cannot cover"; it is amended to *entry* here
  because `AGENTS.md` § Conventions keeps "allocation" out of UI copy. Rake's table
  (`dnznlabs/rake` `app/src/model.js` at `bce6b0f`, `ERRORS` and `revertMessage`) is the shape; Rake's
  bare-32-byte branch (its #20) is not ported — nothing in `Drop` bubbles a token's return word.
- `units(text, decimals)` — a decimal string at the drop's decimals as a BigInt, or `null` when it is
  not a number or carries more fractional digits than `decimals` allows; `''` is `null` too (a seed
  field that is empty sends nothing, which the caller decides). `units('0.005', 18)` →
  `5000000000000000n`, `units('120', 0)` → `120n`, `units('1.5', 0)` → `null`. Rake's `wei` generalised
  to the token case (`model.js` at `bce6b0f`, `wei`).
- `salt(sender, n)` — the sender's 20 bytes then `n` in the low 12, lowercase hex (decision 11; the
  seed's `FEATURED_SALT` is `salt(key 0, 1)`). Rake's `salt`, verbatim.
- `parseRows(text, decimals, listed, surplus)` — the paste editor's reading of one textarea (the
  fourth argument was `free` until `9327d85`, 2026-11-16; it is `Model.solvency(snap).surplus`). Lines split
  on `\n`, trimmed, blanks dropped; each on `[,\s;\t]+` into address and amount. Returns `{ rows,
  ok, why, need }` where each row is `{ addr, amount, bad?, dup?, exists? }`: `bad` *not an address* /
  *needs an amount above zero* / *more decimals than this drop's unit allows*; `dup` *listed twice in
  this paste* on a second occurrence of one address (case-insensitive); `exists` when `listed` (a
  `Set` of lowercase addresses from `snapshot().page`, revoked rows included — the contract's
  `AlreadyListed` counts them, `docs/REFERENCE.md` `add` row) has it. A revoked row is recognised by
  `revokedAt`, never by its amount: `revoke` sets `allocated` to `claimed` (`src/Drop.sol` line 224),
  so the struct no longer carries what was revoked and the figure a row shows is the `Revoked` log's
  (t01's `revokedAmount()`; added 2026-11-16 from the t01 review, #37). `need` is Σ amount over clean
  rows; `ok` is false with `why` in this order: *paste addresses and amounts, one pair per line* ·
  *N line(s) cannot be read* · *an address is listed twice — the contract refuses it* · *an address is
  already listed — add() refuses it; set changes an amount* · *<unit(need − surplus)> short — seed the drop
  first; the contract refuses an entry it cannot cover* (the same sentence `revertMessage` gives for
  `Underfunded`, from one constant); else `why` is *N new entries · <unit(need)> from the surplus*
  (read "from the free balance" until `9327d85`). Addresses are checksummed through `Eth.checksum` in the rows so one spelling reaches the
  chain. Mockup `app.js` 435–458 (`parseRows`, `addState`) is the shape; the mockup's float
  arithmetic becomes BigInt.
- `chunk(rows, cap)` — `rows` cut into arrays of at most `cap`, in order; `[]` for none. 215 rows at
  214 → two chunks of 214 and 1. The cap is t01's `Model.batchCap(gasLimit)` (criterion 5's formula,
  214 on anvil, **an estimate** — see the measurement under step 5).
- `dateToDeadline(text, now)` — a `YYYY-MM-DD` date as the last second of that UTC day (`Date.UTC(y,
  m−1, d, 23, 59, 59) / 1000`), as a `uint32`-range number; `''` → `0` (no deadline); unparseable or
  not after `now` → `null`. The page's one date input is a date, not a timestamp, and a deadline on
  the day it is set is a trap, so a date that is already past is refused here before the chain sees
  it.

`test/model.test.mjs` gains eight tests, numbered after t01's fifteen, named so:

16. *revertMessage: one key per error the two contracts declare* — parse `docs/REFERENCE.md` § Drop
    § Errors and § DropFactory for every `` `Name(…)` `` in the error column (12 and 2; the test asserts
    those counts), build `'0x' + Eth.sel(signature)` for each, assert every one is a key of the table
    and the table has no other key — the denominator is the file `docs.test.mjs` pins to `src/`.
17. *revertMessage: Underfunded decodes its shortfall in the drop's unit* — `0x2a08cb46` + the word
    for 0.95 ETH, `unit = w => Model.amount(w, null)` → starts `Ξ0.9500 short`.
18. *revertMessage: empty, bare and unknown* — `''`, `null`, `'0x'` → `reverted`; `0xdeadbeef` →
    `reverted (0xdeadbeef)`.
19. *units: ETH and token decimals, and what is refused* — the four cases above plus `'0'` → `0n`.
20. *salt: the sender then the index* — `salt(key 0, 7)` →
    `0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000007`.
21. *parseRows: the four refusals, in the contract's order* — a bad line; a duplicate; an address in
    `listed`; a clean batch past `surplus` with the shortfall in the sentence; then a clean, covered
    batch with `ok` true and `need` the sum.
22. *chunk: 215 at 214 is two, 214 is one, none is none*.
23. *dateToDeadline: the day's last second, none, past, garbage*.

**Check.** `devbox run -- node --test test/*.test.mjs` passes; the count is t01's total plus eight
(enumerate `grep -c "^test(" test/model.test.mjs` and the `# tests` line; on the stub the fifteen plus
eight is 23 in the file and 50 in all). `grep -c 'function ' app/src/model.js` → `11`.

### Step 2 — One write path: `tx()`, the controls, the view

Port from `dnznlabs/rake` `app/src/index.html` at `bce6b0f`, cited by line; Drop's names and copy.
Keep the scaffold's `waitReceipt` and `POLL_MS` (lines 77–85 on `main`) and delete the bare `send`
(line 72) — `grep -c 'const send' app/src/index.html` → `0`, so no write can bypass the preflight.

- `txSay(label, text, cls)` (137) writes the one status line into `#txs`, which t01's detail view
  already places under the meta (design brief § 4.3 item 8) and the create view places under its
  button. `tx(to, sig, args, { value, label })` (138–165): refuse with *connect a wallet to send* when
  `ACC` is null (anvil fills in its first account for a null `from`, so the page must not rely on the
  chain refusing); build `params = { from, to, data: sig ? Eth.enc(sig, args) : '0x', value? }` — an
  empty `sig` is a plain payment and is how the seed button sends ETH to `receive()`; **preflight with
  `eth_call` on exactly those params** (`'latest'`), and on error render `txError(e)` as the line and
  return `{ ok: false, stage: 'preflight', text }` — nothing was sent; then `eth_sendTransaction`,
  then `waitReceipt(hash, POLL_MS)`; the three lines in order are *checking the call against the
  chain…*, *sent · waiting for the block · <tx>* and *landed in block N · <tx>*, with `reverted · <tx>`
  for `status !== '0x1'` and *no receipt after 120s — it may still land* on a timeout (a deadline, not
  a failure). Return `{ ok, hash, receipt }`.
- `txError(e)` (167–176): `4001` → *rejected in wallet*; the revert bytes are
  `typeof e.data === 'string' ? e.data : e?.data?.data` — the dev `rpcProvider` throws the JSON-RPC
  `error` object itself, measured on this chain as `{"code":3,"message":"execution reverted: custom
  error 0x203d82d8","data":"0x203d82d8"}`, and a MetaMask-class wallet wraps the same object one
  deeper; **read `data`, never `message`** — for a used salt anvil's message is the four bytes decoded
  as text (`execution reverted: 0\u0011d%`) while `data` is a clean `0x30116425`. Then
  `Model.revertMessage(bytes, unitOf(d))`, escaped.
- `copyCalldata(data, slot)` (177–184): `navigator.clipboard.writeText`, falling back to a selected
  read-only `<textarea class="cd">` when the API is missing (an insecure origin — the dev build) or
  refuses; the line says *copied · N bytes*.
- `WRITES`, `VIEW`, `wctl(key, label, w)`, `sctl(key, label, w, off)`, `bindWrites(reload)`,
  `HOLD_MS`, `holdToFire(b, fire)` (898–961). `wctl` is an owner write: in the vault view it renders
  *copy calldata for your vault* (`data-copy`), else a send button, `.hold` when `w.hold`; `sctl` is
  anyone's (claim, seed, accept), disabled with `title="connect a wallet to send"` when there is no
  account. Each `w` is `{ to, sig, args: () => […] | null, value?: () => wei, label, hold?, locked?,
  confirm? }`; an `args` thunk that throws reports the field's problem through `txSay` and sends
  nothing. After a write lands, `reload` re-reads the drop from the chain (`loadDrop`, then repaint) —
  the page's claim about the contract comes from the contract, never from the receipt. A landed write
  that changes an entry (`revoke`, `set`, `claim`, `add`) also re-runs t01's logs read (`loadActs`)
  before the repaint settles: a revoked row's figure is the `Revoked` log's, because `revoke` sets
  `allocated` back to `claimed` (`src/Drop.sol` line 224 — zero for a never-claimed row), so a
  repaint from `snapshot()` alone shows `—` on the ledger and panel until the logs land (added
  2026-11-16 from the t01 review, #37, whose finding 1 was a list row printing `Ξ0.0000 revoked` from
  that field). `holdToFire` fires after 3,000 ms of pointer or Enter/Space held, cancels on release; the fill is
  `theme.css`'s `.btn.hold.on::before` 3 s transition (mockup `theme.css` lines 133–134, already in
  t01's byte-equal copy).
- The view, decided once per detail load (`signsFor`, `ownerView`, 1103–1123): `ACC` equals
  `snap.owner` → `owner`; else a raw `eth_call` of `isOwner(address)` with `ACC` on the owner —
  **raw `P.request`, not `call()`**, because an EOA owner answers `0x` (measured: `result "0x"`) and a
  contract without the function reverts with `data "0x"` (measured on the factory), and both must read
  as "not a vault" rather than throw — `0x…01` → `vault`; `ACC` equals `pendingOwner()` (read beside
  `snapshot`, one more `eth_call`; the struct does not carry it) → `pending`; else `visitor`. A
  `pending` viewer sees one bar: *you have been named the next owner of this drop* and `Accept
  ownership` as a hold-to-fire `sctl` (criterion 4 names the hold), `acceptOwnership()`.

**Check.** `grep -c 'async function tx(' app/src/index.html` → `1`; `grep -c 'const send' → 0`;
`grep -ci 'eth_sendTransaction'` → `1` (inside `tx`); `grep -c 'isOwner(address)'` ≥ 1; the stub's
three `tx()` behaviours hold on the page: a preflight revert paints the sentence and the network log
shows no `eth_sendTransaction`; a MetaMask-shaped error (`?rpc=` provider wrapped by hand in the
console) decodes the same; a clean write shows the three lines in order.

### Step 3 — The claim panel's write side

t01's `claimHTML(d)` leaves the `Claim (1 transaction)` button disabled with *arrives in the next
task*. Make it `sctl('claim', …, { to: d.addr, sig: 'claim()', args: () => [], label: 'claim' })`,
present only in the `open` state (both of them — deadline passed on a not-strict drop keeps it, with
the amber line; decision 3). The *claiming* state is `tx()`'s three lines in `#txs` with every
control on the page disabled until the receipt or the refusal; on `ok` the drop is re-read and the
panel repaints `claimed` with the amount and `· just now · tx` once the `Claimed` log is in (t01's
step 7 feeds it). `PayFailed` reaches the page at the preflight: `eth_call` of `claim()` from the
`RejectingRecipient` reverts `0x197121f5` before anything is sent, so the state is the sentence
*the payment failed — the receiving address refused it; the entry stays claimable* in `#txs` under a
panel still reading `claimable now` — which is criterion 3's state, and `allocationOf` confirms the
entry is intact. The `expired` state has no button, as t01 built it. The `.cannot` clause stays on
every state.

`claimFor(address)` — anyone may call it and the listed address is still paid (decision 9) — is
offered **in the owner view only**, as a `.link` *claim for them* on each `open` ledger row, sending
`claimFor(to)` through `tx()` with the row's address (open question 1 below; this is its default). It
is how the signoff pass pays the `RejectingRecipient` row after `setAccept(true)` without that
contract sending anything.

**Check.** With `?from=` key 3 on the featured drop, `Claim` lands `status 0x1`, the panel reads
`claimed` and `cast call <featured> "allocationOf(address)(…)" <key 3>` reads `claimed == allocated`;
`?from=<RejectingRecipient>` (funded by t01's seed) shows the `PayFailed` sentence with no
`eth_sendTransaction` in the network log and `allocationOf` unchanged; `?from=` key 3 on the strict
drop shows `expired` and no button; a `claimFor` from the owner view on the fourth row after
`cast send <rejecting> "setAccept(bool)" true --unlocked --from <key 0>` lands and the row reads
`claimed`. `grep -c 'arrives in the next task' app/src/index.html` → `0` (1 after t01).

### Step 4 — `#/create`

One step, design brief § 4.6, mockup `app.js` 546–584 (`createView`) for the fields and copy, Rake
`index.html` at `bce6b0f` 1703–1733 (`createPredict`, `paintCreate`) for predict and the guard. The
draft survives a repaint (`DRAFT`), a landed create clears it. Disconnected → the mockup's notice
about the sender-bound salt (`app.js` 550), since the address cannot be predicted without a sender.

- Fields, each a `field(label, input, help)` (Rake 1587): **name** · **token** (blank for ETH; a
  `.res` line reading *ETH · recipients claim ether*, or for an address the soft probe of
  `symbol()(string)` and `decimals()(uint8)` in parallel, `try/catch`, *→ GRIT · 0 decimals*, falling
  back to *an ERC-20 — it did not answer symbol() or decimals(); amounts will show at 18 decimals under
  its address*; measured: `MockERC20` reverts both with `data "0x"`, so this fallback is the path the
  recorded run exercises) · **owner** (defaults to `ACC`; `addrField` for a name, step 6; the mockup's
  help about a vault owning from the first block) · **deadline** `YYYY-MM-DD` through
  `Model.dateToDeadline`, with the mockup's amber *no deadline: what is never claimed can never be
  swept* when blank · **strict** — a checkbox, **default off**, labelled *strict deadline*, with one
  line under it saying both modes: *off: after the deadline, listed recipients can still claim until
  the owner sweeps · on: claims close at the deadline and only the owner's exits — revoke, sweep,
  freeze, ownership — stay open*. Checked with no deadline is refused in the page's own check, *a
  strict drop needs a deadline*, before any preflight (the contract says the same with `BadEntry`,
  measured `0x1ece0cb3`, and the table's sentence agrees) · **seed** (`ethIn`, ETH drops only; a token
  drop's field is disabled with *send the token after*, and its help carries the seeding sentence
  per decision 26 and #13: *a wallet, or a contract that uses `call`, can send the asset to the drop
  once it exists; a contract's bare `.transfer()` or `.send()` cannot — the drop's `receive()` reads
  a storage slot the 2,300-gas stipend does not cover*; the same sentence sits under the ETH seed
  field, because an ETH drop is seeded the same way after create) · **salt #** (a whole number, 1 or
  more; its help says the top 20 bytes are the sender's and this index alone fixes the address on
  every chain).
- `#c-predict`: on every change of `n`, `Model.salt(ACC, n)` → `call(CFG.factory, 'predict(bytes32)',
  [salt], ['address'])` → `eth_getCode` of that address; empty → *will deploy to <addr> — same address
  on every chain for this wallet*; non-empty → `.status.bad` *a drop already exists at <addr> — choose
  another salt #* and the button stays disabled: **a used salt is refused before any transaction and
  sends nothing** — a second `create` on it burns the whole gas limit before `DeploymentFailed`
  (`docs/REFERENCE.md` § DropFactory; `rake` #22). Measured: `eth_call` of such a `create` does
  answer `0x30116425`, so the preflight is a second net, but the page never relies on it.
- Deploy: `tx(CFG.factory, 'create(string,address,address,uint32,bool,bytes32)', [name, token ||
  ZERO, owner, deadline, strict, salt], { value: units(seed, 18) || 0n, label: 'create' })` —
  selector `0xc644f911`, the argument order from `forge inspect DropFactory abi`
  (`string,address,address,uint32,bool,bytes32`; `test/fixtures/abi/create.args.hex` is the codec's
  oracle). On `ok`, `addRecent(predicted)` and `location.hash = '#/drops/' + predicted`.

**Check.** From the dev build with `?from=` key 0: create *plan drop*, ETH, owner key 0, deadline
tomorrow, strict off, seed 0.01, salt #7 → the page shows the predicted address before the button is
live, equal to `cast call <factory> "predict(bytes32)(address)" <salt>`; the receipt is `status 0x1`;
the page lands on `#/drops/<that>` reading `strict false`, `balance 0.01`, and the activity shows
`seeded · from the factory, at create`. Create again with salt #7 → the bad status, button disabled,
no `eth_sendTransaction` in the network log. Create *strict plan* with strict on and no deadline →
the page's refusal, no `eth_call`; with deadline today → refused as past; with a date and strict on →
lands, and `cast call <addr> "strict()(bool)"` → `true`. Create a token drop against a `MockERC20`
deployed by hand (`forge create test/mocks/Mocks.sol:MockERC20 … --constructor-args 0`) → the
fallback `.res` line, the seed field disabled, lands with `token` set. The handoff carries the four
hashes and the network log of the refused one. `grep -ci strict app/src/index.html` ≥ 3 (0 today);
`grep -c 'eth_getCode' app/src/index.html` ≥ 2 (t01's `loadDrop` is one).

### Step 5 — The owner bar, the drawer, the paste editor and the owner writes

Design brief § 4.3 items 9–10 and § 4.5; mockup `app.js` 420–544 (`ownerBar`, `addDrawer`,
`revokeHTML`, `bindAdd`, `freezeHTML`, `ownershipHTML`); Rake `index.html` at `bce6b0f` 1323–1400
(`ACKS`, `ownershipHTML`, `bindOwnership`) for the acknowledgement mechanics. t01's visitor line stays
for `visitor` and `pending` (the latter gets its accept bar, step 2). `drop.css` gains the mockup's
`.paste` and `.prow` rules (`docs/brainstorming/design/src/drop.css` lines 52–56, which t01 left out as
this task's); `theme.css` is not touched — it is byte-equal to the mockup's by t01's criterion, and
every class the drawer, the acknowledgements, the hold and the calldata box need is in it already
(`.drawer` 137, `.danger` 131, `.ack` 132, `.btn.hold` 133–134, `.cd` 154, `.ethin` 103).

- **The bar** (`owner` and `vault`): `Add recipients` / `Close` toggling the drawer (hidden when
  frozen) · **seed** — an `ethIn` defaulting to `0.05` and `sctl('seed', …, { to: d.addr, sig: '',
  args: () => [], value: () => units(field, 18), label: 'seed' })` on ETH drops (the plain payment
  `receive()` logs as `Seeded`; measured, one log); a token drop shows instead *send <symbol> to
  <address> — a wallet, or a contract that uses `call`* with the address through `copyClick`, no button
  · **sweep** — `wctl('sweep', 'sweep <surplus>', { sig: 'sweep(address,uint256)', args: () => [owner,
  surplus] })` when `surplus > 0` (`free` until `9327d85`, 2026-11-16), and once the deadline has passed `sweep unclaimed <balance>` for the whole
  balance (`docs/REFERENCE.md` `sweep` row: the cap is the balance after the deadline, strict or not);
  the recipient is the owner · the status sentence *you own this drop* / *· the table is frozen* / for
  the vault view *you are a signer on <owner>, which owns this drop — every owner write is calldata to
  submit through it*.
- **The drawer**, tabs `add · set · revoke`:
  - **add**: the `textarea.paste` with the mockup's placeholder in the drop's unit, parsed on `input`
    through `Model.parseRows(text, decimals, listed, surplus)` with the 400 ms debounce and caret restore
    (`app.js` 490–493); each row a `.prow` — `bad` error-coloured with its reason, `dup` amber, `exists`
    dim with *· already listed*; the `.solv` strip *to allocate · surplus (· <short> short in
    amber) · after* (the strip read *free in the drop* until `9327d85`; the page's meta row says
    *surplus*, and the strip says the same word); the `Add` `wctl` locked until `ok`, its status the `why`. **Chunking:** rows past
    `S.cap` (t01's `Model.batchCap(gasLimit)` from `eth_getBlockByNumber` at boot, 214 on anvil) are
    sent as `Model.chunk(rows, S.cap).length` transactions in sequence, each through `tx()` with
    `label` *add · batch i of n*, stopping at the first refusal with the batches that landed named;
    the button reads `Add (n transactions)` and the `.solv` strip says *N entries in n batches of at
    most 214 — the cap is derived from the chain's block gas limit and M01's per-entry measurement,
    an estimate until measured against a public RPC (M04)*. Measured here for that label's honesty:
    one `add` of 214 fresh entries estimates at **15,157,094 gas** on anvil, about 50.5% of the
    30,000,000 block — the formula's per-entry 69,631 undercounts calldata by roughly 900 gas, so the
    cap fits a block with room but is not "half a block"; the formula is criterion 5's and t01's test
    pins it, so it is not changed here — the figure goes in the handoff and on #27 for M04.
  - **set**: one line — `set(address,uint256)` changes one row per transaction, so the textarea takes
    one pair and a second line is amber *set changes one row per transaction — one line at a time*;
    the row must be in `listed` (*that address was never listed — add is the path for a new one*,
    the `NotListed` sentence) and the amount at least the row's `claimed` (*below what this row has
    already claimed — claimed is final*, decision 1; the contract's `BadEntry`); `.solv` shows *net
    change*; `Set (1 transaction)`.
  - **revoke**: the page's `open` rows as checkbox `.prow`s; `Revoke (1 transaction)` →
    `revoke(address[])`, chunked at the same cap when more are ticked (the per-entry cost of `revoke`
    is unmeasured; the cap is `add`'s, labelled so); *N selected · <amount> back to the surplus*
    (read *back to free* until `9327d85`; the page's revoke verb already says "returns to the surplus").
- **freeze** (`details.danger`): the mockup's two acknowledgements in turn, the help naming the
  no-deadline consequence when `deadline == 0`, then `wctl('freeze', 'hold to freeze', { hold: true,
  locked: acks < 2, sig: 'freeze()' })`. Hidden once frozen.
- **setOperator** (`details.danger` *operators*): one address field and two buttons, `allow` and
  `clear`, each `wctl` to `setOperator(address,bool)`; the help says an operator may `credit` and
  nothing else, and that `freeze` cuts them off (`docs/REFERENCE.md` row). t01's meta lists operators
  from `OperatorSet` logs, so the change shows after the reload.
- **ownership** (`details.danger`): two tabs as Rake's — *change owner* with the mockup's three
  acknowledgements (`app.js` 519–523, with the first amended to *This names the address as the next
  owner; nothing changes until it calls acceptOwnership() itself*, since the contract is two-step —
  decision 2) and `hold to name the next owner` → `transferOwnership(address)`; naming the current
  owner reads *withdraws the pending transfer* and is allowed while `pendingOwner != 0`; *renounce*
  with its own three (the drop keeps paying claims; no one can add, set, revoke, freeze or sweep again;
  what is never claimed stays forever) and `hold to renounce` → `transferOwnership(0x0)`, which the
  contract applies in one step. Open after a strict deadline, as `sweep` is.
- **The vault view**: every `wctl` above is *copy calldata for your vault* writing `Eth.enc(sig,
  args())` through `copyCalldata`; `sctl`s (seed, claim) still send, since anyone may.

**Check.** `grep -c 'class="paste"\|textarea' app/src/index.html` ≥ 1; `grep -cE '\.paste|\.prow'
app/src/drop.css` ≥ 2 (0 after t01); every refusal of criterion 5 is reached in the drawer on the
featured drop with `?from=` key 0 and the button stays locked: a bad line, a repeated line, key 1
(already listed), a batch of 0.5 ETH past the surplus of 0.24; a paste of 215 generated lines at 0.000001
each on a fresh drop seeded with 0.001 ETH reads *215 entries in 2 batches* and sends two `add`
transactions, both `status 0x1`, `snapshot().count` reading 215 after. `set` of key 3 to 0.4 lands and
the ledger repaints; `revoke` of key 3 lands and the row reads `revoked` with the figure, Ξ0.4000
after the `set` — the `Revoked` log's amount, read because `reload` re-ran `loadActs` (step 2), never
`Ξ0.0000` from the zeroed field and not left at `—` once the logs are in; the check reads the figure,
not only the word (added 2026-11-16 from the t01 review, #37). On the vault drop (step 7)
with `?from=` key 4 every owner button copies, and `cast calldata-decode "sweep(address,uint256)"
<pasted>` prints the owner and the amount; `cast send <vault> "exec(address,bytes)" <drop> <pasted>
--unlocked --from <key 4>` lands with a `Swept` log (measured). `freeze` on a drop created for it:
the second acknowledgement is disabled until the first is checked, the button until both, a click
does nothing, a 3 s hold lands; `add` afterwards is refused in the editor by `snap.frozen` before any
call. `setOperator(key 1, true)` lands and the meta lists it. `transferOwnership(key 1)` lands,
`?from=` key 1 sees the accept bar, `acceptOwnership` by hold lands, `owner()` reads key 1; the old
owner's view is `visitor`.

### Step 6 — The alpha marker, and the name port

Decision 24, as `rake` built it (`dnznlabs/rake` `docs/milestones/m04/tasks/m04-t09/TASK.md`;
`index.html` at `bce6b0f` line 971, `theme.css` 189–191), with one change the decision itself makes:
the version is read from the chain, not from the build.

- `CFG` gains `app: '__APP__'` (the build already resolves it: `make addresses` lists `App`, and
  `app/build.mjs` reads CREATE2 creations). `load()` reads `call(CFG.app, 'version()', [], ['string'])`
  in the same parallel batch as `predict` and the block, and `#ver` is painted `dnzn labs ·
  ${version.replace(/^v/, '')}alpha` — `0.1alpha` from `App.version()` `v0.1` (measured: `version
  string` in the ABI, `v0.1` the deploy default). `CFG.version` and `__VERSION__` go: `grep -c
  "'v0.1'" app/src/index.html` → `0` and `grep -c VERSION app/src/index.html` → `0`; `app/build.mjs`
  keeps its `VERSION` default only if something else reads it, else drop it too. Until the read
  answers the footer shows nothing, not a placeholder.
- The tag line `<a class="alpha" href="#/docs#disclaimer">alpha software is alpha, act
  accordingly.</a>` in `layout.html`'s header under the lockup — every view — and in the landing's
  hero under the prose (Rake's placement). `.alpha` from Rake's `theme.css` 189–191 goes in
  **`drop.css`**, not `theme.css` (t01 pins that file byte-equal to the mockup, which has no
  `.alpha`). The link's target is t03's Disclaimer section; until t03 merges it lands on the scaffold's
  docs page top — say so in the handoff, and do not add a section to `docs()` here.
- The widget's `alpha` word is t04's.
- Names: port `NAMES`, `resolveName`, `nameSweep`, `resolveAddr`, `addrField`, `isAddr`,
  `checksumOk`, `BAD_SUM` (Rake 337–470) verbatim but for the registry gate's copy — *names resolve on
  mainnet and Sepolia* — wired to the owner field on `#/create`, the ownership field, the operator
  field and t01's load field, and `nameSweep()` after every paint. Unexercised here (decision 17: anvil
  has no registries; M04 is where it is first driven); the check is that on anvil every name input
  shows the sentence and the network log shows no request for it.

**Check.** `grep -ci alpha app/src/index.html` ≥ 2 and `grep -c 'act accordingly' app/src/layout.html`
→ `1` (0 and 0 today); `grep -c '\.alpha' app/src/drop.css` ≥ 1; `diff app/src/theme.css
docs/brainstorming/design/src/theme.css` still empty; on the dev build the footer reads `dnzn labs ·
0.1alpha` and `document.querySelectorAll('.alpha').length` is 2 on `#/` and 1 on every other route;
`grep -c 'async function nameSweep' app/src/index.html` → `1`.

### Step 7 — Fixtures: the vault

`test/mocks/Mocks.sol` gains `MockVault` — one constructor-given signer, `isOwner(address) view
returns (bool)`, `exec(address to, bytes calldata data) payable` guarded to the signer, a `receive()` —
the twelve lines rehearsed on the 8599 chain (compiled, deployed, `isOwner` answering `0x…01` for the
signer and `0x…00` otherwise, `exec` relaying a `sweep` with its `Swept` log). `scripts/forge/Seed.s.sol`
deploys one with anvil key 4 (`0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65`) as signer and creates a
third drop under `VAULT_SALT` (`vm.envBytes32`, low 12 bytes `3`, the same `code.length` guard as
the others), `create{value: 0.2 ether}("vault drop", address(0), address(vault), uint32(block.timestamp)
+ 30 days, false, salt)` — and **no rows**: the owner is the vault from its first block, so every
listing goes through the vault, and listing through the copied calldata is exactly what the vault view
is for (step 8 item 6 does it; the signoff pass can too). The seed's console prints `vault <address>`
and `vault drop <address>` beside the others. `mk/15-seed.mk` exports `VAULT_SALT` beside the others. `make addresses` will list `MockVault` as a line, as it does `RejectingRecipient`
after t01 — expected, say so. The token drop is **not** seeded: step 4 creates one by hand in the
recorded run, and a token fixture with a real `symbol()` is the signoff pass's to ask for.

**Check.** After `make deploy`: `cast call <factory> "predict(bytes32)(address)" $VAULT_SALT` has
code, its `owner()` is the `MockVault` address `make addresses` prints, `cast call <vault>
"isOwner(address)(bool)" <key 4>` → `true` and for key 0 → `false`; `grep -c MockVault
test/mocks/Mocks.sol` ≥ 2 and `grep -c VAULT_SALT scripts/forge/Seed.s.sol mk/15-seed.mk` → 1 and 2
(0 today); `forge test` count unchanged (`MockVault` has no test); `forge snapshot --check
--no-match-test 'testFuzz_'` exit 0.

### Step 8 — The recorded run

A fresh anvil on your ports, `make deploy`, then from the dev build, in this order, each hash with its
`status` in the handoff and the page's view after each beside `cast call … snapshot(0, 10)`:

1. `create` ×4 (step 4: plain, strict, the refused used salt with its network log, the token drop).
2. `seed` 0.05 to the plain drop (`sctl`) · `add` of three rows · `set` of one · `revoke` of one ·
   `claim` from a listed `?from=` · `claimFor` from the owner view.
3. The 215-line paste on a fresh drop: two `add` hashes.
4. `setOperator` · `transferOwnership` · `acceptOwnership` from the nominee (hold) · `freeze` (two
   acknowledgements, hold) · `sweep` after the clock moves past a deadline (`cast rpc
   evm_increaseTime`, `evm_mine`; t01's `make deploy` already moved it once).
5. Refusals, none sending: `Expired` (strict drop, key 3), `PayFailed` (the rejecting recipient),
   `AlreadyListed`, `Underfunded`, the used salt, strict-with-no-deadline. `NotOwner` is not
   reachable from the page — a visitor sees no owner control — so it is shown with `cast call <drop>
   "freeze()" --from <key 1>` → `0x30cd7471` and the table's sentence is test 16's.
6. The vault: copy `sweep` calldata with `?from=` key 4, decode it, submit it through `exec`.

Zero console errors and zero failed requests across the run, read with the browser's console.

### Step 9 — Size and clean

`make dapp-nodev` prints raw and gzip bytes; record them against `main`'s `raw 20457 · gzip 7250` and
t01's figure, with `ceil(gzip / 24,000)` (`Chunks.s.sol` `MAX_CHUNK`). The milestone's estimate for the
whole page is two chunks; Rake's reading-plus-writing page was 23,036 gzipped at its writes task, 964
bytes under one chunk — **expect this task to cross into a second chunk, and that is a measurement,
not a failure** (criterion 10; t03 and t04 re-measure). Then, each immediately after `forge build
--force`: `forge test` (64 passed in 5 suites — nothing under `src/` or `test/*.t.sol` moves), `forge
snapshot --check --no-match-test 'testFuzz_'` exit 0 with no `Diff in`, `forge lint` with no finding
(the build-cache line it prints after a build is not one — criterion 9, amended 2026-11-16) and
`forge fmt --check` printing nothing (lint reads `src/` only — `Mocks.sol` and the seed are held by
`fmt` and by the build's warning greps), `node --test test/*.test.mjs`, `make deploy`, and `git status
--porcelain` empty after every one. `git diff --stat origin/main -- src/` empty.

### Step 10 — Docs

`AGENTS.md` § The dapp gains one bullet each for `tx()` (preflight, then send; `data` not `message`;
the two error shapes), the paste editor and the cap (`S.cap`, chunked sends, the estimate label), the
view (`owner` / `vault` / `pending` / `visitor`, the raw `isOwner` probe), and the alpha marker
(`App.version()` at boot plus the marker; the tag line's two sites; removal per decision 24).
`HANDOFF.md` beside this file, naming the Rake commit each port came from (`bce6b0f`), every hash of
step 8, every figure labelled with the chain state it was read on, and the baseline re-measured on
the gate commit (§ Baseline above) with the differences named.

`git diff --stat origin/main` names exactly: `app/src/index.html`, `app/src/layout.html`,
`app/src/drop.css`, `app/src/model.js`, `app/build.mjs` (only if `VERSION` goes), `mk/15-seed.mk`,
`scripts/forge/Seed.s.sol`, `test/mocks/Mocks.sol`, `test/model.test.mjs`, `AGENTS.md` and the
handoff. Nothing under `src/`, `test/*.t.sol`, `test/fixtures/abi/`, `.gas-snapshot`, `snapshots/`,
`docs/REFERENCE.md`, `app/src/theme.css`, `scripts/forge/Chunks.s.sol`, `scripts/forge/Deploy*.s.sol`,
`tools/`, `procs/`, `foundry.toml`, `.github/`.

## Acceptance criteria

M02 criteria 3 (the write-side states), 4, 5, 7 (all but the Disclaimer section and the widget word),
and the task's own. Every command through `devbox run --` from the repo root, pipelines as script
files, `forge build --force` immediately before each count. Baseline: `main` at `1e34476`,
2026-11-16, a proxy for t01's merge — each row says what it prints there; re-run on the gate commit.

| # | Criterion | On `main` today |
|:--|:--|:--|
| 1 | **Criterion 4.** From the dev build each of `create` (strict toggle present, default off, refused with no deadline), `add`, `set`, `revoke`, `claim`, seed (plain ETH, `sctl`), `sweep`, `setOperator`, `freeze` (two acknowledgements, hold), `transferOwnership` and `acceptOwnership` (hold) lands `status 0x1` and the view after each equals `snapshot()` from cast — the handoff lists every hash; `create` shows `predict(salt)`'s address before sending, the salt is `Model.salt(ACC, n)`, and a second create on the same salt is refused on `eth_getCode` with no `eth_sendTransaction` in the network log; every write preflights with `eth_call` and renders the refusal through the table; a `?from=` that `isOwner` answers true for gets the owner view as copy calldata, and the copied bytes decode with `cast calldata-decode` and land through the vault's `exec` | red: `grep -ci 'tx(' app/src/index.html` → 0; `create(` 0; `eth_getCode` 0; `isOwner` 0 |
| 2 | **Criterion 5.** In the add drawer a bad line is error-coloured, a repeated line amber, an already-listed address dim with the `AlreadyListed` sentence, a batch past the surplus (`Model.solvency(snap).surplus`, `free` until #37's `9327d85`) shows the shortfall in amber, and the button is locked until the batch is clean and covered; 215 lines on anvil read *2 batches* and send two `add` transactions; `Model.chunk(215 rows, 214)` → `[214, 1]` in the test; the `.solv` strip labels the cap an estimate derived from the block gas limit and M01's measurement | red: no paste editor (`grep -ci paste` → 0); no `chunk` export |
| 3 | **Criterion 3, write side.** `Claim` is live in both `open` states and absent in `expired`; the claiming state is `tx()`'s three lines; the `RejectingRecipient` `?from=` shows the `PayFailed` sentence with nothing sent and `allocationOf` intact; after a landed claim the panel reads `claimed` from a re-read of the chain | red: no claim is sent today (`grep -ci claim` → 0); after t01 the button is a disabled stub and `grep -c 'arrives in the next task'` → 1, which this task takes to 0 |
| 4 | **Criterion 7, this task's half.** Footer reads `dnzn labs · 0.1alpha` from `App.version()` read at boot — `grep -c "'v0.1'" app/src/index.html` → 0 and `grep -c VERSION app/src/index.html` → 0; the tag line is in `layout.html` (`grep -c 'act accordingly'` → 1) and in the landing hero, linking `#/docs#disclaimer`; `grep -ci alpha app/src/index.html` ≥ 2; `grep -c '\.alpha' app/src/drop.css` ≥ 1; `diff app/src/theme.css docs/brainstorming/design/src/theme.css` empty | red: 0, 0, 0; `'v0.1'` → 0 but `VERSION` → 1 (the `__VERSION__` token) |
| 5 | **Criterion 1, the other half.** `test/model.test.mjs` carries tests 16–23 of step 1; test 16 derives the 14 signatures from `docs/REFERENCE.md`'s two error tables (asserting 12 and 2) and finds every selector a key and no key extra; `grep -c 'function ' app/src/model.js` → `11`; `node --test` total is t01's plus 8 | red: no `model.js`; 27 tests |
| 6 | **The fixtures.** After `make deploy`: `predict($VAULT_SALT)` has code and its `owner()` is the `MockVault` in `make addresses`; `isOwner(key 4)` → `true`, `isOwner(key 0)` → `false`; `grep -c MockVault test/mocks/Mocks.sol` ≥ 2; `grep -c VAULT_SALT mk/15-seed.mk` → 2 | red: 0, 0 |
| 7 | **One path.** `grep -c 'const send' app/src/index.html` → 0; `grep -ci eth_sendTransaction` → 1 and that line is inside `tx()`; `grep -c 'async function tx('` → 1 | red: `const send` → 1 (the scaffold's), `tx(` → 0 |
| 8 | **Names ported, not exercised.** `grep -c 'async function nameSweep' app/src/index.html` → 1; on anvil every name field shows *names resolve on mainnet and Sepolia* and the network log shows no request for it | red: 0 |
| 9 | **Clean.** `forge build --force` prints `Compiler run successful!` with `grep -c 'Warning ('` and `grep -c 'warning\['` both 0 over the log; `forge test` 64 passed in 5 suites; `forge snapshot --check --no-match-test 'testFuzz_'` exit 0, no `Diff in`; `forge fmt --check` prints nothing and `forge lint` reports no finding — `grep -c 'warning\['` → `0` over its output, never an empty output: after `forge build --force` it prints one build-cache line, `No files changed, compilation skipped` (38 bytes), on `main` too (amended 2026-11-16 from the t01 review, #37, where "print nothing" was found never to have held; lint reads `src/` only); `git status --porcelain` empty after build, test, snapshot, `node --test`, `make deploy`; `git diff --stat origin/main -- src/` empty | green (a regression gate): 38 files, 0, 0; 64/5; exit 0 |
| 10 | **Size.** `make dapp-nodev` prints raw and gzip bytes, recorded against `main`'s 20,457 / 7,250 / 1 chunk and t01's figures, with `ceil(gzip / 24000)`; a second chunk is recorded, not fixed | 20,457 / 7,250 / 1 (measured) |
| 11 | `git diff --stat origin/main` names only the files step 10 lists; `AGENTS.md` § The dapp carries the four bullets (`grep -c 'tx()' AGENTS.md` ≥ 1, `grep -ci 'cap' AGENTS.md` ≥ 1, `grep -c 'isOwner' AGENTS.md` ≥ 1, `grep -c 'alpha' AGENTS.md` ≥ 1) | red: 0, 0, 0, 0 |

## Out of scope

- **Any change to `src/`** — the AC is `git diff --stat origin/main -- src/` empty. A contract defect
  the writes surface goes in the handoff and a `carried` issue. `test/*.t.sol`, `test/fixtures/abi/`,
  `.gas-snapshot`, `snapshots/`, `docs/REFERENCE.md`, `app/src/theme.css` (byte-equal to the mockup by
  t01's criterion; `.alpha` lives in `drop.css`).
- `#/docs` and the Disclaimer section the tag line links to — t03 (#26 ruled option 1: the engineer's
  text is a draft). The widget and its `alpha` word, `App.sol`, `Chunks.s.sol`, `tools/chain-doc.mjs`
  — t04.
- Exercising name resolution against a registry — M04. Only the port and the gate are this task's.
- Re-deriving the batch cap. Criterion 5 fixes the formula and t01's test pins 214; the 15,157,094
  measurement is recorded on #27 for M04's per-chain figures, not acted on here.
- A token drop in the seed, a `symbol()`-bearing mock token, `credit` from the page (operators are
  contracts, decision 25; the page shows them, it does not act as one), `snapshot` paging past 50 rows,
  Rake's log windows (`rangeCap`, `isPruned` — M04).
- The bar's height and the accent hue — the Product Owner's at the signoff pass.
- Amending `MILESTONE.md` (criterion 4's wording names `freeze` with "two acknowledgements"; the
  ownership writes carry three, per the brief) — the architect's bookkeeping at review.
- Carried from t01: [#41](https://github.com/dnznlabs/drop/issues/41) — the drop page's *show all N
  recipients* expands only the first snapshot page. Paging past 50 rows is M04's (above); the issue
  stays open, not a step here.

## Open questions

One for the Product Owner, with a default the engineer takes. Everything else is ruled: decision 3
fixes the two deadline modes and the default, 11 the salt, 20 the sentences, 21 `PayFailed`, 24 the
marker, 26 the seeding copy, and criterion 5 the cap.

1. **Question.** Where does `claimFor` appear in the dapp, given anyone may call it and the listed
   address is paid either way?
   **Options.** (a) In the owner view only, a *claim for them* link on each claimable ledger row —
   costs one `.link` per row and nothing on the visitor's or recipient's screen. (b) For every
   connected wallet, the same link — costs a control on a stranger's page that spends their gas on
   someone else's entry, which the brief's § 5 warns reads as a prize screen. (c) Not in the dapp;
   `cast` only — costs the signoff pass the way to pay the rejecting recipient's row from a browser.
   **Recommendation.** (a): the owner is who sponsors a recipient's gas in practice, and it is the
   only placement that adds nothing to the page a phisher imitates.
   **Default and deadline.** (a), taken at step 3 if there is no answer by the time this task starts;
   a different answer costs one render function.
   **Record.** `ROADMAP.md` § Decisions, as an addendum to decision 9; an issue labelled `decision`
   carries these five lines and is linked here when it is opened.

## Context

- The criteria: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 3, 4, 5, 7 (this task's),
  1 (the `revertMessage` half), 10 and 11 (re-measured as step 9), § Out of scope, § Phases (Phase 2's
  row), § One-way doors.
- Rulings: [`ROADMAP.md`](../../../../ROADMAP.md) § Decisions 1 (claimed is final — `set`'s floor),
  2 (two-step ownership — the pending view and the accept bar), 3 as ruled (the toggle, default off,
  refused with no deadline; which writes stay open after a strict deadline), 9 (`claimFor` pays the
  listed address; the widget never sends), 10 (no timelock — ownership and freeze are immediate),
  11 (sender-bound salts), 17 (names, later), 20 (sentences), 21 (`PayFailed`, the entry stays
  claimable), 24 (alpha), 25 (operators are contracts; `credit` is theirs), 26 and
  [#13](https://github.com/dnznlabs/drop/issues/13) (the seeding sentence this task puts under the
  seed fields; t03 puts it in `#/docs`); § Findings carried forward 1 and
  [#27](https://github.com/dnznlabs/drop/issues/27) (the cap; the 214-entry estimate above is this
  task's contribution to it).
- The design: `docs/brainstorming/DESIGN_HANDOFF.md` § 4.3 items 8–10 (the status line, the owner bar,
  the drawer), § 4.4 (the panel's write states), § 4.5 (the drawer and its refusals; the vault view),
  § 4.6 (`#/create`), § 5 (amber is withdrawn or short, error is cannot proceed; the `.ethin` control),
  § 7 (names); `docs/brainstorming/design/src/{app.js, drop.css, theme.css}` at the lines each step
  names.
- The contract: `docs/REFERENCE.md` — § Drop § Functions (every write's caller and refusals; `sweep`'s
  cap; `transferOwnership`'s zero-address and self cases), § Errors (the 14, test 16's source),
  § DropFactory (`create`'s argument order and the used-salt warning), § Gas (the cap's constants);
  `src/Drop.sol` `_live` (the strictly-greater comparison) and `transferOwnership` (one-step
  renounce).
- Ports, all `dnznlabs/rake` `main` at `bce6b0f`: `app/src/index.html` 137–184 (`txSay`, `tx`,
  `txError`, `copyCalldata`), 337–470 (`isAddr`, `checksumOk`, `BAD_SUM`, `NAMES`, `resolveName`,
  `nameSweep`, `resolveAddr`, `addrField`), 898–961 (`WRITES`, `VIEW`, `wctl`, `sctl`, `bindWrites`,
  `HOLD_MS`, `holdToFire`), 971 (`.alpha`), 1103–1123 (`signsFor`, `ownerView`), 1323–1400
  (`ACKS`, `ownershipHTML`, `bindOwnership`), 1569–1733 (the create draft, `ethIn`, `field`,
  `createPredict`, `paintCreate`); `app/src/model.js` (`ERRORS`, `revertMessage`, `salt`, `wei`);
  `app/src/theme.css` 189–191 (`.alpha`); the sibling plan and handoff
  `docs/milestones/m02/tasks/m02-t03/{TASK,HANDOFF}.md` there — the handoff's § Deviations (error
  selectors held against the contract; countdowns on the chain's clock; the editor refuses what the
  contract would; `revertMessage` takes what it needs to decode) and § Decisions (reload from the
  chain after a write; an `args` thunk that throws is how a field reports itself; the drawer survives
  a write); `docs/milestones/m04/tasks/m04-t09/TASK.md` (the alpha marker as built).
- This repo: [`m02-t01/TASK.md`](../m02-t01/TASK.md) (every read-side name used here; the fixtures;
  the `now` rule), `docs/milestones/m01/tasks/m01-t03/{TASK,HANDOFF}.md` (the strict flag's shape
  and tests), `AGENTS.md` § Conventions (vocabulary), § Gotchas (worktrees without `lib/`; lint and
  the cache; the snapshot filter), § The dapp.
- Carried: #13 (the seeding sentence, here under the seed fields; closed by t03), #27 (the cap; the
  measurement above), `runner` #32 (the dust floor, t01's).
