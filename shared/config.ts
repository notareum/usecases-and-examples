/**
 * Shared configuration used by all examples.
 *
 * Protocol v1.1 has no unminted `.nota` file: a file is created by minting its
 * content through the registry. So most examples want a chain. The defaults
 * here target a local Hardhat node with the Notareum contracts deployed by
 * `contracts/scripts/deploy-all.ts`; the README explains how to start one.
 *
 * Environment variables:
 *   RPC_URL              JSON-RPC endpoint. Default http://127.0.0.1:8545.
 *   NOTAREUM_DEPLOYMENT  Path to a JSON file with the deployment's chain ID and
 *                        contract addresses (see deployment.example.json).
 *                        Default: the local Hardhat addresses below.
 *   PRIVATE_KEY          The account that pays for the script: it funds the
 *                        script's actors with gas money and NOTA. Required on
 *                        any chain other than a local Hardhat node.
 */

import { readFileSync } from "node:fs";
import { getAddress } from "ethers";
import type { ContractAddresses } from "@notareum/sdk";

/** JSON-RPC endpoint the examples try to reach. */
export const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";

/** Chain ID of a local Hardhat node. */
export const LOCAL_CHAIN_ID = 31337;

/**
 * Hardhat's published test mnemonic. Its accounts hold test ETH on every
 * Hardhat node and nothing anywhere else. Account #0 deploys the contracts in
 * `deploy-all.ts`, so on a local node it is the protocol admin and holds the
 * whole NOTA supply.
 *
 * These keys are public. The examples use them on chain 31337 only.
 */
export const HARDHAT_MNEMONIC = "test test test test test test test test test test test junk";

/**
 * The addresses `deploy-all.ts` produces on a fresh local Hardhat node. They
 * are deterministic: the deployer is account #0 and the contracts are its
 * first transactions. If you deployed to a node that had already seen other
 * transactions from that account, your addresses differ: put them in a JSON
 * file and set NOTAREUM_DEPLOYMENT.
 */
export const LOCAL_CONTRACTS: ContractAddresses = {
  accessManager: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  notaToken: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
  veNota: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
  validatorStaking: "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
  notaRegistry: "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
  conformanceGate: "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
  feeManager: "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853",
  slashingManager: "0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6",
  verificationEngine: "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318",
};

export interface Deployment {
  /** Chain ID of the chain the registry is deployed on. */
  chainId: number;
  contracts: ContractAddresses;
  /** Where the addresses came from, for messages. */
  source: string;
}

const REQUIRED: ReadonlyArray<keyof ContractAddresses> = [
  "accessManager",
  "notaToken",
  "veNota",
  "validatorStaking",
  "notaRegistry",
  "verificationEngine",
  "slashingManager",
  "feeManager",
];

/** A mistake in the deployment file is the user's to fix: say what it is and stop. */
function configError(message: string): never {
  console.error(`NOTAREUM_DEPLOYMENT: ${message}`);
  process.exit(1);
}

function loadDeployment(): Deployment {
  const path = process.env.NOTAREUM_DEPLOYMENT;
  if (!path) {
    return { chainId: LOCAL_CHAIN_ID, contracts: LOCAL_CONTRACTS, source: "the local Hardhat defaults" };
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  } catch (err) {
    configError(`cannot read ${path}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const chainId = Number(json.chainId);
  if (!Number.isSafeInteger(chainId) || chainId <= 0) {
    configError(`${path}: "chainId" must be the registry chain's ID, a positive integer`);
  }
  const contracts: Record<string, string> = {};
  for (const name of [...REQUIRED, "conformanceGate" as const]) {
    const value = json[name];
    if (value === undefined && name === "conformanceGate") continue; // the registry names its gate
    try {
      contracts[name] = getAddress(value as string);
    } catch {
      configError(`${path}: "${name}" must be a contract address (0x and 40 hex digits, with a valid checksum if mixed case)`);
    }
  }
  return { chainId, contracts: contracts as unknown as ContractAddresses, source: path };
}

/**
 * The deployment the examples sign for and talk to.
 *
 * The chain ID and the registry address are needed even with no chain in
 * reach: they are the EIP-712 domain an issuer signs content under, so a
 * draft cannot be signed without deciding which registry it will be minted on.
 */
export const DEPLOYMENT: Deployment = loadDeployment();
