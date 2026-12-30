"use client";

import { useState } from "react";
import { short } from "@/lib/format";
import { useWallet } from "@/lib/wallet";

export function Connect({ full }: { full?: boolean }) {
  const { address, wallets, connect, disconnect, connecting, error } = useWallet();
  const [open, setOpen] = useState(false);
  if (address)
    return (
      <button className="btn btn-line num !py-2 text-sm" onClick={disconnect} title="Disconnect">
        <span className="dot" /> {short(address)}
      </button>
    );
  return (
    <div className="relative">
      <button
        className={`btn btn-accent !py-2 ${full ? "w-full" : ""}`}
        disabled={connecting}
        onClick={() => (wallets.length > 1 ? setOpen(!open) : connect())}
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
      {open && wallets.length > 1 && (
        <div className="panel absolute right-0 z-30 mt-2 w-60 p-1.5">
          {wallets.map((w) => (
            <button
              key={w.info.uuid}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-panel-2"
              onClick={() => {
                setOpen(false);
                connect(w);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.info.icon} alt="" width={20} height={20} />
              {w.info.name}
            </button>
          ))}
        </div>
      )}
      {error && <p className="mt-2 max-w-xs text-xs text-down">{error}</p>}
    </div>
  );
}
