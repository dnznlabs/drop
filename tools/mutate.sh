#!/usr/bin/env bash
# `make mutate`: the two slither-mutate campaigns over src/, each log under audits/mutation/<sha>/
# behind a provenance header. Hours of wall time; run through devbox, from the repo root.
#
# Two runs because the tool mutates one contract per `Mutating contract` section over that
# contract's own line range, and drops the second contract declared in a shared file after listing
# it: `DropFactory` follows `Drop` in src/Drop.sol, so the second run names it alone.
#
# The tool `rmtree`s its --output-dir before it starts, so the second run writes its survivor
# sources to a sibling directory, and each log is written outside both while the tool runs and
# moved in afterwards. A `tee` into the output directory, as rake's target has it, writes to a file
# that is deleted under it.
#
# A killed run leaves a mutated file in src/: the tool edits in place and restores on the way out.
# Check `git status src` before trusting the tree. `forge test` rewrites snapshots/*.json under each
# mutant, so they are restored at the end.
set -u
sha=$(git rev-parse --short HEAD)
full=$(git rev-parse HEAD)
dir=audits/mutation/$sha
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if git diff --quiet origin/main -- src; then same="src/ byte-identical to origin/main"; else same="src/ differs from origin/main"; fi

run() { # log name, contract names, output dir, title suffix
  local start s e rc
  start=$(date -Iseconds); s=$(date +%s)
  slither-mutate src --test-cmd 'forge test' --contract-names "$2" \
    --timeout 300 --output-dir "$3" -v > "$tmp/$1" 2>&1
  rc=$?; e=$(date +%s)
  mkdir -p "$dir"
  {
    echo "# slither-mutate campaign$4 — drop"
    echo "commit:         $sha ($full)"
    echo "branch:         $(git branch --show-current) ($same)"
    echo "command:        slither-mutate src --test-cmd 'forge test' --contract-names $2 --timeout 300 --output-dir $3 -v"
    echo "slither:        $(slither --version)"
    echo "forge:          $(forge --version | head -1)"
    echo "host:           $(uname -sr) $(uname -m), $(nproc) cpus"
    echo "started:        $start"
    echo "wall time:      $((e - s)) seconds"
    echo "finished:       $(date -Iseconds)"
    echo "exit:           $rc"
    echo
    cat "$tmp/$1"
  } > "$dir/$1"
}

run campaign.log Drop,DropFactory,App "$dir" ""
run campaign-factory.log DropFactory "$dir-factory" " (supplementary: DropFactory)"
git checkout -- snapshots
git status --short src
