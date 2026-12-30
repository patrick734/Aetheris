import Link from "next/link";
import { Footer, Nav } from "@/components/Chrome";
import { AgentFeed, LiveStrip } from "@/components/Live";
import { Waitlist } from "@/components/Waitlist";
import { HOOKIT_URL, X_URL } from "@/lib/config";
import { STRATEGIES } from "@/lib/strategies";

const PILLARS = [
  ["Deposit once. Let the agent work.", "One USDT0 deposit gets you vault shares. The agent decides where the money sits; you can withdraw whenever there is liquidity."],
  ["Built for Ink's own protocols.", "Tydro lending first, Nado perps and xStocks next. One position instead of five dashboards."],
  ["Every move on-chain, with its reason.", "The contract stores each allocation, its size, the vault's value after it and the agent's reason. Anyone can read the full log."],
  ["Hard limits, in code.", "The agent can't send money anywhere but approved strategies, can't exceed their caps, and new strategies wait two days in public first."],
];

const LIMITS = [
  ["Where money can go", "Only the vault and strategies the admin approved. Strategy contracts can only send money back to the vault."],
  ["New strategies", "Proposed in public, usable only after a 2-day wait, so depositors can leave first."],
  ["Per strategy", "A cap on its share of the vault. Caps can be lowered at once, never raised past what was proposed."],
  ["Per move", "A size limit and a minimum gap between allocations, and a share of the vault always stays idle for withdrawals."],
  ["If something breaks", "The guardian can pause deposits and the agent and pull money back from a strategy. Withdrawals never pause."],
  ["Fees", "A performance fee on gains above the previous high, capped at 20% in the contract. It starts at 0%."],
];

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <section className="relative overflow-hidden">
          <div className="grid-bg pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pt-20 pb-16 lg:grid-cols-[1.1fr_1fr] lg:pt-28">
            <div>
              <span className="pill pill-live">
                <span className="dot dot-live" /> Built on Ink
              </span>
              <h1 className="mt-6 text-[2.4rem] leading-[1.05] font-semibold tracking-[-0.03em] md:text-[3.3rem]">
                AI that puts your capital to work on Ink.
                <span className="block text-soft">Inside limits it can&apos;t break.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-soft">
                Deposit USDT0 once. The Aetheris agent moves it between approved strategies, starting with Tydro lending. Every move is stored on-chain with its reason.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/app" className="btn btn-accent">
                  Open the vault
                </Link>
                <a href="#waitlist" className="btn btn-line">
                  Join the waitlist
                </a>
              </div>
            </div>
            <div className="self-start">
              <AgentFeed limit={4} />
            </div>
          </div>
          <div className="relative mx-auto max-w-7xl px-5">
            <LiveStrip />
          </div>
        </section>

        <section className="mx-auto mt-24 max-w-7xl px-5">
          <div className="grid gap-px overflow-hidden rounded-[14px] border border-edge bg-edge md:grid-cols-2 xl:grid-cols-4">
            {PILLARS.map(([t, d], i) => (
              <div key={t} className="bg-panel p-6">
                <div className="num text-sm text-accent">0{i + 1}</div>
                <h3 className="mt-3 text-lg font-semibold tracking-tight">{t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-soft">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="strategies" className="mx-auto mt-24 max-w-7xl scroll-mt-24 px-5">
          <div className="label">Strategies</div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">One vault. Strategies added one at a time.</h2>
          <p className="mt-3 max-w-2xl text-soft">
            Stable Lending has contracts, tested against the real Tydro market. The others are on the roadmap and say so; each goes through the same 2-day public wait when it
            arrives.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {STRATEGIES.map((s) => (
              <div key={s.key} className={`panel p-6 ${s.status === "planned" ? "opacity-80" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold">{s.name}</h3>
                  <span className={`pill ${s.status === "contracts" ? "pill-live" : ""}`}>{s.status === "contracts" ? "Contracts ready" : "Planned"}</span>
                </div>
                <div className="label mt-2">{s.venue}</div>
                <p className="mt-3 text-sm leading-relaxed text-soft">{s.what}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-24 max-w-7xl px-5">
          <div className="label">What bounds the agent</div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">The rules live in the contract, not in a promise.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {LIMITS.map(([t, d]) => (
              <div key={t} className="panel p-6">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-soft">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="aer" className="mx-auto mt-24 grid max-w-7xl scroll-mt-24 gap-6 px-5 lg:grid-cols-2">
          <div className="panel p-8">
            <div className="label">$AER</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">Aetheris&apos;s token</h2>
            <p className="mt-4 leading-relaxed text-soft">
              $AER launches on{" "}
              <a href={HOOKIT_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                hookit.fun
              </a>
              , on Ink. The date isn&apos;t set yet; it will be announced on{" "}
              <a href={X_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                X
              </a>
              . Planned: governance over vault settings, and staking that shares in the vault&apos;s fees. Neither is built yet; both will be announced with their contracts.
            </p>
          </div>
          <div className="panel p-8">
            <div className="label">Points</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">Counted by the vault itself</h2>
            <p className="mt-4 leading-relaxed text-soft">
              Points accrue on-chain to every share holder: about 1 point per $1 in the vault per day. Early depositors will receive an $AER allocation from them; the
              conversion is announced before it happens.
            </p>
            <Link href="/points" className="btn btn-line mt-6">
              See your points
            </Link>
          </div>
        </section>

        <section id="waitlist" className="mx-auto mt-24 max-w-3xl scroll-mt-24 px-5 text-center">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Be early.</h2>
          <p className="mx-auto mt-3 max-w-xl text-soft">Get word when the vault opens and when $AER launches.</p>
          <div className="mt-8">
            <Waitlist />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
