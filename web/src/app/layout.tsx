import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Providers } from "@/components/Providers";
import { SITE_URL } from "@/lib/config";
import "./globals.css";

const description =
  "Aetheris is a strategy vault on Ink. Deposit USDT0 once; an agent moves it between approved strategies inside limits written into the contract, and every move is on-chain with its reason.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Aetheris · Strategy vaults on Ink", template: "%s · Aetheris" },
  description,
  openGraph: { title: "Aetheris", description, url: "/", siteName: "Aetheris", type: "website" },
  twitter: { card: "summary_large_image", title: "Aetheris", description, site: "@AetherisOnInk", creator: "@AetherisOnInk" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
