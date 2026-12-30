import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getAddress, type Address } from "viem";

const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, "..");

/** Reads KEY=VALUE lines from agent/.env (if present) without overriding the real environment. */
function loadDotEnv(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trimStart().startsWith("#")) continue;
    const [, k, raw] = m;
    if (process.env[k!] === undefined) process.env[k!] = raw!.replace(/^["']|["']$/g, "");
  }
}

export type Config = ReturnType<typeof loadConfig>;

function num(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number, got "${v}"`);
  return n;
}

function vaultFromDeployments(): Address | undefined {
  const file = resolve(root, "../contracts/deployments/57073.json");
  if (!existsSync(file)) return undefined;
  const d = JSON.parse(readFileSync(file, "utf8")) as { AetherisVault?: string };
  return d.AetherisVault ? getAddress(d.AetherisVault) : undefined;
}

export function loadConfig(argv: string[] = process.argv.slice(2)) {
  loadDotEnv(resolve(root, ".env"));
  const vault = process.env.VAULT_ADDRESS ? getAddress(process.env.VAULT_ADDRESS) : vaultFromDeployments();
  if (!vault) throw new Error("No vault address: set VAULT_ADDRESS or keep contracts/deployments/57073.json");

  const live = argv.includes("--live") || process.env.AGENT_LIVE === "1";
  return {
    rpcUrl: process.env.RPC_URL ?? "https://rpc-gel.inkonchain.com",
    chainId: num("CHAIN_ID", 57073),
    vault,
    live,
    once: argv.includes("--once"),
    /** Seconds between checks. */
    interval: num("INTERVAL_SECONDS", 900),
    /** Keep this share of the vault idle for withdrawals (never below the vault's own minimum). */
    targetIdleBps: num("TARGET_IDLE_BPS", 1500),
    /** Below this supply APR (in bps) the agent stops adding and brings money back. */
    minRateBps: num("MIN_RATE_BPS", 100),
    /** Smallest move worth a transaction, in whole asset units. */
    minMove: num("MIN_MOVE", 50),
    /** After Claude chooses to hold, don't ask again for this long unless the options change. */
    holdRecheck: num("HOLD_RECHECK_SECONDS", 6 * 3600),
    /** Below this ETH balance the agent warns that it may not be able to pay gas. */
    minGasEth: num("MIN_GAS_ETH", 0.0005),
    keystorePath: process.env.KEYSTORE_PATH,
    keystorePassword: process.env.KEYSTORE_PASSWORD,
    keystorePasswordFile: process.env.KEYSTORE_PASSWORD_FILE,
    /** Address used for dry-run simulations when no keystore is loaded. */
    agentAddress: process.env.AGENT_ADDRESS ? getAddress(process.env.AGENT_ADDRESS) : undefined,
    model: process.env.CLAUDE_MODEL ?? "claude-opus-5-6",
    effort: (process.env.CLAUDE_EFFORT ?? "medium") as "low" | "medium" | "high" | "xhigh" | "max",
    useClaude: process.env.USE_CLAUDE !== "0",
    stateFile: process.env.STATE_FILE ?? resolve(root, "data/state.json"),
  };
}
