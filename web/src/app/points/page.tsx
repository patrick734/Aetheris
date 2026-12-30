"use client";

import { Footer, Nav } from "@/components/Chrome";
import { Connect } from "@/components/Connect";
import { Stat } from "@/components/ui";
import { useData } from "@/lib/data";
import { num, pct } from "@/lib/format";
import { useWallet } from "@/lib/wallet";

export default function Points() {
  const { vault: v, position: me } = useData();
  const { address } = useWallet();
  const share = me && v && v.totalPoints > 0 ? me.points / v.totalPoints : null;
  return (
    <>
      <Nav app />
      <main className="mx-auto max-w-4xl px-5 pt-12">
        <div className="label">Points</div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Points, counted by the vault</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-soft">
          The vault contract adds points to every share holder each second: shares held × time. At launch one share is about $1, so that&apos;s about 1 point per $1 per day.
          Moving shares moves their future points with them; points already earned stay.
        </p>

        <div className="panel mt-8 p-7">
          {v === null ? (
            <p className="text-soft">Points start when the vault is live and the first deposit is made.</p>
          ) : !address ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-soft">Connect to see your points.</p>
              <Connect />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              <Stat k="Your points" v={me ? num(me.points, 1) : "…"} accent />
              <Stat k="Share of all points" v={share === null ? "—" : pct(share, 3)} />
              <Stat k="All points" v={v ? num(v.totalPoints, 0) : "…"} />
            </div>
          )}
        </div>

        <div className="panel mt-5 p-7">
          <h2 className="font-semibold">From points to $AER</h2>
          <p className="mt-2 text-sm leading-relaxed text-soft">
            Early depositors receive an $AER allocation based on their points. The conversion rate and the snapshot time will be announced before anything is converted. Points
            are not a token, can&apos;t be traded, and have no value on their own.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
