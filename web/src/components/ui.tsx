import type { ReactNode } from "react";
import type { TxState } from "@/lib/tx";
import { explorerTx } from "@/lib/config";

export function Stat({ k, v, sub, accent }: { k: string; v: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div>
      <div className="label">{k}</div>
      <div className={`num mt-1.5 text-2xl ${accent ? "text-accent" : ""}`}>{v}</div>
      {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
    </div>
  );
}

export function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-edge py-2.5 text-sm last:border-0">
      <span className="text-soft">{k}</span>
      <span className="num text-right">{v}</span>
    </div>
  );
}

export function Title({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="label !text-soft">{children}</h2>
      {right}
    </div>
  );
}

export function TxNote({ state }: { state: TxState }) {
  if (state.status === "idle") return null;
  const text =
    state.status === "wallet" ? `${state.label}: confirm in your wallet…` : state.status === "pending" ? `${state.label}: waiting for Ink…` : state.status === "done" ? "Done." : state.message;
  return (
    <p className={`mt-3 text-sm ${state.status === "error" ? "text-down" : state.status === "done" ? "text-up" : "text-soft"}`}>
      {text}{" "}
      {state.hash && (
        <a href={explorerTx(state.hash)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          View
        </a>
      )}
    </p>
  );
}

/** Horizontal bar of where the vault's money is. */
export function AllocationBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-panel-2">
        {total > 0 && parts.map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-soft">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
            {p.label} <span className="num text-ink">{total > 0 ? `${((p.value / total) * 100).toFixed(1)}%` : "0%"}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
