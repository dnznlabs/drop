# Security

> **Purpose:** Security posture for Drop's contracts and page: how to report a problem, the review
> and the disposition of every finding it made, who is trusted with what, the properties the suite
> holds, the shapes a drop has on purpose, what an ETH claim needs from the wallet it pays, the
> disposition of every static-analysis result and every surviving mutant, and what was not reviewed.

## Reporting a vulnerability

Report it privately, through this repository's **Security** tab → **Report a vulnerability**
(GitHub's private vulnerability reporting). Only the maintainers see the report. Please do not open
a public issue or pull request for a security problem.

Say which contract or page, on which chain, and what you saw; a transaction hash or a failing test
is the fastest route to an answer. There is no bug bounty.

## Review status

**No external audit has been performed.** The review of record is this project's two-model agent
review, with Slither, a stateful invariant suite and a mutation campaign, closed out at `09a654c`
(§ The reviewed commit), which is the source deployed on Ethereum, Base, Sepolia and Base Sepolia.
Three $1 AI reviews of the mainnet contracts by One Dollar Audit were commissioned and landed on
2026-12-13; their reports are linked from [#133](https://github.com/dnznlabs/drop/issues/133). None
of them is a professional audit either. **Their findings have not been triaged yet**
([#135](https://github.com/dnznlabs/drop/issues/135)). Every finding of the review of record is fixed, accepted with its reason, or rejected with its
reason, below.

## Prior reviews

**Date:** 2026-12-08
**Method:** two-model agent review — in the method's own words, "several independent adversarial
reviews of the same code, captured separately, then reconciled"
([`audits/README.md`](audits/README.md) § What an audit here is, and is not). Codex `gpt-5.6-sol`
and Claude `claude-opus-5-5`, one pass each of `pashov/skills` `solidity-auditor` at `f6c7f0d`, run
blind in a bubblewrap sandbox, reconciled by a third pass and graded against a known answer. It is
not an audit by a firm, and this file never calls it one.
**Scope commit:** `8dd1aaa` (§ The reviewed commit)
**Scope:** `src/Drop.sol`, `src/App.sol`, `scripts/forge/Deploy.s.sol`,
`scripts/forge/DeployApp.s.sol` ([`audits/SCOPE`](audits/SCOPE), decision 36); the front-end pass
separately read the eight files of [`audits/SCOPE.frontend`](audits/SCOPE.frontend)
**Result:** 9 distinct findings, in `AUDIT.md`'s own severities: **0 Critical, 0 High, 3 Medium,
2 Low, 4 Informational**. Front end: 26 distinct findings, **1 High, 9 Medium, 15 Low, 1 Info**.
**Full reports:** [`audits/2026-12-08/AUDIT.md`](audits/2026-12-08/AUDIT.md) and
[`audits/2026-12-08/frontend/AUDIT.md`](audits/2026-12-08/frontend/AUDIT.md)

**Re-run:** the same method on m03-t05's fixes at `787c39c` (tag `audit-2026-12-08-t05`): 13
contract findings, **0 above Low** (7 Low, 6 Informational), and 18 front-end findings, **3 Medium,
14 Low, 1 Info**, most of them earlier findings under new numbers. Two were new and real, and both
are fixed: § Re-run — disposition.
**Full reports:** [`audits/2026-12-08-t05/AUDIT.md`](audits/2026-12-08-t05/AUDIT.md) and
[`audits/2026-12-08-t05/frontend/AUDIT.md`](audits/2026-12-08-t05/frontend/AUDIT.md)

**Close-out:** the same method on the final `main`, `09a654c` (tag `audit-2026-12-09`), after the
re-run's fixes: 15 contract findings, **all Low**, none both new and confirmed; 19 front-end findings,
**1 Critical (R-26, the gateway), 4 Medium, 14 Low**, and 8 nits. Nothing is fixed after it: four
front-end defects that move no funds are carried to M04 as #86, R-26 as #88, and every other row
is an earlier finding or held for the reason given: § Close-out — disposition.
**Full reports:** [`audits/2026-12-09/AUDIT.md`](audits/2026-12-09/AUDIT.md) and
[`audits/2026-12-09/frontend/AUDIT.md`](audits/2026-12-09/frontend/AUDIT.md)

A paid external review is an M05 go/no-go input, not a gate here (decision 16).

---

## Findings — disposition

**9 findings in [`AUDIT.md`](audits/2026-12-08/AUDIT.md), 9 rows**, in its order. Two are
accepted and are m03-t05's; the rest are held by a ruling or a known shape, or rejected with the
reason.

| ID | Severity | Contract change | Mitigation |
|:--|:--|:--|:--|
| F1 | Medium | `accepted → m03-t05`, `credit`'s side only | A fee-on-transfer token is unsupported and undetected (§ Known shapes, ROADMAP § Not on the roadmap). `credit` measures its own pull and refuses one that delivers less than `amount` (`test_aSurplusDoesNotCoverAShortCredit`); a whole-balance check alone let a surplus make up the shortfall, which the re-run at `787c39c` found (`audits/2026-12-08-t05/AUDIT.md` finding 1). The outbound side is F3 |
| F2 | Medium | `accepted → m03-t05` | `credit` checked only the `uint128` bound, so after a post-deadline `sweep` it added debt to a drop that already owed more than it held, and older rows claimed the new funds first. `credit` now reads solvency as `add` and `set` do |
| F3 | Medium | `none needed` | The same unsupported token class as F1, on `_claim` and `sweep`; a plain ERC-20 moves what it is asked. § Known shapes; ROADMAP § Not on the roadmap, inheriting `rake` decision 23 |
| F4 | Low | `none needed` | Rebasing tokens, the same class and the same ruling as F3. Solvency is read when the table is written, never re-read on a claim |
| F5 | Low | `accepted → m03-t05` | A call to an address with no code answers `(true, "")`, which `_pull` and `_push` read as a no-return token's success. An empty answer now counts only from a token with code |
| F6 | Informational | `none needed` | Decision 3 and `sweep`'s NatSpec; § Known shapes. `test_sweepBoundedBeforeDeadlineUnboundedAfter` |
| F7 | Informational | `none needed` | Decision 26; § Known shapes. `test_implementationRejectsEthCloneSeedsUnderStipend` |
| F8 | Informational | `rejected` | A batch fails whole on a row someone else's transaction changed first, and is re-sent; the only cost is a transaction. An operator is owner-set, and a recipient claiming before a `revoke` lands is taking what it was owed. Decision 28 |
| F9 | Informational | `rejected` | A `set` or `credit` that re-opens a revoked row clears `revokedAt` by design (`docs/REFERENCE.md`, `Account`); `credit` is an owner-set operator's, and an owner who wants a row closed for good freezes after revoking. `test_revokeThenSetRelists` |

---

## Front end — disposition

**26 findings in [`frontend/AUDIT.md`](audits/2026-12-08/frontend/AUDIT.md), 26 rows**, in its
order: 1 High, 9 Medium, 15 Low, 1 Info. Each accepted row is m03-t05's, and its fix carries the
two things `audits/prompts/frontend-leg.md` makes every finding name: a node test that fails on
`8dd1aaa`, and the browser steps in that finding's entry in the leg report. m03-t05 fixed every
accepted row in `1ee3e9a`, each with its node test; the browser steps are still to run.

| ID | Severity | Change | Mitigation |
|:--|:--|:--|:--|
| R-01 | High | `accepted → m03-t05` | The page opens a drop only where `eth_getCode` is the 45-byte PUSH0 clone of `CFG.impl`, which the build computes from the factory and `Drop`'s creation code; and `Eth.dec` refuses a reply shorter than the words it reads instead of zero-filling. The widget's decoder was already bounded; it has no clone check (no keccak, no implementation, 287 bytes of budget), and the host chooses its address. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-01: code that is not this factory's clone is foreign…” |
| R-02 | Medium | `accepted → m03-t05` | `ext()` and `cp()` escape every value they interpolate, and a log topic or account that is not 20 bytes of hex is refused before it is shown. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-02: a malformed address or hash reaches no attribute or URL…” |
| R-03 | Medium | `rejected` | A visitor's seed into any drop becomes surplus its owner may sweep, vault view or not; the copy does not change what seeding a stranger's drop means. The view only turns the owner's writes into calldata |
| R-04 | Medium | `accepted → m03-t05` | The page reads `eth_getCode` and `implementation()` at `CFG.factory` at boot and refuses the factory when it holds no code or another implementation. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-04: a factory with no code, or another implementation, is refused at boot” |
| R-05 | Medium | `accepted → m03-t05` | The page derives the CREATE2 address itself and refuses when `predict()` disagrees; after a create it opens the address the receipt's `Created` log names. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-05: the address is computed from the factory and the implementation…” |
| R-06 | Medium | `accepted → m03-t05` | The paste editor refuses a mixed-case address whose EIP-55 checksum fails, as every single-address field already does. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-06: a mixed-case address whose checksum fails is refused by every paste” |
| R-07 | Medium | `accepted → m03-t05` | Add, Set and Revoke send only while the textarea holds the text their rows were parsed from (`fresh()`), and refuse by name otherwise. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-07: a batch refuses to send once the paste has changed…” |
| R-08 | Medium | `accepted → m03-t05` | `load older` and `mine` ask the wallet's `eth_chainId` first: on another chain the press reads the page's endpoint, and `mine` is refused by name. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-08: the mine scan refuses a wallet on another chain; `wallet-first-read`: a wallet on another chain does not answer the press” |
| R-09 | Medium | `accepted → m03-t05` | `app/build.mjs` refuses a contract name created by more than one broadcast log on a chain. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-09: a contract two broadcast logs create is refused…” |
| R-10 | Medium (conditional) | `rejected` | `App`'s address is CREATE2 through the keyless proxy over init code that carries the owner (`DeployApp.s.sol`, decision 41), so whoever places it on another chain places this code owned by the Ops vault; only the vault can point it at a document |
| R-11 | Low | `accepted → m03-t05` | `app/build.mjs` checks each substituted value against its kind (an address, a decimal chain id, a hex commit, a block number) before it splices it. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-11: a substituted value that is not its shape is refused” |
| R-12 | Low | `rejected` | `claim`, `claimFor` and `revoke` act on the row as it is when they land, and no one receives less than the contract owes them; a landed write re-reads the drop (`Model.settle`) |
| R-13 | Low | `accepted → m03-t05` | `Eth.dec` bounds an array's length by the bytes that carry it, as `widget.js`'s decoder does; `decimals()` above 77 is treated as unknown. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-13: a dynamic length longer than the data is refused…; R-18” |
| R-14 | Low | `rejected` | The editor refuses a repeat on purpose: it is almost always a paste mistake, and the contract's rule (decision 28) is for scripts. The page's docs describe the contract, not the editor |
| R-15 | Low | `rejected` | Past the first page the preflight refuses with `AlreadyListed` as a sentence before anything is sent (`tx()`); nothing is lost but the press |
| R-16 | Low | `accepted → m03-t05` | Salt numbers are parsed as `BigInt` and bounded to 96 bits. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-16: the salt number is read exactly and bounded to 96 bits” |
| R-17 | Low | `accepted → m03-t05`, the bidi strip | Reverse names pass through `esc`'s bidi strip. Normalising a forward name (ENSIP-15) needs a table the page does not carry: `rejected`, the address is always shown beside a name. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-17: a resolved name is written without its bidi controls” |
| R-18 | Low | `accepted → m03-t05`, decimals | A failed `decimals()` read shows raw base units, as the widget does, never a guessed 18. The symbol is the token's own, and the token's address is on the drop page. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-18: a token whose decimals() did not answer…” |
| R-19 | Low | `accepted → m03-t05` | `Model.chunk` refuses a size below 1, so a cap of 0 is an error and not a hang. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-19: a batch cap below one is refused…” |
| R-20 | Low | `accepted → m03-t05`, the chain | The widget asks `data-rpc` for `eth_chainId` and refuses a mismatch, as it does a wallet. `data-link` is the host's own page's choice: `rejected`. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-20: the widget's data-rpc is asked its chain…” |
| R-21 | Low | `accepted → m03-t05` | Claim age and revoked amount come from the latest matching log. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-21: a row revoked or claimed twice shows its latest log” |
| R-22 | Low | `accepted → m03-t05` | A row whose amount carries a thousands separator is refused by name. Fixed in m03-t05, `1ee3e9a`; `test/fixes.test.mjs` “R-22: a third field on a line…” |
| R-23 | Low | `rejected` | The wallet signs from the account it shows; a send from another account is the wallet's to show, and the preflight's `from` is the page's account |
| R-24 | Low | `rejected` | Decided (AGENTS.md § The dapp): an idle dev chain is behind the wall clock and a moved one ahead, and the contract judges by `block.timestamp`; on a public chain the two agree within a block |
| R-25 | Low (unverified) | `none needed` | `_amount` refuses anything wider than `uint128` with `BadEntry`, and the preflight shows it as a sentence (`test_badEntry`) |
| R-26 | Info | `none needed` | A limit of the hosting model: a gateway that alters the bytes can serve any document. What a visitor is promised instead is § Threat model § What a visitor is promised (decision 45) |

---

## Re-run — disposition

**31 findings in the re-run's two reports, 31 rows**, in their order; `C-` is the contract report's number. Two are accepted and fixed on
m03-t05's branch after the run, each with a test that fails at `787c39c`; every other row is an
earlier finding under a new number, or a new one held for the reason given.

| ID | Severity | Change | Mitigation |
|:--|:--|:--|:--|
| C-1 | Low | `accepted`, fixed | F1's `credit` side was not closed: `_solvent` compares the whole balance, so a surplus made up a short delivery. `credit` now measures what its own pull delivered (`e8deca2`; `test_aSurplusDoesNotCoverAShortCredit`) |
| C-2 | Low | `none needed` | F3, as above |
| C-3 | Low | `none needed` | A token issuer blacklisting a recipient after the owner freezes a drop with no deadline. That recipient cannot be paid by any route; `freeze` is one-way by its NatSpec, and the deadline is the owner's way out of it (decision 3) |
| C-4 | Low | `none needed` | F7, as above |
| C-5 | Low | `none needed` | F6, as above |
| C-6 | Low | `none needed` | F4, as above |
| C-7 | Low | `none needed` | The salt binds the creator's address, and "the same creator" in `create`'s NatSpec is whoever holds that address on each chain; for an EOA that is one party. A smart-wallet creator deploying on a new chain deploys its own wallet there first |
| C-8 | Info | `none needed` | Operators are the owner's list and survive a transfer by design; `credit` costs the operator its own funds. A new owner reads the list (`OperatorSet` logs, the operators accordion) and clears it |
| C-9 | Info | `rejected` | F9, as above |
| C-10 | Info | `rejected` | F8, as above |
| C-11 | Info | `none needed` | A rounding token short by a wei is refused, which is the intended answer to a token class the drop does not support (§ Known shapes) |
| C-12 | Info | `none needed` | Needs the owner and an operator acting together, and moves an operator's own credit into the owner's surplus; no third party is touched |
| C-13 | Info | `none needed` | A revoke in the one second in 2^32 where the stamp wraps to zero leaves the row unmarked, first in 2106; no funds move |
| FE-1 | Medium | `accepted`, fixed | A log topic reached `wctl`'s attributes unescaped. `topicAddr` now throws on anything but twelve zero bytes and twenty bytes of hex, and `wctl` escapes its attributes (`310c956`; `test/fixes.test.mjs` “FE-1: a log topic that is not an address throws…”) |
| FE-2 | Medium | `none needed` | R-26, as above |
| FE-3 | Medium (conditional) | `rejected` | R-10, as above |
| FE-4 | Low | `rejected` | R-12, as above; a stale sweep or revoke is refused by the preflight or lands on the row as it is |
| FE-5 | Low | `none needed` | Needs control of the publisher's build inputs, which already choose every byte the page ships; the boot check (R-04) is defence against a wrong build, not a hostile one |
| FE-6 | Low | `rejected` | The wallet is the signer the user chose and can already sign anything; a false hash misreports a status line, and a landed write re-reads the drop |
| FE-7 | Low | `none needed` | The address a forged receipt names must still pass the clone check (R-01) before the page opens it |
| FE-8 | Low | `rejected` | R-01's widget half, as above: no keccak and no budget for a clone check in the widget |
| FE-9 | Low | `rejected` | R-17's normalisation half, as above |
| FE-10 | Low | `none needed` | With `decimals()` unanswered the row preview already says “base units” before anything is sent (R-18) |
| FE-11 | Low | `none needed` | R-25: `_amount` refuses anything wider than `uint128` and the preflight shows `BadEntry` as a sentence |
| FE-12 | Low | `none needed` | Needs a lying endpoint; it misinforms the operators line and moves nothing, since a removal is a transaction the owner sends and the chain refuses or applies |
| FE-13 | Low | `none needed` | A mismatched build fails closed at boot (R-04); `RUNBOOK.md`'s upload is checked against each signer's own build |
| FE-14 | Low | `rejected` | The wallet's confirmation names the network it will send on |
| FE-15 | Low | `none needed` | Needs another bug to matter; the document is served by a gateway (R-26). M04 added the CSP anyway (decision 45): § Threat model § The page's Content-Security-Policy |
| FE-16 | Low | `rejected` | R-14, as above |
| FE-17 | Low | `none needed` | `SUPPORT` is a fixed address with Rake's code on each chain it is set for, and a send through it goes through `tx()`'s preflight |
| FE-18 | Info | `none needed` | Nits. Item 6 is not a disagreement: 69,043 is `add`'s execution gas per entry and 69,643 adds calldata (`docs/REFERENCE.md` § Gas) |

---

## Close-out — disposition

**34 findings in the close-out's two reports, 34 rows**, in their order, and one for the nits;
`CO-` is the contract report's entry, `CF-` the front end's section 2.n. None is fixed after the
run, so `09a654c` is the reviewed commit. Four front-end rows are accepted and carried to M04 as
[#86](https://github.com/dnznlabs/drop/issues/86), none moving funds, and fixed there before the
first upload, each with a node test that fails without it; CF-1 (R-26) is carried as
[#88](https://github.com/dnznlabs/drop/issues/88).

| ID | Severity | Change | Mitigation |
|:--|:--|:--|:--|
| CO-1 | Low | `none needed` | F4, as above |
| CO-2 | Low | `none needed` | F3, as above |
| CO-3 | Low | `none needed` | F6, as above |
| CO-4 | Low | `none needed` | F7, as above |
| CO-5 | Low | `none needed` | § Known shapes: a token sent to `predict(salt)` before an ETH `create` is stranded |
| CO-6 | Low | `none needed` | § Known shapes: a renounced drop has no push path (decision 27) |
| CO-7 | Low | `none needed` | C-12, as above: the owner and its operator acting on the operator's own credit |
| CO-8 | Low | `rejected` | F8, as above |
| CO-9 | Low | `rejected` | F9, as above |
| CO-10 | Low | `none needed` | A token whose `transfer` returns nothing and moves nothing is a broken token the owner chose; the drop supports no-return tokens and cannot tell one that lies (§ Known shapes) |
| CO-11 | Low | `none needed` | C-11, as above |
| CO-12 | Low | `none needed` | `RUNBOOK.md` step 1d executes `TSTORE` and `TLOAD` on each chain before anything is sent, and stops where it fails |
| CO-13 | Low | `none needed` | C-7, as above |
| CO-14 | Low | `none needed` | C-13, as above |
| CO-15 | Low | `none needed` | `transferOwnership(owner)` clears a pending transfer by its NatSpec, the event is `OwnershipTransferStarted(owner, owner)`, and `pendingOwner()` reads zero |
| CF-1 | Critical (conditional) | `accepted` | R-26, as above. Decision 45 states the boundary, publishes each upload's sha256 and adds a CSP: § Threat model § What a visitor is promised. #88 |
| CF-2 | Medium | `rejected` | R-01's widget half and FE-8, as above; the docs route mounts the address its own URL names, under a caption that names it |
| CF-3 | Low | `none needed` | Needs a lying page endpoint and a visitor who seeds a stranger's drop; R-26 and FE-12, as above |
| CF-4 | Low | `none needed` | Needs control of the build inputs; FE-5 and FE-13, as above |
| CF-5 | Medium | `none needed` | FE-17, as above |
| CF-6 | Medium | `accepted → M04` | The widget painted whichever read returned last. Each render now takes a generation per element and only the newest paints or fails (`app/src/widget.js` `render`); `test/fixes.test.mjs` CF-6. #86 |
| CF-7 | Low | `rejected` | R-14, as above |
| CF-8 | Low | `rejected` | R-15, as above |
| CF-9 | Low | `rejected` | R-23, as above |
| CF-10 | Low | `accepted → M04` | `--set CHAIN_ID` could disagree with the chain the build read. `app/build.mjs` now refuses one that differs from `--chain`, so the addresses, the page and `build.json` name one chain; `test/fixes.test.mjs` CF-10. #86 |
| CF-11 | Medium (unverified) | `rejected` | `init` refuses a zero owner with `BadEntry` (`src/Drop.sol:153`), and `credit` refuses a token with no code (F5), so no seed is locked |
| CF-12 | Low | `none needed` | FE-7, as above |
| CF-13 | Low | `none needed` | FE-13, as above: a mismatched build fails closed at boot |
| CF-14 | Low | `none needed` | FE-12, as above: a lying endpoint misinforms the page and moves nothing |
| CF-15 | Low | `rejected` | FE-14, as above |
| CF-16 | Low | `accepted → M04` | Vault calldata was copied without the drop it targets. The copy line and the clipboard fallback now print the drop's full address beside it (`copyCalldata`); `test/fixes.test.mjs` CF-16. #86 |
| CF-17 | Low (unverified) | `none needed` | `init` refuses any caller but the factory, once (`src/Drop.sol:152`), so a clone made elsewhere has no owner and cannot be initialised |
| CF-18 | Low | `none needed` | `app/commit.mjs` refuses a tree that is not `HEAD` for a public chain (decision 30) |
| CF-19 | Low | `accepted → M04` | The home route errored when the featured drop was missing, foreign or unreadable. It now renders the landing with the reason in the featured block, and a drop's own route still refuses (`routeIn`); `test/fixes.test.mjs` CF-19. #86 |
| CF-nits | nit | `none needed` | No security consequence, by leg 2's own account |

---

## Threat model

Who can act on a drop, with what, and what each is trusted not to do. Derived from `src/Drop.sol`
and `docs/REFERENCE.md` at the reviewed commit; the tests that hold each line are in § Invariants
the suite holds.

| actor | can | cannot | trusted to |
|:--|:--|:--|:--|
| **a recipient** | `claim()` its own row, once per amount listed; refuse an ETH payment, which leaves its own row claimable | touch another row; claim more than its row; claim from a strict drop past its deadline | nothing |
| **the drop's owner** | `add`, `set`, `revoke`, `claimFor` (pays the listed address), `setOperator`, `freeze`, `sweep` the surplus (the whole balance once past the deadline), `transferOwnership` (two-step) or renounce | list more than the drop holds (`Underfunded`); lower a row below what it has claimed; edit after `freeze`; pay a row to anyone but its address | not to revoke or sweep what it promised, until it freezes. **`freeze` is the trust signal** (decision 10): no timelock, and a frozen drop's table and operators cannot move while claims continue |
| **an operator** | `credit` a row, with the funds attached in the same call (decision 25) | remove or lower anything; credit a frozen drop; credit without paying | nothing beyond its own funds: an operator's power is additive and pre-paid |
| **a stranger** | send ETH to an ETH drop (`Seeded`) or tokens to any drop; read everything; create its own drops | `claimFor` anyone (decision 27); `init` a clone; use another sender's salt (`SaltDoesNotStartWith`, decision 11) | nothing |
| **the factory's caller** | create a drop at `predict(salt)` under a salt prefixed with its own address, naming any owner, token, deadline and `strict` | reach an address another sender owns; re-init a drop | to choose a well-behaved token: fee-on-transfer and rebasing tokens are unsupported and undetected (§ Known shapes) |
| **the token** | anything its own code does, to the drop that holds it | affect a drop holding another asset | to move exactly the amount asked, and to answer `balanceOf` honestly |
| **`App`'s owner** (the Ops vault, decision 41) | replace the served page and widget, and `setVersion`, until `lock()`; `lock()` | change a document after `lock()`; point at a pointer with no bytes | not to serve a hostile page. `lock()` is not called at launch (decision 14) |
| **the page's reader** | load the page from `App` through a gateway, and sign what it asks | — | nothing; but they trust the gateway they chose to deliver `App`'s bytes unaltered (§ What a visitor is promised), and the chain's `PUBLIC_RPC` for every read (§ Front end — disposition) |

**The page has no server behind it.** It is served from `App` through gateways, `drop.dnzn.dev`
among them, none of which holds a copy of the page, so nobody at this project can change what a reader is shown except `App`'s owner, through the vault, by
pointing at a new document. That cuts both ways: a fix is a new upload and a vault proposal, never a
hotfix, and an upload is final once `lock()` is called.

### What a visitor is promised

Decision 45, closing [#88](https://github.com/dnznlabs/drop/issues/88) (CF-1, R-26). The statement,
as `README.md` and `#/docs` carry it wherever they give the page's address:

> A gateway can alter the page it delivers, so you are trusting the one you use. `drop.dnzn.dev` is
> static files that read the contract in your browser, and each upload's sha256 is published to
> compare against. A `web3://` client, or a gateway you run yourself, trusts only the endpoint it
> reads the chain through.

What backs each part:

- **The boundary is the gateway the visitor chose.** A gateway can alter the document or inject a
  script ahead of it, and a script that runs first owns the page: it can rewrite the page's own
  boot check (R-04) along with everything else. No byte in `app/` moves that, so it is stated
  rather than fixed, as `rake` decision 53 states it for `rake`.
- **`drop.dnzn.dev` is DNZN's deployment of [gw44](https://github.com/dnznlabs/gw44)** (decision
  44): three static files on GitHub Pages, deployed from this repository by the workflow `rake`
  calls, pinned (M04 criterion 6). Its service worker reads `html()` from the chain in the
  visitor's browser and serves those bytes unchanged, with response headers of its own only
  (`frame-ancestors 'self'`, `no-store`, `nosniff`); no server of ours sees or rewrites them.
  Trusting it is trusting that workflow, GitHub Pages and the DNS record.
- **Each upload's sha256 is published** in `RUNBOOK.md` § Uploads, per chain, for `html()` inflated
  and for `widget()`, with the command that reproduces it from the chain. A visitor who runs it
  compares what the chain holds with what was published, without the gateway.
- **The paths with no gateway in them** are a native `web3://` client, which reads `App` itself, and
  a gateway the visitor runs, `gw44` included. Both still take the word of the RPC endpoint they read
  the chain through for what `html()` returns, as the reader row above says; `rake` decision 53
  removes the gateway operator from the path and nothing more.
- **The document carries a CSP** (below). It narrows what a script that was not built into the page
  can do; it does not authenticate the page, since a gateway that rewrites the document can rewrite
  the policy too.

### The page's Content-Security-Policy

FE-15, decision 45. `app/build.mjs` writes it into every bundle that ships, as a `<meta http-equiv>`
first in `<head>`, because `html()` returns bytes and no headers; `app/csp.mjs` says what each
directive is for and `test/csp.test.mjs` holds its shape. `default-src 'none'`; `script-src` is the
sha256 of each built inline script and nothing else; `connect-src` is the `PUBLIC_RPC` origins the
page fetches; `style-src 'unsafe-inline'`, since the solvency bar's widths are `style` attributes;
`img-src data:`; `base-uri` and `form-action` `'none'`. A dev bundle carries none.

**It takes effect through `App`'s bootstrap**, measured 2026-12-10 in Chromium 158.0.8127.88
(headless, through `playwright-core`), which is what decision 45 required before it was claimed:

- `tools/csp-probe.mjs` wraps a document in the bootstrap's exact bytes (`src/App.sol` `html()`),
  with a policy that allows one of its two scripts by hash and one `connect-src` origin. Served
  directly and through `document.write` (gw44's no-worker path), the allowed script ran, the other
  was refused, a `fetch` to another origin was refused, and a script added after load was refused.
- The shipped bundle, uploaded to an anvil with `make deploy` and loaded from the `html()` the chain
  returned, through the same bootstrap: the landing with the featured drop, a drop's page, `#/create`
  and `#/docs#widget` with both widget forms rendered with no page error and no refusal but the
  browser's own `favicon.ico` request; a script added after load was refused.

**What it does not do.** The bootstrap runs before the policy exists, and so does any script a
gateway puts in the outer document; the policy then bounds what such a script can reach, not
whether it runs. Firefox and Safari are not measured here: criterion 9's desktop and phone runs are
the first readings there, and the policy fails closed only in the sense that a browser ignoring it
runs the page as before. A wallet's provider is injected before the swap and talks to its extension,
not through `connect-src`, so no wallet is affected by it, which criterion 9's wallet session confirms.

---

## Invariants the suite holds

From `devbox run -- forge test --list --json` at the reviewed commit: **153 tests** in fifteen
contracts — `AppTest` 34, `DropTest` 19, `DropMutationTest` 13, `DropGasTest` 12, `DropFactoryTest` 7,
`DropGuardsTest` 7, `DropStrictTest` 7, `ClaimGasTest` 5, `ChunksTest` 4, `DropPageGasTest` 4,
`DropPageCapTest` 1, and the four invariant contracts at 10 each. Grouped by the property each holds.

**The table** (decisions 1, 23, 28) — `test_addExistingReverts`, `test_setBatch`,
`test_setMissingOrBelowClaimedReverts`, `test_revokeThenSetRelists`, `test_badEntry`,
`test_snapshotPagesAndAllocationOf`, `test_moreAmountsThanAddressesIsRefused`,
`test_revokeUnlistedIsNotListed`, `test_setPastTheWidthIsBadEntry`,
`testFuzz_setConsistentThroughAddRevoke`.

**Solvency and the money paths** — `test_addSetPastSurplusRevertsWithShortfall`,
`testFuzz_solvencyAcrossInterleavings`, `test_claimPathsAndRefusals`,
`test_rejectingRecipientPayFailedStaysClaimable`, `test_creditUnderfundedReverts`,
`test_creditUnclaimedPastUint128Reverts`, `test_unclaimedPastUint128Reverts`,
`test_creditFillsToTheWidth`, `test_totalClaimedSaturates`, `test_tokenReturnConventions`,
`test_wideTransferWordIsAFailure`, `test_balanceAboveTheEntryWidthReads`,
`test_tokenCreditWithEthIsRefused`, `test_sweepBoundedBeforeDeadlineUnboundedAfter`,
`test_sweepAtTheDeadlineIsSurplusOnly`.

**The reentrancy lock** — `test_reentrantClaimReverts`, `test_reentryMeetsTheLock`.

**The owner pair, operators and the renounce** (decisions 4, 10, 27) — `test_claimForOwnerOnly`,
`test_operatorCreditsOnly`, `test_operatorsOwnerSetAndRevocable`, `test_creditedEntryUnderOwnerPowers`,
`test_freezeStopsMutationsNotClaims`, `test_twoStepOwnershipAndRenounce`, `test_renounceLogsOnce`.

**The deadline and `strict`** (decision 3) — `test_strictBeforeDeadlineBehavesAsNotStrict`,
`test_strictClaimAfterDeadlineReverts`, `test_strictMutationsAfterDeadlineRevert`,
`test_notStrictClaimAfterDeadlinePays`, `test_strictWithoutDeadlineRefusedAtInit`,
`test_snapshotReportsStrict`, `test_factoryCreatePassesStrictThrough`.

**The factory and `init`** (decisions 11, 12, 26, 31) — `test_create2AddressStableAcrossChains`,
`test_createSeedsThroughInitAndEmits`, `test_factoryAndImplementationRejectEth`,
`test_initOnceThroughFactory`, `test_initOnceFactoryOnlyAndNameSetOnce`,
`test_implementationRejectsEthCloneSeedsUnderStipend`, `test_prefundedAddressCountsAtInit`,
`test_saltFrontRunningRejected`, `test_unfundedCreateLogsNoSeeded`,
`test_versionIsOnePointZeroEverywhere`.

**Events and reads** — `test_writesEmit`, `test_snapshotReadsTokenAndFrozen`.

**ETH claims into real wallets** (decision 37, § ETH claims carry no gas cap) —
`test_claimCostAgainstAnEOA`, `test_claimForPaysASafeAndAVaultClone`, `test_claimPaysASafeAndAVaultClone`,
`test_receiveMinima`, `test_vaultCloneDelegateCallIsReal`.

**`App` and the upload** (decisions 14, 41) — `test_onlyOwner`, `test_lock`,
`test_lockAcceptsReadableDocument`, `test_lockAcceptsDappWithoutWidget`, `test_lockCoversWidget`,
`test_lockRejectsCodelessPointer`, `test_lockRejectsCodelessWidgetPointer`,
`test_lockRejectsDelegationDesignator`, `test_lockRejectsRealDelegation`,
`test_lockRejectsEmptyDocument`, `test_lockRejectsAnEmptyWidgetChunk`,
`test_setChunksAcceptsValidPointers`, `test_setChunksRejectsCodelessPointer`,
`test_setChunksRejectsCodelessPointerAmongValidOnes`, `test_setChunksRejectsDelegationDesignator`,
`test_setChunksRejectsEmptyList`, `test_setChunksRejectsNonChunkContract`,
`test_setChunksRevertsWhenLocked`, `test_setWidgetChunksAcceptsValidPointers`,
`test_setWidgetChunksRejectsCodelessPointer`, `test_setWidgetChunksRejectsDelegationDesignator`,
`test_setWidgetChunksRejectsEmptyList`, `test_bothDoorsRejectAnEmptyChunk`,
`test_aOneByteChunkIsADocument`, `test_documentMutatorsEmitTheirCounts`, `test_setVersionSetsAndEmits`,
`test_gzipBootstrap`, `test_uncompressedBranchEmitsNoBootstrap`, `test_rawChunksConcat`,
`test_requestRoot`, `test_requestWidget`, `test_requestWidgetAbsent`,
`test_multiSegmentWidgetPathIs404`, `test_widgetIsNeverWrapped`,
`test_aReuploadServesTheOldDocumentUntilSetChunks`,
`test_aWidgetReuploadServesTheOldWidgetUntilSetWidgetChunks`, `test_theCutKeepsEveryByte`,
`test_anEmptyPayloadIsRefused`.

**Gas records** — `DropGasTest`'s twelve, `DropPageGasTest`'s four and `test_largestPageUnderTheCap`
measure rather than assert a property; `docs/REFERENCE.md` § Gas is their record.

**The stateful suite** (m03-t02): ten properties, each run under four configurations — ETH and
token, strict and not (`DropEthInvariantsTest`, `DropEthStrictInvariantsTest`,
`DropTokenInvariantsTest`, `DropTokenStrictInvariantsTest`) — against a handler that calls each of
the drop's thirteen state-changing entry points:

1. `invariant_unclaimedIsWhatIsDue` — `unclaimed` is Σ (`allocated` − `claimed`), and no row has
   claimed more than it was allocated.
2. `invariant_balanceCoversUnclaimed` — the drop holds at least what it owes, until a sweep has
   landed past the deadline.
3. `invariant_conservation` — the balance is value in less value out, and each recipient holds
   exactly what its row says it claimed.
4. `invariant_totalClaimed` — `snapshot().claimed` is Σ `claimed` and never falls (decision 29).
5. `invariant_listing` — `count` never falls, and every address ever listed is on a page exactly
   once, in listing order (decision 1).
6. `invariant_rowsMatchGhosts` — each row's total, claimed part and `revokedAt` match the spec's
   ghost.
7. `invariant_frozen` — once frozen, only `claimed` rises; no total, `revokedAt` or operator moves,
   and `credit` refuses.
8. `invariant_owner` — the owner moves only by `acceptOwnership` or a renounce, and a renounced drop
   stays ownerless.
9. `invariant_strictPastDeadlinePaysNothing` — a strict drop past its deadline pays nothing.
10. `invariant_lockNotHeldAtRest` — the reentrancy lock is never left held between transactions.

---

## Known shapes

Behaviour the code has on purpose, which an owner or a recipient should know before relying on a
drop. Each is a ruling, not an oversight; decision numbers are `docs/ROADMAP.md` § Decisions.

- **Fee-on-transfer and rebasing tokens are unsupported, and nothing detects them.** A drop counts
  what it was asked to move, not what arrived, and checks solvency against `balanceOf` only when the
  table is written. A token that takes a fee or rebases down leaves the drop owing more than it
  holds, and the last recipients to claim are refused `PayFailed`. Use a plain ERC-20. (§ Not on the
  roadmap, inheriting `rake` decision 23.)
- **The claimed total stops at 2^128 − 1.** `snapshot().claimed` saturates rather than refuse a
  claim, so a drop that has paid out more than about 3.4 × 10³⁸ base units reads that figure; every
  claim still pays. (Decision 29, which says "wraps"; the code saturates since `8ac1b73`, and that is
  what holds: `test_totalClaimedSaturates`.)
- **A renounced drop cannot push a claim, revoke, or sweep.** All three are the owner's. Once you
  renounce, a recipient that cannot send `claim()` itself — a contract with no way to call out — is
  stranded, and any surplus stays in the drop. Push such rows with `claimFor` before renouncing, or
  freeze instead. (Decision 27.)
- **`set` takes an address twice, and the later amount stands.** `add` and `revoke` refuse a repeat;
  `set` overwrites, so a paste with a duplicate row is not an error. Check the list. (Decision 28.)
- **A cold `.transfer()` or `.send()` into a drop fails.** Its `receive` reads a slot and logs
  `Seeded`, which a cold call does not fit in 2,300 gas; send ETH with `call`, or seed through
  `create`. A token drop refuses ETH outright. (Decision 26.)
- **Tokens sent to a predicted address before an ETH drop is created there are lost.** The address
  depends on the factory and the salt, not the asset, so an ETH drop created at an address that
  already holds tokens has no function that moves them. Choose the asset before funding the address.
  (`DropFactory.create`'s NatSpec, point 1; decision 11.)
- **Past the deadline, the owner of a not-strict drop may sweep the whole balance, unclaimed rows
  included.** Claims stay open, but they pay only while the drop still holds funds; after such a
  sweep they are refused `PayFailed` until someone re-seeds. A recipient who needs the guarantee
  should claim before the deadline. A strict drop closes instead. (Decision 3; `sweep`'s NatSpec.)

Two more are on the record for completeness: a `create` with a used salt burns its whole gas limit
(read `predict(salt)` first; `DropFactory.create`'s NatSpec, point 2), and `App`'s owner can replace
the page until `lock()`, which is not called at launch (decision 14).

---

## ETH claims carry no gas cap

`_push` sends ETH with `call` and forwards all remaining gas (`ROADMAP.md` decisions 21 and 37), so a
recipient that is a contract can do whatever its `receive` needs. `test/ClaimGas.t.sol` measures that
against the two wallets a drop is most likely to pay, each the canonical mainnet bytecode, etched at
its mainnet address and held to its codehash (`test/fixtures/bytecode/PROVENANCE.md`):

| recipient | smallest gas cap its `receive` needs | `claimFor`, cold |
|:--|--:|--:|
| an EOA that already exists | — | 29,837 |
| Safe v1.4.1 proxy | 4,029 | 36,166 |
| multisig.software vault clone | 404 | 32,541 |

The cap is what the call must carry on top of the 2,300-gas stipend a value transfer adds; the
`claimFor` figures are `snapshots/ClaimGasTest.json`, the call's execution gas from a state where
the drop, both wallets and both singletons are cold. A Safe costs its claimer 6,329 gas more than an
EOA, a vault clone 2,704. Both wallets also take a `claim()` they send themselves, through
`execTransaction` and `execute`. Nothing measured argues for a cap.

A recipient whose `receive` reverts or burns all the gas it is given costs no one else anything. A
`claim()` it sends itself fails and spends its own gas; a `claimFor` the owner sends fails, reverts
`PayFailed`, and spends one of the owner's transactions. The row is unchanged in both cases and stays
claimable, and no other row is touched, because every claim pays one recipient.

## Static analysis — disposition

**Slither 0.11.5** (nixpkgs, pinned in `devbox.lock`), configured by `slither.config.json` at the
repo root and run by `make slither`, the last CI step. Ported from Rake's gate (#46). **7 results**
with informational and optimization detectors excluded — **1 High, 2 Medium, 4 Low** by Slither's
own impact — and **15** with every detector on; the 8 the configuration excludes are dismissed one
line each below. All on `src/Drop.sol`; line numbers are m03-t05's. `fail_on: pedantic`, so an untriaged result
is a non-zero exit; `slither.db.json` carries one triage entry per row of this table, and
`make slither` refuses before running Slither when the two counts differ. A change to `src/` that
moves a result's description fails the step until the row and the entry are redone. Regenerate the
database with `devbox run -- slither . --triage-mode`; it matches results by relative source
mapping, so the absolute paths it records are noise. That mode is interactive and re-walks every
result; when a change to `src/` moves one result, replace its entry alone: run
`devbox run -- slither . --json <file>`, where the moved result is the one untriaged member of
`.results.detectors`, and put that object, unedited, in place of the stale entry. The count check
catches a miscount, not a malformed entry, so an entry is only ever Slither's own output.

**A red run blocks nothing.** This repository has no ruleset and no branch protection, so the step
is a CI check whose red the author and the reviewer read, not an enforced gate.

**7 rows for 7 results, and 7 is the whole population.** `filter_paths` filters results, not the
compilation unit: crytic-compile builds Slither's own `--skip` list from `forge config --json`, so
`scripts/forge/` is never compiled and the config's `scripts/forge/(Chunks|Seed)` clause is inert
under `make slither`; it applies only with `--foundry-compile-all`. Compiling everything in that
way (49 contracts) gives the same 7 gated and 15 full results and **zero results naming
`scripts/forge`**, so the shipped `Deploy.s.sol` and `DeployApp.s.sol` are clean and the fast
configuration loses nothing.

Line numbers are `src/Drop.sol` after m03-t05, which made `credit` read its solvency through
`_solvent` and added `_moved` below `_pull`: rows 1 and 4 to 7 moved and their `slither.db.json`
entries were replaced with Slither's own output; rows 2 and 3 did not move. At the reviewed commit,
`8dd1aaa`, they were `:457-465`/`:460`, `:264-301`, `:526-556`, `:330` and `:421`. No result is a
`fix`.

| # | Detector | Location | Impact | Disposition | Why |
|---|---|---|---|---|---|
| 1 | `arbitrary-send-eth` | `_push` `:463-471`, call at `:466` | High | `design` | `to` is never chosen by an untrusted caller. `_push` has two call sites: `_claim` (`:418`) pays a listed row, which only the owner (`add`, `set`) or an owner-set operator (`credit`) can list; and `sweep` (`:339`) is `onlyOwner` and bounded to the surplus until the deadline. Paying the listed address is the contract's purpose. Both callers are `nonReentrant`, and the call forwards all gas on purpose (decision 21). |
| 2 | `uninitialized-local` | `revoke` `:228` (`sum`) | Medium | `false positive` | An accumulator whose zero start is its definition; it is subtracted from `unclaimed` after the loop. |
| 3 | `uninitialized-local` | `add` `:181` (`sum`) | Medium | `false positive` | The same: the batch total, zero before the first row, passed to `_solvent`. |
| 4 | `reentrancy-benign` | `credit` `:264-307`, writes and a `balanceOf` read after `_pull` `:285` | Low | `design` | The external call is `transferFrom` on the drop's own token, which the owner chose at `create`. `credit` is `nonReentrant`, as are `claim`, `claimFor` and `sweep`, the other paths that move funds; the owner's writes refuse the token as a caller, since it is not the owner. The writes after the call are what the call paid for, listing the row and raising it, and they follow `_solvent`'s read of the balance, so a token that delivered less than `amount` is refused rather than booked (m03-t05). `test_tokenReturnConventions` and `test_creditUnderfundedReverts` cover the pull's return handling. |
| 5 | `reentrancy-events` | `DropFactory.create` `:540-570`, `Created` at `:569` after `init` `:568` | Low | `false positive` | No foreign code runs: the callee is the clone the factory placed by CREATE2 a few statements earlier, delegating to the implementation the factory deployed in its constructor. `init` makes no external call; it writes storage and emits `Seeded`. |
| 6 | `timestamp` | `sweep` `:336` | Low | `design` | The deadline is a wall-clock promise, so the comparison is the point; the line already carries `forge-lint: disable-next-line(block-timestamp)`. A validator's few seconds of drift moves when the owner may sweep the whole balance by those seconds, nothing more. |
| 7 | `timestamp` | `_live` `:427` | Low | `design` | The strict deadline, the same comparison as `sweep`'s so the two agree on the block in which a strict drop closes. Same lint marker, same drift argument. |

### The 8 results the configuration excludes

All `Informational`; none is triaged in `slither.db.json`, because the configuration never raises it.

- `assembly` ×4 — `DropFactory.create` and `predict` (the PUSH0 clone and its CREATE2 address),
  `Drop._bubble` (re-throws a callee's revert data), `App._requireChunk` (`extcodesize`). Each is
  the one way to do that thing.
- `cyclomatic-complexity` — `credit` (12): the guards in the documented order and the ETH/ERC-20
  branch; splitting it would scatter the order REFERENCE.md states.
- `low-level-calls` ×3 — `_push`, `_pull`, `_balance`: the ETH send and the return-tolerant ERC-20
  calls (`test_tokenReturnConventions`), which a high-level call cannot express.

## Mutation

Whether the assertions bite. Coverage says a line ran; a mutation campaign says that changing it
makes a test go red. `make mutate` is the campaign (`tools/mutate.sh`). **The record is
`audits/mutation/09a654c/`**, run at M03's close-out on the reviewed commit (§ The reviewed commit),
so its `src/` is the one the review read: 999 compiling mutants, 77 survivors, every one with a row
below. 69 are the first campaign's `equivalent` rows, unchanged but for line numbers that m03-t05's
`credit` moved; the other 8 are in that new code, and six of them got a test (§ Close-out campaign).

The first campaign, `audits/mutation/0469730/`, ran on `main` at `0469730` with the suite m03-t01 and
m03-t02 left (`ROADMAP.md` decision 35), and every mutant the suite did not catch has a row below:
**94 rows for 94 survivors**, out of **977 compiling mutants**. Its rows' lines are rewritten to
`09a654c`'s; three whose code m03-t05 replaced keep `0469730`'s line and say so. `App`'s figures and rows are a second campaign, at
`bbcc853` under `audits/mutation/bbcc853/`, because decision 41 changed `src/App.sol` after the
first: its two appenders are gone and an empty chunk is refused. Its oracle is the suite less
`test/invariant/`, which never deploys `App`. The first campaign's `App` results stay in
`audits/mutation/0469730/` as the record of the file `rake` shares.

**Score, per contract and overall**, in the tool's own `N caught of M`:

| contract | caught of compiling | uncaught | compile failures | attempted |
|:--|:--|:--|:--|:--|
| `Drop` | 653 of 719 | 66 | 368 | 1,087 |
| `App` (at `bbcc853`) | 186 of 214 | 28 | 144 | 358 |
| `DropFactory` | 44 of 44 | **0** | 44 | 88 |
| **overall** | **883 of 977** | **94** | **556** | **1,533** |
| *close-out, `09a654c`:* `Drop` | 692 of 741 | 49 | 367 | 1,108 |
| *close-out:* `App` | 186 of 214 | 28 | 144 | 358 |
| *close-out:* `DropFactory` | 44 of 44 | **0** | 44 | 88 |
| ***close-out overall*** | **922 of 999** | **77** | **555** | **1,554** |

**There are two logs, because the tool drops a contract silently.** `slither-mutate` mutates one
contract per `Mutating contract` section over that contract's own line range, so the second contract
declared in a shared file is never reached. `DropFactory` starts at `src/Drop.sol:496`; the first
run named all three contracts, listed all three under `Preparing to mutate contracts`, and its
mutated lines stop at `:485`. `campaign-factory.log` is the second invocation, naming the factory
alone, and its mutants run from `:496` to `:576`. Each log opens with its commit, command, versions,
host and wall time: 5 h 43 min and 14 min on a 10-core host, and 59 min for `App`'s second run.

**No survivor is a real defect.** Every `test` row below is the suite having been silent about
behaviour `src/` already gets right, and no `src/` byte moved in m03-t03. 25 `Drop` survivors got a
test, from the 13 in `test/DropMutation.t.sol`. The first campaign's 10 `App` survivors that needed
a test were killed by four in `test/App.t.sol`, taken from `rake` at `a5ab262` where the same 10
were found first; the second campaign catches all of them, so none has a row. The other 69 are
`equivalent`, with the reason in the row: 41 in `Drop` and all 28 in `App`.

The `Drop` themes: **four event emissions were never asserted** (`Added`, `Set`, `Credited`,
`Swept`); **the reentrancy lock was never the reason re-entry failed** (`_claim` empties the row
before it pays, so a re-entered `claim()` failed `NothingToClaim` with or without the lock, and
`test_reentryMeetsTheLock` now reads the refusal itself); **`snapshot` was only ever read on an ETH
drop that was not frozen**, where `token` and `frozen` default to the right answer; and five
boundaries no test sat on (the `uint128` width in `credit` and `set`, the deadline's own second in
`sweep`, a batch with more amounts than addresses, and a token answering with a word wider than 128
bits, which `_push`'s NatSpec promises is a failure and not a revert).

**How to re-run one row.** Copy the survivor's file over its source and run the named test: it
passes on `src/` and fails on the mutant. All 25 were proved that way. Each directory's
`patches_files.txt` holds its campaign's survivors as one unified diff. Some `ROR` survivor files duplicate the sub-expression
they rewrote; the duplicate is idempotent inside an `&&`, and the rows quote the log.

| mutator | file:line | mutation (as the log prints it) | test or reason |
|:--|:--|:--|:--|
| SBR | `src/Drop.sol:79` | `'bytes4 private constant TRANSFER = 0xa9059cbb' ==> 'bytes4 private immutable TRANSFER = 0xa9059cbb'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| SBR | `src/Drop.sol:80` | `'bytes4 private constant TRANSFER_FROM = 0x23b872dd' ==> 'bytes4 private immutable TRANSFER_FROM = 0x23b872dd'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| SBR | `src/Drop.sol:81` | `'bytes4 private constant BALANCE_OF = 0x70a08231' ==> 'bytes4 private immutable BALANCE_OF = 0x70a08231'` | equivalent — an inline-initialised `immutable` holds what the `constant` held; it changes deployed bytecode, not behaviour |
| CR | `src/Drop.sol:129` | `'revert Locked()' ==> '//revert Locked()'` | test `test_reentryMeetsTheLock` |
| CR | `src/Drop.sol:130` | `'locked = true' ==> '//locked = true'` | test `test_reentryMeetsTheLock` |
| ROR | `src/Drop.sol:157` | `'strict_ && deadline_ == 0' ==> 'strict_ && deadline_ <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| MIA | `src/Drop.sol:166` | `'msg.value != 0' ==> 'true'` | test `test_unfundedCreateLogsNoSeeded` |
| ROR | `src/Drop.sol:166` | `'msg.value != 0' ==> 'msg.value > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:166` | `'msg.value != 0' ==> 'msg.value >= 0'` | test `test_unfundedCreateLogsNoSeeded` |
| SBR | `src/Drop.sol:166` | `'msg.value != 0' ==> '1 != 0'` | test `test_unfundedCreateLogsNoSeeded` |
| ROR | `src/Drop.sol:179` | `'to.length != amount.length' ==> 'to.length > amount.length'` | test `test_moreAmountsThanAddressesIsRefused` |
| ROR | `src/Drop.sol:182` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:182` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; uint128 a = _amount(amount[i]); if (row == address(0)) revert BadEntry(); // A revoked ro…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:182` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:182` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/Drop.sol:187` | `'_index[row] != 0' ==> '_index[row] > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| CR | `src/Drop.sol:193` | `'emit Added(row, a)' ==> '//emit Added(row, a)'` | test `test_writesEmit` |
| ROR | `src/Drop.sol:204` | `'to.length != amount.length' ==> 'to.length > amount.length'` | test `test_moreAmountsThanAddressesIsRefused` |
| SBR | `src/Drop.sol:206` | `'uint256 next = unclaimed' ==> 'uint128 next = unclaimed'` | test `test_setPastTheWidthIsBadEntry` |
| ROR | `src/Drop.sol:207` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:207` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; uint128 a = _amount(amount[i]); if (_index[row] == 0) revert NotListed(); Account storage…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:207` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:207` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/Drop.sol:210` | `'_index[row] == 0' ==> '_index[row] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| MIA | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'true'` | equivalent — the write puts zero over a zero, observable in gas only |
| ROR | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'acc.revokedAt > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:219` | `'acc.revokedAt != 0' ==> 'acc.revokedAt >= 0'` | equivalent — the write puts zero over a zero, observable in gas only |
| CR | `src/Drop.sol:220` | `'emit Set(row, a)' ==> '//emit Set(row, a)'` | test `test_writesEmit` |
| ROR | `src/Drop.sol:229` | `'i < to.length' ==> 'i != to.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:229` | `'for (uint256 i; i < to.length; ++i) { address row = to[i]; if (_index[row] == 0) revert NotListed(); Account storage acc = _accounts[row]; uint128 d…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:229` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:229` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| MIA | `src/Drop.sol:231` | `'_index[row] == 0' ==> 'false'` | test `test_revokeUnlistedIsNotListed` |
| ROR | `src/Drop.sol:231` | `'_index[row] == 0' ==> '_index[row] < 0'` | test `test_revokeUnlistedIsNotListed` |
| ROR | `src/Drop.sol:231` | `'_index[row] == 0' ==> '_index[row] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:236` | `'due == 0' ==> 'due <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:278` | `'msg.value > amount' ==> 'msg.value != amount'` | equivalent — `:277` has already refused `msg.value < amount`, so on this line `!=` and `>` agree |
| MIA | `src/Drop.sol:280` | `'msg.value != 0' ==> 'false'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:280` | `'msg.value != 0' ==> 'msg.value < 0'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:280` | `'msg.value != 0' ==> 'msg.value > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| SBR | `src/Drop.sol:280` | `'msg.value != 0' ==> '0 != 0'` | test `test_tokenCreditWithEthIsRefused` |
| ROR | `src/Drop.sol:297` | `'_index[to] == 0' ==> '_index[to] <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:292` at `0469730` | `'uint256(unclaimed) + a > type(uint128).max' ==> 'uint256(unclaimed) + a >= type(uint128).max'` | test `test_creditFillsToTheWidth` |
| MIA | `src/Drop.sol:304` | `'acc.revokedAt != 0' ==> 'true'` | equivalent — the write puts zero over a zero, observable in gas only |
| ROR | `src/Drop.sol:304` | `'acc.revokedAt != 0' ==> 'acc.revokedAt > 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:304` | `'acc.revokedAt != 0' ==> 'acc.revokedAt >= 0'` | equivalent — the write puts zero over a zero, observable in gas only |
| CR | `src/Drop.sol:306` | `'emit Credited(msg.sender, to, a)' ==> '//emit Credited(msg.sender, to, a)'` | test `test_writesEmit` |
| SBR | `src/Drop.sol:330` | `'uint256 owed = unclaimed' ==> 'uint128 owed = unclaimed'` | equivalent — `unclaimed` is itself a `uint128`, so the local holds every value it can take, and `bal > owed` promotes |
| ROR | `src/Drop.sol:336` | `'by != 0 && block.timestamp > by' ==> 'by > 0 && block.timestamp > by'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:336` | `'by != 0 && block.timestamp > by' ==> 'by != 0 && block.timestamp >= by'` | test `test_sweepAtTheDeadlineIsSurplusOnly` |
| CR | `src/Drop.sol:340` | `'emit Swept(to, amount)' ==> '//emit Swept(to, amount)'` | test `test_writesEmit` |
| CR | `src/Drop.sol:351` | `'return;' ==> '//return;'` | test `test_renounceLogsOnce` |
| CR | `src/Drop.sol:369` | `'s.token = token' ==> '//s.token = token'` | test `test_snapshotReadsTokenAndFrozen` |
| CR | `src/Drop.sol:373` | `'s.frozen = frozen' ==> '//s.frozen = frozen'` | test `test_snapshotReadsTokenAndFrozen` |
| ROR | `src/Drop.sol:387` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/Drop.sol:387` | `'for (uint256 i; i < n; ++i) { address row = _listed[offset + i]; Account storage acc = _accounts[row]; s.page[i] = Entry(row, acc.allocated, acc.cla…` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| SBR | `src/Drop.sol:387` | `'for (uint256 i; i < n; ++i) { address row = _listed[offset + i]; Account storage acc = _accounts[row]; s.page[i] = Entry(row, acc.allocated, acc.cla…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/Drop.sol:387` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/Drop.sol:387` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| SBR | `src/Drop.sol:389` | `'Account storage acc = _accounts[row]' ==> 'Account memory acc = _accounts[row]'` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| SBR | `src/Drop.sol:396` | `'Account storage acc = _accounts[to]' ==> 'Account memory acc = _accounts[to]'` | equivalent — the struct is only read, so a memory copy costs gas and changes no value |
| ROR | `src/Drop.sol:408` | `'due == 0' ==> 'due <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/Drop.sol:432` | `'x == 0 \|\| x > type(uint128).max' ==> 'x <= 0 \|\| x > type(uint128).max'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| SBR | `src/Drop.sol:456` | `'return abi.decode(data, (uint256))' ==> 'return abi.decode(data, (uint128))'` | test `test_balanceAboveTheEntryWidthReads` |
| SBR | `src/Drop.sol:464` at `0469730` | `'return ok && (data.length == 0 \|\| (data.length >= 32 && abi.decode(data, (uint256)) == 1))' ==> 'return ok && (data.length == 0 \|\| (data.length >= 3…` | test `test_wideTransferWordIsAFailure` |
| SBR | `src/Drop.sol:471` at `0469730` | `'return ok && (data.length == 0 \|\| (data.length >= 32 && abi.decode(data, (uint256)) == 1))' ==> 'return ok && (data.length == 0 \|\| (data.length >= 3…` | test `test_wideTransferWordIsAFailure` |
| ROR | `src/App.sol:105` | `'resource.length == 1 && _eq(resource[0], "widget.js") && widgetChunks.length != 0' ==> 'resource.length <= 1 && _eq(resource[0], "widget.js") && wid…` | equivalent — `:98` has already returned for `length == 0`, so `<= 1` collapses to `== 1` on every reachable call |
| ROR | `src/App.sol:105` | `'resource.length == 1 && _eq(resource[0], "widget.js") && widgetChunks.length != 0' ==> 'resource.length == 1 && _eq(resource[0], "widget.js") && wid…` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:118` | `'ptrs.length == 0' ==> 'ptrs.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:120` | `'i < ptrs.length' ==> 'i != ptrs.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:120` | `'for (uint256 i; i < ptrs.length; ++i) { _requireChunk(ptrs[i]); chunks.push(ptrs[i]); }' ==> 'for (uint128 i; i < ptrs.length; ++i) { _requireChunk(…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:120` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:120` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/App.sol:133` | `'ptrs.length == 0' ==> 'ptrs.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:135` | `'i < ptrs.length' ==> 'i != ptrs.length'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:135` | `'for (uint256 i; i < ptrs.length; ++i) { _requireChunk(ptrs[i]); widgetChunks.push(ptrs[i]); }' ==> 'for (uint128 i; i < ptrs.length; ++i) { _require…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:135` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:135` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/App.sol:159` | `'n == 0' ==> 'n <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:160` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:160` | `'for (uint256 i; i < n; ++i) { _requireChunk(chunks[i]); }' ==> 'for (uint128 i; i < n; ++i) { _requireChunk(chunks[i]); }'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:160` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:160` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| ROR | `src/App.sol:164` | `'i < w' ==> 'i != w'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:164` | `'for (uint256 i; i < w; ++i) { _requireChunk(widgetChunks[i]); }' ==> 'for (uint128 i; i < w; ++i) { _requireChunk(widgetChunks[i]); }'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:164` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| ROR | `src/App.sol:181` | `'i < n' ==> 'i != n'` | equivalent — the counter starts at 0 and rises by exactly 1, so it meets the bound rather than passing it |
| SBR | `src/App.sol:181` | `'for (uint256 i; i < n; ++i) { out = bytes.concat(out, SSTORE2.read(list[i])); }' ==> 'for (uint128 i; i < n; ++i) { out = bytes.concat(out, SSTORE2.…` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| SBR | `src/App.sol:181` | `'uint256 i' ==> 'uint128 i'` | equivalent — the value and every bound on it are orders of magnitude below 2¹²⁸, and mixed arithmetic promotes |
| UOR | `src/App.sol:181` | `'++i' ==> 'i++'` | equivalent — the result is discarded in a `for` increment, so the two forms differ in neither value nor control flow |
| SBR | `src/App.sol:189` | `'uint256 n' ==> 'uint128 n'` | equivalent — `n` receives `extcodesize`, at most 24,576 |
| ROR | `src/App.sol:197` | `'n == 0' ==> 'n <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| ROR | `src/App.sol:198` | `'first[0] != 0x00' ==> 'first[0] > 0x00'` | equivalent — a `bytes1` compares as an unsigned byte, so `> 0x00` is `!= 0x00` |
| ROR | `src/App.sol:199` | `'n == 1' ==> 'n <= 1'` | equivalent — `:197` has already reverted for `n == 0`, so `<= 1` collapses to `== 1` |


### Close-out campaign

`tools/mutate.sh` at `09a654c`, in its own worktree, through `devbox run --`: 6 h 46 min for the
first invocation and 18 min for `DropFactory` alone, on the 10-core host. `git status src` was clean
after both. The eight survivors the first campaign could not have had, all in `credit` and `_moved`
as m03-t05 left them; six mutants, five tests, `DropCreditMutationTest` in
`test/DropMutation.t.sol`, each proved by putting its mutant over `src/Drop.sol` and running it:

| mutator | file:line | mutation (as the log prints it) | test or reason |
|:--|:--|:--|:--|
| MIA | `src/Drop.sol:277` | `'msg.value < amount' ==> 'false'` | test `test_aShortEthCreditIsNotCoveredBySurplus` |
| ROR | `src/Drop.sol:283` | `'asset.code.length == 0' ==> 'asset.code.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |
| MIA | `src/Drop.sol:289` | `'got = got < before ? 0 : got - before' ==> 'false'` | test `test_aPullThatShrinksTheBalanceIsRefused` |
| AOR | `src/Drop.sol:290` | `'revert Underfunded(amount - got)' ==> 'revert Underfunded(amount / got)'` | test `test_aShortCreditNamesItsShortfall` |
| AOR | `src/Drop.sol:290` | `'revert Underfunded(amount - got)' ==> 'revert Underfunded(amount % got)'` | test `test_aShortCreditNamesItsShortfall` |
| ROR | `src/Drop.sol:290` | `'got < amount' ==> 'got != amount'` | test `test_anOverDeliveryIsCreditedTheAmountAsked` |
| RR | `src/Drop.sol:483` | `'return false' ==> 'revert()'` | test `test_aRevertingPullIsUnderfunded` |
| ROR | `src/Drop.sol:484` | `'data.length == 0' ==> 'data.length <= 0'` | equivalent — on an unsigned operand this is the same predicate: `x <= 0` and `x == 0` agree, as do `x != 0` and `x > 0` |

---

## Carried issues — disposition

- [#14](https://github.com/dnznlabs/drop/issues/14) — the solc 0.8.34 *Tag too large for reserved
  space* error on the single `DropTest` contract. **Closed by #73** (m03-t02), which split it into
  `test/DropHarness.sol`, `test/Drop.t.sol` and `test/DropGuards.t.sol`; the split proved the error
  was the contract's size and not a construct, since the same tests compile split. No source in
  scope changed.
- [#66](https://github.com/dnznlabs/drop/issues/66) — the page's batch caps are estimates until
  measured per chain. **M04's**, open; named here so M03 is not read as closing it.

---

## What the review did not cover

- **`scripts/forge/Chunks.s.sol` and `Seed.s.sol`.** Owner-run upload tooling and dev-chain seeding,
  never shipped (decision 36, citing `rake` decision 29).
- **`lib/`.** `forge-std` and `solady`, dependencies we did not write, pinned by tag.
- **The page files outside the front-end scope:** `app/src/theme.css` and `drop.css` (inlined
  verbatim, no script and no `__NAME__` token), `app/src/host.html` (the dev foil, never uploaded),
  `app/commit.mjs` (writes no bytes into the bundle), and `tools/` (nothing in it is imported by the
  build). Each reason is in `audits/SCOPE.frontend` and expires the moment it stops holding.
- **The deploy itself.** The reviews read the deploy scripts, not a run of them; each deploy's
  record and read-back is `RUNBOOK.md` § Record.
- **The page's changes after `09a654c`.** The front-end pass read `app/src/` at that commit; thirteen
  commits have changed it since (`git log 09a654c..main -- app/src`), each with its tests, none
  re-reviewed by the method. `src/` has not changed.
- **The gateway at `drop.dnzn.dev`**, a deployment of the separate `gw44` project, outside this scope.
- **A professional paid audit.** None has been done (§ Review status).
- **The method's own limit, quoted from [`audits/README.md`](audits/README.md) § Known limits:**
  "Two legs from two labs is the whole independence claim. Both are language models trained on
  overlapping public Solidity; correlated blind spots are likely and unmeasured. The mitigation is
  method diversity — property tests, a static analyser, a human reading the diff — not more models."

---

## The reviewed commit

The close-out review read **`09a654c`** (`09a654cfdb0683a69d58890b8376cd3324374a52`), `main` after
#85, which carries every fix the earlier two runs accepted; tag `audit-2026-12-09`. Criterion 4's
rule is that commit, or an ancestor whose diff to it under `src/` is empty: `git diff --stat 09a654c
origin/main -- src/ scripts/forge/Deploy.s.sol scripts/forge/DeployApp.s.sol` prints nothing while
this file is current, and `make audit-check` passes. The Solidity provenance block names the blind
tree's own commit; [`audits/2026-12-09/BLIND.md`](audits/2026-12-09/BLIND.md) and `SCOPE.sha256`
tie it to `09a654c` file by file. The front-end pass read the eight files of its scope at the same
commit with `git show`. The earlier runs read `8dd1aaa` and `787c39c`.
