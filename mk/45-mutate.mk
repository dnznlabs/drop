# From dnznlabs/rake mk/10-forge.mk at a5ab262: the same two `slither-mutate` invocations, moved
# into tools/mutate.sh, which says why there are two and why the logs are written aside first. Not a
# CI step and not part of `test`: the oracle is the whole suite, about 17 s here, run once per
# compiling mutant, so a campaign takes hours. Every survivor gets a row in `SECURITY.md` § Mutation.
.PHONY: mutate
mutate: libs ## Mutation campaign over src/ (hours); logs land in audits/mutation/<sha>/
	tools/mutate.sh
