// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReserveData} from "../../src/adapters/AaveV3Adapter.sol";

contract MockUSD is ERC20 {
    constructor() ERC20("Mock USD", "mUSD") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 a) external {
        _mint(to, a);
    }
}

/// aToken stand-in: holds the market's cash; balances are 1:1 with what can be withdrawn.
contract MockAToken is ERC20 {
    address public immutable UNDERLYING_ASSET_ADDRESS;
    address public immutable POOL;

    constructor(address underlying, address pool) ERC20("Mock aToken", "maUSD") {
        UNDERLYING_ASSET_ADDRESS = underlying;
        POOL = pool;
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mintTo(address to, uint256 a) external {
        require(msg.sender == POOL);
        _mint(to, a);
    }

    function burnFrom(address from, uint256 a) external {
        require(msg.sender == POOL);
        _burn(from, a);
    }

    function send(address to, uint256 a) external {
        require(msg.sender == POOL);
        IERC20(UNDERLYING_ASSET_ADDRESS).transfer(to, a);
    }
}

/// Aave v3 Pool stand-in with interest and borrowing (which takes cash out of the market).
contract MockAavePool {
    MockUSD public immutable usd;
    MockAToken public immutable aToken;

    uint256 public supplyCap; // whole tokens; 0 = none
    uint128 public rate = 4e25; // 4% APR in ray

    constructor(MockUSD usd_) {
        usd = usd_;
        aToken = new MockAToken(address(usd_), address(this));
    }

    function setSupplyCap(uint256 cap) external {
        supplyCap = cap;
    }

    function getReserveData(address) external view returns (ReserveData memory r) {
        r.configuration = supplyCap << 116;
        r.currentLiquidityRate = rate;
        r.aTokenAddress = address(aToken);
    }

    function getReserveNormalizedIncome(address) external pure returns (uint256) {
        return 1e27;
    }

    function supply(address asset, uint256 amount, address onBehalfOf, uint16) external {
        require(asset == address(usd));
        require(supplyCap == 0 || aToken.totalSupply() + amount <= supplyCap * 1e6, "SupplyCapExceeded");
        usd.transferFrom(msg.sender, address(aToken), amount);
        aToken.mintTo(onBehalfOf, amount);
    }

    function withdraw(address asset, uint256 amount, address to) external returns (uint256) {
        require(asset == address(usd));
        aToken.burnFrom(msg.sender, amount);
        aToken.send(to, amount);
        return amount;
    }

    /// Interest: the holder's aToken balance and the market's cash both grow.
    function accrue(address holder, uint256 amount) external {
        usd.mint(address(aToken), amount);
        aToken.mintTo(holder, amount);
    }

    /// A loss (bad debt written off against the holder).
    function lose(address holder, uint256 amount) external {
        aToken.burnFrom(holder, amount);
        aToken.send(address(0xdead), amount);
    }

    /// Someone borrows: cash leaves the market.
    function borrow(uint256 amount) external {
        aToken.send(address(0xb0b), amount);
    }

    function repay(uint256 amount) external {
        usd.mint(address(aToken), amount);
    }
}
