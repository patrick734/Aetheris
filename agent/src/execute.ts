import { BaseError, ContractFunctionRevertedError, type Account, type Address, type PublicClient, type WalletClient, type Hash } from "viem";
import { vaultAbi } from "./abi.js";
import type { Move } from "./policy.js";

export interface Sent {
  hash: Hash;
  status: "success" | "reverted";
  block: bigint;
}

function call(m: Move, reason: string) {
  return {
    abi: vaultAbi,
    functionName: m.kind === "allocate" ? ("allocate" as const) : ("deallocate" as const),
    args: [BigInt(m.strategy), m.amount, reason] as const,
  };
}

export function revertName(err: unknown): string {
  if (err instanceof BaseError) {
    const r = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (r instanceof ContractFunctionRevertedError) return r.data?.errorName ?? r.shortMessage;
    return err.shortMessage;
  }
  return (err as Error).message;
}

/** Runs the move against the latest block as the agent. Throws with the vault's error name if it would revert. */
export async function simulate(pub: PublicClient, vault: Address, from: Address, m: Move, reason: string) {
  try {
    return await pub.simulateContract({ address: vault, account: from, ...call(m, reason) });
  } catch (err) {
    throw new Error(`Simulation failed: ${revertName(err)}`);
  }
}

export async function send(pub: PublicClient, wallet: WalletClient, account: Account, vault: Address, m: Move, reason: string): Promise<Sent> {
  const { request } = await simulate(pub, vault, account.address, m, reason);
  const hash = await wallet.writeContract({ ...request, account, chain: wallet.chain });
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 });
  return { hash, status: receipt.status, block: receipt.blockNumber };
}
