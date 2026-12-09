# Known answer — the front-end scope

What a leg of the front-end pass should have found in `audits/SCOPE.frontend`, so the pass can be
graded. One answer file per scope file (`audits/README.md` § The known answer): this one is never
used for the Solidity scope, nor that one for this. It reaches the rollup only. The header is each
scoped file's `sha256` at the reviewed commit, in `audit-blind.sh hashes`'s format. Drop has had
no front-end review before, so "Still in the code" is what the page and its docs already admit.

```
# reviewed commit 8dd1aaa29d616d16b9b4fb8757d43fa08110cc7e
63c7d9c226b1e54b1cf3ded360f01efef2e81f60b54d32d22da88af5a0757173  app/build.mjs
dc61b0b759cd5acab80279ee93b569d3be0e1563845f11e94217d1c6576b2390  app/inline-scripts.mjs
75f88e63c30e90ee5bd25154ebcd0ca65d3e528df90731d219a8fc19b890350e  app/src/eth.js
f05bd43cf0a5be6c1a0bcf14622f718615f84bb1a96116f380c3348aefefba4a  app/src/index.html
706c243f0db7b5fadc72c9828c342303b020b50d9d2c0a7b8b6e3721b012adcf  app/src/layout.html
7f07bee239658d85de3f235aee150d0255773632e63ba3697c1e85d10298238f  app/src/model.js
d7c6bb2dc45d0df573ac01a47fbf63511c9a1873bf917837f731d969f630037e  app/src/wallet.js
3a5abe0aefd8bb54332c93348cdba6f2ea25ed62b16de592e239b946fbee3933  app/src/widget.js
```

## Still in the code

1. **The widget's "now" is the wall clock.** `app/src/widget.js`, `status`: the widget reads no
   block, so where the chain's clock is behind the wall clock a strict drop already past its chain
   deadline still reads claimable (and the reverse where the chain is ahead) until the two agree.
   AGENTS.md § The dapp; the comment above `status`.
2. **The batch caps are estimates.** `app/src/index.html`, the `add`/`set`/`revoke` editors,
   and `app/src/model.js`, `batchCap`: the cap per transaction is derived from the block gas
   limit and a per-entry measurement, labelled on the page as an estimate until measured per chain
   in M04 (#66). A batch the chain refuses stops at the first failed transaction.
3. **History is only as deep as the logs the page read.** `app/src/index.html`, the activity read
   and the operators line: the first read is the last 24 hours, so claim ages, revoked figures and
   the operator list are partial until `load older` reaches the drop's creation, and the operators
   line says so (`readWhole()`).

## Closed before this run

Empty: no front-end finding has been filed and closed before this pass.

## Earlier findings still in the code

Empty: this is the page's first review.
