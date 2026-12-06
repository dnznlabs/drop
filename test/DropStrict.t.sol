// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Drop, DropFactory} from "../src/Drop.sol";

/// @dev Its own contract, not a test added to `DropTest`: that file sits at a `via_ir` assembler
/// limit where a one-line edit ICEs solc 0.8.34 (drop #14), and every test here warps past a
/// deadline, which no neighbour wants.
contract DropStrictTest is Test {
    /// @dev Every timestamp in this file derives from `T0`. With `via_ir` the optimizer can fold a
    /// cached `block.timestamp` and move it across a `vm.warp`, so no test reads the live clock.
    /// `uint32` so that no deadline expression needs a cast, which `forge lint` would flag.
    uint32 private constant T0 = 1_800_000_000;
    /// @dev The deadline every drop below is created with, so each test warps relative to one value.
    uint32 private constant DEADLINE = T0 + 1 days;

    DropFactory private factory;
    /// @dev The low 12 bytes of each drop's salt, so one test can create several.
    uint96 private nonce;

    address private owner;
    address private alice;
    address private bob;
    address private operator;

    function setUp() public {
        vm.warp(T0);
        factory = new DropFactory();

        owner = makeAddr("owner");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        operator = makeAddr("operator");

        vm.deal(address(this), 1_000 ether);
        vm.deal(operator, 100 ether);
    }

    receive() external payable {}

    // ---------------------------------------------------------------- harness

    /// @dev Decision 11: the top 20 bytes of a salt are its sender, the low 12 are free.
    function _salt() private returns (bytes32) {
        return bytes32((uint256(uint160(address(this))) << 96) | ++nonce);
    }

    /// @dev An ETH drop seeded 10 ether with `alice` and `bob` listed at 1 ether each and
    /// `operator` set. Created at `T0`, so the listing happens while the drop is still live
    /// whatever the test does with the clock afterwards.
    function _drop(uint32 deadline, bool strict) private returns (Drop d) {
        d = Drop(payable(factory.create{value: 10 ether}("a drop", address(0), owner, deadline, strict, _salt())));

        address[] memory to = new address[](2);
        uint256[] memory amount = new uint256[](2);
        to[0] = alice;
        to[1] = bob;
        amount[0] = 1 ether;
        amount[1] = 1 ether;

        vm.prank(owner);
        d.add(to, amount);
        vm.prank(owner);
        d.setOperator(operator, true);
    }

    function _one(address to) private pure returns (address[] memory a) {
        a = new address[](1);
        a[0] = to;
    }

    // ------------------------------------------------------------------ tests

    /// @dev The comparison is `sweep`'s — strictly greater — so the deadline block itself still pays.
    function test_strictClaimAfterDeadlineReverts() public {
        Drop d = _drop(DEADLINE, true);

        vm.warp(DEADLINE);
        vm.prank(alice);
        d.claim();
        assertEq(alice.balance, 1 ether, "the deadline block itself still pays");

        vm.warp(DEADLINE + 1);
        vm.prank(bob);
        vm.expectRevert(Drop.Expired.selector);
        d.claim();

        vm.prank(owner);
        vm.expectRevert(Drop.Expired.selector);
        d.claimFor(bob);

        assertEq(bob.balance, 0, "nothing was paid after a strict deadline");
        assertEq(d.unclaimed(), 1 ether, "the row is still owed, and `sweep` is its exit");
        assertEq(d.allocationOf(bob).allocated, 1 ether, "the row is untouched");
    }

    /// @dev The pre-ruling behaviour, pinned: not-strict is the default and it claims forever.
    function test_notStrictClaimAfterDeadlinePays() public {
        Drop d = _drop(DEADLINE, false);

        vm.warp(DEADLINE + 365 days);
        vm.prank(alice);
        d.claim();
        vm.prank(owner);
        d.claimFor(bob);

        assertEq(alice.balance, 1 ether);
        assertEq(bob.balance, 1 ether);
        assertEq(d.unclaimed(), 0, "a not-strict drop claims out after its deadline");
    }

    /// @dev The ruling is about claims; the owner's exits stay open, which is what makes an expired
    /// strict drop recoverable by `sweep` rather than a lock.
    function test_strictMutationsAfterDeadlineRevert() public {
        Drop d = _drop(DEADLINE, true);

        vm.warp(DEADLINE + 1);

        vm.prank(owner);
        vm.expectRevert(Drop.Expired.selector);
        d.add(_one(makeAddr("carol")), _one2(1 ether));

        vm.prank(owner);
        vm.expectRevert(Drop.Expired.selector);
        d.set(_one(alice), _one2(2 ether));

        vm.prank(operator);
        vm.expectRevert(Drop.Expired.selector);
        d.credit{value: 1 ether}(alice, 1 ether);

        // The owner's exits, every one of them, on the same expired strict drop.
        vm.prank(owner);
        d.revoke(_one(alice));
        assertEq(d.allocationOf(alice).allocated, 0, "revoke still reaches an expired drop");

        uint256 balance = address(d).balance;
        vm.prank(owner);
        d.sweep(owner, balance);
        assertEq(address(d).balance, 0, "a strict deadline unlocks the whole balance to `sweep`");
        assertEq(owner.balance, balance);

        vm.prank(owner);
        d.setOperator(operator, false);
        assertFalse(d.isOperator(operator));

        vm.prank(owner);
        d.transferOwnership(alice);
        vm.prank(alice);
        d.acceptOwnership();
        assertEq(d.owner(), alice);

        vm.prank(alice);
        d.freeze();
        assertTrue(d.frozen());
    }

    /// @dev Before the deadline a strict drop is a not-strict drop.
    function test_strictBeforeDeadlineBehavesAsNotStrict() public {
        Drop d = _drop(DEADLINE, true);
        address carol = makeAddr("carol");

        vm.warp(DEADLINE - 1);

        vm.prank(owner);
        d.add(_one(carol), _one2(1 ether));

        vm.prank(owner);
        d.set(_one(alice), _one2(2 ether));

        vm.prank(operator);
        d.credit{value: 1 ether}(bob, 1 ether);

        vm.prank(alice);
        d.claim();
        vm.prank(owner);
        d.claimFor(bob);

        assertEq(alice.balance, 2 ether, "the amount a not-strict drop pays");
        assertEq(bob.balance, 2 ether, "1 ether listed plus the credited 1 ether");
        assertEq(d.snapshot(0, 0).count, 3, "alice, bob and carol");
        assertEq(d.unclaimed(), 1 ether, "carol's row, still open");
    }

    /// @dev A strict deadline that never comes is a contradiction, not a drop.
    function test_strictWithoutDeadlineRefusedAtInit() public {
        vm.expectRevert(Drop.BadEntry.selector);
        factory.create{value: 1 ether}("no deadline", address(0), owner, 0, true, _salt());

        Drop d = Drop(payable(factory.create{value: 1 ether}("no deadline", address(0), owner, 0, false, _salt())));
        assertEq(d.deadline(), 0);
        assertFalse(d.strict());
    }

    function test_snapshotReportsStrict() public {
        Drop strictDrop = _drop(DEADLINE, true);
        Drop openDrop = _drop(DEADLINE, false);

        assertTrue(strictDrop.strict(), "the getter");
        assertTrue(strictDrop.snapshot(0, 0).strict, "the struct field, after `frozen`");
        assertFalse(openDrop.strict());
        assertFalse(openDrop.snapshot(0, 0).strict);

        // The fields around it read as they did before the amendment.
        Drop.Snapshot memory s = strictDrop.snapshot(0, 0);
        assertEq(s.deadline, DEADLINE);
        assertFalse(s.frozen);
        assertEq(s.count, 2);
        assertEq(s.balance, 10 ether);
        assertEq(s.unclaimed, 2 ether);
    }

    function test_factoryCreatePassesStrictThrough() public {
        bytes32 strictSalt = _salt();
        address predicted = factory.predict(strictSalt);

        // The two differ in `strict_` alone; only the salt has to move, because a used salt is a
        // collision, and `strict` is not in the address.
        address strictDrop = factory.create{value: 1 ether}("a drop", address(0), owner, DEADLINE, true, strictSalt);
        address openDrop = factory.create{value: 1 ether}("a drop", address(0), owner, DEADLINE, false, _salt());

        assertTrue(Drop(payable(strictDrop)).strict());
        assertFalse(Drop(payable(openDrop)).strict());
        assertEq(strictDrop, predicted, "strictness is not in the address");
    }

    /// @dev One `uint256` in an array, for the `amount` side of a one-row `add`.
    function _one2(uint256 x) private pure returns (uint256[] memory a) {
        a = new uint256[](1);
        a[0] = x;
    }
}
