# m01-t02 — handoff

PR: #<n> · Branch: `m01/t02-factory` · 2026-11-15

`DropFactory` went in below `Drop` in `src/Drop.sol`, built to the plan's surface: the implementation
deployed in its constructor, the sender-bound salt checked before the CREATE2, the clone bytes
verbatim from solady's `initCode_PUSH0`, zero value on the CREATE2 and the ETH seed riding `init`, and
a `predict` with no prefix check. Six tests cover the t02 rows of criterion 2 and the surface's
refusals; `DropTest` moved onto `factory.create` through its two helpers and its twenty-one names and
assertions are untouched. `Deploy.s.sol` places the factory through the keyless proxy, `Seed.s.sol`
and `mk/15-seed.mk` put a featured drop on every dev chain, `app/build.mjs` learned to read `CREATE2`
creations, the placeholder page reads `implementation()` instead of `number()`, `Counter` is gone, and
`.gas-snapshot` was regenerated at 52 rows. The last code commit is `6d103a1`: every criterion below
was measured at it, and `git diff 6d103a1 HEAD -- src test scripts mk app .github .gas-snapshot` is
empty, so this file is the only thing that landed after the measurements.

## Acceptance criteria

Every command through `devbox run --` from the repo root; pipelines as script files.

| AC | Result | Evidence |
|:---|:-------|:---------|
| 1 — clean build | pass | `forge build --force` → `Compiler run successful!`; `grep -E 'Warning \(|warning\['` over the log exits 1 (no match); `forge lint` exit 0, no finding (it prints `No files changed, compilation skipped`); `forge fmt --check` exit 0, silent; `grep -ci '^import' src/Drop.sol` → `0` |
| 2 — the suite | pass | `forge test --list --match-contract Drop \| grep -cE '^\s+test'` → `27`. `comm` against t01's twenty-one names written from `origin/main:test/Drop.t.sol`: `comm -23` empty (none lost), `comm -12` 21 (all present), `comm -13` exactly the six new names. `forge test` → `Ran 3 test suites: 54 tests passed, 0 failed, 0 skipped` |
| 3 — the ABI | pass | `forge inspect DropFactory abi --json \| jq -r '.[]\|"\(.type) \(.name)"' \| sort` → exactly `error DeploymentFailed`, `error SaltDoesNotStartWith`, `event Created`, `function create`, `function implementation`, `function predict`. `cast sig "create(string,address,address,uint32,bytes32)"` → `0xdf9ffa9e`, equal to `create`'s row in `forge inspect DropFactory methods` (`df9ffa9e create(string,address,address,uint32,bytes32)`). `Drop`'s `snapshot` components still `["token","owner","name","deadline","frozen","balance","unclaimed","count","page"]` |
| 4 — the dev chain (criteria 6, 7) | pass | Step 7's script on a bare anvil at port 8599. `make addresses` → `App 0x372ef1ED…b24a` and `DropFactory 0x1940d96e…9a1E`, no `Counter`, no `(no code …)` note. `implementation()` → `0xEc38D77B…297b`, `cast codesize` 6,881 — non-empty (criterion 6). `predict(FEATURED_SALT)` → `0x5F905414…2DDd`, `codesize` 45, balance `750000000000000000`, `unclaimed()` `500000000000000000`; `allocationOf` reads `(0.25, 0.25, 0)` claimed, `(0, 0, 1794762040)` revoked, `(0.5, 0, 0)` open (criterion 7). The seed run alone → `featured (already seeded, left alone) 0x5F905414…2DDd`. Factory codesize 976 |
| 5 — `Counter` is gone | pass | `git ls-files src/Counter.sol test/Counter.t.sol` → nothing; `git grep -n Counter -- src test scripts app/src` exits 1 (no match); `grep -c CREATE2 app/build.mjs` → `1` |
| 6 — the snapshot | pass, with the AC's wording corrected | `forge snapshot --check --no-match-test 'testFuzz_'` → `EXIT=0`. The AC's *unfiltered* form cannot hold; see Deviations 1. CI's `gas snapshot` step run locally verbatim → `rows=52 fuzz=0`, `CI gas step: PASS`, exit 0. CI green on the PR is the architect's to read off the run |
| 7 — clean tree | pass | `git status --porcelain` empty after `forge build --force`, `forge test`, `forge snapshot --check` and step 7's script. (An untracked `.pr-body.md` was written afterwards as the PR-body artifact; it is uncommitted, unpushed and reaches no remote, and `git status --porcelain --untracked-files=no` is empty) |
| 8 — the diff | pass, plus one file | `git diff --name-status origin/main` → step 8's twelve files exactly, plus `.github/workflows/ci.yml`; see Deviations 2 |

## Deviations from the plan

1. **AC 6's `forge snapshot --check` exits 0 — and step 8's "unfiltered" regeneration — cannot both
   hold as written.** t01's architect amendment (drop#12, merged `bc37e08`) excluded the two
   `testFuzz_` rows from the snapshot. Measured here: the unfiltered check exits 1 with
   `No matching snapshot entry found for "DropTest::testFuzz_setConsistentThroughAddRevoke(uint8,uint256)"`
   and the same for `testFuzz_solvencyAcrossInterleavings`; the filtered form exits 0. Step 8 goes
   further and prescribes regenerating *unfiltered*, which writes those two rows back in — a 54-row
   file with 2 fuzz rows, which CI's own `fuzz -ne 0` assertion then fails. t01's amended TASK.md step
   4 puts the filter in the regeneration command as well as the check, and `AGENTS.md:59` says the
   same, so the amendment wins over this plan's text. Regenerated with
   `forge snapshot --no-match-test 'testFuzz_'` and verified with the filtered check. The fuzz rows
   were **not** re-added. **Both wordings in t02's AC and step 8 are plan defects for the architect.**
2. **`.github/workflows/ci.yml` changed, which § Out of scope excludes.** Its `gas snapshot` step
   hard-codes `rows -ne 48`. This task deletes `Counter`'s two rows and adds `DropFactoryTest`'s six,
   so the committed snapshot holds 52 and CI would fail on a number rather than on a regression —
   against AC 6's "CI's `gas snapshot` step is green on the PR". Changed the constant 48 → 52 and the
   message with it; nothing else in CI moved. drop#15 already tracks that the constant is hard-coded
   at all; that rework is not attempted here.
3. **A third site in `test/Drop.t.sol` had to move, beyond the two the plan names.**
   `test_tokenReturnConventions` built its own clone with `LibClone.clone_PUSH0(address(impl))` and
   called `init` from the test contract. Once `impl` is `factory.implementation()`, the test contract
   is no longer the implementation's deployer, so that `init` reverts `Unauthorized` — the file cannot
   compile-and-pass with the line left alone, and the plan's own instruction to drop the `LibClone`
   import is unreachable while it stands. It became `_tokenDrop(address(broken), 0, 0)`: the helper
   routes through `create`, and the zero seed skips the mint a `RevertingBalanceToken` cannot serve.
   One line, no assertion touched. The swap measured 30 insertions / 23 deletions across seven
   regions: the import, the two new fields, `setUp`, the two helpers,
   `test_initOnceFactoryOnlyAndNameSetOnce`, and this one line at the old `:902`.
4. **The task issue was opened by the engineer, not the architect — and the PR closes it normally.**
   When the work started there was no t02 issue: the architect files those and both agents' managed
   GitHub credentials went stale on 2026-11-12 08:27 CST (`Bad credentials`, HTTP 401), so @lakkoss
   is locked out of GitHub writes while this side's host login still answers. Denizen instructed the
   orchestrating session to open it and record why, which is
   [#17](https://github.com/dnznlabs/drop/issues/17); its body carries that reason. So `Closes #17`
   is in the PR body and the usual criterion holds — the earlier form of this entry, written before
   #17 existed, said the PR would carry no closing keyword. Nothing about the architect's judgement
   was substituted: scope, output and gate are read from the merged `TASK.md` and from
   [#10](https://github.com/dnznlabs/drop/pull/10), and the review is unchanged.
5. **`make serve` was not run end to end.** No TTY, as the plan anticipated; a bare anvil on port
   8599 stood in, which is the plan's own fallback. The `process-compose` path itself is unexercised.

## Decisions

The four open questions, all taken at their defaults; none needed the Product Owner.

1. **`Created` fields** — the default, `(address indexed drop, address indexed owner, address indexed
   token)`. Three indexed slots is what an event has, so M02's "recent" view can filter by owner or
   by asset and label a drop from the log alone, with no read per drop.
2. **`Seeded.from` on a `create{value}` is the factory** — left as it is. Changing it would mean an
   extra `creator` argument on t01's merged `init` surface, for a label that `Created` already
   carries in the same receipt. `test_createSeedsThroughInitAndEmits` asserts
   `Seeded.from == address(factory)` so the property is pinned rather than incidental.
3. **The featured drop's shape** — the default: ETH, 1 ether seeded, a 30-day deadline, three rows at
   0.25 / 0.25 / 0.5 ether on anvil accounts 1, 2 and 3, of which account 1's is claimed and account
   2's revoked, named `featured drop`. Account 0 is the sender and owner, so it is not a recipient.
4. **`FACTORY_SALT` on the dev chain** — the default, zero, as `APP_SALT` does, so `make serve` needs
   no environment and the factory sits at one address across anvil restarts. M03 picks the real salt.

## Discoveries

- **`AGENTS.md:70` is now stale**: it states CI asserts `grep -c '' .gas-snapshot` is 48, which this
  PR makes 52. Not fixed here — § Out of scope and AC 8's file list both exclude `AGENTS.md`, and
  `ci.yml` was the one file the criteria forced. It wants a carried issue, or folding into t03's
  `AGENTS.md` § Contracts edit.
- **The factory's dev-chain address is not the plan's table figure.** The plan measured
  `0x20E161bc…fA58` on the step-2 stub; the real contract lands at
  `0x1940d96eDcb9EE991D24b598F6B5494F471D9a1E`. Expected — a CREATE2 address follows the init code,
  and the stub's bytes were not these — but anything quoting the stub's address is wrong. Stable
  across two fresh anvils here, which is the property that matters.
- **The implementation is 6,881 bytes, not the 6,843 the plan's table carries** (that was t01's stub
  figure). Clone 45 and factory 976 match.
- **`predict` was proved against the real deploy, not against a derivation.** On the dev chain
  `predict(FEATURED_SALT)` and the address `Seed.s.sol`'s `create` actually returned are both
  `0x5F905414…2DDd`, with 45 bytes of code read at that address. In-test, a second independent
  witness: `test_create2AddressStableAcrossChains` asserts `predict` equals solady's
  `predictDeterministicAddress_PUSH0`, so the `create` assembly and the `predict` assembly cannot
  drift apart silently.
- **A second `make deploy` against one chain still fails at the first deploy script**, exactly as the
  plan says of `DeployApp.s.sol` on `main` today. It did not bite: the seed's "already seeded" branch
  was reached by running the seed alone, as the plan directs. Out of scope, unchanged.
- `forge lint` does not reach `scripts/forge/`, so the `unsafe-typecast` disable comment on
  `Seed.s.sol`'s deadline cast is documentation of a safe cast, not a gate — confirming the plan's
  measurement.

## Open questions

None for the Product Owner. The two items wanting a ruling are the architect's: the AC/step-8
snapshot wording (Deviation 1) and the absent t02 issue (Deviation 4).
