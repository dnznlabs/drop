// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";
import {Drop, DropFactory} from "../../src/Drop.sol";
import {MockERC20, RejectingRecipient, ReentrantRecipient} from "../mocks/Mocks.sol";

/// @notice The one caller the invariant fuzzer is allowed. It owns one drop created through the real
/// factory, in one of four configurations (ETH or token, strict or not), and wraps every
/// state-changing entry point that drop has in exactly one function, each making exactly one call into
/// the drop. The method is `rake`'s `test/invariant/DistributionHandler.sol` at `76eeba1`.
///
/// @dev The rules that make a green run mean something:
///
/// 1. **Every expected refusal is caught and counted, never left to bubble.** `fail_on_revert` is
///    false, so a bubbled revert is silently discarded and a handler that reaches nothing reads as
///    green as one that works. `accepted[i]` and `absorbed[i]` split `calls[i]`, and
///    `afterInvariant` prints them under `INV_SUMMARY=1`. A refusal whose selector is not one of
///    `Drop`'s errors (a panic, an empty revert) is counted in `unexpected`, which must stay 0.
/// 2. **Ghosts follow the spec, not the drop.** A call that succeeds updates the ghosts only where
///    `src/Drop.sol`'s rules say it could have succeeded (the right caller, not frozen, the row's
///    state). A success the rules forbid leaves the ghosts where they were, so the drop and its
///    ghost diverge and a property names it.
/// 3. **Bounded actors.** Every recipient, operator and sweep destination is drawn from fixed sets
///    disjoint from one another, so each recipient's balance is exactly what it claimed.
contract DropHandler is CommonBase, StdUtils {
    uint256 internal constant ADD = 0;
    uint256 internal constant SET = 1;
    uint256 internal constant REVOKE = 2;
    uint256 internal constant CLAIM = 3;
    uint256 internal constant CLAIM_FOR = 4;
    uint256 internal constant CREDIT = 5;
    uint256 internal constant SEED = 6;
    uint256 internal constant SWEEP = 7;
    uint256 internal constant SET_OPERATOR = 8;
    uint256 internal constant FREEZE = 9;
    uint256 internal constant TRANSFER_OWNERSHIP = 10;
    uint256 internal constant ACCEPT_OWNERSHIP = 11;
    uint256 internal constant WARP = 12;
    uint256 public constant ENTRY_POINTS = 13;

    /// @dev `freeze` and a renounce end most of a run, so each is drawn once in `RARE` of its own calls
    /// and the rest are counted as `skipped` without a call into the drop.
    uint256 public constant RARE = 64;
    /// @dev One in `STRANGE` owner-only calls is sent by the stranger, so `NotOwner` is reached.
    uint256 internal constant STRANGE = 16;

    uint32 public constant T0 = 1_800_000_000;
    uint32 public constant DEADLINE = T0 + 3 days;
    uint256 public constant RECIPIENTS = 5;
    uint256 public constant OPERATORS = 2;

    address public constant OWNER = address(0xB0B);
    address public constant NEXT_OWNER = address(0xB0C);
    address public constant STRANGER = address(0x5EE);
    address public constant SINK = address(0x51C);

    Drop public immutable drop;
    MockERC20 public immutable token;
    bool public immutable strict;
    RejectingRecipient public immutable rejecting;
    ReentrantRecipient public immutable reentrant;

    address[RECIPIENTS] public recipients;
    address[OPERATORS] public operators;

    /// @dev Ghost rows, keyed by recipient. `revokedAt` is the clock when the last table write was a
    /// `revoke`, else 0.
    struct Row {
        uint128 allocated;
        uint128 claimed;
        uint32 revokedAt;
    }

    mapping(address => Row) public rows;
    address[] internal _listed;
    mapping(address => bool) public listed;
    mapping(address => uint256) public paid;
    mapping(address => bool) public isOperator;

    uint256 public valueIn;
    uint256 public valueOut;
    uint256 public totalClaimed;
    bool public sweptPastDeadline;

    bool public frozen;
    /// @dev The table and the operator map as they stood when `freeze` landed.
    mapping(address => Row) public frozenRows;
    mapping(address => bool) public frozenOperator;
    uint256 public frozenCount;

    address public owner;
    address public pendingOwner;
    bool public renounced;

    /// @dev The clock, so no ghost reads a `block.timestamp` the optimizer might have cached.
    uint256 public clock;

    uint256 public strictPaidPastDeadline;
    uint256 public unexpected;
    bytes public lastUnexpected;
    uint256 public countHigh;
    uint256 public claimedHigh;
    uint256 public countFell;
    uint256 public claimedFell;

    uint256[ENTRY_POINTS] public calls;
    uint256[ENTRY_POINTS] public accepted;
    uint256[ENTRY_POINTS] public absorbed;
    uint256[ENTRY_POINTS] public skipped;

    constructor(DropFactory factory, bool isToken, bool strict_) {
        clock = T0;
        strict = strict_;
        token = isToken ? new MockERC20(MockERC20.Ret.True) : MockERC20(address(0));

        // The salt's top 20 bytes must be the sender, so the handler is what calls `create`.
        bytes32 salt = bytes32(uint256(uint160(address(this))) << 96) | bytes32(uint256(1));
        drop = Drop(payable(factory.create("inv", address(token), OWNER, DEADLINE, strict_, salt)));
        owner = OWNER;

        rejecting = new RejectingRecipient();
        reentrant = new ReentrantRecipient(address(drop));
        recipients[0] = address(0x1001);
        recipients[1] = address(0x1002);
        recipients[2] = address(0x1003);
        recipients[3] = address(rejecting);
        recipients[4] = address(reentrant);
        operators[0] = address(0x0901);
        operators[1] = address(0x0902);

        vm.prank(OWNER);
        drop.setOperator(operators[0], true);
        isOperator[operators[0]] = true;
    }

    // ---------------------------------------------------------------- the table

    function add(uint256 rowSeed, uint8 n, uint256 amountSeed, uint256 who) external {
        calls[ADD]++;
        (address[] memory to, uint256[] memory amount) = _batch(rowSeed, n, amountSeed, false);
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.add(to, amount) {
            accepted[ADD]++;
            if (!_mayWrite(caller)) return _after();
            for (uint256 i; i < to.length; ++i) {
                if (!listed[to[i]]) _list(to[i]);
                rows[to[i]].allocated = uint128(amount[i]);
            }
        } catch (bytes memory r) {
            _absorb(ADD, r);
        }
        _after();
    }

    function set(uint256 rowSeed, uint8 n, uint256 amountSeed, uint256 who) external {
        calls[SET]++;
        (address[] memory to, uint256[] memory amount) = _batch(rowSeed, n, amountSeed, true);
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.set(to, amount) {
            accepted[SET]++;
            if (!_mayWrite(caller)) return _after();
            for (uint256 i; i < to.length; ++i) {
                Row storage row = rows[to[i]];
                if (!listed[to[i]] || amount[i] < row.claimed) continue;
                row.allocated = uint128(amount[i]);
                row.revokedAt = 0;
            }
        } catch (bytes memory r) {
            _absorb(SET, r);
        }
        _after();
    }

    function revoke(uint256 rowSeed, uint8 n, uint256 who) external {
        calls[REVOKE]++;
        address[] memory to = _pick(rowSeed, n);
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.revoke(to) {
            accepted[REVOKE]++;
            if (!_mayWrite(caller)) return _after();
            for (uint256 i; i < to.length; ++i) {
                Row storage row = rows[to[i]];
                if (row.allocated == row.claimed) continue;
                row.allocated = row.claimed;
                // forge-lint: disable-next-line(unsafe-typecast)
                row.revokedAt = uint32(clock);
            }
        } catch (bytes memory r) {
            _absorb(REVOKE, r);
        }
        _after();
    }

    // ---------------------------------------------------------------- the money paths

    /// @param accept Whether the rejecting recipient takes ETH this time, so both of its paths are
    /// reached. A call into the recipient, not the drop.
    function claim(uint256 rowSeed, bool accept) external {
        calls[CLAIM]++;
        address to = recipients[rowSeed % RECIPIENTS];
        rejecting.setAccept(accept);
        vm.prank(to);
        try drop.claim() {
            accepted[CLAIM]++;
            _paid(to);
        } catch (bytes memory r) {
            _absorb(CLAIM, r);
        }
        _after();
    }

    function claimFor(uint256 rowSeed, bool accept, uint256 who) external {
        calls[CLAIM_FOR]++;
        address to = recipients[rowSeed % RECIPIENTS];
        rejecting.setAccept(accept);
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.claimFor(to) {
            accepted[CLAIM_FOR]++;
            if (caller == owner && !renounced) _paid(to);
        } catch (bytes memory r) {
            _absorb(CLAIM_FOR, r);
        }
        _after();
    }

    /// @param opSeed Draws an operator, or one time in four the stranger, who is never one.
    function credit(uint256 opSeed, uint256 toSeed, uint256 amountSeed) external {
        calls[CREDIT]++;
        address op = opSeed % 4 == 3 ? STRANGER : operators[opSeed % OPERATORS];
        address to = recipients[toSeed % RECIPIENTS];
        uint256 amount = _bound(amountSeed, 1, 5 ether);
        bool ok;
        bytes memory r;
        if (address(token) == address(0)) {
            vm.deal(op, op.balance + amount);
            vm.prank(op);
            try drop.credit{value: amount}(to, amount) {
                ok = true;
            } catch (bytes memory e) {
                r = e;
            }
        } else {
            token.mint(op, amount);
            vm.prank(op);
            token.approve(address(drop), amount);
            vm.prank(op);
            try drop.credit(to, amount) {
                ok = true;
            } catch (bytes memory e) {
                r = e;
            }
        }
        if (!ok) {
            _absorb(CREDIT, r);
            return _after();
        }
        accepted[CREDIT]++;
        valueIn += amount;
        if (strict && clock > DEADLINE) strictPaidPastDeadline++;
        if (!isOperator[op] || frozen) return _after();
        if (!listed[to]) _list(to);
        Row storage row = rows[to];
        // `amount` is bounded to 5 ether above.
        // forge-lint: disable-next-line(unsafe-typecast)
        row.allocated += uint128(amount);
        row.revokedAt = 0;
        _after();
    }

    /// @notice A plain send into an ETH drop, or a token transfer into a token drop.
    function seed(uint256 amountSeed) external {
        calls[SEED]++;
        uint256 amount = _bound(amountSeed, 1, 10 ether);
        if (address(token) == address(0)) {
            vm.deal(address(this), address(this).balance + amount);
            (bool ok, bytes memory r) = address(drop).call{value: amount}("");
            if (!ok) {
                _absorb(SEED, r);
                return _after();
            }
        } else {
            token.mint(address(this), amount);
            require(token.transfer(address(drop), amount), "the mock moves what was minted");
        }
        accepted[SEED]++;
        valueIn += amount;
        _after();
    }

    /// @param amountSeed Bounded to the whole balance, so both the surplus cap and the post-deadline
    /// cap are reached and refused.
    function sweep(uint256 amountSeed, uint256 who) external {
        calls[SWEEP]++;
        uint256 bal = _dropBalance();
        uint256 amount = _bound(amountSeed, 0, bal + 1);
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.sweep(SINK, amount) {
            accepted[SWEEP]++;
            if (caller != owner || renounced) return _after();
            valueOut += amount;
            if (clock > DEADLINE) sweptPastDeadline = true;
        } catch (bytes memory r) {
            _absorb(SWEEP, r);
        }
        _after();
    }

    // ---------------------------------------------------------------- the owner's other powers

    function setOperator(uint256 opSeed, bool allowed, uint256 who) external {
        calls[SET_OPERATOR]++;
        address op = operators[opSeed % OPERATORS];
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.setOperator(op, allowed) {
            accepted[SET_OPERATOR]++;
            if (_mayWrite(caller)) isOperator[op] = allowed;
        } catch (bytes memory r) {
            _absorb(SET_OPERATOR, r);
        }
        _after();
    }

    function freeze(uint256 dice, uint256 who) external {
        calls[FREEZE]++;
        if (!_rare(dice, RARE)) {
            skipped[FREEZE]++;
            return _after();
        }
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.freeze() {
            accepted[FREEZE]++;
            if (!_mayWrite(caller)) return _after();
            frozen = true;
            frozenCount = _listed.length;
            for (uint256 i; i < RECIPIENTS; ++i) {
                frozenRows[recipients[i]] = rows[recipients[i]];
            }
            for (uint256 i; i < OPERATORS; ++i) {
                frozenOperator[operators[i]] = isOperator[operators[i]];
            }
        } catch (bytes memory r) {
            _absorb(FREEZE, r);
        }
        _after();
    }

    /// @param dice A renounce (`address(0)`) once in `RARE`; otherwise the next owner, the current one
    /// (which clears a pending transfer) or the stranger.
    function transferOwnership(uint256 dice, uint256 toSeed, uint256 who) external {
        calls[TRANSFER_OWNERSHIP]++;
        address to;
        if (!_rare(dice, RARE)) {
            uint256 k = toSeed % 4;
            to = k < 2 ? NEXT_OWNER : k == 2 ? (owner == address(0) ? OWNER : owner) : STRANGER;
        }
        address caller = _ownerCaller(who);
        vm.prank(caller);
        try drop.transferOwnership(to) {
            accepted[TRANSFER_OWNERSHIP]++;
            if (caller != owner || renounced) return _after();
            if (to == address(0)) {
                owner = address(0);
                pendingOwner = address(0);
                renounced = true;
            } else {
                pendingOwner = to == owner ? address(0) : to;
            }
        } catch (bytes memory r) {
            _absorb(TRANSFER_OWNERSHIP, r);
        }
        _after();
    }

    function acceptOwnership(uint256 whoSeed) external {
        calls[ACCEPT_OWNERSHIP]++;
        uint256 k = whoSeed % 4;
        address caller = k < 2 ? NEXT_OWNER : k == 2 ? OWNER : STRANGER;
        vm.prank(caller);
        try drop.acceptOwnership() {
            accepted[ACCEPT_OWNERSHIP]++;
            if (caller != pendingOwner || caller == address(0)) return _after();
            owner = caller;
            pendingOwner = address(0);
        } catch (bytes memory r) {
            _absorb(ACCEPT_OWNERSHIP, r);
        }
        _after();
    }

    /// @notice The only way time moves: up to a day a step, so a run of depth 100 or more usually
    /// crosses the three-day deadline and one of 50 often does not.
    function warp(uint32 dt) external {
        calls[WARP]++;
        clock += uint256(keccak256(abi.encode(dt))) % 1 days;
        vm.warp(clock);
        accepted[WARP]++;
        _after();
    }

    // ---------------------------------------------------------------- reads for the invariants

    function listedCount() external view returns (uint256) {
        return _listed.length;
    }

    function listedAt(uint256 i) external view returns (address) {
        return _listed[i];
    }

    function dropBalance() external view returns (uint256) {
        return _dropBalance();
    }

    function balanceOf(address who) external view returns (uint256) {
        return address(token) == address(0) ? who.balance : token.balanceOf(who);
    }

    /// @notice One short label per entry point, for `afterInvariant`'s summary.
    function labels() external pure returns (string[ENTRY_POINTS] memory l) {
        l[ADD] = "add";
        l[SET] = "set";
        l[REVOKE] = "revoke";
        l[CLAIM] = "claim";
        l[CLAIM_FOR] = "claimFor";
        l[CREDIT] = "credit";
        l[SEED] = "seed";
        l[SWEEP] = "sweep";
        l[SET_OPERATOR] = "setOperator";
        l[FREEZE] = "freeze";
        l[TRANSFER_OWNERSHIP] = "transferOwnership";
        l[ACCEPT_OWNERSHIP] = "acceptOwnership";
        l[WARP] = "warp";
    }

    // ---------------------------------------------------------------- internals

    /// @dev The caller of an owner-only function: the owner, or the stranger one time in `STRANGE`.
    /// A renounced drop has no owner, so the last one tries and is refused.
    function _ownerCaller(uint256 who) internal view returns (address) {
        if (_rare(who, STRANGE)) return STRANGER;
        return owner == address(0) ? OWNER : owner;
    }

    /// @dev True once in `odds`, through a hash: the fuzzer draws 0 and other edge values far more
    /// often than uniformly, and `x % 64 == 0` measured at about one in fifteen.
    function _rare(uint256 x, uint256 odds) internal pure returns (bool) {
        return uint256(keccak256(abi.encode(x))) % odds == 0;
    }

    /// @dev Whether `src/Drop.sol`'s rules allow `caller` to write the table or the operator map.
    function _mayWrite(address caller) internal view returns (bool) {
        return caller == owner && !renounced && !frozen;
    }

    /// @dev One to four recipients, repeats allowed (decision 28), with amounts that mostly land:
    /// `add` splits the surplus, `set` adds a share of it to what each row already claimed.
    function _batch(uint256 seed_, uint8 n, uint256 amountSeed, bool forSet)
        internal
        view
        returns (address[] memory to, uint256[] memory amount)
    {
        to = _pick(seed_, n);
        amount = new uint256[](to.length);
        uint256 bal = _dropBalance();
        uint256 owed = drop.unclaimed();
        uint256 share = bal > owed ? (bal - owed) / to.length : 0;
        for (uint256 i; i < to.length; ++i) {
            uint256 base = forSet ? rows[to[i]].claimed : 0;
            uint256 room = forSet ? rows[to[i]].allocated - rows[to[i]].claimed + share : share;
            amount[i] = base + _bound(uint256(keccak256(abi.encode(amountSeed, i))), 1, room > 1 ? room : 1);
        }
    }

    function _pick(uint256 seed_, uint8 n) internal view returns (address[] memory to) {
        to = new address[](_bound(n, 1, 4));
        for (uint256 i; i < to.length; ++i) {
            to[i] = recipients[uint256(keccak256(abi.encode(seed_, i))) % RECIPIENTS];
        }
    }

    function _list(address to) internal {
        listed[to] = true;
        _listed.push(to);
    }

    /// @dev A landed claim of `to`'s row, applied by the spec: what was due is paid and the row is
    /// claimed out. Nothing was due means the drop paid what the spec says it could not, which the
    /// ghost does not follow, so the recipient's balance and the conservation property diverge.
    function _paid(address to) internal {
        if (strict && clock > DEADLINE) strictPaidPastDeadline++;
        Row storage row = rows[to];
        uint128 due = row.allocated - row.claimed;
        row.claimed = row.allocated;
        paid[to] += due;
        totalClaimed += due;
        valueOut += due;
    }

    function _absorb(uint256 i, bytes memory r) internal {
        absorbed[i]++;
        if (!_known(r)) {
            unexpected++;
            lastUnexpected = r;
        }
    }

    function _known(bytes memory r) internal pure returns (bool) {
        if (r.length != 4 && r.length != 36) return false;
        // The length was checked above; a selector is the first four bytes by definition.
        // forge-lint: disable-next-line(unsafe-typecast)
        bytes4 s = bytes4(r);
        return s == Drop.NotOwner.selector || s == Drop.NotOperator.selector || s == Drop.Unauthorized.selector
            || s == Drop.Locked.selector || s == Drop.TableFrozen.selector || s == Drop.BadEntry.selector
            || s == Drop.AlreadyListed.selector || s == Drop.NotListed.selector || s == Drop.NothingToClaim.selector
            || s == Drop.Underfunded.selector || s == Drop.PayFailed.selector || s == Drop.Expired.selector;
    }

    /// @dev The high-water marks of `count` and `totalClaimed`, read after every call, so "never
    /// falls" is checked at each step rather than only where an invariant happens to run.
    function _after() internal {
        Drop.Snapshot memory s = drop.snapshot(0, 0);
        if (s.count < countHigh) countFell++;
        if (s.claimed < claimedHigh) claimedFell++;
        if (s.count > countHigh) countHigh = s.count;
        if (s.claimed > claimedHigh) claimedHigh = s.claimed;
    }

    function _dropBalance() internal view returns (uint256) {
        return address(token) == address(0) ? address(drop).balance : token.balanceOf(address(drop));
    }

    receive() external payable {}
}
