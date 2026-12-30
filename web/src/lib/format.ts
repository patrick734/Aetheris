export const n6 = (v: bigint) => Number(v) / 1e6;
export const n18 = (v: bigint) => Number(v) / 1e18;

export function usd(v: number, digits = 2): string {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function num(v: number, digits = 2): string {
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const pct = (v: number, digits = 2) => `${(v * 100).toFixed(digits)}%`;
export const bps = (b: number) => `${(b / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return h ? `${d}d ${h}h` : `${d} day${d === 1 ? "" : "s"}`;
  if (h > 0) return m ? `${h}h ${m}m` : `${h} hour${h === 1 ? "" : "s"}`;
  return `${m} min`;
}

export function ago(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function stamp(ts: number): string {
  return new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

/** "1,234.5" → base units; null for anything that isn't a positive number. */
export function parseUnitsSafe(text: string, decimals: number): bigint | null {
  const t = text.replace(/,/g, "").trim();
  if (!/^\d*\.?\d*$/.test(t) || t === "" || t === ".") return null;
  const [w, f = ""] = t.split(".");
  if (f.length > decimals) return null;
  const v = BigInt(w || "0") * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
  return v > 0n ? v : null;
}

/** Aave rates are APR in ray; APY with per-second compounding. */
export const rayToApr = (ray: bigint) => Number(ray) / 1e27;
export const aprToApy = (apr: number) => Math.expm1(Math.log1p(apr / 31_536_000) * 31_536_000);
