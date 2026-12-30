"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Aether } from "./Aether";
import { Arrow } from "./Chrome";
import { X_URL } from "@/lib/config";

/** Giant words that slide into place as the section scrolls, with facts in the corners. */
export function Kinetic() {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setP(Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight))));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const ease = (a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const a = ease(0, 0.35), b = ease(0.2, 0.6), c = ease(0.4, 0.85);
  return (
    <section ref={ref} className="relative" style={{ height: "230vh" }}>
      <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-hidden">
        <div className="absolute inset-x-0 bottom-[10%] h-[45%] opacity-90">
          <Aether bands={1} density={8} />
        </div>
        <div className="display pointer-events-none absolute left-[4vw] top-[8%] text-[15vw] md:text-[11vw]" style={{ transform: `translateX(${(1 - a) * -30}vw)`, opacity: a }}>
          deposit
        </div>
        <div className="display pointer-events-none absolute right-[4vw] top-[30%] text-[15vw] md:text-[11vw]" style={{ transform: `translateX(${(1 - b) * 30}vw)`, opacity: b }}>
          once
        </div>
        <div className="display pointer-events-none absolute left-[24vw] top-[52%] text-[15vw] text-soft md:text-[11vw]" style={{ transform: `translateY(${(1 - c) * 12}vh)`, opacity: c }}>
          let it work
        </div>

        <div className="absolute right-5 top-6 text-right">
          <div className="display text-3xl">2 days</div>
          <div className="label mt-1">New strategy wait</div>
        </div>
        <div className="absolute left-5 top-[38%] max-w-[15rem]" style={{ opacity: b }}>
          <p className="text-[0.82rem] leading-relaxed text-soft">Open to anyone with USDT0 on Ink. Withdraw from your own wallet whenever there&apos;s cash.</p>
          <Link href="/app" className="cta mt-4 scale-90 origin-left">
            <span>Open vault</span>
            <span>
              <Arrow />
            </span>
          </Link>
          <a href={X_URL} target="_blank" rel="noreferrer" className="ulink mt-5 block w-fit text-soft">
            Follow @AetherisOnInk →
          </a>
        </div>
        <div className="absolute bottom-6 left-5">
          <div className="display text-3xl">Never</div>
          <div className="label mt-1">Withdrawals paused</div>
        </div>
        <div className="absolute bottom-6 right-5 text-right">
          <div className="display text-3xl">20%</div>
          <div className="label mt-1">Fee cap, in code</div>
        </div>
      </div>
    </section>
  );
}
