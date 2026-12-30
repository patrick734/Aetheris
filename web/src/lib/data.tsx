"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { loadMarket, loadPosition, loadVault, type Market, type Position, type Vault } from "./vault";
import { useWallet } from "./wallet";

type Data = { vault: Vault | null | undefined; market: Market | null; position: Position | null; error: string | null; refresh: () => Promise<void> };
const Ctx = createContext<Data | null>(null);
const EVERY = 20_000;

export function DataProvider({ children }: { children: ReactNode }) {
  const { address } = useWallet();
  const [vault, setVault] = useState<Vault | null | undefined>(undefined);
  const [market, setMarket] = useState<Market | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [v, m, p] = await Promise.allSettled([loadVault(), loadMarket(), address ? loadPosition(address) : Promise.resolve(null)]);
    if (v.status === "fulfilled") setVault(v.value);
    if (m.status === "fulfilled") setMarket(m.value);
    if (p.status === "fulfilled") setPosition(p.value);
    const failed = [v, m, p].find((x) => x.status === "rejected") as PromiseRejectedResult | undefined;
    setError(failed ? String((failed.reason as Error)?.message ?? failed.reason).slice(0, 200) : null);
  }, [address]);

  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    refresh();
    const t = setInterval(() => latest.current(), EVERY);
    return () => clearInterval(t);
  }, [refresh]);

  return <Ctx.Provider value={{ vault, market, position, error, refresh }}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const d = useContext(Ctx);
  if (!d) throw new Error("useData outside DataProvider");
  return d;
}

/** Wall-clock seconds, ticking. */
export function useNow(every = 1000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}
