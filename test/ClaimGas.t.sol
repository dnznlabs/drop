// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {Drop, DropFactory} from "../src/Drop.sol";

interface ISafeProxyFactory {
    function createProxyWithNonce(address singleton, bytes memory initializer, uint256 saltNonce)
        external
        returns (address);
}

interface ISafe {
    function setup(
        address[] calldata owners_,
        uint256 threshold_,
        address to,
        bytes calldata data,
        address fallbackHandler,
        address paymentToken,
        uint256 payment,
        address payable paymentReceiver
    ) external;

    function getOwners() external view returns (address[] memory);

    function execTransaction(
        address to,
        uint256 value,
        bytes calldata data,
        uint8 operation,
        uint256 safeTxGas,
        uint256 baseGas,
        uint256 gasPrice,
        address gasToken,
        address payable refundReceiver,
        bytes memory signatures
    ) external payable returns (bool);
}

interface IMultisigFactory {
    function create(address[] calldata owners_, uint32 delay_, uint256 threshold_, address executor_, uint256 salt)
        external
        payable
        returns (address wallet);
}

interface IMultisigWallet {
    function getOwners() external view returns (address[] memory);
    function threshold() external view returns (uint16);
    function execute(address target, uint256 value, bytes calldata data, bytes calldata sigs) external payable;
}

/// @notice What an ETH claim costs when the recipient is one of the two wallets the milestone names,
/// and what each wallet's `receive` needs. `_push` forwards all remaining gas (decision 21), so these
/// are the figures that say whether it ever needs a cap.
///
/// Run: `forge test --mc ClaimGasTest -vv`
///
/// The harness is `rake`'s `test/PushGas.t.sol` at `a5ab262`. Both recipients are the canonical
/// mainnet contracts, etched from `test/fixtures/bytecode` at the addresses they occupy on chain and
/// held to their codehashes in `setUp`. The addresses are not cosmetic: the multisig factory's clone
/// bytecode embeds its implementation's address, so an implementation etched anywhere else leaves
/// the clone delegating into an empty account, where `receive` still succeeds — a DELEGATECALL into
/// no code returns 1 — for the access cost alone. That answer is a few hundred gas and looks exactly
/// like a measurement. The audited implementation's `receive()` is empty, so the clone's real answer
/// is also a few hundred gas: magnitude cannot tell the two apart. The codehash, the clone's whole 45
/// bytes and `test_vaultCloneDelegateCallIsReal` can, and all three are asserted.
///
/// The drop is created and listed in `setUp`, and forge hands every test body a fresh access list,
/// so the drop, its implementation, both wallets and both singletons are cold at a test's first
/// statement. Each measurement starts from a state snapshot taken there, never from `vm.cool`, which
/// under forge 1.7.1 keeps only its most recent call.
contract ClaimGasTest is Test {
    /// @dev Canonical Safe v1.4.1, and the codehash upstream pins.
    address internal constant SAFE_SINGLETON = 0x41675C099F32341bf84BFc5382aF534df5C7461a;
    address internal constant SAFE_FACTORY = 0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67;
    bytes32 internal constant SAFE_CODEHASH = 0x1fe2df852ba3299d6534ef416eefa406e56ced995bca886ab7a553e6d0c5e1c4;
    /// @dev `keccak256("SafeReceived(address,uint256)")`, which the singleton's `receive` emits.
    bytes32 internal constant SAFE_RECEIVED = 0x3d0ce9bfc3ed7d6862dbb28b2dea94561fe714a1b4d019aa8af39730d1ad7c3d;

    /// @dev multisig.software. The implementation must be etched here and nowhere else.
    address internal constant MULTISIG_IMPL = 0xD54cb65224410F3Ff97a8E72f363f224419f4FB0;
    address internal constant MULTISIG_FACTORY = 0x000000000e8CB9ed9DC2114d79d9215eacb9cB07;
    bytes32 internal constant MULTISIG_CODEHASH = 0xca195fdffa34ca3a8a52cd236d6b8f61524860ba674e31623d34b4b5be72f183;

    string internal constant MULTISIG_IMPL_FIXTURE = "test/fixtures/bytecode/multisig/implementation.hex";

    /// @dev The PUSH0 minimal proxy the multisig factory deploys, split around its target.
    bytes internal constant CLONE_HEAD = hex"5f5f365f5f37365f73";
    bytes internal constant CLONE_TAIL = hex"5af43d5f5f3e6029573d5ffd5b3d5ff3";

    /// @dev Drop has no cap to stay under, so this bound only guards the fixture: a minimum near it
    /// means the measurement is wrong. `rake`'s `PUSH_GAS`, so the two projects' answers compare.
    uint256 internal constant BOUND = 100_000;

    uint256 internal constant ENTRY = 1 ether;

    /// @dev The wallets' one owner.
    address internal constant HOLDER = address(0xB0B);

    address internal owner;
    address internal eoa;
    address internal safe;
    address internal vault;
    Drop internal drop;

    function setUp() public {
        vm.etch(SAFE_SINGLETON, _fixture("test/fixtures/bytecode/safe-v1.4.1/singleton.hex"));
        vm.etch(SAFE_FACTORY, _fixture("test/fixtures/bytecode/safe-v1.4.1/factory.hex"));
        vm.etch(MULTISIG_IMPL, _fixture(MULTISIG_IMPL_FIXTURE));
        vm.etch(MULTISIG_FACTORY, _fixture("test/fixtures/bytecode/multisig/factory.hex"));

        // Fail loudly if a fixture is not the audited contract.
        assertEq(SAFE_SINGLETON.codehash, SAFE_CODEHASH, "Safe singleton fixture is not canonical v1.4.1");
        assertEq(MULTISIG_IMPL.codehash, MULTISIG_CODEHASH, "multisig implementation fixture is not canonical");

        address[] memory owners = new address[](1);
        owners[0] = HOLDER;

        // A Safe as one exists on chain: one owner, threshold 1, no fallback handler.
        bytes memory initializer =
            abi.encodeCall(ISafe.setup, (owners, 1, address(0), "", address(0), address(0), 0, payable(address(0))));
        safe = ISafeProxyFactory(SAFE_FACTORY).createProxyWithNonce(SAFE_SINGLETON, initializer, 1);
        assertEq(ISafe(safe).getOwners()[0], HOLDER, "the Safe is a live Safe");

        // A vault clone as one exists on chain: no delay, threshold 1, no executor.
        vault = IMultisigFactory(MULTISIG_FACTORY).create(owners, 0, 1, address(0), 1);
        assertEq(vault.code, _cloneCode(MULTISIG_IMPL), "the vault clone does not delegate to MULTISIG_IMPL");

        owner = makeAddr("owner");
        // An EOA that already exists, as a recipient's usually does: a push to an empty account
        // would add the 25,000-gas new-account charge and flatter both wallets by comparison.
        eoa = makeAddr("eoa");
        vm.deal(eoa, ENTRY);
        vm.deal(address(this), 10 ether);
        DropFactory factory = new DropFactory();
        bytes32 salt = bytes32(uint256(uint160(address(this))) << 96);
        drop = Drop(payable(factory.create{value: 3 * ENTRY}("claim gas", address(0), owner, 0, false, salt)));

        address[] memory to = new address[](3);
        uint256[] memory amount = new uint256[](3);
        (to[0], to[1], to[2]) = (eoa, safe, vault);
        (amount[0], amount[1], amount[2]) = (ENTRY, ENTRY, ENTRY);
        vm.prank(owner);
        drop.add(to, amount);
    }

    /// @notice Criterion 2, `claimFor`: the owner pushes each wallet's entry, each from the cold state.
    function test_claimForPaysASafeAndAVaultClone() public {
        // Arrange
        uint256 cold = vm.snapshotState();

        // Act / assert
        _claimFor(safe);
        _assertPaid(safe);

        vm.revertToState(cold);
        _claimFor(vault);
        _assertPaid(vault);
    }

    /// @notice Criterion 2, `claim()`: each wallet sends it through its own execution path, so the
    /// payment comes back into a wallet and singleton the same transaction has already warmed.
    function test_claimPaysASafeAndAVaultClone() public {
        // Arrange
        uint256 cold = vm.snapshotState();
        bytes memory call = abi.encodeCall(Drop.claim, ());

        // Act / assert — the Safe's one owner sends `execTransaction` with a pre-validated
        // signature: `v = 1` and `r` the owner, which the singleton accepts from the owner itself.
        vm.recordLogs();
        vm.prank(HOLDER);
        bool ok = ISafe(safe)
            .execTransaction(
                address(drop),
                0,
                call,
                0,
                0,
                0,
                0,
                address(0),
                payable(address(0)),
                abi.encodePacked(uint256(uint160(HOLDER)), uint256(0), uint8(1))
            );
        assertTrue(ok, "the Safe's call succeeded");
        _assertPaid(safe);

        // The vault's one owner sends `execute` with an approval-type signature: `v = 0` and `r` the
        // owner, which the implementation accepts when the owner is the sender.
        vm.revertToState(cold);
        vm.recordLogs();
        vm.prank(HOLDER);
        IMultisigWallet(vault)
            .execute(address(drop), 0, call, abi.encodePacked(uint256(uint160(HOLDER)), uint256(0), uint8(0)));
        _assertPaid(vault);
    }

    /// @notice The smallest `gas:` cap under which a 1-wei push lands, per wallet.
    function test_receiveMinima() public {
        // Arrange — the first statement of the test, so the snapshot holds the cold state.
        uint256 cold = vm.snapshotState();

        // Act
        uint256 safeMin = _minimumCap(safe, cold);
        uint256 vaultMin = _minimumCap(vault, cold);

        // Assert
        emit log_named_uint("minimum gas cap to receive: Safe v1.4.1 proxy      ", safeMin);
        emit log_named_uint("minimum gas cap to receive: multisig.software clone", vaultMin);
        assertLt(safeMin, BOUND, "a Safe needs less than BOUND to receive ETH");
        assertLt(vaultMin, BOUND, "a multisig.software vault clone needs less than BOUND");
    }

    /// @notice `claimFor` to an existing EOA, to the Safe and to the vault clone, each from the cold
    /// state. Recorded, not bounded: the difference from the EOA row is what the wallet costs.
    function test_claimCostAgainstAnEOA() public {
        uint256 cold = vm.snapshotState();

        _claimFor(eoa);
        vm.snapshotGasLastCall("ClaimGasTest", "claimFor_eoa");
        assertEq(eoa.balance, 2 * ENTRY);

        vm.revertToState(cold);
        _claimFor(safe);
        vm.snapshotGasLastCall("ClaimGasTest", "claimFor_safe");
        assertEq(safe.balance, ENTRY);

        vm.revertToState(cold);
        _claimFor(vault);
        vm.snapshotGasLastCall("ClaimGasTest", "claimFor_vault");
        assertEq(vault.balance, ENTRY);
    }

    /// @notice The clone's figures mean something only if its DELEGATECALL lands on code: a capped
    /// call answers with the state `create` wrote, and emptying the implementation drops the push's
    /// cost.
    function test_vaultCloneDelegateCallIsReal() public {
        // Arrange
        uint256 cold = vm.snapshotState();
        assertEq(MULTISIG_IMPL.code.length, 10_532, "the audited implementation's byte count");
        bytes memory probe = abi.encodeCall(IMultisigWallet.getOwners, ());

        // Act / assert — a capped call through the clone reaches the implementation's own code.
        (bool live, bytes memory answer) = vault.staticcall{gas: 20_000}(probe);
        assertTrue(live, "the clone answered under a cap");
        assertEq(
            answer,
            abi.encode(uint256(0x20), uint256(1), HOLDER),
            "and answered with the owner table `create` initialised, so there is code behind the DELEGATECALL"
        );
        assertEq(IMultisigWallet(vault).threshold(), 1);

        // Act — the same push with the implementation's code the only difference. Both arms re-etch
        // from the same state, so both pay the same access costs.
        vm.revertToState(cold);
        vm.etch(MULTISIG_IMPL, _fixture(MULTISIG_IMPL_FIXTURE));
        uint256 real = _pushGas(vault);

        vm.revertToState(cold);
        vm.etch(MULTISIG_IMPL, "");
        uint256 vacuous = _pushGas(vault);
        (bool stillOk, bytes memory empty) = vault.staticcall(probe);

        // Assert
        emit log_named_uint("1-wei push through the clone, real implementation   ", real);
        emit log_named_uint("1-wei push through the clone, empty implementation  ", vacuous);
        assertTrue(stillOk, "a DELEGATECALL into an empty account still returns 1");
        assertEq(empty.length, 0, "but answers nothing, which is what a vacuous measurement looks like");
        assertGt(real, vacuous, "the push pays for work only the implementation can do");
    }

    function _claimFor(address to) internal {
        vm.recordLogs();
        vm.prank(owner);
        drop.claimFor(to);
    }

    /// @dev The wallet holds its entry, the row reads claimed in full, and the Safe — whose own
    /// `receive` emits `SafeReceived` through the proxy — logged the receipt itself. An etched
    /// singleton that was not the real one would move the balance and log nothing.
    function _assertPaid(address wallet) internal view {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(wallet.balance, ENTRY, "the wallet took its entry");
        Drop.Entry memory e = drop.allocationOf(wallet);
        assertEq(e.claimed, e.allocated, "the row reads claimed in full");
        if (wallet != safe) return;
        uint256 received;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == safe && logs[i].topics.length != 0 && logs[i].topics[0] == SAFE_RECEIVED) {
                ++received;
            }
        }
        assertEq(received, 1, "the Safe logged the receipt itself");
    }

    /// @dev The smallest `gas:` cap under which a 1-wei push to `to` returns `ok`, by binary search
    /// between 0 and `BOUND`. A push carries value, so the recipient also gets the 2,300-gas stipend
    /// on top of the cap. Each probe runs from `cold`, a state snapshot, which carries the whole cold
    /// access list and keeps the probes independent of each other's transfers.
    function _minimumCap(address to, uint256 cold) internal returns (uint256 hi) {
        assertTrue(_probe(to, BOUND, cold), "no cap under BOUND lets this recipient receive");
        if (_probe(to, 0, cold)) return 0;

        uint256 lo; // known to fail
        hi = BOUND; // known to succeed
        while (hi - lo > 1) {
            uint256 mid = (lo + hi) / 2;
            if (_probe(to, mid, cold)) hi = mid;
            else lo = mid;
        }
    }

    function _probe(address to, uint256 cap, uint256 cold) internal returns (bool ok) {
        vm.revertToState(cold);
        (ok,) = to.call{value: 1 wei, gas: cap}("");
    }

    /// @dev The gas an uncapped 1-wei push to `to` costs, call included.
    function _pushGas(address to) internal returns (uint256) {
        uint256 before = gasleft();
        (bool ok,) = to.call{value: 1 wei}("");
        uint256 used = before - gasleft();
        assertTrue(ok, "the push failed");
        return used;
    }

    /// @dev `tools/bytecode-fixtures.sh` writes one `cast code` line per file, so the trailing
    /// newline has to come off before `parseBytes` will take it.
    function _fixture(string memory path) internal view returns (bytes memory) {
        return vm.parseBytes(vm.trim(vm.readFile(path)));
    }

    function _cloneCode(address implementation) internal pure returns (bytes memory) {
        return abi.encodePacked(CLONE_HEAD, implementation, CLONE_TAIL);
    }
}
