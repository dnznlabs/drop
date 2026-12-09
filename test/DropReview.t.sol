// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Drop} from "../src/Drop.sol";
import {DropHarness} from "./DropHarness.sol";
import {MockERC20} from "./mocks/Mocks.sol";

/// @notice A token that burns 1% of every transfer, so the recipient gets less than was asked.
contract FeeToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        _move(from, to, amount);
        return true;
    }

    function _move(address from, address to, uint256 amount) private {
        balanceOf[from] -= amount;
        balanceOf[to] += amount - amount / 100;
    }
}

/// @notice The findings the 2026-12-08 review accepted (`SECURITY.md` § Findings — disposition),
/// each failing on the reviewed commit `8dd1aaa`.
contract DropReviewTest is DropHarness {
    /// F2: past the deadline a not-strict drop may be swept bare while its rows still read due, and
    /// a credit into it would be paid out to whichever older row claims first.
    function test_creditIntoASweptDropIsRefused() public {
        Drop d = _ethDrop(1 ether, T0 + 1 days);
        _add(d, alice, 1 ether);
        vm.startPrank(owner);
        d.setOperator(operator, true);
        vm.warp(T0 + 2 days);
        d.sweep(owner, 1 ether);
        vm.stopPrank();

        vm.deal(operator, 1 ether);
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1 ether));
        d.credit{value: 1 ether}(bob, 1 ether);

        assertEq(operator.balance, 1 ether, "the operator keeps its funds");
        assertEq(d.allocationOf(bob).allocated, 0, "bob is not listed");
    }

    /// F1, `credit`'s side: a token that takes a fee delivers less than the row would promise.
    function test_creditOfAFeeTokenIsRefused() public {
        FeeToken token = new FeeToken();
        Drop d = _tokenDrop(address(token), 0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        token.mint(operator, 100);
        vm.prank(operator);
        token.approve(address(d), 100);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1));
        d.credit(alice, 100);
    }

    /// F1, re-run: a surplus already in the drop does not make up a fee token's short delivery.
    function test_aSurplusDoesNotCoverAShortCredit() public {
        FeeToken token = new FeeToken();
        Drop d = _tokenDrop(address(token), 0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);
        token.mint(address(d), 10);
        token.mint(operator, 100);
        vm.prank(operator);
        token.approve(address(d), 100);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1));
        d.credit(alice, 100);
    }

    /// F5, the pull: a token address with no code answers `(true, "")`, which is not a transfer.
    function test_aCodelessTokenCannotBeCredited() public {
        address nothing = makeAddr("no code");
        Drop d = _tokenDrop(nothing, 0, 0);
        vm.prank(owner);
        d.setOperator(operator, true);

        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1e18));
        d.credit(alice, 1e18);
    }

    /// F5, the push: a no-return token that loses its code (a 7702 delegation cleared) pays
    /// nothing, so the row must stay claimable rather than read as claimed.
    function test_aClaimFromATokenWithNoCodeFails() public {
        MockERC20 token = new MockERC20(MockERC20.Ret.None);
        Drop d = _tokenDrop(address(token), 1e18, 0);
        _add(d, alice, 1e18);

        vm.etch(address(token), "");
        vm.prank(alice);
        vm.expectRevert(Drop.PayFailed.selector);
        d.claim();
        assertEq(d.allocationOf(alice).claimed, 0, "the row is still due");
    }
}
