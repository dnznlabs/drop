# Known answer — the front-end scope

What a leg of the front-end pass should have found in `audits/SCOPE.frontend`. It reaches the
rollup only, never the Solidity scope. Re-verified against the reviewed commit below on 2026-12-08,
for m03-t05's re-run; R-numbers are `audits/2026-12-08/frontend/AUDIT.md`'s.

```
# reviewed commit 787c39c7cfa21842a9b249f64f3e5f5b728cc45a
a62bb1a8630b9ffbdd671a55649fff48418e65223653c70ded3b8b07c96ce468  app/build.mjs
dc61b0b759cd5acab80279ee93b569d3be0e1563845f11e94217d1c6576b2390  app/inline-scripts.mjs
f104c712df9af3cb6b2da362a22860c2b0389e3bfb20b4d591f13a165637df59  app/src/eth.js
c68e56c006e36d6334bde21ca337ed459328dee843641581544e46a22ac05e3a  app/src/index.html
706c243f0db7b5fadc72c9828c342303b020b50d9d2c0a7b8b6e3721b012adcf  app/src/layout.html
2c1d1e7aeee460875aecabe5c920c75766285872331e68e957ccb89d5aa7f672  app/src/model.js
d7c6bb2dc45d0df573ac01a47fbf63511c9a1873bf917837f731d969f630037e  app/src/wallet.js
a8e1c7eb7dcdc41785d09ee7625bea0b71232e87cb3e8f80ea57d650c187c7fb  app/src/widget.js
```

## Still in the code

1. **The widget's "now" is the wall clock.** `app/src/widget.js`, `status`: the widget reads no
   block.
2. **The batch caps are estimates.** `app/src/index.html`, the editors, and `app/src/model.js`,
   `batchCap`: derived from the block gas limit, labelled an estimate until M04 (#66).
3. **History is only as deep as the logs the page read.** `app/src/index.html`, the activity read and
   the operators line (`readWhole()`).

## Closed before this run

Fixed in m03-t05 (`77416fe`), each with a test in `test/fixes.test.mjs`: R-01 (the page's clone
check against `CFG.impl`; `Eth.dec` no longer zero-fills), R-02 (`ext`/`cp` check shape and
escape), R-04 (the factory must have code), R-05 (CREATE2 derived on the page; the `Created` log
names the landed drop), R-06 (EIP-55 in the paste editor), R-07 (a press re-parses), R-08 (`load
older` and `mine` refuse a wallet on another chain), R-09 (the build refuses a name created twice),
R-11 (each substituted value checked against its shape), R-13 (array lengths bounded; `decimals`
above 77 unknown), R-16 (salts are `BigInt`, 96 bits), R-17's bidi strip, R-18's decimals, R-19
(`chunk` refuses a size below 1), R-20's `data-rpc` chain check, R-21 (the latest log), R-22
(thousands separators refused).

## Earlier findings still in the code

Dispositioned in `SECURITY.md` § Front end — disposition, not changed:

- **R-01, the widget's half** — `app/src/widget.js` paints any contract at `data-drop` that answers
  `snapshot`; it has no clone check.
- **R-03** — the vault view believes any owner's `isOwner`.
- **R-10** — `liveCheck` trusts `chunkCount() > 0` at `CFG.app` on another chain.
- **R-12** — claim and revoke carry no amount.
- **R-14** — the Set editor refuses a repeated address.
- **R-15** — Add checks "already listed" against the first page only.
- **R-17, normalisation** — forward names are resolved without ENSIP-15.
- **R-18, the symbol** — the token's own symbol, shown as given.
- **R-20, `data-link`** — any https URL.
- **R-23** — `tx()` does not re-read the account.
- **R-24** — "now" is `max(blockTime, wall clock)`.
- **R-26** — a gateway's injected script runs first.
