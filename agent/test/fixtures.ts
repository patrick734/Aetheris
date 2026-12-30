import type { StrategyState, VaultState } from "../src/state.js";

export const U = (x: number) => BigInt(Math.round(x * 1e6));

export function strat(o: Partial<StrategyState> = {}): StrategyState {
  return {
    id: 0,
    adapter: "0xBbF0ec464a5835a3413a8351C41A78A27fD3B8af",
    name: "Tydro USDT0",
    maxBps: 9000,
    active: true,
    assets: 0n,
    available: 0n,
    capacity: U(1_000_000),
    rateBps: 349,
    ...o,
  };
}

export function vault(o: Partial<VaultState> = {}): VaultState {
  return {
    now: 1_800_000_000,
    block: 1n,
    decimals: 6,
    symbol: "USDT0",
    totalAssets: U(10_000),
    idle: U(10_000),
    liquidity: U(10_000),
    sharePrice: 10n ** 18n,
    paused: false,
    maxMoveBps: 5000,
    minIdleBps: 1000,
    minInterval: 3600,
    lastAllocation: 0,
    strategies: [strat()],
    pending: [],
    decisionCount: 0,
    recent: [],
    ...o,
  };
}

export const cfg = { targetIdleBps: 1500, minRateBps: 100, minMove: 50 };
