// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title Drop
/// @notice A pull-distribution primitive: one asset — ETH or one ERC-20 — and a table of recipients
/// and amounts. The owner seeds the drop and lists the table; each recipient sends `claim()`, which
/// takes no value, no approval and no arguments, and receives their entry in the same transaction.
/// The table never promises more than the drop holds.
/// @dev Deployed once as an implementation and used through PUSH0 minimal proxies, so it carries no
/// constructor arguments and no immutable table: `init` is the constructor and `factory`/`self` are
/// the only immutables, both read out of the implementation's own code by every clone.
contract Drop {
    /// @notice One recipient's row, as the ABI returns it. Not what is stored.
    /// @dev `revokedAt` is 0 for a row that was never revoked.
    struct Entry {
        address to;
        uint128 allocated;
        uint128 claimed;
        uint32 revokedAt;
    }

    /// @notice The whole drop in one read: the header, the money and one page of the table.
    /// @dev The field order is the ABI M02 decodes: M01 criterion 3, as amended by decision 29.
    struct Snapshot {
        address token;
        address owner;
        string name;
        uint32 deadline;
        bool frozen;
        bool strict;
        uint256 balance;
        uint256 unclaimed;
        uint256 claimed;
        uint256 count;
        Entry[] page;
    }

    /// @dev What is actually stored, keyed by address: `allocated` and `claimed` share one slot
    /// (decision 1), and `revokedAt` sits on a second slot that `add` never writes — only `revoke`
    /// sets it and only the `set`/`credit` that re-opens a revoked row clears it. 64 bytes, two slots.
    /// Widths: `uint32` timestamps wrap in 2106, and `uint128` caps one entry at about
    /// 3.4 × 10²⁰ ether — both far outside anything a drop is for.
    struct Account {
        uint128 allocated;
        uint128 claimed;
        uint32 revokedAt;
    }

    event Seeded(address indexed from, uint256 amount);
    event Added(address indexed to, uint256 amount);
    event Set(address indexed to, uint256 amount);
    /// @param amount The amount taken back.
    event Revoked(address indexed to, uint256 amount);
    event Claimed(address indexed to, uint256 amount);
    /// @dev Decision 25: the event Runner joins on, through the transaction it shares with `Executed`.
    event Credited(address indexed operator, address indexed to, uint256 amount);
    event Swept(address indexed to, uint256 amount);
    event Frozen();
    event OperatorSet(address indexed operator, bool allowed);
    event OwnershipTransferStarted(address indexed from, address indexed to);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotOwner();
    error NotOperator();
    error Unauthorized();
    error Locked();
    /// @dev Named `TableFrozen` and not `Frozen` because the event is `Frozen` and solc 0.8.34
    /// refuses an event and an error of one name (`Error (2333): Identifier already declared.`).
    /// The `frozen` getter is a third spelling and is legal.
    error TableFrozen();
    error BadEntry();
    error AlreadyListed();
    error NotListed();
    error NothingToClaim();
    error Underfunded(uint256 shortfall);
    error PayFailed();
    error Expired();

    bytes4 private constant TRANSFER = 0xa9059cbb;
    bytes4 private constant TRANSFER_FROM = 0x23b872dd;
    bytes4 private constant BALANCE_OF = 0x70a08231;

    address public owner;
    /// @notice After it, `sweep` reaches the whole balance rather than the surplus. 0 means never.
    /// @dev Claims stay open after it unless `strict` (decision 3 as ruled).
    uint32 public deadline;
    bool public frozen;
    bool private initialized;
    /// @notice A strict deadline: after it, `claim`, `claimFor`, `credit`, `add` and `set` revert
    /// `Expired`. The owner's exits — `revoke`, `sweep`, `freeze`, `setOperator` and ownership — stay
    /// open, so an expired strict drop is recoverable by `sweep` rather than locked.
    /// @dev Chosen once at `create` and never after: there is no setter, because strictness is part
    /// of what the recipient was promised, like the deadline itself. Implies a non-zero `deadline`.
    bool public strict;

    address public pendingOwner;
    /// @notice The one asset, `address(0)` for ETH. Set once in `init`; a plain clone carries no
    /// immutable args, so "immutable" means no setter.
    address public token;
    string public name;
    /// @notice Σ (allocated − claimed) over the table. The solvency term.
    uint128 public unclaimed;
    /// @notice Σ claimed over the table: everything claims have paid out (#50). It shares
    /// `unclaimed`'s slot, so a claim writes one slot it already writes. It saturates at
    /// `type(uint128).max` rather than revert, because a total that refused a claim would strand the
    /// row, and rather than wrap, because a wrapped total is a small, plausible, wrong figure.
    uint128 public totalClaimed;
    mapping(address => bool) public isOperator;

    mapping(address => Account) private _accounts;
    /// @dev Append-only: under decision 1 rows never leave the table, so there is no swap-and-pop.
    address[] private _listed;
    /// @dev 1-based index into `_listed`; 0 means not listed.
    mapping(address => uint256) private _index;

    bool private transient locked;

    /// @dev Both live in the implementation's bytecode, so every clone reads the factory that
    /// deployed the implementation and the implementation's own address.
    address private immutable factory;
    address private immutable self;

    constructor() {
        factory = msg.sender;
        self = address(this);
    }

    modifier nonReentrant() {
        if (locked) revert Locked();
        locked = true;
        _;
        locked = false;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier notFrozen() {
        if (frozen) revert TableFrozen();
        _;
    }

    /// @notice Initialise a clone. Callable once, by whoever deployed the implementation.
    /// @dev Payable because the factory's `create` forwards the ETH seed through it. A renounced
    /// drop stays initialised: the flag, not the owner, is the once-guard.
    function init(address token_, address owner_, string calldata name_, uint32 deadline_, bool strict_)
        external
        payable
    {
        if (msg.sender != factory || initialized || address(this) == self) revert Unauthorized();
        if (owner_ == address(0)) revert BadEntry();
        // ETH into a token drop has no way out.
        if (token_ != address(0) && msg.value != 0) revert BadEntry();
        // A strict deadline that never comes is a contradiction, not a drop.
        if (strict_ && deadline_ == 0) revert BadEntry();

        token = token_;
        owner = owner_;
        name = name_;
        deadline = deadline_;
        strict = strict_;
        initialized = true;

        if (msg.value != 0) emit Seeded(msg.sender, msg.value);
    }

    /// @dev Must run under a 2,300-gas `transfer` stipend, so it does nothing but the guards and the
    /// log. The `self` compare is how "the implementation rejects ETH" holds when clones share its code.
    receive() external payable {
        if (address(this) == self || token != address(0)) revert Unauthorized();
        emit Seeded(msg.sender, msg.value);
    }

    /// @notice List new recipients. One balance read per batch, so the shortfall named is the batch's.
    function add(address[] calldata to, uint256[] calldata amount) external onlyOwner notFrozen {
        _live();
        if (to.length != amount.length) revert BadEntry();

        uint256 sum;
        for (uint256 i; i < to.length; ++i) {
            address row = to[i];
            uint128 a = _amount(amount[i]);
            if (row == address(0)) revert BadEntry();
            // A revoked row is still listed; `set` is the path that re-opens it.
            if (_index[row] != 0) revert AlreadyListed();

            _listed.push(row);
            _index[row] = _listed.length;
            _accounts[row].allocated = a;
            sum += a;
            emit Added(row, a);
        }

        _solvent(unclaimed + sum);
    }

    /// @notice Overwrite each row's allocation, and re-open a row that was revoked. One balance read
    /// per batch, so the shortfall named is the batch's.
    /// @dev An address named twice is set twice, and the later amount stands.
    function set(address[] calldata to, uint256[] calldata amount) external onlyOwner notFrozen {
        _live();
        if (to.length != amount.length) revert BadEntry();

        uint256 next = unclaimed;
        for (uint256 i; i < to.length; ++i) {
            address row = to[i];
            uint128 a = _amount(amount[i]);
            if (_index[row] == 0) revert NotListed();

            Account storage acc = _accounts[row];
            uint128 claimed = acc.claimed;
            // Decision 1: claimed is final.
            if (a < claimed) revert BadEntry();

            next = next - (acc.allocated - claimed) + (a - claimed);
            acc.allocated = a;
            if (acc.revokedAt != 0) acc.revokedAt = 0;
            emit Set(row, a);
        }

        _solvent(next);
    }

    /// @notice Take back what is unclaimed on each row. The claimed amount is never touched.
    function revoke(address[] calldata to) external onlyOwner notFrozen {
        uint128 sum; // Each due is part of `unclaimed`, so the sum fits its width.
        for (uint256 i; i < to.length; ++i) {
            address row = to[i];
            if (_index[row] == 0) revert NotListed();

            Account storage acc = _accounts[row];
            uint128 due = acc.allocated - acc.claimed;
            // A claimed-out or already revoked row: nothing is unclaimed for this address.
            if (due == 0) revert NothingToClaim();

            acc.allocated = acc.claimed;
            // Only revocation writes this slot, and a wrapped 2106 timestamp is still a marker.
            // `forge lint` does not flag this cast: it special-cases the `block.timestamp` idiom.
            acc.revokedAt = uint32(block.timestamp);
            sum += due;
            emit Revoked(row, due);
        }

        unclaimed -= sum;
    }

    /// @notice Claim your own entry. No value, no approval, no arguments.
    function claim() external nonReentrant {
        _claim(msg.sender);
    }

    /// @notice Claim a listed address's entry on its behalf, owner only. It is still paid to `to`.
    /// @dev The recourse for a recipient who asks the owner to push their entry; nobody else may
    /// decide when a recipient is paid (decision 9, amended).
    function claimFor(address to) external onlyOwner nonReentrant {
        _claim(to);
    }

    /// @notice Add to a row with the funds attached. The one additive path (decision 23).
    /// @dev Signature fixed by decision 25. The owner is not an operator by holding the drop;
    /// `setOperator(owner, true)` makes it one.
    function credit(address to, uint256 amount) external payable nonReentrant {
        if (!isOperator[msg.sender]) revert NotOperator();
        // Second, so a frozen drop refuses the funds rather than stranding them (decision 4).
        if (frozen) revert TableFrozen();
        // Third (decision 4's order, extended): a frozen-and-expired strict drop reports the
        // condition the owner chose, and the one with no remedy.
        _live();

        uint128 a = _amount(amount);
        if (to == address(0)) revert BadEntry();

        address asset = token;
        if (asset == address(0)) {
            if (msg.value < amount) revert Underfunded(amount - msg.value);
            if (msg.value > amount) revert BadEntry();
        } else {
            if (msg.value != 0) revert BadEntry();
            // Decision 22: a contract operator approves the drop once at setup.
            // A token with no code has no balance to read, and moves nothing (F5).
            if (asset.code.length == 0) revert Underfunded(amount);
            uint256 before = _balance();
            if (!_pull(asset, amount)) revert Underfunded(amount);
            // Measure this call's delivery: a fee token delivers less than `amount`, and a check of
            // the whole balance alone would let the drop's surplus make up the difference (F1).
            uint256 got = _balance();
            got = got < before ? 0 : got - before;
            if (got < amount) revert Underfunded(amount - got);
        }

        // A drop swept past its deadline already owes more than it holds, and a credit into it
        // would pay older rows first (F2).
        _solvent(uint256(unclaimed) + a);

        if (_index[to] == 0) {
            _listed.push(to);
            _index[to] = _listed.length;
        }

        Account storage acc = _accounts[to];
        acc.allocated += a;
        if (acc.revokedAt != 0) acc.revokedAt = 0;

        emit Credited(msg.sender, to, a);
    }

    /// @notice Operators are owner-set and revocable. `freeze` cuts them off through `credit`'s
    /// guard, not by clearing this map.
    function setOperator(address operator, bool allowed) external onlyOwner notFrozen {
        if (operator == address(0)) revert BadEntry();
        isOperator[operator] = allowed;
        emit OperatorSet(operator, allowed);
    }

    /// @notice Renounce edit rights permanently. Irreversible; claims continue (decision 10).
    function freeze() external onlyOwner notFrozen {
        frozen = true;
        emit Frozen();
    }

    /// @notice Take out the surplus, or the whole balance once the deadline has passed.
    /// @dev `unclaimed` is untouched: after the deadline the drop may owe more than it holds, and
    /// `snapshot().balance < unclaimed` is how the page reads "swept". Not gated by `frozen`.
    function sweep(address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert BadEntry();

        uint256 bal = _balance();
        uint256 owed = unclaimed;
        uint256 cap = bal > owed ? bal - owed : 0;

        uint32 by = deadline;
        // The deadline is a wall-clock promise, so the comparison is the point of it.
        // forge-lint: disable-next-line(block-timestamp)
        if (by != 0 && block.timestamp > by) cap = bal;

        if (amount > cap) revert Underfunded(amount - cap);
        if (!_push(to, amount)) revert PayFailed();
        emit Swept(to, amount);
    }

    /// @notice Start a transfer of ownership, or renounce it in one step with `address(0)`.
    /// @dev Passing the current owner clears a pending transfer. Not gated by `frozen`.
    function transferOwnership(address to) external onlyOwner {
        address from = owner;
        if (to == address(0)) {
            emit OwnershipTransferred(from, address(0));
            owner = address(0);
            pendingOwner = address(0);
            return;
        }
        pendingOwner = to == from ? address(0) : to;
        emit OwnershipTransferStarted(from, to);
    }

    /// @notice Complete a transfer of ownership. Only the pending owner can.
    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert Unauthorized();
        address from = owner;
        emit OwnershipTransferred(from, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    /// @notice The whole drop and one page of the table, in listing order.
    /// @dev `offset` past the end or `limit == 0` is an empty page, never a revert.
    function snapshot(uint256 offset, uint256 limit) external view returns (Snapshot memory s) {
        s.token = token;
        s.owner = owner;
        s.name = name;
        s.deadline = deadline;
        s.frozen = frozen;
        s.strict = strict;
        s.balance = _balance();
        s.unclaimed = unclaimed;
        s.claimed = totalClaimed;

        uint256 count = _listed.length;
        s.count = count;

        // Computed as a remainder so no `offset + limit` can overflow.
        uint256 available = offset < count ? count - offset : 0;
        uint256 n = limit < available ? limit : available;

        s.page = new Entry[](n);
        for (uint256 i; i < n; ++i) {
            address row = _listed[offset + i];
            Account storage acc = _accounts[row];
            s.page[i] = Entry(row, acc.allocated, acc.claimed, acc.revokedAt);
        }
    }

    /// @notice One row. An unlisted address reads as zeros with `to` filled.
    function allocationOf(address to) external view returns (Entry memory) {
        Account storage acc = _accounts[to];
        return Entry(to, acc.allocated, acc.claimed, acc.revokedAt);
    }

    /// @dev State first, then pay, so a failed push unwinds the row and it stays claimable
    /// (decision 21). After a post-deadline `sweep` emptied the balance this reverts `PayFailed`
    /// with no extra balance read; a re-seed makes it claimable again.
    function _claim(address to) private {
        _live();
        Account storage acc = _accounts[to];
        // Double claim, revoked, or not listed — one error; `allocationOf` tells the three apart.
        uint128 due = acc.allocated - acc.claimed;
        if (due == 0) revert NothingToClaim();

        acc.claimed = acc.allocated;
        unclaimed -= due;
        // Saturates; see `totalClaimed`. A sum below the old total is the wrap.
        unchecked {
            uint128 t = totalClaimed + due;
            totalClaimed = t < totalClaimed ? type(uint128).max : t;
        }

        if (!_push(to, due)) revert PayFailed();
        emit Claimed(to, due);
    }

    /// @dev The strict deadline. The comparison is `sweep`'s, so the block in which `sweep` first
    /// reaches the whole balance is the first block a strict drop refuses in. `strict` implies a
    /// non-zero deadline (`init`), so no zero check is needed here.
    function _live() private view {
        // forge-lint: disable-next-line(block-timestamp)
        if (strict && block.timestamp > deadline) revert Expired();
    }

    /// @dev The one place a `uint256` amount off the ABI becomes the stored `uint128`.
    function _amount(uint256 x) private pure returns (uint128) {
        if (x <= 0 || x > type(uint128).max || x > type(uint128).max) revert BadEntry();
        // Casting to `uint128` is safe because the line above refused anything wider.
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint128(x);
    }

    /// @dev Writes `unclaimed` and then refuses the whole call if the drop cannot cover it, or if it
    /// no longer fits the `uint128` it shares a slot with `totalClaimed` in.
    function _solvent(uint256 next) private {
        if (next > type(uint128).max) revert BadEntry();
        // Casting to `uint128` is safe because the line above refused anything wider.
        // forge-lint: disable-next-line(unsafe-typecast)
        unclaimed = uint128(next);
        uint256 bal = _balance();
        if (bal < next) revert Underfunded(next - bal);
    }

    /// @dev A token with no code returns nothing here, which does not decode — so it fails.
    function _balance() private view returns (uint256) {
        address asset = token;
        if (asset == address(0)) return address(this).balance;

        (bool ok, bytes memory data) = asset.staticcall(abi.encodeWithSelector(BALANCE_OF, address(this)));
        if (!ok) _bubble(data);
        return abi.decode(data, (uint256));
    }

    /// @dev ETH forwards all remaining gas and is never capped here (decision 21: M03 measures it
    /// against real wallet bytecode before anything is capped). A no-return token (mainnet USDT)
    /// counts as success when it has code (`_moved`); anything else must answer with a word equal to 1, decoded as a `uint256`
    /// so hostile return data cannot revert here.
    function _push(address to, uint256 amount) private returns (bool) {
        address asset = token;
        if (asset == address(0)) {
            (bool sent,) = to.call{value: amount}("");
            return sent;
        }
        (bool ok, bytes memory data) = asset.call(abi.encodeWithSelector(TRANSFER, to, amount));
        return _moved(ok, data, asset);
    }

    /// @dev The same return convention over `transferFrom`, against the operator's allowance.
    function _pull(address asset, uint256 amount) private returns (bool) {
        (bool ok, bytes memory data) =
            asset.call(abi.encodeWithSelector(TRANSFER_FROM, msg.sender, address(this), amount));
        return _moved(ok, data, asset);
    }

    /// @dev An empty answer is success only from a token that has code: a call to an address with
    /// none also answers `(true, "")`, and would book a transfer that never happened.
    function _moved(bool ok, bytes memory data, address asset) private view returns (bool) {
        if (!ok) return false;
        if (data.length == 0) return asset.code.length != 0;
        return data.length >= 32 && abi.decode(data, (uint256)) == 1;
    }

    function _bubble(bytes memory data) private pure {
        assembly ("memory-safe") {
            revert(add(data, 0x20), mload(data))
        }
    }

    /// @notice The version of this contract's code (decision 31). The same on the implementation
    /// and on every clone, since a clone runs the implementation's code.
    /// @dev A page that serves more than one factory version asks the drop rather than keeping a
    /// table of factory addresses. A function and not a constant, to share `App.version()`'s name.
    function version() external pure returns (string memory) {
        return "v1.0";
    }
}

/// @title DropFactory
/// @notice Creates drops. Every drop is a PUSH0 minimal proxy of one implementation, placed with
/// CREATE2 under a salt whose top 20 bytes are the sender's address, so the same creator reaches the
/// same drop address on every chain.
/// @dev No `receive` and no `fallback`, so ETH sent to the factory itself reverts; the implementation
/// rejects it too. Clones are PUSH0 minimal proxies placed with CREATE2, so the same factory reaches
/// the same drop address on every chain.
contract DropFactory {
    event Created(address indexed drop, address indexed owner, address indexed token);

    error DeploymentFailed();
    error SaltDoesNotStartWith();

    /// @dev Deployed here, so `Drop.factory` is this contract on every clone it creates.
    address public immutable implementation = address(new Drop{salt: bytes32(0)}());

    /// @notice Deploy and initialise a drop at `predict(salt)`, seeding it with the ETH sent.
    /// @param salt Its top 20 bytes must equal `msg.sender`. The seed rides `init`, not the CREATE2,
    /// so one `create{value}` leaves `Seeded` on the drop and `Created` here — two logs, no silent
    /// deposit.
    /// @dev Three properties the dapp has to know about this address:
    /// 1. It depends on this factory and `salt` only — not on the name, token, owner, deadline or
    ///    `strict`. So
    ///    the sender fixes the address; the owner does not enter it. One creator EOA calls `create`
    ///    with the same salt on every chain and passes the real owner (decision 11's operating rule;
    ///    decision 13 for DNZN's drop, whose owner is the Ops multisig). Because the token is not in
    ///    the address either, a pre-funded address is funded before anyone knows its asset: a token
    ///    transfer to `predict(salt)` followed by an ETH `create` strands the tokens. M02's create
    ///    flow shows the predicted address only after the asset is chosen.
    /// 2. A second `create` with a used salt burns the whole gas limit before `DeploymentFailed`: a
    ///    CREATE2 collision consumes every unit forwarded to it. Read `predict(salt)` with
    ///    `eth_getCode` first and refuse a non-empty answer, as `Seed.s.sol` does.
    /// 3. Same-address-everywhere is this factory's address, not a clone's claim on its own. The
    ///    factory is placed by CREATE2 through the keyless proxy at `0x4e59b448…0B4956C`
    ///    (`scripts/forge/Deploy.s.sol`, decision 12), so its address follows that proxy,
    ///    `FACTORY_SALT` and this contract's bytes — never a deployer's nonce. The byte-identical
    ///    deploy on public chains, with its real salt, is M03's runbook and M05's door.
    function create(string calldata name_, address token_, address owner_, uint32 deadline_, bool strict_, bytes32 salt)
        external
        payable
        returns (address drop)
    {
        address impl = implementation;
        // First, so a sender who does not own the salt pays a revert rather than a collision.
        // Open salts are refused too: the prefix must be an address, and `address(0)` cannot send.
        uint256 prefix = uint256(salt) >> 96;
        if (prefix != uint256(uint160(msg.sender))) revert SaltDoesNotStartWith();

        // The PUSH0 minimal-proxy init code, byte for byte as solady's `LibClone.initCode_PUSH0`
        // writes it. The two `mstore`s at 0x24 overlap the free memory pointer and restore it.
        // Zero value on the CREATE2: the seed goes through `init` below, which logs it.
        assembly ("memory-safe") {
            mstore(0x24, 0x5af43d5f5f3e6029573d5ffd5b3d5ff3)
            mstore(0x14, impl)
            mstore(0x00, 0x602d5f8160095f39f35f5f365f5f37365f73)
            drop := create2(0, 0x0e, 0x36, salt)
            if iszero(drop) {
                mstore(0x00, 0x30116425) // DeploymentFailed()
                revert(0x1c, 0x04)
            }
            mstore(0x24, 0)
        }
        // `init`'s own refusals come out of `create` unchanged: `BadEntry` for `owner_ == 0` and for
        // value into a token drop. In either case nothing is created — the CREATE2 is inside the
        // reverted frame, so `predict(salt)` has no code afterwards.
        Drop(payable(drop)).init{value: msg.value}(token_, owner_, name_, deadline_, strict_);
        emit Created(drop, owner_, token_);
    }

    /// @notice The address `create(..., salt)` would reach.
    /// @dev No prefix check: the dapp predicts before it knows who will send, and `Seed.s.sol`
    /// predicts to read code before creating.
    function predict(bytes32 salt) external view returns (address) {
        address impl = implementation;
        bytes32 initCodeHash;
        assembly ("memory-safe") {
            mstore(0x24, 0x5af43d5f5f3e6029573d5ffd5b3d5ff3)
            mstore(0x14, impl)
            mstore(0x00, 0x602d5f8160095f39f35f5f365f5f37365f73)
            initCodeHash := keccak256(0x0e, 0x36)
            mstore(0x24, 0)
        }
        return address(uint160(uint256(keccak256(abi.encodePacked(hex"ff", address(this), salt, initCodeHash)))));
    }

    /// @notice The version of this factory, and of the `Drop` it deploys (decision 31).
    function version() external pure returns (string memory) {
        return "v1.0";
    }
}
