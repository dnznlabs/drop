// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Drop, DropFactory} from "../src/Drop.sol";

/// @dev A new file and a new contract, never a test added to `DropTest`: that file sits at a
/// `via_ir` assembler limit where a one-line edit ICEs solc 0.8.34 (drop #14), and a cost test
/// wants no neighbours whose setup warms state.
///
/// The figures land in `snapshots/DropGasTest.json`, which this repo commits and
/// `docs/REFERENCE.md` § Gas quotes. `vm.snapshotGasLastCall` records the gas of the last external
/// call alone — the `CALL` into the clone, its `DELEGATECALL` hop and `add`'s execution — where
/// `gasleft()` around the call would also count the caller's argument encoding and memory growth,
/// and would move when an unrelated test changed the harness's `via_ir` layout.
contract DropGasTest is Test {
    /// @dev Every timestamp in this file derives from `T0`. With `via_ir` the optimizer can fold a
    /// cached `block.timestamp` and move it across a `vm.warp`, so no test reads the live clock.
    uint32 private constant T0 = 1_800_000_000;

    DropFactory private factory;
    /// @dev The low 12 bytes of each drop's salt. A fixed salt makes a second `create` in one test
    /// revert `DeploymentFailed`, so it moves per call.
    uint96 private nonce;

    address private owner;

    function setUp() public {
        vm.warp(T0);
        factory = new DropFactory();
        owner = makeAddr("owner");
        vm.deal(address(this), 1_000 ether);
    }

    // ---------------------------------------------------------------- harness

    /// @dev An ETH drop with no deadline and not strict, seeded enough to cover 100 rows.
    function _drop() private returns (Drop d) {
        bytes32 salt = bytes32((uint256(uint160(address(this))) << 96) | ++nonce);
        d = Drop(payable(factory.create{value: 500 ether}("gas", address(0), owner, 0, false, salt)));
    }

    /// @dev `n` fresh rows at 1 ether each. The addresses count up from 1 through a `uint160`
    /// counter: `address(uint160(0x1000 + i))` from a `uint256` draws `forge lint`'s
    /// `unsafe-typecast`, and lint does read `test/`.
    function _rows(uint160 n) private pure returns (address[] memory to, uint256[] memory amount) {
        to = new address[](n);
        amount = new uint256[](n);
        for (uint160 i = 1; i <= n; ++i) {
            to[i - 1] = address(i);
            amount[i - 1] = 1 ether;
        }
    }

    /// @dev One measurement per test, each from a fresh transaction: two in one test read
    /// differently, because the second drop finds the factory's slots warm.
    function _measure(uint160 n, string memory name) private {
        Drop d = _drop();
        (address[] memory to, uint256[] memory amount) = _rows(n);
        vm.prank(owner);
        d.add(to, amount);
        vm.snapshotGasLastCall(name);
        assertEq(d.snapshot(0, 0).count, n);
    }

    // ------------------------------------------------------------------ tests

    function test_addCost1Entry() public {
        _measure(1, "add_1");
    }

    function test_addCost10Entries() public {
        _measure(10, "add_10");
    }

    function test_addCost100Entries() public {
        _measure(100, "add_100");
    }
}
