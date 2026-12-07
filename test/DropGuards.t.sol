// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Drop} from "../src/Drop.sol";
import {DropHarness} from "./DropHarness.sol";
import {MockERC20, RevertingBalanceToken} from "./mocks/Mocks.sol";

/// @dev The guards the surface is not safe without: init, the stipend, bad entries, operators,
/// token conventions and the pages. Split from `DropTest` (#14).
contract DropGuardsTest is DropHarness {
    // -------------------------------------- the guards the surface is not safe without

    function test_initOnceFactoryOnlyAndNameSetOnce() public {
        uint32 deadline = T0 + 1 days;
        Drop d = _ethDrop(1 ether, deadline);
        assertEq(d.name(), "a drop");
        assertEq(d.token(), address(0));
        assertEq(d.deadline(), deadline);
        assertEq(d.owner(), owner);

        vm.prank(stranger);
        vm.expectRevert(Drop.Unauthorized.selector);
        d.init(address(0), owner, "renamed", 0, false);

        // The once-guard, exercised now that the caller really is the factory.
        vm.prank(address(factory));
        vm.expectRevert(Drop.Unauthorized.selector);
        d.init(address(0), owner, "renamed", 0, false);

        // The implementation refuses it even from the factory that deployed it.
        vm.prank(address(factory));
        vm.expectRevert(Drop.Unauthorized.selector);
        impl.init(address(0), owner, "a drop", deadline, false);

        vm.expectRevert(Drop.BadEntry.selector);
        factory.create("a drop", address(0), address(0), 0, false, _salt());

        // ETH into a token drop has no way out.
        MockERC20 token = new MockERC20(MockERC20.Ret.True);
        vm.expectRevert(Drop.BadEntry.selector);
        factory.create{value: 1}("a drop", address(token), owner, 0, false, _salt());

        // A renounced drop stays initialised: the flag, not the owner, is the once-guard.
        vm.prank(owner);
        d.transferOwnership(address(0));
        assertEq(d.owner(), address(0));
        vm.prank(address(factory));
        vm.expectRevert(Drop.Unauthorized.selector);
        d.init(address(0), owner, "a drop", 0, false);
    }

    function test_implementationRejectsEthCloneSeedsUnderStipend() public {
        (bool reached,) = address(impl).call{value: 1}("");
        assertFalse(reached, "the implementation rejects ETH");

        // `transfer` forwards nothing but the 2,300-gas stipend, so `receive` must fit inside it.
        // It fits only because `init` ran in this same call and left the `token` slot warm: a cold
        // `SLOAD` of it costs 2,100 of the 2,300 on its own, and the transfer then fails whether or
        // not `Seeded` is emitted. Measured both ways; see HANDOFF.md § Discoveries.
        Drop d = _ethDrop(0, 0);
        vm.expectEmit(address(d));
        emit Drop.Seeded(address(this), 1 ether);
        payable(address(d)).transfer(1 ether);
        assertEq(address(d).balance, 1 ether);

        MockERC20 token = new MockERC20(MockERC20.Ret.True);
        Drop td = _tokenDrop(address(token), 0, 0);
        (bool stranded,) = address(td).call{value: 1}("");
        assertFalse(stranded, "a token drop refuses ETH");
    }

    function test_badEntry() public {
        Drop d = _ethDrop(10 ether, 0);

        address[] memory zero = _one(address(0));
        uint256[] memory amount = _one(1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(zero, amount);

        address[] memory to = _one(alice);
        uint256[] memory nothing = _one(0);
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(to, nothing);

        uint256[] memory huge = _one(uint256(type(uint128).max) + 1);
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(to, huge);

        address[] memory pair = _two(alice, bob);
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(pair, amount);

        _add(d, alice, 1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.set(_one(alice), _one(0));

        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 1 ether);
        vm.prank(operator);
        vm.expectRevert(Drop.BadEntry.selector);
        d.credit{value: 1}(address(0), 1);

        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.setOperator(address(0), true);

        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.sweep(address(0), 1);

        assertEq(_count(d), 1, "nothing but the one good row was listed");
    }

    function test_operatorsOwnerSetAndRevocable() public {
        Drop d = _ethDrop(0, 0);
        vm.deal(operator, 10 ether);

        vm.prank(stranger);
        vm.expectRevert(Drop.NotOwner.selector);
        d.setOperator(operator, true);

        vm.expectEmit(address(d));
        emit Drop.OperatorSet(operator, true);
        vm.prank(owner);
        d.setOperator(operator, true);
        assertTrue(d.isOperator(operator));

        vm.prank(operator);
        d.credit{value: 1 ether}(alice, 1 ether);
        assertEq(d.allocationOf(alice).allocated, 1 ether);

        vm.expectEmit(address(d));
        emit Drop.OperatorSet(operator, false);
        vm.prank(owner);
        d.setOperator(operator, false);
        assertFalse(d.isOperator(operator));

        uint256 held = operator.balance;
        vm.prank(operator);
        vm.expectRevert(Drop.NotOperator.selector);
        d.credit{value: 1 ether}(alice, 1 ether);
        assertEq(operator.balance, held, "the refused value never left");
    }

    function test_tokenReturnConventions() public {
        // A no-return token (mainnet USDT) counts as success.
        MockERC20 usdt = new MockERC20(MockERC20.Ret.None);
        Drop nd = _tokenDrop(address(usdt), 10e18, 0);
        _add(nd, alice, 1e18);
        vm.prank(alice);
        nd.claim();
        assertEq(usdt.balanceOf(alice), 1e18, "the no-return token moved the balance");
        assertEq(nd.allocationOf(alice).claimed, 1e18);

        // A `false`-returning token is a failure, and the row stays claimable.
        MockERC20 liar = new MockERC20(MockERC20.Ret.False);
        Drop fd = _tokenDrop(address(liar), 10e18, 0);
        _add(fd, alice, 1e18);
        vm.prank(alice);
        vm.expectRevert(Drop.PayFailed.selector);
        fd.claim();
        assertEq(fd.allocationOf(alice).claimed, 0);
        assertEq(fd.unclaimed(), 1e18);

        // The same convention over `transferFrom`.
        vm.prank(owner);
        nd.setOperator(operator, true);
        usdt.mint(operator, 5e18);
        vm.prank(operator);
        usdt.approve(address(nd), 5e18);
        vm.prank(operator);
        nd.credit(alice, 2e18);
        assertEq(nd.allocationOf(alice).allocated, 3e18);

        vm.prank(owner);
        fd.setOperator(operator, true);
        liar.mint(operator, 5e18);
        vm.prank(operator);
        liar.approve(address(fd), 5e18);
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 2e18));
        fd.credit(alice, 2e18);

        // A token whose `balanceOf` reverts: `_balance` bubbles its bytes byte for byte.
        RevertingBalanceToken broken = new RevertingBalanceToken();
        // Through the helper: `init` is the factory's to call, and a zero seed skips the mint this
        // token has no way to serve.
        Drop bd = _tokenDrop(address(broken), 0, 0);
        address[] memory tos = _one(alice);
        uint256[] memory amounts = _one(1e18);
        vm.prank(owner);
        vm.expectRevert(RevertingBalanceToken.BalanceUnavailable.selector);
        bd.add(tos, amounts);
    }

    function test_snapshotPagesAndAllocationOf() public {
        uint32 deadline = T0 + 1 days;
        Drop d = _ethDrop(10 ether, deadline);

        address[] memory five = new address[](5);
        five[0] = alice;
        five[1] = bob;
        five[2] = carol;
        five[3] = dave;
        five[4] = eve;
        uint256[] memory amounts = new uint256[](5);
        for (uint256 i; i < 5; ++i) {
            amounts[i] = 1 ether;
        }
        vm.prank(owner);
        d.add(five, amounts);

        vm.prank(owner);
        d.revoke(_one(carol));
        vm.prank(dave);
        d.claim();

        // Three pages of two: 2, 2, 1.
        address[] memory seen = new address[](5);
        uint256 got;
        for (uint256 off; off < 6; off += 2) {
            Drop.Snapshot memory page = d.snapshot(off, 2);
            assertEq(page.count, 5);
            if (off == 0 || off == 2) assertEq(page.page.length, 2);
            if (off == 4) assertEq(page.page.length, 1);
            for (uint256 j; j < page.page.length; ++j) {
                seen[got++] = page.page[j].to;
            }
        }
        assertEq(got, 5);
        for (uint256 i; i < 5; ++i) {
            assertEq(seen[i], five[i], "listing order");
        }

        // Off the end and a zero limit are empty pages, never a revert.
        Drop.Snapshot memory past = d.snapshot(7, 3);
        assertEq(past.page.length, 0);
        assertEq(past.count, 5);
        Drop.Snapshot memory none = d.snapshot(0, 0);
        assertEq(none.page.length, 0);
        assertEq(none.count, 5);

        // The header.
        Drop.Snapshot memory s = d.snapshot(0, 5);
        assertEq(s.token, address(0));
        assertEq(s.owner, owner);
        assertEq(s.name, "a drop");
        assertEq(s.deadline, deadline);
        assertFalse(s.frozen);
        assertEq(s.balance, address(d).balance);
        assertEq(s.unclaimed, 3 ether, "five listed, one revoked, one claimed");

        // The revoked row and the claimed row both read `allocated == claimed`; only one of them
        // carries a revocation.
        assertEq(s.page[2].allocated, s.page[2].claimed);
        assertEq(s.page[2].revokedAt, T0);
        assertEq(s.page[3].allocated, s.page[3].claimed);
        assertEq(s.page[3].revokedAt, 0);

        Drop.Entry memory absent = d.allocationOf(stranger);
        assertEq(absent.to, stranger);
        assertEq(absent.allocated, 0);
        assertEq(absent.claimed, 0);
        assertEq(absent.revokedAt, 0);
    }

    function test_revokeThenSetRelists() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, alice, 1 ether);

        vm.prank(owner);
        d.revoke(_one(alice));
        assertEq(d.unclaimed(), 0);
        assertEq(d.allocationOf(alice).revokedAt, T0);

        address[] memory victims = _one(alice);
        vm.prank(owner);
        vm.expectRevert(Drop.NothingToClaim.selector);
        d.revoke(victims);

        // A revoked row is still listed, so `set` and not `add` is the way back.
        uint256[] memory amounts = _one(1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.AlreadyListed.selector);
        d.add(victims, amounts);

        vm.prank(owner);
        d.set(_one(alice), _one(2 ether));
        Drop.Entry memory e = d.allocationOf(alice);
        assertEq(e.revokedAt, 0, "set re-opened the row");
        assertEq(e.allocated, 2 ether);
        assertEq(d.unclaimed(), 2 ether);
        assertEq(_count(d), 1, "rows never leave the set");

        // A claimed-out row has nothing to take back either, and keeps what it claimed.
        vm.prank(alice);
        d.claim();
        vm.prank(owner);
        vm.expectRevert(Drop.NothingToClaim.selector);
        d.revoke(victims);
        assertEq(d.allocationOf(alice).claimed, 2 ether, "claimed is untouched");
    }
}
