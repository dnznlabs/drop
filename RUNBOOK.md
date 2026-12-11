# RUNBOOK — deploying Drop

One ordered list, parameterised by network. M04 runs it against the two testnets of § 1 and amends
it; M05 runs the amended document against the mainnets. There is no per-network copy of these steps
on purpose: two copies drift.

It ends with `DropFactory`, its implementation and `App` **at the same addresses on every chain in
§ 1**, both documents served by `App`, DNZN's first drop at the address § 0 states, and **`App` owned
by the Ops vault and unlocked**. Read § Not in this runbook before looking for the step that closes a
door.

Authority for anything this document leaves ambiguous:
[M03 § Acceptance criteria](docs/milestones/m03/MILESTONE.md#acceptance-criteria) 6 and 7 for what
the deploy must prove; [`docs/ROADMAP.md`](docs/ROADMAP.md) § Decisions 11 to 14, 30 and 38 to 41 for
why it is shaped this way. The shape is `rake`'s `RUNBOOK.md` at `a5ab262`, cut to what Drop deploys;
the document step is `state-collection`'s later one, not `rake`'s.

Every command runs from the repository root, in **bash**, through `devbox run --` or a
`devbox shell`: the toolchain is pinned in `devbox.json` and the host's is not it. Every `sh` block is
meant to be pasted whole, in order, into one shell that has § 0's variables; a check that fails prints
`STOP:` and returns non-zero, and a `STOP` is the end of the run until someone knows why.

## Not in this runbook

**No door closes on deploy day.** `lock()` is never sent here: it is one-way, and once `App` is
locked the documents it serves can never be replaced (decision 14). Renouncing or transferring
`App`'s ownership is not here either, and neither is any owner change on a drop, DNZN's included.

So the word `lock()` appears in this file **only in this section**. Step 3 reads `locked()` back and
requires `false`, and that check passes by this transaction never being sent:

```text
grep -n 'lock()' RUNBOOK.md        # every hit is in this section
```

## Which run is this

| Run | When | Sections |
|:--|:--|:--|
| **A — the contracts** | first deploy to a chain, or any change under `src/` (new bytes are new addresses, so step 1's hashes stop matching and the salts are mined again, decision 38) | § 0, § 1, steps 1 to 7, § Record |
| **B — the documents** | `app/` changed and `src/` did not | § 0, step 4, § Uploads |

Run B sends nothing from a key that matters: any funded key writes the chunks, and the vault's one
`batch` is the only thing that moves what `App` serves.

Every time this file is walked against a chain, one line goes here, so a second run cannot be read as
the first:

| date | run | chains | commit | record |
|:--|:--|:--|:--|:--|
| 2026-12-08 | A and B, rehearsal | anvil 31337, anvil 31338 | `f1669ed` | [m03-t06's handoff](docs/milestones/m03/tasks/m03-t06/HANDOFF.md), before m03-t05 moved `src/` |
| 2026-12-09 | A and B, rehearsal | anvil 31337, anvil 31338 | `3da56e0` | § Rehearsed on anvil |

## 0 — variables

Three groups, and the grouping says what may be typed. **Typed per run**, by whoever runs it:

```text
export RPC=<full https URL>          # every command passes --rpc-url "$RPC"
export CHAIN_ID=<from § 1's table>
export SIGNER="--account <keystore> --password-file <file> --sender <address>"   # forge script and make
export SENDER="--account <keystore> --password-file <file> --from <address>"     # cast send
export WRITER=<the address SIGNER names>    # pays steps 2, 3 and 4's chunk writes
export GAS_CEILING=<wei per gas>            # the highest price this run will pay, for step 1's gate
```

`$SIGNER` is for `forge script` and nothing else, and `$SENDER` for `cast send`: on forge `1.7.1-dev`
`forge script` takes `--sender` and no `--from`, and `cast send` the reverse, refusing the other's
spelling before it sends (`rake` #251). On an anvil the keystore flags become `--unlocked`.

**Read from the decisions, never from memory.** Paste this block as it is:

```sh
export PROXY=0x4e59b44847b379578588920cA78FbF26c0B4956C    # decision 12
export OWNER=0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790    # the Ops vault: App's owner from its constructor (39, 41), and the owner passed to create (13)
export CREATOR=0x68e0741D8d693e14BF56914567eADdC130b186eE  # the org-wide DNZN Creator key (11, 13)
export APP_VERSION=v1.0                                    # decision 30
export FACTORY_SALT=0x24c127ee51df35c7734f45f0ff76fb2fdcd2a5741716dcc1cb45d4297c5b5b5c  # decision 38, mined against FACTORY_HASH
export APP_SALT=0x9a3ddf728d43938dabc6fdf1c0b36d5c5bd2bf539966970bfff2926ac0ad5085      # decision 38, mined against APP_HASH
export FACTORY_HASH=0x2eb9fd5fa9c5c1e412fcf3ec405c08b2bb78f0ed065c57ecb91f0707320b2b78  # read at 09a654c
export APP_HASH=0xb25f7263c1d4a6b780ecf711decb8d1f06357b37e8a2d93ae0ed0ac16bf068dc      # read at 09a654c, OWNER and v1.0 appended
export DNZN_SALT=${CREATOR}000000000000000000000001        # decision 40
export DNZN=0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3     # DNZN's first drop, predict($DNZN_SALT): step 1 recomputes it
export WRITER_GAS=19068685 CREATOR_GAS=117743             # § Rehearsed on anvil's totals, for step 1's gate
stop() { echo "STOP: $*" >&2; return 1; }
same() { [ "$(printf %s "$1" | tr A-F a-f)" = "$(printf %s "$2" | tr A-F a-f)" ]; }
export LOGS=$(mktemp -d)                                   # this run's tee'd output
```

**A salt is tied to one bytecode, and `APP_SALT` to one owner and one version as well.** Each was mined
with `cast create2 --deployer $PROXY --starts-with 00d7` (or `00a3`) against the hash beside it, read
at `09a654c` from a tree whose `lib/` was populated, after `forge build --force`. Any later byte under
`src/` or any change to `foundry.toml`'s compiler settings is a new hash, step 1 refuses, and the salts
are mined again; because `OWNER` and `APP_VERSION` are ABI-appended to `App`'s init code, `APP_SALT`
holds for the Ops vault and `v1.0` only. An empty `lib/` changes the factory's hash on identical
`src/`, because forge writes its auto-detected remappings into the metadata: run `make setup` in any
new checkout before reading a hash.

**`DNZN_SALT` cannot be chosen freely.** `DropFactory.create` reverts `SaltDoesNotStartWith()` unless
`uint256(salt) >> 96` equals `uint160(msg.sender)`, so the top 20 bytes are the Creator key by the
code and the low 12 bytes are the whole choice. **The Creator key is unrecoverable and part of the
address**: DNZN's drop is at `$DNZN` on a chain only if the Creator key itself sends the `create`
there, so a lost key means that address can never be reproduced on a chain that does not have it yet
(decisions 11 and 13). Back it up before step 6 runs anywhere; it signs salted creates and nothing
else.

**Computed by step 1, never typed:** `FACTORY`, `IMPL`, `APP` and `PREDICTED`, each from the command
step 1 gives beside it. **A reader who types one of these instead of computing it has not followed
this runbook.** `DNZN` above is stated so the computation has something to be checked against; it is
not a substitute for it.

**Decided in M05, before step 6 runs:** DNZN's drop's name, asset, deadline and `strict`
(decision 40). None of them enters the address. They are exported as `DNZN_NAME`, `DNZN_TOKEN`
(`0x0000000000000000000000000000000000000000` for ETH), `DNZN_DEADLINE` and `DNZN_STRICT`, from the
ruling that sets them.

## 1 — the chains

Every chain in the page's `NETWORKS` (`app/src/index.html:40`). Each runs the whole of § 2.

Every chain must already carry the keyless proxy at `$PROXY`, and `cast code` there must answer these
69 bytes, keccak `0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989`:

```text
0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3
```

| chain | ID | the proxy check | expects |
|:--|--:|:--|:--|
| Ethereum | 1 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| Base | 8453 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| Arbitrum One | 42161 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| OP Mainnet | 10 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| MegaETH | 4326 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| Robinhood Chain | 4663 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| Sepolia | 11155111 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |
| Base Sepolia | 84532 | `cast code $PROXY --rpc-url "$RPC"` | the 69 bytes above |

**Performing these checks against a public endpoint is M04's, per chain, before that chain's first
deploy.** This section writes them; M03 did not run them, and a reader of M03's close-out should not
read a written check as a performed one. Step 1 performs every one of them on the chain being
deployed, every time.

**Where the proxy is absent**, send its presigned keyless transaction before step 1, so the chain
keeps the shared address rather than taking a different one. Fund the one-time signer
`0x3fab184622dc19b6109349b94811493bf2a45362` with 0.01 ETH (100,000 gas at 100 gwei), then publish:

```text
cast send 0x3fab184622dc19b6109349b94811493bf2a45362 --value 0.01ether --rpc-url "$RPC" $SENDER
cast publish 0xf8a58085174876e800830186a08080b853604580600e600039806000f350fe7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf31ba02222222222222222222222222222222222222222222222222222222222222222a02222222222222222222222222222222222222222222222222222222222222222 --rpc-url "$RPC"
```

It is a pre-EIP-155 transaction (no chain ID), which is what lets one signature place the proxy on
every chain. A chain or endpoint that refuses pre-EIP-155 transactions cannot take it, and decision
12's fallback, the Safe singleton factory, is then a different runbook and a ruling, not an
improvisation here. Rehearsed on anvil 2026-12-08 after clearing the proxy's code: the transaction
landed `0x4e59b448…` with the 69 bytes above.

**The EVM each chain must execute.** The contracts are compiled for `cancun` (`foundry.toml`), so a
chain must execute **`PUSH0`** (EIP-3855), which every clone's runtime and the compiler's output use;
**transient storage, `TSTORE` and `TLOAD`** (EIP-1153), which the reentrancy lock uses
(`bool private transient locked`, `src/Drop.sol`); and **`MCOPY`** (EIP-5656), which a `cancun`
target lets the compiler emit. "cancun" on a feature list is a claim a chain can half-meet, so step 1
executes all four opcodes instead of reading about them.

**The commit rule for the bundle that ships** (decision 30). The page's footer names the commit it
was built from, and `app/commit.mjs` refuses to name `HEAD` for a tree that is not `HEAD` unless the
chain is a dev chain, so the bundle step 4 uploads to a public chain is built from a clean checkout of
the commit this run records, or not at all.

## 2 — the steps

**Every step's `record:` line is committed before the next transaction is sent**, with the broadcast
logs of a real network (`.gitignore` keeps only 31337's, 31338's and `dry-run/` out). These
transactions are public and permanent; a run that dies between sending and recording leaves a
repository that cannot say what was already spent.

### Step 1 — preflight, nothing broadcast

Nothing is sent in this step. It produces every address the later steps are checked against.

**1a. The toolchain, the tree and the chain.**

```sh
forge --version | head -1 | grep -q '1.7.1-dev' || stop "forge is not the pinned 1.7.1-dev"
[ -z "$(git status --porcelain)" ] || stop "the tree is dirty: a deploy from it has no provenance"
[ -n "$(ls -A lib/solady lib/forge-std)" ] || stop "lib/ is empty: make setup"
[ "$(cast chain-id --rpc-url "$RPC")" = "$CHAIN_ID" ] || stop "RPC answers another chain"
git rev-parse HEAD
```

`record:` the commit, `node --version`. The chain-ID check is not ceremony: `../shared/.envrc.local`
can export `ETH_RPC_URL`, which `cast` takes as its default, and an empty `cast code` against the wrong
chain reads exactly like a passing gate.

**1b. The build.**

```sh
forge build --force > "$LOGS/build.log" 2>&1 || stop "forge build failed"
grep -q 'Compiling [0-9]* files' "$LOGS/build.log" || stop "the build compiled nothing"
! grep -qE 'warning\[|Warning \(' "$LOGS/build.log" || stop "the build printed a warning"
```

**1c. The proxy is here, and it is the proxy.**

```sh
[ "$(cast keccak "$(cast code $PROXY --rpc-url "$RPC")")" = 0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989 ] \
  || stop "no keyless proxy at $PROXY: § 1, where the proxy is absent"
```

**1d. The EVM, executed.** A twenty-byte init code that runs `PUSH0`, `TSTORE`, `TLOAD` and `MCOPY`
and returns what it read; a chain missing any of them reverts or returns something else:

```sh
[ "$(cast call --rpc-url "$RPC" --create 0x602a5f5d5f5c5f5260205f60205e60206020f3)" = \
  0x000000000000000000000000000000000000000000000000000000000000002a ] || stop "this chain does not execute PUSH0, TSTORE, TLOAD and MCOPY"
R=$(cast call --rpc-url "$RPC" --create "$(forge inspect DropFactory bytecode)")
[ $(( (${#R} - 2) / 2 )) = 1142 ] || stop "the factory's constructor did not return its 1,142-byte runtime here"
```

`--rpc-url` goes before `--create`: everything after the code is read as the call's arguments.
The second runs the factory's constructor, which creates the implementation, on this chain, and
checks the length of what it returns; the bytes themselves carry the implementation's address in an
immutable, so they are not `forge inspect DropFactory deployedBytecode` and the length is the check.

**1e. The sender check decision 12 requires.** Through the proxy a constructor sees the proxy as
`msg.sender`, so a constructor that reads it, or `tx.origin`, would read the wrong account:

```sh
! grep -rn 'tx.origin' src/ || stop "tx.origin in src/"
! grep -n 'msg.sender' src/App.sol || stop "App reads msg.sender: its owner would be the proxy"
```

`Drop`'s own `factory = msg.sender` runs under the factory, not the proxy, so it is right as written.

**1f. The prediction, offline, and the hashes it rests on.** The step refuses when this checkout's
bytes are not the ones the salts were mined against, because a salt sent with other bytecode lands at
an address nobody predicted:

```sh
FINIT=$(forge inspect DropFactory bytecode)
AINIT=$(forge inspect App bytecode)$(cast abi-encode 'f(address,string)' $OWNER $APP_VERSION | cut -c3-)
[ "$(cast keccak $FINIT)" = "$FACTORY_HASH" ] || stop "DropFactory's init code is not the one FACTORY_SALT was mined against"
[ "$(cast keccak $AINIT)" = "$APP_HASH" ] || stop "App's init code is not the one APP_SALT was mined against"
export FACTORY=$(cast create2 --deployer $PROXY --salt $FACTORY_SALT --init-code-hash $FACTORY_HASH | tail -1)
export APP=$(cast create2 --deployer $PROXY --salt $APP_SALT --init-code-hash $APP_HASH | tail -1)
export IMPL=$(cast create2 --deployer $FACTORY --salt 0x0000000000000000000000000000000000000000000000000000000000000000 \
  --init-code-hash "$(cast keccak "$(forge inspect Drop bytecode)")" | tail -1)
CLONE=0x602d5f8160095f39f35f5f365f5f37365f73$(printf %s ${IMPL#0x} | tr A-F a-f)5af43d5f5f3e6029573d5ffd5b3d5ff3
export PREDICTED=$(cast create2 --deployer $FACTORY --salt $DNZN_SALT --init-code-hash "$(cast keccak $CLONE)" | tail -1)
same $PREDICTED $DNZN || stop "DNZN's drop would not be at the address § 0 states"
case $FACTORY in 0x00[dD]7*) ;; *) stop "FACTORY lacks its prefix";; esac
case $APP in 0x00[aA]3*) ;; *) stop "APP lacks its prefix";; esac
printf 'FACTORY   %s\nIMPL      %s\nAPP       %s\nPREDICTED %s\n' $FACTORY $IMPL $APP $PREDICTED
```

The implementation is the factory's own `CREATE2` at salt zero (`new Drop{salt: bytes32(0)}()` in its
constructor), and a drop is the PUSH0 clone `DropFactory.create` writes, at the creator's salt, so
all four are a function of § 0 and this checkout's bytes. `record:` the four addresses.

**1g. Nothing is there yet.**

```sh
for a in $FACTORY $IMPL $APP $PREDICTED; do [ "$(cast code $a --rpc-url "$RPC")" = 0x ] || stop "code at $a already"; done
```

Code at any of them means something is already there. **Do not send**: a second `CREATE2` at a taken
address is a collision, and a collision burns every unit of gas forwarded to it before it reverts.
Find out whether it is this deploy, already landed — `cast code $FACTORY` is the 1,142-byte runtime
with `IMPL` in its immutables, `cast code $APP` equals `forge inspect App deployedBytecode`, and
`owner()`, `version()` and `locked()` read § 0's values and `false` — and if so record it from the
chain and skip to the first step not done. Anything else is a stop and a message to the architect,
not a new salt.

**1h. The funding gate.** The rehearsal's totals, at this run's ceiling, **plus a quarter**:

```sh
enough() { node -e 'const [b, g, p] = process.argv.slice(1).map(BigInt); process.exit(b >= g * p * 125n / 100n ? 0 : 1)' "$1" "$2" "$GAS_CEILING"; }
enough "$(cast balance $WRITER --rpc-url "$RPC")" $WRITER_GAS || stop "WRITER cannot pay steps 2 to 4 with the margin"
enough "$(cast balance $CREATOR --rpc-url "$RPC")" $CREATOR_GAS || stop "CREATOR cannot pay step 6 with the margin"
```

In `node`, not `[ -ge ]`: a balance in wei passes bash's 64-bit integers at about 9.2 ETH.

The margin is not equality on purpose: `state-collection`'s real launch came in 2.9% above its
rehearsal, which left 1.7% of headroom where its runbook implied 4.6%. A quarter covers that error
several times over and a gas price that moves between the gate and the send. It does not cover an L2's
L1 data fee, which is not gas: on an OP-stack chain read it on the day with `cast estimate` and add it.
`WRITER_GAS` and `CREATOR_GAS` are § Rehearsed on anvil's, and a run on a chain that prices creation
differently (Sepolia charged `rake` about seven times cancun for init code) replaces them with that
chain's `cast estimate`.

### Step 2 — the factory

```sh
FACTORY_SALT=$FACTORY_SALT forge script scripts/forge/Deploy.s.sol --rpc-url "$RPC" --broadcast $SIGNER || stop "Deploy.s.sol failed"
[ "$(cast code $FACTORY --rpc-url "$RPC")" != 0x ] || stop "nothing at the predicted FACTORY"
same "$(cast call $FACTORY 'implementation()(address)' --rpc-url "$RPC")" $IMPL || stop "implementation() is not the predicted IMPL"
[ "$(cast code $IMPL --rpc-url "$RPC")" != 0x ] || stop "the implementation has no code"
```

The script logs `DropFactory`, which must be the `FACTORY` 1f printed. The implementation is created
inside the factory's constructor, so it is not a transaction in the broadcast log and
`make addresses` cannot list it; the `cast call` above is how it is read. `record:` the transaction
hash and `gasUsed` from `cast receipt`, `FACTORY`, `IMPL`.

### Step 3 — `App`

```sh
OWNER=$OWNER APP_VERSION=$APP_VERSION APP_SALT=$APP_SALT \
  forge script scripts/forge/DeployApp.s.sol --rpc-url "$RPC" --broadcast $SIGNER || stop "DeployApp.s.sol failed"
same "$(cast call $APP 'owner()(address)' --rpc-url "$RPC")" $OWNER || stop "App's owner is not the Ops vault"
[ "$(cast call $APP 'version()(string)' --rpc-url "$RPC")" = "\"$APP_VERSION\"" ] || stop "App's version is not $APP_VERSION"
[ "$(cast call $APP 'locked()(bool)' --rpc-url "$RPC")" = false ] || stop "App is locked"
```

The logged `App` must be the `APP` 1f printed. `App` takes its owner as a constructor argument, so
the proxy being `msg.sender` is harmless; an `Ownable(msg.sender)` would leave `App` owned by the proxy,
a key nobody holds, and the owner read is what would catch it. `record:` the hash, `gasUsed`, `APP`,
and the three reads.

### Step 4 — the documents, in one proposal

Decision 41: the vault owns `App` from its constructor, and `App` has no appender, so the documents
arrive by pointer. Any funded key writes the chunks of both documents **outside `App`**; nothing `App`
serves moves, and a run that stops part-way costs only its gas. Then each signer checks the chunks
against their own build and gets the one call the vault signs: its `batch` over `setChunks(ptrs,
true)` and `setWidgetChunks(ptrs)`, whose calldata is a few addresses.

**4a. The build and the writes**, by `WRITER` or any funded key:

```sh
make dapp-nodev CHAIN_ID=$CHAIN_ID || stop "the bundle did not build"
make chunks-write CHAIN_ID=$CHAIN_ID RPC="$RPC" SEND_FLAGS="$SIGNER" | tee "$LOGS/write.log" || stop "chunks-write failed"
export POINTERS=$(awk '$1 ~ /^POINTERS=/ {sub(/^POINTERS=/, "", $1); print $1}' "$LOGS/write.log")
export WIDGET_POINTERS=$(awk '$1 ~ /^WIDGET_POINTERS=/ {sub(/^WIDGET_POINTERS=/, "", $1); print $1}' "$LOGS/write.log")
[ -n "$POINTERS" ] && [ -n "$WIDGET_POINTERS" ] || stop "chunks-write printed no pointers"
echo "POINTERS=$POINTERS WIDGET_POINTERS=$WIDGET_POINTERS"
```

`record:` both lists, every write's hash and `gasUsed`, and `sha256sum app/dist/index.html
app/dist/widget.js` from the bundle 4a built. Post the two lists where the signers will read them.

**4b. Every signer, on their own checkout of the recorded commit, a few blocks later:**

```sh
make upload-calldata CHAIN_ID=$CHAIN_ID RPC="$RPC" APP=$APP POINTERS=$POINTERS WIDGET_POINTERS=$WIDGET_POINTERS \
  | tee "$LOGS/calldata.log" || stop "the chunks are not this checkout's build"
export BATCH=$(awk '$1 == "calldata" {print $2}' "$LOGS/calldata.log")
```

It builds the bundle, reads every pointer's code, refuses unless the chunks joined in order are this
tree's gzip and widget byte for byte, simulates both setters from the owner, and prints `from`, `to`,
`value` and `calldata`. **That is the review**: the vault shows addresses, which say nothing about the
page, and `App` would accept the right chunks in the wrong order. A signer who runs it and gets the
same four lines has checked the page; one who does not has checked nothing. The wait of a few blocks
is for a reorg: a chunk reorged out after 4a makes `setChunks` revert `CodelessChunk` later.

**4c. Propose, sign, execute**, as `rake`'s `RUNBOOK.md` § 4b and 4c at `a5ab262`, with one proposal
where `rake` had three. In the multisig dapp, propose `to` the vault itself (`$OWNER`, a self-call),
`value` 0, `data` `$BATCH`. Each signer checks the proposal against their own 4b: the target is the
vault, the value is 0, the data hashes to the same `sha256` as their `$BATCH`, and it decodes with
`cast decode-calldata 'batch(address[],uint256[],bytes[])' $BATCH` to two targets, both `$APP`, two
zero values, and the two setter calls their run printed. The digest is the vault's
`getTransactionHash($OWNER, 0, $BATCH, <nonce>)` at its live `nonce()`. `batch` is a vault self-call,
which the organisation's review rule marks high risk: confirm it outside the chat that asked for it.
With two signatures `execute` queues it at `block.timestamp + delay()`; **read `delay()`, do not type
an hour**; after it, run 4b once more, then anyone sends `executeQueued($OWNER, 0, $BATCH, <nonce>)`
with `cast estimate` plus 30% as its gas limit.

**4d. After it executed**, anyone:

```sh
make upload-verify CHAIN_ID=$CHAIN_ID RPC="$RPC" APP=$APP POINTERS=$POINTERS WIDGET_POINTERS=$WIDGET_POINTERS || stop "App does not serve this upload"
make dapp-nodev CHAIN_ID=$CHAIN_ID >/dev/null || stop "the bundle did not build"
node tools/chain-doc.mjs --app $APP --rpc "$RPC" --chain $CHAIN_ID | tee "$LOGS/chain-doc.log"
grep -q "$(sha256sum app/dist/index.html | cut -c1-64)" "$LOGS/chain-doc.log" || stop "html() is not the build"
grep -q "$(sha256sum app/dist/widget.js | cut -c1-64)" "$LOGS/chain-doc.log" || stop "widget() is not the build"
make dapp CHAIN_ID=$CHAIN_ID >/dev/null
```

`record:` the `executeQueued` hash and `gasUsed`, `chain-doc`'s `inflated sha256` and `widget sha256`,
each equal to the build's.

### Step 5 — explorer verification, named and not run

M04's, with an explorer key this runbook does not hold. On each chain, for the three contracts:

```text
forge verify-contract $FACTORY src/Drop.sol:DropFactory --chain $CHAIN_ID --watch
forge verify-contract $IMPL src/Drop.sol:Drop --chain $CHAIN_ID --watch
forge verify-contract $APP src/App.sol:App --chain $CHAIN_ID --watch \
  --constructor-args $(cast abi-encode 'f(address,string)' $OWNER $APP_VERSION)
```

`ETHERSCAN_API_KEY` in the environment, from the explorer of § 1's chain; M04 records which explorers
accept it and what it takes where one does not.

### Step 6 — DNZN's `create`

**The asset is chosen before the address is funded.** Neither the asset nor the owner enters a drop's
address, so `$DNZN` exists on every chain before anyone has decided what it holds. A token sent there
before an ETH `create` is stranded, and so is ETH sent there before a token `create`: nothing is sent to
`$DNZN` until this step has created it, with the asset M05 ruled.

**A `cast code` of `predict($DNZN_SALT)` on every chain before `create`**, so a drop is never created
over code (a collision burns the whole gas limit):

```sh
same "$(cast call $FACTORY 'predict(bytes32)(address)' $DNZN_SALT --rpc-url "$RPC")" $DNZN || stop "predict(DNZN_SALT) is not DNZN"
[ "$(cast code $DNZN --rpc-url "$RPC")" = 0x ] || stop "code at DNZN already: 1g"
cast send $FACTORY 'create(string,address,address,uint32,bool,bytes32)' "$DNZN_NAME" $DNZN_TOKEN $OWNER $DNZN_DEADLINE $DNZN_STRICT $DNZN_SALT \
  --rpc-url "$RPC" $SENDER || stop "create failed"
same "$(cast call $DNZN 'owner()(address)' --rpc-url "$RPC")" $OWNER || stop "DNZN's owner is not the Ops vault"
[ "$(cast call $DNZN 'version()(string)' --rpc-url "$RPC")" = '"v1.0"' ] || stop "DNZN's version is not v1.0"
cast call $DNZN 'snapshot(uint256,uint256)((address,address,string,uint32,bool,bool,uint256,uint256,uint256,uint256,(address,uint128,uint128,uint32)[]))' 0 0 --rpc-url "$RPC"
```

`$SENDER` here is the Creator key: from any other account `create` reverts `SaltDoesNotStartWith()`.
`record:` the hash, `gasUsed`, and the three reads.

### Step 7 — stop

Done for this chain. Not done, on purpose: anything in § Not in this runbook, any write to DNZN's drop
(its table is M05's), and the next chain until this one's record is committed.

## Record

Filled by M04, one table per chain, from each step's `record:` lines.

## Uploads

Filled by M04: one row per upload, Run A's step 4 included, per chain, with its commit, its two
pointer lists, the `executeQueued` hash, and the two sha256 a visitor compares against (`SECURITY.md`
§ What a visitor is promised): `html()` inflated and `widget()`, as `make chain-doc` printed them
after the upload.

**The visitor's check**, which needs `cast`, `xxd`, `grep`, `cut`, `base64`, `gunzip` and `sha256sum`
(`shasum -a 256` on macOS) and no checkout. It reads `App` through an endpoint of the visitor's
choosing, takes the exact bytes `html()` and `widget()` return, unwraps the page from its bootstrap
and prints the two hashes for the row:

```sh
APP=0x00a39330a4bc65aB9C86267daA595af4c88e66af RPC=<an endpoint for the chain>
bytes() { R=$(cast call "$APP" "$1()" --rpc-url "$RPC"); N=$((16#${R:66:64})); printf %s "${R:130:$((2*N))}" | xxd -r -p; }
bytes html | grep -ao 'atob("[^"]*")' | cut -d'"' -f2 | base64 -d | gunzip | sha256sum   # html() inflated
bytes widget | sha256sum                                                                  # widget()
```

Run against an anvil after `make deploy` on 2026-12-10, it printed what `make chain-doc` printed and
what `sha256sum app/dist/index.html app/dist/widget.js` printed, for both. A gateway is not in that
path, so it is the check a gateway cannot answer for.

| chain | commit | `html()` inflated sha256 | `widget()` sha256 | `POINTERS` / `WIDGET_POINTERS` | `executeQueued` |
|:--|:--|:--|:--|:--|:--|

## Rehearsed on anvil

**Every `sh` block of this file, in order, on two fresh anvils** — `--chain-id 31337` on port 8555 and
`--chain-id 31338` on port 8556 — at commit **`3da56e0`** (`main` `09a654c` with § 0 re-mined), from a clean worktree after `make setup`,
forge `1.7.1-dev`, on 2026-12-09, M03's close-out. The blocks were extracted from this file and run as written; the
only lines not taken from it are the four substitutions below, and the record is that run's output.
m03-t06 walked it first at `f1669ed`, after two walks that stopped at a `STOP`; its handoff says
what each got wrong. This walk is against the final `src/`, after m03-t05 changed `credit`, which
moved `FACTORY_HASH` and so `FACTORY_SALT`, the factory, the implementation and DNZN's address.
`APP_HASH` did not move, and `APP_SALT` and `App` stand.

**With the real § 0**, not zero salts: the mined `FACTORY_SALT` and `APP_SALT`, the Ops vault as
`OWNER`, and the real `DNZN_SALT`. So the addresses below are the ones M04 will broadcast, provided the
bytes do not change. The substitutions, all for keys and code this rehearsal does not hold:

- **Typed per run:** `RPC` the anvil, `SIGNER="--unlocked --sender 0xf39F…2266"`, `WRITER` that
  account, `GAS_CEILING` the anvil's `cast gas-price`.
- **The Creator key** is impersonated with `anvil_impersonateAccount` and given 10 ETH with
  `anvil_setBalance` **before step 1**, whose gate reads its balance; step 6's `SENDER` is
  `--unlocked --from $CREATOR`, and its `DNZN_NAME`, `DNZN_TOKEN`, `DNZN_DEADLINE` and `DNZN_STRICT`
  are `"rehearsal placeholder"`, ETH, 0 and `false`.
- **Step 4c, the vault's propose, sign and execute, is not rehearsed.** In its place the vault's own
  code is put at `$OWNER` — the multisig.software implementation from
  `test/fixtures/bytecode/multisig/implementation.hex` at `0xD54cb652…19f4FB0`, and the 45-byte clone
  the Ops vault answers on Ethereum, which points at it — the vault is impersonated, and `$BATCH` is
  sent from the vault to itself. That proves the calldata 4b printed does what it says when the
  vault's own `batch` runs it, from the vault's address. **It does not prove the proposal, the
  signatures, the delay or `executeQueued`**, which are M04's on the testnets.
- **The proxy** was already in both anvils' genesis: step 1c's keccak passed without `anvil_setCode`.

**The prediction, printed by step 1f before any transaction**, identical on both chains:

```text
FACTORY   0x00d767F0555d73105703afc65F3AC15eDfC570C0
IMPL      0x0B63F03853535bF026407B74EC62B580CC35F5a1
APP       0x00a39330a4bc65aB9C86267daA595af4c88e66af
PREDICTED 0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3
```

**And what landed.** Each row's command printed the same address on both chains:

| | command | 31337 | 31338 |
|:--|:--|:--|:--|
| `DropFactory` predicted | step 1f | `0x00d767F0…fC570C0` | `0x00d767F0…fC570C0` |
| `DropFactory` landed | `Deploy.s.sol`'s `DropFactory` log line | `0x00d767F0…fC570C0` | `0x00d767F0…fC570C0` |
| `implementation()` | `cast call $FACTORY 'implementation()(address)'` | `0x0B63F038…C35F5a1` | `0x0B63F038…C35F5a1` |
| `App` predicted | step 1f | `0x00a39330…c88e66af` | `0x00a39330…c88e66af` |
| `App` landed | `DeployApp.s.sol`'s `App` log line | `0x00a39330…c88e66af` | `0x00a39330…c88e66af` |
| `predict($DNZN_SALT)` | `cast call $FACTORY 'predict(bytes32)(address)' $DNZN_SALT` | `0xbFc7060a…E7209E3` | `0xbFc7060a…E7209E3` |
| equal to § 0's `DNZN` | step 1f's `same $PREDICTED $DNZN`, and step 6's | yes | yes |
| DNZN's drop created there | step 6's `create`, then `owner()` and `version()` | `$OWNER`, `"v1.0"` | `$OWNER`, `"v1.0"` |

Both broadcast logs record the factory and `App` as `transactionType` `CREATE2` with
`transaction.to` the proxy `0x4e59b448…0b4956c`. `App` read back `owner()` the Ops vault, `version()`
`"v1.0"` and `locked()` `false` on both. Step 1d returned `0x…2a` and the factory's 1,142-byte runtime
on both.

**The documents.** `make dapp-nodev` built a 194,351-byte page (60,837 gzipped) and a 9,953-byte
widget for each chain. `make chunks-write` wrote three page chunks and one widget chunk from
`0xf39F…2266` — four contract creations by that account, `to` empty — at the same four pointers on
both chains, `0x9fE46736…3c7fa6e0`, `0xCf7Ed3Ac…34fB0Fc9`, `0xDc64a140…62f0cF6C9` and
`0x5FC8d326…9F875707`. Step 4b accepted them against the build and printed an **804-byte** `batch`
calldata; **one transaction from the vault's address to itself** ran it on each chain. Afterwards:

| | 31337 | 31338 |
|:--|:--|:--|
| `batch` transaction | `0x089f9426…84e5659b` | `0xe5d209d2…584409d06` |
| `upload-verify` | serves this page and this widget | serves this page and this widget |
| `html()` inflated sha256 | `b52d1b5c…41f5e31b` | `21f4e8e2…3723e0d3` |
| `sha256sum app/dist/index.html` | `b52d1b5c…41f5e31b` | `21f4e8e2…3723e0d3` |
| `widget()` sha256 | `12e73dc0…0d9b742` | `12e73dc0…0d9b742` |
| `sha256sum app/dist/widget.js` | `12e73dc0…0d9b742` | `12e73dc0…0d9b742` |

The page differs between the chains and the widget does not: the build writes the chain ID into the
page.

**Gas**, read from each receipt with `cast receipt`. Two page chunks differ by 12 gas between the
chains, since the page carries the chain ID:

| step | payer | 31337 | 31338 |
|:--|:--|--:|--:|
| 2, the factory | `WRITER` | 1,977,951 | 1,977,951 |
| 3, `App` | `WRITER` | 1,568,671 | 1,568,671 |
| 4a, page chunk 0 | `WRITER` | 5,243,373 | 5,243,385 |
| 4a, page chunk 1 | `WRITER` | 5,243,553 | 5,243,553 |
| 4a, page chunk 2 | `WRITER` | 2,829,199 | 2,829,211 |
| 4a, widget chunk | `WRITER` | 2,205,914 | 2,205,914 |
| **`WRITER` total** | | **19,068,661** | **19,068,685** |
| 4c, the `batch` alone | the vault's executor | 209,345 | 209,345 |
| 6, `create` | `CREATOR` | 117,743 | 117,743 |

§ 0's `WRITER_GAS` is the larger total, 19,068,685, written after this walk, which ran with
m03-t06's 18,723,447: the figure only sizes step 1's balance gate, and an anvil account clears either.
A bundle built at another commit names another commit in its footer, so the gzip and the chunk gas
move by a few bytes. The `batch`
figure is the self-call alone; the real `executeQueued` adds the vault's own checks, which only a
testnet execution measures.
