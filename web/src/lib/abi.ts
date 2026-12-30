import { parseAbi } from "viem";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function totalSupply() view returns (uint256)",
]);

export const vaultAbi = parseAbi([
  "struct Decision { uint64 time; uint8 action; uint8 strategy; address by; uint128 amount; uint128 totalAssetsAfter; uint128 sharePriceAfter; string reason; }",
  "struct Pending { address adapter; uint16 maxBps; uint64 readyAt; bool done; }",
  "function totalAssets() view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function idle() view returns (uint256)",
  "function liquidity() view returns (uint256)",
  "function sharePrice() view returns (uint256)",
  "function depositCap() view returns (uint256)",
  "function maxMoveBps() view returns (uint16)",
  "function minIdleBps() view returns (uint16)",
  "function minInterval() view returns (uint32)",
  "function lastAllocation() view returns (uint64)",
  "function strategyDelay() view returns (uint256)",
  "function paused() view returns (bool)",
  "function performanceFeeBps() view returns (uint16)",
  "function feeRecipient() view returns (address)",
  "function strategyCount() view returns (uint256)",
  "function strategy(uint256 id) view returns (address adapter, string name, uint16 maxBps, bool active, uint256 assets, uint256 available, uint256 capacity)",
  "function pendingCount() view returns (uint256)",
  "function pending(uint256 id) view returns (Pending)",
  "function decisionCount() view returns (uint256)",
  "function decision(uint256 index) view returns (Decision)",
  "function totalPoints() view returns (uint256)",
  "function pointsOf(address) view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function maxDeposit(address) view returns (uint256)",
  "function maxWithdraw(address) view returns (uint256)",
  "function maxRedeem(address) view returns (uint256)",
  "function convertToAssets(uint256 shares) view returns (uint256)",
  "function deposit(uint256 assets, address receiver) returns (uint256)",
  "function withdraw(uint256 assets, address receiver, address owner) returns (uint256)",
  "function redeem(uint256 shares, address receiver, address owner) returns (uint256)",
]);

export const adapterAbi = parseAbi(["function supplyRate() view returns (uint256)"]);

export const aavePoolAbi = parseAbi([
  "struct ReserveData { uint256 configuration; uint128 liquidityIndex; uint128 currentLiquidityRate; uint128 variableBorrowIndex; uint128 currentVariableBorrowRate; uint128 currentStableBorrowRate; uint40 lastUpdateTimestamp; uint16 id; address aTokenAddress; address stableDebtTokenAddress; address variableDebtTokenAddress; address interestRateStrategyAddress; uint128 accruedToTreasury; uint128 unbacked; uint128 isolationModeTotalDebt; }",
  "function getReserveData(address asset) view returns (ReserveData)",
]);
