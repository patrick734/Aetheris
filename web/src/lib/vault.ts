import type { Address } from "viem";
import { aavePoolAbi, adapterAbi, erc20Abi, vaultAbi } from "./abi";
import { client, mainnet } from "./chain";
import { ADDR, TYDRO, USDT0 } from "./config";
import { n18, n6, rayToApr } from "./format";

export const ACTIONS = ["Allocate", "Deallocate", "Emergency"] as const;

export type Market = { supplyApr: number; cap: number | null; supplied: number; room: number | null; cash: number };
export type Strategy = { id: number; adapter: Address; name: string; maxBps: number; active: boolean; assets: number; available: number; capacity: number | null; apr: number | null };
export type Decision = { index: number; time: number; action: (typeof ACTIONS)[number]; strategy: number; by: Address; amount: number; totalAssetsAfter: number; sharePriceAfter: number; reason: string };
export type Pending = { id: number; adapter: Address; maxBps: number; readyAt: number; done: boolean };
export type Vault = {
  address: Address;
  readAt: number;
  totalAssets: number;
  idle: number;
  liquidity: number;
  sharePrice: number; // 1.0 at start
  depositCap: number | null;
  maxMoveBps: number;
  minIdleBps: number;
  minInterval: number;
  lastAllocation: number;
  strategyDelay: number;
  paused: boolean;
  feeBps: number;
  feeRecipient: Address;
  totalPoints: number;
  strategies: Strategy[];
  pending: Pending[];
  decisions: Decision[]; // newest first
  decisionCount: number;
};
export type Position = { shares: number; value: number; points: number; maxWithdraw: number; maxDeposit: number | null; wallet: number; allowance: bigint; sharesRaw: bigint; maxRedeemRaw: bigint };

const MAX = 2n ** 256n - 1n;

/** Tydro's USDT0 market on Ink mainnet, read live. */
export async function loadMarket(): Promise<Market> {
  const [r, supplied, cash] = await Promise.all([
    mainnet.readContract({ address: TYDRO.pool, abi: aavePoolAbi, functionName: "getReserveData", args: [USDT0] }),
    mainnet.readContract({ address: TYDRO.aUSDT0, abi: erc20Abi, functionName: "totalSupply" }),
    mainnet.readContract({ address: USDT0, abi: erc20Abi, functionName: "balanceOf", args: [TYDRO.aUSDT0] }),
  ]);
  const capTokens = Number((r.configuration >> 116n) & ((1n << 36n) - 1n));
  const s = n6(supplied);
  return { supplyApr: rayToApr(r.currentLiquidityRate), cap: capTokens || null, supplied: s, room: capTokens ? Math.max(0, capTokens - s) : null, cash: n6(cash) };
}

export async function loadVault(): Promise<Vault | null> {
  const v = ADDR.vault;
  if (!v) return null;
  const c = (functionName: string, args: readonly unknown[] = []) => ({ address: v, abi: vaultAbi, functionName, args }) as const;
  const base = (await client.multicall({
    allowFailure: false,
    contracts: [
      c("totalAssets"), c("idle"), c("liquidity"), c("sharePrice"), c("depositCap"), c("maxMoveBps"), c("minIdleBps"), c("minInterval"),
      c("lastAllocation"), c("strategyDelay"), c("paused"), c("performanceFeeBps"), c("feeRecipient"), c("totalPoints"),
      c("strategyCount"), c("pendingCount"), c("decisionCount"),
    ] as never,
  })) as unknown[];
  const [ta, idle, liq, price, cap, move, minIdle, interval, last, delay, paused, fee, feeTo, points, sc, pc, dc] = base;
  const nS = Number(sc), nP = Number(pc), nD = Number(dc);
  const newest = Array.from({ length: Math.min(nD, 50) }, (_, k) => nD - 1 - k);
  const more = (await client.multicall({
    allowFailure: false,
    contracts: [
      ...Array.from({ length: nS }, (_, i) => c("strategy", [BigInt(i)])),
      ...Array.from({ length: nP }, (_, i) => c("pending", [BigInt(i)])),
      ...newest.map((i) => c("decision", [BigInt(i)])),
    ] as never,
  })) as unknown[];
  const strategies: Strategy[] = more.slice(0, nS).map((x, id) => {
    const [adapter, name, maxBps, active, assets, available, capacity] = x as [Address, string, number, boolean, bigint, bigint, bigint];
    return { id, adapter, name, maxBps: Number(maxBps), active, assets: n6(assets), available: n6(available), capacity: capacity === MAX ? null : n6(capacity), apr: null };
  });
  // lending strategies report their market's rate; others don't, and that's fine
  const rates = await client.multicall({ allowFailure: true, contracts: strategies.map((s) => ({ address: s.adapter, abi: adapterAbi, functionName: "supplyRate" })) });
  rates.forEach((r, i) => (strategies[i].apr = r.status === "success" ? rayToApr(r.result as bigint) : null));
  const pending: Pending[] = more.slice(nS, nS + nP).map((x, id) => {
    const p = x as { adapter: Address; maxBps: number; readyAt: bigint; done: boolean };
    return { id, adapter: p.adapter, maxBps: Number(p.maxBps), readyAt: Number(p.readyAt), done: p.done };
  });
  const decisions: Decision[] = more.slice(nS + nP).map((x, k) => {
    const d = x as { time: bigint; action: number; strategy: number; by: Address; amount: bigint; totalAssetsAfter: bigint; sharePriceAfter: bigint; reason: string };
    return {
      index: newest[k],
      time: Number(d.time),
      action: ACTIONS[Number(d.action)] ?? "Allocate",
      strategy: Number(d.strategy),
      by: d.by,
      amount: n6(d.amount),
      totalAssetsAfter: n6(d.totalAssetsAfter),
      sharePriceAfter: n18(d.sharePriceAfter),
      reason: d.reason,
    };
  });
  const block = await client.getBlock();
  return {
    address: v,
    readAt: Number(block.timestamp),
    totalAssets: n6(ta as bigint),
    idle: n6(idle as bigint),
    liquidity: n6(liq as bigint),
    sharePrice: n18(price as bigint),
    depositCap: (cap as bigint) === MAX ? null : n6(cap as bigint),
    maxMoveBps: Number(move),
    minIdleBps: Number(minIdle),
    minInterval: Number(interval),
    lastAllocation: Number(last),
    strategyDelay: Number(delay),
    paused: Boolean(paused),
    feeBps: Number(fee),
    feeRecipient: feeTo as Address,
    totalPoints: Number(points as bigint) / 1e18 / 86400,
    strategies,
    pending,
    decisions,
    decisionCount: nD,
  };
}

/** Points are share-seconds on-chain; shown as share-days (about 1 point per $1 per day at launch). */
export async function loadPosition(user: Address): Promise<Position | null> {
  const v = ADDR.vault;
  if (!v) return null;
  const r = (await client.multicall({
    allowFailure: false,
    contracts: [
      { address: v, abi: vaultAbi, functionName: "balanceOf", args: [user] },
      { address: v, abi: vaultAbi, functionName: "pointsOf", args: [user] },
      { address: v, abi: vaultAbi, functionName: "maxWithdraw", args: [user] },
      { address: v, abi: vaultAbi, functionName: "maxDeposit", args: [user] },
      { address: v, abi: vaultAbi, functionName: "maxRedeem", args: [user] },
      { address: USDT0, abi: erc20Abi, functionName: "balanceOf", args: [user] },
      { address: USDT0, abi: erc20Abi, functionName: "allowance", args: [user, v] },
    ],
  })) as bigint[];
  const value = (await client.readContract({ address: v, abi: vaultAbi, functionName: "convertToAssets", args: [r[0]] })) as bigint;
  return {
    shares: n18(r[0]),
    sharesRaw: r[0],
    value: n6(value),
    points: Number(r[1]) / 1e18 / 86400,
    maxWithdraw: n6(r[2]),
    maxDeposit: r[3] === MAX ? null : n6(r[3]),
    maxRedeemRaw: r[4],
    wallet: n6(r[5]),
    allowance: r[6],
  };
}
