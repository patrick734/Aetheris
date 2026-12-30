import Link from "next/link";
import { Connect } from "./Connect";
import { Logo, Mark } from "./Logo";
import { HOOKIT_URL, X_URL } from "@/lib/config";

const LINKS = [
  ["Vault", "/app"],
  ["Strategies", "/#strategies"],
  ["Points", "/points"],
  ["$AER", "/#aer"],
] as const;

function XIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M18.9 2H22l-7.6 8.7L23 22h-6.8l-5.3-6.9L4.8 22H1.7l8.1-9.3L1 2h7l4.8 6.3L18.9 2Zm-1.2 18h1.9L7.2 3.9H5.2L17.7 20Z" />
    </svg>
  );
}

export function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M3 9 9 3M4 3h5v5" />
    </svg>
  );
}

/** Top bar: links left, the mark in a notched tab in the middle, X and the app button right. */
export function Nav({ app }: { app?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-edge bg-bg/80 backdrop-blur-md">
      <div className="relative flex h-14 items-center justify-between px-5">
        <nav className="hidden items-center gap-6 text-[0.78rem] text-soft md:flex">
          {LINKS.map(([t, h]) => (
            <Link key={t} href={h} className="hover:text-ink">
              {t}
            </Link>
          ))}
        </nav>
        <Link href="/" aria-label="Aetheris home" className="absolute left-1/2 top-0 hidden h-14 -translate-x-1/2 items-center border-x border-edge bg-bg px-9 md:flex">
          <Logo />
        </Link>
        <Link href="/" aria-label="Aetheris home" className="md:hidden">
          <Mark />
        </Link>
        <div className="flex items-center gap-4">
          <span className="hidden text-[0.72rem] text-mute lg:inline">Built on Ink</span>
          <a href={X_URL} target="_blank" rel="noreferrer" aria-label="Aetheris on X" className="text-soft hover:text-ink">
            <XIcon />
          </a>
          {app ? (
            <Connect />
          ) : (
            <Link href="/app" className="cta origin-right scale-[0.8] md:scale-90">
              <span>Open vault</span>
              <span>
                <Arrow />
              </span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

const COLS: [string, [string, string][]][] = [
  ["Product", [["Vault", "/app"], ["Points", "/points"], ["Strategies", "/#strategies"]]],
  ["Markets", [["Tydro lending", "/#strategies"], ["Nado perps (planned)", "/#strategies"], ["xStocks (planned)", "/#strategies"]]],
  ["Aetheris", [["$AER", "/#aer"], ["Terms & risks", "/terms"], ["X", X_URL], ["hookit.fun", HOOKIT_URL]]],
];

export function Footer() {
  return (
    <footer className="mt-32 border-t border-edge">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div className="max-w-xs space-y-4 text-[0.8rem] leading-relaxed text-mute">
          <Mark size={26} />
          <p>Strategy vaults on Ink. The agent allocates inside limits written into the contract; every move is on-chain.</p>
        </div>
        {COLS.map(([h, items]) => (
          <div key={h}>
            <div className="label">{h}</div>
            <ul className="mt-4 space-y-2.5 text-[0.82rem] text-soft">
              {items.map(([t, href]) => (
                <li key={t}>
                  {href.startsWith("http") ? (
                    <a href={href} target="_blank" rel="noreferrer" className="hover:text-ink">
                      {t} ↗
                    </a>
                  ) : (
                    <Link href={href} className="hover:text-ink">
                      {t}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 border-t border-edge px-5 py-6">
        <p className="label max-w-3xl !normal-case !tracking-[0.04em] leading-relaxed">
          Aetheris is independent: not run by or affiliated with Ink, Kraken, Tydro, Aave, Nado, xStocks or hookit.fun. Vault shares can lose value.
        </p>
        <span className="label">Deposit once · Inside the lines</span>
      </div>
    </footer>
  );
}
