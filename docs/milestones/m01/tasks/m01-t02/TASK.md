# m01-t02 — Factory and the dev chain

Milestone: [M01](../../MILESTONE.md) · Phase: 2 — Factory and the dev chain

`DropFactory` sits below `Drop` in `src/Drop.sol`: the implementation deployed in its constructor,
PUSH0 clones through CREATE2 under a sender-bound salt (decision 11), `create(name, token, owner,
deadline, salt)` payable with the ETH seed riding through `init`, and a `predict` the dapp's create
flow can call. The three t02 tests of M01 criterion 2 pass, the t01 suite is re-pointed at `create`
through the helper t01 set up, `scripts/forge/Deploy.s.sol` places the factory through the
deterministic deployer, `Seed.s.sol` and `mk/15-seed.mk` put a featured drop on every dev chain,
`Counter` goes, and `make serve` brings up a chain where `make addresses` lists `DropFactory`. M01
criteria 6 and 7, and the t02 rows of criterion 2. `.gas-snapshot` is regenerated here.

Every command and version below was run on this machine on 2026-11-12 against `origin/main` at
`2ea4f5e` (t01's plan merged, t01's code not yet), through `devbox run --` (forge `1.7.1-dev`, the
nixpkgs build of 1.7.1; solc `0.8.34`). **The surface was compiled and exercised, not only compiled:**
a stub of step 2 against the architect's t01 stub, with seven throwaway tests covering create →
predict equality on chain ids 1 and 8453, the salt prefix refusal and an open salt, a reused salt, a
seed riding `create{value}` and the logs it leaves, the factory and the implementation refusing ETH,
`init` once through the factory, a token drop refusing value out of `create`, and a pre-funded
predicted address — ETH and token — counted at `init`. All seven passed. Then steps 4–7 were rehearsed
end to end on a bare anvil: `make deploy addresses` with the stub factory, the seed, the page swap,
and a second run. Measured on that stub, re-run rather than quote:

| What | Stub measurement |
|:--|:--|
| `DropFactory` ABI | `error DeploymentFailed`, `error SaltDoesNotStartWith`, `event Created`, `function create`, `function implementation`, `function predict` — six entries |
| `create` selector | `cast sig "create(string,address,address,uint32,bytes32)"` → `0xdf9ffa9e` |
| `predict` selector | `cast sig "predict(bytes32)"` → `0x0e787cce`; `implementation()` → `0x5c60da1b` |
| Deployed code | factory 976 bytes; `Drop` 6,881 (measured 2026-11-15 at `25e3efe`, the merged #18 head; the stub's figure was 6,843, t01's stub); a clone 45 |
| `create`, measured by `gasleft()` around the call from a test | 102,151 gas plain; 108,000 with 1 ether |
| Logs of one `create{value}` | exactly two: `Seeded(factory, value)` from the drop, then `Created(drop, …)` from the factory |
| Dev chain, `FACTORY_SALT` zero | `DropFactory` at `0x1940d96eDcb9EE991D24b598F6B5494F471D9a1E` on every fresh anvil (measured 2026-11-15 at `25e3efe`, twice on fresh anvils; the stub landed at `0x20E161bc…fA58`, as a CREATE2 address follows the init code) — through the keyless proxy the address is the proxy's, the salt's and the bytes', never the nonce's |

Two things the rehearsal found that a stub that only compiles would not have. **`app/build.mjs:31`
takes only `CREATE` entries from the broadcast log**, so a factory placed through the deterministic
deployer (recorded as `CREATE2`, exactly as `App` already is) leaves `__DROPFACTORY__` unresolved and
`make deploy` dies with `build: nothing to substitute for __DROPFACTORY__ on chain 31337` — step 4
carries the one-line fix, and `MILESTONE.md` § Out of scope now names it beside the page. And **a
second `make deploy` against one chain fails at the first deploy script**, because a salted `new`
through the proxy collides with the contract already there; that is true of `DeployApp.s.sol` on
`main` today, is not this task's to change, and is why `Seed.s.sol`'s "already seeded" branch is
reached only by running the seed alone.

**Preconditions, every one of them "t01's PR merged, providing …":** `src/Drop.sol` with `init`
payable and callable once by the implementation's deployer (`factory = msg.sender` in the constructor,
`self` for the implementation check), emitting `Seeded(msg.sender, msg.value)` when non-zero;
`receive()` refusing the implementation and token drops; the twenty-one tests in `test/Drop.t.sol` with
their setup in one helper so the swap to `create` is one edit (t01 step 3); the mocks under
`test/mocks/Mocks.sol`; `forge lint` clean (the `uint128(amount)` cast in `_amount` is t01's finding to
silence, not this task's); `.gas-snapshot` regenerated. If t01 lands with a different `init` signature
or without the single helper, this plan's step 3 is the place that changes; say so in `HANDOFF.md`.

**Setup.** Branch off `main` after t01 merges. In a fresh worktree `lib/` is empty: `devbox run -- git
submodule update --init --recursive`. Verify `ls "$(git rev-parse --git-path hooks)" | grep -v sample`
prints `pre-commit` and `post-commit`; install with `devbox run -- pre-commit install --install-hooks`
if not. Scratch under a directory of your own, never `/tmp` with a generic name — two agents share it.

## Plan

### Step 1 — Preflight

```bash
devbox run -- forge build --force          # Compiler run successful!, no Warning ( or warning[ line
devbox run -- forge test                   # 0 failed: Counter 2, App 27, Drop 21
devbox run -- forge snapshot --check       # exit 0
devbox run -- forge inspect DropFactory abi   # Error: No contract found with the name `DropFactory`
```

That is the tree you start from. On `origin/main` at `2ea4f5e`, before t01's code: 29 tests (`Counter`
2, `App` 27), `forge test --list --match-contract Drop` lists nothing, `git ls-files src/Counter.sol
test/Counter.t.sol` prints both, `git grep -n Counter -- src test scripts app/src | wc -l` prints 11,
`node --test test/*.test.mjs` 8 pass, and `make deploy addresses` on a bare anvil lists `App` and
`Counter`. Criteria 6 and 7 fail today; that is what this task changes.

### Step 2 — `DropFactory`

Below `Drop` in `src/Drop.sol`, same pragma, no imports (criterion 1's `grep -ci '^import'` still
prints 0). This is the surface M02's create flow is built against, so it is the plan; the clone bytes
are Rake's and solady's, verbatim.

```solidity
/// @dev No `receive` and no `fallback`, so ETH sent to the factory itself reverts; the implementation
/// rejects it too. Clones are PUSH0 minimal proxies placed with CREATE2, so the same factory reaches
/// the same drop address on every chain.
contract DropFactory {
    event Created(address indexed drop, address indexed owner, address indexed token);

    error DeploymentFailed();
    error SaltDoesNotStartWith();

    /// @dev Deployed here, so `Drop.factory` is this contract on every clone it creates.
    address public immutable implementation = address(new Drop{salt: bytes32(0)}());

    function create(string calldata name_, address token_, address owner_, uint32 deadline_, bytes32 salt)
        external payable returns (address drop);

    function predict(bytes32 salt) external view returns (address);
}
```

**Rules.**

- No constructor body, no `receive`, no `fallback`: stray ETH to the factory reverts (overview § 8,
  "singleton-funds trap"). The implementation already rejects ETH through `self` (t01).
- `create`: **first**, the top 20 bytes of `salt` (`uint256(salt) >> 96`) must equal
  `uint160(msg.sender)`, else `SaltDoesNotStartWith` — open salts are refused (decision 11, `rake`
  decision 10 verbatim; the check sits before the CREATE2 so a wrong sender pays a revert, not a
  collision). Then CREATE2 with the PUSH0 clone init code, byte for byte as `rake`
  `src/Distribution.sol`'s factory and solady's `LibClone.initCode_PUSH0`
  (`lib/solady/src/utils/LibClone.sol:379` at `v0.1.26`), **with zero value on the CREATE2**:

  ```solidity
  assembly ("memory-safe") {
      mstore(0x24, 0x5af43d5f5f3e6029573d5ffd5b3d5ff3)
      mstore(0x14, impl)
      mstore(0x00, 0x602d5f8160095f39f35f5f365f5f37365f73)
      drop := create2(0, 0x0e, 0x36, salt)
      if iszero(drop) {
          mstore(0x00, 0x30116425) // DeploymentFailed()
          revert(0x1c, 0x04)
      }
      mstore(0x24, 0)
  }
  ```

  Then `Drop(payable(drop)).init{value: msg.value}(token_, owner_, name_, deadline_)` and
  `emit Created(drop, owner_, token_)`. **The seed rides `init`, not the CREATE2.** Rake and Runner
  put `callvalue()` on the CREATE2, and the deposit landed with no log — `rake` #42 is the dapp
  reading "nothing has arrived" above a 1 ETH balance, fixed there by seeding after `create`. t01 made
  `init` payable for exactly this, so one `create{value}` leaves `Seeded(factory, value)` on the drop
  and `Created` on the factory, two logs and nothing else (measured). `init`'s own refusals come out
  of `create` unchanged: `BadEntry` for `owner_ == 0` and for value into a token drop, in which case
  **nothing is created** — the CREATE2 is inside the reverted frame, and `predict(salt)` has no code
  afterwards (measured).
- `predict(salt)` = `keccak256(0xff ‖ address(this) ‖ salt ‖ keccak256(initCode))`, the same bytes
  hashed over `0x0e..0x44`, as Rake's. No prefix check: the dapp predicts before it knows who will
  send, and the seed script predicts to read code before creating.

**Three properties the body has and the dapp must know, in the natspec** (Rake's, re-read for a
drop):

1. **The address depends on the factory and the salt only** — not on the name, token, owner or
   deadline. The sender fixes the address; the owner does not enter it. One creator EOA calls
   `create` with the same salt on every chain and passes the real owner (decision 11's operating
   rule; decision 13 for DNZN's drop, whose owner is the Ops multisig). Because the token is not in
   the address either, **a pre-funded address is funded before anyone knows its asset**: a token
   transfer to `predict(salt)` followed by an ETH `create` strands the tokens. M02's create flow
   shows the predicted address only after the asset is chosen.
2. **A second `create` with a used salt burns the whole gas limit before `DeploymentFailed`:** a
   CREATE2 collision consumes every unit forwarded to it. M02 reads `predict(salt)` with
   `eth_getCode` first and refuses a non-empty answer; `Seed.s.sol` does the same. The test below
   caps the gas it forwards for that reason.
3. **Same-address-everywhere is the factory's address.** `Deploy.s.sol` places it through the keyless
   proxy with `FACTORY_SALT` (step 4), so on a dev chain the address is stable across restarts; the
   byte-identical deploy on public chains, with its real salt, is M03's runbook and M05's door.

Rejected: `callvalue()` on the CREATE2 (Rake's shape; no log, `rake` #42); a `Created` without the
token (the dapp's "recent" view would need a read per drop to label the asset; three indexed slots
exist and the fields are what a list needs — open question 1); indexing the salt in `Created` (it is
in the calldata); a `createWithCalls` or a `createAndAdd` (surface before the review, and the table
can follow in the owner's next transaction); checking `token_.code.length` in `create` (a typo'd token
is caught by `add`'s first `_balance`, which bubbles the empty-code revert; a check here would also
refuse a token deployed later at a known address).

**Check.**

```bash
devbox run -- forge build --force 2>&1 | tee <scratch>/build.log | grep -E 'Compiler run successful!$'
! grep -E 'Warning \(|warning\[' <scratch>/build.log
devbox run -- forge fmt --check
devbox run -- forge lint
devbox run -- cast sig "create(string,address,address,uint32,bytes32)"     # 0xdf9ffa9e
devbox run -- bash <scratch>/abi.sh
```

where `abi.sh` is `forge inspect DropFactory abi --json | jq -r '.[]|"\(.type) \(.name)"' | sort` —
`jq` is a devbox package, and `devbox run -- bash -c '…'` breaks on `|`, so every pipeline in this plan
is a script file. Expect the six lines in the table above, and `0xdf9ffa9e` equal to `create`'s row in
`forge inspect DropFactory methods`. Run `forge build --force` again before any test count: after
`forge lint` compiles an edited file the next `forge test` can drop its suite (AGENTS.md § Gotchas).

### Step 3 — tests

**New file `test/DropFactory.t.sol`, contract `DropFactoryTest`** — `--match-contract Drop` matches it
too, which criterion 2's command relies on. Deploy the factory deterministically from the test
contract, `new DropFactory{salt: keccak256("drop.test")}()`, so its address is the same on both chain
ids of the first test. Cheatcodes at the pinned forge-std (`lib/forge-std/src/Vm.sol`): `chainId`
2106, `deal` 2144, `revertToState` 2285, `snapshotState` 2346, `recordLogs` 765, `getRecordedLogs`
723. A sender-bound salt helper `_salt(who, n) = bytes32((uint256(uint160(who)) << 96) | n)`. Warp
to `T0` in `setUp` as t01 does. **Fund every pranked sender of value with `vm.deal`.** And one trap the
stub hit, Runner's `m01-t01` discovery recurring: **a call in an argument spends the prank** —
`vm.prank(address(factory)); Drop(payable(factory.implementation())).init(…)` pranks the
`implementation()` read, not the `init`, and `expectRevert` then fails with "next call did not revert
as expected". Read the implementation into a local first.

| Test | Arrange / act | Assert |
|:--|:--|:--|
| `test_create2AddressStableAcrossChains` | `predict(salt)` for alice's salt; `snapshotState()`; `vm.chainId(1)`; alice `create{value: 1 ether}` with one owner, name and deadline; `revertToState`; `vm.chainId(8453)`; alice `create` with the same salt and a *different* owner, name and deadline | both creates return the prediction; it equals `LibClone.predictDeterministicAddress_PUSH0(implementation, salt, factory)`; on chain 1 the drop holds 1 ether and `owner()` is the first owner; on 8453 `owner()` and `name()` are the second's |
| `test_saltFrontRunningRejected` | alice's salt sent by bob; an open salt `bytes32(uint256(2))` from bob; alice's salt by alice; alice's salt again with `{gas: 500_000}` | `SaltDoesNotStartWith`; `SaltDoesNotStartWith` (open salts refused, decision 11); a drop whose `owner()` is the one given; `DeploymentFailed` — cap the gas or the collision eats the test's whole limit |
| `test_prefundedAddressCountsAtInit` | ETH: bob sends 3 ether by plain `call` to `predict(salt)` before it has code (succeeds, no log — an address with no code accepts value); alice `create{value: 1 ether}`; owner `add(bob, 4 ether)`. Token: `mint(predict(salt2), 5e18)` on a mock; alice `create` with that token; owner `add(bob, 5e18)`; then `add(carol, 1)` | the drop is at the prediction; `snapshot(0, 0).balance == 4 ether`; the `add` passes and `unclaimed == 4 ether`. Token: `balance == 5e18`, the `add` passes, the extra wei reverts `Underfunded(1)` |
| `test_createSeedsThroughInitAndEmits` | `vm.recordLogs()`; alice `create{value: 2 ether}` | exactly two logs: `Seeded(address,uint256)` emitted by the drop with `from == address(factory)` and `2 ether`, and `Created(drop, owner, token)` emitted by the factory with `drop == predict(salt)`; `snapshot(0, 0).balance == 2 ether`; the factory's balance is 0. Then `create{value: 1}` on a token drop reverts `BadEntry` and `predict(salt).code.length == 0`; `create` with `owner_ == 0` reverts `BadEntry` |
| `test_factoryAndImplementationRejectEth` | `call{value: 1}("")` to the factory and to `implementation()` | both `false` |
| `test_initOnceThroughFactory` | after `create`: `init` from a stranger; `init` from `vm.prank(address(factory))`; `init` on the implementation from `vm.prank(address(factory))` | all three revert `Unauthorized` — the second is the once-guard exercised for its own reason, now that the caller is the real factory (Runner `m01-t02` handoff, deviation 1) |

**Re-point `test/Drop.t.sol` at the factory**, the one-edit swap t01 set up. `setUp` gains `factory =
new DropFactory();` and `impl = Drop(payable(factory.implementation()));`; the helper becomes
`factory.create{value: seed}(name, token, owner, deadline, _salt(address(this), ++nonce))`, with the
token mint after it as today. The sites that move:

- `test_initOnceFactoryOnlyAndNameSetOnce` keeps its name. Its arms become: `init` from a stranger
  reverts `Unauthorized`; `init` from `vm.prank(address(factory))` reverts `Unauthorized`; `init` on
  the implementation from the factory reverts `Unauthorized`; `create` with `owner_ == 0` reverts
  `BadEntry`; `create{value: 1}` on a token drop reverts `BadEntry`; after a renounce the factory's
  `init` still reverts `Unauthorized`; `name()`, `token()`, `deadline()` and `owner()` equal the
  arguments given to `create`.
- `test_implementationRejectsEthCloneSeedsUnderStipend`: `impl` is now `factory.implementation()`;
  nothing else moves.
- Drop the `LibClone` import from `Drop.t.sol` once nothing uses it; `DropFactory.t.sol` imports it
  for the independent predictor.

Nothing else in the file should move; a diff that touches assertions in the other nineteen tests is a
sign the swap went wrong. Measure it as Runner did: count the changed lines and say where they are.

**Check.**

```bash
devbox run -- forge build --force
devbox run -- forge test --list --match-contract Drop 2>/dev/null | grep -cE '^\s+test'   # 27
devbox run -- forge test                                                                # 0 failed
devbox run -- forge fmt --check
devbox run -- forge lint
```

27 = t01's 21 + the six above. The whole run is 54: `App` 27 and `Drop` 27, `Counter`'s two gone
after step 4.

### Step 4 — `Deploy.s.sol`, the build's creation filter, and `Counter` goes

`scripts/forge/Deploy.s.sol`: import `DropFactory` instead of `Counter`; read `bytes32 salt =
vm.envOr("FACTORY_SALT", bytes32(0))`; deploy `new DropFactory{salt: salt}()` inside the broadcast;
`console.log` `FACTORY_SALT`, the factory and `implementation()`. This is `rake`
`scripts/forge/Deploy.s.sol` on `main` (2026-11-12), with the names changed: a salted `new` inside a
broadcast is routed through Foundry's default CREATE2 deployer, Arachnid's keyless proxy at
`0x4e59b44847b379578588920cA78FbF26c0B4956C` (decision 12), which anvil 1.7.1 pre-deploys (`cast
codesize` 69 on a fresh chain, measured). Keep the file name: `mk/10-forge.mk:42` deploys every
`scripts/forge/Deploy*.s.sol` in `LC_ALL=C` order and `app/build.mjs` reads
`broadcast/<script>/<chain>/run-latest.json`, so `App` keeps its address and the factory takes
`Counter`'s slot. The implementation is an internal creation and does not appear as a transaction,
which is why criterion 6 reads it through `cast call … "implementation()"`.

**`app/build.mjs:31`**: `t.transactionType === 'CREATE'` becomes `(t.transactionType === 'CREATE' ||
t.transactionType === 'CREATE2')`. Measured: without it the step-7 deploy ends in `build: nothing to
substitute for __DROPFACTORY__ on chain 31337`; with it the dev bundle builds (20,875 bytes raw).
`mk/10-forge.mk:17`'s `DEPLOYED` already takes both types, with a comment saying why; the build's
filter is the same oversight one file over, and Rake's `build.mjs` reads both since its `creations()`
rewrite. One line, no other change to the file.

Delete `src/Counter.sol` and `test/Counter.t.sol`. `git grep -n Counter -- src test scripts app/src`
then prints nothing (after step 5).

Rejected: a nonce-addressed `new DropFactory()` as Runner did, which needs no build change — the
milestone row says the deterministic deployer, `DeployApp.s.sol` already goes through it, and a dev
chain whose factory sits at one address across restarts is what M02's `?rpc=` dev flow wants; the
build fix is one line either way, now or at M02.

### Step 5 — the placeholder page

**Measured, and why this step exists:** `app/build.mjs:51–56` refuses a bundle with an unresolved
`__NAME__` token (exit 1), `app/src/index.html:23` holds `__COUNTER__`, and `make deploy` ends by
building the dapp (`mk/20-dapp.mk:19`). With `Counter` gone and the page untouched, `make deploy`
fails at the build step and `make serve`'s deploy process with it. So the page changes by the least
amount that keeps the stack proving itself — `MILESTONE.md` § Out of scope names this exception:

- `index.html:23–24`: `counter: '__COUNTER__'` → `factory: '__DROPFACTORY__'` (`build.mjs:31`
  upper-cases `contractName`, so the token is the contract's name); `CONTRACTS = [['DropFactory',
  CFG.factory]]`.
- State and `load()` (`:110`, `:115`): `S.number` → `S.implementation`; the read becomes
  `call(CFG.factory, 'implementation()', [], ['address'])`.
- `home()` (`:123–129`): eyebrow `factory · <chain>`; one ledger row `implementation` showing the
  address through `ext('address', …)` under a sub-line `DropFactory at <factory>`; no button. Delete
  `increment()` whole (`:131–154`) and the `#go`/`#st`/`#log` wiring that calls it.
- `docs()` (`:164`): the verify line becomes `cast call ${CFG.factory} "implementation()(address)" --rpc-url $RPC`.
- `route()` (`:176`): the error notice names `CFG.factory`.

Keep every rule `AGENTS.md` § The dapp states: no `<script>` attributes (`test/inline-scripts.test.mjs`
fails the build otherwise), tokens uppercase between double underscores, no inline styles.
`theme.css`, `layout.html` and `eth.js` do not change. This is M02's page to replace. The featured
drop is not on this page: M02 reads it from `FEATURED_SALT` through `predict`, as Rake's does.

**Check.** `devbox run -- make test` runs the node tests (8 pass) and `grep -ci counter
app/src/index.html` prints 0.

### Step 6 — `Seed.s.sol` and `mk/15-seed.mk`, criterion 7

`scripts/forge/Seed.s.sol` on `rake`'s model (`scripts/forge/Seed.s.sol` on `main`, 2026-11-12): not
a `Deploy*.s.sol`, because the deploy loop runs with no environment and this needs the factory's
address. Reads `FACTORY` and `FEATURED_SALT` from the environment; `featured = factory.predict(salt)`;
if `featured.code.length != 0`, log "already seeded, left alone" and return (`rake` #22). Otherwise,
inside one broadcast as `--sender` (anvil account 0, which is also the salt's top 20 bytes, so a
sender that does not own the salt reverts rather than seeding a drop owned by the wrong key):

1. `factory.create{value: 1 ether}("featured drop", address(0), msg.sender, deadline, salt)` with
   `deadline = uint32(block.timestamp) + 30 days` (the cast under
   `// forge-lint: disable-next-line(unsafe-typecast)`, as t01's `revoke` does). The seed rides
   `init` and leaves a `Seeded` log — the thing Rake's seed had to send separately.
2. `add` three entries: anvil accounts 1, 2 and 3 at 0.25, 0.25 and 0.5 ether (account 0 is the owner
   and the sender, so it is not a recipient).
3. `claimFor(account 1)` — the sender pays the gas, the listed address is paid, no second signer.
4. `revoke([account 2])`.

Log the drop, `block.chainid` and `unclaimed()`. Rehearsed: the drop lands at `predict(salt)` with 45
bytes of code, balance 0.75 ether, `unclaimed` 0.5 ether, and its log is `Seeded`, `Added` ×3,
`Claimed`, `Revoked` in that order; `allocationOf` reads `(0.25, 0.25, 0)` for the claimed row, `(0,
0, T)` for the revoked one, `(0.5, 0, 0)` for the open one. Run alone against a seeded chain it prints
the "left alone" line.

`mk/15-seed.mk`, Rake's file with the contract name changed: `FACTORY_ADDR` from `$(DEPLOYED)` by
`awk '$$1=="DropFactory"'`; `FEATURED_SALT ?=
0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000001` (the top 20 bytes are `SENDER`,
the low 12 are 1), exported so M02's build can read it; a `deploy::` recipe with no `##` running
`FACTORY=$(FACTORY_ADDR) forge script scripts/forge/Seed.s.sol $(FORGE_SEND)`. Numbered 15 so it runs
after `10-forge.mk`'s deploy and before `20-dapp.mk`'s build.

**Check.** `devbox run -- forge build --force` still warning-free; `forge fmt --check` exit 0 — the
`create` call with its five arguments wraps, so let `forge fmt` write it. `forge lint` does not reach
`scripts/forge/` (measured: the same cast with no disable comment produced no finding there), so the
disable line in the seed is documentation of a safe cast, not a gate.

### Step 7 — the dev chain, criteria 6 and 7

With no TTY, `make serve` cannot run; use a bare anvil on a spare port. Write the script to a file —
`devbox run -- bash -c '…'` breaks on `|` and `$VAR` — in your own scratch directory:

```bash
cat > <scratch>/ac67.sh <<'EOF'
export ANVIL_PORT=8599 RPC=http://127.0.0.1:8599
export FEATURED_SALT=0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000001
anvil --port 8599 ><scratch>/anvil.log 2>&1 & pid=$!
for i in $(seq 1 15); do cast block-number --rpc-url $RPC >/dev/null 2>&1 && break; sleep 1; done
make deploy addresses
F=$(jq -r '.transactions[]|select(.contractName=="DropFactory")|.contractAddress' broadcast/Deploy.s.sol/31337/run-latest.json)
I=$(cast call $F "implementation()(address)" --rpc-url $RPC)
D=$(cast call $F "predict(bytes32)(address)" $FEATURED_SALT --rpc-url $RPC)
echo "factory $F codesize $(cast codesize $F --rpc-url $RPC); impl $I codesize $(cast codesize $I --rpc-url $RPC); featured $D codesize $(cast codesize $D --rpc-url $RPC)"
echo "featured balance $(cast balance $D --rpc-url $RPC) unclaimed $(cast call $D 'unclaimed()(uint256)' --rpc-url $RPC) owner $(cast call $D 'owner()(address)' --rpc-url $RPC)"
for a in 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC 0x90F79bf6EB2c4f870365E785982E1f101E93b906; do
  echo "$a $(cast call $D 'allocationOf(address)((address,uint128,uint128,uint32))' $a --rpc-url $RPC)"; done
FACTORY=$F forge script scripts/forge/Seed.s.sol --rpc-url $RPC --broadcast --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 | grep featured
kill $pid
EOF
devbox run -- bash <scratch>/ac67.sh
```

`mk/10-forge.mk:3–4` derives `RPC` from `ANVIL_PORT`, so the export alone points every make target at
the spare anvil; the `RPC` export is for the script's own `cast` calls. Expect `make addresses` to
print `App` and `DropFactory`, no `Counter`, no `(no code …)` note; three non-zero code sizes (976,
6,881 and 45, measured 2026-11-15 at `25e3efe`); the featured figures of step 6; and the second seed run printing "already
seeded, left alone". `broadcast/*/31337/` and `app/dist/` are gitignored; `cache/` too. If a TTY is
available, `make serve` end to end once as well.

### Step 8 — `.gas-snapshot` and the tree

**Regenerate `.gas-snapshot` in this PR**, after a `forge clean` (AGENTS.md § Gotchas; a stale cache
drops a suite from the run and the file comes out short). **The two `testFuzz_` tests are excluded from
the snapshot and from the check**, in the regeneration command as in CI's `gas snapshot` step:

```bash
devbox run -- forge clean
devbox run -- forge build --force
devbox run -- forge snapshot --no-match-test 'testFuzz_'
devbox run -- forge snapshot --check --no-match-test 'testFuzz_'   # exit 0
```

Corrected 2026-11-15, after the #18 review: this step and AC 6 read "unfiltered" and `forge snapshot
--check` with no filter, which t01's amendment (drop#12, merged `bc37e08`) had already ruled out. Measured
at `25e3efe`: the unfiltered check exits 1 with `No matching snapshot entry found` for both `testFuzz_`
rows, and an unfiltered regeneration writes those two rows back, which CI's `fuzz -ne 0` assertion then
fails. The engineer followed the amendment and `AGENTS.md` § Gotchas (filter on both commands), which
was right; the defect was this plan's text.

The file is `Counter`'s two rows gone, `DropTest`'s rows updated for the factory harness (every row
moves: `create` replaces a bare clone in `setUp`), and `DropFactoryTest`'s six added. Rule: a task that
adds or changes tests regenerates the snapshot in the same PR, so CI stays green on `main`.

`git fetch origin && git diff --stat origin/main` then names exactly: `src/Drop.sol`,
`src/Counter.sol` (deleted), `test/Counter.t.sol` (deleted), `test/Drop.t.sol`,
`test/DropFactory.t.sol`, `scripts/forge/Deploy.s.sol`, `scripts/forge/Seed.s.sol`, `mk/15-seed.mk`,
`app/build.mjs`, `app/src/index.html`, `.gas-snapshot`, and your `HANDOFF.md`. Nothing in `App.sol`,
`App.t.sol`, `test/mocks/Mocks.sol` beyond what a test here needs, `Makefile`, `mk/10-forge.mk`,
`mk/20-dapp.mk`, `procs/`, `.github/`, `foundry.toml`, `README.md`, `AGENTS.md`, or under `app/`
beyond the two files named. `git status --porcelain` empty after everything above.

## Acceptance criteria

M01 criteria 6 and 7, the t02 rows of 2, and the task's own, in the order to run them, every command
through `devbox run --` from the repo root, pipelines as script files:

- `forge build --force` prints `Compiler run successful!` and no `Warning (` or `warning[` line;
  `forge lint` and `forge fmt --check` print nothing; `grep -ci '^import' src/Drop.sol` prints `0`.
- `forge test --list --match-contract Drop | grep -cE '^\s+test'` prints `27`: t01's twenty-one names
  unchanged (check with `comm` against a written list) and the six of step 3,
  `test_create2AddressStableAcrossChains`, `test_saltFrontRunningRejected` and
  `test_prefundedAddressCountsAtInit` among them; `forge test` reports `0 failed` over 54 tests.
- `forge inspect DropFactory abi --json | jq -r '.[]|"\(.type) \(.name)"' | sort` prints exactly the
  six lines of step 2; `cast sig "create(string,address,address,uint32,bytes32)"` prints
  `0xdf9ffa9e` and equals `create`'s row in `forge inspect DropFactory methods`;
  `forge inspect Drop abi --json | jq -c '.[]|select(.name=="snapshot")|.outputs[0].components|map(.name)'`
  still prints criterion 3's nine names.
- Step 7's script: `make addresses` lists `DropFactory` with no `(no code …)` note and does not list
  `Counter`; `implementation()` returns an address with non-empty code (criterion 6); `predict
  (FEATURED_SALT)` has code, 0.75 ether and `unclaimed` 0.5 ether, with one claimed row, one revoked
  row and one open row as step 6 states (criterion 7); the seed run alone prints "left alone".
- `git ls-files src/Counter.sol test/Counter.t.sol` prints nothing; `git grep -n Counter -- src test
  scripts app/src` prints nothing; `grep -c CREATE2 app/build.mjs` prints `1`.
- `forge snapshot --check --no-match-test 'testFuzz_'` exits 0 against the committed `.gas-snapshot`
  (the CI step carries the same filter; corrected 2026-11-15, see step 8), and CI's `gas snapshot`
  step is green on the PR.
- `git status --porcelain` is empty after `forge build --force`, `forge test`, `forge snapshot
  --check` and step 7.
- `git fetch origin && git diff --stat origin/main` touches only the files step 8 names.

## Out of scope

`docs/REFERENCE.md`, `test/docs.test.mjs`, the `add` cost test and its figure, the ABI vectors,
`AGENTS.md` § Contracts for the two contracts (t03). A real `FACTORY_SALT`, the runbook, and any
same-address claim for the factory on a public chain (M03, M05). Any change under `app/` beyond
step 4's one line and step 5's page, or to `App.sol`, `Makefile`, `mk/10-forge.mk`, `mk/20-dapp.mk`,
`procs/`, CI. Making a second `make deploy` against one chain idempotent (`DeployApp.s.sol` has the
same collision on `main`; raise it in `HANDOFF.md` if it bites). Any body change in `Drop` beyond
what re-pointing the tests needs: after t01 the struct and the ABI are the ones M02 is built against.
Measuring what a smart-wallet recipient needs (M03). The roster (#5).

## Open questions

Each with the default you take if no answer arrives before it matters; none needs the Product Owner.
Say in `HANDOFF.md` which default you took.

1. **`Created` fields.** Default `(address indexed drop, address indexed owner, address indexed
   token)`: the three indexed slots an event has, so M02's "recent" view can filter by owner or by
   asset and label a drop from the log alone. Alternative: Rake's `(drop, owner)`. One field and one
   topic; the dapp side is reopenable.
2. **`Seeded.from` on a `create{value}` is the factory.** `init` emits `Seeded(msg.sender, …)` (t01,
   merged), and `msg.sender` inside `init` is the factory. Default: leave it; the creator is the
   transaction's sender and `Created` sits in the same receipt, which is how M02's activity list
   names it. Alternative: an extra `creator` argument on `init`, which would change t01's merged
   surface for a label.
3. **The featured drop's shape.** Default: ETH, 1 ether seeded, 30-day deadline, three rows of which
   one claimed and one revoked, name `featured drop`. The deadline is the one value the first screen
   cannot show without one; `0` would hide that state. Amounts and name are the engineer's.
4. **`FACTORY_SALT` on the dev chain.** Default: zero, as Rake and `DeployApp.s.sol`'s `APP_SALT` do,
   so `make serve` needs no environment and the factory sits at the same address on every restart.
   M03 picks the real salt.

## Context

- Rulings: [`ROADMAP.md`](../../../../ROADMAP.md) decisions 6 (names), 11 (sender-bound salts only,
  the operating rule), 12 (the keyless proxy — M03/M05's door; here only the dev chain goes through
  it), 13 (DNZN's drop by the Creator key, owner the Ops multisig), 21 and 25 (unchanged here).
- The criteria: [`MILESTONE.md`](../../MILESTONE.md) § Acceptance criteria 2 (the three t02 rows), 6
  and 7; § Out of scope for the two `app/` exceptions.
- t01: [`TASK.md`](../m01-t01/TASK.md) step 2 (`init`, `receive`, the immutables) and step 3 (the
  harness this task swaps, the twenty-one names); its `HANDOFF.md` once it exists.
- Reference factory: [`dnznlabs/rake` `src/Distribution.sol`](https://github.com/dnznlabs/rake/blob/main/src/Distribution.sol)
  `DistributionFactory` (the clone bytes, `predict`, the natspec properties); `rake`
  `scripts/forge/Deploy.s.sol`, `scripts/forge/Seed.s.sol` and `mk/15-seed.mk` on `main` at
  2026-11-12 for the three files this plan ports; `rake` #22 (the used-salt guard) and #42 (the
  silent CREATE2 deposit). Runner's `docs/milestones/m01/tasks/m01-t02/HANDOFF.md` for the harness
  swap measured line by line and the `init`-from-the-factory arm.
- Solady, pinned `v0.1.26`: `lib/solady/src/utils/LibClone.sol` — `initCode_PUSH0` 379,
  `initCodeHash_PUSH0` 392, `predictDeterministicAddress_PUSH0` 405.
- The dapp's rules: `AGENTS.md` § Contracts and the dev chain, § The dapp; `app/build.mjs:20–56`.
