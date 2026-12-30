// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {AetherisVault} from "../src/AetherisVault.sol";
import {AaveV3Adapter, IAavePool, IAToken} from "../src/adapters/AaveV3Adapter.sol";
import {IStrategyAdapter} from "../src/IStrategyAdapter.sol";
import {MockUSD, MockAavePool} from "./mocks/Mocks.sol";

contract AetherisVaultTest is Test {
    MockUSD usd;
    MockAavePool market;
    AetherisVault vault;
    AaveV3Adapter lend;

    address admin = makeAddr("admin");
    address agent = makeAddr("agent");
    address guardian = makeAddr("guardian");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function limits(uint256 cap) internal pure returns (AetherisVault.Limits memory) {
        return AetherisVault.Limits({depositCap: cap, maxMoveBps: 5000, minIdleBps: 1000, minInterval: 1 hours});
    }

    function setUp() public {
        usd = new MockUSD();
        market = new MockAavePool(usd);
        vault = new AetherisVault(usd, "Aetheris USDT0 Vault", "aerUSDT0", admin, agent, guardian, 2 days, limits(1_000_000e6));
        lend = new AaveV3Adapter(address(vault), IAavePool(address(market)), IAToken(address(market.aToken())), "Lending");
        vm.prank(admin);
        uint256 pid = vault.proposeStrategy(lend, 8000);
        vm.warp(vm.getBlockTimestamp() + 2 days);
        vm.prank(admin);
        vault.addStrategy(pid);
    }

    function dep(address who, uint256 a) internal returns (uint256 shares) {
        usd.mint(who, a);
        vm.startPrank(who);
        usd.approve(address(vault), a);
        shares = vault.deposit(a, who);
        vm.stopPrank();
    }

    function alloc(uint256 a) internal {
        vm.prank(agent);
        vault.allocate(0, a, "Lending rate above target; keep 10% idle.");
    }

    // ------------------------------------------------------------------ basics

    function test_depositAndWithdraw() public {
        uint256 s = dep(alice, 1000e6);
        assertEq(vault.decimals(), 18);
        assertEq(s, 1000e18);
        assertEq(vault.sharePrice(), 1e18);
        vm.prank(alice);
        vault.redeem(s, alice, alice);
        assertEq(usd.balanceOf(alice), 1000e6);
    }

    function test_depositCap() public {
        dep(alice, 900_000e6);
        assertEq(vault.maxDeposit(bob), 100_000e6);
        usd.mint(bob, 200_000e6);
        vm.startPrank(bob);
        usd.approve(address(vault), 200_000e6);
        vm.expectRevert();
        vault.deposit(200_000e6, bob);
        vm.stopPrank();
    }

    // ------------------------------------------------------------------ the agent's bounds

    function test_agentAllocatesWithinLimits() public {
        dep(alice, 100_000e6);
        alloc(50_000e6);
        assertEq(lend.totalAssets(), 50_000e6);
        assertEq(vault.totalAssets(), 100_000e6);
        assertEq(vault.decisionCount(), 1);
        AetherisVault.Decision memory d = vault.decision(0);
        assertEq(uint8(d.action), uint8(AetherisVault.Action.Allocate));
        assertEq(d.amount, 50_000e6);
        assertEq(d.by, agent);
        assertEq(d.reason, "Lending rate above target; keep 10% idle.");
    }

    function test_agentLimits() public {
        dep(alice, 100_000e6);
        vm.startPrank(agent);
        vm.expectRevert(AetherisVault.TooLarge.selector); // over 50% in one move
        vault.allocate(0, 50_001e6, "");
        vault.allocate(0, 40_000e6, "");
        vm.expectRevert(AetherisVault.TooSoon.selector); // 1 hour between allocations
        vault.allocate(0, 10_000e6, "");
        vm.warp(vm.getBlockTimestamp() + 1 hours);
        vault.allocate(0, 40_000e6, ""); // 80%: at the strategy cap
        vm.warp(vm.getBlockTimestamp() + 1 hours);
        vm.expectRevert(AetherisVault.OverStrategyCap.selector);
        vault.allocate(0, 1e6, "");
        vm.stopPrank();
    }

    function test_supplyCapStopsAllocation() public {
        dep(alice, 100_000e6);
        assertEq(lend.capacity(), type(uint256).max);
        market.setSupplyCap(30_000); // 30,000 USDT0
        assertEq(lend.capacity(), 30_000e6);
        vm.prank(agent);
        vm.expectRevert(bytes("SupplyCapExceeded"));
        vault.allocate(0, 40_000e6, "");
        alloc(30_000e6);
        assertEq(lend.capacity(), 0);
        (,,,,,, uint256 cap) = vault.strategy(0);
        assertEq(cap, 0);
        assertEq(lend.supplyRate(), 4e25);
    }

    function test_idleBuffer() public {
        vm.prank(admin);
        vault.setLimits(AetherisVault.Limits({depositCap: type(uint256).max, maxMoveBps: 10_000, minIdleBps: 3000, minInterval: 0}));
        dep(alice, 100_000e6);
        vm.prank(agent);
        vm.expectRevert(AetherisVault.BelowIdleBuffer.selector);
        vault.allocate(0, 75_000e6, "");
    }

    function test_onlyAgentMovesMoney() public {
        dep(alice, 100_000e6);
        bytes32 role = vault.AGENT_ROLE();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        vault.allocate(0, 1e6, "");
        vm.prank(alice);
        vm.expectRevert(IStrategyAdapterOnlyVault());
        lend.withdraw(1);
    }

    function IStrategyAdapterOnlyVault() internal pure returns (bytes memory) {
        return abi.encodeWithSelector(AaveV3Adapter.OnlyVault.selector);
    }

    function test_reasonLength() public {
        dep(alice, 100_000e6);
        bytes memory long = new bytes(281);
        vm.prank(agent);
        vm.expectRevert(AetherisVault.ReasonTooLong.selector);
        vault.allocate(0, 1e6, string(long));
    }

    // ------------------------------------------------------------------ new strategies wait

    function test_newStrategyWaits() public {
        AaveV3Adapter other = new AaveV3Adapter(address(vault), IAavePool(address(market)), IAToken(address(market.aToken())), "Second");
        vm.prank(admin);
        uint256 pid = vault.proposeStrategy(other, 5000);
        vm.prank(admin);
        vm.expectRevert(AetherisVault.NotReady.selector);
        vault.addStrategy(pid);
        vm.warp(vm.getBlockTimestamp() + 2 days);
        vm.prank(admin);
        assertEq(vault.addStrategy(pid), 1);
        vm.prank(admin);
        vm.expectRevert(AetherisVault.BadStrategy.selector);
        vault.addStrategy(pid);
    }

    function test_strategyMustBelongToVault() public {
        AetherisVault v2 = new AetherisVault(usd, "x", "x", admin, agent, guardian, 2 days, limits(type(uint256).max));
        AaveV3Adapter foreign = new AaveV3Adapter(address(v2), IAavePool(address(market)), IAToken(address(market.aToken())), "Foreign");
        vm.prank(admin);
        vm.expectRevert(AetherisVault.BadStrategy.selector);
        vault.proposeStrategy(foreign, 5000);
        vm.prank(admin);
        vm.expectRevert(AetherisVault.BadStrategy.selector);
        vault.proposeStrategy(lend, 5000); // already added
    }

    function test_capCanOnlyGoDown() public {
        vm.startPrank(admin);
        vm.expectRevert(AetherisVault.BadValue.selector);
        vault.updateStrategy(0, 9000, true);
        vault.updateStrategy(0, 2000, false);
        vm.stopPrank();
        dep(alice, 100e6);
        vm.prank(agent);
        vm.expectRevert(AetherisVault.BadStrategy.selector);
        vault.allocate(0, 1e6, "");
    }

    // ------------------------------------------------------------------ withdrawals

    function test_withdrawPullsFromStrategy() public {
        dep(alice, 100_000e6);
        alloc(50_000e6);
        vm.prank(alice);
        vault.withdraw(80_000e6, alice, alice);
        assertEq(usd.balanceOf(alice), 80_000e6);
        assertEq(lend.totalAssets(), 20_000e6);
    }

    function test_illiquidMarketLimitsWithdrawals() public {
        dep(alice, 100_000e6);
        alloc(50_000e6);
        market.borrow(45_000e6); // only 5,000 cash left in the market
        assertEq(vault.liquidity(), 55_000e6);
        assertEq(vault.maxWithdraw(alice), 55_000e6);
        vm.prank(alice);
        vm.expectRevert();
        vault.withdraw(60_000e6, alice, alice);
        vm.prank(alice);
        vault.withdraw(55_000e6, alice, alice);
        market.repay(45_000e6);
        vm.prank(alice);
        vault.withdraw(45_000e6, alice, alice);
        assertEq(usd.balanceOf(alice), 100_000e6);
    }

    function test_pauseStopsDepositsAndAgentNotWithdrawals() public {
        dep(alice, 100_000e6);
        alloc(50_000e6);
        vm.prank(guardian);
        vault.setPaused(true);
        assertEq(vault.maxDeposit(bob), 0);
        vm.prank(agent);
        vm.expectRevert(AetherisVault.IsPaused.selector);
        vault.allocate(0, 1e6, "");
        vm.prank(guardian);
        vault.emergencyWithdraw(0, type(uint256).max, "Market paused borrowing; bringing funds home.");
        assertEq(vault.idle(), 100_000e6);
        uint256 shalice = vault.balanceOf(alice);
        vm.prank(alice);
        vault.redeem(shalice, alice, alice);
        assertEq(usd.balanceOf(alice), 100_000e6);
        vm.prank(guardian);
        vm.expectRevert();
        vault.setPaused(false); // only the admin unpauses
        vm.prank(admin);
        vault.setPaused(false);
    }

    // ------------------------------------------------------------------ yield and fees

    function test_interestRaisesSharePriceAndFeeIsOnGainOnly() public {
        vm.prank(admin);
        vault.setFee(1000, treasury); // 10% of gains
        dep(alice, 100_000e6);
        alloc(50_000e6);
        market.accrue(address(lend), 1_000e6); // 1,000 of interest
        assertEq(vault.totalAssets(), 101_000e6);
        vault.takeFee();
        assertApproxEqAbs(vault.convertToAssets(vault.balanceOf(treasury)), 100e6, 3);
        assertApproxEqAbs(vault.convertToAssets(vault.balanceOf(alice)), 100_900e6, 3);
        // a loss, then a recovery to the old high: no new fee
        market.lose(address(lend), 2_000e6);
        market.accrue(address(lend), 2_000e6);
        uint256 before = vault.balanceOf(treasury);
        vault.takeFee();
        assertEq(vault.balanceOf(treasury), before);
    }

    function test_feeCapped() public {
        vm.prank(admin);
        vm.expectRevert(AetherisVault.BadValue.selector);
        vault.setFee(2001, treasury);
    }

    function test_lateDepositorDoesNotPayForEarlierGain() public {
        vm.prank(admin);
        vault.setFee(2000, treasury);
        dep(alice, 100_000e6);
        alloc(50_000e6);
        market.accrue(address(lend), 10_000e6);
        dep(bob, 100_000e6); // fee is charged before bob's shares are priced
        vault.takeFee();
        assertApproxEqAbs(vault.convertToAssets(vault.balanceOf(bob)), 100_000e6, 2);
    }

    // ------------------------------------------------------------------ points

    function test_pointsFollowBalanceAndTime() public {
        dep(alice, 1000e6);
        dep(bob, 3000e6);
        vm.warp(vm.getBlockTimestamp() + 10 days);
        assertEq(vault.pointsOf(alice), 1000e18 * 10 days);
        assertEq(vault.pointsOf(bob), 3000e18 * 10 days);
        assertEq(vault.totalPoints(), 4000e18 * 10 days);
        vm.prank(bob);
        vault.transfer(alice, 1000e18);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        assertEq(vault.pointsOf(alice), 1000e18 * 10 days + 2000e18 * 1 days);
        assertEq(vault.pointsOf(bob), 3000e18 * 10 days + 2000e18 * 1 days);
    }

    // ------------------------------------------------------------------ fuzz

    /// With no gains, nobody gets out more than they put in, and the vault always covers every share.
    function testFuzz_noFreeMoney(uint64 a, uint64 b, uint64 moved, uint32 gap) public {
        uint256 da = bound(a, 1e6, 400_000e6);
        uint256 db = bound(b, 1e6, 400_000e6);
        dep(alice, da);
        dep(bob, db);
        uint256 m = bound(moved, 1, (da + db) / 2);
        alloc(m);
        vm.warp(vm.getBlockTimestamp() + bound(gap, 0, 30 days));
        uint256 shalice = vault.balanceOf(alice);
        vm.prank(alice);
        vault.redeem(shalice, alice, alice);
        uint256 shbob = vault.balanceOf(bob);
        vm.prank(bob);
        vault.redeem(shbob, bob, bob);
        assertLe(usd.balanceOf(alice), da);
        assertLe(usd.balanceOf(bob), db);
        assertGe(usd.balanceOf(alice) + 2, da);
        assertGe(usd.balanceOf(bob) + 2, db);
    }
}
