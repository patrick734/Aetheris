// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IStrategyAdapter} from "../IStrategyAdapter.sol";

/// Aave v3.2+ `getReserveData` layout (ReserveDataLegacy).
struct ReserveData {
    uint256 configuration;
    uint128 liquidityIndex;
    uint128 currentLiquidityRate;
    uint128 variableBorrowIndex;
    uint128 currentVariableBorrowRate;
    uint128 currentStableBorrowRate;
    uint40 lastUpdateTimestamp;
    uint16 id;
    address aTokenAddress;
    address stableDebtTokenAddress;
    address variableDebtTokenAddress;
    address interestRateStrategyAddress;
    uint128 accruedToTreasury;
    uint128 unbacked;
    uint128 isolationModeTotalDebt;
}

interface IAavePool {
    function getReserveData(address asset) external view returns (ReserveData memory);
    function getReserveNormalizedIncome(address asset) external view returns (uint256);
    function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode) external;
    function withdraw(address asset, uint256 amount, address to) external returns (uint256);
}

interface IAToken is IERC20 {
    function UNDERLYING_ASSET_ADDRESS() external view returns (address);
    function POOL() external view returns (address);
}

/// @notice Lends the vault's asset on an Aave v3 market, such as Tydro on Ink. Supply only: it never borrows.
contract AaveV3Adapter is IStrategyAdapter {
    using SafeERC20 for IERC20;

    string public name;
    address public immutable vault;
    address public immutable asset;
    IAavePool public immutable pool;
    IAToken public immutable aToken;

    error OnlyVault();
    error WrongMarket();

    constructor(address vault_, IAavePool pool_, IAToken aToken_, string memory name_) {
        address underlying = aToken_.UNDERLYING_ASSET_ADDRESS();
        if (aToken_.POOL() != address(pool_) || IERC4626(vault_).asset() != underlying) revert WrongMarket();
        vault = vault_;
        asset = underlying;
        pool = pool_;
        aToken = aToken_;
        name = name_;
        IERC20(underlying).forceApprove(address(pool_), type(uint256).max);
    }

    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

    function totalAssets() public view returns (uint256) {
        return aToken.balanceOf(address(this)) + IERC20(asset).balanceOf(address(this));
    }

    /// Lent funds can only come back as far as the market has unborrowed cash.
    function available() external view returns (uint256) {
        uint256 lent = aToken.balanceOf(address(this));
        uint256 cash = IERC20(asset).balanceOf(address(aToken));
        return IERC20(asset).balanceOf(address(this)) + (lent < cash ? lent : cash);
    }

    /// Room left under the market's supply cap, in the asset's units (Aave: bits 116-151 of the configuration, whole tokens).
    function capacity() external view returns (uint256) {
        ReserveData memory r = pool.getReserveData(asset);
        uint256 cap = (r.configuration >> 116) & ((1 << 36) - 1);
        if (cap == 0) return type(uint256).max;
        uint256 limit = cap * 10 ** IERC20Metadata(asset).decimals();
        uint256 used = aToken.totalSupply() + uint256(r.accruedToTreasury) * pool.getReserveNormalizedIncome(asset) / 1e27;
        return limit > used ? limit - used : 0;
    }

    /// The market's current supply rate (APR), in ray (1e27 = 100%).
    function supplyRate() external view returns (uint256) {
        return pool.getReserveData(asset).currentLiquidityRate;
    }

    function deposit(uint256) external onlyVault {
        uint256 bal = IERC20(asset).balanceOf(address(this));
        if (bal > 0) pool.supply(asset, bal, address(this), 0);
    }

    function withdraw(uint256 assets) external onlyVault returns (uint256 sent) {
        uint256 idle = IERC20(asset).balanceOf(address(this));
        if (idle < assets) {
            uint256 need = assets - idle;
            uint256 lent = aToken.balanceOf(address(this));
            if (need > lent) need = lent;
            if (need > 0) pool.withdraw(asset, need, address(this));
        }
        idle = IERC20(asset).balanceOf(address(this));
        sent = assets < idle ? assets : idle;
        if (sent > 0) IERC20(asset).safeTransfer(vault, sent);
    }
}
