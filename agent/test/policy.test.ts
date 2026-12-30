import { describe, expect, it } from "vitest";
import { clampReason, plan, type Move } from "../src/policy.js";
import { cfg, strat, U, vault } from "./fixtures.js";

const moves = (p: ReturnType<typeof plan>) => p.candidates.filter((c): c is Move => c.kind !== "hold");

describe("plan", () => {
  it("holds while no strategy is added", () => {
    const p = plan(vault({ strategies: [], pending: [{ id: 0, adapter: "0xBbF0ec464a5835a3413a8351C41A78A27fD3B8af", maxBps: 9000, readyAt: 1798844400, done: false }] }), cfg);
    expect(p.candidates).toHaveLength(1);
    expect(p.fallback.kind).toBe("hold");
    expect(p.fallback.why).toContain("2027-01-01T23:00:00.000Z");
  });

  it("holds while paused or empty", () => {
    expect(plan(vault({ paused: true }), cfg).fallback.why).toMatch(/paused/);
    expect(plan(vault({ totalAssets: 0n, idle: 0n }), cfg).fallback.why).toMatch(/nothing/);
  });

  it("offers an allocation capped by the per-move limit, plus half and hold", () => {
    const p = plan(vault(), cfg);
    const [full, half] = moves(p);
    expect(full).toMatchObject({ id: "allocate-0", kind: "allocate", amount: U(5_000) }); // 50% of 10k
    expect(half).toMatchObject({ id: "allocate-0-half", amount: U(2_500) });
    expect(p.candidates.at(-1)!.kind).toBe("hold");
    expect(p.fallback.id).toBe("allocate-0");
  });

  it("never takes idle below the target or the strategy above its cap", () => {
    // 8.4k already placed of 10k; cap 90% = 9k; target idle 15% = 1.5k; idle 1.6k -> excess 100
    const p = plan(vault({ idle: U(1_600), strategies: [strat({ assets: U(8_400), available: U(8_400) })] }), cfg);
    expect(moves(p)[0]!.amount).toBe(U(100));
    const q = plan(vault({ idle: U(3_000), strategies: [strat({ assets: U(7_000), available: U(7_000), maxBps: 7500 })] }), cfg);
    expect(moves(q)[0]!.amount).toBe(U(500) - 2n); // cap 7.5k minus rounding margin
  });

  it("holds when the market is full, the move is dust, or it's too soon", () => {
    expect(moves(plan(vault({ strategies: [strat({ capacity: 0n })] }), cfg))).toHaveLength(0);
    expect(moves(plan(vault({ idle: U(1_530), strategies: [strat({ assets: U(8_470) })] }), cfg))).toHaveLength(0);
    const soon = plan(vault({ lastAllocation: 1_800_000_000 - 600 }), cfg);
    expect(moves(soon)).toHaveLength(0);
    expect(soon.notes.join(" ")).toMatch(/one allocation per 60 min/);
  });

  it("uses the market's remaining room when it is the tightest limit", () => {
    const p = plan(vault({ strategies: [strat({ capacity: U(700) })] }), cfg);
    expect(moves(p)[0]!.amount).toBe(U(700));
    expect(moves(p)[0]!.why).toMatch(/remaining room/);
  });

  it("won't add below the rate floor and offers to bring money back", () => {
    const p = plan(vault({ idle: U(2_000), strategies: [strat({ assets: U(8_000), available: U(8_000), rateBps: 40 })] }), cfg);
    expect(moves(p).map((m) => m.id)).toEqual(["exit-0"]);
    expect(p.fallback.id).toBe("exit-0");
    expect(p.candidates.at(-1)!.kind).toBe("hold");
  });

  it("refills idle cash below the vault minimum and offers nothing else", () => {
    const p = plan(vault({ totalAssets: U(10_000), idle: U(500), strategies: [strat({ assets: U(9_500), available: U(9_500) })] }), cfg);
    expect(p.candidates).toHaveLength(1);
    expect(p.candidates[0]).toMatchObject({ id: "refill-0", kind: "deallocate", amount: U(1_000), required: true });
  });

  it("refills only as far as the market can return", () => {
    const p = plan(vault({ idle: U(500), strategies: [strat({ assets: U(9_500), available: U(300) })] }), cfg);
    expect(p.candidates[0]).toMatchObject({ amount: U(300), required: true });
  });

  it("empties a switched-off strategy and trims one above its cap", () => {
    expect(plan(vault({ idle: U(2_000), strategies: [strat({ assets: U(8_000), available: U(8_000), active: false })] }), cfg).candidates[0]).toMatchObject({
      id: "exit-0",
      required: true,
      amount: U(8_000),
    });
    expect(plan(vault({ idle: U(2_000), strategies: [strat({ assets: U(8_000), available: U(8_000), maxBps: 6000 })] }), cfg).candidates[0]).toMatchObject({
      id: "trim-0",
      amount: U(2_000),
    });
  });

  it("keeps the idle target at least the vault's own minimum", () => {
    // target 5% configured, vault minimum 10%: excess is idle above 10%
    const p = plan(vault(), { ...cfg, targetIdleBps: 500 });
    expect(moves(p)[0]!.amount).toBe(U(5_000));
    const q = plan(vault({ idle: U(1_200), strategies: [strat({ assets: U(8_800) })] }), { ...cfg, targetIdleBps: 500, minMove: 1 });
    expect(moves(q)[0]!.amount).toBe(U(200) - 2n); // also at the 90% cap, less the rounding margin
  });
});

describe("clampReason", () => {
  it("fits 280 bytes, counting multi-byte characters", () => {
    expect(clampReason("a  b\n c")).toBe("a b c");
    const long = "é".repeat(200);
    const out = clampReason(long);
    expect(Buffer.byteLength(out, "utf8")).toBeLessThanOrEqual(280);
    expect(out.endsWith("…")).toBe(true);
  });
});
