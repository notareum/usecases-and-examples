/**
 * Shared configuration used by all examples.
 *
 * Provides:
 *   - A JsonRpcProvider pointing at a local node (or RPC_URL env var)
 *   - A demo ethers Wallet (NEVER use in production)
 *   - A placeholder set of Notareum contract addresses
 *
 * For offline examples (.nota create / sign / parse / verify) no network is
 * required. For on-chain examples (registry, staking, governance, verification,
 * fee), point RPC_URL at a node where the Notareum contracts are deployed and
 * replace the CONTRACTS addresses below with the real ones.
 */

import { ethers } from "ethers";

/**
 * RPC provider. Defaults to a local node at http://localhost:8545.
 * Override with the RPC_URL environment variable.
 */
export const PROVIDER = new ethers.JsonRpcProvider(
  process.env.RPC_URL || "http://localhost:8545"
);

/**
 * Demo wallet. Defaults to the well-known Hardhat account #0 private key,
 * which has zero funds on any real network. Override with PRIVATE_KEY.
 *
 * DO NOT use this key for anything involving real value.
 */
export const DEMO_WALLET = new ethers.Wallet(
  process.env.PRIVATE_KEY ||
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  PROVIDER
);

/**
 * Placeholder Notareum Protocol contract addresses.
 *
 * These are intentionally non-existent addresses so that on-chain calls fail
 * loudly with a clear error. Replace them with the deployed addresses for
 * your target network (local hardhat deployment, Sepolia, mainnet, etc.).
 */
export const CONTRACTS = {
  accessManager: "0x0000000000000000000000000000000000000001",
  notaToken: "0x0000000000000000000000000000000000000002",
  veNota: "0x0000000000000000000000000000000000000003",
  validatorStaking: "0x0000000000000000000000000000000000000004",
  notaRegistry: "0x0000000000000000000000000000000000000005",
  verificationEngine: "0x0000000000000000000000000000000000000006",
  slashingManager: "0x0000000000000000000000000000000000000007",
  feeManager: "0x0000000000000000000000000000000000000008",
};

/**
 * Convenience flag: true when the user has explicitly pointed at a real RPC.
 * Examples use this to decide whether to attempt on-chain calls.
 */
export const HAS_LIVE_NETWORK = Boolean(process.env.RPC_URL);
