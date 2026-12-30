"use client";

import Link from "next/link";
import { useData, useNow } from "@/lib/data";
import { aprToApy, ago, num, pct, usd } from "@/lib/format";

/** Live numbers from Ink: the vault once it's deployed, Tydro's market always. */
export function LiveStrip() {
  const { vault: v, market: m } = useData();
  const cells: [string, string, string?][] = [
    ["Tydro USDT0 supply APY", m ? pct(aprToApy(m.supplyApr)) : "…", "Tydro's rate, live. Not a vault return."],
    ["Tydro USDT0 room", m ? (m.room === null ? "No cap" : usd(m.room, 0)) : "…", m && m.cap ? `Supply cap ${usd(m.cap, 0)}` : undefined],
    ["Vault holdings", v ? usd(v.totalAssets) : v === null ? "Not deployed" : "…", v ? `Share price ${num(v.sharePrice, 6)}` : undefined],
    ["Agent decisions", v ? String(v.decisionCount) : v === null ? "—" : "…", "Each one stored on-chain"],
  ];
  return (
    <div className="panel grid grid-cols-2 divide-edge md:grid-cols-4 md:divide-x">
      {cells.map(([k, val, sub]) => (
        <div key={k} className="p-5">
          <div className="label">{k}</div>
          <div className="num mt-2 text-2xl">{val}</div>
          {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
        </div>
      ))}
    </div>
  );
}

export function AgentFeed({ limit = 6 }: { limit?: number }) {
  const { vault: v } = useData();
  const now = useNow(10_000);
  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-edge px-5 py-3">
        <span className="label inline-flex items-center gap-2">
          <span className="dot dot-live" /> Agent decision log
        </span>
        <span className="label">on-chain</span>
      </div>
      <div className="num divide-y divide-edge text-[0.82rem]">
        {v && v.decisions.length > 0 ? (
          v.decisions.slice(0, limit).map((d) => (
            <div key={d.index} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-5 py-3.5">
              <span className={d.action === "Allocate" ? "text-accent" : d.action === "Emergency" ? "text-down" : "text-warn"}>
                {d.action.toUpperCase().padEnd(10, " ")}
              </span>
              <span className="text-right text-mute">
                #{d.index} · {ago(now - d.time)}
              </span>
              <span className="col-span-2 font-sans text-[0.9rem] leading-snug text-soft">{d.reason || "No reason given."}</span>
              <span className="col-span-2 text-xs text-mute">
                {usd(d.amount)} · vault {usd(d.totalAssetsAfter)} · price {num(d.sharePriceAfter, 6)}
              </span>
            </div>
          ))
        ) : (
          <div className="px-5 py-10 text-center font-sans text-sm text-mute">
            {v === null ? "The log fills in as soon as the vault is live and the agent makes its first move." : v ? "No moves yet." : "Reading Ink…"}
          </div>
        )}
      </div>
      {v && v.decisions.length > limit && (
        <Link href="/app#log" className="block border-t border-edge px-5 py-3 text-center text-sm text-soft hover:text-ink">
          Full log →
        </Link>
      )}
    </div>
  );
}

/** Small live readout in the hero's corner, read from Ink. */
export function Readout() {
  const { vault: v, market: m } = useData();
  return (
    <div className="label space-y-1.5 text-right leading-none">
      <div>
        <span className="mr-2 inline-block h-1.5 w-1.5 bg-up align-middle" />
        Live · Ink
      </div>
      <div>
        Tydro USDT0 APY <span className="text-ink">{m ? pct(aprToApy(m.supplyApr)) : "…"}</span>
      </div>
      <div>
        Agent decisions <span className="text-ink">{v ? v.decisionCount : v === null ? "—" : "…"}</span>
      </div>
    </div>
  );
}

/** Tydro's live USDT0 rate, in a bracketed box. */
export function TydroBox() {
  const { market: m } = useData();
  return (
    <div className="brackets w-full max-w-xs border border-edge p-8 text-center">
      <div className="label">Tydro USDT0 supply APY</div>
      <div className="display num mt-4 text-6xl">{m ? pct(aprToApy(m.supplyApr)) : "…"}</div>
      <div className="label mt-4">{m ? (m.room === null ? "No supply cap" : m.room > 0 ? `${usd(m.room, 0)} room left` : "Market full · at its cap") : "Reading Ink"}</div>
      <p className="mt-4 text-xs leading-relaxed text-mute">Live from Tydro. The market&apos;s rate, not a vault return.</p>
    </div>
  );
}
