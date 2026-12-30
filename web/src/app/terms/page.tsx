import type { Metadata } from "next";
import { Footer, Nav } from "@/components/Chrome";

export const metadata: Metadata = { title: "Terms & risks" };

const ITEMS: [string, string][] = [
  ["What Aetheris is", "A vault contract on Ink that holds USDT0 and issues shares (ERC-4626). An agent wallet run by Aetheris moves the vault's money between its idle balance and approved strategy contracts. Aetheris is independent and is not run by or affiliated with Ink, Kraken, Tydro, Aave, Nado, xStocks or hookit.fun."],
  ["What the agent can do", "Only move money between the vault and approved strategies, within the caps, size limits, timing and idle buffer set in the contract. It cannot send money to any other address. Each move is stored on-chain with its reason."],
  ["Who controls what", "An admin wallet approves strategies (each after a 2-day public wait), sets the limits and the performance fee (at most 20% of gains above the previous high). A guardian wallet can pause deposits and the agent and pull money back from strategies. Withdrawals cannot be paused."],
  ["Risks", "Vault shares can lose value. Strategies depend on other protocols' contracts, which can fail or be exploited. A lending market can be fully borrowed, so withdrawals may have to wait until cash returns. USDT0 itself can lose its peg. The agent can make poor decisions inside its limits. Nothing on this site is a forecast or a promise of returns."],
  ["Rates shown", "Rates labelled as a market's (for example Tydro's supply APY) are that market's live rate, not the vault's return. The vault's result is its share price change."],
  ["Points and $AER", "Points are counted by the vault contract. They are not a token and have no value on their own. The $AER allocation for points, and the $AER launch on hookit.fun, will be announced before they happen; until then nothing about them is final."],
  ["No advice", "Nothing here is financial, legal or tax advice. Only deposit what you can afford to lose, and check whether using the vault is allowed where you live."],
];

export default function Terms() {
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-5 pt-12">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Terms & risks</h1>
        <div className="mt-8 space-y-7">
          {ITEMS.map(([t, d]) => (
            <section key={t}>
              <h2 className="font-semibold">{t}</h2>
              <p className="mt-2 leading-relaxed text-soft">{d}</p>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
