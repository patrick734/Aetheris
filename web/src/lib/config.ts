import { getAddress, isAddress, type Address } from "viem";
import dep from "./deployment.json";

/** Site settings. Defaults are for Ink mainnet; NEXT_PUBLIC_* variables override them. */
const env = (v: string | undefined) => (v ?? "").trim();
const addr = (v: string | undefined): Address | undefined => (v && isAddress(v) ? getAddress(v) : undefined);
const d = dep as Record<string, string | number | undefined>;

const vercelHost = env(process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL) || env(process.env.VERCEL_PROJECT_PRODUCTION_URL);
export const SITE_URL = (env(process.env.NEXT_PUBLIC_SITE_URL) || (vercelHost ? `https://${vercelHost}` : "") || "http://localhost:3000").replace(/\/+$/, "");
export const CHAIN_ID = 57073;
export const RPC_URL = env(process.env.NEXT_PUBLIC_RPC_URL) || "https://rpc-gel.inkonchain.com";
/** Always Ink mainnet: used for market data (Tydro's live rate) even when RPC_URL points at a test fork. */
export const MAINNET_RPC_URL = env(process.env.NEXT_PUBLIC_MAINNET_RPC_URL) || "https://rpc-gel.inkonchain.com";
export const EXPLORER_URL = (env(process.env.NEXT_PUBLIC_EXPLORER_URL) || "https://explorer.inkonchain.com").replace(/\/+$/, "");
export const X_URL = env(process.env.NEXT_PUBLIC_X_URL) || "https://x.com/AetherisOnInk";
export const HOOKIT_URL = env(process.env.NEXT_PUBLIC_HOOKIT_URL) || "https://hookit.fun";
/** Set once $AER is live on hookit.fun. */
export const AER_TOKEN = addr(env(process.env.NEXT_PUBLIC_AER));

export const USDT0: Address = "0x0200C29006150606B650577BBE7B6248F58470c1";
/** Tydro (Aave v3 on Ink), from Aave's address book; checked on-chain. */
export const TYDRO = {
  pool: "0x2816cf15F6d2A220E789aA011D5EE4eB6c47FEbA" as Address,
  aUSDT0: "0x99cBF1Ff4527675Ed3301671105C9F7748fb8a04" as Address,
};

export const ADDR = {
  vault: addr(env(process.env.NEXT_PUBLIC_VAULT)) ?? addr(d.AetherisVault as string | undefined),
};
export const VAULT_LIVE = Boolean(ADDR.vault);
export const DEPLOY_BLOCK = BigInt(Number(env(process.env.NEXT_PUBLIC_DEPLOY_BLOCK) || d.deployBlock || 0));

export const explorerAddress = (a: string) => `${EXPLORER_URL}/address/${a}`;
export const explorerTx = (h: string) => `${EXPLORER_URL}/tx/${h}`;
