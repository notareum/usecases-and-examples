/**
 * Everything the examples need from a chain, and what they do without one.
 *
 * `connect()` looks for a node and for the registry once, up front. With no
 * chain in reach the examples still run to the end: `onChain()` reports each
 * step that needs the registry as skipped instead of trying it.
 */

import {
  Contract,
  HDNodeWallet,
  JsonRpcProvider,
  Mnemonic,
  Wallet,
  formatEther,
  getAddress,
  parseEther,
} from "ethers";
import type { TransactionReceipt } from "ethers";
import {
  ConformanceFailedError,
  ContractCallError,
  NotareumAccessManagerABI,
  NotareumNOTATokenABI,
  RegistryClient,
} from "@notareum/sdk";
import type { ContractAddresses, RegistryDeployment } from "@notareum/sdk";
import { DEPLOYMENT, HARDHAT_MNEMONIC, LOCAL_CHAIN_ID, RPC_URL } from "./config.js";
import { formatNota, truncate } from "./utils.js";

/** `ROLE_OPERATOR` in NotareumAccessManager: contract-to-contract calls. */
export const ROLE_OPERATOR = 6n;

/**
 * The Hardhat accounts that play the validators on a local node. `npm run
 * setup:local` stakes them; example 03 attests with them.
 */
export const LOCAL_VALIDATORS = [1, 2, 3] as const;

export interface Chain {
  /** True when a node answered, the registry is deployed and there is an account to pay. */
  online: boolean;
  /** Why the on-chain steps are skipped. Empty when online. */
  reason: string;
  rpcUrl: string;
  contracts: ContractAddresses;
  /**
   * The registry deployment content is signed for and minted on. Known from
   * configuration even when offline: it is the EIP-712 domain.
   */
  deployment: RegistryDeployment;
  /** Only used when online. */
  provider: JsonRpcProvider;
  /** True on a local Hardhat node, where the scripts may use Hardhat's public test accounts. */
  local: boolean;
}

// ---------------------------------------------------------------------------
// Connecting
// ---------------------------------------------------------------------------

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(2000),
  });
  const body = (await response.json()) as { result?: unknown; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message ?? "JSON-RPC error");
  return body.result;
}

/**
 * Finds out, once, whether the on-chain steps can run, and says so.
 *
 * Offline is not an error. It is the state in which v1.1 lets you compose a
 * draft, sign it and read an existing file, and nothing more.
 */
export async function connect(): Promise<Chain> {
  const contracts = DEPLOYMENT.contracts;
  const deployment: RegistryDeployment = {
    chainId: DEPLOYMENT.chainId,
    address: getAddress(contracts.notaRegistry),
  };
  // A static network and no response cache: the provider never probes on its
  // own, and a read made right after a transaction is never a stale answer.
  const provider = new JsonRpcProvider(RPC_URL, deployment.chainId, {
    staticNetwork: true,
    cacheTimeout: -1,
    batchMaxCount: 1,
  });
  const chain: Chain = {
    online: false,
    reason: "",
    rpcUrl: RPC_URL,
    contracts,
    deployment,
    provider,
    local: deployment.chainId === LOCAL_CHAIN_ID,
  };

  let nodeChainId: number;
  try {
    nodeChainId = Number(await rpc("eth_chainId", []));
  } catch {
    chain.reason = `no node answered at ${RPC_URL}`;
    return announce(chain);
  }
  if (nodeChainId !== deployment.chainId) {
    chain.reason = `the node at ${RPC_URL} is chain ${nodeChainId}, but the configured deployment is on chain ${deployment.chainId} (addresses from ${DEPLOYMENT.source})`;
    return announce(chain);
  }
  const code = await rpc("eth_getCode", [deployment.address, "latest"]).catch(() => "0x");
  if (code === "0x") {
    chain.reason = `a node answered at ${RPC_URL}, but there is no contract at the registry address ${deployment.address} (from ${DEPLOYMENT.source})`;
    return announce(chain);
  }
  if (!chain.local && !process.env.PRIVATE_KEY) {
    chain.reason = `chain ${nodeChainId} is not a local Hardhat node and PRIVATE_KEY is not set (the built-in keys are public test keys)`;
    return announce(chain);
  }
  chain.online = true;
  return announce(chain);
}

function announce(chain: Chain): Chain {
  if (chain.online) {
    console.log(`    chain: ${chain.rpcUrl} (chain ${chain.deployment.chainId})`);
    console.log(`    registry: ${chain.deployment.address}`);
  } else {
    console.log(`    chain: not available. ${capitalize(chain.reason)}.`);
    console.log("    Steps that need the registry are reported as skipped. The README explains");
    console.log("    how to start a local chain and run them.");
  }
  return chain;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------------------------------------------------------------------------
// Running a step that needs the chain
// ---------------------------------------------------------------------------

/**
 * Runs a step that needs the chain.
 *
 * Offline, the step is reported as skipped and the result is `undefined`.
 * Online, a failure is reported as a failure (it is not a skip), the script
 * carries on, and the process exits non-zero at the end.
 *
 * `needs` are the results of earlier steps this one builds on. If one of them
 * is `undefined` the step is skipped, so one failure is reported once.
 */
export async function onChain<T>(
  chain: Chain,
  label: string,
  fn: () => Promise<T>,
  ...needs: unknown[]
): Promise<T | undefined> {
  if (!chain.online) {
    console.log(`    on-chain [${label}] skipped: no chain`);
    return undefined;
  }
  if (needs.some((need) => need === undefined)) {
    console.log(`    on-chain [${label}] skipped: an earlier step did not complete`);
    return undefined;
  }
  try {
    const result = await fn();
    console.log(`    on-chain [${label}] ok`);
    return result;
  } catch (err) {
    console.log(`    on-chain [${label}] FAILED: ${describeError(err)}`);
    process.exitCode = 1;
    return undefined;
  }
}

/** Says that a step was not run because an earlier one produced nothing to work on. */
export function skip(why: string): undefined {
  console.log(`    skipped: ${why}`);
  return undefined;
}

/** One line for an error, naming the gate rule or the contract's custom error when there is one. */
export function describeError(err: unknown): string {
  if (err instanceof ConformanceFailedError) {
    return `Conformance Gate rule ${err.ruleId}: ${err.requirement}`;
  }
  if (err instanceof ContractCallError && err.revertName) {
    const args = (err.revertArgs ?? []).map((a) => String(a)).join(", ");
    return `${err.contractMethod} reverted with ${err.revertName}(${truncate(args, 90)})`;
  }
  const message = err instanceof Error ? err.message : String(err);
  return truncate(message.split("\n")[0], 160);
}

/**
 * Runs a call that is expected to revert and returns the name of the
 * contract's custom error, or `null` if the call went through.
 */
export async function revertNameOf(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (err) {
    if (err instanceof ContractCallError && err.revertName) return err.revertName;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Time, transactions
// ---------------------------------------------------------------------------

/**
 * The clock `issuedAt` and `expiresAt` are judged by: the registry chain's
 * when there is one, the local clock otherwise. On a development node the two
 * can be days apart, and the gate only knows the chain's.
 */
export async function chainTime(chain: Chain): Promise<number> {
  if (!chain.online) return Math.floor(Date.now() / 1000);
  return new RegistryClient(chain.contracts.notaRegistry, chain.provider).chainTime();
}

/**
 * Waits for a transaction to be mined and fails if it reverted. The SDK's
 * write methods return the hash as soon as the transaction is sent.
 */
export async function mined(chain: Chain, txHash: string | Promise<string>): Promise<TransactionReceipt> {
  const hash = await txHash;
  for (;;) {
    const receipt = await chain.provider.getTransactionReceipt(hash);
    if (receipt !== null) {
      if (receipt.status !== 1) throw new Error(`transaction ${hash} was mined but reverted`);
      return receipt;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** Hardhat test account `index`, connected to the chain. Public keys: local nodes only. */
export function hardhatAccount(chain: Chain, index: number): HDNodeWallet {
  return HDNodeWallet.fromMnemonic(
    Mnemonic.fromPhrase(HARDHAT_MNEMONIC),
    `m/44'/60'/0'/0/${index}`
  ).connect(chain.provider);
}

/**
 * The account that pays for the script: PRIVATE_KEY, or Hardhat account #0 on
 * a local node, where it is the deployer and holds the NOTA supply.
 */
export function payer(chain: Chain): Wallet | HDNodeWallet {
  if (process.env.PRIVATE_KEY) return new Wallet(process.env.PRIVATE_KEY, chain.provider);
  if (!chain.local) throw new Error("PRIVATE_KEY is required on a chain that is not a local Hardhat node");
  return hardhatAccount(chain, 0);
}

function token(chain: Chain, runner: Wallet | HDNodeWallet | JsonRpcProvider): Contract {
  return new Contract(chain.contracts.notaToken, NotareumNOTATokenABI, runner);
}

/** NOTA in wei (18 decimals). */
export function nota(whole: number | bigint): bigint {
  return BigInt(whole) * 10n ** 18n;
}

/**
 * A fresh key for one role in a script (Alice, the merchant, a validator).
 *
 * Fresh keys keep runs independent of each other: no file from an earlier run
 * is in the way. Online, the payer gives the account gas money and `notaWei`
 * NOTA. Offline the key still signs, which is all a draft needs.
 */
export async function newActor(chain: Chain, notaWei: bigint = 0n): Promise<HDNodeWallet> {
  const actor = Wallet.createRandom().connect(chain.provider);
  if (chain.online) await fund(chain, actor.address, notaWei);
  return actor;
}

/** Tops an account up with gas money and sends it `notaWei` NOTA, from the payer. */
export async function fund(chain: Chain, to: string, notaWei: bigint = 0n): Promise<void> {
  const from = payer(chain);
  const gasMoney = parseEther(chain.local ? "1" : "0.02");
  try {
    if ((await chain.provider.getBalance(to)) < gasMoney / 2n) {
      await mined(chain, (await from.sendTransaction({ to, value: gasMoney })).hash);
    }
    if (notaWei > 0n) {
      const balance = (await token(chain, chain.provider).balanceOf(from.address)) as bigint;
      if (balance < notaWei) {
        throw new Error(`the payer ${from.address} holds ${formatNota(balance)}, less than ${formatNota(notaWei)}`);
      }
      await mined(chain, (await token(chain, from).transfer(to, notaWei)).hash as string);
    }
  } catch (err) {
    throw new Error(
      `Could not fund ${to} with ${formatEther(gasMoney)} ETH and ${formatNota(notaWei)}: ${describeError(err)}`
    );
  }
}

/** NOTA balance of an account, in wei. */
export async function notaBalance(chain: Chain, account: string): Promise<bigint> {
  return (await token(chain, chain.provider).balanceOf(account)) as bigint;
}

/**
 * Approves `spender` to pull `amount` NOTA from `owner`. The protocol collects
 * every fee and every stake this way: mint and alias fees go to the registry,
 * verification fees to the engine, stakes to the staking contract, locks to
 * veNOTA. The SDK has no token client, so this is a plain ERC-20 call.
 */
export async function approveNota(
  chain: Chain,
  owner: Wallet | HDNodeWallet,
  spender: string,
  amount: bigint
): Promise<TransactionReceipt> {
  return mined(chain, (await token(chain, owner).approve(spender, amount)).hash as string);
}

/**
 * True when the VerificationEngine holds ROLE_OPERATOR. `deploy-all.ts` grants
 * no roles, and without this one the engine cannot move a file to PENDING, so
 * `requestVerification` reverts. `npm run setup:local` grants it on a local node.
 */
export async function engineIsOperator(chain: Chain): Promise<boolean> {
  const accessManager = new Contract(chain.contracts.accessManager, NotareumAccessManagerABI, chain.provider);
  const [isMember] = (await accessManager.hasRole(ROLE_OPERATOR, chain.contracts.verificationEngine)) as [
    boolean,
    bigint,
  ];
  return isMember;
}
