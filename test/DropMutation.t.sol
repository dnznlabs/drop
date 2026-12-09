// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Vm} from "forge-std/Vm.sol";
import {Drop} from "../src/Drop.sol";
import {DropHarness} from "./DropHarness.sol";
import {MockERC20, ProbingRecipient, WideWordToken} from "./mocks/Mocks.sol";

/// @notice What the m03-t03 mutation campaign found the suite silent on: each test pins behaviour
/// `src/Drop.sol` already has, and fails on the survivor its dev note names. `SECURITY.md` § Mutation
/// carries the campaign's figures and the survivors that got a reason instead of a test.
contract DropMutationTest is DropHarness {
    /// @notice Re-entry meets the lock, not the emptied row.
    /// @dev `:129` `revert Locked()` and `:130` `locked = true`, each commented out. The existing
    /// `test_reentrantClaimReverts` passes either way, since `_claim` zeroes the row before it pays.
    function test_reentryMeetsTheLock() public {
        Drop d = _ethDrop(10 ether, 0);
        ProbingRecipient r = new ProbingRecipient(address(d), abi.encodeCall(Drop.claim, ()));
        _add(d, address(r), 1 ether);

        vm.prank(address(r));
        d.claim();

        assertFalse(r.answered(), "re-entry was refused");
        assertEq(r.answer(), abi.encodeWithSelector(Drop.Locked.selector));
        assertEq(address(r).balance, 1 ether, "the outer claim paid");
    }

    /// @notice `add`, `set`, `credit` and `sweep` log what they did; the page's activity is these logs.
    /// @dev `:193` `Added`, `:220` `Set`, `:300` `Credited`, `:334` `Swept`, each commented out.
    function test_writesEmit() public {
        Drop d = _ethDrop(10 ether, 0);

        vm.expectEmit(true, false, false, true, address(d));
        emit Drop.Added(alice, 1 ether);
        _add(d, alice, 1 ether);

        address[] memory tos = _one(alice);
        uint256[] memory amounts = _one(2 ether);
        vm.expectEmit(true, false, false, true, address(d));
        emit Drop.Set(alice, 2 ether);
        vm.prank(owner);
        d.set(tos, amounts);

        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 1 ether);
        vm.expectEmit(true, true, false, true, address(d));
        emit Drop.Credited(operator, bob, 1 ether);
        vm.prank(operator);
        d.credit{value: 1 ether}(bob, 1 ether);

        vm.expectEmit(true, false, false, true, address(d));
        emit Drop.Swept(owner, 3 ether);
        vm.prank(owner);
        d.sweep(owner, 3 ether);
    }

    /// @notice `snapshot` reports the asset and the frozen flag.
    /// @dev `:363` `s.token = token` and `:367` `s.frozen = frozen`, each commented out: every
    /// earlier read was of an ETH drop that was not frozen, where the zero default is the answer.
    function test_snapshotReadsTokenAndFrozen() public {
        MockERC20 t = new MockERC20(MockERC20.Ret.True);
        Drop d = _tokenDrop(address(t), 0, 0);
        assertEq(d.snapshot(0, 0).token, address(t));
        assertFalse(d.snapshot(0, 0).frozen);

        vm.prank(owner);
        d.freeze();

        assertTrue(d.snapshot(0, 0).frozen);
    }

    /// @notice Renouncing logs one event and leaves nothing pending.
    /// @dev `:345` `return;` commented out: the fall-through re-clears `pendingOwner` and logs a
    /// second event, `OwnershipTransferStarted(from, 0)`, which the page would read as a transfer.
    function test_renounceLogsOnce() public {
        Drop d = _ethDrop(0, 0);

        vm.recordLogs();
        vm.prank(owner);
        d.transferOwnership(address(0));
        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 1);
        assertEq(logs[0].topics[0], Drop.OwnershipTransferred.selector);
        assertEq(d.owner(), address(0));
        assertEq(d.pendingOwner(), address(0));
    }

    /// @notice An unfunded create logs no `Seeded`; a funded one does.
    /// @dev `:166` `msg.value != 0` forced `true` (and `>= 0`, and `1 != 0`): a `Seeded` of zero
    /// would put a seed of nothing in the drop's history.
    function test_unfundedCreateLogsNoSeeded() public {
        vm.recordLogs();
        _ethDrop(0, 0);
        assertEq(_seeded(vm.getRecordedLogs()), 0, "unfunded");

        vm.recordLogs();
        _ethDrop(1 ether, 0);
        assertEq(_seeded(vm.getRecordedLogs()), 1, "the control: funded");
    }

    /// @notice `revoke` names an unlisted address as unlisted.
    /// @dev `:231` `_index[row] == 0` forced `false` (and `< 0`): the row's `due` is then zero and
    /// the refusal becomes `NothingToClaim`, which says the row exists.
    function test_revokeUnlistedIsNotListed() public {
        Drop d = _ethDrop(1 ether, 0);
        address[] memory tos = _one(stranger);

        vm.prank(owner);
        vm.expectRevert(Drop.NotListed.selector);
        d.revoke(tos);
    }

    /// @notice ETH sent with a token `credit` is refused, not kept.
    /// @dev `:280` `msg.value != 0` forced `false` (and `< 0`, and `0 != 0`): the pull succeeds and
    /// the ETH is stranded in a drop that cannot pay it out.
    function test_tokenCreditWithEthIsRefused() public {
        MockERC20 t = new MockERC20(MockERC20.Ret.True);
        Drop d = _tokenDrop(address(t), 0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        t.mint(operator, 5);
        vm.prank(operator);
        t.approve(address(d), 5);
        vm.deal(operator, 1);

        vm.prank(operator);
        vm.expectRevert(Drop.BadEntry.selector);
        d.credit{value: 1}(alice, 5);
    }

    /// @notice A batch whose amounts outnumber its addresses is refused, as the reverse is.
    /// @dev `:179` and `:204` `to.length != amount.length` relaxed to `>`: the extra amounts would
    /// be dropped in silence.
    function test_moreAmountsThanAddressesIsRefused() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, alice, 1 ether);
        address[] memory tos = _one(bob);
        uint256[] memory amounts = _two(1 ether, 1 ether);

        vm.startPrank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(tos, amounts);
        tos = _one(alice);
        vm.expectRevert(Drop.BadEntry.selector);
        d.set(tos, amounts);
        vm.stopPrank();
    }

    /// @notice `credit` fills `unclaimed` to exactly `type(uint128).max`, and no further.
    /// @dev `:292` `> type(uint128).max` tightened to `>=`.
    function test_creditFillsToTheWidth() public {
        Drop d = _ethDrop(0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        uint256 max = type(uint128).max;
        vm.deal(operator, max + 1);

        vm.prank(operator);
        d.credit{value: max}(alice, max);
        assertEq(d.unclaimed(), max);

        vm.prank(operator);
        vm.expectRevert(Drop.BadEntry.selector);
        d.credit{value: 1}(bob, 1);
    }

    /// @notice At the deadline's own second the owner may take only the surplus; one second later,
    /// everything.
    /// @dev `:330` `block.timestamp > by` relaxed to `>=`.
    function test_sweepAtTheDeadlineIsSurplusOnly() public {
        uint32 by = T0 + 1 days;
        Drop d = _ethDrop(10 ether, by);
        _add(d, alice, 4 ether);

        vm.warp(by);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 4 ether));
        d.sweep(owner, 10 ether);

        vm.warp(uint256(by) + 1);
        vm.prank(owner);
        d.sweep(owner, 10 ether);
        assertEq(address(d).balance, 0);
    }

    /// @notice A `set` whose total passes the `uint128` width is `BadEntry`, not an arithmetic panic.
    /// @dev `:206` `uint256 next` narrowed to `uint128`: the running total overflows before
    /// `_solvent` can name it.
    function test_setPastTheWidthIsBadEntry() public {
        Drop d = _ethDrop(2, 0);
        _add(d, alice, 1);
        _add(d, bob, 1);
        uint256 max = type(uint128).max;
        address[] memory tos = _two(alice, bob);
        uint256[] memory amounts = _two(max, max);

        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.set(tos, amounts);
    }

    /// @notice A token balance above 2^128 reads whole.
    /// @dev `:450` `abi.decode(data, (uint256))` narrowed to `uint128`, which reverts on the word.
    function test_balanceAboveTheEntryWidthReads() public {
        MockERC20 t = new MockERC20(MockERC20.Ret.True);
        Drop d = _tokenDrop(address(t), 1 << 129, 0);

        assertEq(d.snapshot(0, 0).balance, 1 << 129);
    }

    /// @notice A token answering a transfer with a wide word is a failed transfer, named, not a
    /// bare revert: `claim` says `PayFailed` and `credit` says `Underfunded`.
    /// @dev `:464` and `:471` `abi.decode(data, (uint256)) == 1` narrowed to `uint128`, which reverts
    /// with no data on a word above 2^128, against `_push`'s NatSpec.
    function test_wideTransferWordIsAFailure() public {
        WideWordToken t = new WideWordToken();
        Drop d = Drop(payable(factory.create("a drop", address(t), owner, 0, false, _salt())));
        t.mint(address(d), 10);
        _add(d, alice, 5);

        vm.prank(alice);
        vm.expectRevert(Drop.PayFailed.selector);
        d.claim();

        vm.prank(owner);
        d.setOperator(operator, true);
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1));
        d.credit(bob, 1);
    }

    function _seeded(Vm.Log[] memory logs) private pure returns (uint256 n) {
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].topics[0] == Drop.Seeded.selector) ++n;
        }
    }
}

/// @notice A token whose `transferFrom` delivers `pct`% of what it is asked, burns the drop's
/// balance instead, or reverts, so `credit`'s own measurement has each shape to read.
contract OddToken {
    enum Mode {
        Deliver,
        Shrink,
        Revert
    }

    Mode public mode;
    uint256 public pct = 100;
    mapping(address => uint256) public balanceOf;

    function set(Mode mode_, uint256 pct_) external {
        mode = mode_;
        pct = pct_;
    }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (mode == Mode.Revert) revert("no");
        balanceOf[from] -= amount;
        if (mode == Mode.Shrink) balanceOf[to] -= 1;
        else balanceOf[to] += amount * pct / 100;
        return true;
    }
}

/// @notice What the close-out campaign at `09a654c` found the suite silent on, all in m03-t05's
/// `credit`: each fails on the survivor its dev note names, and passes on `src/`.
contract DropCreditMutationTest is DropHarness {
    function _odd(OddToken t) private returns (Drop d) {
        d = Drop(payable(factory.create("a drop", address(t), owner, 0, false, _salt())));
        vm.prank(owner);
        d.setOperator(operator, true);
        t.mint(operator, 1000);
    }

    /// @notice A short credit names its shortfall.
    /// @dev `:290` `amount - got` as `amount / got` or `amount % got`: at a 1% fee all three are 1,
    /// so the existing tests cannot tell them apart; at 30% they are 70, 3 and 10.
    function test_aShortCreditNamesItsShortfall() public {
        OddToken t = new OddToken();
        Drop d = _odd(t);
        t.set(OddToken.Mode.Deliver, 30);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 70));
        d.credit(alice, 100);
    }

    /// @notice A token that delivers more than asked is credited the amount asked, and the rest is
    /// surplus.
    /// @dev `:290` `got < amount` as `got != amount`, which refuses an over-delivery.
    function test_anOverDeliveryIsCreditedTheAmountAsked() public {
        OddToken t = new OddToken();
        Drop d = _odd(t);
        t.set(OddToken.Mode.Deliver, 150);

        vm.prank(operator);
        d.credit(alice, 100);

        assertEq(d.allocationOf(alice).allocated, 100);
        assertEq(t.balanceOf(address(d)), 150);
    }

    /// @notice A pull that leaves the drop holding less is a shortfall of the whole amount, not a
    /// panic.
    /// @dev `:289` `got < before ? 0 : got - before` with the condition `false`, which underflows.
    function test_aPullThatShrinksTheBalanceIsRefused() public {
        OddToken t = new OddToken();
        Drop d = _odd(t);
        t.mint(address(d), 10);
        t.set(OddToken.Mode.Shrink, 0);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 100));
        d.credit(alice, 100);
    }

    /// @notice A `transferFrom` that reverts is a failed pull, named.
    /// @dev `:483` `if (!ok) return false` as `revert()`, a bare revert in place of `Underfunded`.
    function test_aRevertingPullIsUnderfunded() public {
        OddToken t = new OddToken();
        Drop d = _odd(t);
        t.set(OddToken.Mode.Revert, 0);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 100));
        d.credit(alice, 100);
    }

    /// @notice A short ETH credit is refused for what it lacks, even where the drop's surplus would
    /// cover it.
    /// @dev `:277` `msg.value < amount` as `false`: `_solvent` then passes on the surplus.
    function test_aShortEthCreditIsNotCoveredBySurplus() public {
        Drop d = _ethDrop(10 ether, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 1 ether);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1 ether));
        d.credit{value: 1 ether}(alice, 2 ether);
    }
}
