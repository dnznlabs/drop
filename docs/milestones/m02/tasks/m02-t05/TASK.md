# m02-t05 — Close-out: the caps on `set` and `revoke`, and what t04 left

Milestone: [M02](../../MILESTONE.md) · Phase: 3 — Docs and the widget (its close-out row)

When this is done [#27](https://github.com/dnznlabs/drop/issues/27) closes. `set` and `revoke` each
have a measured cost per entry in `snapshots/DropGasTest.json`, `Model.batchCap` answers a cap for
each of the three verbs, the drawer divides a list by its own verb's cap, and `docs/REFERENCE.md`
§ Gas and `#/docs` state the three figures and how each is derived. The two lines that say
*add's cap; … unmeasured* are gone. The two deploys t04's handoff lists as not run are run, and the
milestone's tables say what merged. After it, only Phase 4, the signoff, is left in M02.

**Roles.** Solo mode, as t04 was (ruled by Denizen on 2026-12-06 in session): the architect's and
the engineer's work are both done in his session. Merging stays his.

**Gate: `m02-t04` merged.** It is: [#64](https://github.com/dnznlabs/drop/pull/64) at `2592687`.
Branch `m02/t05-closeout` from `origin/main`.

**Baseline.** `main` at `1356b91`, 2026-12-06. `node --test test/*.test.mjs` 256 passed.
`app/dist/widget.js` is 9,770 bytes. `snapshots/DropGasTest.json` holds `add_1` 114,717, `add_10`
736,105 and `add_100` 6,950,056, a marginal 69,043. `app/src/model.js` 33 has
`PER_ENTRY = 69643n, FIXED = 66000n` and `batchCap(gasLimit)` answers 214 at 30,000,000;
`app/src/index.html` 664 stores it once as `S.cap`, and 1859 and 1868 print *add's cap; set's own
per-entry cost is unmeasured* and the same for revoke. `forge test` passed 70 in t04's handoff:
re-run it and the page's three sizes on the branch before the first edit, through `devbox run --`,
and record them.

## Plan

### Step 1 — Measure, in `test/DropGas.t.sol`

Nine tests beside the three, each one call recorded with `vm.snapshotGasLastCall`:

| Names | The call | The rows before it |
|:--|:--|:--|
| `set_1`, `set_10`, `set_100` | `set` raising each row's total | listed, untouched |
| `setReopen_1`, `setReopen_10`, `setReopen_100` | `set` on each row | listed, then revoked |
| `revoke_1`, `revoke_10`, `revoke_100` | `revoke` | listed, untouched |

**The rows must be cold.** A forge test is one transaction, so rows listed inside the test body are
warm when `set` reads them and the figure comes out low. That is the reason the file already takes
one measurement per test. List the rows, and revoke the ones to re-open, in `setUp()`, in drops made
there for the purpose and funded to cover the raised totals. Then prove it rather than assume it:
measure `set_10` once with its listing moved into the test body, and record both figures in the
handoff. If `setUp()` does not leave them cold, use `vm.cool` on the drop and record that instead.

**`add`'s three figures must not move by a gas.** The diff of the JSON is nine added keys and
nothing else. If one moves, stop: put the nine in a second contract in the same file that records
into the same group, `vm.snapshotGasLastCall("DropGasTest", name)`, and say so in the handoff.

Regenerate `.gas-snapshot` as `AGENTS.md` § Gotchas says, through devbox, after `forge clean` and
`forge build --force`.

### Step 2 — `Model.batchCap(gasLimit, verb)`

`verb` is `'add'`, `'set'` or `'revoke'` and defaults to `'add'`, so t01's pinned 214 holds
unedited. One constant per verb, each the marginal figure, `(x_100 − x_10) / 90` under integer
division, plus calldata by add's rule (16 gas a non-zero byte, 4 a zero one): about 600 for an
address and an amount, about 400 for an address alone. `set`'s is the larger of its two marginals,
since one list may mix open and revoked rows. `FIXED` stays 66,000 for all three.

### Step 3 — Two ceilings on every cap

A cheaper entry means a longer batch, and past a point the block is no longer what stops it.

1. **Gas a transaction may carry.** EIP-7825 caps one transaction at 16,777,216 gas, whatever the
   block holds. The gas bound becomes the smaller of half the block and that figure.
2. **Bytes a transaction may be.** geth's pool refuses a transaction over 131,072 bytes. A batch is
   `4 + 128 + 64n` bytes for `add` and `set` and `4 + 64 + 32n` for `revoke`, before the envelope.
   Leave 1,024 bytes for the envelope.

The cap is the smallest of the bounds. On anvil's 30,000,000 neither moves `add`'s 214. **Both
figures above are from memory.** Read the EIP and geth's `txMaxSize` before pinning either, and cite
each in the comment beside its constant. One that cannot be confirmed stays out and goes in the
successor issue (step 8).

### Step 4 — The page

`S.cap` becomes one cap per verb, read at the same place. The `set` and `revoke` editors chunk by
their own verb's cap, their vault line (*paste at most N lines*) names it, and their help line takes
the form add's has, without the two *unmeasured* clauses. In `#/docs`, the sentence *Changes and
revocations are divided at the same size; their own cost per entry has not yet been measured*
gives way to their figures and sizes at thirty million. The wording is the Product Owner's
(decision 18); the figures are the measurement's.

### Step 5 — `docs/REFERENCE.md` § Gas

A table for `set` (both cases) and one for `revoke`, each with its marginal figure in bold, the
calldata estimate, the two ceilings with their sources, and the three caps at 30,000,000. Move the
*Measured at* line to this task's commit and date. The sentence handing the per-chain choice to M02
through #27 now names the successor issue. `test/docs.test.mjs`'s `table('## Gas')` reads the
section's first table: keep `add`'s first, or name the tables.

### Step 6 — Tests

Nothing removed or weakened.

- `test/model.test.mjs`: `batchCap` for each verb at 30,000,000; the default is `'add'`; each
  ceiling biting, at a gas limit chosen to make it; a limit under the fixed cost answers 0 for all.
- `test/docs.test.mjs`: every new row equals the JSON; each bold marginal is computed from the
  JSON; **each of `Model`'s per-entry constants equals its JSON marginal plus its stated calldata**,
  `add`'s included, which nothing holds today; the `#/docs` section carries each verb's cap at
  30,000,000 as `Model` answers it, and no longer the word *unmeasured*.
- A page-level test, in the manner of the others that lift functions from `index.html`: the `set`
  and `revoke` editors chunk by their own caps, not `add`'s.

### Step 7 — The anvil record

On the dev chain, `eth_estimateGas` for one cap-sized batch of each verb, on a drop listed for the
purpose (the big table's 1,000 rows may be too few for `set`'s cap). Record each estimate and its
share of the block. **Recorded, not gating:** Lakos measured `add`'s 214 at 15,157,094, which is
50.5% of the block, and ruled on #27 that the formula stays as pinned. Then, in a browser against
the dev dapp, one `set` and one `revoke` of a list longer than the cap: the batches sent, in order,
and the page after.

### Step 8 — What t04 left, and the books

- Criterion 11's last clause: the 31338 deploy, and a deploy on a fresh chain.
- Criterion 10 re-measured after step 4 (`make dapp-nodev && make chunks && make chain-doc`): raw,
  payload, `html()`, chunks, and the widget's bytes, which this task should not move.
- `MILESTONE.md`: t04's row to *merged* with #64 and `2592687`; this row; criterion 5's sentence
  about the cap. `AGENTS.md`: the paste-editor bullet. `docs/ROADMAP.md` if a figure it quotes moved.
- `HANDOFF.md`, with every figure and where it came from.
- A successor to #27, labelled `carried` and `m04`: the three caps against each public chain's
  block gas limit and its endpoint's gas caps, step 7's estimates, `add`'s 50.5%, and any ceiling
  step 3 could not confirm. #27 closes on merge, naming it.

The handbook's `docs/dapp-port.md` rows for the widget are written already, in the handbook.

## Acceptance criteria

1. `snapshots/DropGasTest.json` has the nine new keys and `add`'s three unchanged;
   `FORGE_SNAPSHOT_CHECK=true make test` and
   `forge snapshot --check --no-match-test 'testFuzz_'` both exit 0.
2. The handoff holds the cold-and-warm pair for `set_10`, and the cold figure is the larger.
3. `Model.batchCap(30000000)` is 214; with `'set'` and `'revoke'` it answers the figures
   `docs/REFERENCE.md` states, and the test that ties each constant to the JSON passes.
4. `grep -c unmeasured app/src/index.html` prints 0, and
   `grep -c 'not yet been measured' app/src/index.html` prints 0.
5. `node --test test/*.test.mjs` passes with step 6's tests added to the 256.
6. Step 7's three estimates and its browser run are in the handoff.
7. Criterion 10 re-measured; criterion 11 in full, both deploys included;
   `git diff --stat origin/main -- src/` is empty.
8. #27 is closed by the PR and its successor is open with both labels.

Milestone criteria closed: 5 (the cap, for all three verbs, on anvil) and 11 in full. Criterion 10
is re-measured.

## Out of scope

- The caps against a public endpoint, and any per-chain table: M04, through the successor issue.
- Changing `add`'s constants or its 214.
- Any change under `src/`. A cost that looks wrong is a finding, not an edit.
- Splitting `DropTest` ([#14](https://github.com/dnznlabs/drop/issues/14)): M03.
- Phase 4. This task ends where the signoff starts.

## Open questions

1. **Which `set` is the cap's.** Default: the costlier of the plain and the re-open case, one cap
   for the verb. A cap per case would need the editor to know each row's state before it chunks.
2. **The ceilings.** Default: both in, each confirmed against its source first. They change no
   figure on anvil and decide every figure on a chain with a large block, so the alternative is
   to carry both to M04 and ship caps that are right only here.
3. **`add` at 50.5%.** Default: unchanged, as ruled on #27, and carried. If step 7 shows `set` or
   `revoke` further over half than `add` is, say so in the handoff and still do not tune it.

## Context

- #27 and its one comment; `docs/REFERENCE.md` § Gas; milestone criteria 5, 10 and 11.
- `test/DropGas.t.sol`'s header, for why the file is its own contract and how it measures.
- `struct Account` in `src/Drop.sol`: `allocated` and `claimed` share a slot and `revokedAt` has
  its own, which is why re-opening and revoking cost what they do.
