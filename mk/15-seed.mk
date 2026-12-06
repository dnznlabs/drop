# The featured drop: the one the dapp shows before a wallet is connected. Numbered between the forge
# deploy and the dapp build, because the seed needs the factory and the build needs the salt.
FACTORY_ADDR = $$($(DEPLOYED) | awk '$$1=="DropFactory"{print $$2}')

# One build token, never an address: the dapp derives the address from `predict(salt)`. The top 20
# bytes are SENDER, as decision 11 requires of every salt; the low 12 are 1.
FEATURED_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000001
export FEATURED_SALT

# The strict fixture's salt: the same top 20 bytes, the low 12 are 2.
STRICT_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000002
EXPIRE_SECS ?= 7200
export STRICT_SALT

# The vault fixture's salt: the same top 20 bytes, the low 12 are 3.
VAULT_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000003
export VAULT_SALT

# The big table's salt: the same top 20 bytes, the low 12 are 4. A thousand rows, for the page and the
# widget at a realistic size; nothing in the build reads it.
BIG_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000004
export BIG_SALT

# The token drop's salt, and its token's CREATE2 salt: the same top 20 bytes, the low 12 are 5.
TOKEN_SALT ?= 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266000000000000000000000005
export TOKEN_SALT

# The rejecting recipient the seed lists as the featured drop's fourth row. Read from the broadcast
# log like FACTORY_ADDR, never hard-coded.
REJECTING_ADDR = $$($(DEPLOYED) | awk '$$1=="RejectingRecipient"{print $$2}')

# No `##`: `make help` already lists deploy, and a second line for the same target reads as a
# second target.
# `--slow`: one receipt before the next send. Sent all at once, the seed's three hundred transactions
# reach anvil out of nonce order and automine can leave one pending with nothing left to mine it.
deploy::
	@FACTORY=$(FACTORY_ADDR) forge script scripts/forge/Seed.s.sol $(FORGE_SEND) --slow

# Dev chains only: the strict fixture expires by moving anvil's clock past its one-hour deadline,
# and a public RPC has no such method. The featured drop's deadline is 30 days out and survives it.
# The rejecting recipient is funded in the same guard: a contract address with a zero balance fails
# estimation with "gas required exceeds allowance: 0" before any revert, so `?from=<it>` could not
# send from the dev build.
deploy::
	@case "$(CHAIN_ID)" in 31337|31338) \
	  r=$(REJECTING_ADDR); \
	  if [ -n "$$r" ]; then \
	    cast rpc anvil_setBalance $$r 0xde0b6b3a7640000 --rpc-url $(RPC) >/dev/null && \
	    echo "seed: funded the rejecting recipient $$r with 1 ETH"; \
	  fi && \
	  cast rpc evm_increaseTime $(EXPIRE_SECS) --rpc-url $(RPC) >/dev/null && \
	  cast rpc evm_mine --rpc-url $(RPC) >/dev/null && \
	  echo "seed: clock moved $(EXPIRE_SECS)s, the strict drop is past its deadline";; \
	esac
