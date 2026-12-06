#!/usr/bin/env bash
# Regenerate test/fixtures/abi/ from cast. The fixtures are the oracle test/abi.test.mjs asserts
# against, so they must come from a tool that is not app/src/eth.js: an encoder compared with itself
# proves nothing. Run through devbox, from the repo root:
#
#   devbox run -- tools/abi-vectors.sh
#
# Idempotent: a second run leaves `git status --porcelain` empty. Commit what it writes and never
# hand-edit a .hex file — fix the case here and regenerate.
#
# Ported from dnznlabs/rake `main` at bce6b0f, structure and comments kept, cases replaced by Drop's.
set -euo pipefail

CAST=${CAST:-cast}
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
out=$root/test/fixtures/abi
mkdir -p "$out"

# One hex string per file, no trailing newline beyond the one `write` adds: the test trims.
write() { printf '%s\n' "$2" >"$out/$1.hex"; }

# Anvil's first four dev accounts: public, deterministic, and the ones the seed uses. A0 is the
# sender and the owner; A1 is the claimed row, A2 the revoked one and A3 the open one.
A0=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
A1=0x70997970C51812dc3A010C7d01b50e0d17dc79C8
A2=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
A3=0x90F79bf6EB2c4f870365E785982E1f101E93b906
# The featured drop's salt (mk/15-seed.mk), sender-bound under decision 11: the top 20 bytes are A0,
# the low 12 are 1.
SALT=0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000001

ENTRY='(address,uint128,uint128,uint32)'
SNAPSHOT="(address,address,string,uint32,bool,bool,uint256,uint256,uint256,uint256,${ENTRY}[])"

# The arguments of `create`, encoded without its selector: the create flow's call, with a dynamic
# string first and the `bool` fifth, as Seed.s.sol sends it.
write create.args "$("$CAST" abi-encode "f(string,address,address,uint32,bool,bytes32)" \
  "featured drop" 0x0000000000000000000000000000000000000000 "$A0" 1794762040 false "$SALT")"

# The writes the dapp has to encode. `add` is the seed's table: two dynamic arrays.
write add.calldata "$("$CAST" calldata 'add(address[],uint256[])' \
  "[$A1,$A2,$A3]" "[250000000000000000,250000000000000000,500000000000000000]")"
write set.calldata "$("$CAST" calldata 'set(address[],uint256[])' "[$A3,$A1]" "[600000000000000000,250000000000000000]")"
write revoke.calldata "$("$CAST" calldata 'revoke(address[])' "[$A2]")"
write claimFor.calldata "$("$CAST" calldata 'claimFor(address)' "$A1")"
# Decision 25's selector, 0xef6506db.
write credit.calldata "$("$CAST" calldata 'credit(address,uint256)' "$A3" 100000000000000000)"
write sweep.calldata "$("$CAST" calldata 'sweep(address,uint256)' "$A0" 250000000000000000)"
# The one `bool` argument in a write.
write setOperator.calldata "$("$CAST" calldata 'setOperator(address,bool)' "$A1" true)"
write renounce.calldata "$("$CAST" calldata 'transferOwnership(address)' 0x0000000000000000000000000000000000000000)"

write snapshot.args "$("$CAST" abi-encode 'f(uint256,uint256)' 0 50)"

# Exactly what `snapshot(0, 50)` puts on the wire: one tuple return value, so the head offset word
# (0x…20) comes first, and every dynamic member is reached through its own offset. The featured drop
# as Seed.s.sol leaves it — one claimed, one revoked, one open — with `frozen` then `strict`, both
# false.
write snapshot.return "$("$CAST" abi-encode "f($SNAPSHOT)" \
  "(0x0000000000000000000000000000000000000000,$A0,\"featured drop\",1794762040,false,false,750000000000000000,500000000000000000,250000000000000000,3,[($A1,250000000000000000,250000000000000000,0),($A2,0,0,1792170040),($A3,500000000000000000,0,0)])")"

# One row on its own: the revoked entry, whose `revokedAt` is the only non-zero member.
write allocationOf.return "$("$CAST" abi-encode "f($ENTRY)" "($A2,0,0,1792170040)")"

# Every selector of both contracts, as `signature 0xselector` lines in the order below, so the file
# is byte-stable across runs and a diff names the case that moved. This is the whole function
# surface, not a spot check: sorted, it is byte-equal to the sorted `forge inspect … methods --json`
# lines of `Drop` and `DropFactory`, which is what lets test/docs.test.mjs treat it as the function
# list `docs/REFERENCE.md` must cover.
sigs=(
  "create(string,address,address,uint32,bool,bytes32)"
  "predict(bytes32)"
  "implementation()"
  "init(address,address,string,uint32,bool)"
  "add(address[],uint256[])"
  "set(address[],uint256[])"
  "revoke(address[])"
  "claim()"
  "claimFor(address)"
  "credit(address,uint256)"
  "setOperator(address,bool)"
  "freeze()"
  "sweep(address,uint256)"
  "transferOwnership(address)"
  "acceptOwnership()"
  "snapshot(uint256,uint256)"
  "allocationOf(address)"
  "owner()"
  "pendingOwner()"
  "token()"
  "name()"
  "deadline()"
  "frozen()"
  "strict()"
  "unclaimed()"
  "totalClaimed()"
  "isOperator(address)"
  "version()"
)
: >"$out/selectors.txt"
for sig in "${sigs[@]}"; do
  printf '%s %s\n' "$sig" "$("$CAST" sig "$sig")" >>"$out/selectors.txt"
done

printf 'abi-vectors: wrote %s files to %s\n' "$(ls -1 "$out" | wc -l | tr -d ' ')" "${out#"$root"/}"
