/* Every helper the dapp needs that touches neither the DOM nor a provider, so it can be tested
   under node and inlined into index.html unchanged.
   Implicit contract: `Eth` is ambient, as it is for index.html's own script — the build inlines
   eth.js first, and test/model.test.mjs puts the same module on globalThis before calling anything
   here. Nothing at module scope reads it, so the order only matters at call time.

   Ported from dnznlabs/rake `main` at bce6b0f: the shape, this header and the one-measure rule.
   Contents are Drop's.

   The two decoded shapes arrive here already named. `Eth.dec` answers positional arrays — a
   snapshot is an 11-array whose `[10]` is an array of 4-arrays — and index.html names those
   positions once, at the top, because naming them in two places is how the two drift. So `snap`
   here carries `deadline`, `strict`, `balance`, `unclaimed`, `claimed`, `count` and `page`, and an `entry`
   carries `allocated`, `claimed` and `revokedAt`. */
const Model = (() => {
  /* The `Entry` tuple, in one place: `SNAPSHOT_T` is built from it, and `allocationOf()` — the
     viewer's own row, which the panel reads from the contract and never from the page — decodes
     with it directly. */
  const ENTRY_T = '(address,uint128,uint128,uint32)';
  /* The `snapshot()` return type, in one place: every reader of a drop decodes with this. The
     component order is `forge inspect Drop abi`'s, measured, and `docs/REFERENCE.md` § The structs
     is the prose for it: token, owner, name, deadline, frozen, strict, balance, unclaimed, claimed,
     count, page. */
  const SNAPSHOT_T = `(address,address,string,uint32,bool,bool,uint256,uint256,uint256,uint256,${ENTRY_T}[])`;

  const DAY = 86400, HOUR = 3600, MINUTE = 60;
  const WEI = 10n ** 18n;
  /* One unit of the fourth decimal: the floor below which an ETH amount prints as `< Ξ0.0001`
     rather than as four zeros, so dust never reads as nothing (`runner` #32). */
  const DUST = 10n ** 14n;
  /* The cap's constants, `docs/REFERENCE.md` § Gas: each verb's measured marginal per entry plus its
     calldata (about 600 for an address and an amount, about 400 for an address alone), and 21,000
     of base plus 45,000 fixed. `set`'s is its re-open case, the costlier, since one list may mix
     open and revoked rows. */
  const PER_ENTRY = { add: 69643n, set: 32516n, revoke: 31832n }, FIXED = 66000n;
  /* EIP-7825 (Final, Fusaka): no transaction may carry more than 2²⁴ gas, whatever the block holds,
     and it bounds the *declared* limit, not the gas used. So the page declares a batch's limit itself
     (#66): the chain's own `eth_estimateGas` plus `MARGIN` (`fitBatch`), because a chain can price
     storage far above anvil (Sepolia's `add` measured about 339,000 an entry on 2026-12-11, against
     the model's 69,643). `batchCap` only plans the first split, at 2²⁴ less that margin. */
  const TX_GAS_MAX = 16777216n, MARGIN = { num: 11n, den: 10n };
  const TX_CEIL = TX_GAS_MAX * MARGIN.den / MARGIN.num;

  /* The integer part grouped in threes. The input is a BigInt, so a drop of any size prints
     exactly — `Number` would start lying at 2⁵³ wei, which is under 0.01 ETH. */
  const group = n => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
  /* A share of `funded` as a number with two decimals, clamped to 100. The clamp is a reading, not
     a tidy-up: after a post-deadline sweep a drop owes more than it holds, and a span wider than
     its own rail would paint that as a layout bug instead of as the fact it is. */
  const pctOf = (part, whole) => (whole === 0n ? 0 : Math.min(100, Number((part * 10000n) / whole) / 100));
  /* ETH unless the drop names a token. A zero address in any width is no token. */
  const isEth = unit => !unit || !unit.token || /^0x0*$/i.test(String(unit.token));
  /* Seconds as the chain counts them, floored, from anything a caller holds: a block timestamp is a
     BigInt, `Date.now()/1000` is a float, and the comparison below has to be exact. */
  const secs = t => BigInt(Math.floor(Number(t)));

  /** A wei figure in the drop's unit (design brief § 5). ETH takes `Ξ` and exactly four decimals,
     **truncated** — a page that rounded up would promise what the contract will not pay — with the
     dust floor under it. A token prints whole units only, at its own decimals, because a token's
     fractional tail is its own business and the symbol is what the reader checks. */
  function amount(wei, unit) {
    const v = BigInt(wei);
    if (!isEth(unit)) {
      /* A token whose `decimals()` did not answer prints its raw integer, as the widget does: a
         guessed 18 scales every figure and every pasted amount wrongly (the review's R-18). */
      if (unit.decimals == null) return `${group(v)} base units`;
      const scale = 10n ** BigInt(unit.decimals);
      const whole = v / scale;
      if (v === 0n) return `0 ${unit.symbol}`;
      if (whole === 0n) return `< 1 ${unit.symbol}`;
      return `${group(whole)} ${unit.symbol}`;
    }
    if (v === 0n) return 'Ξ0.0000';
    if (v < DUST) return '< Ξ0.0001';
    return `Ξ${group(v / WEI)}.${String((v % WEI) / DUST).padStart(4, '0')}`;
  }

  /** One entry under one snapshot, for one viewer, in the order the contract would answer — which
     is why it reads by `due` and never by a flag (decision 1: `allocated` and `claimed` are both
     cumulative). `cls` is the claim panel's verdict class, `drop.css`'s `.verdict.{ok,no,warn,dim}`;
     the claimed state is ink, which is the default colour and so no class at all. `warn`, when
     set, is a second line the page paints amber beside the verdict.

     A revoked or claimed row on an expired strict drop reads `revoked` or `claimed`, not `expired`:
     those are facts about what happened, and `Expired` only ever gated a claim that still had
     something to claim. */
  function verdict(entry, snap, now, viewer) {
    if (!viewer) return { k: 'disconnected', cls: 'dim', text: 'connect a wallet to look yourself up' };
    const allocated = BigInt(entry && entry.allocated != null ? entry.allocated : 0);
    const claimed = BigInt(entry && entry.claimed != null ? entry.claimed : 0);
    const revokedAt = BigInt(entry && entry.revokedAt != null ? entry.revokedAt : 0);
    const due = allocated - claimed;
    if (due === 0n) {
      if (revokedAt !== 0n) return { k: 'revoked', cls: 'warn', text: 'revoked — the owner withdrew this allocation before it was claimed' };
      if (claimed > 0n) return { k: 'claimed', cls: '', text: 'claimed' };
      return { k: 'none', cls: 'dim', text: 'nothing is listed for this address' };
    }
    const deadline = BigInt(snap.deadline);
    /* `src/Drop.sol`'s `_live` comparison, strictly greater: `claim` still pays at `now == deadline`. */
    const passed = deadline !== 0n && secs(now) > deadline;
    if (passed && snap.strict) {
      return { k: 'expired', cls: 'no', text: 'expired — the deadline on this drop was strict, so this entry can no longer be claimed; the owner may revoke or sweep what is left' };
    }
    /* `balance < unclaimed` is how a page reads "swept" (`docs/REFERENCE.md`, the `sweep` row): the
       entry is still listed and a claim against it would revert for want of funds. */
    if (BigInt(snap.balance) < due) {
      return { k: 'short', cls: 'warn', text: 'claimable, but the drop no longer holds this amount — a claim fails until it is seeded again' };
    }
    if (passed) {
      return { k: 'open', cls: 'ok', text: 'claimable now', warn: 'the deadline has passed — the owner may sweep what is unclaimed at any time' };
    }
    return { k: 'open', cls: 'ok', text: 'claimable now' };
  }

  /** How many entries one `add`, `set` or `revoke` can carry under a block gas limit: the smaller of
     half the block and EIP-7825's per-transaction cap less `MARGIN`, less the fixed cost, over the
     verb's per-entry cost. Half, because a batch that fills a whole block is one the builder can
     always find a reason to drop. No byte bound: under 2²⁴ gas the largest batch by bytes is 467
     sets, about 30 KB, well inside geth's 128 KB pool limit. BigInt arithmetic because a gas
     limit arrives as one; a `Number` out, because it is a row count. An unknown verb throws rather
     than guess. */
  function batchCap(gasLimit, verb = 'add') {
    const per = PER_ENTRY[verb];
    if (!per) throw new Error(`no cap for ${verb}`);
    const half = BigInt(gasLimit) / 2n, gas = half < TX_CEIL ? half : TX_CEIL;
    return gas <= FIXED ? 0 : Number((gas - FIXED) / per);
  }

  /** One batch of `n` entries against the chain's own estimate for it: `{ gas }`, the estimate plus
     `MARGIN` rounded up, when that is at most half the block and at most 2²⁴; else `{ n }`, the
     smaller count to estimate next, scaled down by how far over it came (the fixed cost scales with
     it, so the next try errs small), or 0 when one entry does not fit. */
  function fitBatch(n, estimate, gasLimit) {
    const gas = (BigInt(estimate) * MARGIN.num + MARGIN.den - 1n) / MARGIN.den;
    const half = BigInt(gasLimit) / 2n, ceil = half < TX_GAS_MAX ? half : TX_GAS_MAX;
    if (gas <= ceil) return { gas };
    return { n: Math.max(0, Math.min(n - 1, Number(BigInt(n) * ceil / gas))) };
  }

  /** How many entries fit, from the estimates for one and for two: an endpoint does not estimate a
     batch over what one transaction may carry, it refuses it as an empty revert, so the size is
     found from the per-entry slope instead and `fitBatch` then holds it to the estimate. At least 1. */
  function fitFromTwo(e1, e2, gasLimit) {
    const one = BigInt(e1), per = BigInt(e2) - one, fixed = one - per;
    const half = BigInt(gasLimit) / 2n, ceil = (half < TX_GAS_MAX ? half : TX_GAS_MAX) * MARGIN.den / MARGIN.num;
    if (per <= 0n || ceil <= one) return 1;
    return Number((ceil - fixed) / per);
  }

  /** The solvency bar's three figures and its two widths, from one snapshot.

     `funded` is `balance + claimed`: what the drop holds plus what it has already paid out.
     `balance` alone shrinks with every claim, so a rail measured on it would shrink under a fill
     that did not, and `allocated` would cross outside the rail the moment a further row was
     listed. `surplus` is what the drop holds beyond what it owes, which is what `sweep` may take.

     `claimed` is the contract's running total (#50), so every figure here holds at any size. */
  function solvency(snap) {
    const balance = BigInt(snap.balance), unclaimed = BigInt(snap.unclaimed), claimed = BigInt(snap.claimed);
    const funded = balance + claimed;
    const allocated = unclaimed + claimed;
    return {
      funded,
      allocated,
      claimed,
      surplus: balance > unclaimed ? balance - unclaimed : 0n,
      allocatedPct: pctOf(allocated, funded),
      claimedPct: pctOf(claimed, funded),
    };
  }

  /* The `Underfunded` sentence, in one place: `revertMessage` says it for a refused write and
     `parseRows` for a paste the page refuses first, and the two must read the same. */
  const shortBy = text => `${text} short — seed the drop first; the contract refuses an entry it cannot cover`;

  /* Every custom error the two contracts declare, by the selector `cast sig` gives it; test 16
     derives the same keys from `docs/REFERENCE.md`, so the table cannot drift from the ABI.
     Rake's bare-32-byte branch (its #20) is not ported: nothing in `Drop` bubbles a token's word. */
  const ERRORS = {
    '0x30cd7471': () => 'only the owner of this drop can do that', // NotOwner()
    '0x7c214f04': () => 'only an operator can credit — the owner names one with setOperator', // NotOperator()
    /* One line for `init`'s guards, `acceptOwnership` from the wrong account, and ETH into a token drop. */
    '0x82b42900': () => 'this drop will not take that call from this account', // Unauthorized()
    '0x0f2e5b6c': () => 'another call on this drop is still running — try again', // Locked()
    '0x9bf3f1ea': () => 'the table is frozen — nothing can be added, changed or revoked', // TableFrozen()
    '0x1ece0cb3': () => 'the contract refused an entry: a zero address or amount, a strict drop with no deadline, value into a token drop, or an amount below what a row has already claimed', // BadEntry()
    '0xa3d582ec': () => 'an address is already listed — add() refuses it; set changes an amount', // AlreadyListed()
    '0x665c1c57': () => 'that address was never listed — add is the path for a new one', // NotListed()
    '0x969bf728': () => 'nothing to claim for this address — already claimed, revoked, or never listed', // NothingToClaim()
    '0x2a08cb46': (d, unit) => shortBy(unit(Eth.dec(['uint256'], '0x' + d.slice(10))[0])), // Underfunded(uint256)
    '0x197121f5': () => 'the payment failed — the receiving address refused it; the entry stays claimable', // PayFailed()
    '0x203d82d8': () => 'expired — the deadline on this strict drop has passed', // Expired()
    '0x30116425': () => 'a drop already exists at that address — choose another salt #', // DeploymentFailed()
    '0x0c4549ef': () => 'that salt belongs to another wallet', // SaltDoesNotStartWith()
  };

  /** Revert bytes as the one line the page shows (decision 20). `unit` turns wei into the drop's
     unit, for the one error that carries a figure. */
  function revertMessage(data, unit) {
    const d = String(data == null ? '' : data);
    if (!d || d === '0x') return 'reverted';
    const known = ERRORS[d.slice(0, 10).toLowerCase()];
    return known ? known(d, unit || (w => amount(w, null))) : `reverted (${d.slice(0, 10)})`;
  }

  /** A decimal string at `decimals` as a BigInt, or null: not a number, more fractional digits than
     the unit allows, or empty — an empty seed field sends nothing, and the caller decides that. */
  function units(text, decimals) {
    const s = String(text == null ? '' : text).trim();
    /* `.5` and `5.` are what a sheet exports and a hand types; both are read as written. */
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const [whole, frac = ''] = s.split('.');
    const k = Number(decimals);
    if (frac.length > k) return null;
    return BigInt(whole || '0') * 10n ** BigInt(k) + BigInt((frac + '0'.repeat(k)).slice(0, k) || '0');
  }

  /** The sender's 20 bytes then `n` in the low 12 (decision 11). `n` is read as a BigInt from its
     digits, never through a float, and must fit the 12 bytes (the review's R-16): above 2^53 a
     `Number` maps neighbours to one salt, and at 2^96 the salt outgrew a `bytes32`. */
  function salt(sender, n) {
    const k = BigInt(String(n).trim());
    if (k < 1n || k >= 1n << 96n) throw new Error('salt # is 1 to 2^96 − 1');
    return '0x' + String(sender).replace(/^0x/, '').toLowerCase() + k.toString(16).padStart(24, '0');
  }
  /* EIP-55: one case throughout carries no checksum and passes; mixed case has to be the checksum
     itself, as every single-address field on the page already requires (the review's R-06). */
  const sumOk = a => { const h = a.slice(2); return h === h.toLowerCase() || h === h.toUpperCase() || Eth.checksum(a) === a; };
  const BAD_SUM = 'checksum does not match — a character is likely wrong';
  /* One address and one amount: a third field is most often a thousands separator, `1,000` read as
     `1` and `000`, and it is refused rather than dropped (the review's R-22). */
  const EXTRA = 'one address and one amount per line — drop any thousands separator';

  /** The paste editor's reading of one textarea, refusing what `add` would, in the contract's order.
     `listed` is a Set of lowercase addresses from the snapshot — revoked rows included, since
     `AlreadyListed` counts them — and `surplus` is `solvency(snap).surplus`. */
  function parseRows(text, decimals, listed, surplus, unit) {
    const say = unit || (w => amount(w, null));
    const lines = String(text == null ? '' : text).split('\n').map(l => l.trim()).filter(Boolean);
    const seen = new Set();
    let need = 0n, bad = 0, dup = 0, exists = 0;
    const rows = lines.map(line => {
      const [a = '', v = '', ...rest] = line.split(/[,\s;\t]+/);
      const row = { addr: a, amount: 0n };
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { row.bad = 'not an address'; bad++; return row; }
      if (!sumOk(a)) { row.bad = BAD_SUM; bad++; return row; }
      if (rest.some(Boolean)) { row.bad = EXTRA; bad++; return row; }
      row.addr = Eth.checksum(a);
      const amt = units(v, decimals);
      if (amt == null && /^\d*\.\d+$/.test(v)) { row.bad = "more decimals than this drop's unit allows"; bad++; return row; }
      if (amt == null || amt === 0n) { row.bad = 'needs an amount above zero'; bad++; return row; }
      row.amount = amt;
      const key = a.toLowerCase();
      if (seen.has(key)) { row.dup = true; dup++; return row; }
      seen.add(key);
      if (listed && listed.has(key)) { row.exists = true; exists++; return row; }
      need += amt;
      return row;
    });
    const free = BigInt(surplus || 0);
    let why;
    if (!rows.length) why = 'paste addresses and amounts, one pair per line';
    else if (bad) why = `${bad} line${bad === 1 ? '' : 's'} cannot be read`;
    else if (dup) why = 'an address is listed twice — the contract refuses it';
    else if (exists) why = ERRORS['0xa3d582ec']();
    else if (need > free) why = shortBy(say(need - free));
    const ok = !why;
    if (ok) why = `${rows.length} new entr${rows.length === 1 ? 'y' : 'ies'} · ${say(need)} from the surplus`;
    return { rows, ok, why, need };
  }

  /* `set` and `revoke` name rows that exist, so their paste is judged against each row as the
     contract holds it: `rowOf(key)` answers the lowercased address with its entry, or `undefined`
     until `allocationOf` has been read, which holds the batch (`wait`) rather than guessing. A row
     that was never listed reads as zeros. Refusals are the contract's, in its order. */
  const listedRow = e => BigInt(e.allocated) !== 0n || BigInt(e.claimed) !== 0n || BigInt(e.revokedAt) !== 0n;
  const pasted = (text, each, one) => {
    const seen = new Set();
    return String(text == null ? '' : text).split('\n').map(l => l.trim()).filter(Boolean).map(line => {
      const [a = '', v = '', ...rest] = line.split(/[,\s;\t]+/);
      const row = { addr: a, amount: 0n };
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { row.bad = 'not an address'; return row; }
      if (!sumOk(a)) { row.bad = BAD_SUM; return row; }
      if (!one && rest.some(Boolean)) { row.bad = EXTRA; return row; }
      row.addr = Eth.checksum(a);
      const key = a.toLowerCase();
      if (seen.has(key)) { row.dup = true; return row; }
      seen.add(key);
      each(row, v, key);
      return row;
    });
  };
  const verdictOfPaste = (rows, empty) => {
    const bad = rows.filter(r => r.bad).length;
    if (!rows.length) return empty;
    if (bad) return `${bad} line${bad === 1 ? '' : 's'} cannot be sent`;
    if (rows.some(r => r.dup)) return 'an address is on two lines';
    return '';
  };
  /** A paste of `address amount` lines for `set`: each amount replaces its row's. `net` is what the
      whole paste takes from the surplus, negative when it gives back. The contract changes one row
      per transaction, so `rows` is also the order to send them in. */
  function parseSet(text, decimals, rowOf, surplus, unit) {
    const say = unit || (w => amount(w, null));
    let net = 0n, wait = false;
    const rows = pasted(text, (row, v, key) => {
      const amt = units(v, decimals);
      if (amt == null && /^\d*\.\d+$/.test(v)) { row.bad = "more decimals than this drop's unit allows"; return; }
      if (amt == null || amt === 0n) { row.bad = 'needs an amount above zero'; return; }
      row.amount = amt;
      const e = rowOf(key);
      if (e === undefined) { row.wait = wait = true; return; }
      if (!listedRow(e)) { row.bad = 'never listed — add is the path for a new address'; return; }
      if (amt < BigInt(e.claimed)) { row.bad = `below the ${say(BigInt(e.claimed))} this entry has already claimed — claimed is final`; return; }
      row.was = BigInt(e.allocated);
      /* The amount is the entry's total, so what the recipient can still take is the rest. */
      row.claimed = BigInt(e.claimed);
      row.due = amt - row.claimed;
      row.net = amt - row.was;
      net += row.net;
    });
    const free = BigInt(surplus || 0);
    let why = verdictOfPaste(rows, 'paste addresses and new amounts, one pair per line');
    let cls = why && rows.length ? 'bad' : '';
    if (!why && wait) { why = 'reading the rows…'; cls = 'warn'; }
    else if (!why && net > free) { why = shortBy(say(net - free)); cls = 'bad'; }
    const ok = !why;
    if (ok) why = `${rows.length} row${rows.length === 1 ? '' : 's'} · ${net < 0n ? `${say(-net)} back to the surplus` : `${say(net)} from the surplus`}`;
    return { rows, ok, why, cls, net };
  }
  /** A paste of addresses for `revoke`, one per line; anything after the address is ignored. `back`
      is what returns to the surplus. */
  function parseRevoke(text, rowOf, unit) {
    const say = unit || (w => amount(w, null));
    let back = 0n, wait = false;
    const rows = pasted(text, (row, v, key) => {
      const e = rowOf(key);
      if (e === undefined) { row.wait = wait = true; return; }
      if (!listedRow(e)) { row.bad = 'never listed'; return; }
      const due = BigInt(e.allocated) - BigInt(e.claimed);
      if (due === 0n) { row.bad = BigInt(e.revokedAt) !== 0n ? 'already revoked' : 'claimed in full — nothing left to revoke'; return; }
      row.amount = due;
      back += due;
    }, true);
    let why = verdictOfPaste(rows, 'paste the addresses to revoke, one per line');
    let cls = why && rows.length ? 'bad' : '';
    if (!why && wait) { why = 'reading the rows…'; cls = 'warn'; }
    const ok = !why;
    if (ok) why = `${rows.length} entr${rows.length === 1 ? 'y' : 'ies'} · ${say(back)} back to the surplus`;
    return { rows, ok, why, cls, back };
  }

  /** `rows` cut into arrays of at most `cap`, in order. */
  function chunk(rows, cap) {
    /* A cap below 1 never advances `i`: a broken endpoint's gas limit hung the tab (the review's R-19). */
    if (!(cap >= 1)) throw new Error(`batch size ${cap} — the chain's gas limit leaves no room for one entry`);
    const out = [];
    for (let i = 0; i < rows.length; i += cap) out.push(rows.slice(i, i + cap));
    return out;
  }

  /** A `YYYY-MM-DD` date as the last second of that UTC day; `''` is 0, no deadline. A date that
     does not parse, or is not a later day than `now`'s, is null: a deadline on the day it is set is
     a trap, so today is refused along with the past. */
  function dateToDeadline(text, now) {
    const s = String(text == null ? '' : text).trim();
    if (!s) return 0;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const t = Date.UTC(y, mo - 1, d, 23, 59, 59);
    const back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
    const secs_ = t / 1000;
    if (secs_ - Number(now) < DAY || secs_ > 0xffffffff) return null;
    return secs_;
  }

  /** How long ago, in the coarsest unit that is not zero. Integer floors throughout: a page that
     said `1h ago` at fifty-nine minutes would be rounding a fact. */
  function ago(then, now) {
    const d = Math.floor(Number(now) - Number(then));
    if (d < MINUTE) return 'just now';
    if (d < HOUR) return `${Math.floor(d / MINUTE)}m ago`;
    if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
    return `${Math.floor(d / DAY)}d ago`;
  }

  /* Ported from dnznlabs/rake `app/src/model.js` at a5ab262, unchanged: `nodeSentence`, `isThrottle`,
     `windows`, `rangeCap`, `isPruned`, `isWrappedRefusal`. Their comments are Rake's measurements. */
  /** What a node said, when it said something and sent no revert bytes (#373).
   *
   *  A failure with no `data` is not a contract revert — it is the node refusing, and it usually
   *  explains itself: out of gas, a nonce already used, a fee below the floor, a rate limit. The page
   *  printed the bare word `reverted` for all of it, which names the wrong culprit (the contract) and
   *  throws away the one sentence that would have told the reader what to do. So the sentence is kept.
   *
   *  Kept, but not kept whole. These strings carry things a status line should not: a JSON body, a
   *  stack, an upgrade link, the same clause twice. So: one line, the prefix that says nothing
   *  dropped, cut at a clause rather than mid-word, and capped. `null` when there is nothing left
   *  worth printing, which is the caller's signal to fall back to `reverted`. */
  function nodeSentence(message) {
    let s = String(message == null ? '' : message).replace(/\s+/g, ' ').trim();
    if (!s) return null;
    // A wrapped JSON-RPC body: take the inner message rather than printing braces at a reader.
    const inner = /"message"\s*:\s*"([^"]{3,})"/.exec(s);
    if (inner) s = inner[1].trim();
    // `Internal JSON-RPC error.` and friends say only that something went wrong.
    if (/^internal (json-?rpc )?error\.?$/i.test(s)) return null;
    // The prefix is what the bare word already said; what follows it is the part worth reading.
    s = s.replace(/^(execution )?reverted:?\s*/i, '').trim();
    if (!s) return null;
    // A URL in a status line is noise a reader cannot click usefully, and it is usually an upsell.
    s = s.replace(/https?:\/\/\S+/g, '').trim();
    // Cut at the end of a clause if there is one in range, so the line does not stop mid-word.
    if (s.length > 100) {
      const cut = s.slice(0, 100);
      const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '), cut.lastIndexOf('; '));
      s = (at > 40 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, '')) + '…';
    }
    s = s.replace(/[\s.,;:]+$/, '');
    return s.length > 2 ? s : null;
  }

  /* A refusal about **how often**, not about how much or how old. Every shape here was measured in
   * m05-t01d step 1 against a real endpoint; none is guessed:
   *
   *   `25/second request limit reached`            sepolia.base.org, under an HTTP 429
   *   `-32011 request limit reached`               mainnet.base.org, which answers nothing else
   *   `-32005 rate limit exceeded`                 sepolia.gateway.tenderly.co
   *   `-32016 over rate limit`                     rpc.flashbots.net
   *   `You reached Public endpoint rate limit`     eth.drpc.org and base.drpc.org
   *   `the RPC endpoint answered HTTP 429`         what `rpcProvider` raises when the body carries
   *                                                no JSON-RPC error to read, as Base's does not
   *
   * It matters that this is its own question. A throttle is **not** a wall: a depth refusal cannot be
   * passed by asking again, and a rate limit can. So the page keeps `load older` for this one, and
   * says the endpoint is limiting requests rather than implying it has no history to give.
   *
   * `RANGEY` matches the bare word `limit`, so most of these would otherwise be read as a complaint
   * about the width of the window and the walk would halve for the rest of its budget, which neither
   * helps nor explains. This has to be asked first. */
  /* `HTTP 429` anchored, not a bare `429`: a refusal can carry that number as a *figure* — a range
   * cap, a result count — and `CAPS` reads digits out of the same strings, so a loose match would
   * turn a width complaint into a throttle and keep a press that cannot help. `too many requests`
   * was in the first draft of this and is gone: no endpoint measured in step 1 said it, and the rule
   * for this list is measured shapes only. The status code is still read from the object, where it
   * is unambiguous. */
  const THROTTLED = /\brate limit\b|request limit reached|HTTP 429\b/i;
  function isThrottle(text, e) {
    const status = e && e.data && e.data.httpStatus;
    if (status === 429) return true;
    return THROTTLED.test(String(text == null ? '' : text));
  }

  /* An endpoint's answer to `eth_estimateGas` for a batch too big to carry, on which the page splits
   * the batch rather than fail it (#66). Both forms count, because endpoints answer that case both
   * ways and neither form contains the other: a revert with no bytes, which is how Sepolia's endpoint
   * refused an `add` over 2²⁴ on 2026-12-11 (Drop's own refusals all carry bytes, so an empty revert
   * is never the contract speaking); and an out-of-gas error, which says nothing of a revert, as
   * endpoints answered a create that runs out of gas on 2026-12-11: Sepolia
   * `-32003 "out of gas: gas required exceeds: 50000000"`, OP Mainnet
   * `-32003 "out of gas: gas required exceeds: 16777216"`, Arbitrum
   * `-32000 "gas required exceeds allowance (50000100)"`. */
  const OVER_GAS = /gas required exceeds|out of gas/i;
  function isOverGas(e) {
    const msg = String(e && e.message), d = typeof (e && e.data) === 'string' ? e.data : e && e.data && e.data.data;
    return ((!d || d === '0x') && /revert/i.test(msg)) || OVER_GAS.test(msg);
  }

  /* ---- log windows (#76) --------------------------------------------------------------------- */

  /** A block range as the list of windows a provider will accept: inclusive `[a, b]` pairs of at most
     `size` blocks, ascending, together covering `from..to` exactly once. `from > to` is no range at
     all — which is what a distribution created in the head block has behind it — and so is a
     non-positive `size`. Numbers, not BigInts: a block height is far inside `Number`'s exact range,
     and the caller hex-encodes them for the wire. */
  function windows(from, to, size) {
    const lo = BigInt(from), hi = BigInt(to), step = BigInt(size);
    if (step <= 0n || hi < lo) return [];
    const out = [];
    for (let a = lo; a <= hi; a += step) {
      const b = a + step - 1n;
      out.push([Number(a), Number(b > hi ? hi : b)]);
    }
    return out;
  }

  /* The two shapes a provider's range refusal takes, both measured against the live endpoints on
     2026-11-07: publicnode's Sepolia answers `-32701 exceed maximum block range: 50000` and
     `sepolia.base.org` answers `-32614 eth_getLogs is limited to a 200 range` under an HTTP 413. The
     number is the window to retry with, so it is read out rather than guessed at by halving. */
  const CAPS = [/block range:\s*(\d+)/i, /limited to a\s+(\d+)\s+range/i];

  /** The window size a provider's error names, or `null` for an error that names none — including a
     pruned-history refusal, which is about which blocks are kept and not about how many were asked
     for, and so is `isPruned`'s to answer. */
  function rangeCap(message) {
    const s = String(message == null ? '' : message);
    for (const re of CAPS) { const m = re.exec(s); if (m) return Number(m[1]); }
    return null;
  }

  /** Whether a provider refused a range because it no longer holds those blocks (publicnode's
     `4444 pruned history unavailable`). No smaller window fixes this one: the history simply stops
     there, and what the page can say is where. */
  function isPruned(message) {
    return /pruned history/i.test(String(message == null ? '' : message));
  }

  /* A third shape, and the only one with no range left in its text: the wallet's own object,
     substituted for whatever the provider said. Measured through MetaMask on Base Sepolia on
     2026-11-17 (#215), where `sepolia.base.org` refuses an over-range `eth_getLogs` at the
     *transport* level — HTTP 413, with `-32614 eth_getLogs is limited to a 200 range` in the body —
     and MetaMask discards that body and hands the page

         { code: -32080, message: 'RPC endpoint returned HTTP client error.',
           data: { httpStatus: 413, cause: null } }

     The identical refusal from publicnode arrives at HTTP 200 with its body intact, which is the
     whole reason `rangeCap` works on Sepolia and found nothing on Base Sepolia. So `CAPS` cannot be
     widened to catch this: there is no number and no word of range left to match. The *shape* is the
     only evidence the substitution leaves — hence an error-object predicate rather than another
     regex, and hence this is not `rangeCap`'s to answer. */

  /** Whether an error is a range refusal a wallet rewrote, leaving no range in its text: code
     `-32080`, or any object carrying an HTTP 413. Shrinks the window like any other nameless
     refusal — `rangeCap` is `null` for it by construction, so the caller halves. Takes the error
     *object*: a string or `null` cannot carry the shape, and is not this. */
  function isWrappedRefusal(e) {
    if (e == null || typeof e !== 'object') return false;
    if (e.code === -32080) return true;
    const d = e.data;
    return d != null && typeof d === 'object' && d.httpStatus === 413;
  }

  /* Ported from dnznlabs/rake `app/src/model.js` at a5ab262, unchanged but for the home host. */
  /* How a page's URL names its chain, so the network menu can open the same route on another one.
     Each entry rewrites a `URL` from chain `from` to chain `to`, or returns null where its scheme is
     not the one in use; the first that applies wins. A new gateway is a new entry here. */
  const GATEWAYS = [
    // gw44 (drop.dnzn.dev, Rake's decision 66): one origin, the chain is the first path segment.
    (u, from, to) => u.pathname.split('/')[1] === from ? (u.pathname = u.pathname.replace('/' + from, '/' + to), u.href) : null,
    // w3link.io and the local web3url gateway: `<app>.<chain id>.<gateway host>`. Only the second
    // label is the chain: matching any label would rewrite an octet of an IP host.
    (u, from, to) => { const h = u.hostname.split('.'); return h.length > 2 && h[1] === from && /^0x/i.test(h[0]) ? (h[1] = to, u.hostname = h.join('.'), u.href) : null; },
  ];
  const GATEWAY_HOME = 'https://drop.dnzn.dev/';
  /** `href` on chain `to`, keeping route, query and hash. With no gateway recognised it is the
      canonical gateway's copy, so an unknown host still gets a working link, only not its own. */
  function chainHref(href, from, to) {
    for (const g of GATEWAYS) { const r = g(new URL(href), String(from), String(to)); if (r) return r; }
    return GATEWAY_HOME + to + '/' + new URL(href).hash;
  }
  /* Ported from dnznlabs/state-collection `app/src/model.js` at e1ba0d9. `read` until `ok`, at most
     `tries` times: after a receipt the RPC that answers may not have the block yet, and a throw is a
     retry, not a failure. False means it never settled. */
  async function settle(read, ok, tries, ms, sleep) {
    for (let i = 0; i < tries; i++) {
      if (i) await sleep(ms);
      try { await read(); } catch (e) { continue; }
      if (ok()) return true;
    }
    return false;
  }

  /* Ported from shared `templates/dapp/files/app/src/model.js` at 96cc055, for wallet.js (#45), which
     takes both by name. */
  /** The wallet to read and send through, given every EIP-6963 announcement and the `rdns` of the
      one remembered: the remembered one, or the only one that announced, or null. Null is a choice
      to be made, not a failure — with several announced and none remembered the page reads through
      its own endpoint until Connect offers the menu, rather than silently taking whichever wallet
      announced first. */
  function pickWallet(wallets, remembered) {
    const list = Array.isArray(wallets) ? wallets : [];
    const found = remembered ? list.find(w => w && w.info && w.info.rdns === remembered) : null;
    return found || (list.length === 1 ? list[0] : null);
  }
  /** The `localStorage` key for `name`, scoped to a chain when the value is about one. A value that
      is not — the theme, the wallet choice, the disconnect mark — takes no chain id and stays one
      per origin, as a visitor would expect of a preference. */
  function storeKey(name, chainId) {
    const n = String(name);
    return chainId == null || chainId === '' ? n : n + '.' + String(chainId);
  }

  /** What the support form shows, from the `eth_getCode` answer for the distribution's address, or
      `undefined` when there was no answer: the read failed or the page had no provider. Only an
      answer of exactly `0x` says the distribution is not deployed; anything the page did not
      measure is `'unknown'`, so a failed read is never reported as an absence (#97). */
  function giveState(code) {
    if (code === '0x') return 'none';
    return typeof code === 'string' && /^0x(?:[0-9a-f]{2})+$/i.test(code) ? 'on' : 'unknown';
  }

  /* The chains Rake's gateway serves, read from `dnznlabs/rake` `deploy/gw44.json` on `main` on
     2026-12-11, whose last change is 2459f09. A chain missing here gets no link to Rake's app rather
     than one to a page that does not exist. */
  const RAKE_CHAINS = [1, 8453, 11155111, 84532];
  /** Whether a reverse name is plain enough to print in place of an address. Rake's at a5ab262
      (its R10): a forward-confirmed name proves only that its holder set it, not that a reader can
      tell it from another — a Cyrillic `і` or a zero-width character reads as someone else's. True
      only for lowercase ASCII letters, digits and hyphens in at least two dot-separated labels, at
      most 64 characters; no normalisation, so a capital is refused rather than lowered. */
  function plainName(name) {
    const s = String(name);
    return s.length <= 64 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s);
  }

  /** The distribution's page in Rake's app on `chainId`, or null where Rake's gateway does not serve
      that chain (#100). The address is checksummed, so the link reads as the explorer's does. The id
      is a decimal integer or its string; `Number()` alone would read `'0x1'` as chain 1 (#102). */
  function rakeHref(chainId, address) {
    const id = /^[1-9]\d*$/.test(String(chainId)) ? Number(chainId) : NaN;
    return RAKE_CHAINS.includes(id) ? `https://rake.dnzn.dev/${id}/#/distros/${Eth.checksum(address)}` : null;
  }

  return { ENTRY_T, SNAPSHOT_T, amount, verdict, batchCap, fitBatch, fitFromTwo, solvency, ago, revertMessage, units, salt, parseRows, parseSet, parseRevoke, chunk, dateToDeadline, settle, nodeSentence, isThrottle, isOverGas, windows, rangeCap, isPruned, isWrappedRefusal, GATEWAYS, chainHref, pickWallet, storeKey, giveState, RAKE_CHAINS, rakeHref, plainName };
})();
export default Model;
