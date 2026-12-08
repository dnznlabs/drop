// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "solady/tokens/ERC20.sol";

interface IDrop {
    function claim() external;
}

/// @notice ERC-20 with the three return shapes a real token can have, and an allowance.
/// @dev `None` is mainnet USDT: it moves the balance and returns no data at all. `False` reports
/// failure, so it must not move the balance either. A shortfall of balance or allowance is answered
/// through the mode rather than by reverting, which is what lets one contract cover both the
/// return-convention tests and the underfunded-`credit` tests.
contract MockERC20 {
    enum Ret {
        True,
        None,
        False
    }

    Ret public immutable ret;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    constructor(Ret ret_) {
        ret = ret_;
    }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        if (ret == Ret.False || balanceOf[msg.sender] < amount) return _fail();
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return _ok();
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (ret == Ret.False || balanceOf[from] < amount || allowance[from][msg.sender] < amount) return _fail();
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return _ok();
    }

    /// @dev `Ret.False` never reaches here: it is refused before the balance moves.
    function _ok() private view returns (bool) {
        if (ret == Ret.None) {
            assembly ("memory-safe") {
                return(0, 0)
            }
        }
        return true;
    }

    /// @dev `None` has no way to say "no", so it says nothing — and the USDT convention reads that
    /// as success. No test drives a `None` token into a shortfall, for exactly that reason.
    function _fail() private view returns (bool) {
        if (ret == Ret.None) {
            assembly ("memory-safe") {
                return(0, 0)
            }
        }
        return false;
    }
}

/// @notice A token whose `balanceOf` reverts, so `Drop._balance` has something to bubble.
/// @dev Its own contract rather than a flag on `MockERC20`: a mapping getter cannot be made to
/// revert, and growing the shared mock moves the gas of every row that deploys one — which cost
/// Rake a 260,510-gas shift on an unrelated M01 row.
contract RevertingBalanceToken {
    error BalanceUnavailable();

    function balanceOf(address) external pure returns (uint256) {
        revert BalanceUnavailable();
    }
}

/// @notice A recipient whose `receive` writes storage, so it needs far more than the 2,300-gas
/// stipend and proves the ETH push forwarded the rest (decision 21).
contract WritingRecipient {
    uint256 public received;
    uint256 public total;

    receive() external payable {
        received += 1;
        total += msg.value;
    }
}

/// @notice A recipient that refuses ETH until it is told not to.
/// @dev Its own contract, so the flag cannot move the gas of a row that deploys a different shape.
contract RejectingRecipient {
    error Refused();

    bool public accept;

    function setAccept(bool on) external {
        accept = on;
    }

    receive() external payable {
        if (!accept) revert Refused();
    }
}

/// @notice A recipient whose `receive` re-enters `claim()`, and propagates the `Locked` revert so
/// the outer push fails.
contract ReentrantRecipient {
    IDrop public immutable drop;

    constructor(address drop_) {
        drop = IDrop(drop_);
    }

    receive() external payable {
        drop.claim();
    }
}

/// @notice A one-signer stand-in for a multisig vault: `isOwner` is the probe the dapp's vault view
/// reads, and `exec` relays calldata copied from that view, so the owner of a drop can be a contract.
contract MockVault {
    address public immutable signer;

    constructor(address signer_) {
        signer = signer_;
    }

    function isOwner(address who) external view returns (bool) {
        return who == signer;
    }

    function exec(address to, bytes calldata data) external payable {
        require(msg.sender == signer, "MockVault: not the signer");
        (bool ok, bytes memory ret) = to.call{value: msg.value}(data);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(ret, 0x20), mload(ret))
            }
        }
    }

    receive() external payable {}
}

/// @notice The dev chain's ERC-20: a plain 18-decimal token with a name and a symbol, which the page
/// and the widget read and `MockERC20` lacks. The seed mints it to the dev sender; nothing else
/// mints, so the sender is where every other test wallet gets it from.
contract DevToken is ERC20 {
    constructor(address to, uint256 amount) {
        _mint(to, amount);
    }

    function name() public pure override returns (string memory) {
        return "Dev Token";
    }

    function symbol() public pure override returns (string memory) {
        return "DEV";
    }
}

/// @notice A recipient whose `receive` re-enters the drop with fixed calldata and keeps what the
/// call answered, so a test can read *which* refusal re-entry met.
/// @dev `ReentrantRecipient` cannot tell `Locked` from `NothingToClaim`: `_claim` zeroes the row
/// before it pays, so a re-entered `claim()` fails either way. This one does not revert, so its
/// record survives the outer call.
contract ProbingRecipient {
    address public immutable drop;
    bytes public payload;
    bool public answered;
    bytes public answer;

    constructor(address drop_, bytes memory payload_) {
        drop = drop_;
        payload = payload_;
    }

    receive() external payable {
        (bool ok, bytes memory ret) = drop.call(payload);
        answered = ok;
        answer = ret;
    }
}

/// @notice A token that moves balances and answers `transfer` and `transferFrom` with a word above
/// 2^128, and whose `balanceOf` can be set past 2^128.
/// @dev `Drop._push` and `_pull` decode the answer as a `uint256` so hostile return data reads as
/// failure rather than reverting; a narrower decode would revert on this word.
contract WideWordToken {
    uint256 internal constant WIDE = 1 << 200;

    mapping(address => uint256) public balanceOf;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function transfer(address, uint256) external pure returns (uint256) {
        return WIDE;
    }

    function transferFrom(address, address, uint256) external pure returns (uint256) {
        return WIDE;
    }
}
