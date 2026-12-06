# m02-t05 — handoff

Branch `m02/t05-closeout` · 2026-12-06 · solo mode

`set` and `revoke` are measured per entry, `Model.batchCap(gasLimit, verb)` answers a cap for each of
the three verbs, and the drawer divides each list by its own verb's cap: **214 / 459 / 469** at a
30,000,000 block. Every cap is also bounded by EIP-7825's 16,777,216 gas a transaction. The two
*unmeasured* lines are gone from the page. The 31338 deploy and a fresh-chain deploy both ran, once
the dev seed was fixed (§ Deviations). #27 is carried as [#66](https://github.com/dnznlabs/drop/issues/66)
(`carried`, `m04`). Nothing under `src/` moved.

**Where the figures come from.** Measured on 2026-12-06 on this branch, through `devbox run --`
(forge 1.7.1, solc 0.8.34). Gas figures are `snapshots/DropGasTest.json`. The estimates and the
browser run used the long-running dev chain on 8545 (`chainId` 31337, block gas limit 30,000,000,
hardfork `Bpo1` per `anvil_nodeInfo`).

**Baseline**, `main` at `aa35653`, before the first edit: `forge test` 70 passed; node 256 passed;
`make dapp-nodev && make chunks && make chain-doc` raw 189,414, payload 59,056, `html()` 79,421,
three chunks, widget 9,770.

## The measurements

| key | gas | | key | gas | | key | gas |
|:--|--:|:-:|:--|--:|:-:|:--|--:|
| `set_1` | 25,151 | | `setReopen_1` | 62,381 | | `revoke_1` | 41,810 |
| `set_10` | 131,226 | | `setReopen_10` | 349,626 | | `revoke_10` | 324,698 |
| `set_100` | 1,192,047 | | `setReopen_100` | 3,222,147 | | `revoke_100` | 3,153,598 |

Marginals, `(x_100 − x_10) / 90`: `set` 11,786, `setReopen` 31,916, `revoke` 31,432; `add` still
69,043. The re-open premium is the `Account` word going from zero to non-zero; revoke's is
`revokedAt` written from zero.

**Cold, proven.** `set_10` measured with its listing moved into the test body: **51,926**, against
the cold **131,226** from `setUp()`. The test was temporary and is not committed.

**`add` did not move**: the JSON's diff is nine added keys. The three `add` rows in `.gas-snapshot`
did move (7,149,374 → 7,148,190, 873,120 → 873,464, 245,617 → 246,105): those are whole-test figures,
and the harness around the measured call changed (a larger `setUp()`, a different `vm.deal`). The
measured call is the JSON's, so the nine stayed in `DropGasTest`, not a second contract.

## The caps

`perEntry` = marginal + calldata by `add`'s rule: `add` 69,043 + 600 = **69,643** (unchanged), `set`
max(11,786, 31,916) + 600 = **32,516**, `revoke` 31,432 + 400 = **31,832**. `FIXED` 66,000.

| block gas limit | `add` | `set` | `revoke` |
|:--|--:|--:|--:|
| 30,000,000 | 214 | 459 | 469 |
| ≥ 33,554,432 (EIP-7825 binds) | 239 | 513 | 524 |

**The two ceilings** (open question 2), each confirmed against its source:

- EIP-7825, `EIPS/eip-7825.md` on `ethereum/EIPs` master: *Status: Final*, "16,777,216 (2^24)". In.
- go-ethereum `core/txpool/legacypool/legacypool.go` on master: `txSlotSize = 32 * 1024`,
  `txMaxSize = 4 * txSlotSize // 128KB`. **Confirmed, and left out**: under the gas ceiling the
  largest batch is 513 `set`s, 4 + 128 + 64 × 513 = 32,964 bytes, about a quarter of the 130,048 the plan
  allowed. A bound that cannot bind is a line nobody can test biting; `model.test.mjs` instead pins
  that no cap reaches it, so a cheaper verb or a dropped gas ceiling fails that test.

## Acceptance criteria

| # | Result | Measured |
|:--|:--|:--|
| 1 | met | nine keys added, `add`'s three unchanged; `FORGE_SNAPSHOT_CHECK=true make test` exit 0; `forge snapshot --check --no-match-test 'testFuzz_'` exit 0 |
| 2 | met | `set_10` cold 131,226, warm 51,926 |
| 3 | met | `batchCap(30000000)` 214; `'set'` 459, `'revoke'` 469, as § The batch cap states; the constant-to-JSON test passes |
| 4 | met | `grep -c unmeasured app/src/index.html` 0; `grep -c 'not yet been measured'` 0 |
| 5 | met | `node --test test/*.test.mjs` 264 pass, 0 fail: the 256, three model, three docs, two page (`test/batch-cap.test.mjs`). Nothing removed; `table()` now reads every table under a heading and still returns the first |
| 6 | met | § The anvil record |
| 7 | met | criterion 10 below; criterion 11: `forge build --force` 0 `Warning (`/`warning[`; `forge fmt --check` exit 0; `forge lint` 0 `warning[`; `forge test` 79 passed; both snapshot checks exit 0; `git status --porcelain` only this task's files; `git diff --stat origin/main -- src/` empty; the 31338 deploy on a fresh chain, exit 0 in 20 s |
| 8 | on merge | #66 open with `carried` and `m04` (the `m04` label created for it, "Closed by milestone M04", m03's colour); the PR closes #27 |

The mutation check for the page test: `setHTML` pointed at `S.cap.add` fails both tests.

## The anvil record

`eth_estimateGas` from the dev sender on a drop made for the purpose (`cap test`, salt low bytes
`0x7e5005`, 2,000 ETH, 469 rows listed in three `add`s, later 510):

| batch | estimate | share of 30M |
|:--|--:|--:|
| `add` × 214, fresh rows | 15,127,764 | 50.4% |
| `set` × 459, raising open rows | 5,699,438 | 19.0% |
| `revoke` × 469 | 15,084,713 | 50.3% |
| `set` × 459, re-opening revoked rows | 15,103,141 | 50.3% |

Open question 3: no verb is further over half than `add`; the worst is 0.4% over. Not tuned.

**In a browser.** Headless Chromium, the dev dapp on :3000 with `?rpc=…8545&from=<dev sender>`, the
drop at 510 rows (469 revoked, 41 open), *Manage recipients*:

- `set`, 510 lines at 1.5: *Set (2 transactions)*, help *510 entries in 2 batches of at most 459 —
  the cap is derived from …the measured cost of one change…*. Sent: block 61, 29,508 bytes (459
  rows), 12,021,454 gas used; block 62, 3,396 bytes (51 rows), 1,436,503. Both status 1. After:
  *set · batch 2 of 2 · landed in block 62*; unclaimed Ξ765.0000 = 510 × 1.5.
- `revoke`, the same 510 addresses: *Revoke (2 transactions)*, *at most 469*. Block 63, 15,076 bytes
  (469), 12,599,469 gas used; block 64, 1,380 bytes (41), 1,125,561. After: unclaimed Ξ0.0000,
  surplus Ξ2,000.0000.

No page error.

## Size — criterion 10

`make dapp-nodev && make chunks && make chain-doc` on 31337: `inflated sha256` `45202e7d…0578b2`
equals `sha256sum app/dist/index.html`; widget sha256 `41fd49cc…31e840` equals the file's.

| | bytes | baseline |
|:--|--:|--:|
| raw | 190,159 | 189,414 |
| gzip payload | 59,398 | 59,056 |
| `html()` | 79,877 | 79,421 |
| chunks | 3 | 3 |
| widget | 9,770 | 9,770 |

## Deviations

- **The dev seed, `scripts/forge/Seed.s.sol` and `mk/15-seed.mk`.** The fresh-chain deploy hung
  twice in the seed: 102 sent, 16 mined, `forge` polling receipts. `txpool_inspect` held nonces 16
  and 17, two big-table `add`s at 19,284,876 and 20,419,334 gas, with 84–101 queued behind them. With
  every transaction sent at once and out of nonce order, automine had nothing left to trigger the
  next block. The fix is `--slow` on the seed's `forge script`. *Corrected in review:* this note and
  the first commit blamed EIP-7825, but anvil does not enforce it (Lakos measured declared limits up
  to 29,000,000 accepted and mined at `Bpo1`), and the held transactions were in the pool, which the
  EIP's pool rule would have refused. `BIG_BATCH` is 100 all the same (about 7M gas, same thousand
  rows): 200 rows, about 20M with forge's margin, is over 2²⁴ on a chain that enforces it. The fixture had only ever been seeded onto an existing
  chain, which is why t04 did not see it.
- **`make deploy` on the long-running 31337 chain** stops at the first script with
  `CreateCollision` at the factory's deterministic address: nothing is sent. The fresh-chain deploy
  is the 31338 one; the 31337 chain took this branch's bundle through `make chunks`.
- The byte ceiling is confirmed and not applied (§ The caps).
- The `m04` label did not exist; it was created with #66.

## Not done

- Phase 4, the signoff.

## Open

- `revoke`'s 31,432 and `setReopen`'s 31,916 each carry a 20,000-gas zero-to-non-zero write. That
  is the contract's layout (`revokedAt` in its own slot), not a finding against it; M03's audit may
  have a view.
