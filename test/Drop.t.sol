// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Drop} from "../src/Drop.sol";
import {DropHarness} from "./DropHarness.sol";
import {MockERC20, RejectingRecipient, ReentrantRecipient, WritingRecipient} from "./mocks/Mocks.sol";

/// @dev The table's tests. `setUp` and the helpers are `DropHarness`'s; the guards are `DropGuardsTest`'s.
/// Split from one contract (#14): add a test to the smaller of the two, or to a new file.
contract DropTest is DropHarness {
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
}
