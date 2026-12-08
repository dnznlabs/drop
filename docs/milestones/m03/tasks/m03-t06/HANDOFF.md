# m03-t06 — handoff

Branch `m03/t06-runbook` · 2026-12-08 · solo mode

`RUNBOOK.md` is written, and every `sh` block in it has been run, in order, on two fresh anvils
(31337 and 31338) at `f1669ed`, with the real mined salts, the Ops vault as `OWNER` and the real
`DNZN_SALT`. Every address landed where step 1f predicted it before any transaction, and the
addresses were identical on both chains: `DropFactory` `0x00D7C420f2FC139C70F21C6BDa2122114CBBcbF8`,
`implementation()` `0x26392381d8ba95F8089A53d4538858c72E4A6ed7`, `App`
`0x00a39330a4bc65aB9C86267daA595af4c88e66af`, DNZN's first drop
`0x0103fFA7A38304Ba42CA15343D7B5652e22E1f24`. On each chain both documents arrived through one
`batch` sent from the vault's address, and `html()` and `widget()` hash-equal the build. The record is
`RUNBOOK.md` § Rehearsed on anvil. Nothing under `src/` moved.

**Where the figures come from.** Measured on 2026-12-08 through `devbox run --` (forge `1.7.1-dev`,
solc 0.8.34, node 24). The rehearsal ran from a clean worktree after `make setup`. A driver extracted
the file's `sh` blocks with `awk` and `source`d them in order under `set -eo pipefail`. Its only
lines not taken from the runbook are the substitutions § Rehearsed on anvil lists.

## Step 1 — the scripts place through the proxy

On an anvil with chain ID 31339 (port 8567), `FACTORY_SALT=0x…aa`:

| | value |
|:--|:--|
| `cast create2 --deployer $PROXY --salt 0x…aa --init-code-hash 0x6b0181df…2fcd` | `0x339A144b28400De111db431d45b9e0176DCBf2Bb` |
| `Deploy.s.sol`'s `DropFactory` log line | `0x339A144b28400De111db431d45b9e0176DCBf2Bb` |
| `transactionType` | `CREATE2` |
| `transaction.to` | `0x4e59b44847b379578588920ca78fbf26c0b4956c` |
| `transaction.input`, first 32 bytes | the salt, `0x…aa` |
| `make addresses RPC=… CHAIN_ID=31339` | `DropFactory 0x339A144b…CBf2Bb`, with no stale note |

All three equalities hold. `make addresses` needs no change. On the same anvil, after
`anvil_setCode $PROXY 0x`, the proxy's presigned keyless transaction was published (a funded signer
`0x3fab1846…5362`). It landed `0x4e59b448…` with the same 69 bytes, which is what `RUNBOOK.md` § 1 now
prescribes where the proxy is absent.

## Step 5 — the salts

The init-code hashes were read at `1616c22`, the merge of #79, which has the same `src/` as `bbcc853`,
from a populated `lib/` after `forge build --force`. They equal the plan's baseline:

| | init code | keccak | salt | address |
|:--|--:|:--|:--|:--|
| `DropFactory` | 9,001 bytes | `0x6b0181dfa04b698d0610c11d66e79154e15f2dc4f3380021f7d99da0ed562fcd` | `0x82ad3084eb2450e455309e3c4253d39b9f576edab5968eef39af65d29ecf88c4` | `0x00D7C420f2FC139C70F21C6BDa2122114CBBcbF8` |
| `App`, `OWNER` vault, `v1.0` | 7,510 bytes | `0xb25f7263c1d4a6b780ecf711decb8d1f06357b37e8a2d93ae0ed0ac16bf068dc` | `0x9a3ddf728d43938dabc6fdf1c0b36d5c5bd2bf539966970bfff2926ac0ad5085` | `0x00a39330a4bc65aB9C86267daA595af4c88e66af` |

The baseline salts are kept rather than re-mined, because the hashes did not move. A fresh mining
run found other salts for the same prefixes in 1.8 ms and 1.1 ms, which shows only that the choice
is arbitrary. `cast create2 --salt <recorded> --init-code-hash <recorded>` re-printed both recorded
addresses. Both hashes, read again after a second `forge build --force`, are unchanged. DNZN's
address was computed offline from the factory's address, the implementation's `CREATE2` at salt
zero, and the PUSH0 clone's init code. `RUNBOOK.md` § 0 states it as `DNZN`, and step 1f refuses when
the computation disagrees.

## Step 6.4 — the upload, ported

The sources are `shared`'s `templates/onchain-dapp/files/` at `c2c9a14`: `scripts/forge/Chunks.s.sol`
(`write()`, `_payload`, `_maxChunk`, `_write`), `tools/upload-calldata.mjs` and its test,
`test/Chunks.t.sol`, and the `chunks-write`, `upload-calldata` and `upload-verify` targets in
`mk/30-onchain.mk`, with its `NONDEV_DIST` guard. The template knows one document. The port adds:

- the widget's list to `write()`, which prints `WIDGET_POINTERS=` beside `POINTERS=`;
- `--widget-pointers` to the tool, checked byte for byte against `app/dist/widget.js`, and both lists
  in `--live`;
- **the vault's `batch` as the printed call**: `to` the vault, `batch([App, App], [0, 0],
  [setChunks(…, true), setWidgetChunks(…)])`. The template prints one `setChunks` addressed to `App`.
  Each setter is simulated from the owner on its own, because a vault's `batch` cannot be simulated
  where the vault has no code, and the two setters touch disjoint state;
- a widget re-upload test in `test/Chunks.t.sol`, and seven widget cases in the tool's test (15
  cases in all).

**One change under `app/`, which the milestone's out-of-scope list does not name:**
`app/build.mjs` now writes `app/dist/build.json` (`chain`, `dev`), three lines from the shared dapp
template. The ported tool and `NONDEV_DIST` refuse a dev bundle or another chain's by reading it, and
Drop's build wrote nothing they could read. It changes no byte of the page or the widget.

**Proposed back to `shared`** as an issue, linked from the PR: the widget's list for the template,
and the `batch` form wherever an `App` serves more than one document.

## Deviations

The runbook was walked four times. Each walk that stopped was fixed in the file and walked again from
the top:

1. **`cast call --create <code> --rpc-url …` is refused.** Everything after the code is read as the
   call's arguments (`error: unexpected argument '--rpc-url'`), so step 1d's EVM check could never
   pass. It is now `cast call --rpc-url "$RPC" --create …`, the order `rake` used. Fixed in `487d928`.
2. **The funding gate compared wei in bash integers.** Anvil's 10,000 ETH balance is 10^22 wei, and
   bash answered `integer expected`. Bash integers stop at about 9.2 ETH, so the gate would have
   failed for any real key holding more than that. The comparison is now `node` `BigInt`. Fixed in
   `cc0b43c`.
3. **The gate checked nothing on the first passing walk.** `WRITER_GAS` and `CREATOR_GAS` were 0
   until a walk produced them, so every balance passed. They are now that walk's totals. Step 1d's
   "2,286 characters" comment was wrong by the newline and was only a comment. It is now a check on
   the runtime's length, 1,142 bytes. Fixed in `f1669ed`.
4. **The rehearsal funded the Creator key too late.** With the gate live, step 1 stopped on
   `CREATOR cannot pay step 6`, because the driver gave the Creator key its balance at step 6. The
   gate was right. The driver now funds it before step 1, which is what an operator must do too.

One stop was not the runbook's fault. In the main checkout, step 1a refused the tree because of an
untracked `scripts/commit-msg.sh` that is not this task's. That is the gate working. The rehearsal ran
from a clean worktree instead, which also exercised `make setup` from an empty `lib/`.

## Open questions

1. **`App`'s constructor owner:** the Ops vault, decision 41. `APP_SALT` was mined for it, and step
   4's procedure became the one-proposal upload.
2. **Real salts or zeros:** real, option (a). The addresses in § Rehearsed on anvil are the ones M04
   will broadcast if the bytes do not change. The vault's signing and the Creator key's custody were
   impersonated, and § Rehearsed on anvil says so.
3. **Ports:** 8555 for 31337 and 8556 for 31338. 8545 was held. Step 1 used 8567 (31339).

## Acceptance criteria

1. `grep -ciE 'as above|repeat for each chain' RUNBOOK.md` → **0**. It is one ordered list: § 0 sets
   the variables, and § 2's steps 1–7 run per chain.
2. `grep -n 'lock()' RUNBOOK.md` → lines **25, 29, 33**. § Not in this runbook is lines **23–35**.
3. § Rehearsed on anvil records eight equalities, each with the command that printed it: the factory
   predicted and landed, `implementation()`, `App` predicted and landed, and `predict($DNZN_SALT)`
   equal to § 0's `DNZN`. Each is identical across 31337 and 31338.
4. The four predictions are quoted from step 1f's output, which ran before any transaction, and appear
   above the deploy rows. In each log, block 7 (1f) precedes block 10 (`Deploy.s.sol`).
5. Both salts were read at `1616c22`, whose `src/` diff to `main` is empty, and re-printed. The prefixes
   are `00D7` and `00a3`.
6. Criterion 7's clauses: the Creator key, `RUNBOOK.md:100`; `cast code` of `predict` before `create`,
   `:405`; the EVM, `:160` (with `PUSH0` and `MCOPY` on the same paragraph, and step 1d's check that
   executes all four); asset before funding, `:400`; the commit rule, `:165`; the table, `:129`
   onward, eight rows, one per `app/src/index.html:40` `NETWORKS` entry at the branch head, each
   naming `cast code $PROXY` and pointing at the 69 bytes quoted once above it; where the proxy is
   absent, `:143`.
7. `RUNBOOK.md:138`: "Performing these checks against a public endpoint is M04's, per chain".
8. `git diff --stat main -- src/` is empty. Under `test/`: `Chunks.t.sol` and
   `upload-calldata.test.mjs`, both ported. `.gas-snapshot`: four new rows, `ChunksTest`'s. On the
   branch head, `forge build --force` printed no warning. `forge test` ran 153 tests, the merge base's
   149 plus 4. `forge fmt --check` and `forge lint` were clean, `make slither` reported 0 results, and
   `node --test` ran 281, the merge base's 266 plus 15. CI is on the PR.
9. On each anvil: **one** transaction from the vault's address, `to` itself, carrying the **804-byte**
   `batch` calldata (`0xd049cb7c…` and `0x7b565a9a…`). The four chunks were contract creations by
   `0xf39F…2266`. Afterwards `html()`'s inflated sha256 and `widget()`'s sha256 equal
   `sha256sum app/dist/index.html` and `app/dist/widget.js`.
10. Four deviations, above.

## Gas

`WRITER` 18,723,375 (factory 1,989,137; `App` 1,568,671; three page chunks 10,999,237; the widget
2,166,330); the `batch` 209,345, measured alone and without the vault's `executeQueued` overhead;
`create` 117,743. Identical on both chains. § 0's gate uses 18,723,447, the previous walk's figure.
The two differ by the footer's commit hash inside the gzip.
