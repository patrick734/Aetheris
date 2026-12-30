import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { formatUnits } from "viem";
import { z } from "zod";
import { clampReason, templateReason, type Candidate, type Plan } from "./policy.js";
import type { VaultState } from "./state.js";

export interface Choice {
  candidate: Candidate;
  reason: string;
  source: "claude" | "rules";
  note?: string;
}

export interface RateSample {
  t: number;
  strategy: number;
  rateBps: number;
}

const SYSTEM = `You are the allocation agent for Aetheris, a USDT0 vault on Ink. Depositors' money sits idle in the vault or is placed in lending strategies.

Each run you receive the vault's current state and a short list of options. Every option has already been checked against the vault's on-chain limits (largest single move, time between allocations, each strategy's cap, the idle cash buffer, the market's remaining room), so any of them is safe to send. Your job is to pick the one that best serves depositors, and to write the public reason that is stored on-chain with the move and shown on the site.

How to choose:
- Depositors must always be able to withdraw. Idle cash is what pays withdrawals at once; strategies return money only as far as their market has unborrowed cash.
- Put idle money above the target to work when the rate is reasonable and steady. Prefer the half option when the rate has just jumped or fallen sharply, the market is close to full, or this would be the first placement in a strategy.
- Choose to bring money back when a strategy pays below the floor and the drop looks lasting rather than a brief dip.
- Holding is a fine answer when the case for moving is weak.

The reason:
- One or two plain sentences, under 240 characters, for depositors reading the site.
- Say what moves and why, with the numbers that matter (amount, rate, share of the vault).
- State facts only. No forecasts, no promises about returns, no hype, no emoji.
- If you choose to hold, the reason is kept locally, not on-chain; write it the same way.`;

const Answer = z.object({
  choice: z.string().describe("The id of the chosen option, exactly as listed."),
  reason: z.string().describe("The public reason, under 240 characters."),
});

function pct(bps: number) {
  return `${(bps / 100).toFixed(2)}%`;
}

export function describe(s: VaultState, p: Plan, history: RateSample[]): string {
  const f = (x: bigint) => `${Number(formatUnits(x, s.decimals)).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${s.symbol}`;
  const share = (x: bigint) => (s.totalAssets === 0n ? "0%" : pct(Number((x * 10_000n) / s.totalAssets)));
  const lines: string[] = [];
  lines.push(`Time: ${new Date(s.now * 1000).toISOString()} (block ${s.block})`);
  lines.push(`Vault total: ${f(s.totalAssets)}. Idle: ${f(s.idle)} (${share(s.idle)}). Can be paid out now: ${f(s.liquidity)}.`);
  lines.push(`Vault limits: largest move ${pct(s.maxMoveBps)} of the vault; idle must stay at least ${pct(s.minIdleBps)}; one allocation per ${s.minInterval / 60} min.`);
  lines.push("", "Strategies:");
  for (const st of s.strategies) {
    const cap = st.capacity > 10n ** 30n ? "no cap" : f(st.capacity);
    lines.push(
      `- #${st.id} ${st.name}: holds ${f(st.assets)} (${share(st.assets)}, cap ${pct(st.maxBps)}), can return ${f(st.available)}, market room ${cap}, rate ${st.rateBps === null ? "unknown" : pct(st.rateBps) + " APR"}${st.active ? "" : ", switched off"}`,
    );
    const rates = history.filter((h) => h.strategy === st.id).slice(-12);
    if (rates.length > 1) lines.push(`  recent rates (oldest first): ${rates.map((r) => `${new Date(r.t * 1000).toISOString().slice(5, 16)} ${pct(r.rateBps)}`).join(", ")}`);
  }
  if (s.recent.length) {
    lines.push("", "Last on-chain decisions (oldest first):");
    for (const d of s.recent) lines.push(`- ${new Date(d.time * 1000).toISOString()} ${d.action} ${f(d.amount)} on #${d.strategy}: "${d.reason}"`);
  }
  if (p.notes.length) lines.push("", "Notes:", ...p.notes.map((n) => `- ${n}`));
  lines.push("", "Options:");
  for (const c of p.candidates) lines.push(`- ${c.id}: ${c.why}`);
  lines.push("", "Pick one option by its id and write the reason.");
  return lines.join("\n");
}

export interface BrainOptions {
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  client?: Pick<Anthropic, "beta">;
}

/** Asks Claude to choose. Any failure falls back to the rule-based pick, so the agent never stalls on the API. */
export async function choose(s: VaultState, p: Plan, history: RateSample[], opts: BrainOptions | null): Promise<Choice> {
  const rules = (note?: string): Choice => ({ candidate: p.fallback, reason: templateReason(p.fallback), source: "rules", note });
  if (!opts) return rules();

  try {
    const client = opts.client ?? new Anthropic();
    const res = await client.beta.messages.parse({
      model: opts.model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: opts.effort, format: betaZodOutputFormat(Answer) },
      system: SYSTEM,
      messages: [{ role: "user", content: describe(s, p, history) }],
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) return rules(`Claude gave no usable answer (${res.stop_reason}).`);
    const picked = p.candidates.find((c) => c.id === res.parsed_output!.choice);
    if (!picked) return rules(`Claude chose "${res.parsed_output.choice}", which isn't on the list.`);
    const reason = clampReason(res.parsed_output.reason);
    return { candidate: picked, reason: reason || templateReason(picked), source: "claude" };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return rules("Claude: no valid API credentials.");
    if (err instanceof Anthropic.RateLimitError) return rules("Claude: rate limited.");
    if (err instanceof Anthropic.APIError) return rules(`Claude API error ${err.status ?? ""}: ${err.message}`.trim());
    return rules(`Claude call failed: ${(err as Error).message}`);
  }
}
