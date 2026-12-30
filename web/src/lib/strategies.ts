/** Aetheris's strategy line-up. Only "lending" has contracts; the rest are plans and are labelled so. */
export type Plan = { key: string; name: string; venue: string; what: string; status: "contracts" | "planned" };

export const STRATEGIES: Plan[] = [
  {
    key: "lending",
    name: "Stable Lending",
    venue: "Tydro",
    what: "USDT0 supplied to Tydro's lending market (Aave v3 on Ink). Supply only, never borrows. The agent moves money in when the rate and the market's room allow, and back out when withdrawals need it.",
    status: "contracts",
  },
  {
    key: "delta",
    name: "Delta-neutral",
    venue: "Nado + spot",
    what: "Hold an asset and short the same size on Nado perps, so the position earns funding with little price exposure.",
    status: "planned",
  },
  {
    key: "funding",
    name: "Funding-rate farming",
    venue: "Nado",
    what: "Rotate between markets where funding pays the side the vault holds; exit when the rate turns.",
    status: "planned",
  },
  {
    key: "leverage",
    name: "Leveraged yield",
    venue: "Tydro",
    what: "Supply and borrow in a loop with a hard cap on leverage and automatic deleveraging as the health factor falls.",
    status: "planned",
  },
  {
    key: "hard",
    name: "Hard-asset baskets",
    venue: "xStocks + Lustre",
    what: "Baskets of tokenized stocks and gold, rebalanced on a schedule.",
    status: "planned",
  },
];
