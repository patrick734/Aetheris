"use client";

import { useEffect, useRef, useState } from "react";
import { useData } from "@/lib/data";
import { bps, duration, num, usd } from "@/lib/format";

const CH = [
  {
    k: "Where it goes",
    t: ["Only where", "it's allowed."],
    d: "Money moves between the vault and strategies the admin approved, and nowhere else. A strategy contract can only send money back to the vault.",
  },
  {
    k: "How far it can go",
    t: ["Limits,", "in the contract."],
    d: "A cap per strategy, a size limit per move, a minimum gap between moves and a share that always stays idle. The agent can't change any of them.",
  },
  {
    k: "Why it moved",
    t: ["Every move,", "with its reason."],
    d: "Each allocation is stored on-chain: when, where, how much, the vault's value after, and the agent's reason in plain words.",
  },
  {
    k: "How you leave",
    t: ["Out, whenever", "there's cash."],
    d: "Withdraw from your own wallet at any time. Nobody can pause withdrawals; if a market is fully borrowed, the cash comes back as it is repaid.",
  },
];

/** Pinned section: the list on the left tracks scroll; the right side shows that chapter. */
export function Chapters() {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    const on = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const p = Math.min(
        0.999,
        Math.max(0, -r.top / (r.height - window.innerHeight)),
      );
      setI(Math.floor(p * CH.length));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  const go = (n: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top:
        top + ((n + 0.5) / CH.length) * (el.offsetHeight - window.innerHeight),
      behavior: "smooth",
    });
  };
  const c = CH[i];
  return (
    <>
      <section
        id="how"
        className="mx-auto max-w-6xl scroll-mt-14 px-5 md:hidden"
      >
        <div className="label">02 — An agent on a short leash</div>
        <h2 className="display mt-5 text-[2.3rem]">
          One deposit,
          <br />
          read four ways.
        </h2>
        <p className="mt-5 text-[0.92rem] leading-relaxed text-soft">
          Most &ldquo;AI vaults&rdquo; ask you to trust the model. Aetheris asks
          you to read the contract: the agent decides, the code decides how far.
        </p>
        {CH.map((x, n) => (
          <div key={x.k} className="hair-t mt-12 pt-8">
            <div className="label">
              0{n + 1} / 04 · {x.k}
            </div>
            <h3 className="display mt-4 text-[2.2rem]">
              {x.t[0]}
              <br />
              {x.t[1]}
            </h3>
            <p className="mt-4 text-[0.95rem] leading-relaxed text-soft">
              {x.d}
            </p>
            <div className="mt-6">
              <Visual i={n} />
            </div>
          </div>
        ))}
      </section>
      <section
        ref={ref}
        id="how-pinned"
        className="relative hidden scroll-mt-14 md:block"
        style={{ height: `${CH.length * 90 + 30}vh` }}
      >
        <div className="sticky top-14 mx-auto grid h-[calc(100vh-3.5rem)] max-w-6xl content-center gap-10 px-5 md:grid-cols-[0.8fr_1.6fr]">
          <div>
            <div className="label">02 — An agent on a short leash</div>
            <h2 className="display mt-5 text-[2.3rem] md:text-[2.8rem]">
              One deposit,
              <br />
              read four ways.
            </h2>
            <p className="mt-5 max-w-sm text-[0.92rem] leading-relaxed text-soft">
              Most &ldquo;AI vaults&rdquo; ask you to trust the model. Aetheris
              asks you to read the contract: the agent decides, the code decides
              how far.
            </p>
            <ul className="mt-9 space-y-4">
              {CH.map((x, n) => (
                <li key={x.k}>
                  <button
                    onClick={() => go(n)}
                    className={`flex items-center gap-3 font-mono text-[0.78rem] tracking-[0.22em] uppercase transition-colors ${n === i ? "text-ink" : "text-mute hover:text-soft"}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 ${n === i ? "bg-ink" : "bg-mute"}`}
                    />
                    {x.k}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="hair-t grid min-h-[420px] gap-8 pt-8 md:grid-cols-[1fr_1.15fr]">
            <div key={`t${i}`} className="animate-[fade_0.5s_ease]">
              <div className="label">
                0{i + 1} / 04 · {c.k}
              </div>
              <h3 className="display mt-5 text-[2.6rem] md:text-[3.1rem]">
                {c.t[0]}
                <br />
                {c.t[1]}
              </h3>
              <p className="mt-5 max-w-sm text-[0.95rem] leading-relaxed text-soft">
                {c.d}
              </p>
            </div>
            <div
              key={`v${i}`}
              className="animate-[fade_0.6s_ease] border-edge md:border-l md:pl-8"
            >
              <Visual i={i} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Visual({ i }: { i: number }) {
  const { vault: v } = useData();
  const live = Boolean(v);
  const lend = v?.strategies[0];
  const total = v?.totalAssets ?? 120_000;
  const idle = v?.idle ?? 30_000;
  const inLend = lend?.assets ?? 90_000;
  const cap = lend?.maxBps ?? 9000;
  const tag = (
    <div className="label mt-8">
      {live ? "Live · read from the vault" : "Example data"}
    </div>
  );

  if (i === 0) {
    const share = total > 0 ? inLend / total : 0;
    return (
      <div>
        <div className="relative mt-6">
          <div className="label mb-2 flex justify-between">
            <span>Idle</span>
            <span>{lend?.name ?? "Tydro USDT0 lending"}</span>
          </div>
          <div className="relative h-16 border border-edge-2">
            <div
              className="halftone absolute inset-y-0 left-0 bg-[#6c6c69]"
              style={{ width: `${(1 - share) * 100}%` }}
            />
            <div
              className="halftone absolute inset-y-0 right-0 bg-ink"
              style={{ width: `${share * 100}%` }}
            />
            <div
              className="absolute -top-6 bottom-0 border-l border-dashed border-warn"
              style={{ left: `${100 - cap / 100}%` }}
            >
              <span className="label absolute -top-0.5 left-2 whitespace-nowrap !text-warn">
                cap {bps(cap)}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-8 flex items-end gap-4">
          <span className="display num text-6xl">{usd(total, 0)}</span>
          <span className="pb-2 text-xs text-mute">in the vault</span>
        </div>
        <div className="mt-3 text-sm text-soft">
          {usd(idle, 0)} idle · {usd(inLend, 0)} lent
        </div>
        {tag}
      </div>
    );
  }
  if (i === 1) {
    const rows: [string, string][] = [
      ["Largest move", bps(v?.maxMoveBps ?? 5000)],
      ["Gap between moves", duration(v?.minInterval ?? 3600)],
      ["Always kept idle", bps(v?.minIdleBps ?? 1000)],
      ["New strategy waits", duration(v?.strategyDelay ?? 172800)],
      ["Performance fee", `${bps(v?.feeBps ?? 0)} · cap 20%`],
    ];
    return (
      <div className="mt-4">
        {rows.map(([k, val]) => (
          <div
            key={k}
            className="hair-b flex items-baseline justify-between py-4"
          >
            <span className="label">{k}</span>
            <span className="num text-lg">{val}</span>
          </div>
        ))}
        {tag}
      </div>
    );
  }
  if (i === 2) {
    const d = v?.decisions[0];
    return (
      <div className="brackets mt-4 border border-edge p-6">
        <div className="flex justify-between">
          <span className="label !text-ink">{d ? d.action : "Allocate"}</span>
          <span className="label">#{d ? d.index : 0}</span>
        </div>
        <p className="mt-4 text-[1.05rem] leading-relaxed">
          {d
            ? d.reason
            : "Tydro USDT0 supply above the 2% floor and the market has room. Lending 50k; 58% stays idle."}
        </p>
        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-edge pt-4">
          <div>
            <div className="label">Amount</div>
            <div className="num mt-1">{usd(d?.amount ?? 50_000, 0)}</div>
          </div>
          <div>
            <div className="label">Vault after</div>
            <div className="num mt-1">
              {usd(d?.totalAssetsAfter ?? 120_000, 0)}
            </div>
          </div>
          <div>
            <div className="label">Share price</div>
            <div className="num mt-1">{num(d?.sharePriceAfter ?? 1, 6)}</div>
          </div>
        </div>
        {d ? tag : <div className="label mt-8">Example data</div>}
      </div>
    );
  }
  return (
    <div className="mt-4">
      <div className="display text-5xl">
        {v ? usd(v.liquidity, 0) : "$120,000"}
      </div>
      <div className="label mt-2">Withdrawable right now</div>
      {(
        [
          ["Who signs", "You"],
          ["Can withdrawals be paused", "Never"],
          ["Where it comes from", "Idle first, then strategies"],
        ] as const
      ).map(([k, val]) => (
        <div
          key={k}
          className="hair-b flex items-baseline justify-between py-4"
        >
          <span className="text-sm text-soft">{k}</span>
          <span className="border border-edge-2 px-2 py-0.5 font-mono text-[0.72rem] tracking-[0.12em] uppercase">
            {val}
          </span>
        </div>
      ))}
      {tag}
    </div>
  );
}
