// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Drop, DropFactory} from "../src/Drop.sol";
import {
    MockERC20,
    RejectingRecipient,
    ReentrantRecipient,
    RevertingBalanceToken,
    WritingRecipient
} from "./mocks/Mocks.sol";

contract DropTest is Test {
    /// @dev Every timestamp in this file derives from `T0`. With `via_ir` the optimizer can fold a
    /// cached `block.timestamp` and move it across a `vm.warp`, so no test reads the live clock.
    /// `uint32` so that no deadline expression needs a cast, which `forge lint` would flag.
    uint32 private constant T0 = 1_800_000_000;

    DropFactory private factory;
    Drop private impl;
    /// @dev The low 12 bytes of each drop's salt, so one test can create several.
    uint96 private nonce;

    address private owner;
    address private alice;
    address private bob;
    address private carol;
    address private dave;
    address private eve;
    address private operator;
    address private stranger;

    function setUp() public {
        vm.warp(T0);
        // Every drop below is created through the factory, so the `factory` `init` demands is the
        // real one and the implementation is the factory's.
        factory = new DropFactory();
        impl = Drop(payable(factory.implementation()));

        owner = makeAddr("owner");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        carol = makeAddr("carol");
        dave = makeAddr("dave");
        eve = makeAddr("eve");
        operator = makeAddr("operator");
        stranger = makeAddr("stranger");

        vm.deal(address(this), 1_000 ether);
    }

    receive() external payable {}

    // ---------------------------------------------------------------- harness

    /// @dev Decision 11: the top 20 bytes of a salt are its sender, the low 12 are free.
    function _salt() private returns (bytes32) {
        return bytes32((uint256(uint160(address(this))) << 96) | ++nonce);
    }

    function _ethDrop(uint256 seed, uint32 deadline) private returns (Drop d) {
        d = Drop(payable(factory.create{value: seed}("a drop", address(0), owner, deadline, false, _salt())));
    }

    function _tokenDrop(address token, uint256 seed, uint32 deadline) private returns (Drop d) {
        d = Drop(payable(factory.create("a drop", token, owner, deadline, false, _salt())));
        if (seed != 0) MockERC20(token).mint(address(d), seed);
    }

    function _one(address to) private pure returns (address[] memory a) {
        a = new address[](1);
        a[0] = to;
    }

    function _one(uint256 amount) private pure returns (uint256[] memory a) {
        a = new uint256[](1);
        a[0] = amount;
    }

    function _two(address x, address y) private pure returns (address[] memory a) {
        a = new address[](2);
        a[0] = x;
        a[1] = y;
    }

    function _two(uint256 x, uint256 y) private pure returns (uint256[] memory a) {
        a = new uint256[](2);
        a[0] = x;
        a[1] = y;
    }

    function _add(Drop d, address to, uint256 amount) private {
        address[] memory tos = _one(to);
        uint256[] memory amounts = _one(amount);
        vm.prank(owner);
        d.add(tos, amounts);
    }

    function _count(Drop d) private view returns (uint256) {
        return d.snapshot(0, 0).count;
    }

    // ------------------------------------------------ M01 criterion 2, t01 rows

    function testFuzz_solvencyAcrossInterleavings(uint256 seed) public {
        uint32 deadline = T0 + 1 days;
        Drop d = _ethDrop(10 ether, deadline);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 500 ether);

        address[] memory pool = new address[](4);
        pool[0] = alice;
        pool[1] = bob;
        pool[2] = carol;
        pool[3] = address(new RejectingRecipient());

        // Tracked rather than read off `block.timestamp`, which the optimizer may fold past a warp.
        bool warped;
        bool loose;

        for (uint256 i; i < 32; ++i) {
            seed = uint256(keccak256(abi.encode(seed, i)));
            address who = pool[seed % 4];
            uint256 amount = ((seed >> 8) % 3 ether) + 1;

            uint256 step = (seed >> 16) % 7;
            if (step == 0) {
                address[] memory tos = _one(who);
                uint256[] memory amounts = _one(amount);
                vm.prank(owner);
                try d.add(tos, amounts) {} catch {}
            } else if (step == 1) {
                // Two rows a call, both from a pool of four, so the batch total and an address named
                // twice are both drawn often.
                address[] memory tos = _two(who, pool[(seed >> 24) % 4]);
                uint256[] memory amounts = _two(amount, ((seed >> 32) % 3 ether) + 1);
                vm.prank(owner);
                try d.set(tos, amounts) {} catch {}
            } else if (step == 2) {
                address[] memory tos = _one(who);
                vm.prank(owner);
                try d.revoke(tos) {} catch {}
            } else if (step == 3) {
                vm.prank(owner);
                try d.claimFor(who) {} catch {}
            } else if (step == 4) {
                vm.prank(operator);
                try d.credit{value: amount}(who, amount) {} catch {}
            } else if (step == 5) {
                vm.prank(owner);
                try d.sweep(owner, amount) {
                    if (warped) loose = true;
                } catch {}
            } else {
                vm.warp(deadline + 1);
                warped = true;
            }

            // The sum comes off the page, never from the contract's own `unclaimed`.
            Drop.Snapshot memory s = d.snapshot(0, _count(d));
            uint256 sum;
            uint256 paid;
            for (uint256 j; j < s.page.length; ++j) {
                sum += s.page[j].allocated - s.page[j].claimed;
                paid += s.page[j].claimed;
            }
            assertEq(s.unclaimed, sum, "unclaimed is not the sum over the page");
            assertEq(s.claimed, paid, "the claimed total is not the sum over the page (#50)");
            if (!loose) assertGe(s.balance, s.unclaimed, "the drop promised more than it holds");
        }
    }

    function testFuzz_setConsistentThroughAddRevoke(uint8 n, uint256 seed) public {
        uint256 count = bound(n, 1, 40);
        Drop d = _ethDrop(200 ether, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 10 ether);

        address[] memory all = new address[](count);
        for (uint256 i; i < count; ++i) {
            all[i] = vm.addr(i + 1);
        }

        // Two or three batches.
        uint256 batches = 2 + (seed % 2);
        uint256 done;
        for (uint256 b; b < batches; ++b) {
            uint256 take = b + 1 == batches ? count - done : (count - done) / (batches - b);
            if (take == 0) continue;
            address[] memory tos = new address[](take);
            uint256[] memory amounts = new uint256[](take);
            for (uint256 k; k < take; ++k) {
                tos[k] = all[done + k];
                amounts[k] = 1 ether;
            }
            done += take;
            vm.prank(owner);
            d.add(tos, amounts);
        }
        assertEq(_count(d), count, "count after the batches");

        // Revoke a seed-chosen subset.
        bool[] memory revoked = new bool[](count);
        uint256 m;
        for (uint256 i; i < count; ++i) {
            if (uint256(keccak256(abi.encode(seed, "revoke", i))) % 2 == 1) {
                revoked[i] = true;
                m++;
            }
        }
        if (m != 0) {
            address[] memory subset = new address[](m);
            uint256 p;
            for (uint256 i; i < count; ++i) {
                if (revoked[i]) subset[p++] = all[i];
            }
            vm.prank(owner);
            d.revoke(subset);
        }

        // `set` some of those back.
        bool[] memory reset = new bool[](count);
        for (uint256 i; i < count; ++i) {
            if (revoked[i] && uint256(keccak256(abi.encode(seed, "set", i))) % 2 == 1) {
                reset[i] = true;
                vm.prank(owner);
                d.set(_one(all[i]), _one(2 ether));
            }
        }

        // `credit` one of them. It re-opens `all[0]` whatever happened to it above.
        vm.prank(operator);
        d.credit{value: 1 ether}(all[0], 1 ether);

        assertEq(_count(d), count, "count never changes: rows never leave the set");

        // The pages, concatenated, are every address exactly once in add order.
        address[] memory seen = new address[](count);
        uint256 got;
        for (uint256 off; off < count; off += 7) {
            Drop.Snapshot memory s = d.snapshot(off, 7);
            assertEq(s.count, count, "the header's count on every page");
            for (uint256 j; j < s.page.length; ++j) {
                Drop.Entry memory row = s.page[j];
                Drop.Entry memory direct = d.allocationOf(row.to);
                assertEq(direct.to, row.to, "allocationOf disagrees with the page");
                assertEq(direct.allocated, row.allocated, "allocated");
                assertEq(direct.claimed, row.claimed, "claimed");
                assertEq(direct.revokedAt, row.revokedAt, "revokedAt");
                seen[got++] = row.to;
            }
        }
        assertEq(got, count, "the pages cover the table exactly");
        for (uint256 i; i < count; ++i) {
            assertEq(seen[i], all[i], "listing order is add order");
        }

        // A re-set row is re-opened; a revoked row that was neither re-set nor credited still reads
        // the revocation. `all[0]` is excluded: the credit above re-opened it.
        for (uint256 i = 1; i < count; ++i) {
            if (reset[i]) {
                assertEq(d.allocationOf(all[i]).revokedAt, 0, "set re-opens a revoked row");
                assertEq(d.allocationOf(all[i]).allocated, 2 ether, "set wrote the new allocation");
            } else if (revoked[i]) {
                assertEq(d.allocationOf(all[i]).revokedAt, T0, "the revocation stands");
            }
        }

        // Every listed address, revoked or not, refuses a second `add`.
        address[] memory again = _one(all[count - 1]);
        uint256[] memory amt = _one(1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.AlreadyListed.selector);
        d.add(again, amt);
    }

    function test_addExistingReverts() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, alice, 1 ether);
        assertEq(_count(d), 1);

        address[] memory dupe = _one(alice);
        uint256[] memory dupeAmount = _one(1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.AlreadyListed.selector);
        d.add(dupe, dupeAmount);

        // The same address twice inside one batch is the same refusal.
        address[] memory batch = _two(bob, bob);
        uint256[] memory batchAmounts = _two(1 ether, 1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.AlreadyListed.selector);
        d.add(batch, batchAmounts);

        assertEq(_count(d), 1, "the refused batch left no row");
        assertEq(d.allocationOf(bob).allocated, 0, "bob was never listed");
    }

    function test_setMissingOrBelowClaimedReverts() public {
        Drop d = _ethDrop(10 ether, 0);

        vm.prank(owner);
        vm.expectRevert(Drop.NotListed.selector);
        d.set(_one(bob), _one(1));

        _add(d, alice, 2 ether);
        vm.prank(alice);
        d.claim();
        assertEq(d.unclaimed(), 0);

        // Decision 1: claimed is final.
        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.set(_one(alice), _one(1 ether));

        vm.prank(owner);
        d.set(_one(alice), _one(2 ether));
        assertEq(d.unclaimed(), 0, "setting back to the claimed amount owes nothing");

        vm.prank(owner);
        d.set(_one(alice), _one(3 ether));
        assertEq(d.unclaimed(), 1 ether);

        Drop.Entry memory e = d.allocationOf(alice);
        assertEq(e.allocated, 3 ether);
        assertEq(e.claimed, 2 ether);
    }

    function test_setBatch() public {
        Drop d = _ethDrop(1 ether, 0);
        _add(d, alice, 0.5 ether);
        _add(d, bob, 0.3 ether);

        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.set(_two(alice, bob), _one(0.1 ether));

        // One balance read per batch: alice gives back what bob takes, so a batch that single
        // calls in this order could not cover lands whole.
        vm.prank(owner);
        d.set(_two(bob, alice), _two(0.9 ether, 0.1 ether));
        assertEq(d.unclaimed(), 1 ether);

        // The shortfall named is the batch's, and a refused batch changes no row.
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 0.3 ether));
        d.set(_two(alice, bob), _two(0.2 ether, 1.1 ether));
        assertEq(d.allocationOf(alice).allocated, 0.1 ether);

        vm.prank(owner);
        vm.expectRevert(Drop.NotListed.selector);
        d.set(_two(alice, carol), _two(0.2 ether, 0.1 ether));

        // Named twice: the later amount stands.
        vm.prank(owner);
        d.set(_two(alice, alice), _two(0.05 ether, 0.02 ether));
        assertEq(d.allocationOf(alice).allocated, 0.02 ether);
        assertEq(d.unclaimed(), 0.92 ether);
    }

    function test_addSetPastSurplusRevertsWithShortfall() public {
        Drop d = _ethDrop(1 ether, 0);
        _add(d, alice, 0.6 ether);

        // 0.6 listed + 0.6 more against a 1 ether balance: the shortfall named is the batch's.
        address[] memory tos = _two(bob, carol);
        uint256[] memory amounts = _two(0.3 ether, 0.3 ether);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 0.2 ether));
        d.add(tos, amounts);
        assertEq(_count(d), 1, "the refused batch listed nobody");

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 0.4 ether));
        d.set(_one(alice), _one(1.4 ether));

        vm.prank(owner);
        d.set(_one(alice), _one(1 ether));
        assertEq(d.unclaimed(), 1 ether);

        address[] memory one = _one(bob);
        uint256[] memory wei_ = _one(1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1));
        d.add(one, wei_);
    }

    function test_claimPathsAndRefusals() public {
        WritingRecipient r = new WritingRecipient();
        Drop d = _ethDrop(10 ether, 0);

        address[] memory tos = new address[](3);
        tos[0] = alice;
        tos[1] = address(r);
        tos[2] = carol;
        uint256[] memory amounts = new uint256[](3);
        amounts[0] = 1 ether;
        amounts[1] = 1 ether;
        amounts[2] = 1 ether;
        vm.prank(owner);
        d.add(tos, amounts);

        uint256 before = alice.balance;
        vm.expectEmit(address(d));
        emit Drop.Claimed(alice, 1 ether);
        vm.prank(alice);
        d.claim();
        assertEq(alice.balance, before + 1 ether);

        // The owner may push an entry, which still lands on the listed address. Its `receive`
        // writes storage, so the push forwarded far more than a 2,300-gas stipend (decision 21).
        vm.prank(owner);
        d.claimFor(address(r));
        assertEq(address(r).balance, 1 ether);
        assertEq(r.received(), 1, "the recipient's receive ran");
        assertEq(r.total(), 1 ether);

        vm.prank(alice);
        vm.expectRevert(Drop.NothingToClaim.selector);
        d.claim();

        vm.prank(owner);
        vm.expectRevert(Drop.NothingToClaim.selector);
        d.claimFor(bob);

        vm.prank(owner);
        d.revoke(_one(carol));
        vm.prank(owner);
        vm.expectRevert(Drop.NothingToClaim.selector);
        d.claimFor(carol);

        assertEq(d.unclaimed(), 0);
    }

    function test_sweepBoundedBeforeDeadlineUnboundedAfter() public {
        uint32 deadline = T0 + 1 days;
        Drop d = _ethDrop(10 ether, deadline);
        _add(d, alice, 4 ether);

        // Before the deadline the cap is the surplus: 10 − 4.
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1 ether));
        d.sweep(owner, 7 ether);

        vm.prank(owner);
        d.sweep(owner, 6 ether);
        assertEq(owner.balance, 6 ether);

        // After it the cap is the whole balance, `unclaimed` untouched.
        vm.warp(deadline + 1);
        vm.prank(owner);
        d.sweep(owner, 4 ether);
        assertEq(owner.balance, 10 ether);
        assertEq(d.unclaimed(), 4 ether, "a sweep does not forget what is owed");
        assertEq(d.snapshot(0, 0).balance, 0, "`balance < unclaimed` is how the page reads swept");

        // The drop could not pay, so the entry stays claimable.
        vm.prank(alice);
        vm.expectRevert(Drop.PayFailed.selector);
        d.claim();
        assertEq(d.allocationOf(alice).claimed, 0);

        (bool reseeded,) = address(d).call{value: 4 ether}("");
        assertTrue(reseeded, "re-seeding an ETH drop");
        vm.prank(alice);
        d.claim();
        assertEq(alice.balance, 4 ether);

        // A drop with no deadline is bounded by the surplus at any time.
        Drop nd = _ethDrop(10 ether, 0);
        _add(nd, alice, 4 ether);
        vm.warp(T0 + 365 days);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1 ether));
        nd.sweep(owner, 7 ether);

        RejectingRecipient refuses = new RejectingRecipient();
        vm.prank(owner);
        vm.expectRevert(Drop.PayFailed.selector);
        nd.sweep(address(refuses), 6 ether);
    }

    function test_reentrantClaimReverts() public {
        Drop d = _ethDrop(10 ether, 0);
        ReentrantRecipient r = new ReentrantRecipient(address(d));
        _add(d, address(r), 1 ether);

        // The inner `claim()` hits `Locked`, its revert propagates out of `receive`, so the push
        // fails and the outer call unwinds with nothing paid.
        vm.prank(address(r));
        vm.expectRevert(Drop.PayFailed.selector);
        d.claim();

        Drop.Entry memory e = d.allocationOf(address(r));
        assertEq(e.allocated, 1 ether, "the row is unchanged");
        assertEq(e.claimed, 0, "and still claimable");
        assertEq(d.unclaimed(), 1 ether);
        assertEq(address(r).balance, 0, "nothing was paid");
        assertEq(address(d).balance, 10 ether);
    }

    /// @dev Decision 9, amended: only the owner may push an entry. A stranger, an operator and the
    /// recipient itself are refused, and the recipient's own path is `claim()`.
    function test_claimForOwnerOnly() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, bob, 1 ether);
        vm.prank(owner);
        d.setOperator(operator, true);

        address[3] memory refused = [stranger, operator, bob];
        for (uint256 i; i < refused.length; ++i) {
            vm.prank(refused[i]);
            vm.expectRevert(Drop.NotOwner.selector);
            d.claimFor(bob);
        }
        assertEq(d.allocationOf(bob).claimed, 0, "nothing was paid");

        vm.prank(owner);
        d.claimFor(bob);
        assertEq(bob.balance, 1 ether, "paid to the listed address, not the owner");
        assertEq(owner.balance, 0);
    }

    function test_rejectingRecipientPayFailedStaysClaimable() public {
        Drop d = _ethDrop(10 ether, 0);
        RejectingRecipient r = new RejectingRecipient();
        _add(d, address(r), 1 ether);

        vm.prank(owner);
        vm.expectRevert(Drop.PayFailed.selector);
        d.claimFor(address(r));
        assertEq(d.allocationOf(address(r)).claimed, 0);
        assertEq(d.unclaimed(), 1 ether, "the entry is still owed");
        assertEq(d.totalClaimed(), 0, "a failed push unwinds the total too");

        r.setAccept(true);
        vm.prank(owner);
        d.claimFor(address(r));
        assertEq(address(r).balance, 1 ether);
        assertEq(d.allocationOf(address(r)).claimed, 1 ether);
        assertEq(d.unclaimed(), 0);
        assertEq(d.snapshot(0, 0).claimed, 1 ether, "the total reaches the snapshot with no page");
    }

    /// `unclaimed` is a `uint128` beside `totalClaimed` (#50): a table that would owe more refuses.
    function test_unclaimedPastUint128Reverts() public {
        Drop d = _ethDrop(0, 0);
        vm.deal(address(d), type(uint256).max);
        _add(d, alice, type(uint128).max);

        vm.prank(owner);
        vm.expectRevert(Drop.BadEntry.selector);
        d.add(_one(bob), _one(1));
        assertEq(d.unclaimed(), type(uint128).max, "the refused row left the figure as it was");
    }

    /// `credit` takes `add`'s bound and its error, not an arithmetic panic.
    function test_creditUnclaimedPastUint128Reverts() public {
        Drop d = _ethDrop(0, 0);
        // Not uint256's max: the credited wei would overflow the balance before the contract runs.
        vm.deal(address(d), type(uint128).max);
        _add(d, alice, type(uint128).max);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 1);

        vm.prank(operator);
        vm.expectRevert(Drop.BadEntry.selector);
        d.credit{value: 1}(bob, 1);
        assertEq(d.unclaimed(), type(uint128).max, "the refused credit left the figure as it was");
    }

    /// Past 2^128 − 1 paid out, the total pins at the maximum rather than wrap, and the claim pays.
    function test_totalClaimedSaturates() public {
        Drop d = _ethDrop(0, 0);
        vm.deal(address(d), uint256(type(uint128).max) + 3 ether);
        _add(d, alice, type(uint128).max);
        vm.prank(alice);
        d.claim();
        assertEq(d.totalClaimed(), type(uint128).max, "exactly the maximum is not yet saturation");

        _add(d, bob, 3 ether);
        vm.prank(bob);
        d.claim();

        assertEq(bob.balance, 3 ether, "the total never blocks a claim");
        assertEq(d.unclaimed(), 0, "the shared slot's other half is intact");
        assertEq(d.totalClaimed(), type(uint128).max, "saturated, not wrapped");
    }

    function test_freezeStopsMutationsNotClaims() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, alice, 1 ether);
        _add(d, bob, 1 ether);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 10 ether);

        vm.expectEmit(address(d));
        emit Drop.Frozen();
        vm.prank(owner);
        d.freeze();
        assertTrue(d.frozen());

        address[] memory tos = _one(carol);
        uint256[] memory amounts = _one(1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.add(tos, amounts);

        vm.prank(owner);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.set(_one(alice), _one(2 ether));

        address[] memory victims = _one(alice);
        vm.prank(owner);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.revoke(victims);

        vm.prank(owner);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.setOperator(stranger, true);

        vm.prank(operator);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.credit{value: 1 ether}(carol, 1 ether);

        vm.prank(owner);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.freeze();

        // Claims continue (decision 10), and so do the two the table does not cover.
        vm.prank(alice);
        d.claim();
        assertEq(alice.balance, 1 ether);
        vm.prank(owner);
        d.claimFor(bob);
        assertEq(bob.balance, 1 ether);

        vm.prank(owner);
        d.sweep(owner, 8 ether);
        assertEq(owner.balance, 8 ether, "the surplus is still the owner's (open question 1a)");

        vm.prank(owner);
        d.transferOwnership(alice);
        assertEq(d.pendingOwner(), alice);
    }

    function test_operatorCreditsOnly() public {
        Drop d = _ethDrop(0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 10 ether);

        // `credit` on an unlisted address lists it, and a second credit adds to the same row.
        vm.prank(operator);
        d.credit{value: 1 ether}(alice, 1 ether);
        assertEq(_count(d), 1);
        vm.prank(operator);
        d.credit{value: 2 ether}(alice, 2 ether);
        assertEq(_count(d), 1, "the second credit did not list alice twice");
        assertEq(d.allocationOf(alice).allocated, 3 ether);
        assertEq(d.unclaimed(), 3 ether);

        // Cumulative, so one claim pays for everything (decision 1).
        vm.expectEmit(address(d));
        emit Drop.Claimed(alice, 3 ether);
        vm.prank(alice);
        d.claim();
        assertEq(alice.balance, 3 ether);

        // Every owner function from the operator is refused.
        address[] memory tos = _one(bob);
        uint256[] memory amounts = _one(1 ether);
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.add(tos, amounts);
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.set(_one(alice), _one(1 ether));
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.revoke(tos);
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.sweep(operator, 1);
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.freeze();
        vm.prank(operator);
        vm.expectRevert(Drop.NotOwner.selector);
        d.setOperator(stranger, true);

        // And the owner does not become an operator by holding the drop.
        vm.deal(owner, 1 ether);
        vm.prank(owner);
        vm.expectRevert(Drop.NotOperator.selector);
        d.credit{value: 1 ether}(bob, 1 ether);
    }

    function test_creditUnderfundedReverts() public {
        Drop d = _ethDrop(0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 10 ether);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 0.5 ether));
        d.credit{value: 0.5 ether}(alice, 1 ether);

        // More value than the row is also refused: the surplus would have no way out.
        vm.prank(operator);
        vm.expectRevert(Drop.BadEntry.selector);
        d.credit{value: 2 ether}(alice, 1 ether);

        // A token drop pulls by `transferFrom` against an allowance (decision 22).
        MockERC20 token = new MockERC20(MockERC20.Ret.True);
        Drop td = _tokenDrop(address(token), 0, 0);
        vm.prank(owner);
        td.setOperator(operator, true);
        token.mint(operator, 4e18);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1e18));
        td.credit(alice, 1e18);

        vm.prank(operator);
        token.approve(address(td), 1e18);
        vm.prank(operator);
        td.credit(alice, 1e18);
        assertEq(token.balanceOf(address(td)), 1e18);
        assertEq(td.allocationOf(alice).allocated, 1e18);

        // A token that reports failure by returning `false`, with the allowance in place.
        MockERC20 liar = new MockERC20(MockERC20.Ret.False);
        Drop ld = _tokenDrop(address(liar), 0, 0);
        vm.prank(owner);
        ld.setOperator(operator, true);
        liar.mint(operator, 4e18);
        vm.prank(operator);
        liar.approve(address(ld), 4e18);
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1e18));
        ld.credit(alice, 1e18);
    }

    function test_twoStepOwnershipAndRenounce() public {
        Drop d = _ethDrop(10 ether, 0);
        _add(d, carol, 1 ether);

        vm.expectEmit(address(d));
        emit Drop.OwnershipTransferStarted(owner, alice);
        vm.prank(owner);
        d.transferOwnership(alice);
        assertEq(d.pendingOwner(), alice);
        assertEq(d.owner(), owner, "ownership has not moved yet");

        address[] memory tos = _one(bob);
        uint256[] memory amounts = _one(1 ether);
        vm.prank(alice);
        vm.expectRevert(Drop.NotOwner.selector);
        d.add(tos, amounts);

        vm.prank(bob);
        vm.expectRevert(Drop.Unauthorized.selector);
        d.acceptOwnership();

        vm.expectEmit(address(d));
        emit Drop.OwnershipTransferred(owner, alice);
        vm.prank(alice);
        d.acceptOwnership();
        assertEq(d.owner(), alice);
        assertEq(d.pendingOwner(), address(0));

        // Renounce is one step.
        vm.expectEmit(address(d));
        emit Drop.OwnershipTransferred(alice, address(0));
        vm.prank(alice);
        d.transferOwnership(address(0));
        assertEq(d.owner(), address(0));
        assertEq(d.pendingOwner(), address(0));

        vm.prank(alice);
        vm.expectRevert(Drop.NotOwner.selector);
        d.add(tos, amounts);

        // A renounced drop still pays.
        vm.prank(carol);
        d.claim();
        assertEq(carol.balance, 1 ether);
    }

    function test_creditedEntryUnderOwnerPowers() public {
        uint32 deadline = T0 + 1 days;
        Drop d = _ethDrop(0, deadline);
        vm.prank(owner);
        d.setOperator(operator, true);
        vm.deal(operator, 10 ether);

        vm.prank(operator);
        d.credit{value: 1 ether}(bob, 1 ether);
        assertEq(d.unclaimed(), 1 ether);

        // Decision 4's default: the owner is sovereign over a credited row.
        vm.expectEmit(address(d));
        emit Drop.Revoked(bob, 1 ether);
        vm.prank(owner);
        d.revoke(_one(bob));

        Drop.Entry memory e = d.allocationOf(bob);
        assertEq(e.allocated, 0);
        assertEq(e.claimed, 0);
        assertEq(e.revokedAt, T0);
        assertEq(d.unclaimed(), 0);

        // The operator's ether is surplus now, before any deadline.
        vm.prank(owner);
        d.sweep(owner, 1 ether);
        assertEq(owner.balance, 1 ether);

        // A second credit re-opens the row.
        vm.prank(operator);
        d.credit{value: 1 ether}(bob, 1 ether);
        e = d.allocationOf(bob);
        assertEq(e.revokedAt, 0, "the credit re-opened the row");
        assertEq(e.allocated, 1 ether);

        vm.prank(owner);
        d.freeze();

        // A frozen drop refuses the funds rather than stranding them.
        uint256 held = operator.balance;
        vm.prank(operator);
        vm.expectRevert(Drop.TableFrozen.selector);
        d.credit{value: 1 ether}(bob, 1 ether);
        assertEq(operator.balance, held, "the operator's ether never left");
    }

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
