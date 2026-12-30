import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { choose, describe as describeState } from "../src/brain.js";
import { plan } from "../src/policy.js";
import { cfg, vault } from "./fixtures.js";

function fake(result: unknown) {
  const calls: any[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: any) => {
          calls.push(params);
          if (result instanceof Error) throw result;
          return result;
        },
      },
    },
  } as unknown as Pick<Anthropic, "beta">;
  return { client, calls };
}

const opts = (client: Pick<Anthropic, "beta">) => ({ model: "claude-opus-5-6", effort: "medium" as const, client });

describe("choose", () => {
  const s = vault();
  const p = plan(s, cfg);

  it("uses Claude's pick and reason, with refusal fallbacks on", async () => {
    const { client, calls } = fake({ stop_reason: "end_turn", parsed_output: { choice: "allocate-0-half", reason: "Placing 2,500 USDT0 in Tydro at 3.49% APR." } });
    const c = await choose(s, p, [], opts(client));
    expect(c).toMatchObject({ source: "claude", reason: "Placing 2,500 USDT0 in Tydro at 3.49% APR." });
    expect(c.candidate.id).toBe("allocate-0-half");
    expect(calls[0]).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", betas: ["server-side-fallback-2026-07-01"], output_config: { effort: "medium" } });
    expect(calls[0].messages[0].content).toContain("allocate-0-half");
  });

  it("falls back to the rules on an unknown id, a refusal, or an API error", async () => {
    for (const r of [
      { stop_reason: "end_turn", parsed_output: { choice: "send-it-all", reason: "x" } },
      { stop_reason: "refusal", parsed_output: null },
      { stop_reason: "schema_enforcement_failed", parsed_output: null },
      new Error("network down"),
    ]) {
      const c = await choose(s, p, [], opts(fake(r).client));
      expect(c.source).toBe("rules");
      expect(c.candidate).toBe(p.fallback);
      expect(c.note).toBeTruthy();
    }
  });

  it("uses the rules when Claude is turned off", async () => {
    const c = await choose(s, p, [], null);
    expect(c).toMatchObject({ source: "rules", candidate: p.fallback });
  });

  it("clamps an over-long reason to the vault's limit", async () => {
    const c = await choose(s, p, [], opts(fake({ stop_reason: "end_turn", parsed_output: { choice: "hold", reason: "word ".repeat(100) } }).client));
    expect(Buffer.byteLength(c.reason)).toBeLessThanOrEqual(280);
  });

  it("describes rates history and limits in the prompt", () => {
    const text = describeState(s, p, [
      { t: 1_799_990_000, strategy: 0, rateBps: 360 },
      { t: 1_800_000_000, strategy: 0, rateBps: 349 },
    ]);
    expect(text).toMatch(/largest move 50.00% of the vault/);
    expect(text).toMatch(/recent rates .* 3.60%, .* 3.49%/);
  });
});
