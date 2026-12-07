// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {Drop, DropFactory} from "../../src/Drop.sol";
import {DropHandler} from "./DropHandler.sol";

/// @notice Ten properties that must hold after every call of every random sequence `DropHandler`
/// drives, fixed from `src/Drop.sol` at `6fb885e`. Each reads the drop through `snapshot` and
/// `allocationOf`, the surface the page uses, and compares it with the handler's ghosts.
///
/// @dev One concrete contract per configuration below, so a failure names its configuration. Run
/// them alone with `devbox run -- forge test --match-path 'test/invariant/*'`; add `-vv` for forge's
/// call summary (calls and bubbled reverts per selector, the second always 0) and `INV_SUMMARY=1` for
/// the handler's own split of each entry point's calls into accepted, refused and skipped, summed
/// by `tools/invsum.sh`.
abstract contract DropInvariants is StdInvariant, Test {
    DropHandler internal handler;
    Drop internal drop;

    uint256 internal constant RECIPIENTS = 5;
    uint256 internal constant OPERATORS = 2;

    function _isToken() internal pure virtual returns (bool);
    function _strict() internal pure virtual returns (bool);

    function setUp() public {
        vm.warp(1_800_000_000);
        DropFactory factory = new DropFactory();
        handler = new DropHandler(factory, _isToken(), _strict());
        drop = handler.drop();

        assertEq(handler.RECIPIENTS(), RECIPIENTS, "the recipient set is the size the properties loop over");
        assertEq(handler.OPERATORS(), OPERATORS, "and so is the operator set");
        assertEq(handler.T0(), 1_800_000_000, "the clock starts where setUp put it");
        // Conservation reads each recipient's balance as exactly what it claimed, which holds only if
        // each starts with none.
        for (uint256 i; i < RECIPIENTS; ++i) {
            assertEq(handler.balanceOf(handler.recipients(i)), 0, "a recipient starts with nothing");
        }
        assertEq(drop.strict(), _strict());
        assertEq(drop.token(), address(handler.token()));

        targetContract(address(handler));
        targetSelector(FuzzSelector({addr: address(handler), selectors: _entryPoints()}));
    }

    /// @notice 1. `unclaimed` is Σ (`allocated` − `claimed`) over every listed row, and no row has
    /// claimed more than it was allocated.
    function invariant_unclaimedIsWhatIsDue() public view {
        Drop.Snapshot memory s = _snapshot();
        uint256 due;
        for (uint256 i; i < s.page.length; ++i) {
            assertLe(s.page[i].claimed, s.page[i].allocated, "no row has claimed more than its total");
            due += s.page[i].allocated - s.page[i].claimed;
        }
        assertEq(s.unclaimed, due, "unclaimed is the sum of what is due");
    }

    /// @notice 2. The drop holds at least what it owes, until a sweep has landed past the deadline.
    function invariant_balanceCoversUnclaimed() public view {
        if (handler.sweptPastDeadline()) return;
        Drop.Snapshot memory s = drop.snapshot(0, 0);
        assertGe(s.balance, s.unclaimed, "the table never promises more than the drop holds");
    }

    /// @notice 3. Conservation: the balance is value in less value out, and each recipient holds
    /// exactly what its row says it claimed.
    function invariant_conservation() public view {
        assertEq(handler.dropBalance() + handler.valueOut(), handler.valueIn(), "balance = in - out");
        for (uint256 i; i < RECIPIENTS; ++i) {
            address r = handler.recipients(i);
            assertEq(handler.balanceOf(r), handler.paid(r), "a recipient holds what it was paid");
            assertEq(handler.paid(r), drop.allocationOf(r).claimed, "and that is what its row says it claimed");
        }
    }

    /// @notice 4. `snapshot().claimed` is Σ `claimed` over the rows, and never falls (decision 29).
    function invariant_totalClaimed() public view {
        Drop.Snapshot memory s = _snapshot();
        uint256 sum;
        for (uint256 i; i < s.page.length; ++i) {
            sum += s.page[i].claimed;
        }
        assertEq(s.claimed, sum, "claimed is the sum over the rows");
        assertEq(s.claimed, handler.totalClaimed(), "and the sum of what was paid");
        assertEq(handler.claimedFell(), 0, "claimed never fell");
    }

    /// @notice 5. `count` never falls, and every address ever listed is on a page exactly once, in
    /// the order it was first listed (decision 1).
    function invariant_listing() public view {
        Drop.Snapshot memory s = _snapshot();
        assertEq(s.count, handler.listedCount(), "count is every address ever listed");
        for (uint256 i; i < s.page.length; ++i) {
            assertEq(s.page[i].to, handler.listedAt(i), "in listing order");
            for (uint256 j; j < i; ++j) {
                assertTrue(s.page[i].to != s.page[j].to, "and once");
            }
        }
        assertEq(handler.countFell(), 0, "count never fell");
    }

    /// @notice 6. Each row matches its ghost: total, claimed part, and `revokedAt` set exactly when the
    /// row's last table write was a `revoke`.
    function invariant_rowsMatchGhosts() public view {
        Drop.Snapshot memory s = _snapshot();
        for (uint256 i; i < s.page.length; ++i) {
            Drop.Entry memory e = drop.allocationOf(s.page[i].to);
            assertEq(abi.encode(e), abi.encode(s.page[i]), "a page row is allocationOf's");
        }
        for (uint256 i; i < RECIPIENTS; ++i) {
            address r = handler.recipients(i);
            Drop.Entry memory e = drop.allocationOf(r);
            (uint128 allocated, uint128 claimed, uint32 revokedAt) = handler.rows(r);
            assertEq(e.allocated, allocated, "total");
            assertEq(e.claimed, claimed, "claimed part");
            assertEq(e.revokedAt, revokedAt, "revokedAt");
        }
    }

    /// @notice 7. Once frozen, `frozen` stays true, no row's total or `revokedAt` moves, the operator
    /// map does not move, and only `claimed` rises. `credit` refuses a frozen drop.
    function invariant_frozen() public view {
        assertEq(drop.frozen(), handler.frozen(), "frozen only by the owner's freeze, and for good");
        if (!handler.frozen()) return;
        assertEq(drop.snapshot(0, 0).count, handler.frozenCount(), "no row is listed after a freeze");
        for (uint256 i; i < RECIPIENTS; ++i) {
            address r = handler.recipients(i);
            Drop.Entry memory e = drop.allocationOf(r);
            (uint128 allocated, uint128 claimed, uint32 revokedAt) = handler.frozenRows(r);
            assertEq(e.allocated, allocated, "a frozen row's total does not move");
            assertEq(e.revokedAt, revokedAt, "nor its revokedAt");
            assertGe(e.claimed, claimed, "only its claimed part rises");
        }
        for (uint256 i; i < OPERATORS; ++i) {
            address op = handler.operators(i);
            assertEq(drop.isOperator(op), handler.frozenOperator(op), "the operator map does not move");
        }
    }

    /// @notice 8. The owner moves only by `acceptOwnership` from the pending owner or by a renounce,
    /// and a renounced drop stays ownerless.
    function invariant_owner() public view {
        assertEq(drop.owner(), handler.owner(), "the owner is the ghost's");
        assertEq(drop.pendingOwner(), handler.pendingOwner(), "and so is the pending owner");
        if (handler.renounced()) assertEq(drop.owner(), address(0), "a renounced drop stays ownerless");
    }

    /// @notice 9. A strict drop past its deadline pays nothing: no claim or credit has landed with the
    /// clock past it.
    function invariant_strictPastDeadlinePaysNothing() public view {
        assertEq(handler.strictPaidPastDeadline(), 0, "nothing landed on a strict drop past its deadline");
    }

    /// @notice 10. The reentrancy lock is not held at rest: two guarded calls that should succeed, sent
    /// in one transaction, both do. Run on a state snapshot, so the campaign's state is untouched.
    function invariant_lockNotHeldAtRest() public {
        uint256 id = vm.snapshotState();
        address o = drop.owner();
        // Read before the prank, which the next external call consumes.
        address sink = handler.SINK();
        uint256 landed;
        for (uint256 k; k < 2; ++k) {
            if (o != address(0)) {
                vm.prank(o);
                try drop.sweep(sink, 0) {
                    landed++;
                } catch (bytes memory r) {
                    assertEq(r, bytes(""), "a zero sweep by the owner is never refused");
                }
            } else {
                address r = _claimable(k);
                if (r == address(0)) break;
                vm.prank(r);
                try drop.claim() {
                    landed++;
                } catch (bytes memory e) {
                    assertEq(e, bytes(""), "a claim that is due, live and covered lands");
                }
            }
        }
        vm.revertToStateAndDelete(id);
        if (o != address(0)) assertEq(landed, 2, "both guarded calls landed");
    }

    /// @notice Every refusal the handler caught must be one of `Drop`'s errors. Under `INV_SUMMARY=1`,
    /// also appends this run's counts to `out/invsum.log`, one line per run, so a campaign's totals are
    /// the sum of its lines: forge's `-vv` shows only the last run's logs, and `freeze` lands about once
    /// in a few hundred draws, so one run cannot show every entry point accepted.
    function afterInvariant() public {
        assertEq(handler.unexpected(), 0, "every refusal the handler caught was one of Drop's errors");
        if (!vm.envOr("INV_SUMMARY", false)) return;
        string memory line = string.concat(_isToken() ? "token" : "eth", _strict() ? "-strict" : "");
        for (uint256 i; i < handler.ENTRY_POINTS(); ++i) {
            line = string.concat(
                line,
                " ",
                vm.toString(handler.calls(i)),
                "/",
                vm.toString(handler.accepted(i)),
                "/",
                vm.toString(handler.absorbed(i)),
                "/",
                vm.toString(handler.skipped(i))
            );
        }
        line = string.concat(
            line,
            handler.frozen() ? " frozen" : " -",
            handler.renounced() ? " renounced" : " -",
            handler.sweptPastDeadline() ? " swept" : " -",
            handler.clock() > handler.DEADLINE() ? " past" : " -"
        );
        vm.writeLine("out/invsum.log", line);
    }

    /// @dev The `k`th of the plain recipients whose row is due, live and covered, else zero.
    function _claimable(uint256 k) internal view returns (address) {
        Drop.Snapshot memory s = drop.snapshot(0, 0);
        if (s.strict && handler.clock() > s.deadline) return address(0);
        uint256 bal = s.balance;
        uint256 seen;
        for (uint256 i; i < 3; ++i) {
            address r = handler.recipients(i);
            Drop.Entry memory e = drop.allocationOf(r);
            uint256 due = e.allocated - e.claimed;
            if (due == 0 || due > bal) continue;
            if (seen++ == k) return r;
            bal -= due;
        }
        return address(0);
    }

    function _snapshot() internal view returns (Drop.Snapshot memory) {
        return drop.snapshot(0, type(uint256).max);
    }

    /// @dev The thirteen handler functions, named rather than left to forge's default, so a getter
    /// added later cannot quietly start consuming the fuzzer's depth.
    function _entryPoints() internal pure returns (bytes4[] memory s) {
        s = new bytes4[](13);
        s[0] = DropHandler.add.selector;
        s[1] = DropHandler.set.selector;
        s[2] = DropHandler.revoke.selector;
        s[3] = DropHandler.claim.selector;
        s[4] = DropHandler.claimFor.selector;
        s[5] = DropHandler.credit.selector;
        s[6] = DropHandler.seed.selector;
        s[7] = DropHandler.sweep.selector;
        s[8] = DropHandler.setOperator.selector;
        s[9] = DropHandler.freeze.selector;
        s[10] = DropHandler.transferOwnership.selector;
        s[11] = DropHandler.acceptOwnership.selector;
        s[12] = DropHandler.warp.selector;
    }
}

contract DropEthInvariantsTest is DropInvariants {
    function _isToken() internal pure override returns (bool) {
        return false;
    }

    function _strict() internal pure override returns (bool) {
        return false;
    }
}

contract DropEthStrictInvariantsTest is DropInvariants {
    function _isToken() internal pure override returns (bool) {
        return false;
    }

    function _strict() internal pure override returns (bool) {
        return true;
    }
}

contract DropTokenInvariantsTest is DropInvariants {
    function _isToken() internal pure override returns (bool) {
        return true;
    }

    function _strict() internal pure override returns (bool) {
        return false;
    }
}

contract DropTokenStrictInvariantsTest is DropInvariants {
    function _isToken() internal pure override returns (bool) {
        return true;
    }

    function _strict() internal pure override returns (bool) {
        return true;
    }
}
