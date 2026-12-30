// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AetherisVault} from "../src/AetherisVault.sol";
import {AaveV3Adapter, IAavePool, IAToken} from "../src/adapters/AaveV3Adapter.sol";

interface IACL {
    function grantRole(bytes32 role, address account) external;
    function POOL_ADMIN_ROLE() external view returns (bytes32);
}

interface IConfigurator {
    function setSupplyCap(address asset, uint256 newSupplyCap) external;
}

/// The vault and its lending strategy against the real Tydro market (Aave v3) and USDT0 on an Ink mainnet fork.
///   forge test --match-contract Fork -vv
/// Addresses from Aave's address book (AaveV3InkWhitelabel), checked on-chain.
contract ForkTest is Test {
    IERC20 constant USDT0 = IERC20(0x0200C29006150606B650577BBE7B6248F58470c1);
    address constant TYDRO_POOL = 0x2816cf15F6d2A220E789aA011D5EE4eB6c47FEbA;
    address constant TYDRO_A_USDT0 = 0x99cBF1Ff4527675Ed3301671105C9F7748fb8a04;
    address constant TYDRO_CONFIGURATOR = 0x4f221e5c0B7103f7e3291E10097de6D9e3BfC02d;
    address constant TYDRO_ACL_MANAGER = 0x86E2938daE289763D4e09a7e42c5cCcA62Cf9809;
    address constant TYDRO_ACL_ADMIN = 0x1dF462e2712496373A347f8ad10802a5E95f053D;
    address constant USDT0_SOURCE = 0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32; // Uniswap v4 PoolManager, holds USDT0

    AetherisVault vault;
    AaveV3Adapter lend;
    address admin = makeAddr("admin");
    address agent = makeAddr("agent");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");

    function setUp() public {
        vm.createSelectFork(vm.envOr("FORK_RPC", string("https://rpc-gel.inkonchain.com")));
        vault = new AetherisVault(
            USDT0,
            "Aetheris USDT0 Vault",
            "aerUSDT0",
            admin,
            agent,
            admin,
            2 days,
            AetherisVault.Limits({depositCap: 1_000_000e6, maxMoveBps: 9000, minIdleBps: 1000, minInterval: 1 hours})
        );
        lend = new AaveV3Adapter(address(vault), IAavePool(TYDRO_POOL), IAToken(TYDRO_A_USDT0), "Tydro USDT0 lending");
        vm.startPrank(admin);
        uint256 pid = vault.proposeStrategy(lend, 9000);
        vm.warp(vm.getBlockTimestamp() + 2 days);
        vault.addStrategy(pid);
        vault.setFee(1000, treasury);
        vm.stopPrank();
        vm.prank(USDT0_SOURCE);
        USDT0.transfer(alice, 100_000e6);
        vm.startPrank(alice);
        USDT0.approve(address(vault), 100_000e6);
        vault.deposit(100_000e6, alice);
        vm.stopPrank();
    }

    /// Stand-in for Tydro raising its USDT0 supply cap (only Tydro's admins can, on mainnet).
    function raiseCap(uint256 wholeTokens) internal {
        IACL acl = IACL(TYDRO_ACL_MANAGER);
        bytes32 role = acl.POOL_ADMIN_ROLE();
        vm.prank(TYDRO_ACL_ADMIN);
        acl.grantRole(role, address(this));
        IConfigurator(TYDRO_CONFIGURATOR).setSupplyCap(address(USDT0), wholeTokens);
    }

    function test_fullMarketRefusesAllocation() public {
        emit log_named_decimal_uint("Tydro USDT0 room", lend.capacity() == type(uint256).max ? 0 : lend.capacity(), 6);
        emit log_named_decimal_uint("Tydro USDT0 supply APR %", lend.supplyRate() / 1e7, 18);
        if (lend.capacity() >= 90_000e6) return; // the market has room today; nothing to check
        vm.prank(agent);
        vm.expectRevert(bytes4(keccak256("SupplyCapExceeded()")));
        vault.allocate(0, 90_000e6, "Try to lend.");
        assertEq(vault.idle(), 100_000e6); // the money stays in the vault
    }

    function test_tydroLendingRoundTrip() public {
        if (lend.capacity() < 90_000e6) raiseCap(600_000_000);
        assertGe(lend.capacity(), 90_000e6);

        vm.prank(agent);
        vault.allocate(0, 90_000e6, "Tydro USDT0 supply rate above target; 10% stays idle.");
        assertApproxEqAbs(IERC20(TYDRO_A_USDT0).balanceOf(address(lend)), 90_000e6, 1);
        assertApproxEqAbs(vault.totalAssets(), 100_000e6, 1);

        vm.warp(vm.getBlockTimestamp() + 30 days); // Aave interest accrues with time
        uint256 grown = vault.totalAssets();
        assertGt(grown, 100_000e6, "lending earned nothing");
        emit log_named_decimal_uint("vault after 30 days", grown, 6);

        vault.takeFee();
        uint256 shares = vault.balanceOf(alice);
        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        emit log_named_decimal_uint("alice got back", out, 6);
        emit log_named_decimal_uint("fee shares worth", vault.convertToAssets(vault.balanceOf(treasury)), 6);
        assertGt(out, 100_000e6);
        assertApproxEqAbs(out - 100_000e6, (grown - 100_000e6) * 9 / 10, 3); // 10% performance fee on the gain

        vm.prank(agent);
        vault.deallocate(0, type(uint256).max, "Wind down.");
        assertEq(vault.decisionCount(), 2);
        assertEq(lend.totalAssets(), 0);
    }
}
