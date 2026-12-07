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

abstract contract DropHarness is Test {
    /// @dev Every timestamp in this file derives from `T0`. With `via_ir` the optimizer can fold a
    /// cached `block.timestamp` and move it across a `vm.warp`, so no test reads the live clock.
    /// `uint32` so that no deadline expression needs a cast, which `forge lint` would flag.
    uint32 internal constant T0 = 1_800_000_000;

    DropFactory internal factory;
    Drop internal impl;
    /// @dev The low 12 bytes of each drop's salt, so one test can create several.
    uint96 internal nonce;

    address internal owner;
    address internal alice;
    address internal bob;
    address internal carol;
    address internal dave;
    address internal eve;
    address internal operator;
    address internal stranger;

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
    function _salt() internal returns (bytes32) {
        return bytes32((uint256(uint160(address(this))) << 96) | ++nonce);
    }

    function _ethDrop(uint256 seed, uint32 deadline) internal returns (Drop d) {
        d = Drop(payable(factory.create{value: seed}("a drop", address(0), owner, deadline, false, _salt())));
    }

    function _tokenDrop(address token, uint256 seed, uint32 deadline) internal returns (Drop d) {
        d = Drop(payable(factory.create("a drop", token, owner, deadline, false, _salt())));
        if (seed != 0) MockERC20(token).mint(address(d), seed);
    }

    function _one(address to) internal pure returns (address[] memory a) {
        a = new address[](1);
        a[0] = to;
    }

    function _one(uint256 amount) internal pure returns (uint256[] memory a) {
        a = new uint256[](1);
        a[0] = amount;
    }

    function _two(address x, address y) internal pure returns (address[] memory a) {
        a = new address[](2);
        a[0] = x;
        a[1] = y;
    }

    function _two(uint256 x, uint256 y) internal pure returns (uint256[] memory a) {
        a = new uint256[](2);
        a[0] = x;
        a[1] = y;
    }

    function _add(Drop d, address to, uint256 amount) internal {
        address[] memory tos = _one(to);
        uint256[] memory amounts = _one(amount);
        vm.prank(owner);
        d.add(tos, amounts);
    }

    function _count(Drop d) internal view returns (uint256) {
        return d.snapshot(0, 0).count;
    }
}
