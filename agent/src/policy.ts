import { formatUnits, parseUnits } from "viem";
import type { VaultState } from "./state.js";

export interface PolicyConfig {
  targetIdleBps: number;
  minRateBps: number;
  /** Whole asset units. */
  minMove: number;
}

export type Candidate =
  | { id: "hold"; kind: "hold"; why: string }
  | {
      id: string;
      kind: "allocate" | "deallocate";
      strategy: number;
      amount: bigint;
      /** Must happen: the vault is outside a limit. When any option is required, only required options are offered. */
      required: boolean;
      why: string;
    };

export type Move = Exclude<Candidate, { kind: "hold" }>;

export interface Plan {
  candidates: Candidate[];
  /** The rule-based pick, used when Claude is off or can't answer. */
  fallback: Candidate;
  /** Notes about the vault that explain why options are or aren't on the list. */
  notes: string[];
}

const BPS = 10_000n;
const min = (...xs: bigint[]) => xs.reduce((a, b) => (b < a ? b : a));
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/**
 * Lists the moves the vault's own limits allow right now. Every amount here passes the contract's checks
 * (move size, interval, strategy cap, idle buffer, market room), so whichever one is chosen, the vault accepts it.
 */
export function plan(s: VaultState, cfg: PolicyConfig): Plan {
  const notes: string[] = [];
  const fmt = (x: bigint) => `${Number(formatUnits(x, s.decimals)).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${s.symbol}`;
  const hold = (why: string): Plan => ({ candidates: [{ id: "hold", kind: "hold", why }], fallback: { id: "hold", kind: "hold", why }, notes });

  if (s.paused) return hold("The vault is paused; the agent can't move money.");
  if (s.strategies.length === 0) {
    const next = s.pending.find((p) => !p.done);
    return hold(next ? `No strategy is added yet; the proposed one can be added after ${new Date(next.readyAt * 1000).toISOString()}.` : "No strategy is added yet.");
  }
  if (s.totalAssets === 0n) return hold("The vault holds nothing yet.");

  const T = s.totalAssets;
  const dust = parseUnits(String(cfg.minMove), s.decimals);
  const targetBps = BigInt(Math.max(cfg.targetIdleBps, s.minIdleBps));
  const target = (T * targetBps) / BPS;
  const floor = ceilDiv(T * BigInt(s.minIdleBps), BPS);
  const required: Move[] = [];
  const optional: Move[] = [];

  // 1. Idle below the vault's minimum (withdrawals drained it): refill toward the target.
  if (s.idle < floor) {
    let need = target - s.idle;
    for (const st of [...s.strategies].sort((a, b) => (a.rateBps ?? 0) - (b.rateBps ?? 0))) {
      if (need <= 0n || st.available === 0n) continue;
      const amount = min(need, st.available);
      required.push({
        id: `refill-${st.id}`,
        kind: "deallocate",
        strategy: st.id,
        amount,
        required: true,
        why: `Idle cash ${fmt(s.idle)} is below the vault's ${s.minIdleBps / 100}% minimum; bring ${fmt(amount)} back from ${st.name}.`,
      });
      need -= amount;
    }
    if (required.length === 0) notes.push("Idle cash is below the minimum, but no strategy can return money right now.");
  }

  for (const st of s.strategies) {
    if (st.assets === 0n) continue;
    const back = min(st.assets, st.available);
    // 2. Strategy turned off by the admin: empty it.
    if (!st.active && back > 0n) {
      required.push({ id: `exit-${st.id}`, kind: "deallocate", strategy: st.id, amount: back, required: true, why: `${st.name} is switched off; bring back ${fmt(back)}.` });
      continue;
    }
    // 3. Strategy above its cap (the admin lowered it): trim down to the cap.
    const cap = (T * BigInt(st.maxBps)) / BPS;
    if (st.assets > cap) {
      const amount = min(st.assets - cap, st.available);
      if (amount > 0n)
        required.push({ id: `trim-${st.id}`, kind: "deallocate", strategy: st.id, amount, required: true, why: `${st.name} holds ${fmt(st.assets)}, above its ${st.maxBps / 100}% cap; bring back ${fmt(amount)}.` });
      continue;
    }
    // 4. Rate fell below the floor: offer to bring it all back (a judgement call, so optional).
    if (st.rateBps !== null && st.rateBps < cfg.minRateBps && back >= dust) {
      optional.push({
        id: `exit-${st.id}`,
        kind: "deallocate",
        strategy: st.id,
        amount: back,
        required: false,
        why: `${st.name} pays ${st.rateBps / 100}% APR, below the ${cfg.minRateBps / 100}% floor; bring back ${fmt(back)}.`,
      });
    }
  }

  if (required.length > 0) {
    // One move per strategy: the largest pull also covers the smaller reasons for the same strategy.
    const by = new Map<number, Move>();
    for (const m of required) if (!by.has(m.strategy) || m.amount > by.get(m.strategy)!.amount) by.set(m.strategy, m);
    const merged = required.filter((m) => by.get(m.strategy) === m);
    return { candidates: merged, fallback: merged[0]!, notes };
  }

  // 5. Idle above the target: offer to put the excess to work.
  const excess = s.idle > target ? s.idle - target : 0n;
  const readyAt = s.lastAllocation + s.minInterval;
  if (excess < dust) notes.push(`Idle cash ${fmt(s.idle)} is within the ${Number(targetBps) / 100}% target; nothing extra to place.`);
  else if (s.now < readyAt) notes.push(`The vault allows one allocation per ${s.minInterval / 60} min; next from ${new Date(readyAt * 1000).toISOString()}.`);
  else {
    const maxMove = (T * BigInt(s.maxMoveBps)) / BPS;
    const keep = s.idle - floor; // never dip below the idle buffer
    for (const st of s.strategies) {
      if (!st.active) continue;
      if (st.rateBps === null) {
        notes.push(`${st.name} doesn't report a rate; the agent won't add to it.`);
        continue;
      }
      if (st.rateBps < cfg.minRateBps) {
        notes.push(`${st.name} pays ${st.rateBps / 100}% APR, below the ${cfg.minRateBps / 100}% floor; not adding.`);
        continue;
      }
      const capRoom = (T * BigInt(st.maxBps)) / BPS - st.assets;
      const room = capRoom > 2n ? capRoom - 2n : 0n; // a couple of units for the market's rounding
      if (st.capacity === 0n) {
        notes.push(`${st.name} is full (its market's supply cap is reached).`);
        continue;
      }
      const amount = min(excess, maxMove, room, st.capacity, keep);
      if (amount < dust) {
        notes.push(`${st.name} has no meaningful room left (${fmt(amount)}).`);
        continue;
      }
      const limitedBy =
        amount === st.capacity ? "the market's remaining room" : amount === room ? "its cap" : amount === maxMove ? "the per-move limit" : "the idle target";
      optional.push({
        id: `allocate-${st.id}`,
        kind: "allocate",
        strategy: st.id,
        amount,
        required: false,
        why: `Place ${fmt(amount)} in ${st.name} at ${st.rateBps / 100}% APR (limited by ${limitedBy}).`,
      });
      const half = amount / 2n;
      if (half >= dust)
        optional.push({ id: `allocate-${st.id}-half`, kind: "allocate", strategy: st.id, amount: half, required: false, why: `Place half, ${fmt(half)}, in ${st.name} and keep the rest idle for now.` });
    }
  }

  const holdWhy = optional.length ? "Keep everything where it is." : notes[notes.length - 1] ?? "Nothing to do.";
  const candidates: Candidate[] = [...optional, { id: "hold", kind: "hold", why: holdWhy }];
  // Rule-based pick: leave a market that pays below the floor first, then the full allocation, else hold.
  const fallback = optional.find((c) => c.kind === "deallocate") ?? optional.find((c) => c.kind === "allocate") ?? candidates[candidates.length - 1]!;
  return { candidates, fallback, notes };
}

/** Plain reason used when Claude is off or doesn't answer. Fits the vault's 280-byte limit. */
export function templateReason(c: Candidate): string {
  return clampReason(c.why);
}

export function clampReason(text: string, maxBytes = 280): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (Buffer.byteLength(clean, "utf8") <= maxBytes) return clean;
  let out = clean;
  while (Buffer.byteLength(out + "…", "utf8") > maxBytes) out = out.slice(0, -1);
  return out.trimEnd() + "…";
}
