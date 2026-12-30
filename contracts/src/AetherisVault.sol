// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IStrategyAdapter} from "./IStrategyAdapter.sol";

/// @title Aetheris vault
/// @notice Deposit the asset once and receive vault shares (ERC-4626). An agent wallet, driven by Aetheris's
/// strategy engine, moves the vault's money between its idle balance and a short list of approved strategies.
///
/// What bounds the agent:
///  - it can only move money between this vault and approved strategy adapters, which only ever send it back here;
///  - a new strategy waits `strategyDelay` after being proposed before it can receive money, so depositors see it
///    coming and can leave first;
///  - each strategy has a cap (share of the vault), each allocation a size limit and a minimum gap since the last one,
///    and a share of the vault always stays idle for withdrawals;
///  - every move is stored on-chain with the agent's reason, readable by anyone.
/// The guardian can pause deposits and the agent and pull money back from strategies. Withdrawals never pause.
/// Points accrue to every share holder: 1e18 shares held for one second = 1e18 points.
contract AetherisVault is ERC4626, AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    bytes32 public constant AGENT_ROLE = keccak256("AGENT_ROLE");
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");

    uint256 public constant MAX_FEE_BPS = 2000; // 20% of gains, above the high-water mark
    uint256 public constant MAX_REASON = 280;
    uint256 private constant PRICE_SCALE = 1e30; // sharePrice() is 1e18 when 1 share (1e18) is worth 1 asset unit (1e6)
    uint8 private constant OFFSET = 12; // 6-decimal asset, 18-decimal shares; also blunts share-price inflation

    enum Action {
        Allocate,
        Deallocate,
        Emergency
    }

    struct Strategy {
        IStrategyAdapter adapter;
        uint16 maxBps; // most of the vault this strategy may hold after an allocation
        bool active; // false: can't receive money (it can still be pulled from)
    }

    struct Pending {
        IStrategyAdapter adapter;
        uint16 maxBps;
        uint64 readyAt;
        bool done;
    }

    struct Decision {
        uint64 time;
        Action action;
        uint8 strategy;
        address by;
        uint128 amount;
        uint128 totalAssetsAfter;
        uint128 sharePriceAfter;
        string reason;
    }

    uint256 public immutable strategyDelay;

    Strategy[] private _strategies;
    Pending[] private _pending;
    Decision[] private _decisions;

    uint256 public depositCap; // most the vault may hold; deposits stop there
    uint16 public maxMoveBps; // largest single allocation, as a share of the vault
    uint16 public minIdleBps; // share of the vault that stays idle after an allocation
    uint32 public minInterval; // seconds between allocations
    uint64 public lastAllocation;
    bool public paused;

    uint16 public performanceFeeBps;
    address public feeRecipient;
    uint256 public highWaterMark; // share price the fee was last charged at

    mapping(address => uint256) private _points;
    mapping(address => uint64) private _pointsAt;
    uint256 private _totalPoints;
    uint64 private _totalPointsAt;

    event StrategyProposed(uint256 indexed pendingId, address adapter, uint16 maxBps, uint64 readyAt);
    event StrategyAdded(uint256 indexed strategyId, address adapter, uint16 maxBps);
    event StrategyUpdated(uint256 indexed strategyId, uint16 maxBps, bool active);
    event LimitsSet(uint256 depositCap, uint16 maxMoveBps, uint16 minIdleBps, uint32 minInterval);
    event FeeSet(uint16 performanceFeeBps, address feeRecipient);
    event FeeTaken(uint256 gainAssets, uint256 feeShares, uint256 sharePrice);
    event PausedSet(bool paused, address by);
    event DecisionLogged(
        uint256 indexed index, Action action, uint256 indexed strategy, address by, uint256 amount, uint256 totalAssetsAfter, string reason
    );

    error IsPaused();
    error BadStrategy();
    error NotReady();
    error TooLarge();
    error TooSoon();
    error OverStrategyCap();
    error BelowIdleBuffer();
    error BadValue();
    error ReasonTooLong();
    error Illiquid();
    error StrategyNotEmpty();

    struct Limits {
        uint256 depositCap;
        uint16 maxMoveBps;
        uint16 minIdleBps;
        uint32 minInterval;
    }

    constructor(
        IERC20 asset_,
        string memory name_,
        string memory symbol_,
        address admin,
        address agent,
        address guardian,
        uint256 strategyDelay_,
        Limits memory limits
    ) ERC20(name_, symbol_) ERC4626(asset_) {
        if (admin == address(0) || strategyDelay_ < 1 days || strategyDelay_ > 30 days) revert BadValue();
        strategyDelay = strategyDelay_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        if (agent != address(0)) _grantRole(AGENT_ROLE, agent);
        if (guardian != address(0)) _grantRole(GUARDIAN_ROLE, guardian);
        _setLimits(limits);
        highWaterMark = sharePrice();
    }

    // ------------------------------------------------------------------ views

    function _decimalsOffset() internal pure override returns (uint8) {
        return OFFSET;
    }

    function idle() public view returns (uint256) {
        return IERC20(asset()).balanceOf(address(this));
    }

    function totalAssets() public view override returns (uint256 t) {
        t = idle();
        for (uint256 i; i < _strategies.length; i++) {
            t += _strategies[i].adapter.totalAssets();
        }
    }

    /// What could be paid out right now: idle money plus what the strategies can return.
    function liquidity() public view returns (uint256 l) {
        l = idle();
        for (uint256 i; i < _strategies.length; i++) {
            l += _strategies[i].adapter.available();
        }
    }

    /// Asset value of 1e18 shares, scaled so that 1e18 means 1.000000 asset.
    function sharePrice() public view returns (uint256) {
        return (totalAssets() + 1).mulDiv(PRICE_SCALE, totalSupply() + 10 ** OFFSET);
    }

    function strategyCount() external view returns (uint256) {
        return _strategies.length;
    }

    function strategy(uint256 id)
        external
        view
        returns (address adapter, string memory name_, uint16 maxBps, bool active, uint256 assets, uint256 available_, uint256 capacity_)
    {
        Strategy storage s = _strategies[id];
        IStrategyAdapter a = s.adapter;
        return (address(a), a.name(), s.maxBps, s.active, a.totalAssets(), a.available(), a.capacity());
    }

    function pendingCount() external view returns (uint256) {
        return _pending.length;
    }

    function pending(uint256 id) external view returns (Pending memory) {
        return _pending[id];
    }

    function decisionCount() external view returns (uint256) {
        return _decisions.length;
    }

    function decision(uint256 index) external view returns (Decision memory) {
        return _decisions[index];
    }

    function pointsOf(address account) public view returns (uint256) {
        return _points[account] + balanceOf(account) * (block.timestamp - _pointsAt[account]);
    }

    function totalPoints() public view returns (uint256) {
        return _totalPoints + totalSupply() * (block.timestamp - _totalPointsAt);
    }

    // ------------------------------------------------------------------ ERC-4626 limits

    function maxDeposit(address) public view override returns (uint256) {
        if (paused) return 0;
        uint256 cap = depositCap;
        if (cap == type(uint256).max) return cap;
        uint256 t = totalAssets();
        return t >= cap ? 0 : cap - t;
    }

    function maxMint(address receiver) public view override returns (uint256) {
        uint256 d = maxDeposit(receiver);
        return d == type(uint256).max ? d : _convertToShares(d, Math.Rounding.Floor);
    }

    function maxWithdraw(address owner) public view override returns (uint256) {
        uint256 own = _convertToAssets(balanceOf(owner), Math.Rounding.Floor);
        uint256 l = liquidity();
        return own < l ? own : l;
    }

    function maxRedeem(address owner) public view override returns (uint256) {
        uint256 own = balanceOf(owner);
        uint256 l = _convertToShares(liquidity(), Math.Rounding.Floor);
        return own < l ? own : l;
    }

    // Each entry point charges any fee owed first, so no one buys in or out at a price the fee hasn't touched.

    function deposit(uint256 assets, address receiver) public override nonReentrant returns (uint256) {
        _takeFee();
        return super.deposit(assets, receiver);
    }

    function mint(uint256 shares, address receiver) public override nonReentrant returns (uint256) {
        _takeFee();
        return super.mint(shares, receiver);
    }

    function withdraw(uint256 assets, address receiver, address owner) public override nonReentrant returns (uint256) {
        _takeFee();
        return super.withdraw(assets, receiver, owner);
    }

    function redeem(uint256 shares, address receiver, address owner) public override nonReentrant returns (uint256) {
        _takeFee();
        return super.redeem(shares, receiver, owner);
    }

    /// Pays out from idle money first, then pulls the rest from strategies in order.
    function _withdraw(address caller, address receiver, address owner, uint256 assets, uint256 shares) internal override {
        uint256 have = idle();
        for (uint256 i; have < assets && i < _strategies.length; i++) {
            IStrategyAdapter a = _strategies[i].adapter;
            uint256 can = a.available();
            uint256 need = assets - have;
            if (can == 0) continue;
            have += a.withdraw(need < can ? need : can);
        }
        if (have < assets) revert Illiquid();
        super._withdraw(caller, receiver, owner, assets, shares);
    }

    // ------------------------------------------------------------------ agent

    /// Moves `assets` of idle money into strategy `id`.
    function allocate(uint256 id, uint256 assets, string calldata reason) external onlyRole(AGENT_ROLE) nonReentrant {
        if (paused) revert IsPaused();
        if (id >= _strategies.length || !_strategies[id].active) revert BadStrategy();
        _takeFee();
        uint256 before = totalAssets();
        if (assets == 0 || assets > before * maxMoveBps / 10_000) revert TooLarge();
        if (block.timestamp < uint256(lastAllocation) + minInterval) revert TooSoon();
        lastAllocation = uint64(block.timestamp);

        IStrategyAdapter a = _strategies[id].adapter;
        IERC20(asset()).safeTransfer(address(a), assets);
        a.deposit(assets);

        uint256 t = totalAssets();
        if (a.totalAssets() > t * _strategies[id].maxBps / 10_000) revert OverStrategyCap();
        if (idle() < t * minIdleBps / 10_000) revert BelowIdleBuffer();
        _log(Action.Allocate, id, assets, reason);
    }

    /// Brings up to `assets` back from strategy `id` to idle. Always allowed while not paused: it only lowers risk.
    function deallocate(uint256 id, uint256 assets, string calldata reason) external onlyRole(AGENT_ROLE) nonReentrant {
        if (paused) revert IsPaused();
        if (id >= _strategies.length) revert BadStrategy();
        _takeFee();
        uint256 sent = _strategies[id].adapter.withdraw(assets);
        _log(Action.Deallocate, id, sent, reason);
    }

    // ------------------------------------------------------------------ guardian

    function setPaused(bool p) external {
        // the guardian can pause; only the admin can unpause
        if (p ? !(hasRole(GUARDIAN_ROLE, msg.sender) || hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) : !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert AccessControlUnauthorizedAccount(msg.sender, p ? GUARDIAN_ROLE : DEFAULT_ADMIN_ROLE);
        }
        paused = p;
        emit PausedSet(p, msg.sender);
    }

    /// Pulls money back from a strategy to idle, paused or not.
    function emergencyWithdraw(uint256 id, uint256 assets, string calldata reason) external nonReentrant {
        if (!(hasRole(GUARDIAN_ROLE, msg.sender) || hasRole(DEFAULT_ADMIN_ROLE, msg.sender))) {
            revert AccessControlUnauthorizedAccount(msg.sender, GUARDIAN_ROLE);
        }
        if (id >= _strategies.length) revert BadStrategy();
        uint256 sent = _strategies[id].adapter.withdraw(assets);
        _log(Action.Emergency, id, sent, reason);
    }

    // ------------------------------------------------------------------ admin

    /// Starts the public wait before a new strategy can receive money.
    function proposeStrategy(IStrategyAdapter adapter, uint16 maxBps) external onlyRole(DEFAULT_ADMIN_ROLE) returns (uint256 pid) {
        if (adapter.vault() != address(this) || adapter.asset() != asset() || maxBps == 0 || maxBps > 10_000) revert BadStrategy();
        for (uint256 i; i < _strategies.length; i++) {
            if (_strategies[i].adapter == adapter) revert BadStrategy();
        }
        if (_strategies.length >= type(uint8).max) revert BadStrategy();
        pid = _pending.length;
        uint64 readyAt = uint64(block.timestamp + strategyDelay);
        _pending.push(Pending(adapter, maxBps, readyAt, false));
        emit StrategyProposed(pid, address(adapter), maxBps, readyAt);
    }

    function addStrategy(uint256 pid) external onlyRole(DEFAULT_ADMIN_ROLE) returns (uint256 id) {
        Pending storage p = _pending[pid];
        if (p.done) revert BadStrategy();
        if (block.timestamp < p.readyAt) revert NotReady();
        p.done = true;
        id = _strategies.length;
        _strategies.push(Strategy(p.adapter, p.maxBps, true));
        emit StrategyAdded(id, address(p.adapter), p.maxBps);
    }

    function cancelPending(uint256 pid) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pending[pid].done = true;
    }

    /// Lowering a cap or switching a strategy off is immediate; a strategy can't be raised above its proposed cap.
    function updateStrategy(uint256 id, uint16 maxBps, bool active) external onlyRole(DEFAULT_ADMIN_ROLE) {
        Strategy storage s = _strategies[id];
        if (maxBps > s.maxBps) revert BadValue();
        s.maxBps = maxBps;
        s.active = active;
        emit StrategyUpdated(id, maxBps, active);
    }

    /// Drops the last strategy once it holds nothing.
    function removeLastStrategy() external onlyRole(DEFAULT_ADMIN_ROLE) {
        uint256 n = _strategies.length;
        if (n == 0) revert BadStrategy();
        if (_strategies[n - 1].adapter.totalAssets() > 0) revert StrategyNotEmpty();
        _strategies.pop();
    }

    function setLimits(Limits calldata limits) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setLimits(limits);
    }

    function setFee(uint16 bps, address recipient) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (bps > MAX_FEE_BPS || (bps > 0 && recipient == address(0))) revert BadValue();
        _takeFee();
        performanceFeeBps = bps;
        feeRecipient = recipient;
        emit FeeSet(bps, recipient);
    }

    /// Anyone can charge a fee that is owed.
    function takeFee() external nonReentrant {
        _takeFee();
    }

    // ------------------------------------------------------------------ internals

    function _setLimits(Limits memory l) internal {
        if (l.maxMoveBps > 10_000 || l.minIdleBps > 10_000 || l.minInterval > 7 days) revert BadValue();
        depositCap = l.depositCap;
        maxMoveBps = l.maxMoveBps;
        minIdleBps = l.minIdleBps;
        minInterval = l.minInterval;
        emit LimitsSet(l.depositCap, l.maxMoveBps, l.minIdleBps, l.minInterval);
    }

    /// Charges the performance fee on any rise of the share price above the high-water mark, by minting shares.
    function _takeFee() internal {
        uint256 p = sharePrice();
        uint256 hwm = highWaterMark;
        if (p <= hwm) return;
        uint256 supply = totalSupply();
        if (performanceFeeBps == 0 || feeRecipient == address(0) || supply == 0) {
            highWaterMark = p;
            return;
        }
        uint256 gain = (p - hwm).mulDiv(supply + 10 ** OFFSET, PRICE_SCALE);
        uint256 feeAssets = gain * performanceFeeBps / 10_000;
        uint256 t = totalAssets() + 1;
        if (feeAssets == 0 || feeAssets >= t) {
            highWaterMark = p;
            return;
        }
        uint256 shares = feeAssets.mulDiv(supply + 10 ** OFFSET, t - feeAssets);
        _mint(feeRecipient, shares);
        highWaterMark = sharePrice();
        emit FeeTaken(gain, shares, highWaterMark);
    }

    function _log(Action action, uint256 id, uint256 amount, string calldata reason) internal {
        if (bytes(reason).length > MAX_REASON) revert ReasonTooLong();
        uint256 t = totalAssets();
        uint256 index = _decisions.length;
        _decisions.push(
            Decision(uint64(block.timestamp), action, uint8(id), msg.sender, uint128(amount), uint128(t), uint128(sharePrice()), reason)
        );
        emit DecisionLogged(index, action, id, msg.sender, amount, t, reason);
    }

    /// Points follow balances: settle both sides before any mint, burn or transfer.
    function _update(address from, address to, uint256 value) internal override {
        uint64 now_ = uint64(block.timestamp);
        _totalPoints = totalPoints();
        _totalPointsAt = now_;
        if (from != address(0)) {
            _points[from] = pointsOf(from);
            _pointsAt[from] = now_;
        }
        if (to != address(0)) {
            _points[to] = pointsOf(to);
            _pointsAt[to] = now_;
        }
        super._update(from, to, value);
    }
}
