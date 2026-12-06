APP_PORT ?= 3000
export APP_PORT

.PHONY: dapp dapp-nodev

# The featured drop's address is derived on the page from this salt rather than substituted as an
# address: one salt, one `predict(bytes32)`, and the same bundle finds it on every chain it reaches.
# The strict salt is for the dev host page only (app/src/host.html), which never ships.
# The page's footer names the commit it was built from (decision 30). `app/commit.mjs` refuses to
# name HEAD for a tree that is not HEAD, and the build then stops instead of printing a hash that
# lies. The dev bundle never ships and neither does anything built for a dev chain, so those name
# HEAD with a warning: `make serve` has to start on the edits somebody is trying out.
COMMIT_FLAGS =
ifneq ($(filter $(CHAIN_ID),31337 31338),)
COMMIT_FLAGS = --dev
endif

dapp: ## Build app/dist against the deployed addresses, dev overrides kept
	@c=$$(node app/commit.mjs --dev) || exit 1; \
	node app/build.mjs --dev --chain $(CHAIN_ID) --set FEATURED_SALT=$(FEATURED_SALT) --set STRICT_SALT=$(STRICT_SALT) --set COMMIT=$$c

dapp-nodev: ## Same, without the dev overrides: the bundle that ships
	@c=$$(node app/commit.mjs $(COMMIT_FLAGS)) || exit 1; \
	node app/build.mjs --chain $(CHAIN_ID) --set FEATURED_SALT=$(FEATURED_SALT) --set STRICT_SALT=$(STRICT_SALT) --set COMMIT=$$c

test::
	node --test test/*.test.mjs

clean::
	rm -rf app/dist app/chain

deploy::
	@$(MAKE) --no-print-directory dapp
	@echo "dapp: http://localhost:$(APP_PORT)/?rpc=$(RPC)&from=$(SENDER)  (dev build: no wallet needed)"
