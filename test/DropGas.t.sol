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

    /// @dev Drops listed in `setUp()` for `set` and `revoke`, one per size. Listing them in the
    /// test body would leave their rows warm when the measured call reads them, and the figure low.
    mapping(uint160 => Drop) private listed;
    mapping(uint160 => Drop) private revoked;
    mapping(uint160 => Drop) private toRevoke;

    function setUp() public {
        vm.warp(T0);
        factory = new DropFactory();
        owner = makeAddr("owner");
        vm.deal(address(this), 10_000 ether);

        uint160[3] memory sizes = [uint160(1), 10, 100];
        for (uint256 i; i < 3; ++i) {
            uint160 n = sizes[i];
            (address[] memory to, uint256[] memory amount) = _rows(n);
            listed[n] = _list(to, amount);
            toRevoke[n] = _list(to, amount);
            revoked[n] = _list(to, amount);
            vm.prank(owner);
            revoked[n].revoke(to);
        }
    }

    // ---------------------------------------------------------------- harness

    /// @dev An ETH drop with no deadline and not strict, seeded enough to cover 100 rows.
    function _drop() private returns (Drop d) {
        bytes32 salt = bytes32((uint256(uint160(address(this))) << 96) | ++nonce);
        d = Drop(payable(factory.create{value: 500 ether}("gas", address(0), owner, 0, false, salt)));
    }

    /// @dev A fresh drop with `to` listed.
    function _list(address[] memory to, uint256[] memory amount) private returns (Drop d) {
        d = _drop();
        vm.prank(owner);
        d.add(to, amount);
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

    /// @dev `set` on every row of `d`, each to 2 ether: a raise on a listed row, a re-open on a
    /// revoked one. Both stay within the 500 ether seed.
    function _measureSet(Drop d, uint160 n, string memory name) private {
        (address[] memory to, uint256[] memory amount) = _rows(n);
        for (uint256 i; i < n; ++i) {
            amount[i] = 2 ether;
        }
        vm.prank(owner);
        d.set(to, amount);
        vm.snapshotGasLastCall(name);
        assertEq(d.allocationOf(to[n - 1]).allocated, 2 ether);
    }

    function _measureRevoke(uint160 n, string memory name) private {
        Drop d = toRevoke[n];
        (address[] memory to,) = _rows(n);
        vm.prank(owner);
        d.revoke(to);
        vm.snapshotGasLastCall(name);
        assertEq(d.snapshot(0, 0).unclaimed, 0);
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

    function test_setCost1Entry() public {
        _measureSet(listed[1], 1, "set_1");
    }

    function test_setCost10Entries() public {
        _measureSet(listed[10], 10, "set_10");
    }

    function test_setCost100Entries() public {
        _measureSet(listed[100], 100, "set_100");
    }

    function test_setReopenCost1Entry() public {
        _measureSet(revoked[1], 1, "setReopen_1");
    }

    function test_setReopenCost10Entries() public {
        _measureSet(revoked[10], 10, "setReopen_10");
    }

    function test_setReopenCost100Entries() public {
        _measureSet(revoked[100], 100, "setReopen_100");
    }

    function test_revokeCost1Entry() public {
        _measureRevoke(1, "revoke_1");
    }

    function test_revokeCost10Entries() public {
        _measureRevoke(10, "revoke_10");
    }

    function test_revokeCost100Entries() public {
        _measureRevoke(100, "revoke_100");
    }
}

/// @dev The table the page tests read.
abstract contract DropPageHarness is Test {
    /// @dev An ETH drop with `n` rows at 1 wei each, listed in batches of 500. The addresses count
    /// up from `0x10000` so none is a precompile.
    function _table(DropFactory factory, address owner, uint96 salt, uint160 n) internal returns (Drop d) {
        bytes32 s = bytes32((uint256(uint160(address(this))) << 96) | salt);
        d = Drop(payable(factory.create{value: n}("page", address(0), owner, 0, false, s)));
        for (uint160 from; from < n; from += 500) {
            uint160 size = n - from < 500 ? n - from : 500;
            address[] memory to = new address[](size);
            uint256[] memory amount = new uint256[](size);
            for (uint160 i; i < size; ++i) {
                to[i] = address(0x10000 + from + i);
                amount[i] = 1;
            }
            vm.prank(owner);
            d.add(to, amount);
        }
    }
}

/// @dev What a page of the table costs to read, in `DropGasTest`'s group so `docs/REFERENCE.md`
/// § Gas quotes one file. A contract of its own so the 1,000-row `setUp` is not paid by the twelve
/// tests above. The rows are listed in `setUp()`, so the measured `snapshot` finds them cold, as an
/// `eth_call` does.
contract DropPageGasTest is DropPageHarness {
    uint32 private constant T0 = 1_800_000_000;

    Drop private small;
    Drop private large;

    function setUp() public {
        vm.warp(T0);
        DropFactory factory = new DropFactory();
        address owner = makeAddr("owner");
        vm.deal(address(this), 10_000 ether);
        small = _table(factory, owner, 1, 50);
        large = _table(factory, owner, 2, 1000);
    }

    function test_snapshotEmptyPageOf50() public {
        _measure(small, 0, "snapshot_0of50");
    }

    function test_snapshotFullPageOf50() public {
        _measure(small, 50, "snapshot_50of50");
    }

    function test_snapshotPageOf50From1000() public {
        _measure(large, 50, "snapshot_50of1000");
    }

    function test_snapshotWholeTableOf1000() public {
        _measure(large, 1000, "snapshot_1000of1000");
    }

    function _measure(Drop d, uint256 limit, string memory name) private {
        Drop.Snapshot memory s = d.snapshot(0, limit);
        vm.snapshotGasLastCall("DropGasTest", name);
        assertEq(s.page.length, limit);
    }
}

/// @dev The largest page one `eth_call` can return under go-ethereum's default gas cap. Run, not
/// extrapolated: returning a page allocates memory and memory cost grows with the square of its
/// size, so the per-row figure overstates the largest page.
contract DropPageCapTest is DropPageHarness {
    /// @dev go-ethereum's `RPCGasCap` default, `eth/ethconfig/config.go` (`--rpc.gascap`).
    uint256 private constant CAP = 50_000_000;
    /// @dev What an `eth_call` spends before the drop's code runs: the 21,000 intrinsic gas and at
    /// most 68 bytes of calldata at 16 gas each. Taken off `CAP` so the inner call gets what a real
    /// call would. Most of those bytes are zeros at 4 gas, so this overcharges and the largest page
    /// found is a floor, not an estimate.
    uint256 private constant INTRINSIC = 21_000 + 68 * 16;
    uint160 private constant TABLE = 10_000;

    Drop private d;

    function setUp() public {
        DropFactory factory = new DropFactory();
        address owner = makeAddr("owner");
        vm.deal(address(this), 100_000 ether);
        d = _table(factory, owner, 1, TABLE);
    }

    function test_largestPageUnderTheCap() public {
        // Arrange — the first statement, so every probe starts from the cold table.
        uint256 cold = vm.snapshotState();

        // Act — binary search for the largest `limit` whose read fits.
        uint256 lo = 1; // known to fit, asserted below
        uint256 hi = TABLE + 1; // treated as not fitting until a probe says otherwise
        assertTrue(_fits(lo, cold), "one row fits under the cap");
        if (_fits(TABLE, cold)) {
            lo = TABLE;
        } else {
            while (hi - lo > 1) {
                uint256 mid = (lo + hi) / 2;
                if (_fits(mid, cold)) lo = mid;
                else hi = mid;
            }
        }

        // Assert — the next size fails, unless the table itself was the limit.
        emit log_named_uint("largest page under the eth_call cap", lo);
        assertLt(lo, TABLE, "the table was the limit; grow TABLE");
        assertFalse(_fits(lo + 1, cold), "the next size does not fit");
    }

    function _fits(uint256 limit, uint256 cold) private returns (bool ok) {
        vm.revertToState(cold);
        // Under the 63/64 rule a probe with less than this left gets less than it asked for, fails,
        // and reads as "too big": the figure would drift down without a word.
        assertGe(gasleft(), (CAP - INTRINSIC) * 64 / 63 + 5000, "probe starved");
        (ok,) = address(d).staticcall{gas: CAP - INTRINSIC}(abi.encodeCall(Drop.snapshot, (0, limit)));
    }
}

