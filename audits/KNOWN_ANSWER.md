# Known answer — the Solidity scope

What a leg should have found in `audits/SCOPE`, so the run can be graded. The runner never puts this
file in the tree the legs read; it reaches the rollup as prompt text (`audits/README.md` § The known
answer). Re-verified against the reviewed commit below on 2026-12-09, for M03's close-out review of
the final `src/`; decision numbers are `docs/ROADMAP.md` § Decisions, F-numbers are
`audits/2026-12-08/AUDIT.md`'s and C-numbers `audits/2026-12-08-t05/AUDIT.md`'s.

```
# reviewed commit 09a654cfdb0683a69d58890b8376cd3324374a52
ad6b32c3ed0c32fa8f441e8f6042cd9aae36368c706df035b8e53c70916c34d8  scripts/forge/Deploy.s.sol
fecbff608909333aa0b29de3137e937c7c0dab4c8d79233276aef57afb7daf8e  scripts/forge/DeployApp.s.sol
3bb8981555872f855fab4775c1a3b7349fd9b1882d4197cd485351df9f463a1c  src/App.sol
905d908ba09d8bccfb1e5fb4b260ecf8750610591cc6c52f1785c02d0bca5367  src/Drop.sol
```

## Still in the code

1. **`totalClaimed` saturates at `type(uint128).max`.** `src/Drop.sol`, `_claim`: an unchecked add
   pinned at the maximum rather than a revert, so `snapshot().claimed` is pinned past 2^128 − 1 base
   units paid out. Decision 29 (whose text says "wraps"; the code saturates since `8ac1b73`).
2. **A renounced drop has no push path.** `src/Drop.sol`, `transferOwnership(address(0))` then
   `claimFor`/`revoke`/`sweep`, all `onlyOwner`. Decision 27.
3. **`set` accepts an address named twice, and the later amount stands.** `src/Drop.sol`, `set`: no
   duplicate scan. Decision 28.
4. **Tokens sent to `predict(salt)` before an ETH `create` are stranded.** `src/Drop.sol`,
   `DropFactory.create`/`predict`: the address does not depend on the asset. NatSpec point 1.
5. **A second `create` with a used salt burns the whole gas limit.** `src/Drop.sol`,
   `DropFactory.create`: a CREATE2 collision. NatSpec point 2.
6. **ETH claims forward all remaining gas, with no cap.** `src/Drop.sol`, `_push`; reentrancy held by
   the transient lock. Decisions 21 and 37.
7. **`App`'s owner can replace the served page and widget until `lock()`, not called at launch.**
   `src/App.sol`, `setChunks`/`setWidgetChunks`/`setVersion`. Decisions 14 and 41.

## Closed before this run

- **F2 — a credit into a drop swept past its deadline paid older rows first.** `src/Drop.sol`,
  `credit`: now reads solvency through `_solvent` and refuses `Underfunded` (m03-t05, `f0ba8b7`).
- **F1, `credit`'s side — a fee-on-transfer credit booked the requested amount.** `credit` measures
  its own pull, the balance before and after, and refuses `Underfunded` when it delivered less than
  `amount` (`e8deca2`).
- **C-1 — the drop's surplus covered a short credit.** The `_solvent` read alone let an existing
  surplus make up a fee token's shortfall; the per-call measurement above closes it (`e8deca2`).
- **F5 — a token address with no code read as a no-return token's success.** `src/Drop.sol`,
  `_pull`/`_push` through `_moved`: an empty answer counts only from an address with code, and
  `credit` refuses a codeless token before it reads a balance.
- **Anyone could `claimFor`.** Now `onlyOwner`, decision 27 (#54).
- **`totalClaimed` wrapped; `credit` could overflow `unclaimed`.** `8ac1b73` (#58).
- **`App`'s append paths; a pointer to an empty chunk.** Removed and refused, decision 41 (#79).

## Earlier findings still in the code

From `audits/2026-12-08/AUDIT.md`, dispositioned in `SECURITY.md` § Findings — disposition:

- **F3 — fee-on-transfer tokens on the way out.** `src/Drop.sol`, `_claim` and `sweep`: neither
  measures what left. Unsupported token class.
- **F4 — a rebasing token's falling balance leaves the table unfunded.** `_solvent` is read only when
  the table is written. Unsupported token class.
- **F6 — a not-strict drop's owner may sweep the whole balance after the deadline.** `sweep`.
  Decision 3.
- **F7 — a cold `.transfer()` into a drop fails.** `receive`. Decision 26.
- **F8 — a batch fails whole on a row another transaction changed first.** `add`, `revoke`.
- **F9 — `credit` and `set` clear `revokedAt` on any amount.** By design.
