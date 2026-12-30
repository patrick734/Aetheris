import Link from "next/link";
import { Connect } from "./Connect";
import { Logo } from "./Logo";
import { X_URL } from "@/lib/config";

export function Nav({ app }: { app?: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b border-edge bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5">
        <Link href="/" aria-label="Aetheris home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-soft md:flex">
          <Link href="/app" className="hover:text-ink">Vault</Link>
          <Link href="/points" className="hover:text-ink">Points</Link>
          <Link href="/#strategies" className="hover:text-ink">Strategies</Link>
          <Link href="/#aer" className="hover:text-ink">$AER</Link>
          <a href={X_URL} target="_blank" rel="noreferrer" className="hover:text-ink">X</a>
        </nav>
        {app ? (
          <Connect />
        ) : (
          <Link href="/app" className="btn btn-accent !py-2">
            Open app
          </Link>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-24 border-t border-edge">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 text-sm text-mute md:grid-cols-[1fr_auto]">
        <div className="max-w-2xl space-y-2 leading-relaxed">
          <Logo />
          <p>
            Aetheris is independent. It is not run by or affiliated with Ink, Kraken, Tydro, Aave, Nado, xStocks or hookit.fun; it uses their public contracts. Vault shares
            can lose value: strategies carry smart-contract, market and liquidity risk, and past results don&apos;t predict future ones.
          </p>
        </div>
        <div className="flex gap-6">
          <Link href="/terms" className="hover:text-ink">Terms & risks</Link>
          <a href={X_URL} target="_blank" rel="noreferrer" className="hover:text-ink">@AetherisOnInk</a>
        </div>
      </div>
    </footer>
  );
}
