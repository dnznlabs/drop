// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {LibClone} from "solady/utils/LibClone.sol";
import {Drop, DropFactory} from "../src/Drop.sol";
import {MockERC20} from "./mocks/Mocks.sol";

contract DropFactoryTest is Test {
    /// @dev Every timestamp in this file derives from `T0`. With `via_ir` the optimizer can fold a
    /// cached `block.timestamp` and move it across a `vm.warp`, so no test reads the live clock.
    uint32 private constant T0 = 1_800_000_000;

    DropFactory private factory;

    address private owner;
    address private alice;
    address private bob;
    address private carol;
    address private stranger;

    function setUp() public {
        vm.warp(T0);
        // Salted so the factory sits at one address whatever the test contract's nonce is: the first
        // test creates the same drop under two chain ids and the factory must not move between them.
        factory = new DropFactory{salt: keccak256("drop.test")}();

        owner = makeAddr("owner");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        carol = makeAddr("carol");
        stranger = makeAddr("stranger");

        vm.deal(address(this), 1_000 ether);
        vm.deal(alice, 1_000 ether);
        vm.deal(bob, 1_000 ether);
    }

    receive() external payable {}

    // ---------------------------------------------------------------- harness

    /// @dev Decision 11: the top 20 bytes of a salt are its sender, the low 12 are free.
    function _salt(address who, uint96 n) private pure returns (bytes32) {
        return bytes32((uint256(uint160(who)) << 96) | n);
    }

    function _one(address to) private pure returns (address[] memory a) {
        a = new address[](1);
        a[0] = to;
    }

    function _one(uint256 amount) private pure returns (uint256[] memory a) {
        a = new uint256[](1);
        a[0] = amount;
    }

    function _add(Drop d, address to, uint256 amount) private {
        address[] memory tos = _one(to);
        uint256[] memory amounts = _one(amount);
        vm.prank(owner);
        d.add(tos, amounts);
    }

    // ------------------------------------------------ M01 criterion 2, t02 rows

    /// Decision 31: the factory, the implementation and a clone all answer one version.
    function test_versionIsOnePointZeroEverywhere() public {
        bytes32 salt = _salt(alice, 7);
        vm.prank(alice);
        address drop = factory.create("versioned", address(0), alice, 0, false, salt);

        string memory atFactory = factory.version();
        string memory atImpl = Drop(payable(factory.implementation())).version();
        string memory atClone = Drop(payable(drop)).version();

        assertEq(atFactory, "v1.0");
        assertEq(atImpl, "v1.0");
        assertEq(atClone, "v1.0");
    }

    function test_create2AddressStableAcrossChains() public {
        bytes32 salt = _salt(alice, 1);
        address predicted = factory.predict(salt);

        // An independent predictor: solady's, over the implementation and this factory. If the
        // assembly in `predict` and the assembly in `create` ever disagree, this is the witness.
        assertEq(
            predicted,
            LibClone.predictDeterministicAddress_PUSH0(factory.implementation(), salt, address(factory)),
            "predict agrees with solady"
        );

        uint256 state = vm.snapshotState();

        vm.chainId(1);
        vm.prank(alice);
        address first = factory.create{value: 1 ether}("mainnet drop", address(0), owner, T0 + 1 days, false, salt);
        assertEq(first, predicted, "chain 1 lands on the prediction");
        assertEq(first.balance, 1 ether, "the seed arrived");
        assertEq(Drop(payable(first)).owner(), owner);

        vm.revertToState(state);

        // The same salt and the same factory, a different chain and a different everything else.
        vm.chainId(8453);
        vm.prank(alice);
        address second = factory.create("base drop", address(0), carol, T0 + 9 days, false, salt);
        assertEq(second, predicted, "chain 8453 lands on the same prediction");
        assertEq(Drop(payable(second)).owner(), carol, "the owner does not enter the address");
        assertEq(Drop(payable(second)).name(), "base drop");
        assertEq(Drop(payable(second)).deadline(), T0 + 9 days);
    }

    function test_saltFrontRunningRejected() public {
        bytes32 aliceSalt = _salt(alice, 1);

        // Alice's salt is not bob's to spend.
        vm.prank(bob);
        vm.expectRevert(DropFactory.SaltDoesNotStartWith.selector);
        factory.create("stolen", address(0), bob, T0 + 1 days, false, aliceSalt);

        // An open salt is refused too, not merely unowned: the prefix has to be the sender.
        vm.prank(bob);
        vm.expectRevert(DropFactory.SaltDoesNotStartWith.selector);
        factory.create("open", address(0), bob, T0 + 1 days, false, bytes32(uint256(2)));

        vm.prank(alice);
        address drop = factory.create("alice's drop", address(0), owner, T0 + 1 days, false, aliceSalt);
        assertEq(Drop(payable(drop)).owner(), owner, "the owner is the one given, not the sender");

        // A CREATE2 collision consumes every unit forwarded to it, so the gas is capped here or the
        // second create eats the whole test's limit before `DeploymentFailed` surfaces.
        vm.prank(alice);
        vm.expectRevert(DropFactory.DeploymentFailed.selector);
        factory.create{gas: 500_000}("again", address(0), owner, T0 + 1 days, false, aliceSalt);
    }

    function test_prefundedAddressCountsAtInit() public {
        // ETH: an address with no code accepts value, so a drop can be funded before it exists.
        bytes32 salt = _salt(alice, 1);
        address predicted = factory.predict(salt);
        vm.prank(bob);
        (bool landed,) = predicted.call{value: 3 ether}("");
        assertTrue(landed, "value lands on an address with no code");
        assertEq(predicted.code.length, 0, "and it still has no code");

        vm.prank(alice);
        Drop d =
            Drop(payable(factory.create{value: 1 ether}("pre-funded", address(0), owner, T0 + 1 days, false, salt)));
        assertEq(address(d), predicted, "the drop is at the prediction");
        assertEq(d.snapshot(0, 0).balance, 4 ether, "the pre-funding counts at init");

        // The table may promise all of it: `add` reads the balance, not the seed.
        _add(d, bob, 4 ether);
        assertEq(d.unclaimed(), 4 ether);

        // Token: the same, by transfer rather than by value, since the address is not asset-bound.
        bytes32 salt2 = _salt(alice, 2);
        MockERC20 token = new MockERC20(MockERC20.Ret.True);
        token.mint(factory.predict(salt2), 5e18);

        vm.prank(alice);
        Drop td = Drop(payable(factory.create("pre-funded token", address(token), owner, T0 + 1 days, false, salt2)));
        assertEq(td.snapshot(0, 0).balance, 5e18, "the token balance counts at init");

        _add(td, bob, 5e18);
        assertEq(td.unclaimed(), 5e18);

        // One wei past the balance is the shortfall, named.
        address[] memory tos = _one(carol);
        uint256[] memory amounts = _one(1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Drop.Underfunded.selector, 1));
        td.add(tos, amounts);
    }

    function test_createSeedsThroughInitAndEmits() public {
        bytes32 salt = _salt(alice, 1);
        address predicted = factory.predict(salt);

        vm.recordLogs();
        vm.prank(alice);
        Drop d = Drop(payable(factory.create{value: 2 ether}("seeded", address(0), owner, T0 + 1 days, false, salt)));

        // Exactly two: the seed rides `init`, so it logs on the drop, and the factory logs the
        // creation. A `callvalue()` CREATE2 would leave the first of these out (rake #42).
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 2, "two logs and nothing else");

        assertEq(logs[0].emitter, address(d), "Seeded comes from the drop");
        assertEq(logs[0].topics[0], Drop.Seeded.selector);
        assertEq(address(uint160(uint256(logs[0].topics[1]))), address(factory), "Seeded.from is the factory");
        assertEq(abi.decode(logs[0].data, (uint256)), 2 ether);

        assertEq(logs[1].emitter, address(factory), "Created comes from the factory");
        assertEq(logs[1].topics[0], DropFactory.Created.selector);
        assertEq(address(uint160(uint256(logs[1].topics[1]))), predicted, "Created names the predicted drop");
        assertEq(address(uint160(uint256(logs[1].topics[2]))), owner);
        assertEq(address(uint160(uint256(logs[1].topics[3]))), address(0), "an ETH drop's token is zero");

        assertEq(d.snapshot(0, 0).balance, 2 ether);
        assertEq(address(factory).balance, 0, "the factory keeps nothing");

        // `init`'s refusals come out of `create`, and nothing is created when they fire: the CREATE2
        // is inside the reverted frame.
        MockERC20 token = new MockERC20(MockERC20.Ret.True);
        bytes32 salt2 = _salt(alice, 2);
        vm.prank(alice);
        vm.expectRevert(Drop.BadEntry.selector);
        factory.create{value: 1}("ether into a token drop", address(token), owner, T0 + 1 days, false, salt2);
        assertEq(factory.predict(salt2).code.length, 0, "the reverted create left no clone");

        vm.prank(alice);
        vm.expectRevert(Drop.BadEntry.selector);
        factory.create("ownerless", address(0), address(0), T0 + 1 days, false, _salt(alice, 3));
    }

    function test_factoryAndImplementationRejectEth() public {
        // No `receive` and no `fallback` on the factory; the implementation refuses through `self`.
        (bool atFactory,) = address(factory).call{value: 1}("");
        assertFalse(atFactory, "the factory rejects ETH");

        (bool atImpl,) = factory.implementation().call{value: 1}("");
        assertFalse(atImpl, "the implementation rejects ETH");
    }

    function test_initOnceThroughFactory() public {
        vm.prank(alice);
        Drop d = Drop(
            payable(factory.create{value: 1 ether}("once", address(0), owner, T0 + 1 days, false, _salt(alice, 1)))
        );

        vm.prank(stranger);
        vm.expectRevert(Drop.Unauthorized.selector);
        d.init(address(0), owner, "renamed", 0, false);

        // The once-guard exercised for its own reason, now that the caller really is the factory.
        vm.prank(address(factory));
        vm.expectRevert(Drop.Unauthorized.selector);
        d.init(address(0), owner, "renamed", 0, false);

        // Read the implementation into a local first: a call in an argument spends the prank, and
        // `vm.prank(...); Drop(payable(factory.implementation())).init(...)` pranks the read.
        Drop impl = Drop(payable(factory.implementation()));
        vm.prank(address(factory));
        vm.expectRevert(Drop.Unauthorized.selector);
        impl.init(address(0), owner, "a drop", 0, false);
    }
}
