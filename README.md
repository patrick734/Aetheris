# Aetheris

Strategy vaults on [Ink](https://inkonchain.com). Deposit USDT0 once; an agent wallet moves it between approved strategies inside limits written into the vault contract, and every move is stored on-chain with its reason. Token: **$AER**, launching on [hookit.fun](https://hookit.fun) (date not set). X: [@AetherisOnInk](https://x.com/AetherisOnInk).

Aetheris is independent and is not run by or affiliated with Ink, Kraken, Tydro, Aave, Nado, xStocks or hookit.fun.

## Status

| Part | State |
| --- | --- |
| `AetherisVault` (USDT0, ERC-4626) | Written, unit + fuzz tested, rehearsed on an Ink fork. Not deployed. |
| Stable Lending (`AaveV3Adapter` on Tydro) | Written, tested against the real Tydro market on an Ink fork. Not deployed. |
| Agent software (drives the agent wallet) | Not built yet. The contract role and its limits exist. |
| Delta-neutral, funding farming (Nado), leveraged yield, hard-asset baskets (xStocks, Lustre) | Planned. No contracts. |
| $AER token | Launches on hookit.fun; not live. Staking / fee sharing / governance: planned. |
| Site (`web/`) | Landing, vault app (deposit, withdraw, allocation, strategies, decision log, limits), points, terms. |

**Tydro note:** Tydro's USDT0 market is at its supply cap (550M USDT0) at the time of writing, so the lending strategy can't take new money until Tydro raises the cap or suppliers withdraw. The vault handles this: the allocation is refused and the money stays idle. The site shows the room left, live.

## How the agent is bounded

- It can only move money between the vault and approved strategy adapters; adapters can only send money back to the vault.
- A new strategy is proposed in public and can be added only after `strategyDelay` (2 days), so depositors can leave first.
- Each strategy has a cap (share of the vault), lowered at once, never raised past what was proposed.
- Each allocation has a size limit (`maxMoveBps`) and a minimum gap (`minInterval`); a share of the vault (`minIdleBps`) stays idle.
- Every allocate / deallocate / emergency pull stores time, strategy, amount, vault value after, share price after and a reason (max 280 bytes).
- The guardian can pause deposits and the agent and pull money back; withdrawals never pause.
- Performance fee only above the high-water mark, max 20% in code, starts at 0%. Points: share-seconds, counted in the contract.

## Repository

```
contracts/   Foundry: AetherisVault, AaveV3Adapter, tests (unit, fuzz, Ink fork), Deploy.s.sol, config/
web/         Next.js site
scripts/     sync-deployment.mjs copies deployed addresses into the site
```

## Contracts

```
cd contracts && npm install && forge build
forge test --no-match-contract Fork
forge test --match-contract Fork -vv
```

Tydro addresses come from Aave's address book (`AaveV3InkWhitelabel`) and were checked on-chain: pool `0x2816cf15F6d2A220E789aA011D5EE4eB6c47FEbA`, aUSDT0 `0x99cBF1Ff4527675Ed3301671105C9F7748fb8a04`.

Deploying: fill `roles` in `config/mainnet.json` (admin = the deploying wallet, a separate agent wallet, a guardian), then run `script/Deploy.s.sol` from the admin wallet. It deploys the vault and the Tydro adapter and proposes the strategy; after 2 days the admin calls `addStrategy(0)`. Then `node scripts/sync-deployment.mjs` puts the vault address into the site.

## Site

```
cd web && npm install && npm run dev
```

Settings are in `web/.env.example`. The waitlist form forwards to `WAITLIST_WEBHOOK_URL`; without it the form points people to X. `web/e2e/vault.e2e.cjs` deposits and withdraws through the page against a fork.
