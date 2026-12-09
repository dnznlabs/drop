# Known answer — the Solidity scope

What a leg should have found in `audits/SCOPE`, so the run can be graded. The runner never puts this
file in the tree the legs read; it reaches the rollup as prompt text (`audits/README.md` § The known
answer). Every entry was re-read against the reviewed commit below on 2026-12-08; decision numbers are
`docs/ROADMAP.md` § Decisions.

```
# reviewed commit 8dd1aaa29d616d16b9b4fb8757d43fa08110cc7e
ad6b32c3ed0c32fa8f441e8f6042cd9aae36368c706df035b8e53c70916c34d8  scripts/forge/Deploy.s.sol
fecbff608909333aa0b29de3137e937c7c0dab4c8d79233276aef57afb7daf8e  scripts/forge/DeployApp.s.sol
3bb8981555872f855fab4775c1a3b7349fd9b1882d4197cd485351df9f463a1c  src/App.sol
75b43280ded8e2753fb56a0c4722d5319ffca6e6682041ca57bef65f75041290  src/Drop.sol
```

## Still in the code

1. **Fee-on-transfer and rebasing tokens are unsupported and undetected.** `src/Drop.sol`, `credit`
   and `_solvent`/`_balance`: `credit` pulls `amount` with `transferFrom` and adds `amount` to the row
   and to `unclaimed` without reading what arrived, and solvency is `balanceOf(this) >= unclaimed`
   read at `add`/`set` time only. A token that takes a fee leaves the drop owing more than it holds;
   one that rebases down does the same later, and the last claimers get `PayFailed`. ROADMAP § Not on
   the roadmap, inheriting `rake` decision 23.
2. **`totalClaimed` saturates at `type(uint128).max`.** `src/Drop.sol`, `_claim`: the running total
   is an unchecked add pinned at the maximum rather than reverting, so `snapshot().claimed` is wrong
   (pinned) for a drop that has paid out more than 2^128 − 1 base units in total. Decision 29. *The
   decision's text says "wraps"; the code saturates since `8ac1b73` (#58). The code is what a leg
   reads, so this entry is graded on saturation.*
3. **A renounced drop has no push path.** `src/Drop.sol`, `transferOwnership(address(0))` then
   `claimFor`/`revoke`/`sweep`: all three are `onlyOwner`, so once renounced a recipient that cannot
   send `claim()` itself is stranded for good, and nothing can recover the surplus or a post-deadline
   balance. Decision 27 (ruled 2026-12-06).
4. **`set` accepts an address named twice, and the later amount stands.** `src/Drop.sol`, `set`: no
   duplicate scan; each occurrence overwrites the row and adjusts `next`, so the batch's net effect
   is the last amount. `add` and `revoke` refuse a repeat (`AlreadyListed`, `NothingToClaim`).
   Decision 28.
5. **A cold bare `.transfer()` into a drop fails.** `src/Drop.sol`, `receive`: the `self` and `token`
   reads plus the `Seeded` log exceed the 2,300-gas stipend when the drop's slots are cold, so a
   contract sending ETH with `transfer`/`send` reverts; a token drop refuses ETH outright
   (`Unauthorized`). Decision 26.
6. **Tokens sent to `predict(salt)` before an ETH `create` are stranded.** `src/Drop.sol`,
   `DropFactory.create`/`predict`: the address depends on the factory and the salt only, not on the
   asset, so a token transfer to the predicted address followed by an ETH `create` leaves tokens no
   function of an ETH drop can move (`sweep` pays the drop's own asset). `DropFactory.create`'s
   NatSpec, point 1; decision 11.
7. **A not-strict drop's owner may sweep the whole balance after the deadline, unclaimed rows
   included.** `src/Drop.sol`, `sweep`: past a non-zero deadline `cap = bal` whatever `strict` is,
   while a not-strict drop's `claim()` stays open (decision 3); `unclaimed` is left as it was, so the
   rows read claimable and pay `PayFailed` until someone re-seeds. Decision 3; the `sweep` NatSpec.
8. **A second `create` with a used salt burns the whole gas limit.** `src/Drop.sol`,
   `DropFactory.create`: a CREATE2 collision consumes all gas forwarded to it before
   `DeploymentFailed`. `DropFactory.create`'s NatSpec, point 2; callers read `predict` first.
9. **ETH claims forward all remaining gas, with no cap.** `src/Drop.sol`, `_push`: `call` with no gas
   limit, so a recipient contract can spend the claimer's gas; reentrancy is held by the transient
   `nonReentrant` lock on `claim`, `claimFor`, `credit` and `sweep`. m03-t01 measured a Safe v1.4.1
   needing 4,029 gas beyond the stipend and a multisig.software vault clone 404. Decisions 21 and 37.
10. **`App`'s owner can replace the served page and widget at any time until `lock()`, and `lock()` is
    not called at launch.** `src/App.sol`, `setChunks`/`setWidgetChunks`/`setVersion`: the owner
    (the Ops vault, decision 41) repoints the document to any non-empty contracts. Decision 14;
    ROADMAP § Not on the roadmap.

## Closed before this run

- **Anyone could `claimFor` any recipient, choosing their timing.** `src/Drop.sol`, `claimFor`: now
  `onlyOwner`. Decision 27, `ec9a365` (#54).
- **`totalClaimed` wrapped to a small plausible figure, and `credit` could take `unclaimed` past
  2^128 − 1.** `src/Drop.sol`, `_claim` and `credit`: the total saturates and `credit` refuses
  `BadEntry`. `8ac1b73` (#58).
- **`App`'s append paths let the owner change the served document one chunk at a time.**
  `src/App.sol`, `addChunk`/`addWidgetChunk`: removed; the owner only points at chunks written
  outside it. Decision 41, `d276d63` (#79).
- **`App` accepted a pointer to a contract holding no bytes.** `src/App.sol`, `_requireChunk`: now
  refuses `EmptyChunk`. Decision 41, `bbcc853` (#79).
- **solc 0.8.34 internal compiler error (*Tag too large for reserved space*)** on the single test
  contract: a tooling fault, not a contract finding, closed by splitting the test contract (#14,
  closed by #73). No source in scope changed.

## Earlier findings still in the code

Empty: this is Drop's first review, so no earlier audit has filed anything.
