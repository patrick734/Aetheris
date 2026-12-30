"use client";

import { useState } from "react";
import type { Hash, WalletClient } from "viem";
import { Footer, Nav } from "@/components/Chrome";
import { Connect } from "@/components/Connect";
import { AgentFeed } from "@/components/Live";
import { AllocationBar, Row, Stat, Title, TxNote } from "@/components/ui";
import { erc20Abi, vaultAbi } from "@/lib/abi";
import { ADDR, explorerAddress, USDT0 } from "@/lib/config";
import { useData, useNow } from "@/lib/data";
import { aprToApy, bps, duration, num, parseUnitsSafe, pct, short, stamp, usd } from "@/lib/format";
import { useTx } from "@/lib/tx";
import { useWallet } from "@/lib/wallet";

const COLORS = ["#c8f031", "#3ddc97", "#5ab8ff", "#f5b942", "#c58cff"];

export default function App() {
  const { vault: v, market: m, error } = useData();
  return (
    <>
      <Nav app />
      <main className="mx-auto max-w-7xl px-5 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="label">Vault</div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Aetheris USDT0 Vault</h1>
            {v && (
              <a href={explorerAddress(v.address)} target="_blank" rel="noreferrer" className="num mt-2 inline-block text-sm text-mute hover:text-accent">
                {v.address}
              </a>
            )}
          </div>
          {v && <span className={`pill ${v.paused ? "" : "pill-live"}`}>{v.paused ? "Paused · withdrawals open" : "Live"}</span>}
        </div>

        {v === undefined && !error && <div className="panel mt-8 p-8 text-soft">Reading the vault from Ink…</div>}
        {error && v === undefined && <div className="panel mt-8 p-8 text-down">Couldn&apos;t read Ink: {error}</div>}
        {v === null && <NotDeployed apy={m ? aprToApy(m.supplyApr) : null} room={m?.room ?? null} />}

        {v && (
          <div className="mt-8 space-y-5">
            <div className="panel grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
              <Stat k="Holdings" v={usd(v.totalAssets)} sub={v.depositCap !== null ? `Cap ${usd(v.depositCap, 0)}` : "No deposit cap"} />
              <Stat k="Share price" v={num(v.sharePrice, 6)} sub={`${v.sharePrice >= 1 ? "+" : ""}${pct(v.sharePrice - 1, 3)} since launch`} accent />
              <Stat k="Withdrawable now" v={usd(v.liquidity)} sub="Idle plus what strategies can return" />
              <Stat k="Performance fee" v={bps(v.feeBps)} sub="Only on gains above the last high · max 20%" />
            </div>

            <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
              <div className="space-y-5">
                <Allocation />
                <Strategies />
                <div id="log" className="scroll-mt-24">
                  <AgentFeed limit={50} />
                </div>
              </div>
              <div className="space-y-5">
                <Trade />
                <Limits />
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

function NotDeployed({ apy, room }: { apy: number | null; room: number | null }) {
  return (
    <div className="panel mt-8 p-8">
      <h2 className="text-xl font-semibold">The vault isn&apos;t deployed yet</h2>
      <p className="mt-2 max-w-2xl text-soft">
        Its contracts are written and tested against the real Tydro market on a copy of Ink. Deposits open once it&apos;s deployed and its first strategy has passed the 2-day
        public wait. Follow X for the date.
      </p>
      <div className="mt-6 grid max-w-xl grid-cols-2 gap-6">
        <Stat k="Tydro USDT0 supply APY" v={apy === null ? "…" : pct(apy)} sub="Live from Tydro. Not a vault return." />
        <Stat k="Tydro USDT0 room" v={room === null ? "No cap" : usd(room, 0)} sub="Left under Tydro's supply cap" />
      </div>
    </div>
  );
}

function Allocation() {
  const { vault: v } = useData();
  if (!v) return null;
  const parts = [{ label: "Idle in vault", value: v.idle, color: "#2a303a" }, ...v.strategies.map((s, i) => ({ label: s.name, value: s.assets, color: COLORS[i % COLORS.length] }))];
  return (
    <div className="panel p-6">
      <Title right={<span className="num text-sm text-soft">{usd(v.totalAssets)}</span>}>Where the money is</Title>
      <AllocationBar parts={parts} />
    </div>
  );
}

function Strategies() {
  const { vault: v } = useData();
  const now = useNow(30_000);
  if (!v) return null;
  return (
    <div className="panel overflow-hidden">
      <div className="px-6 pt-6">
        <Title>Strategies</Title>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="label border-y border-edge text-left">
              <th className="px-6 py-2.5 font-normal">Strategy</th>
              <th className="px-3 py-2.5 text-right font-normal">Holds</th>
              <th className="px-3 py-2.5 text-right font-normal">Cap</th>
              <th className="px-3 py-2.5 text-right font-normal">Market APY</th>
              <th className="px-3 py-2.5 text-right font-normal">Can return now</th>
              <th className="px-6 py-2.5 text-right font-normal">Room</th>
            </tr>
          </thead>
          <tbody className="num">
            {v.strategies.map((s) => (
              <tr key={s.id} className="border-b border-edge last:border-0">
                <td className="px-6 py-3.5 font-sans">
                  <a href={explorerAddress(s.adapter)} target="_blank" rel="noreferrer" className="hover:text-accent">
                    {s.name}
                  </a>
                  {!s.active && <span className="pill ml-2">Off</span>}
                </td>
                <td className="px-3 py-3.5 text-right">{usd(s.assets)}</td>
                <td className="px-3 py-3.5 text-right">{bps(s.maxBps)}</td>
                <td className="px-3 py-3.5 text-right">{s.apr === null ? "—" : pct(aprToApy(s.apr))}</td>
                <td className="px-3 py-3.5 text-right">{usd(s.available)}</td>
                <td className="px-6 py-3.5 text-right">{s.capacity === null ? "No cap" : usd(s.capacity, 0)}</td>
              </tr>
            ))}
            {v.strategies.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-6 font-sans text-mute">
                  No strategy is active yet; all money is idle in the vault.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {v.pending.filter((p) => !p.done).length > 0 && (
        <div className="border-t border-edge px-6 py-4 text-sm text-soft">
          {v.pending
            .filter((p) => !p.done)
            .map((p) => (
              <div key={p.id}>
                Proposed strategy{" "}
                <a href={explorerAddress(p.adapter)} target="_blank" rel="noreferrer" className="num text-accent hover:underline">
                  {short(p.adapter)}
                </a>{" "}
                (cap {bps(p.maxBps)}) {p.readyAt > now ? `can be added in ${duration(p.readyAt - now)}` : "has passed its wait and can be added"}.
              </div>
            ))}
        </div>
      )}
      <p className="border-t border-edge px-6 py-3 text-xs text-mute">Market APY is the strategy&apos;s market rate, live; the vault&apos;s return is the share price change above.</p>
    </div>
  );
}

function Limits() {
  const { vault: v } = useData();
  if (!v) return null;
  return (
    <div className="panel p-6">
      <Title>Agent limits, from the contract</Title>
      <Row k="Largest single allocation" v={bps(v.maxMoveBps)} />
      <Row k="Minimum gap between allocations" v={duration(v.minInterval)} />
      <Row k="Always kept idle" v={bps(v.minIdleBps)} />
      <Row k="Wait before a new strategy" v={duration(v.strategyDelay)} />
      <Row k="Deposit cap" v={v.depositCap === null ? "None" : usd(v.depositCap, 0)} />
      <p className="mt-3 text-xs leading-relaxed text-mute">
        The agent can only move money between the vault and the strategies listed here. Withdrawals never pause.
      </p>
    </div>
  );
}

function Trade() {
  const { vault: v, position: me } = useData();
  const { address } = useWallet();
  const { state, run } = useTx();
  const [tab, setTab] = useState<"deposit" | "withdraw">("deposit");
  const [text, setText] = useState("");
  if (!v) return null;
  const amount = parseUnitsSafe(text, 6);
  const busy = state.status === "wallet" || state.status === "pending";
  const maxIn = me ? Math.min(me.wallet, me.maxDeposit ?? Infinity) : 0;
  const maxOut = me?.maxWithdraw ?? 0;
  const value = amount ? Number(amount) / 1e6 : 0;
  const tooMuch = tab === "deposit" ? value > maxIn + 1e-9 : value > maxOut + 1e-9;

  const go = async () => {
    if (!amount || !address || !ADDR.vault) return;
    const vault = ADDR.vault;
    if (tab === "deposit") {
      const steps: { label: string; send: (w: WalletClient) => Promise<Hash> }[] = [];
      if (!me || me.allowance < amount)
        steps.push({
          label: "Approve USDT0",
          send: (w) =>
            w.writeContract({ address: USDT0, abi: erc20Abi, functionName: "approve", args: [vault, amount], account: address, chain: w.chain }),
        });
      steps.push({
        label: "Deposit",
        send: (w) =>
          w.writeContract({ address: vault, abi: vaultAbi, functionName: "deposit", args: [amount, address], account: address, chain: w.chain }),
      });
      if (await run(steps)) setText("");
    } else {
      // "Max" redeems every share, so no dust is left behind
      const all = me && Math.abs(value - maxOut) < 1e-6 && me.maxRedeemRaw === me.sharesRaw;
      const ok = await run([
        {
          label: "Withdraw",
          send: (w) =>
            all
              ? w.writeContract({ address: vault, abi: vaultAbi, functionName: "redeem", args: [me!.sharesRaw, address, address], account: address, chain: w.chain })
              : w.writeContract({ address: vault, abi: vaultAbi, functionName: "withdraw", args: [amount, address, address], account: address, chain: w.chain }),
        },
      ]);
      if (ok) setText("");
    }
  };

  return (
    <div className="panel p-6">
      <div className="flex gap-1 rounded-lg bg-bg p-1">
        {(["deposit", "withdraw"] as const).map((t) => (
          <button key={t} className={`flex-1 rounded-md py-2 text-sm font-semibold capitalize ${tab === t ? "bg-panel-2 text-ink" : "text-mute"}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-5 space-y-2">
        <Row k="Your position" v={me ? usd(me.value) : "—"} />
        <Row k="Your points" v={me ? num(me.points, 1) : "—"} />
      </div>
      <div className="field mt-5 flex items-center gap-3 px-4 py-3">
        <input
          inputMode="decimal"
          placeholder="0.00"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^0-9.]/g, ""))}
          className="num w-full bg-transparent text-2xl outline-none placeholder:text-mute/60"
          aria-label="Amount in USDT0"
        />
        <button className="rounded-md border border-edge-2 px-2 py-1 text-xs text-soft hover:border-soft" onClick={() => setText(String(Math.floor((tab === "deposit" ? maxIn : maxOut) * 1e6) / 1e6))}>
          Max
        </button>
        <span className="num text-sm text-soft">USDT0</span>
      </div>
      <div className="mt-2 text-xs text-mute">
        {tab === "deposit" ? (
          <>Wallet: <span className="num text-soft">{me ? num(me.wallet) : "—"}</span>{v.paused && " · deposits are paused"}</>
        ) : (
          <>Withdrawable: <span className="num text-soft">{me ? num(maxOut) : "—"}</span></>
        )}
      </div>
      <div className="mt-5">
        {address ? (
          <button className="btn btn-accent w-full" disabled={!amount || tooMuch || busy || (tab === "deposit" && v.paused)} onClick={go}>
            {tooMuch ? "More than available" : tab === "deposit" ? "Deposit" : "Withdraw"}
          </button>
        ) : (
          <Connect full />
        )}
      </div>
      <TxNote state={state} />
      <p className="mt-4 text-xs leading-relaxed text-mute">
        Shares rise and fall with the strategies; a loss in a strategy lowers the share price. {v.decisions[0] ? `Last agent move ${stamp(v.decisions[0].time)}.` : ""}
      </p>
    </div>
  );
}
