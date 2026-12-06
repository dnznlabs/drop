# Anvil's first dev account: public, deterministic, worthless. Override RPC, CHAIN_ID and
# SEND_FLAGS together to point the same targets at a real network.
ANVIL_PORT ?= 8545
RPC        ?= http://127.0.0.1:$(ANVIL_PORT)
CHAIN_ID   ?= 31337
SENDER     ?= 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
SEND_FLAGS ?= --unlocked --sender $(SENDER)
# `DeployApp.s.sol` requires OWNER with no default (rake `SECURITY.md` F3), and `make deploy` passes
# no environment, so default it to the dev sender here. A real deploy exports it.
OWNER      ?= $(SENDER)
# The contracts are version 1.0 (ruled 2026-12-06, with decision 30). Set here rather than in
# `DeployApp.s.sol`, which is Rake's file and keeps Rake's default; the value feeds `App`'s CREATE2
# address, so it is part of where `App` lands.
APP_VERSION ?= v1.0
export ANVIL_PORT OWNER APP_VERSION

FORGE_SEND := --rpc-url $(RPC) --broadcast $(SEND_FLAGS)
# "Name address" for every contract created by any deploy script on this chain. Both creation types:
# `DeployApp.s.sol` places through a deterministic deployer, which the broadcast log records as
# CREATE2, and a CREATE-only filter would leave `addresses` blind to it.
DEPLOYED    = jq -r '.transactions[]|select(.transactionType=="CREATE" or .transactionType=="CREATE2")|"\(.contractName) \(.contractAddress)"' broadcast/*/$(CHAIN_ID)/run-latest.json

# Every path under lib/ a forge command needs. The names are listed rather than globbed from
# .gitmodules so that an empty lib/ is distinguishable from a lib/ that was never meant to hold
# anything.
LIBS := lib/forge-std lib/solady

.PHONY: serve build test fmt clean deploy addresses setup libs

setup: ## Fetch the pinned submodules: the one step a fresh clone or `git worktree add` needs
	git submodule update --init --recursive

# `setup` is the only target that writes lib/. Nothing below it updates a submodule implicitly:
# they are pinned to a tag, `forge install` would move them, and a build that quietly ran
# `submodule update` would drag a deliberately-moved submodule back to the pin — the silent clobber
# `init.sh` uses copy-if-absent to avoid. So the forge targets check and stop.
#
# Without the check, an uninitialised lib/ surfaces three layers down as an unresolved import
# (`solady/utils/Base64.sol not found` from `src/App.sol:6`), which reads as a broken source tree
# rather than an empty checkout.
libs:
	@for d in $(LIBS); do \
	  [ -n "$$(ls -A $$d 2>/dev/null)" ] || \
	    { echo "$$d is empty — the pinned submodules are not checked out. Run 'make setup' first."; exit 1; }; \
	done

serve: libs ## Start the dev stack: anvil, a deploy, and whatever else procs/ holds
	process-compose $(addprefix -f ,$(sort $(wildcard procs/*.yml))) up

# Double-colon: later mk/ files add their own recipe to the same target, run in file order.
build:: libs ## Compile
	forge build

test:: libs ## Run the test suites
	forge test

fmt:: ## Check formatting
	forge fmt --check

clean:: ## Remove build artifacts
	forge clean

# Every scripts/forge/Deploy*.s.sol, each with its own broadcast log. LC_ALL=C because glob order is
# locale-dependent, and deploy order decides the addresses.
deploy:: libs ## Deploy to the chain at RPC (anvil by default)
	@cast block-number --rpc-url $(RPC) >/dev/null 2>&1 || \
	  { echo "deploy: no chain at $(RPC) — 'make serve' starts one"; exit 1; }
	@for s in $$(LC_ALL=C ls scripts/forge/Deploy*.s.sol); do forge script $$s $(FORGE_SEND) || exit 1; done

# The broadcast log outlives the chain, so each address is checked for code rather than trusted.
addresses: ## Print deployed addresses, flagging any with no code on chain
	@ls broadcast/*/$(CHAIN_ID)/run-latest.json >/dev/null 2>&1 || \
	  { echo "addresses: no deployment on chain $(CHAIN_ID) — run 'make deploy' first"; exit 1; }
	@$(DEPLOYED) | while read -r name addr; do \
	  a=$$(cast to-check-sum-address $$addr); \
	  code=$$(cast code $$a --rpc-url $(RPC) 2>/dev/null); \
	  case "$$code" in 0x|"") note="  (no code at $(RPC) — stale, redeploy)";; *) note="";; esac; \
	  printf '%-14s %s%s\n' $$name $$a "$$note"; \
	done
