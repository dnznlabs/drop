# m03-t01 — handoff

Branch `m03/t01-measurements` · 2026-12-06 · solo mode

Criterion 2 holds. An ETH drop pays a real Safe v1.4.1 and a real multisig.software vault clone
through `claimFor` and through `claim()` sent by each wallet's own execution path. Neither call
reverts and each balance rises by its entry. The Safe's `receive` needs **4,029** gas beyond the
stipend and the vault clone's **404**, so nothing measured argues for a cap (decision 37 stands; no
`decision` issue filed). A page of `snapshot` costs **7,997 gas** a row, and the largest page that
ran under go-ethereum's default `eth_call` cap is **5,250 rows**, against the 50 the dapp reads.
Nothing under `src/` or `app/` moved.

**Where the figures come from.** Measured on 2026-12-06 on this branch, through `devbox run --`
(forge 1.7.1, solc 0.8.34). Gas figures are `snapshots/ClaimGasTest.json` and
`snapshots/DropGasTest.json`; the minima and the largest page are logged by their tests
(`-vv`).

**Baseline**, `main` at `6fb885e` (re-run on the branch at `6ced06d`, docs-only since), before the
first edit: `forge build --force` no warnings; `forge test` 79 passed across 5 suites;
`devbox run -- node --test test/*.test.mjs` 264 passed; `snapshots/DropGasTest.json` 12 keys;
`test/fixtures/bytecode/` and `tools/bytecode-fixtures.sh` absent; `const PAGE = 50`.

## Taken from Rake

All at `rake` `a5ab262`:

- `tools/bytecode-fixtures.sh`, unchanged but for the test file its header and the generated
  `PROVENANCE.md` name (`test/ClaimGas.t.sol`).
- `test/fixtures/bytecode/`: the four `.hex` files byte for byte, and `PROVENANCE.md` with the same
  one-word change.
- `test/ClaimGas.t.sol`'s harness from `test/PushGas.t.sol`: the etch at mainnet addresses, both
  codehash assertions, the clone's 45 bytes, `_minimumCap` from a state snapshot, and
  `test_vaultCloneDelegateCallIsReal` unchanged in substance.

**Regeneration.** `BLOCK=26283809 devbox run -- tools/bytecode-fixtures.sh` against its default
endpoint wrote all four files, and every byte matched the copies: `diff -r` against Rake's tree shows
only the renamed test file in `PROVENANCE.md`.

**Codehash, proven** (criterion 1). With the first byte of each fixture set to `00`, `setUp` fails:

```
[FAIL: Safe singleton fixture is not canonical v1.4.1: 0x41ef9a61… != 0x1fe2df85…] setUp()
[FAIL: multisig implementation fixture is not canonical: 0xb3e33e0b… != 0xca195fdf…] setUp()
```

## The claims

| recipient | receive minimum | `claimFor`, cold | over the EOA |
|:--|--:|--:|--:|
| an EOA that already exists | — | 29,840 | — |
| Safe v1.4.1 proxy | 4,029 | 36,169 | 6,329 |
| multisig.software vault clone | 404 | 32,544 | 2,704 |

`test_vaultCloneDelegateCallIsReal`: a 1-wei push through the clone costs 9,565 with the real
implementation and 9,510 with it emptied, and a capped `getOwners()` through the clone answers the
owner `create` wrote.

**Which `claim()` path each wallet took.** Both took their own. The Safe: `execTransaction` from its
one owner with a pre-validated signature, `r` the owner and `v = 1`, which the singleton accepts when
the owner is the sender. The vault: `execute` from its one owner with an approval-type signature, `r`
the owner and `v = 0`, which `Multisig.execute` accepts when the owner is the sender (read from the
vendored source at `e33c36d`). No `vm.prank` of the wallet was needed.

**Cold.** The drop is created and listed in `setUp`, so the drop, its implementation, both wallets and
both singletons are cold at the test's first statement; every measurement starts from a state
snapshot taken there.

## The page

| key | gas |
|:--|--:|
| `snapshot_0of50` | 15,640 |
| `snapshot_50of50` | 397,454 |
| `snapshot_50of1000` | 397,439 |
| `snapshot_1000of1000` | 7,994,893 |

Per row: `(7,994,893 − 397,439) / 950` = **7,997**. A straight line from it would put about 6,247 rows
under the cap; the run says 5,250, which is the memory term.

**The largest page.** `DropPageCapTest` lists 10,000 rows in `setUp` and binary-searches `limit`,
each probe a `staticcall` from the cold snapshot with `50,000,000 − 22,088` gas (21,000 intrinsic and
68 calldata bytes at 16). 5,250 fits; 5,251 does not, asserted. The cap is go-ethereum's `RPCGasCap`
default in `eth/ethconfig/config.go` on master, read 2026-12-06 (`--rpc.gascap`, "Sets a cap on gas
that can be used in eth_call/estimateGas"). The test runs in about 0.3 s, so open question 2's floor
did not arise.

**The twelve did not move**: the JSON's diff is four added keys.

## Deviations

- **The EOA is one that already exists.** A push to an empty account adds the 25,000-gas new-account
  charge, which put the fresh EOA at 54,840, above both wallets. The test deals it a balance in
  `setUp`, so the comparison is the wallet's own cost.
- **A third contract in `test/DropGas.t.sol`**, `DropPageCapTest`, so `DropPageGasTest`'s `setUp` stays
  at 1,000 rows; both share `DropPageHarness`. The largest page is logged, not recorded in the JSON,
  so the JSON's diff stays the four keys the plan names.
- **`.gas-snapshot`** gained 10 rows (5 `ClaimGasTest`, 4 `DropPageGasTest`, 1 `DropPageCapTest`), 87
  in all; the 77 before it did not move.
- `SECURITY.md`'s purpose line names the new section, and `test/docs.test.mjs` also holds its three
  `claimFor` figures to `snapshots/ClaimGasTest.json`.

## Acceptance

1. `forge test --match-contract ClaimGasTest` 5 passed; the codehash failures above.
2. Both minima and the three costs are in `SECURITY.md` and here; `snapshots/ClaimGasTest.json` holds
   the three.
3. `snapshots/DropGasTest.json` four new keys, twelve unchanged; `FORGE_SNAPSHOT_CHECK=true make test`
   exit 0; `forge snapshot --check --no-match-test 'testFuzz_'` exit 0; rows 87, `forge test --list`
   87.
4. § Gas carries `### A page of the table`; `devbox run -- node --test test/*.test.mjs` 266 passed
   (264 and two new). The new test fails on a wrong table figure.
5. `git diff --stat $(git merge-base origin/main HEAD) -- src/ app/` empty. No `#/docs` sentence was
   made false.
6. `forge build --force` no warnings; `forge fmt --check` 0; `forge lint` no `warning[`;
   `make slither` 0 results. CI: on the PR.

`forge test`: 89 passed across 8 suites.
