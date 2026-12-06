# Ported from dnznlabs/rake mk/10-forge.mk at 2fd3111. `slither.config.json` holds the whole
# configuration, including `fail_on: pedantic`, so an untriaged result is a non-zero exit. The run is
# only green because `slither.db.json` carries one triage entry per row of `SECURITY.md` § Static
# analysis; the count check below holds the two together, since the database alone would stay green
# with a row missing or one extra. A CI step, not an enforced gate: the repo has no branch protection.
# Not part of `test`: Slither's compile runs `forge clean` and rebuilds `out/` without the test
# artifacts, so CI runs it last.
.PHONY: slither
slither: libs ## Static analysis: every result triaged in SECURITY.md
	@db=$$(jq length slither.db.json); rows=$$(grep -cE '^\| [0-9]+ \| ' SECURITY.md); \
	  [ "$$db" -eq "$$rows" ] || { echo "slither: slither.db.json has $$db entries, SECURITY.md $$rows rows"; exit 1; }
	slither .
