import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { createPublicClient, createWalletClient, defineChain, formatEther, formatUnits, http, type Account, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { vaultAbi } from "./abi.js";
import { choose, type RateSample } from "./brain.js";
import { loadConfig, type Config } from "./config.js";
import { send, simulate } from "./execute.js";
import { loadKeystore } from "./keystore.js";
import { plan, type Move } from "./policy.js";
import { readState } from "./state.js";

interface Memory {
  rates: RateSample[];
  /** Options Claude last chose to hold on, and when; avoids asking again about the same situation every run. */
  hold?: { at: number; key: string };
  log: { at: number; choice: string; source: string; reason: string; tx?: string }[];
}

function loadMemory(file: string): Memory {
  if (!existsSync(file)) return { rates: [], log: [] };
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Memory;
  } catch {
    return { rates: [], log: [] };
  }
}

function saveMemory(file: string, m: Memory) {
  mkdirSync(dirname(file), { recursive: true });
  m.rates = m.rates.slice(-500);
  m.log = m.log.slice(-200);
  writeFileSync(file, JSON.stringify(m, null, 2));
}

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

export async function tick(cfg: Config, signer: Account | undefined) {
  const chain = defineChain({ id: cfg.chainId, name: "Ink", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [cfg.rpcUrl] } } });
  const pub = createPublicClient({ chain, transport: http(cfg.rpcUrl, { retryCount: 3 }) });
  const s = await readState(pub, cfg.vault);
  const mem = loadMemory(cfg.stateFile);
  for (const st of s.strategies) if (st.rateBps !== null) mem.rates.push({ t: s.now, strategy: st.id, rateBps: st.rateBps });

  const f = (x: bigint) => `${formatUnits(x, s.decimals)} ${s.symbol}`;
  log(`vault ${cfg.vault} total ${f(s.totalAssets)} idle ${f(s.idle)} strategies ${s.strategies.length}${s.paused ? " PAUSED" : ""}`);
  for (const st of s.strategies) log(`  #${st.id} ${st.name} holds ${f(st.assets)} rate ${st.rateBps === null ? "?" : st.rateBps / 100 + "%"} room ${st.capacity > 10n ** 30n ? "∞" : f(st.capacity)}`);

  const p = plan(s, cfg);
  for (const n of p.notes) log(`  note: ${n}`);
  const moves = p.candidates.filter((c): c is Move => c.kind !== "hold");
  if (moves.length === 0) {
    log(`hold: ${p.fallback.why}`);
    saveMemory(cfg.stateFile, mem);
    return;
  }

  // Same options, with amounts rounded to 1% of the vault, count as the same situation (interest alone shouldn't trigger a new ask).
  const key = p.candidates.map((c) => (c.kind === "hold" ? c.id : `${c.id}:${(c.amount * 100n) / s.totalAssets}`)).join(",");
  const required = moves.some((m) => m.required);
  if (!required && mem.hold && mem.hold.key === key && s.now - mem.hold.at < cfg.holdRecheck) {
    log(`hold: same options as Claude's last hold (${Math.round((s.now - mem.hold.at) / 60)} min ago); checking again later.`);
    saveMemory(cfg.stateFile, mem);
    return;
  }

  const choice = await choose(s, p, mem.rates, cfg.useClaude ? { model: cfg.model, effort: cfg.effort } : null);
  if (choice.note) log(`  ${choice.note} Using the rule-based pick.`);
  log(`choice (${choice.source}): ${choice.candidate.id} — ${choice.reason}`);

  if (choice.candidate.kind === "hold") {
    mem.hold = { at: s.now, key };
    mem.log.push({ at: s.now, choice: "hold", source: choice.source, reason: choice.reason });
    saveMemory(cfg.stateFile, mem);
    return;
  }
  delete mem.hold;
  const move = choice.candidate;

  const from: Address | undefined = signer?.address ?? cfg.agentAddress;
  if (!cfg.live || !signer) {
    if (from) {
      try {
        await simulate(pub, cfg.vault, from, move, choice.reason);
        log(`dry run: ${move.kind} ${f(move.amount)} on #${move.strategy} would succeed from ${from}. Run with --live to send it.`);
      } catch (e) {
        log(`dry run: ${(e as Error).message} (from ${from})`);
      }
    } else log(`dry run: would ${move.kind} ${f(move.amount)} on #${move.strategy}. Set KEYSTORE_PATH or AGENT_ADDRESS to simulate it.`);
    mem.log.push({ at: s.now, choice: move.id, source: choice.source, reason: choice.reason });
    saveMemory(cfg.stateFile, mem);
    return;
  }

  const role = await pub.readContract({ address: cfg.vault, abi: vaultAbi, functionName: "AGENT_ROLE" });
  if (!(await pub.readContract({ address: cfg.vault, abi: vaultAbi, functionName: "hasRole", args: [role, signer.address] })))
    throw new Error(`${signer.address} doesn't have AGENT_ROLE on the vault yet. The admin must grant it first.`);
  const gas = await pub.getBalance({ address: signer.address });
  if (Number(formatEther(gas)) < cfg.minGasEth) log(`  warning: agent wallet has only ${formatEther(gas)} ETH for gas.`);

  const wallet = createWalletClient({ chain, transport: http(cfg.rpcUrl) });
  const sent = await send(pub, wallet, signer, cfg.vault, move, choice.reason);
  log(`sent ${move.kind} ${f(move.amount)} on #${move.strategy}: ${sent.hash} ${sent.status} (block ${sent.block})`);
  mem.log.push({ at: s.now, choice: move.id, source: choice.source, reason: choice.reason, tx: sent.hash });
  saveMemory(cfg.stateFile, mem);
  if (sent.status !== "success") throw new Error(`Transaction ${sent.hash} reverted`);
}

async function main() {
  const cfg = loadConfig();
  let signer: Account | undefined;
  if (cfg.keystorePath) {
    signer = privateKeyToAccount(loadKeystore(cfg.keystorePath, { value: cfg.keystorePassword, file: cfg.keystorePasswordFile }));
    log(`agent wallet ${signer.address}`);
  }
  if (cfg.live && !signer) throw new Error("--live needs KEYSTORE_PATH and its password");
  log(`${cfg.live ? "LIVE" : "dry run"} · ${cfg.useClaude ? `Claude ${cfg.model} (${cfg.effort})` : "rules only"} · every ${cfg.interval}s`);

  for (;;) {
    try {
      await tick(cfg, signer);
    } catch (e) {
      log(`error: ${(e as Error).message}`);
      if (cfg.once) process.exitCode = 1;
    }
    if (cfg.once) break;
    await new Promise((r) => setTimeout(r, cfg.interval * 1000));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
