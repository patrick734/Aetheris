#!/usr/bin/env bash
# Rehearses the agent against the live vault on a local Ink mainnet fork (anvil). Nothing is sent to mainnet.
#   bash scripts/fork-rehearsal.sh
set -euo pipefail
cd "$(dirname "$0")/.."

RPC_SRC=${RPC_SRC:-https://rpc-gel.inkonchain.com}
PORT=${PORT:-8561}
R=http://127.0.0.1:$PORT
VAULT=$(node -e 'console.log(require("../contracts/deployments/57073.json").AetherisVault)')
ADMIN=0x44f91c7480e634b083c4Ed8ade0765Dc18f9fE3b
USDT0=0x0200C29006150606B650577BBE7B6248F58470c1
SOURCE=0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32     # Uniswap v4 PoolManager, holds USDT0
ACL_MANAGER=0x86E2938daE289763D4e09a7e42c5cCcA62Cf9809
ACL_ADMIN=0x1dF462e2712496373A347f8ad10802a5E95f053D
CONFIGURATOR=0x4f221e5c0B7103f7e3291E10097de6D9e3BfC02d
AGENT_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d  # anvil test account 1 (public test key)

AGENT=$(cast wallet address --private-key $AGENT_KEY)
LATEST=$(cast block-number --rpc-url "$RPC_SRC")
anvil --fork-url "$RPC_SRC" --fork-block-number $((LATEST - 10)) --chain-id 57073 --port "$PORT" --silent &
ANVIL=$!
trap 'kill $ANVIL 2>/dev/null || true' EXIT
for _ in $(seq 60); do cast chain-id --rpc-url "$R" >/dev/null 2>&1 && break; sleep 1; done

as() { cast rpc --rpc-url "$R" anvil_impersonateAccount "$1" >/dev/null; cast rpc --rpc-url "$R" anvil_setBalance "$1" 0x56BC75E2D63100000 >/dev/null; }
send() { local from=$1; shift; cast send --rpc-url "$R" --unlocked --from "$from" "$@" >/dev/null; }
warp() { cast rpc --rpc-url "$R" evm_increaseTime "$1" >/dev/null; cast rpc --rpc-url "$R" evm_mine >/dev/null; }

echo "== admin grants AGENT_ROLE, waits out the 2 days, adds Tydro"
as $ADMIN
ROLE=$(cast call --rpc-url "$R" "$VAULT" "AGENT_ROLE()(bytes32)")
send $ADMIN "$VAULT" "grantRole(bytes32,address)" "$ROLE" $AGENT
cast rpc --rpc-url "$R" anvil_setBalance $AGENT 0xDE0B6B3A7640000 >/dev/null
READY=$(cast call --rpc-url "$R" "$VAULT" "pending(uint256)((address,uint16,uint64,bool))" 0 | tr -d '()' | cut -d, -f3 | awk '{print $1}')
NOW=$(cast block --rpc-url "$R" latest -f timestamp)
[ "$READY" -gt "$NOW" ] && warp $((READY - NOW + 1))
send $ADMIN "$VAULT" "addStrategy(uint256)" 0

echo "== stand-in for Tydro raising its USDT0 supply cap (mainnet market is full)"
as $ACL_ADMIN
PROLE=$(cast call --rpc-url "$R" $ACL_MANAGER "POOL_ADMIN_ROLE()(bytes32)")
send $ACL_ADMIN $ACL_MANAGER "grantRole(bytes32,address)" "$PROLE" $ACL_ADMIN
send $ACL_ADMIN $CONFIGURATOR "setSupplyCap(address,uint256)" $USDT0 2000000000

echo "== a depositor puts in 20,000 USDT0"
as $SOURCE
send $SOURCE $USDT0 "approve(address,uint256)" "$VAULT" 20000000000
send $SOURCE "$VAULT" "deposit(uint256,address)" 20000000000 $SOURCE

KS=$(mktemp -d)
cast wallet import fork-agent --private-key $AGENT_KEY --unsafe-password fork-pw --keystore-dir "$KS" >/dev/null
export RPC_URL=$R KEYSTORE_PATH=$KS/fork-agent KEYSTORE_PASSWORD=fork-pw STATE_FILE=$KS/state.json USE_CLAUDE=${USE_CLAUDE:-0}
agent() { npx tsx src/run.ts --once --live; }

echo; echo "== run 1: expect an allocation"; agent
echo; echo "== run 2, right after: expect a hold (one allocation per hour)"; agent
warp 3601
echo; echo "== run 3, an hour later: expect a second allocation down to the idle target"; agent

echo; echo "== the depositor withdraws 2,500 USDT0, taking idle cash below the 10% minimum"
send $SOURCE "$VAULT" "withdraw(uint256,address,address)" 2500000000 $SOURCE $SOURCE
echo "== run 4: expect a required pull back from Tydro"; agent

echo; echo "== on-chain decision log"
N=$(cast call --rpc-url "$R" "$VAULT" "decisionCount()(uint256)")
for i in $(seq 0 $((N - 1))); do cast call --rpc-url "$R" "$VAULT" "decision(uint256)((uint64,uint8,uint8,address,uint128,uint128,uint128,string))" "$i"; done
echo "idle $(cast call --rpc-url "$R" "$VAULT" "idle()(uint256)")  total $(cast call --rpc-url "$R" "$VAULT" "totalAssets()(uint256)")"
[ "$N" -eq 3 ] && echo "PASS: 3 decisions logged" || { echo "FAIL: expected 3 decisions, got $N"; exit 1; }
