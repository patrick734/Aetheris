import { erc20Abi, type Address, type PublicClient } from "viem";
import { adapterAbi, vaultAbi } from "./abi.js";

export interface StrategyState {
  id: number;
  adapter: Address;
  name: string;
  maxBps: number;
  active: boolean;
  assets: bigint;
  available: bigint;
  capacity: bigint;
  /** Supply APR in basis points, or null if the adapter doesn't report one. */
  rateBps: number | null;
}

export interface PastDecision {
  time: number;
  action: "allocate" | "deallocate" | "emergency";
  strategy: number;
  amount: bigint;
  reason: string;
}

export interface VaultState {
  now: number;
  block: bigint;
  decimals: number;
  symbol: string;
  totalAssets: bigint;
  idle: bigint;
  liquidity: bigint;
  sharePrice: bigint;
  paused: boolean;
  maxMoveBps: number;
  minIdleBps: number;
  minInterval: number;
  lastAllocation: number;
  strategies: StrategyState[];
  pending: { id: number; adapter: Address; maxBps: number; readyAt: number; done: boolean }[];
  decisionCount: number;
  recent: PastDecision[];
}

const ACTIONS = ["allocate", "deallocate", "emergency"] as const;

/** Ray (1e27 = 100%) to basis points. */
export function rayToBps(ray: bigint): number {
  return Number((ray * 10_000n) / 10n ** 27n);
}

export async function readState(client: PublicClient, vault: Address): Promise<VaultState> {
  const v = { address: vault, abi: vaultAbi } as const;
  const block = await client.getBlock();
  const at = { blockNumber: block.number };
  const [asset, totalAssets, idle, liquidity, sharePrice, paused, maxMoveBps, minIdleBps, minInterval, lastAllocation, strategyCount, pendingCount, decisionCount] =
    await Promise.all([
      client.readContract({ ...v, functionName: "asset", ...at }),
      client.readContract({ ...v, functionName: "totalAssets", ...at }),
      client.readContract({ ...v, functionName: "idle", ...at }),
      client.readContract({ ...v, functionName: "liquidity", ...at }),
      client.readContract({ ...v, functionName: "sharePrice", ...at }),
      client.readContract({ ...v, functionName: "paused", ...at }),
      client.readContract({ ...v, functionName: "maxMoveBps", ...at }),
      client.readContract({ ...v, functionName: "minIdleBps", ...at }),
      client.readContract({ ...v, functionName: "minInterval", ...at }),
      client.readContract({ ...v, functionName: "lastAllocation", ...at }),
      client.readContract({ ...v, functionName: "strategyCount", ...at }),
      client.readContract({ ...v, functionName: "pendingCount", ...at }),
      client.readContract({ ...v, functionName: "decisionCount", ...at }),
    ]);
  const [decimals, symbol] = await Promise.all([
    client.readContract({ address: asset, abi: erc20Abi, functionName: "decimals", ...at }),
    client.readContract({ address: asset, abi: erc20Abi, functionName: "symbol", ...at }),
  ]);

  const strategies: StrategyState[] = [];
  for (let id = 0; id < Number(strategyCount); id++) {
    const [adapter, name, maxBps, active, assets, available, capacity] = await client.readContract({
      ...v,
      functionName: "strategy",
      args: [BigInt(id)],
      ...at,
    });
    let rateBps: number | null = null;
    try {
      rateBps = rayToBps(await client.readContract({ address: adapter, abi: adapterAbi, functionName: "supplyRate", ...at }));
    } catch {
      rateBps = null;
    }
    strategies.push({ id, adapter, name, maxBps, active, assets, available, capacity, rateBps });
  }

  const pending = [];
  for (let id = 0; id < Number(pendingCount); id++) {
    const p = await client.readContract({ ...v, functionName: "pending", args: [BigInt(id)], ...at });
    pending.push({ id, adapter: p.adapter, maxBps: p.maxBps, readyAt: Number(p.readyAt), done: p.done });
  }

  const recent: PastDecision[] = [];
  const count = Number(decisionCount);
  for (let i = Math.max(0, count - 5); i < count; i++) {
    const d = await client.readContract({ ...v, functionName: "decision", args: [BigInt(i)], ...at });
    recent.push({ time: Number(d.time), action: ACTIONS[d.action] ?? "allocate", strategy: d.strategy, amount: d.amount, reason: d.reason });
  }

  return {
    now: Number(block.timestamp),
    block: block.number,
    decimals,
    symbol,
    totalAssets,
    idle,
    liquidity,
    sharePrice,
    paused,
    maxMoveBps,
    minIdleBps,
    minInterval,
    lastAllocation: Number(lastAllocation),
    strategies,
    pending,
    decisionCount: count,
    recent,
  };
}
