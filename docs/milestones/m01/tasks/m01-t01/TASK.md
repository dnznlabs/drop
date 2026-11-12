# m01-t01 — The primitive

Milestone: [M01](../../MILESTONE.md) · Phase: 1 — The primitive

`src/Drop.sol` holds `Drop`: the table and its append-only enumerable set, `unclaimed` maintained on
every mutation, `add`/`set`/`revoke`, `claim`/`claimFor` through a gas-forwarding `call` for ETH and a
return-checked transfer for a token, `credit` under an operator set, `freeze`, `sweep` before and
after the deadline, two-step ownership, `snapshot(offset, limit)` and `allocationOf`, built from
`brainstorming/PROJECT_OVERVIEW.md` § 5 under `ROADMAP.md` decisions 1–4 and 21–25, with the fourteen
t01 tests of M01 criterion 2 and the guards those paths are not safe without, instantiated in tests
through Solady PUSH0 clones so t02 can add `DropFactory` without the core moving. The task also
regenerates `.gas-snapshot`, so CI stays green on the PR. Nothing in this task deploys, and nothing
touches `App.sol`, `app/` or `Counter.sol`.

Every command and version below was run on this machine on 2026-11-12 against `main` at `f962bc5`,
through `devbox run --` (forge `1.7.1-dev`, the nixpkgs build of 1.7.1; solc `0.8.34`). The surface
was compiled as a stub first — every struct, event, error and function signature below, with bodies
enough to exercise an ETH claim through the forwarding `call` into a recipient whose `receive` writes
storage, a USDT-style and a `false`-returning token claim, `credit{value}` under the operator set,
`credit` by `transferFrom` against an allowance, `sweep` on both sides of the deadline, a re-entering
and a rejecting recipient, `transfer(1 ether)` into a clone under the stipend, and the two-step
transfer: `Compiler run successful!` with no solc warning, `forge fmt --check` exit 0, ten stub paths
passing, `forge inspect Drop abi` printing the `snapshot` component names criterion 3 lists, 6,843
bytes of deployed code, storage on slots 0–8 with the per-address record on two slots (64 bytes), and
one `forge lint` finding, named in step 2. The stub is the architect's and is not in the tree; where
a step rests on a fact that can go stale, the evidence is named inline — re-run it rather than quote
it.

**Defaults this plan relies on.** Decision 1 is ruled (cumulative). Decisions 2–4 were open on
[#2](https://github.com/dnznlabs/drop/issues/2), [#3](https://github.com/dnznlabs/drop/issues/3)
and [#4](https://github.com/dnznlabs/drop/issues/4) when this plan was written, their deadline is
this plan, and each proceeds on its stated default. A late ruling the other way costs the named
function and test and nothing in the struct:

| Decision | Default built here | A late ruling the other way costs |
|:--|:--|:--|
| 2, ownership | two-step: `transferOwnership` sets `pendingOwner`, `acceptOwnership` completes, renounce is one step | `pendingOwner`, `acceptOwnership`, one error path; `test_twoStepOwnershipAndRenounce` |
| 3, deadline | claims stay open after it; the deadline only widens `sweep` from the free balance to the whole balance | one `Expired()` check in `_claim` and one error; `test_sweepBoundedBeforeDeadlineUnboundedAfter` and the claim rows that warp |
| 4, credited funds | the owner is sovereign: a credited row is revocable, sweepable after the deadline, and `credit` on a frozen drop reverts `TableFrozen` | the `notFrozen` guard on `credit` and `revoke`'s reach; `test_creditedEntryUnderOwnerPowers` |

## Plan

### Step 1 — Preflight

```bash
devbox run -- git submodule update --init --recursive   # a fresh worktree has an empty lib/ (AGENTS.md § Gotchas)
devbox run -- forge build --force                        # Compiling 32 files with Solc 0.8.34 / Compiler run successful!
devbox run -- forge test                                 # 29 passed (Counter 2, App 27), 0 failed
devbox run -- forge snapshot --check                     # exit 0 against the 29 rows in .gas-snapshot
```

That is the tree you start from. `forge test --list --match-contract Drop` lists nothing today, and
`forge inspect Drop abi` says `No contract found with the name Drop`; that is what this task changes.

### Step 2 — `src/Drop.sol`

One file, `pragma solidity ^0.8.28;` (the floor `transient` needs; the pin in `foundry.toml` chooses
the compiler), **no imports** (criterion 1: `grep -ci '^import' src/Drop.sol` prints 0). One
contract `Drop` for now; t02 adds `DropFactory` below it in the same file. The surface below is the
contract M02 is built against, so it is the plan, not a suggestion; what is left to you is the body
of each function.

- **Storage, in this order** (the stub's layout, slots 0–8): `address public owner` packed with
  `uint32 public deadline`, `bool public frozen` and `bool private initialized` (slot 0, offsets 0,
  20, 24, 25); `address public pendingOwner`; `address public token` (`address(0)` is ETH; set once in
  `init`, no setter — "immutable" under a plain clone means that, since PUSH0 clones carry no
  immutable args); `string public name` (set once in `init`, no setter); `uint256 public unclaimed`;
  `mapping(address => bool) public isOperator`; `mapping(address => Account) private _accounts`;
  `address[] private _listed`; `mapping(address => uint256) private _index` (1-based, 0 means not
  listed); `bool private transient locked`. Two immutables set in the constructor:
  `address immutable factory = msg.sender` and `address immutable self = address(this)` — both live
  in the implementation's bytecode, so every clone reads the factory that deployed the implementation
  and the implementation's own address (`rake` `src/Distribution.sol` at `b055bc3`, lines 101–102).
- **Types, verbatim; the field order is the ABI M02 decodes (M01 criterion 3):**

  ```solidity
  struct Entry { address to; uint128 allocated; uint128 claimed; uint32 revokedAt; }
  struct Snapshot {
      address token; address owner; string name; uint32 deadline; bool frozen;
      uint256 balance; uint256 unclaimed; uint256 count; Entry[] page;
  }
  ```

  `Entry` is the return type of `allocationOf` and the element of `Snapshot.page`; it is not what
  is stored. Storage is `struct Account { uint128 allocated; uint128 claimed; uint32 revokedAt; }`,
  private, keyed by address: `allocated` and `claimed` share one slot as decision 1 fixes, and
  `revokedAt` sits on a second slot that `add` never writes — it is touched only by `revoke` (set)
  and by the `set`/`credit` that re-opens a revoked row (cleared). Measured on the stub: `Account`
  is 64 bytes, two slots. Rejected: storing `Entry` itself, which puts `to` on a third slot the
  mapping key already carries, and `uint112` pairs to fit `revokedAt` in one slot, which narrows a
  width Denizen ruled for a slot only revocation writes. `uint32` timestamps wrap in 2106; `uint128`
  caps an entry at about 3.4 × 10²⁰ ether. State both in a comment.
- **Events.** `Seeded(address indexed from, uint256 amount)`, `Added(address indexed to, uint256
  amount)`, `Set(address indexed to, uint256 amount)`, `Revoked(address indexed to, uint256 amount)`
  (the amount taken back), `Claimed(address indexed to, uint256 amount)`, `Credited(address indexed
  operator, address indexed to, uint256 amount)` (decision 25: this is the event Runner joins on),
  `Swept(address indexed to, uint256 amount)`, `Frozen()`, `OperatorSet(address indexed operator,
  bool allowed)`, `OwnershipTransferStarted(address indexed from, address indexed to)`,
  `OwnershipTransferred(address indexed from, address indexed to)`.
- **Errors.** `NotOwner()`, `NotOperator()`, `Unauthorized()`, `Locked()`, `TableFrozen()`,
  `BadEntry()`, `AlreadyListed()`, `NotListed()`, `NothingToClaim()`, `Underfunded(uint256
  shortfall)`, `PayFailed()`. The error is `TableFrozen` and not `Frozen` because the event is
  `Frozen` and solc 0.8.34 refuses an event and an error of one name (`Error (2333)`, the pair
  `runner` hit on `Pulled`); the `frozen` getter is a third spelling and is legal. No `Expired()`:
  decision 3's default. M02 maps each error to a sentence (decision 20).
- **Functions and their rules.** Amounts cross the ABI as `uint256` — `credit`'s signature is fixed
  by decision 25 and the others follow it — and are stored as `uint128`: `_amount(x)` reverts
  `BadEntry` when `x == 0` or `x > type(uint128).max`, and is the one place that cast happens.

  | Function | Who | Rule |
  |:--|:--|:--|
  | `init(address token_, address owner_, string calldata name_, uint32 deadline_) payable` | `factory` only, once | `Unauthorized` unless `msg.sender == factory`, `!initialized` and `address(this) != self`. `BadEntry` if `owner_ == address(0)`, or if `token_ != address(0)` and `msg.value != 0` (ETH into a token drop has no way out). Set the five, `initialized = true`; emit `Seeded(msg.sender, msg.value)` when non-zero. Payable because t02's `create` forwards the ETH seed through it. A renounced drop (`owner == 0`) stays initialised: the flag, not the owner, is the once-guard. |
  | `receive()` | anyone, ETH drops | `Unauthorized` if `address(this) == self` or `token != address(0)`; else `emit Seeded(msg.sender, msg.value)`. No other work: it runs under a 2,300-gas `transfer` stipend through the proxy's `DELEGATECALL` — measured on the stub, `payable(clone).transfer(1 ether)` from an EOA succeeds with the event in place. The `self` compare is how "the implementation rejects ETH" is met when clones share its code. |
  | `add(address[] calldata to, uint256[] calldata amount)` | owner, not frozen | `NotOwner`, then `TableFrozen`. `BadEntry` if the lengths differ. For each row: `_amount`; `BadEntry` on `to == address(0)`; `AlreadyListed` if `_index[to] != 0` (a revoked row is still listed — `set` re-opens it, below); append to `_listed`, `_index[to] = _listed.length`, `allocated = amount`; emit `Added`. Then once, after the loop: `unclaimed += Σ`, and `Underfunded(unclaimed − balance)` if `balance < unclaimed`, so the shortfall named is the batch's. One balance read per batch, not per row; for a token that read is a `staticcall`. |
  | `set(address to, uint256 amount)` | owner, not frozen | `_amount`; `NotListed` if `_index[to] == 0`; `BadEntry` if `amount < claimed` (decision 1: claimed is final). `unclaimed = unclaimed − (allocated − claimed) + (amount − claimed)`; `allocated = amount`; `revokedAt = 0` if it was set — `set` is the re-list path the overview § 5 gave to `add`, since rows never leave the set under decision 1. Same solvency check as `add`. Emit `Set`. |
  | `revoke(address[] calldata to)` | owner, not frozen | For each: `NotListed`; `due = allocated − claimed`; `NothingToClaim` if zero (a claimed-out or already revoked row — the sentence is the same: nothing is unclaimed for this address); `allocated = claimed`; `revokedAt = uint32(block.timestamp)`; emit `Revoked(to, due)`. `unclaimed −= Σ due` once after the loop. The claimed amount is never touched: that is "claimed is final" as an invariant rather than a flag. |
  | `claim()` / `claimFor(address to)` | anyone, `nonReentrant` | Both call `_claim(to)` with `msg.sender` or `to`: `due = allocated − claimed`; `NothingToClaim` if zero (double claim, revoked, not listed — one error; the page tells the three apart from `allocationOf`); `claimed = allocated`; `unclaimed −= due`; **then** pay; `PayFailed` if the push fails, which unwinds the state so the entry stays claimable (decision 21); emit `Claimed(to, due)`. No deadline check (decision 3's default). After a post-deadline `sweep` emptied the balance, `claim` reverts `PayFailed` — the drop could not pay — with no extra balance read; a re-seed makes it claimable again. |
  | `credit(address to, uint256 amount) payable` | operators, not frozen, `nonReentrant` | Signature fixed by decision 25. `NotOperator` unless `isOperator[msg.sender]` (the owner is not an operator by holding the drop; `setOperator(owner, true)` makes it one). `TableFrozen` second, so a frozen drop refuses the funds rather than stranding them (decision 4's named error). `_amount`; `BadEntry` on `to == address(0)`. ETH drop: `Underfunded(amount − msg.value)` if `msg.value < amount`, `BadEntry` if more. Token drop: `BadEntry` if `msg.value != 0`; `transferFrom(msg.sender, address(this), amount)` (decision 22) under the return convention below, `Underfunded(amount)` if it fails. An unlisted `to` is appended to the set; `allocated += amount`; `revokedAt = 0` if set; `unclaimed += amount`; emit `Credited(msg.sender, to, amount)`. Solvency holds by construction and is not re-checked. |
  | `setOperator(address operator, bool allowed)` | owner, not frozen | `BadEntry` on `address(0)`. Write, emit `OperatorSet`. Operators are owner-set and revocable; `freeze` cuts them off through `credit`'s guard, not by clearing the map. |
  | `freeze()` | owner, not frozen | `frozen = true`; emit `Frozen`. A second call reverts `TableFrozen`. Irreversible. |
  | `sweep(address to, uint256 amount)` | owner, `nonReentrant` | `BadEntry` on `to == address(0)`. `bal = _balance()`; `cap = bal > unclaimed ? bal − unclaimed : 0`; if `deadline != 0 && block.timestamp > deadline`, `cap = bal` (the one `block-timestamp` lint exception, silenced on that line with `// forge-lint: disable-next-line(block-timestamp)` and a word on why). `Underfunded(amount − cap)` if `amount > cap`. Push; `PayFailed` on failure; emit `Swept`. `unclaimed` is untouched by a sweep: after the deadline the drop may owe more than it holds, and `snapshot().balance < unclaimed` is how the page reads "swept". **Not gated by `frozen`** — open question 1 below. |
  | `transferOwnership(address to)` | owner | `to == address(0)`: renounce in one step — emit `OwnershipTransferred(owner, 0)`, `owner = 0`, `pendingOwner = 0`. Otherwise `pendingOwner = to == owner ? address(0) : to` (passing the current owner clears a pending transfer, Rake's shape), emit `OwnershipTransferStarted(owner, to)`. Not gated by `frozen`. |
  | `acceptOwnership()` | `pendingOwner` | `Unauthorized` otherwise. Emit `OwnershipTransferred(owner, msg.sender)`; `owner = msg.sender`; `pendingOwner = 0`. |
  | `snapshot(uint256 offset, uint256 limit) returns (Snapshot memory)` | view | Header from storage, `balance` from `_balance()`, `count = _listed.length`, `page` = one `Entry` per address in `_listed[offset .. min(offset + limit, count))` in listing order. `offset ≥ count` or `limit == 0` is an empty page, never a revert. |
  | `allocationOf(address to) returns (Entry memory)` | view | `Entry(to, allocated, claimed, revokedAt)`; an unlisted address returns zeros with `to` filled. |
  | `owner()`, `pendingOwner()`, `token()`, `name()`, `deadline()`, `frozen()`, `unclaimed()`, `isOperator(address)` | view | Public getters; `snapshot()` and `allocationOf()` are the two M02 reads. No `setName`, no `setDeadline`: both are set once in `init`. |

- **The enumerable set is append-only.** Under decision 1 rows never leave it, so there is no
  swap-and-pop and no removal path: `_listed` plus the 1-based `_index` is the whole structure,
  `count` is listed-ever, and `_index[to] != 0` is the membership test `add` and `credit` use. This
  is the overview § 5's "copy Solady's `EnumerableSetLib` pattern" with the half that revocation no
  longer needs left out; what remains is too small to get wrong and is what the fuzz test pins.
- **Pushing and pulling.** ETH: `to.call{value: amount}("")` forwarding all remaining gas (decision
  21: no cap, M03 measures before anything is capped). ERC-20 push:
  `token.call(abi.encodeWithSelector(0xa9059cbb, to, amount))`, success meaning the call succeeded
  and the return data is empty (mainnet USDT) or decodes to a word equal to `1`; anything else is a
  failure. ERC-20 pull in `credit`: the same convention over `transferFrom` (`0x23b872dd`). Balance:
  `address(this).balance` for ETH, else a `staticcall` to `balanceOf(address)` (`0x70a08231`)
  decoded as `uint256`, bubbling the token's revert byte for byte (`rake` `_balance`/`_bubble`,
  `src/Distribution.sol` at `b055bc3` lines 382 and 421).
- **Reentrancy.** `nonReentrant` over the transient `locked`, reverting `Locked`, on `claim`,
  `claimFor`, `credit` and `sweep` — every function that pushes or pulls value. The owner-only table
  functions make no external call that hands control to a stranger (`_balance` is a `staticcall`).
  A recipient whose `receive` re-enters `claim` hits `Locked` inside, so the push fails and the outer
  call reverts `PayFailed` with nothing paid — the test pins that.
- **Lint.** The stub's one finding is `unsafe-typecast` on `uint32(block.timestamp)` in `revoke`.
  Silence that one line with `// forge-lint: disable-next-line(unsafe-typecast)` and the 2106
  comment; the `block-timestamp` comparison in `sweep` takes the disable named in its row. Nothing
  in `exclude_lints`.

Any private name may differ; the external surface, the struct layouts, the storage order, the error
and event names and the rules in the table may not.

**Check.** `devbox run -- forge build --force` prints `Compiler run successful!` with no `Warning (`
or `warning[` line; `devbox run -- forge fmt --check` exits 0; `devbox run -- forge lint` prints no
finding. Run `forge build --force` again before any test count: after `forge lint` compiles an edited
file, the cache records it as built without an artifact and the next `forge test` drops the suite
(AGENTS.md § Gotchas, `rake` #17). Both run before the tests exist; a surface that does not compile is
the first thing to find.

### Step 3 — `test/Drop.t.sol`

Tests deploy the implementation and clone it, because `receive()` and `init` both refuse the
implementation and `init` must be called by the implementation's deployer:

```solidity
import {LibClone} from "solady/utils/LibClone.sol";   // lib/solady/src/utils/LibClone.sol:269, clone_PUSH0 at v0.1.26
Drop impl = new Drop();                               // factory = address(this)
Drop d = Drop(payable(LibClone.clone_PUSH0(address(impl))));
d.init{value: seed}(address(0), owner, "name", deadline);   // ETH drop; or init(token, …) then token.mint(address(d), seed)
```

t02 replaces this harness with `factory.create(...)`; write the setup once in a helper so that swap is
one edit. Warp to a fixed `uint32 constant T0` in `setUp` and compute every deadline and expected
timestamp from it: with `via_ir` the optimizer can fold a cached `block.timestamp` across a `vm.warp`
(`runner` `m01-t01` `HANDOFF.md` § Discoveries). **Fund every pranked sender of value with `vm.deal`:**
a pranked address pays the `msg.value` itself, and an unfunded one fails `OutOfFunds` before the
contract runs — the stub's one test failure, which read as a revert "without data" against an
expected `NotOperator`. Arrange-Act-Assert in every test. The fourteen tests of
[M01 criterion 2](../../MILESTONE.md#acceptance-criteria), named exactly as its table says:

| Test | Arrange / act | Assert |
|:--|:--|:--|
| `testFuzz_solvencyAcrossInterleavings(uint256 seed)` | ETH drop seeded 10 ether, deadline `T0 + 1 days`, one operator; a pool of four recipients (three EOAs, one contract that rejects ETH); 32 steps drawn from `seed`, each one of add / set / revoke / claimFor / credit{value} / sweep / warp past the deadline, each wrapped in `try`/`catch` so a refused step is skipped | after every step `unclaimed == Σ (allocated − claimed)` over `snapshot(0, count).page`, and `balance ≥ unclaimed` until the first `sweep` that succeeds after the deadline; the sum is computed from the page, never from the contract's own `unclaimed`. M03 turns this into a stateful `invariant_` suite; here it is one fuzzed sequence |
| `testFuzz_setConsistentThroughAddRevoke(uint8 n, uint256 seed)` | `n` bounded to 1–40 distinct addresses added in two or three batches; revoke a seed-chosen subset; `set` some of those back; `credit` one of them | `count == n` throughout; the pages `(0, 7)`, `(7, 7)`, … concatenated list every address exactly once in add order; `allocationOf(to)` equals its row for every row; `add` of any listed address, revoked or not, reverts `AlreadyListed`; a re-set row has `revokedAt == 0` |
| `test_addExistingReverts` | add alice; add alice again; add `[bob, bob]` in one batch | the second call and the batch both revert `AlreadyListed`; the batch leaves no row for bob and `count` unchanged |
| `test_setMissingOrBelowClaimedReverts` | `set(bob, 1)` with bob unlisted; alice listed 2 ether, claims; `set(alice, 1 ether)`; `set(alice, 2 ether)`; `set(alice, 3 ether)` | `NotListed`; `BadEntry`; the second succeeds with `unclaimed` unchanged; the third raises `unclaimed` by 1 ether and `allocationOf(alice).allocated == 3 ether`, `claimed == 2 ether` |
| `test_addSetPastFreeRevertsWithShortfall` | seed 1 ether; add alice 0.6; add `[bob 0.3, carol 0.3]`; `set(alice, 1.4 ether)` | the batch reverts `Underfunded(0.2 ether)` and lists nobody; `set` reverts `Underfunded(0.4 ether)`; `set(alice, 1 ether)` then succeeds; `add(bob, 1)` reverts `Underfunded(1)` |
| `test_claimPathsAndRefusals` | alice (EOA) 1 ether; a contract recipient whose `receive` writes storage, 1 ether; bob unlisted | alice's `claim` pays and emits `Claimed(alice, 1 ether)`; `claimFor(contract)` from a stranger pays it and its counter incremented (the push forwarded more than the stipend, decision 21); alice's second `claim` reverts `NothingToClaim`; `claimFor(bob)` reverts `NothingToClaim`; revoke carol then `claimFor(carol)` reverts `NothingToClaim`; `unclaimed == 0` at the end |
| `test_sweepBoundedBeforeDeadlineUnboundedAfter` | seed 10, deadline `T0 + 1 days`; add alice 4; `sweep(owner, 7)`; `sweep(owner, 6)`; warp to `deadline + 1`; `sweep(owner, 4)`; alice claims; re-seed 4; alice claims. Then the same on a drop with `deadline == 0` warped a year ahead | `Underfunded(1 ether)`; then owner `+6`; after the warp the whole balance leaves, `unclaimed` still 4 ether and `snapshot().balance == 0`; alice's claim reverts `PayFailed`; after the re-seed it pays; on the no-deadline drop `sweep` above free reverts `Underfunded` at any time; `sweep` to a rejecting contract reverts `PayFailed` |
| `test_reentrantClaimReverts` | a recipient contract whose `receive` calls `claim()` on the drop; listed 1 ether; it calls `claim()` | reverts `PayFailed` (the inner call reverted `Locked`); its row is unchanged and still claimable; `unclaimed` unchanged; nothing paid |
| `test_rejectingRecipientPayFailedStaysClaimable` | a recipient whose `receive` reverts; listed; `claimFor` | reverts `PayFailed`; `claimed == 0`, `unclaimed` unchanged; after `vm.etch` or a flag makes it accept, `claimFor` pays |
| `test_freezeStopsMutationsNotClaims` | list alice; set operator; `freeze` | `frozen()` true, `Frozen` emitted; `add`, `set`, `revoke`, `setOperator`, operator `credit{value}` and a second `freeze` each revert `TableFrozen`; alice's `claim` pays; `claimFor` of another listed row pays; `sweep` of the free balance succeeds (open question 1's default); `transferOwnership` succeeds |
| `test_operatorCreditsOnly` | operator set; it credits alice 1 ether then 2 ether with value; alice claims; operator tries `set`, `revoke`, `sweep`, `freeze`, `setOperator`, `add` | `count == 1` after both credits, `allocated == 3 ether`, `unclaimed == 3 ether`; alice's one `claim` pays 3 ether and emits `Claimed(alice, 3 ether)`; every owner function from the operator reverts `NotOwner`; `credit` from the owner reverts `NotOperator`; `credit` on an unlisted address lists it |
| `test_creditUnderfundedReverts` | ETH drop: `credit{value: 0.5}(alice, 1 ether)`, `credit{value: 2}(alice, 1 ether)`. Token drop: operator holds 4e18, allowance 0, `credit(alice, 1e18)`; approve 1e18, credit again; a `false`-returning token with allowance | `Underfunded(0.5 ether)`; `BadEntry`; token: `Underfunded(1e18)` then success with the drop's balance up by 1e18 and `allocated == 1e18`; the `false`-returning pull reverts `Underfunded(1e18)` |
| `test_twoStepOwnershipAndRenounce` | `transferOwnership(alice)`; `add` from alice; `acceptOwnership` from bob; from alice; `transferOwnership(address(0))` | `pendingOwner == alice`, `owner` unchanged, `OwnershipTransferStarted` emitted; alice's `add` reverts `NotOwner`; bob's accept reverts `Unauthorized`; alice's accept sets `owner`, clears `pendingOwner`, emits `OwnershipTransferred`; renounce sets `owner == address(0)` in one step, emits `OwnershipTransferred(alice, 0)`, and alice's `add` then reverts `NotOwner`; `claim` still pays |
| `test_creditedEntryUnderOwnerPowers` | operator credits bob 1 ether with value; owner revokes bob; owner re-credits via operator; `freeze`; operator credits again | the revoke succeeds, `Revoked(bob, 1 ether)`, `allocated == claimed == 0`, `revokedAt == T0`, `unclaimed == 0` and the ether is now free balance the owner can `sweep` before any deadline; the second credit re-opens the row (`revokedAt == 0`); after `freeze` the credit reverts `TableFrozen` and the operator's ETH never left (balance unchanged) |

And these, which the surface above is not safe without:

- `test_initOnceFactoryOnlyAndNameSetOnce` — `init` from a stranger reverts `Unauthorized`; a second
  `init` from the deployer reverts `Unauthorized`; `init` on the implementation reverts
  `Unauthorized`; `init` with `owner_ == 0` reverts `BadEntry`; `init{value: 1}` on a token drop
  reverts `BadEntry`; after a renounce the factory's `init` still reverts `Unauthorized`; `name()`,
  `token()`, `deadline()` and `owner()` equal the arguments.
- `test_implementationRejectsEthCloneSeedsUnderStipend` — `call{value: 1}` to the implementation
  fails; `payable(address(d)).transfer(1 ether)` from an EOA succeeds and `Seeded` is emitted (this
  is the check on the 2,300-gas claim — measured on the stub, re-run here); `call{value: 1}` to a
  token drop's clone fails.
- `test_badEntry` — `add` with a zero address, a zero amount, an amount above `type(uint128).max`,
  and mismatched array lengths; `set(alice, 0)`; `credit(address(0), 1)`; `setOperator(address(0),
  true)`; `sweep(address(0), 1)` — each reverts `BadEntry` and lists nothing.
- `test_operatorsOwnerSetAndRevocable` — `setOperator` from a stranger reverts `NotOwner`; set on,
  `OperatorSet(op, true)`, the credit lands; set off, `OperatorSet(op, false)`, the same credit
  reverts `NotOperator` and the value never left.
- `test_tokenReturnConventions` — a USDT-style no-return token and a `false`-returning token, each as
  the drop's asset: the first's `claim` pays and `balanceOf` moves; the second's `claim` reverts
  `PayFailed` and the row stays claimable; `credit` by `transferFrom` on the first succeeds and on
  the second reverts `Underfunded(amount)`; a token whose `balanceOf` reverts makes `add` revert with
  the token's own bytes (`_balance` bubbles).
- `test_snapshotPagesAndAllocationOf` — five entries, one revoked, one claimed: `snapshot(0, 2)`,
  `(2, 2)`, `(4, 2)` return 2, 2, 1 rows whose concatenation is the five in listing order;
  `(7, 3)` and `(0, 0)` return an empty page with `count == 5` and never revert; the header carries
  `token`, `owner`, `name`, `deadline`, `frozen`, `balance == address(d).balance`, `unclaimed`;
  `allocationOf` of an unlisted address is `(addr, 0, 0, 0)`; the revoked row reads `allocated ==
  claimed` with `revokedAt == T0`, the claimed row the same with `revokedAt == 0`.
- `test_revokeThenSetRelists` — list alice, revoke; `revoke` again reverts `NothingToClaim`; `add`
  alice reverts `AlreadyListed`; `set(alice, 2 ether)` re-opens: `revokedAt == 0`, `allocated == 2
  ether`, `unclaimed` up by 2 ether, `count` unchanged; a claimed-out row's `revoke` also reverts
  `NothingToClaim` and its `claimed` is unchanged.

Mocks live under `test/mocks/Mocks.sol`: an ERC-20 with `mint`, `approve` and a return mode (`True`,
`False`, `None`, as Rake's `MockERC20.Ret`; `transfer` and `transferFrom` both answer a shortfall
through the mode rather than reverting, and a `balanceOf` that can be made to revert), a recipient
whose `receive` writes storage, one whose `receive` reverts, one that re-enters `claim`. Nothing under
`src/` but the one file.

**Check.**

```bash
devbox run -- forge build --force
devbox run -- forge test --list --match-contract Drop   # the twenty-one names above, present
devbox run -- forge test                                # every suite: 0 failed
devbox run -- forge fmt --check                         # exit 0
devbox run -- forge lint                                # no finding
```

### Step 4 — `.gas-snapshot`

The suite changed, so the snapshot is regenerated in this task, not deferred (AGENTS.md § Gotchas:
through devbox only, after a clean build). **The two `testFuzz_` tests are excluded from the snapshot
and from the check**, in the regeneration command, in CI's `gas snapshot` step and in the AGENTS.md
gotcha, all of which this task edits:

```bash
devbox run -- forge clean
devbox run -- forge build --force
devbox run -- forge snapshot --no-match-test 'testFuzz_'
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

`.gas-snapshot` then holds the 29 rows it has today (`grep -c ''`; `wc -l` says 28, the file has no
trailing newline) plus one per new non-fuzz test; `git diff --stat main -- .gas-snapshot` shows only
additions.

Why the exclusion (amended 2026-11-12, after PR #11 at `fb49216` went red on exactly these two rows
with all 50 tests passing): a fuzz row is `(runs: 256, μ, ~)` over the inputs the seed drew, and both
t01 fuzz tests spend gas in proportion to the input — `n` rows added, and however many of the 32
`try`-wrapped steps the sequence did not skip. `foundry.toml` sets no `[fuzz] seed`, so the file is
reproducible only on the machine that wrote it. Measured on the PR head through devbox: `forge
snapshot --check` with no seed gives 0 diffs; `--fuzz-seed 12345` and `--fuzz-seed 777` each diff the
same two rows and nothing else; with `--no-match-test 'testFuzz_'` the check exits 0 under all three
seeds. `rake`'s eleven fuzz rows hold under `--fuzz-seed 12345`, so the defect is not fuzz rows as such
but fuzz tests whose gas tracks the input; the two here are the first. Rejected: a `[fuzz] seed` in
`foundry.toml`, which keeps the 50 rows green by making every fuzz test in the repo re-run the same
256 inputs forever, M03's invariant suite included, and needs a second unseeded CI job to get the
search back — machinery to keep two rows whose μ, a mean over 32 random operations the deterministic
tests already measure one at a time, tells nobody about a regression. Rejected: `--tolerance`, which
blunts every row to keep two. Note `forge snapshot --check` ignores tests missing from the file (a
48-row file passes an unfiltered check), so the row count below is the only guard that the rows exist.

The `ci.yml` step becomes `devbox run -- forge snapshot --check --no-match-test 'testFuzz_'`, and the
AGENTS.md § Gotchas snapshot entry says the same command and why; its "regenerate unfiltered" sentence
goes, since it existed to keep fuzz rows stable and there are none.

### Step 5 — The tree

`git status --porcelain` empty after steps 3 and 4. `App.sol`, `App.t.sol`, `Counter.sol`,
`Counter.t.sol`, everything under `app/` and `scripts/forge/` unchanged — `git diff --stat main` names
`src/Drop.sol`, `test/Drop.t.sol`, `test/mocks/Mocks.sol`, `.gas-snapshot`, `.github/workflows/ci.yml`
(the `gas snapshot` step only), `AGENTS.md` (the § Gotchas snapshot entry only) and your `HANDOFF.md`,
and nothing else.

## Acceptance criteria

M01 criteria 1 and 3, the t01 rows of criterion 2, and the snapshot half of criterion 4, in the order
to run them, every command through `devbox run --` from the repo root:

- `grep '^solc' foundry.toml` prints `solc = "0.8.34"`; `forge build --force` prints `Compiler run
  successful!` and no `Warning (` or `warning[` line; `forge lint` and `forge fmt --check` print
  nothing; `grep -ci '^import' src/Drop.sol` prints `0` against a file `wc -l` shows is non-empty.
- `forge test --list --match-contract Drop` lists the fourteen criterion-2 tests and the seven guards
  above by name (twenty-one; check with `comm` against a written list, as `runner` t01 did), and
  `forge test` reports `0 failed` across every suite.
- `forge inspect Drop abi --json | jq -c '.[]|select(.name=="snapshot")|.outputs[0].components|map(.name)'`
  prints `["token","owner","name","deadline","frozen","balance","unclaimed","count","page"]`; the
  `page` component's members are `["to","allocated","claimed","revokedAt"]`, and `allocationOf`'s
  output has the same four. `jq` is a devbox package, so the pipeline runs as a script file through
  `devbox run -- bash <file>`, not as `devbox run -- forge … | jq` against a host `jq` that is not
  there.
- `forge inspect Drop abi --json | jq -r '.[]|select(.type=="function")|.name' | wc -l` prints `22`,
  and the same list piped through `grep -ciE 'setname|setdeadline'` prints `0`: `name` and
  `deadline` have no setter.
- `forge snapshot --check --no-match-test 'testFuzz_'` exits 0 on this machine and in CI (the CI step
  carries the same filter); `grep -c '' .gas-snapshot` prints `48` (`29 + 19`: the twenty-one Drop
  tests less the two `testFuzz_`), and `grep -c testFuzz .gas-snapshot` prints `0`.
- `git diff --stat main` touches only the files step 5 names.

## Out of scope

The factory, `create`, `predict`, the CREATE2 and salt tests and the pre-funded-address test (t02).
`scripts/forge/Deploy.s.sol`, `Seed.s.sol`, removing `Counter.sol`, `make serve` (t02). The `add`
cost test for 1/10/100 entries and the figure in `docs/REFERENCE.md`, `test/docs.test.mjs`, the ABI
vectors (t03). Measuring what a smart-wallet recipient needs to receive an ETH claim, and any gas cap
(M03). The stateful invariant suite (M03). Any edit to `App.sol`, `app/`, `README.md`, or to `AGENTS.md`
and `ci.yml` beyond the one snapshot entry and one step that step 4 names.
Bumping `pragma` lines in existing files. Upgrading devbox or foundry. A Merkle root, a claim fee, a
timelock, per-entry notes (`ROADMAP.md` § Not on the roadmap).

## Open questions

Each with the default you take if no answer arrives before it matters. The first two are readings of
the spec that an architect can take; neither changes the struct, and the Product Owner sees them at
review. Say in `HANDOFF.md` which default you took.

1. **Does `freeze` gate `sweep` and `transferOwnership`?** Overview § 5 says `freeze` "renounces
   edit rights permanently, cuts off operators, claims continue" and "frozen + no deadline =
   unclaimed held forever" — which implies that frozen + deadline is still sweepable after it, so
   `sweep` survives `freeze`; MILESTONE criterion 2 says `freeze` "makes every owner and operator
   mutation revert". Options: (a) `freeze` gates the table — `add`, `set`, `revoke`, `setOperator`,
   `credit` — and leaves `sweep` and ownership alone, so a frozen drop's owner can still take back
   free funds and what the deadline releases; (b) `freeze` gates everything but `claim`, so the free
   balance and the post-deadline unclaimed are held forever. Recommendation and default: (a); the
   trust signal is about the table, and (b) makes the overview's warning about "no deadline" false
   for every drop. Gates `test_freezeStopsMutationsNotClaims`. Recorded in `HANDOFF.md`; if Denizen
   rules (b), it is one guard on two functions and one assertion.
2. **Σ claimed in the struct.** Decision 5's recommended roster is one solvency bar, funded ⊃
   allocated ⊃ claimed. `Snapshot` carries `balance` and `unclaimed`; Σ claimed (and so Σ allocated)
   is not a field. Options: (a) no field — M02 sums `claimed` over the pages it already loads to
   draw the ticks; (b) `uint256 claimedTotal` in storage and the struct, one more warm `SSTORE` per
   claim and an amendment to criterion 3. Recommendation and default: (a); the page needs every row
   anyway and the struct is the sticky door. Gates nothing here; named because merging this task
   fixes the struct, so (b) is free today and is UI rework after M02 starts.
3. **`receive()` on a token drop.** Default: refuse ETH (`Unauthorized`). Nothing can sweep it out of
   a token drop, and the "support" form (decision 8) targets DNZN's own drop, which is ETH. Rejected:
   accepting and stranding.
4. **The owner as an operator.** Default: not by holding the drop; `setOperator(owner, true)` is the
   way. Keeps `credit`'s rule one line and the Runner story (operators are contracts) honest.
5. **`revoke` of a row with nothing unclaimed.** Default: revert `NothingToClaim`, so a batch that
   names a claimed-out address fails loudly rather than marking a claimed row revoked.
6. **`Seeded` in `receive()`.** Default: emit it; the stub's `transfer(1 ether)` passed under the
   stipend with the event in place. If `test_implementationRejectsEthCloneSeedsUnderStipend` fails
   with it, drop the event, keep the test, and say so in `HANDOFF.md` — the stipend is the contract,
   the event is a convenience for M02's activity list.

## Context

- Spec: `docs/brainstorming/PROJECT_OVERVIEW.md` § 4 (stories), § 5 (decided design), § 6 (open
  questions), § 10 (definition of done); `docs/brainstorming/README.md` § Conflicts 1–4.
- Rulings: [`docs/ROADMAP.md`](../../../../ROADMAP.md) § Decisions 1 (cumulative entries: the
  `Account` slot, `revoke` as `allocated = claimed`, rows never leave the set), 2–4 (the defaults
  above), 6 (names), 10 (no timelock; `freeze` is the signal), 20 (revert reasons are sentences), 21
  (gas-forwarding ETH push, `PayFailed`), 22 (`credit` pulls by `transferFrom`), 23 (nothing is
  additive except `credit`), 25 (`credit(address,uint256) payable` is fixed for Runner — its
  selector on the stub is `ef6506db`).
- The struct, as criterion 3 fixes it: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 3;
  the guards list: Phase 1's task row.
- Reference for the clone, `self`/`factory` immutables, the `receive()` guard, the push return
  convention, `_balance` and `_bubble`:
  [`dnznlabs/rake` `src/Distribution.sol` at `b055bc3`](https://github.com/dnznlabs/rake/blob/b055bc3/src/Distribution.sol).
  Two-step ownership as `rake` decision 21 and `runner` `src/TaskQueue.sol` built it.
- Testing conventions learned on the siblings: `runner` `docs/milestones/m01/tasks/m01-t01/HANDOFF.md`
  § Discoveries (the `vm.warp` fold, `vm.prank` spent by a call in an argument, lint in tests).
- Solady clone helper used by the tests only: `lib/solady/src/utils/LibClone.sol:269` at `v0.1.26`.
