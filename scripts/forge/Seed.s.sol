// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {Drop, DropFactory} from "../../src/Drop.sol";
import {DevToken, MockVault, RejectingRecipient} from "../../test/mocks/Mocks.sol";

/// @notice Creates the dev chain's fixtures: the *featured* drop — an ETH drop seeded with 1 ether and
/// a table of four, one entry claimed, one revoked and one held by a recipient that refuses ETH — and a
/// *strict* drop whose deadline `mk/15-seed.mk` then moves the chain's clock past, and a *vault* drop
/// owned by a one-signer `MockVault`, with no rows, for the dapp's copy-calldata view. So every dev chain
/// has something worth rendering before a wallet is connected, and the claim panel's states are
/// reachable with no write. And a *big table*: a thousand rows in every state, for the pager, the
/// fold, the activity walk and the widget at a realistic size. And a *token drop*: `DevToken` (DEV),
/// minted to the sender, and a drop of it with a row in each state.
/// @dev Not a `Deploy*.s.sol`: the deploy loop in `mk/10-forge.mk` runs those with no environment, and
/// this one needs the factory's address. `mk/15-seed.mk` runs it between the deploy and the dapp build.
///
///   FACTORY=<factory> FEATURED_SALT=<salt> STRICT_SALT=<salt> VAULT_SALT=<salt> \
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

    /// @dev One hour, not 30 days: `mk/15-seed.mk` moves the chain's clock `EXPIRE_SECS` past it after
    /// the broadcast, and the featured drop's deadline has to survive the same move.
    uint256 constant STRICT_SEED = 0.1 ether;
    uint32 constant STRICT_WINDOW = 1 hours;
    string constant STRICT_NAME = "strict drop";

    /// @dev anvil account 4, the vault's one signer: not the sender, so the owner view it gets is the
    /// vault's and never the EOA owner's.
    address constant VAULT_SIGNER = 0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65;
    uint256 constant VAULT_SEED = 0.2 ether;
    string constant VAULT_NAME = "vault drop";

    function run() external {
        DropFactory factory = DropFactory(vm.envAddress("FACTORY"));
        _featured(factory);
        _strict(factory);
        _vault(factory);
        _big(factory);
        _token(factory);
        console.log("chain", block.chainid);
    }

    /// @dev The drop the first screen shows: not strict, so it is for the "deadline passed, still
    /// claimable" state, which is what makes the strict fixture below its own drop.
    function _featured(DropFactory factory) private {
        bytes32 salt = vm.envBytes32("FEATURED_SALT");
        address at = factory.predict(salt);

        // A second `create` on a used salt burns the whole gas limit before `DeploymentFailed`
        // (`rake` #22), so the salt is read with `eth_getCode` first and a non-empty answer is
        // refused. anvil restarts empty; this fires when the seed runs twice against one chain.
        if (at.code.length != 0) {
            console.log("featured (already seeded, left alone)", at);
            return;
        }

        // The deadline is a wall-clock promise and the one value the first screen cannot show
        // without one; `0` would hide that state.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + WINDOW;

        vm.startBroadcast();
        // Deployed before the drop so it can be listed in the same broadcast. `make addresses` gains a
        // third line for it, and `app/build.mjs` reads it into an unused token — both harmless.
        RejectingRecipient rejecting = new RejectingRecipient();

        // `msg.sender` is `--sender`, which `create` also requires to be the salt's top 20 bytes
        // (decision 11) — so a sender that does not own this salt reverts rather than seeding a drop
        // owned by the wrong key. The seed rides `init`, so it leaves a `Seeded` log: the thing
        // Rake's seed had to send in a second transaction (`rake` #42).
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

        // The fourth row, after the revoke and not in the batch above: `add` checks the whole table's
        // solvency against the balance, and 0.25 + 0.25 + 0.5 + 0.01 against a 1 ether seed is
        // `Underfunded(0.01 ether)`. Revoking first frees the 0.25 this row is listed against, which
        // is why the drop is not seeded by 0.01 more (open question 4) and why the activity list reads
        // seeded, three added, claimed, revoked, added.
        address[] memory last = new address[](1);
        uint256[] memory lastAmount = new uint256[](1);
        last[0] = address(rejecting);
        lastAmount[0] = 0.01 ether;
        drop.add(last, lastAmount);
        vm.stopBroadcast();

        console.log("featured", address(drop));
        console.log("rejecting", address(rejecting));
        console.log("unclaimed", drop.unclaimed());
    }

    /// @dev A strict drop whose deadline the makefile then moves the clock past, so the panel's
    /// *expired* state is reachable with no write. The row cannot be added after the move: `add`
    /// reverts `Expired` once `block.timestamp > deadline`, so it is listed while the drop is live.
    function _strict(DropFactory factory) private {
        bytes32 salt = vm.envBytes32("STRICT_SALT");
        address at = factory.predict(salt);

        if (at.code.length != 0) {
            console.log("strict (already seeded, left alone)", at);
            return;
        }

        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + STRICT_WINDOW;

        vm.startBroadcast();
        Drop drop = Drop(
            payable(factory.create{value: STRICT_SEED}(STRICT_NAME, address(0), msg.sender, deadline, true, salt))
        );

        address[] memory to = new address[](1);
        uint256[] memory amount = new uint256[](1);
        to[0] = OPEN;
        amount[0] = 0.05 ether;
        drop.add(to, amount);
        vm.stopBroadcast();

        console.log("strict", address(drop));
        console.log("strict deadline", deadline);
    }

    /// @dev Owned by the vault from its first block, so every listing goes through the vault — which is
    /// exactly what the dapp's copy-calldata view is for. No rows for that reason.
    function _vault(DropFactory factory) private {
        bytes32 salt = vm.envBytes32("VAULT_SALT");
        address at = factory.predict(salt);

        if (at.code.length != 0) {
            console.log("vault drop (already seeded, left alone)", at);
            return;
        }

        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + WINDOW;

        vm.startBroadcast();
        MockVault vault = new MockVault(VAULT_SIGNER);
        address drop = factory.create{value: VAULT_SEED}(VAULT_NAME, address(0), address(vault), deadline, false, salt);
        vm.stopBroadcast();

        console.log("vault", address(vault));
        console.log("vault drop", drop);
    }

    uint256 constant BIG_ROWS = 1000;
    /// @dev 100 rows is about 7M gas, inside EIP-7825's 16,777,216 per transaction even with forge's
    /// 30% margin; 200 rows is about 20M, over it. Anvil does not enforce that cap, so a 200-row batch
    /// still mines here and fails only on a chain that does. The fresh-chain hang this was found with
    /// is `--slow`'s fix in `mk/15-seed.mk`, not this one.
    uint256 constant BIG_BATCH = 100;
    string constant BIG_NAME = "big table";

    /// @dev Row `i`'s address: anvil account 3 first, so `?from=` can see a claimable row, then
    /// addresses nobody holds a key to — the owner's `claimFor` is what claims for them.
    function _bigTo(uint256 i) private pure returns (address) {
        return i == 0 ? OPEN : address(uint160(uint256(keccak256(abi.encode("big table", i)))));
    }

    /// @dev Spread from 0.0005 to 0.0995 ether, with every 97th row twenty times that.
    function _bigAmount(uint256 i) private pure returns (uint256) {
        uint256 a = ((i * 7919) % 199 + 1) * 0.0005 ether;
        return i % 97 == 50 ? a * 20 : a;
    }

    /// @dev Rows whose index ends in 1, 2 or 3 are claimed (300); those that are also 1 mod 30 are then
    /// set to twice their amount, so they read *claimed in part* (10); those ending in 4 are revoked
    /// (100); the rest stay claimable. Seeded with what it lists plus 5 ether of surplus.
    function _big(DropFactory factory) private {
        bytes32 salt = vm.envBytes32("BIG_SALT");
        address at = factory.predict(salt);

        if (at.code.length != 0) {
            console.log("big table (already seeded, left alone)", at);
            return;
        }

        uint256 total = 5 ether;
        for (uint256 i; i < BIG_ROWS; i++) {
            total += _bigAmount(i) * (i % 30 == 1 ? 2 : 1);
        }

        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + WINDOW;

        vm.startBroadcast();
        Drop drop = Drop(payable(factory.create{value: total}(BIG_NAME, address(0), msg.sender, deadline, false, salt)));

        for (uint256 b; b < BIG_ROWS; b += BIG_BATCH) {
            address[] memory to = new address[](BIG_BATCH);
            uint256[] memory amount = new uint256[](BIG_BATCH);
            for (uint256 j; j < BIG_BATCH; j++) {
                to[j] = _bigTo(b + j);
                amount[j] = _bigAmount(b + j);
            }
            drop.add(to, amount);
        }

        for (uint256 i; i < BIG_ROWS; i++) {
            uint256 d = i % 10;
            if (d >= 1 && d <= 3) drop.claimFor(_bigTo(i));
        }

        address[] memory part = new address[](BIG_ROWS / 30 + 1);
        uint256[] memory partAmount = new uint256[](part.length);
        address[] memory gone = new address[](BIG_ROWS / 10);
        uint256 np;
        uint256 ng;
        for (uint256 i; i < BIG_ROWS; i++) {
            if (i % 30 == 1) {
                part[np] = _bigTo(i);
                partAmount[np++] = _bigAmount(i) * 2;
            }
            if (i % 10 == 4) gone[ng++] = _bigTo(i);
        }
        assembly {
            mstore(part, np)
            mstore(partAmount, np)
        }
        drop.set(part, partAmount);
        drop.revoke(gone);
        vm.stopBroadcast();

        console.log("big table", address(drop));
        console.log("big table funded", total);
    }

    /// @dev What the sender holds after the seed: plenty to fund more token drops, `credit` and
    /// `seed` from the page.
    uint256 constant TOKEN_MINT = 1_000_000 ether;
    uint256 constant TOKEN_SEED = 10_000 ether;
    string constant TOKEN_NAME = "token drop";

    /// @dev A DEV drop shaped like the featured one: one row claimed, one revoked, one open, and a
    /// surplus. The token is placed through CREATE2 so its address does not move with the sender's
    /// nonce, and both it and the drop are left alone when the seed runs twice.
    function _token(DropFactory factory) private {
        bytes32 salt = vm.envBytes32("TOKEN_SALT");
        address at = factory.predict(salt);

        if (at.code.length != 0) {
            console.log("token drop (already seeded, left alone)", at);
            return;
        }

        vm.startBroadcast();
        DevToken dev = new DevToken{salt: salt}(msg.sender, TOKEN_MINT);
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 deadline = uint32(block.timestamp) + WINDOW;
        Drop drop = Drop(payable(factory.create(TOKEN_NAME, address(dev), msg.sender, deadline, false, salt)));
        // A token drop is seeded by a plain transfer: there is no `receive` for a token.
        require(dev.transfer(address(drop), TOKEN_SEED), "seed: DEV transfer failed");

        address[] memory to = new address[](3);
        uint256[] memory amount = new uint256[](3);
        to[0] = CLAIMED;
        to[1] = REVOKED;
        to[2] = OPEN;
        amount[0] = 2_500 ether;
        amount[1] = 1_000 ether;
        amount[2] = 4_000 ether;
        drop.add(to, amount);
        drop.claimFor(CLAIMED);

        address[] memory take = new address[](1);
        take[0] = REVOKED;
        drop.revoke(take);
        vm.stopBroadcast();

        console.log("dev token", address(dev));
        console.log("token drop", address(drop));
        console.log("dev held by the sender", dev.balanceOf(msg.sender));
    }
}
