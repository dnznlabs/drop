// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {Drop, DropFactory} from "../../src/Drop.sol";

/// @notice Creates the dev chain's *featured* drop: an ETH drop seeded with 1 ether and a table of
/// three, one entry claimed and one revoked, so every dev chain has something worth rendering before
/// a wallet is connected.
/// @dev Not a `Deploy*.s.sol`: the deploy loop in `mk/10-forge.mk` runs those with no environment, and
/// this one needs the factory's address. `mk/15-seed.mk` runs it between the deploy and the dapp build.
///
///   FACTORY=<factory> FEATURED_SALT=<salt> \
///     forge script scripts/forge/Seed.s.sol --rpc-url $RPC --broadcast --unlocked --sender $SENDER
contract Seed is Script {
    /// @dev anvil accounts 1, 2 and 3. Account 0 is the sender and the owner, so it is not a
    /// recipient: the owner claiming its own entry would not show the state the first screen is for.
    address constant CLAIMED = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;
    address constant REVOKED = 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC;
    address constant OPEN = 0x90F79bf6EB2c4f870365E785982E1f101E93b906;

    uint256 constant SEED = 1 ether;
    uint32 constant WINDOW = 30 days;
    string constant NAME = "featured drop";

    function run() external {
        DropFactory factory = DropFactory(vm.envAddress("FACTORY"));
        bytes32 salt = vm.envBytes32("FEATURED_SALT");
        address featured = factory.predict(salt);

        // A second `create` on a used salt burns the whole gas limit before `DeploymentFailed`
        // (`rake` #22), so the salt is read with `eth_getCode` first and a non-empty answer is
        // refused. anvil restarts empty; this fires when the seed runs twice against one chain.
        if (featured.code.length != 0) {
            console.log("featured (already seeded, left alone)", featured);
            return;
        }

        // The deadline is a wall-clock promise and the one value the first screen cannot show
        // without one; `0` would hide that state.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + WINDOW;

        vm.startBroadcast();
        // `msg.sender` is `--sender`, which `create` also requires to be the salt's top 20 bytes
        // (decision 11) — so a sender that does not own this salt reverts rather than seeding a drop
        // owned by the wrong key. The seed rides `init`, so it leaves a `Seeded` log: the thing
        // Rake's seed had to send in a second transaction (`rake` #42).
        // Not strict: the first screen is for the "deadline passed, still claimable" state, and
        // M02's strict state is its own fixture later.
        Drop drop = Drop(payable(factory.create{value: SEED}(NAME, address(0), msg.sender, deadline, false, salt)));

        address[] memory to = new address[](3);
        uint256[] memory amount = new uint256[](3);
        to[0] = CLAIMED;
        to[1] = REVOKED;
        to[2] = OPEN;
        amount[0] = 0.25 ether;
        amount[1] = 0.25 ether;
        amount[2] = 0.5 ether;
        drop.add(to, amount);

        // The sender pays the gas and the listed address is paid, so no second signer is needed.
        drop.claimFor(CLAIMED);

        address[] memory take = new address[](1);
        take[0] = REVOKED;
        drop.revoke(take);
        vm.stopBroadcast();

        console.log("featured", address(drop));
        console.log("chain", block.chainid);
        console.log("unclaimed", drop.unclaimed());
    }
}
