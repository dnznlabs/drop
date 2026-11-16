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

  /** How long ago, in the coarsest unit that is not zero. Integer floors throughout: a page that
     said `1h ago` at fifty-nine minutes would be rounding a fact. */
  function ago(then, now) {
    const d = Math.floor(Number(now) - Number(then));
    if (d < MINUTE) return 'just now';
    if (d < HOUR) return `${Math.floor(d / MINUTE)}m ago`;
    if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
    return `${Math.floor(d / DAY)}d ago`;
  }

  return { ENTRY_T, SNAPSHOT_T, amount, verdict, batchCap, solvency, ago };
})();
export default Model;
