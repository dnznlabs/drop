/* Every helper the dapp needs that touches neither the DOM nor a provider, so it can be tested
   under node and inlined into index.html unchanged.
   Implicit contract: `Eth` is ambient, as it is for index.html's own script — the build inlines
   eth.js first, and test/model.test.mjs puts the same module on globalThis before calling anything
   here. Nothing at module scope reads it, so the order only matters at call time.

   Ported from dnznlabs/rake `main` at bce6b0f: the shape, this header and the one-measure rule.
   Contents are Drop's.

   The two decoded shapes arrive here already named. `Eth.dec` answers positional arrays — a
   snapshot is a 10-array whose `[9]` is an array of 4-arrays — and index.html names those
   positions once, at the top, because naming them in two places is how the two drift. So `snap`
   here carries `deadline`, `strict`, `balance`, `unclaimed`, `count` and `page`, and an `entry`
   carries `allocated`, `claimed` and `revokedAt`. */
const Model = (() => {
  /* The `Entry` tuple, in one place: `SNAPSHOT_T` is built from it, and `allocationOf()` — the
     viewer's own row, which the panel reads from the contract and never from the page — decodes
     with it directly. */
  const ENTRY_T = '(address,uint128,uint128,uint32)';
  /* The `snapshot()` return type, in one place: every reader of a drop decodes with this. The
     component order is `forge inspect Drop abi`'s, measured, and `docs/REFERENCE.md` § The structs
     is the prose for it: token, owner, name, deadline, frozen, strict, balance, unclaimed, count,
     page. */
  const SNAPSHOT_T = `(address,address,string,uint32,bool,bool,uint256,uint256,uint256,${ENTRY_T}[])`;

  const DAY = 86400, HOUR = 3600, MINUTE = 60;
  const WEI = 10n ** 18n;
  /* One unit of the fourth decimal: the floor below which an ETH amount prints as `< Ξ0.0001`
     rather than as four zeros, so dust never reads as nothing (`runner` #32). */
  const DUST = 10n ** 14n;
  /* The cap's two constants, `docs/REFERENCE.md` § Gas: 69,031 measured per entry plus about 600 of
     calldata, and 21,000 of base plus 45,000 fixed. */
  const PER_ENTRY = 69631n, FIXED = 66000n;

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
      const scale = 10n ** BigInt(unit.decimals == null ? 18 : unit.decimals);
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

  /** How many entries one `add` can carry under a block gas limit: half the block, less the fixed
     cost, over the per-entry cost. Half, because a batch that fills a whole block is one the
     builder can always find a reason to drop. BigInt arithmetic because a gas limit arrives as
     one; a `Number` out, because it is a row count. */
  function batchCap(gasLimit) {
    const half = BigInt(gasLimit) / 2n;
    return half <= FIXED ? 0 : Number((half - FIXED) / PER_ENTRY);
  }

  /** The solvency bar's three figures and its two widths, from one snapshot.

     `funded` is `balance + claimed`: what the drop holds plus what it has already paid out.
     `balance` alone shrinks with every claim, so a rail measured on it would shrink under a fill
     that did not, and `allocated` would cross outside the rail the moment a further row was
     listed. `surplus` is what the drop holds beyond what it owes, which is what `sweep` may take.

     `claimed` is summed over the page, so on a drop longer than one page this is the page's figure
     and the tick that prints it has to say so. */
  function solvency(snap) {
    const balance = BigInt(snap.balance), unclaimed = BigInt(snap.unclaimed);
    let claimed = 0n;
    for (const e of snap.page || []) claimed += BigInt(e.claimed);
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
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const [whole, frac = ''] = s.split('.');
    const k = Number(decimals);
    if (frac.length > k) return null;
    return BigInt(whole) * 10n ** BigInt(k) + BigInt((frac + '0'.repeat(k)).slice(0, k) || '0');
  }

  /** The sender's 20 bytes then `n` in the low 12 (decision 11). Rake's, verbatim. */
  function salt(sender, n) {
    return '0x' + String(sender).replace(/^0x/, '').toLowerCase() + BigInt(n).toString(16).padStart(24, '0');
  }

  /** The paste editor's reading of one textarea, refusing what `add` would, in the contract's order.
     `listed` is a Set of lowercase addresses from the snapshot — revoked rows included, since
     `AlreadyListed` counts them — and `surplus` is `solvency(snap).surplus`. */
  function parseRows(text, decimals, listed, surplus, unit) {
    const say = unit || (w => amount(w, null));
    const lines = String(text == null ? '' : text).split('\n').map(l => l.trim()).filter(Boolean);
    const seen = new Set();
    let need = 0n, bad = 0, dup = 0, exists = 0;
    const rows = lines.map(line => {
      const [a = '', v = ''] = line.split(/[,\s;\t]+/);
      const row = { addr: a, amount: 0n };
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { row.bad = 'not an address'; bad++; return row; }
      row.addr = Eth.checksum(a);
      const amt = units(v, decimals);
      if (amt == null && /^\d+\.\d+$/.test(v)) { row.bad = "more decimals than this drop's unit allows"; bad++; return row; }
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

  /** `rows` cut into arrays of at most `cap`, in order. */
  function chunk(rows, cap) {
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

  return { ENTRY_T, SNAPSHOT_T, amount, verdict, batchCap, solvency, ago, revertMessage, units, salt, parseRows, chunk, dateToDeadline, settle };
})();
export default Model;
