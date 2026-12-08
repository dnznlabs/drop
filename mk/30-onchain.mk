.PHONY: chunks chain-doc chunks-write upload-calldata upload-verify

APP_ADDR = $$($(DEPLOYED) | awk '$$1=="App"{print $$2}')

# app/dist has to be the non-dev bundle for THIS chain, read off the build's own build.json rather than
# inferred from the order two targets happen to run in: a dev bundle on chain reads through its ?rpc=
# override and never reaches a wallet. `shared`'s `onchain-dapp` template at c2c9a14.
NONDEV_DIST = [ -f app/dist/build.json ] && jq -e '.dev == false and .chain == "$(CHAIN_ID)"' app/dist/build.json >/dev/null 2>&1 || \
  { echo "$@: app/dist is not a non-dev build for chain $(CHAIN_ID): run 'make dapp-nodev' and read its last line"; exit 1; }

# Writes both documents and points App at them, so the sender has to own App: the dev chain only. Where
# the vault owns App, the route is the three targets below.
chunks: ## Upload app/dist as gzipped SSTORE2 chunks and point App at them
	@$(NONDEV_DIST)
	@APP=$(APP_ADDR) forge script scripts/forge/Chunks.s.sol $(FORGE_SEND)

# `--app` explicitly, as `chunks` above already does: `chain-doc.mjs`'s own fallback lookup reads the
# broadcast log with a CREATE-only filter, which a salted deploy never matches.
chain-doc: ## Extract and hash the documents html() and request(["widget.js"]) return
	@node tools/chain-doc.mjs --app $(APP_ADDR) --rpc $(RPC) --chain $(CHAIN_ID)

# The vault route (decision 41), in order: `chunks-write` by any funded key, `upload-calldata` by every
# signer, and `upload-verify` once the vault has executed the batch it printed. No owner is involved in
# the first: a chunk does nothing until App names it. `--slow`, so each creation lands before the next
# is sent and a run that stops has written a prefix of the documents and nothing else.
chunks-write: ## Write both documents' chunks for an App the vault owns, and change nothing it serves
	@$(NONDEV_DIST)
	@forge script scripts/forge/Chunks.s.sol --sig 'write()' --rpc-url $(RPC) --broadcast --slow $(SEND_FLAGS)

# APP, POINTERS and WIDGET_POINTERS are required ON THE COMMAND LINE and `$(APP_ADDR)` is deliberately
# not used: a signer's checkout did not write the chunks and may not have deployed App, so there is no
# log to read. The page is built here by `dapp-nodev`, and the dev bundle is put back whatever happened,
# because `make serve`'s static server reads the same app/dist.
UPLOAD_CHECK = [ -n "$(APP)" ] && [ -n "$(POINTERS)" ] && [ -n "$(WIDGET_POINTERS)" ] || \
  { echo "$@: pass APP=0x... POINTERS=0x...,0x... WIDGET_POINTERS=0x... -- chunks-write prints the last two"; exit 1; }; \
  $(MAKE) --no-print-directory dapp-nodev || exit 1; \
  node tools/upload-calldata.mjs --chain $(CHAIN_ID) --app $(APP) --pointers $(POINTERS) --widget-pointers $(WIDGET_POINTERS) --rpc $(RPC)
upload-calldata: ## Check the chunks against this tree and print the vault's one batch (APP=, POINTERS=, WIDGET_POINTERS=)
	@$(UPLOAD_CHECK); rc=$$?; $(MAKE) --no-print-directory dapp; exit $$rc

upload-verify: ## After the vault executed it: does App serve this tree's page and widget? (same three)
	@$(UPLOAD_CHECK) --live; rc=$$?; $(MAKE) --no-print-directory dapp; exit $$rc

# The chunks are cut from the non-dev bundle; the dev one is rebuilt last because the static server
# reads the same app/dist.
deploy::
	@$(MAKE) --no-print-directory dapp-nodev
	@$(MAKE) --no-print-directory chunks
	@$(MAKE) --no-print-directory dapp
