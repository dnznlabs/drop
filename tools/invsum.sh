#!/usr/bin/env bash
# Sum the invariant suite's per-run counts into one table per configuration: for each entry point,
# how many times the fuzzer drew it, how many of those calls the drop accepted, refused, and how many
# the handler skipped (freeze and renounce are drawn once in 64). Run one property per configuration
# so each line is one run of one campaign:
#
#   rm -f out/invsum.log
#   INV_SUMMARY=1 devbox run -- forge test --match-path 'test/invariant/*' --match-test invariant_conservation
#   tools/invsum.sh
set -euo pipefail
log=${1:-out/invsum.log}
[ -s "$log" ] || { echo "no $log: run the suite under INV_SUMMARY=1 first" >&2; exit 1; }
awk '
BEGIN {
  # Positional, in the handler selector order: a new handler function is added here in its place.
  split("add set revoke claim claimFor credit seed sweep setOperator freeze transferOwnership acceptOwnership warp", name, " ")
}
{
  cfg = $1; runs[cfg]++
  for (i = 1; i <= 13; i++) {
    split($(i + 1), c, "/")
    d[cfg, i] += c[1]; a[cfg, i] += c[2]; r[cfg, i] += c[3]; s[cfg, i] += c[4]
  }
  if ($15 == "frozen") fz[cfg]++
  if ($16 == "renounced") rn[cfg]++
  if ($17 == "swept") sw[cfg]++
  if ($18 == "past") ps[cfg]++
}
END {
  for (cfg in runs) {
    printf "\n%s: %d runs, %d ended frozen, %d renounced, %d swept past the deadline, %d ended past it\n", cfg, runs[cfg], fz[cfg], rn[cfg], sw[cfg], ps[cfg]
    printf "%-18s %8s %8s %8s %8s\n", "entry point", "drawn", "accepted", "refused", "skipped"
    for (i = 1; i <= 13; i++)
      printf "%-18s %8d %8d %8d %8d\n", name[i], d[cfg, i], a[cfg, i], r[cfg, i], s[cfg, i]
  }
}' "$log"
