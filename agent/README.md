# Aetheris agent

The program that moves the vault's money between idle cash and its strategies, and writes the public reason for each move.

## How it decides

Every run (default every 15 minutes) it:

1. **Reads the vault on Ink**: total, idle cash, what can be paid out, the vault's limits, each strategy's holdings, cap, market room and supply rate, and the last decisions.
2. **Lists the allowed moves** (`src/policy.ts`). Every amount already passes the vault's own checks (largest single move, one allocation per hour, strategy cap, 10% idle minimum, market room), so any option it offers would be accepted on-chain.
   - **Required** moves come first. If idle cash fell below the vault's minimum, a strategy was switched off, or a strategy is over its cap, the agent only offers the pull back.
   - **Optional** moves: put idle cash above the target (15% by default) to work, the full amount or half; bring money back when a strategy pays below the rate floor (1% APR by default); or hold.
3. **Claude picks one** (`src/brain.ts`) from that list by id, and writes a reason of one or two sentences. It sees the numbers, recent rates and past decisions. It can't invent an amount or a move that isn't on the list. If Claude isn't set up, refuses, or errors, the agent uses its rule-based pick and a plain reason, so it never stalls.
4. **Simulates the move as the agent wallet, then sends it** (`src/execute.ts`). The reason is stored on-chain with the move (`DecisionLogged`) and shown on the site.

When nothing can move (no strategy yet, market full, waiting out the hour), it holds without calling Claude. After Claude chooses to hold, it doesn't ask again about the same options for 6 hours.

It runs as a dry run unless started with `--live`.

## Run

```bash
npm install
npm test                       # unit tests
npm run once                   # one dry run against mainnet, no wallet needed
bash scripts/fork-rehearsal.sh # full rehearsal on a local mainnet fork (needs Foundry)
```

Settings are in `.env.example`. For Claude: `ant auth login` (or set ANTHROPIC_API_KEY); ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart. The default model is `claude-opus-5-6`, which needs 30-day data retention on the Anthropic organization. Refusal fallbacks are on (`fallbacks: "default"`).

## Run it on the server

The agent wallet is a separate Foundry keystore with only `AGENT_ROLE`. It can't withdraw depositors' money, change limits or add strategies; the admin and guardian can pause the vault or pull funds back at any time. Keep a little ETH in it for gas.

```bash
sed "s#^Environment=PATH=.*#Environment=PATH=$PATH#" aetheris-agent.service | sudo tee /etc/systemd/system/aetheris-agent.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now aetheris-agent
journalctl -u aetheris-agent -f
```

`data/state.json` keeps recent rates and the agent's own log. It's safe to delete.
