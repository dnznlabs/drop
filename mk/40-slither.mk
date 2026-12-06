# Ported from dnznlabs/rake mk/10-forge.mk at 2fd3111. `slither.config.json` holds the whole
# configuration, including `fail_on: pedantic`, so an untriaged result is a non-zero exit. The run is
# only green because `slither.db.json` carries one triage entry per row of `SECURITY.md` § Static
# analysis; the two move together in the same PR. Not part of `test`: Slither's compile runs
# `forge clean` and rebuilds `out/` without the test artifacts, so CI runs it last.
.PHONY: slither
slither: libs ## Static analysis gate: every result triaged in SECURITY.md
	slither .
