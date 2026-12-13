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
| **B — the documents** | `app/` changed and `src/` did not | § 0, step 1's 1a, 1b and 1f, step 4, § Uploads |

**A rehearsal runs its setup first**, after § 0 and before step 1: § Setting up a fork from M05,
§ Setting up an anvil before it. Without it, step 1i stops on a vault that is not its 45-byte clone.

Run B sends nothing from a key that matters: any funded key writes the chunks, and the vault's one
`batch` is the only thing that moves what `App` serves.

Every time this file is walked against a chain, one line goes here, so a second run cannot be read as
the first:

| date | run | chains | commit | record |
|:--|:--|:--|:--|:--|
| 2026-12-08 | A and B, rehearsal | anvil 31337, anvil 31338 | `f1669ed` | [m03-t06's handoff](docs/milestones/m03/tasks/m03-t06/HANDOFF.md), before m03-t05 moved `src/` |
| 2026-12-09 | A and B, rehearsal | anvil 31337, anvil 31338 | `3da56e0` | § Rehearsed on anvil, M03's walk |
| 2026-12-10 | A and B, rehearsal | anvil 31337, anvil 31338 | `8ad8a55` | § Rehearsed on anvil, M04's walk |
| 2026-12-10 | A and B, rehearsal | anvil 31337, anvil 31338 | `2989446` | § Rehearsed on anvil, Run A's commit (#94) |
| 2026-12-11 | A | Sepolia | `2989446` | § Record, Sepolia |
| 2026-12-11 | A | Base Sepolia | `2989446` | § Record, Base Sepolia |
| 2026-12-11 | B | Sepolia | `b146e8e` | § Record, Run B on Sepolia |
| 2026-12-11 | B | Base Sepolia | `b146e8e` | § Record, Run B on Base Sepolia |
| 2026-12-11 | B | Sepolia | `15f1569` | § Record, Run B for #106 on Sepolia |
| 2026-12-11 | B | Base Sepolia | `15f1569` | § Record, Run B for #106 on Base Sepolia |
| 2026-12-12 | A and B, rehearsal | forks of Base and Ethereum | `2f13581` | § Rehearsed on anvil, M05's forks |
| 2026-12-12 | A | Base | `bee995e` | § Record, Base |
| 2026-12-13 | A | Ethereum | `bee995e` | § Record, Ethereum |
| 2026-12-13 | B | Sepolia, Base Sepolia, Base, Ethereum | `eae3690` | § Record, Run B at `eae3690` |
| 2026-12-13 | B | Sepolia, Base Sepolia, Base, Ethereum | `5c58f18` | § Record, Run B at `5c58f18` |

## 0 — variables

Three groups, and the grouping says what may be typed. **Typed per run**, by whoever runs it:

```text
export RPC=<full https URL>          # every command passes --rpc-url "$RPC"; a keyed one for the sends (§ 2)
export CHAIN_ID=<from § 1's table>
export SIGNER="--account <keystore> --password-file <file> --sender <address>"   # forge script and make
export SENDER="--account <keystore> --password-file <file> --from <address>"     # cast send
export WRITER=<the address SIGNER names>    # pays steps 2, 3 and 4's chunk writes
export GAS_CEILING=<wei per gas>            # the highest price this run will pay, for step 1's gate
```

`$SIGNER` is for `forge script` and nothing else, and `$SENDER` for `cast send`: on forge `1.7.1-dev`
`forge script` takes `--sender` and no `--from`, and `cast send` the reverse, refusing the other's
spelling before it sends (`rake` #251). On an anvil the keystore flags become `--unlocked`.

**Read from the decisions, never from memory.** Paste this block as it is. Two lines in it are not
decisions: `FEATURED_SALT`, because `mk/15-seed.mk` defaults it to the dev chain's seed and M04's first
upload featured a drop that exists only on anvil; and `settle`, because on Sepolia the read straight
after step 2's send answered `0x` from a node a block behind the one that mined it.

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
export CREATOR_GAS=117743                                  # § Rehearsed on anvil's create: step 1h's floor only
export FEATURED_SALT=$DNZN_SALT                            # the page's featured drop: DNZN's, read by every target that builds the bundle
settle() { sleep 24; }                                     # after a send: a pooled endpoint can answer from a node a block behind
stop() { echo "STOP: $*" >&2; return 1; }
same() { [ "$(printf %s "$1" | tr A-F a-f)" = "$(printf %s "$2" | tr A-F a-f)" ]; }
export LOGS=$(mktemp -d)                                   # this run's tee'd output
# One line per transaction of a forge dry run: E, this chain's node's estimate of exactly what forge
# would send, and B, forge's own simulation of it (the dry run's per-transaction gas is B x 1.3).
readings() {
  jq -r '.transactions[] | [(.transaction.to // "-"), .transaction.input, .transaction.gas] | @tsv' "$1" |
  while IFS=$'\t' read -r to data gas; do
    if [ "$to" = - ]; then e=$(cast estimate --rpc-url "$RPC" --from $WRITER --create $data) || return 1
    else e=$(cast estimate --rpc-url "$RPC" --from $WRITER $to $data) || return 1; fi
    echo "$e $(( $(cast to-dec $gas) * 100 / 130 ))"
  done
}
# forge's --gas-estimate-multiplier multiplies B: the smallest one that sends at least 2 x E on every line.
multiplier() { awk '{m = int((200 * $1 + $2 - 1) / $2); if (m > g) g = m} END {print g}' "$1"; }
# Every limit that multiplier makes must be under half this chain's block.
fits() {
  awk -v g=$2 -v h=$(( $(cast block latest --field gasLimit --rpc-url "$RPC") / 2 )) \
    '{if ($2 * g / 100 >= h) bad = 1} END {exit bad}' "$1"
}
enough() { node -e 'const [b, g, p] = process.argv.slice(1).map(BigInt); process.exit(b >= g * p * 125n / 100n ? 0 : 1)' "$1" "$2" "$GAS_CEILING"; }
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

**Decided in M05, before step 6 runs on a mainnet:** DNZN's drop's name, asset, deadline and
`strict` (decision 40). None of them enters the address. They are exported as `DNZN_NAME`,
`DNZN_TOKEN` (`0x0000000000000000000000000000000000000000` for ETH), `DNZN_DEADLINE` and
`DNZN_STRICT`, from the ruling that sets them. **On the testnets they are decision 46's**, which
binds nothing in M05:

```text
export DNZN_NAME='DNZN // TESTNET DROP' DNZN_TOKEN=0x0000000000000000000000000000000000000000 DNZN_DEADLINE=0 DNZN_STRICT=false
```

**On the mainnets they are decision 51's**, the example drop:

```text
export DNZN_NAME='DNZN // DROP EXAMPLE' DNZN_TOKEN=0x0000000000000000000000000000000000000000 DNZN_DEADLINE=0 DNZN_STRICT=false
```

## 1 — the chains

Every chain in the page's `NETWORKS` (`app/src/index.html:40`). Each runs the whole of § 2. M05
runs Base, then Ethereum, and no other mainnet yet (decision 56).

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
[ -z "$(git status --porcelain -- . ':!broadcast')" ] || stop "the tree is dirty: a deploy from it has no provenance"
[ -n "$(ls -A lib/solady lib/forge-std)" ] || stop "lib/ is empty: make setup"
[ "$(cast chain-id --rpc-url "$RPC")" = "$CHAIN_ID" ] || stop "RPC answers another chain"
git rev-parse HEAD
```

`record:` the commit, `node --version`. `broadcast/` is outside the check because a chain already
deployed from this checkout leaves its logs there, untracked here and committed with that chain's
record, and the next chain runs from the same checkout; `app/commit.mjs` allows them for the same
reason. It allows **untracked** logs only: a chain whose logs are already on `main` has its tracked
`write-latest.json` rewritten by step 4a's writes, and every later build from the checkout then
refuses the tree, starting with that same chain's 4b, since `make upload-calldata` builds the page
again. So straight after 4a's writes, copy that chain's `broadcast/Chunks.s.sol/$CHAIN_ID/` out for
its record, then put the tracked file back with `git checkout -- broadcast/` before 4b (Run B on
Base Sepolia and Run B for #106, 2026-12-11). The chain-ID check is not ceremony: `../shared/.envrc.local`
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

**1h. Gas, read from this chain's node, and the funding gate.** `forge script` sizes every
transaction from its own simulation, which runs under `foundry.toml`'s cancun rules and so prices a
create the same on every chain. A chain's node need not: on 2026-12-10, each create sent through the
proxy, they estimated

| create | anvil, § Rehearsed | Sepolia | Base Sepolia |
|:--|--:|--:|--:|
| the factory | 1,977,951 | 14,165,927 | 2,011,683 |
| `App` | 1,568,671 | 11,062,789 | 1,595,907 |
| a 24,000-byte chunk | 5,243,553 | 37,621,209 | 5,286,166 |

and a limit sized from the simulation is how `rake`'s first Sepolia create failed, out of gas
(`rake`'s `RUNBOOK.md` § 1e at `a5ab262`, its #308). So every create of steps 2 to 4 is read here
from the node and sent with **twice** that reading, because `rake`'s two Sepolia sends each used more
than the node's own estimate. A dry run is the same `forge script` without `--broadcast`: it writes
the transactions it would send, and `readings` asks the node to estimate each one as written.

```sh
FACTORY_SALT=$FACTORY_SALT forge script scripts/forge/Deploy.s.sol --rpc-url "$RPC" $SIGNER > "$LOGS/dry2.log" 2>&1 \
  || stop "Deploy.s.sol's dry run failed"
OWNER=$OWNER APP_VERSION=$APP_VERSION APP_SALT=$APP_SALT \
  forge script scripts/forge/DeployApp.s.sol --rpc-url "$RPC" $SIGNER > "$LOGS/dry3.log" 2>&1 || stop "DeployApp.s.sol's dry run failed"
readings broadcast/Deploy.s.sol/$CHAIN_ID/dry-run/run-latest.json > "$LOGS/gas2" || stop "the node would not estimate the factory"
readings broadcast/DeployApp.s.sol/$CHAIN_ID/dry-run/run-latest.json > "$LOGS/gas3" || stop "the node would not estimate App"
PROBE=0x61$(printf %04x 24001)80600a3d393df300$(node -e 'process.stdout.write(require("crypto").randomBytes(24000).toString("hex"))')
PROBE_GAS=$(cast estimate --rpc-url "$RPC" --from $WRITER --create $PROBE) || stop "the node would not estimate a chunk"
export G2=$(multiplier "$LOGS/gas2") G3=$(multiplier "$LOGS/gas3")
fits "$LOGS/gas2" $G2 && fits "$LOGS/gas3" $G3 || stop "twice the node's reading is not under half the block"
awk '{printf "E %d  B %d  E/B %.2f\n", $1, $2, $1 / $2}' "$LOGS/gas2" "$LOGS/gas3"
echo "chunk probe E $PROBE_GAS · multipliers $G2 $G3"
```

`PROBE` is `SSTORE2.write`'s creation code (`lib/solady/src/utils/SSTORE2.sol`) around 24,000 random
bytes, `MAX_CHUNK`'s default. The real chunks do not exist until step 4a builds the page, which needs
step 2's broadcast log, so 4a reads them again exactly and the probe only sizes the gate here.
`record:` each create's `E`, `B` and `E/B`, and the probe's `E`. **`E/B` is the reading of how this
chain prices a create against cancun**: about 7 on Sepolia and 1 on Base Sepolia on 2026-12-10. What
makes Sepolia price creation so is not established here; the figure is recorded per chain so that M05
can say whether any of its chains does the same, since a chain that also enforces EIP-7825's 16,777,216
per transaction could not take a 24,000-byte chunk at Sepolia's price at all. Sepolia itself does not
enforce it: M04's chunk writes there declared up to 75,297,076 and landed.

**The funding gate.** Those readings, and the chunks as three page chunks and one widget chunk at the
probe's price (§ Rehearsed on anvil's count, an overestimate since two are partial), at this run's
ceiling, **plus a quarter**:

```sh
export WRITER_GAS=$(awk -v c=$PROBE_GAS '{s += $1} END {printf "%d", s + 4 * c}' "$LOGS/gas2" "$LOGS/gas3")
enough "$(cast balance $WRITER --rpc-url "$RPC")" $WRITER_GAS || stop "WRITER cannot pay steps 2 to 4 with the margin"
enough "$(cast balance $CREATOR --rpc-url "$RPC")" $CREATOR_GAS || stop "CREATOR cannot pay even anvil's create"
echo "WRITER_GAS $WRITER_GAS"
```

`enough` is in `node`, not `[ -ge ]`: a balance in wei passes bash's 64-bit integers at about 9.2 ETH.

The margin is not equality on purpose: `state-collection`'s real launch came in 2.9% above its
rehearsal, which left 1.7% of headroom where its runbook implied 4.6%. A quarter covers that error
several times over and a gas price that moves between the gate and the send. It does not cover an L2's
L1 data fee, which is not gas: on an OP-stack chain read it on the day with `cast estimate` and add it.
The Creator key's line is a floor at anvil's figure: its `create` cannot be estimated until the
factory exists, so step 6 reads it from the node and gates on that. `record:` `WRITER_GAS` and both
balances.

**1i. The vault is read before it is asked.** Step 4 asks the Ops vault for a `batch`; what it answers
to is read here, from the chain. `nonce()` is the vault's own counter, not `cast nonce $OWNER`, which
is the account nonce and would put every digest off:

```sh
[ "$(cast codesize $OWNER --rpc-url "$RPC")" = 45 ] || stop "the Ops vault is not its 45-byte clone here"
cast call $OWNER 'getOwners()(address[])' --rpc-url "$RPC" | tee "$LOGS/owners"
VTHRESH=$(cast call $OWNER 'threshold()(uint16)' --rpc-url "$RPC")
VCOUNT=$(cast call $OWNER 'ownerCount()(uint16)' --rpc-url "$RPC")
[ "$VTHRESH" -ge 2 ] && [ "$VTHRESH" -le "$VCOUNT" ] || stop "threshold() $VTHRESH of $VCOUNT: not the vault step 4 expects"
[ "$(tr -cd , < "$LOGS/owners" | wc -c)" = $(( VCOUNT - 1 )) ] || stop "getOwners() does not list ownerCount() owners"
printf 'threshold %s of %s · delay %s s · nonce %s\n' $VTHRESH $VCOUNT \
  "$(cast call $OWNER 'delay()(uint32)' --rpc-url "$RPC")" "$(cast call $OWNER 'nonce()(uint32)' --rpc-url "$RPC")"
```

On 2026-12-10 both testnets answered four owners, `threshold()` 2, `delay()` 900, and `nonce()` 22
on Sepolia and 24 on Base Sepolia. `getOwners()` lists the owners in the vault's linked order, not
sorted. `record:` the owners, the threshold, the delay and the nonce; each signer of step 4 must be in
the list.

### Step 2 — the factory

```sh
FACTORY_SALT=$FACTORY_SALT forge script scripts/forge/Deploy.s.sol --rpc-url "$RPC" --broadcast --gas-estimate-multiplier $G2 $SIGNER \
  || stop "Deploy.s.sol failed"
settle
[ "$(cast code $FACTORY --rpc-url "$RPC")" != 0x ] || stop "nothing at the predicted FACTORY"
same "$(cast call $FACTORY 'implementation()(address)' --rpc-url "$RPC")" $IMPL || stop "implementation() is not the predicted IMPL"
[ "$(cast code $IMPL --rpc-url "$RPC")" != 0x ] || stop "the implementation has no code"
```

The script logs `DropFactory`, which must be the `FACTORY` 1f printed. The implementation is created
inside the factory's constructor, so it is not a transaction in the broadcast log and
`make addresses` cannot list it; the `cast call` above is how it is read. `record:` the transaction
hash and `gasUsed` from `cast receipt`, the limit sent from `cast tx <hash> gas`, which is at least
twice 1h's `E`, `FACTORY` and `IMPL`.

**A send the node refuses**, `-32003: gas limit too high` or any other, sends nothing and burns
nothing. Record the refusal, recompute the multiplier for 1.3 × `E` (`130` in place of `200` in
`multiplier`), and send once more; a second refusal is a stop. A limit under 1.3 × `E` is never sent.
Steps 3 and 4a are the same.

**A send forge calls discarded may have landed.** `Some transactions were discarded by the RPC node`
was printed by steps 2 and 4a on Base through publicnode, and every one of those transactions was on
chain; forge had only failed to read its receipt, and wrote none to the log. **Never `--resume`**,
which sends again. Read each hash from the log's `transactions[].hash`, its receipt and nonce from the
chain, and record from those. A `Deploy.s.sol` or `DeployApp.s.sol` log left without a receipt gives
the page's build no creation block, and 4a's build refuses it: put the chain's own
`cast rpc eth_getTransactionReceipt <hash>` in its `receipts` before 4a, and keep forge's timestamped
copy as it wrote it (§ Record, Base, step 2). Base's step 6 failed the same way inside `cast send`.
Ethereum's run, through a keyed Infura endpoint, wrote every receipt: send through a keyed endpoint.

### Step 3 — `App`

```sh
OWNER=$OWNER APP_VERSION=$APP_VERSION APP_SALT=$APP_SALT \
  forge script scripts/forge/DeployApp.s.sol --rpc-url "$RPC" --broadcast --gas-estimate-multiplier $G3 $SIGNER || stop "DeployApp.s.sol failed"
settle
same "$(cast call $APP 'owner()(address)' --rpc-url "$RPC")" $OWNER || stop "App's owner is not the Ops vault"
[ "$(cast call $APP 'version()(string)' --rpc-url "$RPC")" = "\"$APP_VERSION\"" ] || stop "App's version is not $APP_VERSION"
[ "$(cast call $APP 'locked()(bool)' --rpc-url "$RPC")" = false ] || stop "App is locked"
```

The logged `App` must be the `APP` 1f printed. `App` takes its owner as a constructor argument, so
the proxy being `msg.sender` is harmless; an `Ownable(msg.sender)` would leave `App` owned by the proxy,
a key nobody holds, and the owner read is what would catch it. `record:` the hash, `gasUsed`, the
limit sent, `APP`, and the three reads.

### Step 4 — the documents, in one proposal

Decision 41: the vault owns `App` from its constructor, and `App` has no appender, so the documents
arrive by pointer. Any funded key writes the chunks of both documents **outside `App`**; nothing `App`
serves moves, and a run that stops part-way costs only its gas. Then each signer checks the chunks
against their own build and gets the one call the vault signs: its `batch` over `setChunks(ptrs,
true)` and `setWidgetChunks(ptrs)`, whose calldata is a few addresses.

**4a. The build and the writes**, by `WRITER` or any funded key:

```sh
make dapp-nodev CHAIN_ID=$CHAIN_ID || stop "the bundle did not build"
grep -qi "${FEATURED_SALT#0x}" app/dist/index.html || stop "the page does not feature FEATURED_SALT's drop: § 0's block"
forge script scripts/forge/Chunks.s.sol --sig 'write()' --rpc-url "$RPC" $SIGNER > "$LOGS/dry4.log" 2>&1 || stop "Chunks.s.sol's dry run failed"
readings broadcast/Chunks.s.sol/$CHAIN_ID/dry-run/write-latest.json > "$LOGS/gas4" || stop "the node would not estimate the chunks"
export G4=$(multiplier "$LOGS/gas4")
fits "$LOGS/gas4" $G4 || stop "twice the node's reading is not under half the block"
enough "$(cast balance $WRITER --rpc-url "$RPC")" "$(awk '{s += $1} END {printf "%d", s}' "$LOGS/gas4")" || stop "WRITER cannot pay the chunks with the margin"
awk '{printf "E %d  B %d  E/B %.2f\n", $1, $2, $1 / $2}' "$LOGS/gas4"
make chunks-write CHAIN_ID=$CHAIN_ID RPC="$RPC" SEND_FLAGS="--gas-estimate-multiplier $G4 $SIGNER" | tee "$LOGS/write.log" || stop "chunks-write failed"
export POINTERS=$(awk '$1 ~ /^POINTERS=/ {sub(/^POINTERS=/, "", $1); print $1}' "$LOGS/write.log")
export WIDGET_POINTERS=$(awk '$1 ~ /^WIDGET_POINTERS=/ {sub(/^WIDGET_POINTERS=/, "", $1); print $1}' "$LOGS/write.log")
[ -n "$POINTERS" ] && [ -n "$WIDGET_POINTERS" ] || stop "chunks-write printed no pointers"
echo "POINTERS=$POINTERS WIDGET_POINTERS=$WIDGET_POINTERS"
```

The chunks are read again here rather than taken from 1h's probe, since these are the bytes that
will be sent; one multiplier serves them all, the largest any of them needs. A dry run under
`--sig 'write()'` writes `write-latest.json`, not `run-latest.json`. `record:` each chunk's
`E` and `B`, both lists, every write's hash, `gasUsed` and limit sent, and `sha256sum
app/dist/index.html app/dist/widget.js` from the bundle 4a built. Post the two lists where the signers will read them.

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

**4c. Propose, sign, execute.** One proposal to the vault: `to` the vault itself (`$OWNER`, since
`batch` is a self-call), `value` 0, `data` `$BATCH`, at the vault's live `nonce()`. The procedure is
`rake`'s `RUNBOOK.md` § 4a to 4c at `a5ab262` with its three proposals made one. The vault's behaviour
below is read from its source, the multisig.software implementation `0xD54cb652…19f4FB0` that the Ops
vault's 45 bytes point at on both testnets (`test/fixtures/bytecode/multisig/implementation.hex`,
codehash `0xca195fdf…be72f183` on Sepolia and Base Sepolia alike).

The digest, read from the vault at its live nonce, by whoever proposes and by every signer:

```sh
export VNONCE=$(cast call $OWNER 'nonce()(uint32)' --rpc-url "$RPC")
export DIGEST=$(cast call $OWNER 'getTransactionHash(address,uint256,bytes,uint32)(bytes32)' $OWNER 0 $BATCH $VNONCE --rpc-url "$RPC")
[ "$(cast call $OWNER 'queued(bytes32)(uint256)' $DIGEST --rpc-url "$RPC" | cut -d' ' -f1)" = 0 ] || stop "this digest is already queued"
cast decode-calldata 'batch(address[],uint256[],bytes[])' $BATCH
printf 'target %s\nvalue  0\nnonce  %s\ndigest %s\ndata keccak %s\n' $OWNER $VNONCE $DIGEST "$(cast keccak $BATCH)"
```

**Propose** in the multisig dapp with those four: target, value, data and nonce. **Each signer**,
before signing, checks the proposal the dapp shows against their own 4b and the block above, on their
own checkout: the target is the vault, not `App`; the value is 0; the data's `cast keccak` equals
their `$BATCH`'s; it decodes to two targets, both `$APP`, two zero values, and the two setter calls
their 4b printed, `setChunks` then `setWidgetChunks`; the nonce is the live `nonce()`; and the digest
equals `$DIGEST`. Any difference is a stop. `batch` is a vault self-call, which the organisation's
review rule marks high risk: confirm it outside the chat that asked for it. Then sign the digest,
unhashed, with the key that is an owner in 1i's list:

```text
SIG=$(cast wallet sign --no-hash --account <keystore> $DIGEST)
cast wallet verify --no-hash --address <signer> $DIGEST $SIG    # positional, not --signature
```

**Submit**, anyone, once `threshold()` signatures are in. `execute` recovers each 65-byte signature
and requires the signers in **strictly ascending address order** (`signer > prev`), so `SIGS` is the
signatures concatenated in the order of their signers' addresses: not the order they arrived in, and
not `getOwners()`'s. It consumes the nonce and **queues** the call at `block.timestamp + delay()`;
nothing reaches `App` yet:

```sh
[ $(( (${#SIGS} - 2) / 130 )) = "$(cast call $OWNER 'threshold()(uint16)' --rpc-url "$RPC")" ] || stop "SIGS is not threshold() signatures"
cast call $OWNER 'execute(address,uint256,bytes,bytes)' $OWNER 0 $BATCH $SIGS --from $WRITER --rpc-url "$RPC" >/dev/null \
  || stop "the vault refuses these signatures: InvalidSig is a wrong order, a wrong nonce or a signer who is not an owner"
export QH=$(cast send $OWNER 'execute(address,uint256,bytes,bytes)' $OWNER 0 $BATCH $SIGS --rpc-url "$RPC" $SENDER --json | jq -r .transactionHash)
settle
export ETA=$(cast call $OWNER 'queued(bytes32)(uint256)' $DIGEST --rpc-url "$RPC" | cut -d' ' -f1)
[ "$ETA" != 0 ] || stop "execute did not queue the digest"
echo "queued by $QH · eta $ETA · delay $(cast call $OWNER 'delay()(uint32)' --rpc-url "$RPC") s"
```

**Wait `delay()`, read and not typed**: 900 s on both testnets on 2026-12-10; an hour is the mainnet
figure, which `rake` once wrote here by mistake. After it, run 4b once more, so the chunks are still
the build and still on chain. Then **execute the queued call**, anyone, with the node's estimate plus
30% as its limit, read back off the sent transaction: a limit equal to the bare estimate lands too,
and nothing in the receipt says the margin was skipped (`rake`'s Base upload, 2026-11-26).

```sh
[ "$(cast block latest --field timestamp --rpc-url "$RPC")" -ge "$ETA" ] || stop "not ready until $ETA: wait, then run this block again"
EQ=$(cast estimate --rpc-url "$RPC" --from $WRITER $OWNER 'executeQueued(address,uint256,bytes,uint32)' $OWNER 0 $BATCH $VNONCE) \
  || stop "executeQueued would revert: NotReady, or a chunk is not on chain (CodelessChunk)"
export XH=$(cast send $OWNER 'executeQueued(address,uint256,bytes,uint32)' $OWNER 0 $BATCH $VNONCE \
  --gas-limit $(( EQ * 13 / 10 )) --rpc-url "$RPC" $SENDER --json | jq -r .transactionHash)
settle
[ "$(cast tx $XH gas --rpc-url "$RPC")" = $(( EQ * 13 / 10 )) ] || stop "the limit sent is not the estimate plus 30%"
[ "$(cast receipt $XH status --rpc-url "$RPC")" = true ] || stop "executeQueued reverted: it stays queued, and can be sent again with more gas"
[ "$(cast call $OWNER 'queued(bytes32)(uint256)' $DIGEST --rpc-url "$RPC" | cut -d' ' -f1)" = 0 ] || stop "the digest is still queued"
echo "executed by $XH"
```

`executeQueued` runs the batch from the queue and deletes the digest, and if either setter reverts the
whole call reverts and the digest stays queued: a chunk missing at execution is `CodelessChunk`, and
running out of gas is a retry with more. One proposal has no order to get wrong, unlike `rake`'s three.
`TimelockExecutor.forward()` skips the delay but needs every owner's signature, and nothing here is in
a hurry. `record:` `VNONCE`, `DIGEST`, the signers, `QH`, `ETA`, `XH`, its `gasUsed` and its limit.

**When the multisig app submits and executes**, as it did on both testnets in M04, neither block above
sends: read `QH` and `XH` off the vault's logs, check `queued(DIGEST)` named the digest above and
reads 0 after, and record the app's limit beside its `gasUsed`. The app sent `executeQueued` with 6%
and 7% over what it used, not this file's 30%; both landed. Then 4d, which is the check either way.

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

4d only reads, so a `sent no result` from the endpoint is no finding about `App`: read it again through
another. On Ethereum, Infura gave no result to one of `upload-verify`'s calls and publicnode answered
it (§ Record, Ethereum).

### Step 5 — explorer verification

The three contracts' source goes to Etherscan and to Sourcify on every chain (decision 43 for the
testnets, and door 3 of M04's plan); it is public from then on. `ETHERSCAN_API_KEY` is in the
environment, never committed, and forge 1.7.1-dev resolves 84532 to Basescan through the same
Etherscan v2 key. The procedure is `rake`'s `RUNBOOK.md` § Step 5 at `a5ab262`. Run each
`verify-contract` on its own: Etherscan's v2 API allows 3 calls a second per key and `--watch` spends
several, so back to back the third fails `Max calls per sec rate limit reached`, which is a throttle
and not a verification failure.

**Etherscan**, then the read-back from its own API, each name beside the one expected:

```text
forge verify-contract $FACTORY src/Drop.sol:DropFactory --chain $CHAIN_ID --etherscan-api-key "$ETHERSCAN_API_KEY" --watch
forge verify-contract $IMPL src/Drop.sol:Drop --chain $CHAIN_ID --etherscan-api-key "$ETHERSCAN_API_KEY" --watch
forge verify-contract $APP src/App.sol:App --chain $CHAIN_ID --etherscan-api-key "$ETHERSCAN_API_KEY" --watch \
  --constructor-args "$(cast abi-encode 'constructor(address,string)' $OWNER $APP_VERSION)"
```

```sh
for p in "$FACTORY DropFactory" "$IMPL Drop" "$APP App"; do
  set -- $p
  n=$(curl -s "https://api.etherscan.io/v2/api?chainid=$CHAIN_ID&module=contract&action=getsourcecode&address=$1&apikey=$ETHERSCAN_API_KEY" \
    | jq -r '.result[0].ContractName')
  printf '%s %s (expected %s)\n' $1 "$n" $2
  [ "$n" = $2 ] || stop "Etherscan names $1 '$n', not $2"
done
```

A contract already verified reports `is already verified. Skipping verification.` and exits 0, and
`getsourcecode` carries no timestamp, so a re-run cannot tell its own verification from an earlier
one: record which each was.

**Sourcify**, which is where wallets look to decode a call. **`ETHERSCAN_API_KEY` is unset for these
three**: while it is set, forge ignores `--verifier sourcify`, goes to Etherscan, reports `already
verified` and exits 0, so a Sourcify verification that never ran looks done (`rake` #207). The loop
after them is the gate, not the operator's eye: an address Sourcify does not hold answers `null`, which
reads like a blank line.

```text
env -u ETHERSCAN_API_KEY forge verify-contract $FACTORY src/Drop.sol:DropFactory --chain $CHAIN_ID --verifier sourcify --watch
env -u ETHERSCAN_API_KEY forge verify-contract $IMPL src/Drop.sol:Drop --chain $CHAIN_ID --verifier sourcify --watch
env -u ETHERSCAN_API_KEY forge verify-contract $APP src/App.sol:App --chain $CHAIN_ID --verifier sourcify --watch \
  --constructor-args "$(cast abi-encode 'constructor(address,string)' $OWNER $APP_VERSION)"
```

```sh
for a in $FACTORY $IMPL $APP; do
  m=$(curl -s "https://sourcify.dev/server/v2/contract/$CHAIN_ID/$a" | jq -r .match)
  printf '%s %s (expected exact_match)\n' $a "$m"
  [ "$m" = exact_match ] || stop "Sourcify holds $a as $m"
done
```

**The clones.** A drop is a 45-byte clone, and no verifier reports one as verified. What lets a wallet
name its calls is the function, error and event signatures on OpenChain, keyed by selector rather than
by chain, uploaded from the artifacts this deployment was built from, after the verifications and
before step 6:

```sh
cast upload-signature out/Drop.sol/Drop.json out/Drop.sol/DropFactory.json out/App.sol/App.json \
  | tee "$LOGS/signatures.log" | awk '{print $1}' | sort | uniq -c
```

A second upload of the same signatures prints `Duplicated:` for each and changes nothing, so the
second chain is all `Duplicated:`. `record:` the six `#code` URLs with the name each read back, which
of them this run submitted, the three `match` values, and the date with the `Imported:` and
`Duplicated:` counts.

### Step 6 — DNZN's `create`

**The asset is chosen before the address is funded.** Neither the asset nor the owner enters a drop's
address, so `$DNZN` exists on every chain before anyone has decided what it holds. A token sent there
before an ETH `create` is stranded, and so is ETH sent there before a token `create`: nothing is sent to
`$DNZN` until this step has created it, with the asset § 0 names for this chain.

**A `cast code` of `predict($DNZN_SALT)` on every chain before `create`**, so a drop is never created
over code (a collision burns the whole gas limit):

```sh
same "$(cast call $FACTORY 'predict(bytes32)(address)' $DNZN_SALT --rpc-url "$RPC")" $DNZN || stop "predict(DNZN_SALT) is not DNZN"
[ "$(cast code $DNZN --rpc-url "$RPC")" = 0x ] || stop "code at DNZN already: 1g"
same 0x$(printf %s ${DNZN_SALT#0x} | cut -c1-40) $CREATOR || stop "DNZN_SALT's top 20 bytes are not the Creator key"
export CREATOR_KEY="--account <keystore> --password-file <file>"   # the Creator key's keystore, and nothing else
same "$(cast wallet address $CREATOR_KEY)" $CREATOR || stop "CREATOR_KEY's keystore is not the Creator key"
CREATE_GAS=$(cast estimate --rpc-url "$RPC" --from $CREATOR $FACTORY 'create(string,address,address,uint32,bool,bytes32)' \
  "$DNZN_NAME" $DNZN_TOKEN $OWNER $DNZN_DEADLINE $DNZN_STRICT $DNZN_SALT) || stop "the node would not estimate create from CREATOR"
enough "$(cast balance $CREATOR --rpc-url "$RPC")" $CREATE_GAS || stop "CREATOR cannot pay create with the margin"
export CH=$(cast send $FACTORY 'create(string,address,address,uint32,bool,bytes32)' "$DNZN_NAME" $DNZN_TOKEN $OWNER $DNZN_DEADLINE $DNZN_STRICT $DNZN_SALT \
  --gas-limit $(( CREATE_GAS * 2 )) --rpc-url "$RPC" $CREATOR_KEY --from $CREATOR --json | jq -r .transactionHash)
case "$CH" in 0x?*) ;; *) stop "cast send gave no hash, which is not a revert: never send again; read DNZN's code and the factory's log for the create";; esac
settle
[ "$(cast receipt $CH status --rpc-url "$RPC")" = true ] || stop "create reverted"
same "$(cast tx $CH from --rpc-url "$RPC")" $CREATOR || stop "create was not sent by the Creator key: record it as what it is"
same "$(cast call $DNZN 'owner()(address)' --rpc-url "$RPC")" $OWNER || stop "DNZN's owner is not the Ops vault"
[ "$(cast call $DNZN 'version()(string)' --rpc-url "$RPC")" = '"v1.0"' ] || stop "DNZN's version is not v1.0"
cast call $DNZN 'snapshot(uint256,uint256)((address,address,string,uint32,bool,bool,uint256,uint256,uint256,uint256,(address,uint128,uint128,uint32)[]))' 0 0 --rpc-url "$RPC"
```

`create` is sent from the Creator key, through `$CREATOR_KEY` and not `$SENDER`: from any other account
it reverts `SaltDoesNotStartWith()` and burns its gas. **The sender is proved twice, and only by these
two lines**: `cast wallet address` reads the keystore that will sign before anything is sent, and
`cast tx`'s `from` reads the chain after, not the account the command line named; `rake`'s first
testnet `create` went out from the wrong account and was recorded as the Creator key's. The salt check
guards a hand-edited `DNZN_SALT`, and the estimate from `$CREATOR` the factory's state; neither reads
the signer. The estimate is this chain's and the limit twice it, as for every create in this file.
`record:` `CREATE_GAS`, the hash, `cast wallet address`'s reading, `cast tx`'s `from`, `gasUsed`, the
limit sent, and the three reads.

### Step 7 — stop

Done for this chain. Not done, on purpose: anything in § Not in this runbook, any write to DNZN's drop
(its table is M05's), and the next chain until this one's record is committed.

## Record

Filled by M04, one table per chain, from each step's `record:` lines.

### Sepolia (11155111)

Run A from a checkout of `2989446`, through `ethereum-sepolia-rpc.publicnode.com`, `WRITER`
`0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A`, `GAS_CEILING` 500,000,000 wei.

| step | record |
|:--|:--|
| 1a | commit `29894467ef393d7a018f3a5960bd6cb446e0f52e`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T05:49Z |
| 1f | `FACTORY` `0x00d767F0555d73105703afc65F3AC15eDfC570C0`, `IMPL` `0x0B63F03853535bF026407B74EC62B580CC35F5a1`, `APP` `0x00a39330a4bc65aB9C86267daA595af4c88e66af`, `PREDICTED` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` |
| 1h | factory `E` 14,165,927, `B` 2,101,571, `E/B` 6.74; `App` `E` 11,062,789, `B` 1,666,711, `E/B` 6.64; chunk probe `E` 37,621,366; multipliers 1349 and 1328 |
| 1h gate | `WRITER_GAS` 175,714,180; `WRITER` 0.199811204589110477 ETH, `CREATOR` 0.109978224683869652 ETH |
| 1i | owners `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`, `0x2BEC51ee68882054Ed8F343f97B90278e8D6A0E8`, `0x357836fFcB45307FA7ff2A574F505753c961902B`, `0xcB83dC24453f008e986e27f331935DF6120EB6C6`; `threshold()` 2 of 4, `delay()` 900, `nonce()` 22 |
| 2 | hash `0x2ef1281cfd4232bbad4ebb780b6864972b9a2b1ba79bc3cfb3baeafc3a4b2dc3`, block 12,313,807, from `WRITER`; `gasUsed` 13,942,285, limit sent 28,350,206 (2.00 × `E`); `FACTORY` 1,142 bytes, `implementation()` `IMPL`, `IMPL` with code. The block's first read after the send answered `0x` from a node behind the one that mined it, and stopped; read again a minute later, all three held |
| 3 | hash `0x1337e6bca1c985e36e03639583e99dc2bf8df57d186b93d3e92c63c44ff32303`, block 12,313,814, from `WRITER`; `gasUsed` 10,887,633, limit sent 22,133,935 (2.00 × `E`); `APP` `0x00a39330a4bc65aB9C86267daA595af4c88e66af`, its code equal to `forge inspect App deployedBytecode`; `owner()` the Ops vault, `version()` `"v1.0"`, `locked()` `false` |
| 4a | `make dapp-nodev`: page 196,474 bytes, 61,760 gzipped, `app/dist/index.html` sha256 `6f8a7b24828a7206f896444b5707e8180fe2f0126eae9073ebe6aa2915d0e021`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`. Chunks `E`/`B`: 37,620,882 / 5,243,060 (7.18), 37,621,354 / 5,243,528 (7.17), 21,660,003 / 3,028,977 (7.15), widget 15,825,952 / 2,219,755 (7.13); multiplier 1436 |
| 4a writes | `0xfabc0e509eca57ca49bc50ddcaf34c1f42201a7bc9539602f7ebc0f956941dc4` `gasUsed` 37,323,497, limit 75,290,355; `0x5b559632d18b0d98909eec7263004db4bbb9eb263075ed1bcd60c3c03ccdb48b` 37,323,965, 75,297,076; `0x99473fc2fc2130b6fbe3e190aac631f75e65825fed3271c1d91fe31190309d23` 21,488,294, 43,496,124; `0x99e2d0f01b1bcfb126b1b0f47e0e42deb523cc0f0063974f0b312d12bc077d66` 15,700,180, 31,875,696. Every limit is over EIP-7825's 16,777,216, which Sepolia did not enforce |
| 4a pointers | `POINTERS` `0x8AD7A1047D861d56b2942aFaF30E714361a2214e,0xbA3926167E3A07f1E8DeB7932Ee0486aa37b7926,0xB15571485265CCb9b62A7d77B167Be57b8164a9a`; `WIDGET_POINTERS` `0x28A4C814B3cB0594c1cf2573898249347e8E4144` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault; `BATCH` `cast keccak` as 4c printed |
| 4c submit | `VNONCE` 22, `DIGEST` `0xe158008f2c58836234d3ae8e7ee474f66c0a1c127b79a337f7e52134f1067070`; proposed and signed by two owners in the multisig app, which submitted it: `QH` `0xce9db10a865e19958f2d237cff0dfde84268474c87d06cd75f944d11515b6723`, block 12,313,891, from owner `0x357836fFcB45307FA7ff2A574F505753c961902B` through the app's contract `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, `gasUsed` 345,915. `queued(DIGEST)` reads `ETA` 1796970228 (2026-12-11T06:23:48Z) and `nonce()` 23, so what is queued is this digest's call. The signatures went through the app's contract and are not decoded here |
| 4c execute | `XH` `0x56aa142b07ad05ab86263f93fc6c1252d1a5f1c6fbab552e1ba00678c3f22c36`, block 12,313,964, sent by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` from the multisig app and not by this file's block: `gasUsed` 830,856 at a limit of 889,362, 7% over, where this file sends the estimate plus 30%. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `6f8a7b24828a7206f896444b5707e8180fe2f0126eae9073ebe6aa2915d0e021` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's |
| 5 Etherscan | submitted and `Pass - Verified` by this run, all three: [DropFactory](https://sepolia.etherscan.io/address/0x00d767f0555d73105703afc65f3ac15edfc570c0#code), [Drop](https://sepolia.etherscan.io/address/0x0b63f03853535bf026407b74ec62b580cc35f5a1#code), [App](https://sepolia.etherscan.io/address/0x00a39330a4bc65ab9c86267daa595af4c88e66af#code); `getsourcecode` names `DropFactory`, `Drop` and `App` |
| 5 Sourcify | submitted by this run, all three; `match` `exact_match` for each of `FACTORY`, `IMPL` and `APP` |
| 5 OpenChain | 2026-12-11: 0 `Imported:`, 86 `Duplicated:`; every signature was already there |
| 6 | `CREATE_GAS` 522,192 (anvil's was 119,473); `cast wallet address` of `dnzn-creator` equal to `CREATOR`; hash `0x23019491bcfb44a1b6f7723973b0ab9cb5e83de9ad2451fb268b5b8af33eda6a`, block 12,313,998; `cast tx`'s `from` `0x68e0741D8d693e14BF56914567eADdC130b186eE`; `gasUsed` 511,733, limit 1,044,384. `$DNZN` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` holds 45 bytes, `owner()` the Ops vault, `version()` `"v1.0"`, snapshot `"DNZN // TESTNET DROP"`, ETH, no deadline, not strict, empty |

### Base Sepolia (84532)

Run A from the same checkout of `2989446`, through `base-sepolia-rpc.publicnode.com`, `WRITER`
`0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A`, `GAS_CEILING` 100,000,000 wei. Sepolia's broadcast logs,
committed with its record, were moved out of the checkout first: 1a's clean-tree check refused them as
untracked files, so a second chain cannot run from the first chain's checkout as this file stands.

| step | record |
|:--|:--|
| 1a | commit `29894467ef393d7a018f3a5960bd6cb446e0f52e`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T06:34Z |
| 1f | the same four addresses as Sepolia's, M03's |
| 1h | factory `E` 2,011,683, `B` 2,101,571, `E/B` 0.96; `App` `E` 1,595,907, `B` 1,666,711, `E/B` 0.96; chunk probe `E` 5,286,070; multipliers 192 and 192 |
| 1h gate | `WRITER_GAS` 24,751,870; `WRITER` 0.02 ETH, `CREATOR` 0.019997217637999654 ETH |
| 1i | the same four owners; `threshold()` 2 of 4, `delay()` 900, `nonce()` 24 |
| 2 | hash `0x9fddef40a7e47a06d619cd75420a209a7e1084af43e5fadd21bf6d7685b114c8`, block 70,245,484, from `WRITER`; `gasUsed` 1,977,951, limit sent 4,035,018 (2.01 × `E`); `FACTORY` with code, `implementation()` `IMPL`, `IMPL` with code |
| 3 | hash `0xc4e36282567425c7613885ec1a7bec7b82ba4cdceb05040b3a91b450eb45c9d8`, block 70,246,669, from `WRITER`; `gasUsed` 1,568,671, limit sent 3,200,087 (2.01 × `E`); `APP`'s code equal to `forge inspect App deployedBytecode`; `owner()` the Ops vault, `version()` `"v1.0"`, `locked()` `false` |
| 4a | `make dapp-nodev`: page 196,472 bytes, 61,761 gzipped, `app/dist/index.html` sha256 `f528ca07179b877b8a64049ac2427d11b3e2a905d1b4321dae5bd3cce759b884`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`. Chunks `E`/`B`: 5,286,009 / 5,243,228 (1.01), 5,286,275 / 5,243,492 (1.01), 3,054,402 / 3,029,193 (1.01), widget 2,238,540 / 2,219,755 (1.01); multiplier 202. The first run stopped at `chunks-write` on a mistyped keystore password, after forge had written its unsent transactions to the broadcast log and before anything was sent; the second sent them |
| 4a writes | `0x962e3a8d9278e88d2b411506285bfd7a90bffbad531dada8c89b7b9a8a92e4a2` `gasUsed` 5,243,229, limit 10,591,322; `0x58a601a8068cf17c9ef81160d259011f050312de69b4fb0e36075f67e83b1726` 5,243,493, 10,591,855; `0x2ef34679d5a43a7c027474f1cd42a99288b935e31cb3c673709dbc96f024f1ef` 3,029,194, 6,118,971; `0xb58bf8775b3efcc9fb20562b94ad936ea35544d9f86bea1815de15254d78f120` 2,219,756, 4,483,907. `WRITER` holds 0.019884305926553742 ETH after steps 2 to 4a, L1 data fees included |
| 4a pointers | `POINTERS` `0x1023B0c3191F19a92a937f5A37A935E53efbc502,0xf0543Be66EcDA90F698e7Fb8290aEB25F6D4DE5C,0x8b1b7645DdcA929aff7Bc8fe79666EdE9CB1f4F0`; `WIDGET_POINTERS` `0x79A56143500Cf756Add1C85270282C190642818F` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault |
| 4c submit | `VNONCE` 24, `DIGEST` `0xa1aa3e722d6415e057fca5b1f35686058f091878882d80e6edd47431c13efad9`; proposed and signed by two owners in the multisig app, which submitted it directly to the vault: `QH` `0x15ae39f2e99a51e65bb75b911c43d88bee26a7b2acba2872315b795de712831f`, block 70,249,664, from owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`, `gasUsed` 72,101; its queue event names `DIGEST`, and `nonce()` read 25 |
| 4c execute | `XH` `0x74ef8c433c637676bc8cc4cdfb0cd466fa4f9cf7d35c29a9c85e223f3182a8be`, block 70,254,361, sent by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` from the multisig app: `gasUsed` 217,132 at a limit of 231,130, 6% over, where this file sends the estimate plus 30%. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `f528ca07179b877b8a64049ac2427d11b3e2a905d1b4321dae5bd3cce759b884` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's |
| 5 Etherscan | submitted and `Pass - Verified` by this run, all three, on Basescan: [DropFactory](https://sepolia.basescan.org/address/0x00d767f0555d73105703afc65f3ac15edfc570c0#code), [Drop](https://sepolia.basescan.org/address/0x0b63f03853535bf026407b74ec62b580cc35f5a1#code), [App](https://sepolia.basescan.org/address/0x00a39330a4bc65ab9c86267daa595af4c88e66af#code); `getsourcecode` names `DropFactory`, `Drop` and `App` |
| 5 Sourcify | `Drop` submitted by this run; `DropFactory` and `App` answered `is already verified`, verified before this run's submission reached them and not by it; `match` `exact_match` for each of the three |
| 5 OpenChain | 2026-12-11: 0 `Imported:`, 86 `Duplicated:` |
| 6 | `CREATE_GAS` 119,833; `cast wallet address` of `dnzn-creator` equal to `CREATOR`; hash `0x8c185a7b19014b5d0fcb62f3831da944ce4a3b6e7ef7871cc55faae03d385409`, block 70,255,881; `cast tx`'s `from` `0x68e0741D8d693e14BF56914567eADdC130b186eE`; `gasUsed` 117,731, limit 239,666. `$DNZN` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` holds 45 bytes, `owner()` the Ops vault, `version()` `"v1.0"`, snapshot `"DNZN // TESTNET DROP"`, ETH, no deadline, not strict, empty |

### Run B on Sepolia (11155111)

Run B from a detached checkout of `b146e8e`, through `ethereum-sepolia-rpc.publicnode.com`, `WRITER`
`0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`, `GAS_CEILING` 500,000,000 wei. It uploads #98, #101 and
#103 (#104). Its records are committed from a second worktree on the record branch, since a record
commit in the run's checkout would move `HEAD` off the commit its footer names.

| step | record |
|:--|:--|
| 1a | commit `b146e8e81f56494327a3bfaf51633af67e3d4244`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T16:49Z |
| 1f | the same four addresses as Run A's |
| 4a | `make dapp-nodev`: page 196,119 bytes, 61,553 gzipped, `app/dist/index.html` sha256 `293cce164bdf6907a101fa0d0464aa15b7f47f22d7faafe40cd9d052f28a1844`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`; footer `b146e8e`. Chunks `E`/`B`: 37,621,112 / 5,243,288 (7.18), 37,621,403 / 5,243,576 (7.17), 21,337,138 / 2,984,006 (7.15), widget 15,825,952 / 2,219,755 (7.13); multiplier 1436 |
| 4a writes | blocks 12,316,845 to 12,316,848: `0x4e77981f5410cde2056bf34818bbb852759ba35946ffe841a84f3a9b889ea990` `gasUsed` 37,323,725, limit 75,293,630; `0xf3c06263b68086d4245540760379ecd78698a251cfae87e168f79e51c2f25c62` 37,324,013, 75,297,765; `0x77f4b0fc599483bf28f884e123920a9a4786387a4dace22f8794294444ded974` 21,167,971, 42,850,340; `0x76e8946673467d904071677de682308b5a091d8db38b67df970343f3677716f7` 15,700,180, 31,875,696 |
| 4a pointers | `POINTERS` `0x188F7Fc7847BCeD091A7f78CA3c6F0988Ed1317e,0xCa0240314c91cBfCA301432FF56F45a360e2e4B0,0x90f3241b738394Fbf515C87A0FE77b687c4a8782`; `WIDGET_POINTERS` `0x012f9ed662c118e4062A0DFeb3CB390E27F7bF17` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault |
| 4c propose | `VNONCE` 23, `DIGEST` `0x6640d161fb427b11fa97d08b10a8af31a988a87a1bed92cd38f73f5e92b9eb0e`, `BATCH` `cast keccak` `0x4848c2672fbea1c1920c09b9b00b7447d915238095cfc81da6f74ba0b524e0d9`; proposed through the multisig app's API by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` after its own 4b, which carries that owner's signature, one of the two `threshold()` needs (proposal `ec58f085-41ca-4ea5-b5e6-cff485b2efb2`) |
| 4c submit | signed by a second owner and submitted from the multisig app: `QH` `0x0d6c928e16de2335a5008df91e4a222311318b6c287f4fe9a041db31e748b8e0`, block 12,317,727, from `0x357836fFcB45307FA7ff2A574F505753c961902B` through the app's contract `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, `gasUsed` 345,927. `queued(DIGEST)` read `ETA` 1797019980 and `nonce()` 24, so what was queued is this digest's call |
| 4c execute | `XH` `0xab46a1e1cbd23abdffe379055c9cf781324cd76b3d8a0d8dc9e48e43c5fb1a2c`, block 12,317,801, sent by `WRITER` with this file's block: `EQ` 153,681, limit sent 199,785 (`EQ` × 1.3), `gasUsed` 118,247. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `293cce164bdf6907a101fa0d0464aa15b7f47f22d7faafe40cd9d052f28a1844` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's; the inflated page's footer reads `b146e8e` |

### Run B on Base Sepolia (84532)

Run B from the same checkout of `b146e8e`, through `base-sepolia-rpc.publicnode.com`, the same
`WRITER`, `GAS_CEILING` 100,000,000 wei. Its first 4a stopped at `make dapp-nodev`: Sepolia's writes had
rewritten the tracked `broadcast/Chunks.s.sol/11155111/write-latest.json`, and `app/commit.mjs` refuses
a tree whose tracked files differ from `HEAD`. That file was already committed with Sepolia's record,
so it was restored in the checkout with `git checkout --` and 4a ran again; nothing had been sent.

| step | record |
|:--|:--|
| 1a | commit `b146e8e81f56494327a3bfaf51633af67e3d4244`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T16:52Z |
| 1f | the same four addresses as Run A's |
| 4a | `make dapp-nodev`: page 196,117 bytes, 61,549 gzipped, `app/dist/index.html` sha256 `a41dc02cc119afcbd8627da5b84e8778387cd6a051f84d28ee5bd6271646c760`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`; footer `b146e8e`. Chunks `E`/`B`: 5,285,985 / 5,243,204 (1.01), 5,286,166 / 5,243,384 (1.01), 3,007,974 / 2,983,130 (1.01), widget 2,238,540 / 2,219,755 (1.01); multiplier 202 |
| 4a writes | blocks 70,430,658 to 70,430,664: `0xbeb760399024a1c1e63745326eb07ddfbd46f101a0408b0746eca41b159cae4b` `gasUsed` 5,243,205, limit 10,591,274; `0xe3acdc01130877c6d318200da996de4aa3b452da9caa47affcfc7bbfcbb105fc` 5,243,385, 10,591,637; `0x92533b2450d132571cea2333590975fe50aa228635921f46c5182e387b65321a` 2,983,131, 6,025,924; `0x2eefb62741fa2c92a12e0ccec4fe7845ef0100dbdbad3ca0c7df563d9e4050e0` 2,219,756, 4,483,907 |
| 4a pointers | `POINTERS` `0x57442fc4312a59832Ddc7bfd4c257FF32e0FaA95,0x3503aD5A42F25d7bc8b86be2C5243F46bd635Fd8,0xf75E5816402B60e813c2f9B881e8Bc3B4c16a237`; `WIDGET_POINTERS` `0x64bC1B49473067A376B6cB2f7432Dd28222b5a10` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault |
| 4c propose | `VNONCE` 25, `DIGEST` `0x887df39682dd61e0ccab0d3a4403dbc82c4682fe10d1a898c550a8eadb7ad1ff`, `BATCH` `cast keccak` `0x730988ae916b94e778c0c12d26dc3e3a29c705256f1c9f554fe5017e9adf1ccf`; proposed through the multisig app's API by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` after its own 4b, which carries that owner's signature, one of the two `threshold()` needs (proposal `e5987318-62cd-400e-ace1-51d7e49f1ce1`) |
| 4c submit | signed by a second owner and submitted from the multisig app: `QH` `0xe2dc5752225960a96194afe9f21fc17e4654a5ef1c1128bd33f17db3664a86fc`, block 70,486,195, from `0xB01caEa8c6C47bbf4F4b4c5080Ca642043359C2E` through the app's contract `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, `gasUsed` 270,459. `queued(DIGEST)` read `ETA` 1797020007 and `nonce()` 26, so what was queued is this digest's call |
| 4c execute | `XH` `0xbbb62ea955361d87551017d0b787a26734f1488364b81857dbead96281c23a2b`, block 70,490,938, sent by `WRITER` with this file's block: `EQ` 103,645, limit sent 134,738 (`EQ` × 1.3), `gasUsed` 90,208. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `a41dc02cc119afcbd8627da5b84e8778387cd6a051f84d28ee5bd6271646c760` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's; the inflated page's footer reads `b146e8e` |

### Run B for #106 on Sepolia (11155111)

Run B from a detached checkout of `15f1569`, #106's merge commit, through
`ethereum-sepolia-rpc.publicnode.com`, `WRITER` `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`,
`GAS_CEILING` 500,000,000 wei. It uploads #106 (#108). `git diff --stat b146e8e 15f1569 -- src/` is
empty. Its first 4b stopped at `make dapp-nodev` on the tracked `write-latest.json` its own 4a had
rewritten; the file was copied out for this record, restored with `git checkout -- broadcast/`, and
4b ran again (step 1's 1a note, corrected in this record). Nothing had been proposed.

| step | record |
|:--|:--|
| 1a | commit `15f156978fde35faf85ddcb97434b07b2647ba33`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T22:12Z |
| 1f | the same four addresses as Run A's |
| 4a | `make dapp-nodev`: page 198,780 bytes, 62,372 gzipped, `app/dist/index.html` sha256 `bfc32188b5eff6b98382f3968623f980eabf5cfa7bad03c3e72bafe51cb0ddec`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`; footer `15f1569`. Chunks `E`/`B`: 37,621,185 / 5,243,360 (7.18), 37,621,439 / 5,243,612 (7.17), 22,613,809 / 3,161,198 (7.15), widget 15,825,952 / 2,219,755 (7.13); multiplier 1436 |
| 4a writes | blocks 12,318,345 to 12,318,349: `0xe2e7d77ddbe0981a542e05e31e466fe61ad450d39276bab789de23dbb74359ff` `gasUsed` 37,323,797, limit 75,294,663; `0xdf0258eb4451df4d2d3e385976119cdfa2b67af26ee8afe820c58516742c4a97` 37,324,049, 75,298,282; `0x69b739a4f225b5d8ba987286c68246a81728c0fa8c8c758b9cab97bf375c0dda` 22,434,589, 45,394,817; `0x858f8baee0cf05b14bbe5d80fb07f75a6c4b33f907c0d9b01662b2197001f20c` 15,700,180, 31,875,696 |
| 4a pointers | `POINTERS` `0xd6875A01614dD5e6A07481FB43700Bc94E33a34c,0xa7C6238Aa5C88f48881898D89ae5D05c4bAFF66b,0xd1aeD30c9B1CdF62E7bF4232f77a532083D700AA`; `WIDGET_POINTERS` `0x62ABFA5F2cA626DDEc815ddf88bA99CCfE4F68d1` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault |
| 4c propose | `VNONCE` 24, `DIGEST` `0xb4f57b0ec46334210ec70fa3f3060f8a4cb83e713c02ce3ea59a1826bc086319`, `BATCH` `cast keccak` `0xec05859fd90d16a7fadb98393b906f9982f105a5883469a5c35a5ced3385b0fa`; proposed through the multisig app's API by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` after its own 4b, which carries that owner's signature, one of the two `threshold()` needs (proposal `87ff5ef8-83db-46d7-b1e8-0b69a20f1486`) |
| 4c submit | signed by a second owner and submitted from the multisig app: `QH` `0x6beb25a45e861f3d04299130cd936ba1b2376cc66018635f084217831a8697c0`, block 12,318,529, from `0x357836fFcB45307FA7ff2A574F505753c961902B` through the app's contract `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, `gasUsed` 345,915. `queued(DIGEST)` read `ETA` 1797030456 and `nonce()` 25, so what was queued is this digest's call |
| 4c execute | `XH` `0x5ed75a799b7e8a78b51b885057582cf2d295118b78aafba49a8a74a2fd204252`, block 12,318,604, sent by `WRITER` with this file's block: `EQ` 153,669, limit sent 199,769 (`EQ` × 1.3), `gasUsed` 118,237. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `bfc32188b5eff6b98382f3968623f980eabf5cfa7bad03c3e72bafe51cb0ddec` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's; the inflated page's footer reads `15f1569` |
| from the page | through `drop.dnzn.dev/`, footer `15f1569`, a two-row `add` of Ξ0.0001 each on the owner's drop `0x1f2f6545566d74F1e6F21288F80608541C1d4ED9`: `0x196f2731bfa8d33fe040d1ffbc13a5399e11eb9f4e1555df26fb0a626f314cfb`, block 12,318,616, declared 802,340 (the endpoint's estimate plus a tenth), `gasUsed` 715,704 |

### Run B for #106 on Base Sepolia (84532)

Run B from the same checkout of `15f1569`, through `base-sepolia-rpc.publicnode.com`, the same
`WRITER`, `GAS_CEILING` 100,000,000 wei, with the tracked file restored after 4a's writes as the
corrected 1a note says.

| step | record |
|:--|:--|
| 1a | commit `15f156978fde35faf85ddcb97434b07b2647ba33`, node v24.12.0, forge 1.7.1-dev; 2026-12-11T22:14Z |
| 1f | the same four addresses as Run A's |
| 4a | `make dapp-nodev`: page 198,778 bytes, 62,369 gzipped, `app/dist/index.html` sha256 `e7e6d9c156b4ea09ab5b10c26ab95c8c695a8d38bd0a0c4d3acda2c534f8c101`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`; footer `15f1569`. Chunks `E`/`B`: 5,286,118 / 5,243,336 (1.01), 5,286,263 / 5,243,480 (1.01), 3,186,705 / 3,160,454 (1.01), widget 2,238,540 / 2,219,755 (1.01); multiplier 202 |
| 4a writes | blocks 70,527,201 to 70,527,207: `0xfdf8160d4c9b3edc78c31e965ef655ef3f793927cc1a67e3d02492899b3284c6` `gasUsed` 5,243,337, limit 10,591,540; `0x0d7ca02eb49a9aae1c60daeb4729f0a09a566f56ba9b3eb375bc52e931161097` 5,243,481, 10,591,831; `0x3cb1e556dd5581dd5d04f5229483f5f484a7252dc379c02850474065fb00e886` 3,160,455, 6,384,119; `0xa6f61513fddb249e047549a7f8efe103abecf1640c948f46ddb3b7ac9ea46be3` 2,219,756, 4,483,907 |
| 4a pointers | `POINTERS` `0xAEa22A67e7232f7cAb5F71c20e45d08b3F88C4Eb,0xfC6afEBbAa959Bc4c02baE8e9038f81182C9C835,0xC35078ECab850FC2E14fe8935A177A4B39c277ba`; `WIDGET_POINTERS` `0x24Bb503702227B614ac4d36369FE6eA0661C9a86` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault |
| 4c propose | `VNONCE` 26, `DIGEST` `0x99de6ef61aa8eb592ad95cd09dfca0b8bcf52ff9582881083a30c22ff52d2462`, `BATCH` `cast keccak` `0x3664747c09267ad526a58f6850538f62c75da15ef5054f0c40e1382a426954f1`; proposed through the multisig app's API by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` after its own 4b, which carries that owner's signature, one of the two `threshold()` needs (proposal `5f21c248-ffec-4b7f-9aa5-1aba1d3ea536`) |
| 4c submit | signed by a second owner and submitted from the multisig app: `QH` `0x149e2b12b13968247eeb6de805e4c554db3f8f8641a3a312052bab60b1aa2020`, block 70,538,289, from `0xB42F812A44c22cc6b861478900401ee759EbEAD6` through the app's contract `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, `gasUsed` 270,610. `queued(DIGEST)` read `ETA` 1797030426 and `nonce()` 27, so what was queued is this digest's call |
| 4c execute | `XH` `0x8957ed382ac430940a230fbf537da89476773141ac13fd751ece34a3bb3ffc6f`, block 70,542,900, sent by `WRITER` with this file's block: `EQ` 103,645, limit sent 134,738 (`EQ` × 1.3), `gasUsed` 90,208. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `e7e6d9c156b4ea09ab5b10c26ab95c8c695a8d38bd0a0c4d3acda2c534f8c101` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's; the inflated page's footer reads `15f1569` |

### Base (8453)

M05's first mainnet (decision 56). Run A from a checkout of `bee995e`, whose `src/` is `09a654c`'s,
through `base-rpc.publicnode.com`, `WRITER` `0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A`,
`GAS_CEILING` 100,000,000 wei. Doors 1 to 3 have their go line (M05 § One-way doors, 2026-12-12).

| step | record |
|:--|:--|
| 1a | commit `bee995e012ad0e611c9f6a3d5e2e085d545cff38`, node v24.12.0, forge 1.7.1-dev; 2026-12-12T23:55Z |
| 1f | the same four addresses as the testnets', M03's: `FACTORY` `0x00d767F0555d73105703afc65F3AC15eDfC570C0`, `IMPL` `0x0B63F03853535bF026407B74EC62B580CC35F5a1`, `APP` `0x00a39330a4bc65aB9C86267daA595af4c88e66af`, `PREDICTED` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` |
| 1h | factory `E` 2,011,683, `B` 2,101,571, `E/B` 0.96; `App` `E` 1,595,907, `B` 1,666,711, `E/B` 0.96; chunk probe `E` 5,286,082; multipliers 192 and 192 |
| 1h gate | `WRITER_GAS` 24,751,918; `WRITER` 0.01 ETH, `CREATOR` 0.000997213277170838 ETH |
| 1i | the same four owners; `threshold()` 2 of 4, `delay()` 3600, `nonce()` 6 |
| 2 | hash `0xb874897c640fc1da619b1768619a4204f355f38e2754fbbb094bdba59eced150`, block 69,647,449, from `WRITER`; `gasUsed` 1,977,951, limit sent 4,035,018 (2.01 × `E`), L1 fee 25,408,052,557 wei; `FACTORY` 1,142 bytes, `implementation()` `IMPL`, `IMPL` with code. Forge printed `Some transactions were discarded by the RPC node` and wrote no receipt to `run-latest.json`, though the transaction had landed: the hash is read from the log's `transactions[0].hash` and the receipt from the chain. `--resume`, which the warning suggests, would have sent the create again. 4a's build then refused the log, a creation with no receipt having no block; the chain's own `eth_getTransactionReceipt` was put in its `receipts`, so `DROPFACTORY_BLOCK` is 69,647,449 (`0x426bc59`), and forge's `run-1797119865146.json` is kept as it wrote it |
| 3 | hash `0xf579c7c74bc11105a43bdbaec9298bcedc103e9acc72b3b27590e526c3d39b2c`, block 69,648,315, from `WRITER`; `gasUsed` 1,568,671, limit sent 3,200,087 (2.01 × `E`), L1 fee 25,211,413,597 wei; `APP`'s code equal to `forge inspect App deployedBytecode`; `owner()` the Ops vault, `version()` `"v1.0"`, `locked()` `false` |
| 4a | `make dapp-nodev`: page 198,777 bytes, 62,370 gzipped, `app/dist/index.html` sha256 `5bf834ab7fbe9f4c65d07c8605acc93745725368a357b0908e8b484e55e47789`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`. Chunks `E`/`B`: 5,286,287 / 5,243,504 (1.01), 5,286,263 / 5,243,480 (1.01), 3,186,923 / 3,160,670 (1.01), widget 2,238,540 / 2,219,755 (1.01); multiplier 202. The first run stopped at the build on step 2's missing receipt, before anything was sent |
| 4a writes | `0x53ca6d33528481d671d127930fbcd32c7cc73f82eca0698555b6872f90189ab0` block 69,649,402, `gasUsed` 5,243,505, limit 10,591,880; `0x7cb59d333aed50c157e6e989fe8f86d30bbea6d71c91f277c6450a5675eb1fee` 69,649,405, 5,243,481, 10,591,831; `0xf0780d7846f6e4cca86b2b35ef1e5caf40b37fb1f0aefe10623d24998d75fe69` 69,649,407, 3,160,671, 6,384,555; `0x9cc9ec82f30e1b3a20296e1ef86c30c0359f8d8c14d17b06fbefc9be04c41bdf` 69,649,414, 2,219,756, 4,483,907; all from `WRITER` at nonces 2 to 5, status success, read from the chain. Forge again printed `discarded by the RPC node`, three times, and a 403 from publicnode for an archive read, and wrote one receipt of four to `write-latest.json`, which is kept as it wrote it. `WRITER` holds 0.009885469473485480 ETH after steps 2 to 4a, L1 data fees included |
| 4a pointers | `POINTERS` `0x1023B0c3191F19a92a937f5A37A935E53efbc502,0xf0543Be66EcDA90F698e7Fb8290aEB25F6D4DE5C,0x8b1b7645DdcA929aff7Bc8fe79666EdE9CB1f4F0`; `WIDGET_POINTERS` `0x79A56143500Cf756Add1C85270282C190642818F`, holding 24,001, 24,001, 14,371 and 10,018 bytes. They are Base Sepolia's four addresses: each is a plain `CREATE` from `WRITER`, at the same nonces there |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault. `VNONCE` 6, `DIGEST` `0x3bd043f9cb0fd41e484cd76d11f73006d119e5f9e9f4606135d9860a1130cbc5`, `BATCH` keccak `0x22b39563695eff49a2d00036fd1a2713da9c891ec9995a8ab53f1c10912c2791` |
| 4c submit | proposed and signed by two owners, Denizen's `0x357836fFcB45307FA7ff2A574F505753c961902B` and Elanik's `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d`, in the multisig app, which submitted it directly to the vault: `QH` `0x8683b3ba7b9334b90d097454f0bcb923998baa9494a449efb5afb3bdcc72ccaa`, block 69,652,159, from `0x3578…902B`, `gasUsed` 76,190; its queue event names `DIGEST`, `queued(DIGEST)` reads `ETA` 1797124407 (2026-12-13T01:13:27Z), and `nonce()` 7 |
| 4c execute | `XH` `0x6d89ea22b90edbd565da3f422be803b1dcb21c7fc9d0576b55f68a4e992c1a58`, block 69,670,440, sent by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` from the multisig app: `gasUsed` 217,132 at a limit of 300,469. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify`: `App` serves this page and this widget. `chain-doc`: `inflated sha256` `5bf834ab7fbe9f4c65d07c8605acc93745725368a357b0908e8b484e55e47789` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's. Run A on Base is complete; its broadcast logs are committed with this row |
| 5 Etherscan | submitted and `Pass - Verified` by this run, all three, on Basescan: [DropFactory](https://basescan.org/address/0x00d767f0555d73105703afc65f3ac15edfc570c0#code), [Drop](https://basescan.org/address/0x0b63f03853535bf026407b74ec62b580cc35f5a1#code), [App](https://basescan.org/address/0x00a39330a4bc65ab9c86267daa595af4c88e66af#code); `getsourcecode` names `DropFactory`, `Drop` and `App`. Run while 4c's queue waited out `delay()` |
| 5 Sourcify | `Drop` and `App` submitted by this run; `DropFactory` answered `is already verified`, verified before this run's submission reached it and not by it; `match` `exact_match` for each of the three |
| 5 OpenChain | 2026-12-13: 0 `Imported:`, 86 `Duplicated:` |
| 6 | `CREATE_GAS` 119,833; `cast wallet address` of `dnzn-creator` equal to `CREATOR`; hash `0x2c1f99b5fed96a83762062f47e0e5234c22f8a89649301dd50bccbea9e6314bd`, block 69,654,057; `cast tx`'s `from` `0x68e0741D8d693e14BF56914567eADdC130b186eE`; status success, `gasUsed` 117,731, limit 239,666, L1 fee 805,546,420 wei. `cast send --json` sent it, then failed reading the receipt on publicnode's 403 for an archive request, so `CH` was empty and the block's status line stopped; the hash was read from the factory's log and the block's remaining reads run by hand. `$DNZN` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` holds 45 bytes, `owner()` the Ops vault, `version()` `"v1.0"`, snapshot `"DNZN // DROP EXAMPLE"`, ETH, no deadline, not strict, empty. Sent before 4c's execute, which it does not depend on |

### Ethereum (1)

M05's second mainnet (decision 56). Run A from the same checkout of `bee995e`, through Infura (the
key in `../shared/.envrc.local`'s `ETH_RPC_URL`, not written here), `WRITER`
`0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A`, `GAS_CEILING` 1,000,000,000 wei. Infura replaces
publicnode, which dropped a receipt after three of Base's sends.

| step | record |
|:--|:--|
| 1a | commit `bee995e012ad0e611c9f6a3d5e2e085d545cff38`, node v24.12.0, forge 1.7.1-dev; 2026-12-13T01:27Z |
| 1f | the same four addresses as Base's |
| 1h | factory `E` 2,011,683, `B` 2,101,571, `E/B` 0.96; `App` `E` 1,595,907, `B` 1,666,711, `E/B` 0.96; chunk probe `E` 5,286,263; multipliers 192 and 192 |
| 1h gate | `WRITER_GAS` 24,752,642; `WRITER` 0.082434735264680517 ETH, `CREATOR` 0.009941262417886493 ETH |
| 1i | the same four owners; `threshold()` 2 of 4, `delay()` 3600, `nonce()` 6 |
| 2 | hash `0xee816e00ff95c94945fe45b258ddf96e9c9a0dcfb08f0c0e6fbb1acec6533242`, block 26,618,089, from `WRITER`; `gasUsed` 1,977,951, limit sent 4,035,018 (2.01 × `E`), at 69,916,412 wei; `FACTORY` 1,142 bytes, `implementation()` `IMPL`, `IMPL` with code. Forge wrote its receipt |
| 3 | hash `0x63e6b0ccec37e4a3aa051f8b3b2f266d9e11cbb2ac9fd2d0f77c7897ba527f84`, block 26,618,106, from `WRITER`; `gasUsed` 1,568,671, limit sent 3,200,087 (2.01 × `E`), at 65,140,354 wei; `APP`'s code equal to `forge inspect App deployedBytecode`; `owner()` the Ops vault, `version()` `"v1.0"`, `locked()` `false` |
| 4a | `make dapp-nodev`: page 198,774 bytes, 62,373 gzipped, `app/dist/index.html` sha256 `792d1ac7623728aec80dd343124b420094bb26155b8a698927c21664b6265150`; widget 10,017 bytes, sha256 `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`. Chunks `E`/`B`: 5,285,828 / 5,243,048 (1.01), 5,286,299 / 5,243,516 (1.01), 3,187,588 / 3,161,330 (1.01), widget 2,238,540 / 2,219,755 (1.01); multiplier 202 |
| 4a writes | `0x8bd7f060560420008cb1348bacdc7cd35a7bb907de0cb0841983861e508bd219` block 26,618,137, `gasUsed` 5,243,049, limit 10,590,958; `0x3e40580b03707d837a703d840b93d3b32f57f99c6f9d505baeba1121810d8460` 26,618,138, 5,243,517, 10,591,904; `0x26654c2c5ef1ad70698ecb9d628c491e89fc992ae13ac9baf0cde2ed4da58fd9` 26,618,139, 3,161,331, 6,385,888; `0xa97b1aeb95ee9c10c083e036992f1fb745cb0cc91b2861688fd828da8d156198` 26,618,140, 2,219,756, 4,483,907; all from `WRITER` at nonces 16 to 19, status success, forge's four receipts written. `WRITER` holds 0.081229075938569601 ETH after steps 2 to 4a |
| 4a pointers | `POINTERS` `0x9bDFf47BC64ADc9d7475230981f4ba2f99d46B33,0x88b6B3b6C834f76664421C2199822CD77eac86Af,0x9E2f79DEAdCce03ffFC22de2ea784Eb0657cbc38`; `WIDGET_POINTERS` `0xc1c13131eDc8808014affF417bEB1DB64e11567b` |
| 4b | `make upload-calldata`: the chunks read back as this build's, byte for byte, and both setters accepted in a simulation from the vault. `VNONCE` 6, `DIGEST` `0x6cd5886d530e17709dbcc7492444b25ad65a7daedd79b80e23c6d0e2ccb1c3a8`, `BATCH` keccak `0x78283ba8bc48b40298d0aa8358fd48faddeeb1ef51353285edb8072268651881` |
| 4c submit | proposed and signed by two owners in the multisig app, which submitted it directly to the vault: `QH` `0xe4698035df527e647ab7e0e7d3bc79efab1506af2814a6643a82b693959a9bc8`, block 26,618,214, from `0x357836fFcB45307FA7ff2A574F505753c961902B`, `gasUsed` 76,178; its queue event names `DIGEST`, `queued(DIGEST)` reads `ETA` 1797130967 (2026-12-13T03:02:47Z), and `nonce()` 7 |
| 4c execute | `XH` `0xf6fdd3f6d20fd8ceaf510cb79e4e710a7bd6f4fc6c8d50fa8463fba3a9254d39`, block 26,618,519, sent by owner `0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d` from the multisig app: `gasUsed` 217,132 at a limit of 300,469. `queued(DIGEST)` reads 0 |
| 4d | `upload-verify` through Infura stopped: the chunks read back equal to the build, then one `eth_call` came back with no result. Run again through `ethereum-rpc.publicnode.com`, reads only, with § 0's `FEATURED_SALT`: `App` serves this page and this widget. `chain-doc` through the same: `inflated sha256` `792d1ac7623728aec80dd343124b420094bb26155b8a698927c21664b6265150` and `widget sha256` `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e`, each equal to the build's. Run A on Ethereum is complete; its broadcast logs are committed with this row |
| 5 Etherscan | submitted and `Pass - Verified` by this run, all three: [DropFactory](https://etherscan.io/address/0x00d767f0555d73105703afc65f3ac15edfc570c0#code), [Drop](https://etherscan.io/address/0x0b63f03853535bf026407b74ec62b580cc35f5a1#code), [App](https://etherscan.io/address/0x00a39330a4bc65ab9c86267daa595af4c88e66af#code); `getsourcecode` names `DropFactory`, `Drop` and `App`. Run while 4c's queue waited out `delay()` |
| 5 Sourcify | `Drop` submitted by this run; `DropFactory` and `App` answered `is already verified`, verified before this run's submission reached them and not by it; `match` `exact_match` for each of the three |
| 5 OpenChain | 2026-12-13: 0 `Imported:`, 86 `Duplicated:` |
| 6 | `CREATE_GAS` 119,833; `cast wallet address` of `dnzn-creator` equal to `CREATOR`; hash `0x85b3c04f77b0d887b75f4e43badf3d7de1920289d59f9706f70adfdb0dda9c42`, block 26,618,319; `cast tx`'s `from` `0x68e0741D8d693e14BF56914567eADdC130b186eE`; status success, `gasUsed` 117,731, limit 239,666, at 47,717,482 wei. A first attempt 41 s earlier stopped before sending: the Creator key's nonce moved once. `$DNZN` `0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3` holds 45 bytes, `owner()` the Ops vault, `version()` `"v1.0"`, snapshot `"DNZN // DROP EXAMPLE"`, ETH, no deadline, not strict, empty. Sent before 4c's execute |

### Run B at `eae3690`, four chains

The footer's ERC-8244 link, Ethereum and Base in `DEPLOYED`, and no nested link in a list row
(`eae3690`). From one checkout of `eae3690`, through Infura on all four chains, `WRITER`
`0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A`.

| chain | step | record |
|:--|:--|:--|
| all four | 1a, 1b, 1f | commit `eae369086ddebe6c9dd8e9a3469dc788d0edb3c8`, node v24.12.0, forge 1.7.1-dev; the same `FACTORY` and `APP`, each with code. `WRITER` 0.199808318631276223 ETH on Sepolia, 0.019884305926553742 on Base Sepolia, 0.009885469473485480 on Base, 0.081229075938569601 on Ethereum; vault `nonce()` 26, 27, 7 and 7 |
| Sepolia | 4a | page sha256 `a9af3050…05a0cd`, widget `9bac61bd…0806e5e`; four writes, nonces 32–35, blocks 12,326,606–611, each status 1. `POINTERS` `0x9a190C32D1C52feE7343589ec097d0aA13bcB4c0,0xD6DC120dB64ee06d4cd035c3C86c7E823816F9a2,0x03dbe8CeFD4b10Dc31d4b2DE3393A574caa510c9`, `WIDGET_POINTERS` `0xf3c3bCB24eC7DC2487FE3a785676afcFA3D7545A` |
| Base Sepolia | 4a | page sha256 `5525a127…f355a3`, widget the same; nonces 6–9, blocks 71,061,247–299, each status 1. `POINTERS` `0x84B9eEbCBaBE19aAcd822544E85020c42A72d1C4,0xf057D029f656D806891ceB910722DB055445EB4B,0x4Eb09D439cd68255e737D6E4a9501eC5A661Db99`, `WIDGET_POINTERS` `0x785104Bc8FB4dB4D0EDA537889F7E90F98f72e51` |
| Base | 4a | page sha256 `8fe02dc6…98107d`, widget the same; nonces 6–9, blocks 69,719,004–030, each status 1. The same four pointers as Base Sepolia's: one `WRITER` nonce on both |
| Ethereum | 4a | page sha256 `ed69782b…ce980e8`, widget the same; nonces 20–23, blocks 26,618,795–798, each status 1. `POINTERS` `0x29aDDB0773CBBb5C32032304bD17Bc98089eeb81,0x82D27aDF4315e7Ebb523118516d7B30C1A181D4A,0x99ec8eF5388671E3FbE01888719991EFaEE55571`, `WIDGET_POINTERS` `0xaBc9EF726B49a1f174928b9A568cc89826A5B5D5` |
| all four | 4b | `upload-calldata` accepted every pointer against the build and simulated both setters from the vault. Digests: Sepolia nonce 26 `0x018b6c64bf130d33514ce10737677799613a433a656771f08f658227e746eb91`; Base Sepolia nonce 27 `0x2af671b14abbb5e8d87058f3de5f8f1b5b02a1def17831560a05cc910d6e019e`; Base nonce 7 `0x02f082a6a96d59e5eab629aa6c92a0e2ec62f345aa2320888e9ae4e14e9e6b9b`; Ethereum nonce 7 `0xc2fb5f99ce119193fce29a87a8118152ab33b1514290c7358bd38947ac8824fe` |
| all four | 4b, again | Infura dropped `upload-calldata`'s reads on Base and Ethereum ("sent no result"); through `mainnet.base.org` and publicnode it passed, the same digests |
| Sepolia | 4c | submitted `0x411e29d2ac0ee1ffd2d1386645268e12b03ce2bc49025ef8df09b62939740ef2`, block 12,326,723; executed `0xb84417c0ffd3234ea634bc74bee2477535dd60ac5ddc2bfe676abf0095c9f71f`, block 12,326,798, by Elanik |
| Sepolia | 4d | `upload-verify` equal; `html()` inflated sha256 `a9af3050c502a33244f0f1c8d14fb54b44b809f1dc79f26c7c287b347d05a0cd`, the build's; widget 200, 10,017 bytes, `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` |
| Base Sepolia | 4c | submitted `0x9135f8a39ffeb7a6247b25b15f57a0bda3979fabe4a7870dadda67d4b8f3d272`, block 71,068,015; executed `0x052081ebb297dcd030427a363b7328327a6d3713765ff368496cb7fa457f8039`, block 71,072,710, by Elanik |
| Base Sepolia | 4d | `upload-verify` equal; `html()` inflated sha256 `5525a12751af064293ade55077a50328913c30e35542609a0de633f9baf355a3`, the build's; the widget as Sepolia's |
| Base | 4c | submitted `0xc8af22429b4d34533d4ec1d691de6b6881aafa7203f8360f7818bd5a47867933`, block 69,725,549; executed `0xecff42f0856fb15f1d871647d1d4793750bc1e087d2b4e5ea1a89219b1e40f12`, block 69,743,683, by Elanik |
| Base | 4d | through `mainnet.base.org`: `upload-verify` equal; `html()` inflated sha256 `8fe02dc624f9194caef53ecd6ce92eadda1675b461d20343765e0868bf98107d`, the build's; the widget as Sepolia's |
| Ethereum | 4c | submitted `0x3bd0b5e8a3f97d1ed726e18cb68dedefbc615f514cc620428a646e67f16a3bbb`, block 26,618,889; executed `0xa0504840c2fd7de1c91a8fe0766c2ac1c93ffce2df7c8805269d340508cac5a9`, block 26,619,192, by Elanik |
| Ethereum | 4d | through publicnode: `upload-verify` equal; `html()` inflated sha256 `ed69782b500f7c5e47efddd25dc7d63e7170157f1ef94ef79fa40527fce980e8`, the build's; the widget as Sepolia's |

### Run B at `5c58f18`, four chains

The connect button's name and Rake's name gate (`5c58f18`), found on Ethereum while `eae3690`'s
proposals waited. A second clean checkout, the same `WRITER` and endpoints.

| chain | step | record |
|:--|:--|:--|
| all four | 1a, 1b, 1f | commit `5c58f18dbe27c6e7ccaf926daef4842748e1a10b`, node v24.12.0, forge 1.7.1-dev; the same `FACTORY` and `APP`, each with code. `WRITER` 0.199805775057690154 ETH on Sepolia, 0.019788982317327624 on Base Sepolia, 0.009789876331190250 on Base, 0.080288835593111546 on Ethereum; vault `nonce()` 27, 28, 8 and 8, the first round's proposals queued |
| Base | 4a | page sha256 `92676858…a582455b`, widget `9bac61bd…0806e5e`; nonces 10–13, blocks 69,746,566–595, each status 1. `POINTERS` `0xaE7cba988566403957233147D89A27B2c11D12bf,0xD961f3B2351d7E52C50a4Cd3ca75f14901ba6Aa7,0x456dEEAE443EdFEb52A17bAC69D0C2cA3eA0B2B3`, `WIDGET_POINTERS` `0x419e125c4032294BFecdBcC576D1e60a50651Bf0` |
| Ethereum | 4a | page sha256 `4e4728fa…d721bae9`, widget the same; nonces 24–27, blocks 26,619,243–246, each status 1. `POINTERS` `0xa1bae5bE19c53FA4bbD9cbA221f8dd730965b777,0x89e96840cBf0842efAA1FB640C40606aA35BA79C,0x43C3B007a5c90d30e470eFc16E5B12AC1e2ef6fc`, `WIDGET_POINTERS` `0xA8c68f8a8D87807315Eaba15cfd112f07f011278` |
| Base, Ethereum | 4b | through `mainnet.base.org` and publicnode, `upload-calldata` accepted every pointer and simulated both setters. Digests at nonce 8: Base `0x471f9864f6db9e659062cbc0fb9f7c8ffbe053098283e8497507f134bfee453e`, Ethereum `0x9883c95a3b29c25db321ae4330cdb74b96a2f4b043cc7e182e87cca1fb8dd595` |
| Sepolia | 4a | page sha256 `40d5ad05…dd5c7deb`, widget `9bac61bd…0806e5e`; nonces 36–39, blocks 12,327,126–130, each status 1. `POINTERS` `0x43505a9C425edA2130842128AeE1C0CeACb7EAd0,0x76947Bf060300b4A5D92409c1Db9e70650111334,0xfbbeB90923E84B1a3098C40B4bC4af60DeA3934A`, `WIDGET_POINTERS` `0x70Ed5951Ca9f9dD605daC654f3f47094D5F624CD` |
| Base Sepolia | 4a | page sha256 `384b4ee8…f1e2a6eb`, widget the same; nonces 10–13, blocks 71,094,695–711, each status 1. The same four pointers as Base's |
| Sepolia, Base Sepolia | 4b | `upload-calldata` accepted every pointer and simulated both setters. Digests: Sepolia nonce 27 `0x1cd6a64f7e4133d812e38f9b6ce22ccfaad38fe24762f212e9951526094cd81b`, Base Sepolia nonce 28 `0x916d287d21b07374ade1cab4ede4b5bbbc05ca279ca2c3eaf4b053edbb579ebb` |
| all four | 4c, submitted | each digest `queued`: ETA 06:05:24Z Sepolia, 06:05:43Z Base Sepolia, 06:38:46Z Base, 06:39:11Z Ethereum; vault `nonce()` 28, 29, 9 and 9 |
| all four | 4c, executed | by Elanik, each status 1 and `queued(DIGEST)` 0 after: Sepolia `0xefa6a808464870b2d656f33d11896370ebe41e1768d2348a1ebc5cf68862e076`, block 12,327,239, `gasUsed` 118,247; Base Sepolia `0xc7f55c0daeabfdfc881b162ade001bd64822355f0367d0e9eb2ca6bf84fcb5fa`, block 71,100,614, 90,208; Base `0x8cd2b053fbbefc80351f8b0c58c763266c55d7f3d6a0fcac73ef52b9628ea088`, block 69,767,909, 90,208; Ethereum `0x54617fa38f824e469dc3a8c3d538e7a3696642fa9e930b274fa4c1c1b7160136`, block 26,619,596, 90,208 |
| all four | 4d | through publicnode (Sepolia, Base Sepolia, Ethereum) and `mainnet.base.org` (Base): `upload-verify` equal, chunks 3 + 1 byte for byte; `html()` inflated sha256 equal to the build's page on each (§ Uploads), widget 200, 10,017 bytes, `9bac61bd…0806e5e`. Run B at `5c58f18` is complete |

### The example drop's rows, Base and Ethereum

M05 Phase 4, criterion 6. One vault proposal per chain, built by the session and simulated from the
vault before it was proposed: a `batch` of the drop's `receive` with Ξ0.003 and `add` of the three
team EOAs at Ξ0.001 each (decision 51). Vault nonce 9 on both, queued behind 8, executed by Elanik.

| chain | step | record |
|:--|:--|:--|
| Ethereum | 4c | digest `0x2f077228fd9a0cb9fc5cd398a039cfb1a152033be5daaf62c915f1a6f827dba7`; queued `0x7444216b440e76d5d9a1987c23ab6b5d51bdfba3836f8a5e7d477f7a4422789a`, block 26,619,397; executed `0xf1c4d947077374c8ed871d5c3f43b3d7ffe4d09a6b52a08022798aff46f7348c`, block 26,619,701, status 1, `gasUsed` 309,730 |
| Ethereum | read back | `snapshot(0, 0)`: `DNZN // DROP EXAMPLE`, ETH, deadline 0, not frozen, not strict, owner the Ops vault, `count` 3, `unclaimed` Ξ0.003, `claimed` 0, `balance` **Ξ0.008**: Ξ0.005 of it arrived earlier, from the UAT wallet `0x3578…902B` in `0xe20fcd21ec6ebd05db5382f33702d45524f8848c07acffdbec1d5bbc873866ee` at 04:35Z, and stays as surplus the owner can `sweep`, accepted by decision 60. `allocationOf` each team EOA: Ξ0.001 allocated, 0 claimed |
| Base | 4c | digest `0x10f9018e04f88fd5dae9ec20eb2cd88d65c763871efcb7451cdf0cd3077bddad`; queued `0x8c04572ae4a62b304d564097c7bf32c8cb97f3a3a2f2592457b563226b4701f1`, block 69,762,185; executed `0xc60069dbb545debf950e0f2fff9e9edc262e7d43fe565fe1ecc7ab82a6a977d3`, block 69,780,207, status 1, `gasUsed` 309,730 |
| Base | read back | `snapshot(0, 0)`: the same name, asset, flags and owner, `count` 3, `unclaimed` Ξ0.003, `claimed` 0, `balance` Ξ0.003 |
| Base | claim | the architect's row, by `cast send` from `0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529` (decision 61): `0x8e2fbe568666be3c6e70baa2260112fa373eaa55c0020f90045b331d6b34c8fd`, block 69,783,287, status 1, `gasUsed` 47,896. After: `unclaimed` Ξ0.002, `claimed` Ξ0.001, `balance` Ξ0.002 |
| Ethereum | claim | the UAT row through the served page: `0xa9c2c1031e6113a26f368a4bca590b6764ab2d70b68ddaaaca118fed94359826`, block 26,619,773, status 1, `gasUsed` 50,551. The architect's row by `cast send`: `0x9f14e7813f71a138d834dc6446de866f227b0035665e07310fb498acdfa73658`, block 26,619,854, status 1, `gasUsed` 47,896. After: `unclaimed` Ξ0.001, `claimed` Ξ0.002, `balance` Ξ0.006 (decision 60's surplus included). Both claims read back by Denizen |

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
| Sepolia (11155111) | `2989446` | `6f8a7b24828a7206f896444b5707e8180fe2f0126eae9073ebe6aa2915d0e021` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x8AD7A1047D861d56b2942aFaF30E714361a2214e,0xbA3926167E3A07f1E8DeB7932Ee0486aa37b7926,0xB15571485265CCb9b62A7d77B167Be57b8164a9a` / `0x28A4C814B3cB0594c1cf2573898249347e8E4144` | `0x56aa142b07ad05ab86263f93fc6c1252d1a5f1c6fbab552e1ba00678c3f22c36` |
| Base Sepolia (84532) | `2989446` | `f528ca07179b877b8a64049ac2427d11b3e2a905d1b4321dae5bd3cce759b884` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x1023B0c3191F19a92a937f5A37A935E53efbc502,0xf0543Be66EcDA90F698e7Fb8290aEB25F6D4DE5C,0x8b1b7645DdcA929aff7Bc8fe79666EdE9CB1f4F0` / `0x79A56143500Cf756Add1C85270282C190642818F` | `0x74ef8c433c637676bc8cc4cdfb0cd466fa4f9cf7d35c29a9c85e223f3182a8be` |
| Sepolia (11155111) | `b146e8e`, Run B for #98, #101 and #103 | `293cce164bdf6907a101fa0d0464aa15b7f47f22d7faafe40cd9d052f28a1844` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x188F7Fc7847BCeD091A7f78CA3c6F0988Ed1317e,0xCa0240314c91cBfCA301432FF56F45a360e2e4B0,0x90f3241b738394Fbf515C87A0FE77b687c4a8782` / `0x012f9ed662c118e4062A0DFeb3CB390E27F7bF17` | `0xab46a1e1cbd23abdffe379055c9cf781324cd76b3d8a0d8dc9e48e43c5fb1a2c` |
| Base Sepolia (84532) | `b146e8e`, Run B for #98, #101 and #103 | `a41dc02cc119afcbd8627da5b84e8778387cd6a051f84d28ee5bd6271646c760` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x57442fc4312a59832Ddc7bfd4c257FF32e0FaA95,0x3503aD5A42F25d7bc8b86be2C5243F46bd635Fd8,0xf75E5816402B60e813c2f9B881e8Bc3B4c16a237` / `0x64bC1B49473067A376B6cB2f7432Dd28222b5a10` | `0xbbb62ea955361d87551017d0b787a26734f1488364b81857dbead96281c23a2b` |
| Sepolia (11155111) | `15f1569`, Run B for #106 | `bfc32188b5eff6b98382f3968623f980eabf5cfa7bad03c3e72bafe51cb0ddec` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0xd6875A01614dD5e6A07481FB43700Bc94E33a34c,0xa7C6238Aa5C88f48881898D89ae5D05c4bAFF66b,0xd1aeD30c9B1CdF62E7bF4232f77a532083D700AA` / `0x62ABFA5F2cA626DDEc815ddf88bA99CCfE4F68d1` | `0x5ed75a799b7e8a78b51b885057582cf2d295118b78aafba49a8a74a2fd204252` |
| Base Sepolia (84532) | `15f1569`, Run B for #106 | `e7e6d9c156b4ea09ab5b10c26ab95c8c695a8d38bd0a0c4d3acda2c534f8c101` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0xAEa22A67e7232f7cAb5F71c20e45d08b3F88C4Eb,0xfC6afEBbAa959Bc4c02baE8e9038f81182C9C835,0xC35078ECab850FC2E14fe8935A177A4B39c277ba` / `0x24Bb503702227B614ac4d36369FE6eA0661C9a86` | `0x8957ed382ac430940a230fbf537da89476773141ac13fd751ece34a3bb3ffc6f` |
| Base (8453) | `bee995e`, Run A | `5bf834ab7fbe9f4c65d07c8605acc93745725368a357b0908e8b484e55e47789` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x1023B0c3191F19a92a937f5A37A935E53efbc502,0xf0543Be66EcDA90F698e7Fb8290aEB25F6D4DE5C,0x8b1b7645DdcA929aff7Bc8fe79666EdE9CB1f4F0` / `0x79A56143500Cf756Add1C85270282C190642818F` | `0x6d89ea22b90edbd565da3f422be803b1dcb21c7fc9d0576b55f68a4e992c1a58` |
| Ethereum (1) | `bee995e`, Run A | `792d1ac7623728aec80dd343124b420094bb26155b8a698927c21664b6265150` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x9bDFf47BC64ADc9d7475230981f4ba2f99d46B33,0x88b6B3b6C834f76664421C2199822CD77eac86Af,0x9E2f79DEAdCce03ffFC22de2ea784Eb0657cbc38` / `0xc1c13131eDc8808014affF417bEB1DB64e11567b` | `0xf6fdd3f6d20fd8ceaf510cb79e4e710a7bd6f4fc6c8d50fa8463fba3a9254d39` |
| Sepolia (11155111) | `eae3690`, Run B | `a9af3050c502a33244f0f1c8d14fb54b44b809f1dc79f26c7c287b347d05a0cd` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x9a190C32D1C52feE7343589ec097d0aA13bcB4c0,0xD6DC120dB64ee06d4cd035c3C86c7E823816F9a2,0x03dbe8CeFD4b10Dc31d4b2DE3393A574caa510c9` / `0xf3c3bCB24eC7DC2487FE3a785676afcFA3D7545A` | `0xb84417c0ffd3234ea634bc74bee2477535dd60ac5ddc2bfe676abf0095c9f71f` |
| Base Sepolia (84532) | `eae3690`, Run B | `5525a12751af064293ade55077a50328913c30e35542609a0de633f9baf355a3` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x84B9eEbCBaBE19aAcd822544E85020c42A72d1C4,0xf057D029f656D806891ceB910722DB055445EB4B,0x4Eb09D439cd68255e737D6E4a9501eC5A661Db99` / `0x785104Bc8FB4dB4D0EDA537889F7E90F98f72e51` | `0x052081ebb297dcd030427a363b7328327a6d3713765ff368496cb7fa457f8039` |
| Base (8453) | `eae3690`, Run B | `8fe02dc624f9194caef53ecd6ce92eadda1675b461d20343765e0868bf98107d` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | Base Sepolia's, the row above | `0xecff42f0856fb15f1d871647d1d4793750bc1e087d2b4e5ea1a89219b1e40f12` |
| Ethereum (1) | `eae3690`, Run B | `ed69782b500f7c5e47efddd25dc7d63e7170157f1ef94ef79fa40527fce980e8` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x29aDDB0773CBBb5C32032304bD17Bc98089eeb81,0x82D27aDF4315e7Ebb523118516d7B30C1A181D4A,0x99ec8eF5388671E3FbE01888719991EFaEE55571` / `0xaBc9EF726B49a1f174928b9A568cc89826A5B5D5` | `0xa0504840c2fd7de1c91a8fe0766c2ac1c93ffce2df7c8805269d340508cac5a9` |
| Sepolia (11155111) | `5c58f18`, Run B | `40d5ad051e63c10fce25701daeb98be77112d30dc38161ec2e2386a9dd5c7deb` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0x43505a9C425edA2130842128AeE1C0CeACb7EAd0,0x76947Bf060300b4A5D92409c1Db9e70650111334,0xfbbeB90923E84B1a3098C40B4bC4af60DeA3934A` / `0x70Ed5951Ca9f9dD605daC654f3f47094D5F624CD` | `0xefa6a808464870b2d656f33d11896370ebe41e1768d2348a1ebc5cf68862e076` |
| Base Sepolia (84532) | `5c58f18`, Run B | `384b4ee8d2f5646635f8a0aafc82f61f46b92a92fd0c38bafe84d0d6f1e2a6eb` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | Base's, the row below | `0xc7f55c0daeabfdfc881b162ade001bd64822355f0367d0e9eb2ca6bf84fcb5fa` |
| Base (8453) | `5c58f18`, Run B | `92676858d134fd49d4b6f6a79f06125a19af7309c4e5cdee6bdf351ea582455b` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0xaE7cba988566403957233147D89A27B2c11D12bf,0xD961f3B2351d7E52C50a4Cd3ca75f14901ba6Aa7,0x456dEEAE443EdFEb52A17bAC69D0C2cA3eA0B2B3` / `0x419e125c4032294BFecdBcC576D1e60a50651Bf0` | `0x8cd2b053fbbefc80351f8b0c58c763266c55d7f3d6a0fcac73ef52b9628ea088` |
| Ethereum (1) | `5c58f18`, Run B | `4e4728faa5c9d3e36befabccc0f9d89c90c21a49946d8e1f28e6eda8d721bae9` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` | `0xa1bae5bE19c53FA4bbD9cbA221f8dd730965b777,0x89e96840cBf0842efAA1FB640C40606aA35BA79C,0x43C3B007a5c90d30e470eFc16E5B12AC1e2ef6fc` / `0xA8c68f8a8D87807315Eaba15cfd112f07f011278` | `0x54617fa38f824e469dc3a8c3d538e7a3696642fa9e930b274fa4c1c1b7160136` |

## Rehearsed on anvil

### Setting up a fork

M05's rehearsal (its criterion 2) runs this file's `sh` blocks, in order, on an anvil **fork** of each
chain it deploys to, at the commit to be deployed. A fork already holds the chain's proxy, Ops vault,
Creator key and the writer's real balance, so it needs impersonation and nothing set up. Its chain
id is overridden to a dev one, so the broadcast logs land where `.gitignore` keeps them out and the
bundle is a dev chain's; nothing a rehearsal writes can be read as a mainnet record.

```text
anvil --fork-url https://base.drpc.org --chain-id 31338 --port 8556   # Base
anvil --fork-url https://eth.drpc.org --chain-id 31337 --port 8555    # Ethereum
```

The fork reads its state lazily from the block it forked, so its upstream must serve old state: the
page's publicnode endpoints refuse that as an archive request a few minutes in, mid-run, and drpc's
answered it on 2026-12-12. `LIVE` stays the page's endpoint.

**Typed per run** on a fork, in this order: `LIVE` the endpoint it forks;
`WRITER=0x9dD7fD36bdE18339eF619fAa30Bd372B1D5fdf1A` (`dnzn-deployer`, decision 53); then
`SIGNER="--unlocked --sender $WRITER"` and `SENDER="--unlocked --from $WRITER"`; `RPC` the fork's URL,
`CHAIN_ID` its overridden id; and `GAS_CEILING` **the ceiling the real run will use**, so that 1h's
gate tests the real funding against it. Then § 0's mainnet `DNZN_*` line.

```sh
case "$CHAIN_ID" in 31337|31338) ;; *) stop "this block is for a fork, never a public chain";; esac
[ "$(cast keccak "$(cast code $OWNER --rpc-url "$RPC")")" = "$(cast keccak "$(cast code $OWNER --rpc-url "$LIVE")")" ] \
  && [ "$(cast balance $WRITER --rpc-url "$RPC")" = "$(cast balance $WRITER --rpc-url "$LIVE")" ] || stop "RPC is not a fork of LIVE"
for a in $WRITER $OWNER $CREATOR; do cast rpc anvil_impersonateAccount $a --rpc-url "$RPC" >/dev/null; done
# Each line of a readings file, read again from LIVE: the fork's E within 1% of the chain's.
live() {
  jq -r '.transactions[] | [(.transaction.to // "-"), .transaction.input] | @tsv' "$1" |
  while IFS=$'\t' read -r to data; do
    if [ "$to" = - ]; then cast estimate --rpc-url "$LIVE" --from $WRITER --create $data || return 1
    else cast estimate --rpc-url "$LIVE" --from $WRITER $to $data || return 1; fi
  done > "$2.live" && paste "$2" "$2.live" | awk '{d = $1 - $3; if (d < 0) d = -d; printf "fork %d  live %d\n", $1, $3; if (d * 100 > $3) bad = 1} END {exit bad}'
}
```

What changes on a fork, and nothing else:

- **After 1h**, `live broadcast/Deploy.s.sol/$CHAIN_ID/dry-run/run-latest.json "$LOGS/gas2"` and the same
  for `DeployApp.s.sol` and `gas3`; **after 4a's readings**, the same for `Chunks.s.sol`'s
  `write-latest.json` and `gas4`. Each stops unless the fork reads within 1% of `LIVE`. Nothing exists
  on the chain at the creates' addresses, so `LIVE` estimates exactly what the fork sends.
- **Step 4c** sends no proposal: no rehearsal holds an owner's key. The vault is impersonated and sends
  `$BATCH` to itself, `cast send $OWNER $BATCH --unlocked --from $OWNER`, which is what
  `executeQueued` does once the digest is ready. 1i and the digest block still read the real vault.
  The signatures, the queue and the delay ran on both testnets with these owners (§ Record).
- **Step 5 is skipped.** Neither verifier holds a fork.
- **Step 6** sends with `CREATOR_KEY="--unlocked"` and skips the keystore line, as on an anvil; the
  Creator key's real balance pays.
- **Run B** is step 4 again from 4a, as on an anvil.

### M05's forks, 2026-12-12

**Every `sh` block, in order, on a fork of Base (as 31338) and of Ethereum (as 31337)** at `2f13581`,
with § Setting up a fork's substitutions, `GAS_CEILING` 100,000,000 wei on Base and 1,000,000,000 on
Ethereum, then Run B. A driver extracted the blocks with `awk` and `source`d them under
`set -eo pipefail`; no block stopped on either chain. The first attempt forked publicnode and failed
at 4c on an archive refusal, which is why the fork commands above name drpc.

- **1f** printed M03's four addresses on both, and step 6 created `$DNZN` at them: `"DNZN // DROP
  EXAMPLE"`, ETH, no deadline, not strict, owned by the Ops vault, empty.
- **1h's gate passed on the real balances**: `WRITER_GAS` 24,571,527 on Base and 24,570,759 on
  Ethereum, against 0.01 and 0.0824 ETH at those ceilings. The fork's sends cost the writer
  0.000125 ETH on Base and 0.00134 on Ethereum.
- **1i read the real vault on both**: 2 of 4, `delay()` 3600, `nonce()` 6.
- **Fork against `LIVE`, each within 1%:** the factory 2,006,289 / 2,011,683 and `App` 1,590,834 /
  1,595,907 on both chains; the chunks read 0.81–0.84% under `LIVE` on both (page chunk 0, 5,243,385
  / 5,286,166 on Base), so a live send at twice the fork's reading keeps 1.98× its own. `E/B` was
  0.95 for the creates and 1.00 for the chunks; multipliers 191, 191 and 201.
- **The documents.** A 198,800-byte page, three page chunks and one widget chunk; the vault's
  self-`batch` used 209,357 gas, and 82,433 in Run B. `html()` inflated to `80095914…b7d8289` on Base
  and `f2a9e32a…eda042937` on Ethereum, `widget()` to `9bac61bd…0806e5e`, each equal to the build, by
  `make chain-doc` and by § Uploads' visitor's check.
- **Step 6** read `CREATE_GAS` 119,473 and used 117,731 at a limit of 238,946 on both.

**Not shown:** the proposal, the signatures, the queue and the delay (the testnets', § Record); the
verifiers; an L2's L1 data fee, which anvil does not charge.

### Setting up an anvil

A rehearsal runs this file's `sh` blocks, in order, on two fresh anvils, `--chain-id 31337` and
`--chain-id 31338`. An anvil holds none of the testnets' accounts or the vault's storage, so set each
one up with the block below before step 1, after § 0 and the typed variables. **Typed per run** on an
anvil, in this order: `WRITER=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` (anvil's account 0), then
`SIGNER="--unlocked --sender $WRITER"` and `SENDER="--unlocked --from $WRITER"`, which read it,
`RPC` the anvil's URL, `CHAIN_ID` its id, and `GAS_CEILING=$(cast gas-price --rpc-url "$RPC")`.

```sh
case "$CHAIN_ID" in 31337|31338) ;; *) stop "this block is for an anvil, never a public chain";; esac
export MSIG_IMPL=0xD54cb65224410F3Ff97a8E72f363f224419f4FB0   # the vault's implementation, test/fixtures/bytecode/PROVENANCE.md
cast rpc anvil_setCode $MSIG_IMPL "$(cat test/fixtures/bytecode/multisig/implementation.hex)" --rpc-url "$RPC" >/dev/null
cast rpc anvil_setCode $OWNER 0x5f5f365f5f37365f73${MSIG_IMPL#0x}5af43d5f5f3e6029573d5ffd5b3d5ff3 --rpc-url "$RPC" >/dev/null
for a in $OWNER $CREATOR; do
  cast rpc anvil_impersonateAccount $a --rpc-url "$RPC" >/dev/null
  cast rpc anvil_setBalance $a $(cast to-hex $(cast to-wei 10)) --rpc-url "$RPC" >/dev/null   # hex wei
done
export SIGNER_A=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC SIGNER_B=0x70997970C51812dc3A010C7d01b50e0d17dc79C8   # anvil's accounts 2 and 1, ascending
cast send $OWNER 'init(address[],uint32,uint256,address)' "[$SIGNER_A,$SIGNER_B]" 900 2 0x0000000000000000000000000000000000000000 \
  --unlocked --from $OWNER --rpc-url "$RPC" >/dev/null
export MNEMONIC="test test test test test test test test test test test junk"   # anvil's default; public
```

`$OWNER` gets the 45-byte clone the testnets hold, the PUSH0 minimal proxy with `MSIG_IMPL` inside it,
and the clone initialises itself while impersonated, as **2 of 2** with `delay()` 900 and no
executor. Owners must be passed in ascending order, or `init` reverts. Step 1i then reads
`threshold 2 of 2 · delay 900 s · nonce 0`. The Creator key is impersonated and funded here because no
rehearsal holds its key.

What changes on an anvil, and nothing else:

- **Step 4c's signatures** come from anvil's accounts, not keystores:
  `SIG=$(cast wallet sign --no-hash --mnemonic "$MNEMONIC" --mnemonic-index 2 $DIGEST)` for
  `SIGNER_A` and `--mnemonic-index 1` for `SIGNER_B`, and `SIGS` is `SIGNER_A`'s then `SIGNER_B`'s.
  The proposal in the multisig dapp is not rehearsed, only what it carries.
- **Step 4c's wait** is chain time: `cast rpc evm_increaseTime 900 --rpc-url "$RPC"` then
  `cast rpc evm_mine --rpc-url "$RPC"`.
- **Step 5 is skipped.** No anvil is on either verifier.
- **Step 6** sends with `CREATOR_KEY="--unlocked"`, and skips the one line that checks the keystore
  with `cast wallet address`: an anvil has no keystore for the Creator key, and #94 ran that line
  against a throwaway keystore, where it stopped as it should.
- **Run B** on an anvil re-uploads the same build. Step 1a refuses a dirty tree, so `app/` cannot
  change partway through a rehearsal at one commit. What a rehearsal exercises is the upload path
  run a second time: step 4 from 4a, with step 1's 1a, 1b and 1f. In a fresh shell, run only the
  block's `SIGNER_A`/`SIGNER_B` and `MNEMONIC` exports again, **not** the whole block: the
  vault is already initialised, and a second `init` reverts `InvalidConfig()`.

### Run A's commit, 2026-12-10 (#94)

**The commit Run A deploys is `2989446`**, `main` after Phase 1's last merge (#95), and step 1a's
`git rev-parse HEAD` reads it on every chain: Run A builds from a checkout of that commit, and a commit
on `main` after it, this record's included, is not what the page's footer carries. Its `src/` is
`09a654c`'s.

**Every `sh` block, in order, on two fresh anvils**, as M04's walk below ran them, from a clean
worktree at `2989446` after `make setup`, with that walk's substitutions and two more. Step 6's
keystore check ran as written against a throwaway keystore and stopped, `CREATOR_KEY's keystore is not
the Creator key`, reading `0x74dadf68…6Fc073`; the walk then sent `create` with the Creator
impersonated and that one line skipped, since no rehearsal holds the key. And § Uploads' visitor's
check ran against each anvil's `App` after the upload.

Step 1f printed M03's four addresses on both chains, `0x00d767F0…70C0`, `0x0B63F038…5F5a1`,
`0x00a39330…66af` and `0xbFc7060a…7E209E3`, and every later read matched them; step 6's snapshot read
`"DNZN // TESTNET DROP"`, ETH, no deadline, not strict, owned by the Ops vault. `make dapp-nodev`
built a 196,488-byte page, 61,769 gzipped, and a 10,017-byte widget, written as three page chunks and
one widget chunk at the same four pointers as before. What the chain served, read by `make chain-doc`
and again by the visitor's check, equal to `upload-verify`'s build on each chain:

| chain | `html()` inflated sha256 | `widget()` sha256 |
|:--|:--|:--|
| 31337 | `514e43e926352572e7a7b9c1908cf7bacdc95acb569f0ad30e5b4dddd3d7c73c` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` |
| 31338 | `e20c43db5b9b0dee5187ba2ff5788cc4b4c7edad2cf17b34d7c6e8cfc576012e` | `9bac61bd91039565eb9bd0960ec15993f3080ac6ecac8fd5827faff860806e5e` |

The page's hash differs per chain because the bundle carries its chain; a testnet's will be its own,
and § Uploads takes it from that chain. The widget's is no longer M03's `12e73dc0…0d9b742`: #91
changed `widget.js`. Gas moved only where the bytes did: the third page chunk's `E` read 3,030,838
and the widget chunk's 2,219,756, against 2,829,979 and 2,205,914 below; steps 2, 3 and 6 read the
figures below exactly, and the multipliers were again 191, 191 and 201.

### M04's walk, 2026-12-10

**Every `sh` block of this file, in order, on two fresh anvils**, `--chain-id 31337` on port 8555
and `--chain-id 31338` on port 8556, at commit **`8ad8a55`**: `main` `cbe5cc8` with M04 criterion 3's
amendments, whose `src/` is `09a654c`'s. It ran from a clean worktree after `make setup`, forge
`1.7.1-dev`, node 24.12.0 and jq 1.8.2, the binaries `devbox.json` pins, run from their store paths
because `devbox run` could not reach the nix daemon from the worktree's sandbox. A driver extracted
the blocks with `awk` and `source`d them in order under `set -eo pipefail`. Two earlier walks stopped
at a `STOP`, each a fault in this file and fixed in it before this walk: 4a read the chunks' dry run
as `run-latest.json`, which `--sig 'write()'` names `write-latest.json`, and `cast receipt … status`
was matched against `1` where this forge prints `true`.

**The four addresses are M03's.** Step 1f printed, on both chains, before any transaction:

```text
FACTORY   0x00d767F0555d73105703afc65F3AC15eDfC570C0
IMPL      0x0B63F03853535bF026407B74EC62B580CC35F5a1
APP       0x00a39330a4bc65aB9C86267daA595af4c88e66af
PREDICTED 0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3
```

`Deploy.s.sol` and `DeployApp.s.sol` logged the same `DropFactory` and `App`, both `CREATE2` through
the proxy; `implementation()` answered `IMPL`; `App` read the Ops vault, `"v1.0"` and `false`; and
step 6 created DNZN's drop at `$DNZN`, owned by the Ops vault, `"v1.0"`, its snapshot
`"DNZN // TESTNET DROP"`, ETH, no deadline, not strict, empty.

**What is new since M03, and ran.** Step 1h's readings and gate, 1i's vault reads, every create sent
with twice its reading, and **step 4c in full**: the digest at the vault's live `nonce()`, two ECDSA
signatures by `cast wallet sign --no-hash` in ascending signer order, `execute` queuing the digest at
`eta` with `delay()` 900, 4b run again after the wait, and `executeQueued` at its estimate plus 30%,
read back off the sent transaction; and step 6's salt check, its estimate from `$CREATOR`, and
`cast tx`'s `from`, which read `0x68e0741D…130b186eE`. The substitutions, for keys and services this
rehearsal does not hold:

- **Typed per run:** as § Setting up an anvil gives them.
- **The Creator key** is impersonated and given 10 ETH before step 1; step 6's `SENDER` is
  `--unlocked --from $CREATOR`, with § 0's testnet values (decision 46). Step 6 now signs through
  `CREATOR_KEY` instead, `--unlocked` on an anvil, and checks its keystore with `cast wallet address`
  first; that check was added after this walk, and #94 ran it (§ Run A's commit). On an anvil, skip
  that one line (§ Setting up an anvil).
- **The Ops vault** is the testnets' own code (codehash `0xca195fdf…be72f183`, equal to Sepolia's
  and Base Sepolia's), set up as § Setting up an anvil now gives it: 1i read
  `threshold 2 of 2 · delay 900 s · nonce 0`. The two signatures are anvil's accounts 2 and 1.
- **The proposal in the multisig dapp is not rehearsed**, only what it carries: the digest, the
  signatures and the two sends.
- **The wait** is chain time, as § Setting up an anvil gives it.
- **Step 5 is not run.** Its three `sh` blocks read Etherscan's and Sourcify's APIs and publish to
  OpenChain, and no anvil is on either verifier; they run first on the testnets.

**Gas: the node's reading `E`, forge's simulation `B`, and what was sent**, from each receipt and
`cast tx … gas`, identical on both chains except where noted:

| create | `E` | `B` | `E/B` | limit sent | `gasUsed` |
|:--|--:|--:|--:|--:|--:|
| step 2, the factory | 2,006,289 | 2,101,571 | 0.95 | 4,014,002 | 1,977,951 |
| step 3, `App` | 1,590,834 | 1,666,711 | 0.95 | 3,183,419 | 1,568,671 |
| 4a, page chunk 0 | 5,243,421 | 5,243,420 | 1.00 | 10,539,276 | 5,243,421 |
| 4a, page chunk 1 | 5,243,517 | 5,243,516 | 1.00 | 10,539,469 | 5,243,517 |
| 4a, page chunk 2 | 2,829,979 | 2,829,978 | 1.00 | 5,688,257 | 2,829,979 |
| 4a, widget chunk | 2,205,914 | 2,205,913 | 1.00 | 4,433,887 | 2,205,914 |
| 6, `create` | 119,473 | | | 238,946 | 117,731 |

The multipliers came to 191 for steps 2 and 3 and 201 for 4a, and every limit sent is at least twice
its `E`. 1h's probe read 5,243,205 and 5,243,361 on the two chains, so `WRITER_GAS` was 24,569,943
and 24,570,567. On anvil `E/B` is about 1, which is what the column exists to show is not true of
Sepolia. 4c's `execute` used 76,154 and 76,178 gas, and `executeQueued` 217,108 at a limit of
298,725, 1.3 times its estimate of 229,788.

**The documents.** `make dapp-nodev` built a 194,351-byte page and a 9,953-byte widget; `make
chunks-write` wrote three page chunks and one widget chunk at the same four pointers on both chains,
`0x9fE46736…3c7fa6e0`, `0xCf7Ed3Ac…34fB0Fc9`, `0xDc64a140…62f0cF6C9` and `0x5FC8d326…9F875707`; 4b
printed an 804-byte `batch` calldata; and after `executeQueued` `upload-verify` read that `App` serves
this page and this widget. `html()` inflated to sha256 `9881c5bc…a8898da5` on 31337 and
`e420a864…7b9052f` on 31338, each equal to its build, and `widget()` to `12e73dc0…0d9b742` on both,
M03's figure, since the widget carries no commit.

**Not shown by this walk:** how a public chain prices a create (anvil's `E/B` is 1), the proposal
service, the verifiers, and a real signer's wallet. Each is M04's on the testnets. The commit that is
deployed will be a later one; the addresses depend only on `src/`, which this walk read at
`09a654c`'s bytes, and step 1f re-checks both hashes on the day.

### M03's walk, 2026-12-09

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
