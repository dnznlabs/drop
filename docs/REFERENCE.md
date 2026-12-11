# Contract reference

Every external function, event and error of `Drop` and `DropFactory`, and the two structs the dapp
reads. The dapp's `#/docs` page is written for the owner of a drop and points here; this file is for
the developer who wants the whole surface.

The tables are data as much as prose: `test/docs.test.mjs` fails when the struct block below differs
from `src/Drop.sol` by one character, when a function `test/fixtures/abi/selectors.txt` names is
missing from the table, or when the events and errors listed here are not exactly the ones the
contract declares. A row is added when the ABI gains a member, never the other way round. `factory`
means only the factory may call it; `view` that it reads and returns.

`receive()` is not in the table below because it has no name in the ABI: an ETH drop accepts a bare
transfer and logs `Seeded`, a token drop and the implementation itself refuse one with
`Unauthorized` (decision 26).

## Drop

### Functions

| function | caller | effect |
|:--|:--|:--|
| `init(address token_, address owner_, string name_, uint32 deadline_, bool strict_)` | factory | initialises a clone, once, as part of the create transaction; `Unauthorized` unless the caller is the factory, the clone is uninitialised and this is not the implementation; `BadEntry` on a zero owner, on value into a token drop, or on `strict_` with no deadline; payable, and the seed rides it, logging `Seeded` when non-zero. A renounced drop stays initialised: the flag, not the owner, is the once-guard |
| `add(address[] to, uint256[] amount)` | owner, not frozen, not expired | lists new recipients; `BadEntry` if the lengths differ, on a zero address or a zero amount, `AlreadyListed` if an address is already in the table — a revoked row is still listed, and `set` is the path that re-opens it. One balance read per batch, so the `Underfunded` shortfall named is the batch's |
| `set(address[] to, uint256[] amount)` | owner, not frozen, not expired | overwrites each row's allocation and clears its revocation; `BadEntry` if the lengths differ or on a zero amount, `NotListed` if an address was never added, `BadEntry` if an amount is below what that row has already claimed (decision 1: claimed is final). One balance read per batch, as `add` has, so a batch that lowers one row and raises another is judged on its total. An address named twice is set twice and the later amount stands (decision 28) |
| `revoke(address[] to)` | owner, not frozen | takes back what is unclaimed on each row, setting `allocated = claimed` and stamping `revokedAt`; `NothingToClaim` for a row with nothing unclaimed, whether claimed out or already revoked. The claimed amount is never touched. Open after a strict deadline |
| `claim()` | anyone, not expired | pays the caller `allocated − claimed` and marks the row claimed; `NothingToClaim` when that is zero — a double claim, a revoked row and an unlisted address are one error, and `allocationOf` tells the three apart. State is written before the push, so a `PayFailed` unwinds and the entry stays claimable (decision 21) |
| `claimFor(address to)` | owner, not expired | the same, for another address, at its request; it is still paid to `to`, and stays open on a frozen drop. `NotOwner` for anyone else, the recipient included (decision 27) |
| `credit(address to, uint256 amount)` | operators, not frozen, not expired | adds to a row with the funds attached, appending the address if it was not listed and clearing any revocation; the one additive path (decision 23). `NotOperator` first, `TableFrozen` second so a frozen drop refuses the funds rather than stranding them, `Expired` third (decision 4's order, extended). A token credit then measures what its pull delivered, so a token that delivers less than `amount` is refused `Underfunded` whatever surplus the drop holds; then the balance is read against what the table would owe, as `add` and `set` do, so a credit into a drop swept past its deadline is refused too, and the funds stay with the operator |
| `setOperator(address operator, bool allowed)` | owner, not frozen | sets or clears an operator; `BadEntry` on the zero address. Operators are revocable, and `freeze` cuts them off through `credit`'s guard rather than by clearing the map. Open after a strict deadline |
| `freeze()` | owner, not frozen | renounces edit rights permanently; irreversible, and claims continue (decision 10). Open after a strict deadline |
| `sweep(address to, uint256 amount)` | owner | takes out the surplus, or the whole balance once the deadline has passed; `Underfunded` names the shortfall against that cap. `unclaimed` is untouched, so `snapshot().balance < unclaimed` is how a page reads "swept". Not gated by `frozen`, and open after a strict deadline — which is what makes an expired strict drop recoverable rather than locked |
| `transferOwnership(address to)` | owner | names the next owner, who must call `acceptOwnership()` before anything changes; the zero address renounces in one step, and naming the current owner withdraws a pending transfer. Not gated by `frozen`, and open after a strict deadline |
| `acceptOwnership()` | pending owner | takes ownership after `transferOwnership` named the caller, and clears the pending transfer; `Unauthorized` for anyone else |
| `snapshot(uint256 offset, uint256 limit)` | view | the whole drop and one page of the table in listing order: the header, the money, the count and the page. An `offset` past the end or a zero `limit` is an empty page, never a revert |
| `allocationOf(address to)` | view | one row; an unlisted address reads as zeros with `to` filled |
| `version()` | pure | the version of this contract's code, `v1.0`; the same on the implementation and on every clone (decision 31) |
| `owner()` | view | who may list, revoke, sweep and freeze; the zero address means renounced |
| `pendingOwner()` | view | who has been named as the next owner; the zero address means no transfer is pending |
| `token()` | view | the one asset, `address(0)` for ETH. Set once in `init` |
| `name()` | view | the label the drop carries for itself. Set once in `init` |
| `deadline()` | view | after it, `sweep` reaches the whole balance rather than the surplus; 0 means never. Set once in `init` |
| `frozen()` | view | whether edit rights have been renounced |
| `strict()` | view | whether claims close at the deadline. Chosen once at `create` and never after — there is no setter, because strictness is part of what the recipient was promised, like the deadline itself (decision 3) |
| `unclaimed()` | view | Σ (allocated − claimed) over the table: the solvency term |
| `totalClaimed()` | view | Σ claimed over the table: everything claims have paid out, which `snapshot()` returns as `claimed` (#50). It shares `unclaimed`'s slot, both `uint128`, so a claim writes one slot; past 2^128 − 1 base units it saturates at `type(uint128).max` rather than refuse a claim or wrap, so a total at the maximum is a figure to label, not to believe. An `add`, `set` or `credit` that would take `unclaimed` past 2^128 − 1 reverts `BadEntry` |
| `isOperator(address operator)` | view | whether an address may call `credit` |

### Events

| event | emitted by | when |
|:--|:--|:--|
| `Seeded(address indexed from, uint256 amount)` | init, receive | ETH arrived. From `init` — which is how a `create{value}` seeds a drop — `from` is the factory, not the creator, because the factory is the caller that forwards the value |
| `Added(address indexed to, uint256 amount)` | add | a recipient was listed, one log per row |
| `Set(address indexed to, uint256 amount)` | set | a row's allocation was overwritten |
| `Revoked(address indexed to, uint256 amount)` | revoke | a row's unclaimed amount was taken back, for the amount taken |
| `Claimed(address indexed to, uint256 amount)` | claim, claimFor | a recipient was paid |
| `Credited(address indexed operator, address indexed to, uint256 amount)` | credit | an operator added to a row with the funds attached. The event Runner joins on, through the transaction it shares with `Executed` (decision 25) |
| `Swept(address indexed to, uint256 amount)` | sweep | the owner took funds out |
| `Frozen()` | freeze | edit rights were renounced |
| `OperatorSet(address indexed operator, bool allowed)` | setOperator | an operator was set or cleared |
| `OwnershipTransferStarted(address indexed from, address indexed to)` | transferOwnership | a transfer was named and awaits `acceptOwnership` |
| `OwnershipTransferred(address indexed from, address indexed to)` | transferOwnership, acceptOwnership | ownership moved — from `transferOwnership` only on the one-step renounce to the zero address |

### Errors

| error | thrown by | when |
|:--|:--|:--|
| `NotOwner()` | add, set, revoke, claimFor, setOperator, freeze, sweep, transferOwnership | the caller is not the owner |
| `NotOperator()` | credit | the caller is not an operator; the owner is not one by holding the drop, and `setOperator(owner, true)` makes it one |
| `Unauthorized()` | init, acceptOwnership, receive | not the factory, already initialised, the implementation itself, not the pending owner, or ETH sent to a token drop or to the implementation |
| `Locked()` | claim, claimFor, credit, sweep | re-entered while a push was still in flight |
| `TableFrozen()` | add, set, revoke, credit, setOperator, freeze | edit rights have been renounced. Spelt so because the event is `Frozen` and solc refuses an event and an error of one name; the `frozen` getter is a third spelling and is legal |
| `BadEntry()` | init, add, set, credit, sweep | a zero address, a zero or over-wide amount, mismatched array lengths, value into a token drop, an amount below what a row has claimed, a table that would owe more than 2^128 − 1, or `strict` with no deadline |
| `AlreadyListed()` | add | the address is already in the table; a revoked row is still listed, and `set` re-opens it |
| `NotListed()` | set, revoke | the address was never added |
| `NothingToClaim()` | claim, claimFor, revoke | nothing is unclaimed for that address — a double claim, a revoked row or an unlisted address |
| `Underfunded(uint256 shortfall)` | add, set, credit, sweep | the drop cannot cover what the table would owe, or the sweep exceeds its cap. From `add` and `set` the shortfall is the batch's, because the balance is read once per batch. From `credit` it is also the pull that failed or fell short, including from a token address with no code |
| `PayFailed()` | claim, claimFor, sweep | the push failed, which unwinds the state so the entry stays claimable. A token with no code is a failed push, though the call to it answers success |
| `Expired()` | claim, claimFor, credit, add, set | the drop is `strict` and `block.timestamp > deadline`. The owner's exits stay open; see § Gas for what the flag costs a drop that never uses it |

### The structs

Verbatim from `src/Drop.sol`, and what `snapshot()` and `allocationOf()` return: the dapp's entire
read surface. `Account`, which is what the contract stores, is not here — it is storage, not ABI.

```solidity
struct Entry {
    address to;
    uint128 allocated;
    uint128 claimed;
    uint32 revokedAt;
}

/// @notice The whole drop in one read: the header, the money and one page of the table.
/// @dev The field order is the ABI M02 decodes: M01 criterion 3, as amended by decision 29.
struct Snapshot {
    address token;
    address owner;
    string name;
    uint32 deadline;
    bool frozen;
    bool strict;
    uint256 balance;
    uint256 unclaimed;
    uint256 claimed;
    uint256 count;
    Entry[] page;
}
```

## DropFactory

| member | caller | effect |
|:--|:--|:--|
| `create(string name_, address token_, address owner_, uint32 deadline_, bool strict_, bytes32 salt)` | anyone | deploys and initialises a drop at `predict(salt)`; payable, and the seed rides `init` rather than the CREATE2, so one `create{value}` leaves `Seeded` on the drop and `Created` here — two logs, no silent deposit. The salt's top 20 bytes must equal the sender |
| `predict(bytes32 salt)` | view | the address `create` would reach, before it is deployed. No prefix check: the dapp predicts before it knows who will send |
| `implementation()` | view | the `Drop` every clone delegates to, created inside this factory's constructor |
| `version()` | pure | the version of this factory and of the `Drop` it deploys, `v1.0` (decision 31) |
| `Created(address indexed drop, address indexed owner, address indexed token)` | event | a drop was deployed |
| `DeploymentFailed()` | error | the CREATE2 found code at that address — after burning the whole gas limit forwarded to it, so read `predict(salt)` with `eth_getCode` first and refuse a non-empty answer, as `Seed.s.sol` does |
| `SaltDoesNotStartWith()` | error | the salt's top 20 bytes are not the sender |

Three properties of that address the dapp has to know. It depends on this factory and `salt` only —
not on the name, token, owner, deadline or `strict` — so the sender fixes the address and the owner
does not enter it; because the token is not in it either, a token transfer to `predict(salt)`
followed by an ETH `create` strands the tokens. A second `create` on a used salt burns the whole gas
limit before `DeploymentFailed`. And same-address-everywhere is the factory's property, not a
clone's claim on its own: the factory is placed by CREATE2 through the keyless proxy, so its address
follows that proxy, `FACTORY_SALT` and its own bytes — never a deployer's nonce.

## Gas

Measured at `6ced06d` on 2026-12-06 with `forge test --match-path test/DropGas.t.sol`, forge 1.7.1 /
solc 0.8.34; `src/` is unchanged there since `cee6c7c`, where the `add`, `set` and `revoke` figures
were first taken. The figures are `snapshots/DropGasTest.json`, which `test/DropGas.t.sol` writes through
`vm.snapshotGasLastCall` and CI re-checks with `FORGE_SNAPSHOT_CHECK=true`, so this table cannot
drift from the contract.

| new entries in one `add` | gas |
|:--|--:|
| 1 | 114,717 |
| 10 | 736,105 |
| 100 | 6,950,056 |

The marginal cost of one more entry, `(add_100 − add_10) / 90` under integer division, is
**69,043 gas**. `(add_10 − add_1) / 9` agrees at 69,043, so the curve is linear to within a gas per
entry across that range.

Each figure is *execution* gas of the call through the clone: it excludes the transaction's 21,000
base cost and its calldata, which is an estimate of about 600 gas per entry — an address and a wei
amount at 16 gas a non-zero byte, varying with the bytes. A transaction listing `n` fresh entries
therefore costs roughly `21,000 + 45,000 + 69,000 × n`, a figure *derived* from the three
measurements rather than measured as a transaction. At 200 recipients that is about 13.9M gas, which
fits one 30M-gas block; how many entries one `add` should carry is a per-chain choice against that
chain's block gas limit and its public RPC's gas caps; the dapp derives one on anvil below, and the
per-chain figures are § On the testnets below ([#66](https://github.com/dnznlabs/drop/issues/66)). This replaces the project overview's
per-entry estimate and its 5M-gas figure for 200 recipients: that estimate counted only the three
cold slots a new row writes — the `Account`, the `_listed` element and the `_index` entry, at 22,100
gas each — and not the rest of the call, which is why it came to about a third of what is measured
here.

One further measurement: on a drop that is not `strict`, a `claim` costs about 2,176 gas more than it
did before the flag existed, of which 2,000 is the cold `SLOAD` of the flag's slot-0 word — a word
`_claim` did not read before. A flag in any slot `claim` did not already read would cost the same.

The running claimed total (#50) adds 346 gas to a claim (`claimFor` 35,872 → 36,218, execution gas
in `test_claimForOwnerOnly`; 65 of it is the saturation check). It adds a fixed 197 gas to each `add`
call, the read-modify-write of the now-packed slot and the bound check, plus 12 per entry:
`add_1` rose 209, `add_10` 317 and `add_100` 1,397. It shares `unclaimed`'s slot, which a claim
already reads and writes.

### `set` and `revoke`

Measured as `add` is, one call per test, on rows listed in `setUp()` so that the measured call finds
them cold. Listing them inside the test body leaves them warm: `set_10` then measures 51,926 against
the cold 131,226.

| entries in one `set` | raises a listed row | re-opens a revoked row |
|:--|--:|--:|
| 1 | 25,151 | 62,381 |
| 10 | 131,226 | 349,626 |
| 100 | 1,192,047 | 3,222,147 |

Raising a row costs **11,786 gas** an entry, `(set_100 − set_10) / 90`; re-opening one costs
**31,916 gas**, `(setReopen_100 − setReopen_10) / 90`. The difference is the `Account` word going
from zero to non-zero: `revoke` leaves `allocated` and `claimed` both zero on a row nothing was
claimed from, and `set` writes it back.

| entries in one `revoke` | gas |
|:--|--:|
| 1 | 41,810 |
| 10 | 324,698 |
| 100 | 3,153,598 |

Revoking costs **31,432 gas** an entry, `(revoke_100 − revoke_10) / 90`, most of it the `revokedAt`
slot written from zero.

### The batch cap

The dapp divides a longer list into several transactions of at most

`floor((min(gasLimit / 2, 15,252,014) − 66,000) / perEntry)`

entries, where `perEntry` is the verb's marginal figure plus its calldata, about 600 gas for an
address and an amount and about 400 for an address alone. `set` takes its re-open figure, the
costlier, because one list may mix open and revoked rows.

| verb | per entry | cap at a 30,000,000 block |
|:--|--:|--:|
| `add` | 69,643 | 214 |
| `set` | 32,516 | 459 |
| `revoke` | 31,832 | 469 |

Half the block, because a batch that fills a whole block is one a builder can always find a reason
to drop. 16,777,216 is [EIP-7825](https://eips.ethereum.org/EIPS/eip-7825)'s cap on one
transaction's gas (Final, in Fusaka), and it bounds the *declared* limit, not the gas used. So the
dapp declares each batch's limit itself, rather than leave it to the wallet, whose margin no test
can bound (#66). The caps above are only the first split, with a ceiling of 16,777,216 / 1.1,
15,252,014, which binds above a 30,504,028 block, where they are 218, 467 and 477. Before each
batch is sent the dapp asks the page's endpoint for `eth_estimateGas` and declares that × 1.1,
rounded up; when that is over half the block or 16,777,216 it splits the batch again, scaled by how
far over it came (`Model.fitBatch`). That is what lets the model be wrong per chain: on 2026-12-11
Sepolia's endpoint estimated `add` at 589,150, 927,849 and 1,266,548 gas for one, two and three
rows, about 338,700 an entry, nearly five times the model's. The 10% covers what anvil's
`eth_estimateGas` measured over the model for a cap-sized batch, about 1%, and the fixed cost
`add_1` shows the model undercounting by 674 gas. No byte bound is applied: under that ceiling the
largest batch by bytes is 467 `set`s, about 30 KB, well inside go-ethereum's 128 KB `txMaxSize`
(`core/txpool/legacypool`).

### A page of the table

What `snapshot(offset, limit)` costs, measured by `DropPageGasTest` on rows listed in `setUp()` so the
call finds them cold, as an `eth_call` does.

| the call | rows in the table | gas |
|:--|--:|--:|
| `snapshot(0, 0)` | 50 | 15,640 |
| `snapshot(0, 50)` | 50 | 397,454 |
| `snapshot(0, 50)` | 1,000 | 397,439 |
| `snapshot(0, 1000)` | 1,000 | 7,994,893 |

One more row on a page costs **7,997 gas**, `(snapshot_1000of1000 − snapshot_50of1000) / 950`: three
cold slots (the `_listed` element and the row's two words) and the row's share of the returned
memory. The size of the table does not matter, only the size of the page: a page that reaches the
end of the table takes the other arm of `snapshot`'s clamp, which is the 15 gas between the two
50-row figures.

That figure is not the way to the largest page. Memory cost grows with the square of its size, so a
line drawn through it overstates what fits. Under go-ethereum's default `eth_call` cap of 50,000,000
gas (`RPCGasCap`, `eth/ethconfig/config.go`; the `--rpc.gascap` flag), `DropPageCapTest` runs the read
itself on a 10,000-row table, with the cap less a call's intrinsic gas, every calldata byte charged
as non-zero: the largest page that ran under it is **5,250 rows**, and 5,251 does not fit. That
overcharge makes 5,250 a floor. The dapp reads 50 rows a page, under 1% of the cap.
What a public endpoint allows is its own setting; § On the testnets measures the two the page uses
([#66](https://github.com/dnznlabs/drop/issues/66)).

### On the testnets

Each chain's block gas limit, and `cast estimate` through the page's `PUBLIC_RPC` for that chain,
from the owner of a scratch ETH drop the engineer created there with the same salt, so it has one
address on both. Each estimate is a whole transaction, base and calldata included, so it is
comparable to the model's `66,000 + n × perEntry` and not to the execution gas above. The rows `set`
and `revoke` act on were added first, 1 wei each; no `set` or `revoke` was sent. `set` raises rows
from 1 wei to 2. Its re-open case, the one the model counts, needs a revoked row and so a sent
`revoke`, and is not measured here. "Largest" is the largest count whose estimate is under
16,777,216, found by bisection; at one more, the endpoint either answers 16,777,216 or more, or
refuses with an empty revert. The table's own cap figures are the model's at a block over
30,504,028: 218, 467 and 477.

Sepolia (11155111), through `https://ethereum-sepolia-rpc.publicnode.com`:

| what | rows | gas | drop | date |
|:--|--:|--:|:--|:--|
| block gas limit | — | 200,000,000 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add`, the largest on an empty drop | 48 | 16,517,966 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add`, the largest on 880 rows | 49 | 16,657,900 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add` at the cap | 218 | refused | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `set`, the largest | 844 | 16,758,531 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `set` at the cap | 467 | 9,289,091 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `revoke`, the largest | 129 | 16,681,817 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `revoke` at the cap | 477 | refused | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `snapshot(0, 50)` on 880 rows | 50 | 422,065 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `snapshot(0, 1000000)`, the whole table | 880 | 7,128,669 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |

Base Sepolia (84532), through `https://base-sepolia-rpc.publicnode.com`:

| what | rows | gas | drop | date |
|:--|--:|--:|:--|:--|
| block gas limit | — | 120,000,000 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add`, the largest on an empty drop | 236 | 16,752,162 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add`, the largest on 1,400 rows | 236 | 16,717,334 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `add` at the cap | 218 | 15,445,490 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `set`, the largest | 1,339 | 16,773,869 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `set` at the cap | 467 | 5,871,694 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `revoke`, the largest | 518 | 16,768,528 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `revoke` at the cap | 477 | 15,443,988 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `snapshot(0, 50)` on 1,400 rows | 50 | 427,754 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |
| `snapshot(0, 1000000)`, the whole table | 1,400 | 11,502,013 | `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9` | 2026-12-11 |

Both endpoints answered every `limit` tried, up to the whole table, so the largest page either
answers is bounded here by the rows listed, not by the endpoint; both are above the 5,250-row floor's
gas, and `PAGE`, 50, holds.

Base Sepolia prices storage as anvil does: from its largest and smallest estimates, `add` costs
70,666 an entry against the model's 69,643, and `revoke` 32,310 against 31,832. The model's cap-sized
`add` and `revoke` therefore estimate about 1.3% over the 15,252,014 ceiling, and their declared
limits, 16,990,039 and 16,988,387, are over 16,777,216; `Model.fitBatch` splits them to 215 and 471,
which estimate at 15,233,527 and 15,250,159 and declare under it. Sepolia prices new storage about
five times higher: `add` at about 338,900 an entry and `revoke` at about 129,000, so a cap-sized
`add` or `revoke` is refused there and the dapp sizes from one- and two-row estimates instead
(`Model.fitFromTwo`). The constants hold as the first split they are; what each chain takes is its
own estimate's.

## Verifying a deployment

The first call is the factory's own implementation; the second is a clone's runtime code, which is
solady's PUSH0 minimal proxy with that implementation's address inside it.

```
cast call <factory> "implementation()(address)" --rpc-url $RPC
cast code <drop> --rpc-url $RPC
# 0x5f5f365f5f37365f73<implementation>5af43d5f5f3e6029573d5ffd5b3d5ff3
```

The clone is 45 bytes whatever it points at. The implementation is 7,664 bytes since `version()` (decision 31; 7,107 at `b75fa43`) by
`forge build --sizes`, and the factory, which is what a deploy sends, is 1,142 bytes of runtime and
9,001 of init code (997 and 8,299 before), since its creation code carries the implementation's; t02's 6,881 is historical, from before the `strict` flag. A drop's own
settings are read from the clone, not the implementation — `cast call <drop> "strict()(bool)"` and
`"deadline()(uint32)"` are the two that decide whether claims ever close.
