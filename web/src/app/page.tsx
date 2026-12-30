import Link from "next/link";
import { Aether } from "@/components/Aether";
import { Chapters } from "@/components/Chapters";
import { Arrow, Footer, Nav } from "@/components/Chrome";
import { Kinetic } from "@/components/Kinetic";
import { AgentFeed, LiveStrip, Readout, TydroBox } from "@/components/Live";
import { Mark } from "@/components/Logo";
import { Waitlist } from "@/components/Waitlist";
import { HOOKIT_URL, X_URL } from "@/lib/config";
import { STRATEGIES } from "@/lib/strategies";

function Cell({ k, t, d, children, className = "" }: { k: string; t: [string, string]; d: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={`border-edge p-8 md:p-10 ${className}`}>
      <div className="label">{k}</div>
      <h3 className="display mt-5 text-[1.9rem]">
        {t[0]}
        <br />
        {t[1]}
      </h3>
      <p className="mt-4 max-w-sm text-[0.88rem] leading-relaxed text-soft">{d}</p>
      {children}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        {/* hero */}
        <section className="relative h-[calc(100vh-3.5rem)] min-h-[640px] overflow-hidden">
          <div className="absolute inset-0">
            <Aether level={0.72} amp={0.1} />
          </div>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[62%] bg-gradient-to-r from-bg via-bg/70 to-transparent" />
          <div className="absolute right-5 top-6 hidden md:block">
            <Readout />
          </div>
          <div className="relative mx-auto flex h-full max-w-6xl flex-col justify-center px-5 pb-24">
            <div className="label">Strategy vaults, built on Ink</div>
            <h1 className="display mt-6 text-[3.4rem] sm:text-[5rem] md:text-[6.6rem]">
              Deposit once.
              <br />
              <span className="text-[#7a7a77]">Let it work.</span>
            </h1>
            <div className="label mt-8 flex flex-wrap items-center gap-4">
              <span>USDT0 vault</span>
              <span className="h-px w-8 bg-edge-2" />
              <span>2-day strategy wait</span>
              <span className="h-px w-8 bg-edge-2" />
              <span>Every move on-chain</span>
            </div>
            <p className="mt-7 max-w-md text-[0.98rem] leading-relaxed text-soft">
              Aetheris is an AI strategy vault on Ink. Deposit USDT0; the agent puts it to work across Ink&apos;s markets, starting with Tydro lending, inside limits written into
              the contract.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-7">
              <Link href="/app" className="cta">
                <span>Open vault</span>
                <span>
                  <Arrow />
                </span>
              </Link>
              <a href="#why" className="ulink text-ink">
                How it works
              </a>
            </div>
          </div>
          <a href="#why" className="label absolute bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap border border-edge-2 bg-bg/70 px-4 py-2.5 !text-ink backdrop-blur">
            Scroll to see how ↓
          </a>
        </section>

        {/* statement */}
        <section id="why" className="mx-auto max-w-6xl scroll-mt-14 px-5 pt-32 text-center">
          <div className="label">01 — Why now</div>
          <h2 className="display mx-auto mt-6 max-w-4xl text-[2.6rem] md:text-[4rem]">
            Ink has the markets.
            <br />
            <span className="text-[#7a7a77]">Nobody has time to run them.</span>
          </h2>
          <div className="mx-auto mt-14 grid max-w-4xl gap-px border border-edge bg-edge text-left md:grid-cols-2">
            <div className="bg-bg p-8">
              <div className="label">The markets</div>
              <p className="mt-3 text-[0.92rem] leading-relaxed text-soft">
                Tydro lending, Nado perps, xStocks. Rates move by the hour, caps fill up, funding flips. Keeping money in the right place is a full-time job.
              </p>
            </div>
            <div className="bg-bg p-8">
              <div className="label">The vault</div>
              <p className="mt-3 text-[0.92rem] leading-relaxed text-soft">
                One deposit. The agent watches the markets and moves money between approved strategies, and the contract stops it from going further than you agreed to.
              </p>
            </div>
          </div>
          <div className="mx-auto mt-14 max-w-6xl text-left">
            <LiveStrip />
          </div>
        </section>

        <div className="mt-32">
          <Chapters />
        </div>

        {/* grid */}
        <section className="mx-auto mt-24 max-w-6xl px-5">
          <div className="grid border border-edge md:grid-cols-2">
            <div className="bg-paper p-8 text-[#0a0a0a] md:p-10">
              <div className="label !text-[#55554f]">Written into the vault</div>
              <div className="display mt-5 text-[4.2rem] md:text-[5rem]">2 days</div>
              <p className="mt-4 max-w-sm text-[0.88rem] leading-relaxed text-[#2a2a27]">
                Every new strategy is proposed in public and waits 48 hours before it can receive a dollar. If you don&apos;t like what&apos;s coming, you have two days to leave.
              </p>
              <Link href="/terms" className="ulink mt-8 inline-block">
                Read the rules
              </Link>
            </div>
            <div className="relative min-h-[300px] overflow-hidden border-edge md:border-l">
              <div className="absolute inset-0 opacity-50">
                <Aether bands={2} density={6} level={0.62} />
              </div>
              <div className="absolute inset-0 grid place-items-center">
                <div className="halftone text-ink">
                  <Mark size={190} />
                </div>
              </div>
            </div>
            <div className="hair-t grid place-items-center p-10">
              <TydroBox />
            </div>
            <Cell k="Bounded" t={["It moves money.", "It can't take it."]} d="The agent's wallet can move money into and out of approved strategies. It can't take shares, can't send USDT0 anywhere else, and can't change its own limits." className="hair-t md:border-l" />
            <Cell k="Transparent" t={["Read the log,", "not a promise."]} d="Every move is stored in the vault with its reason. The site reads it straight from Ink; so can anyone else." className="hair-t" />
            <Cell k="Roadmap" t={["Tydro first.", "Nado after."]} d="Stable Lending on Tydro has contracts, tested against the real market. Delta-neutral and funding strategies on Nado come next, each through the 2-day wait." className="hair-t md:border-l">
              <a href={X_URL} target="_blank" rel="noreferrer" className="ulink mt-7 inline-block text-ink">
                Follow for early access
              </a>
            </Cell>
          </div>
        </section>

        {/* strategies */}
        <section id="strategies" className="mx-auto mt-32 max-w-6xl scroll-mt-20 px-5">
          <div className="label">03 — Strategies</div>
          <h2 className="display mt-5 text-[2.4rem] md:text-[3.2rem]">One vault. Added one at a time.</h2>
          <div className="mt-10 border-t border-edge">
            {STRATEGIES.map((s, n) => (
              <div key={s.key} className="hair-b grid gap-3 py-7 md:grid-cols-[3rem_1.1fr_0.7fr_2fr_auto] md:items-baseline">
                <span className="num text-sm text-mute">0{n + 1}</span>
                <span className="text-xl tracking-tight">{s.name}</span>
                <span className="label">{s.venue}</span>
                <span className="text-[0.88rem] leading-relaxed text-soft">{s.what}</span>
                <span className={`label border px-2 py-1 ${s.status === "contracts" ? "border-ink !text-ink" : "border-edge-2"}`}>{s.status === "contracts" ? "Contracts ready" : "Planned"}</span>
              </div>
            ))}
          </div>
        </section>

        {/* log + aer */}
        <section id="aer" className="mx-auto mt-32 grid max-w-6xl scroll-mt-20 gap-10 px-5 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <div className="label">04 — $AER and points</div>
            <h2 className="display mt-5 text-[2.4rem] md:text-[3.2rem]">
              Early is counted.
              <br />
              <span className="text-[#7a7a77]">By the vault itself.</span>
            </h2>
            <p className="mt-6 max-w-md text-[0.92rem] leading-relaxed text-soft">
              Points accrue on-chain to every share holder, about 1 point per $1 per day. Early depositors receive an $AER allocation from them; the conversion is announced before
              it happens.
            </p>
            <p className="mt-4 max-w-md text-[0.92rem] leading-relaxed text-soft">
              $AER launches on{" "}
              <a href={HOOKIT_URL} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
                hookit.fun
              </a>
              , on Ink; the date isn&apos;t set. Governance over vault settings and fee-sharing staking are planned, not built.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-7">
              <Link href="/points" className="cta">
                <span>Your points</span>
                <span>
                  <Arrow />
                </span>
              </Link>
            </div>
          </div>
          <AgentFeed limit={4} />
        </section>

        <div className="mt-32">
          <Kinetic />
        </div>

        <section id="waitlist" className="mx-auto max-w-3xl scroll-mt-20 px-5 pt-28 text-center">
          <div className="label">05 — Be early</div>
          <h2 className="display mt-5 text-[2.4rem] md:text-[3.2rem]">Hear when it opens.</h2>
          <p className="mx-auto mt-4 max-w-md text-soft">When the vault takes deposits, and when $AER launches.</p>
          <div className="mt-9">
            <Waitlist />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
