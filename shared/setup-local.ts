/**
 * Prepares a local Hardhat node for the examples. Development only.
 *
 * `contracts/scripts/deploy-all.ts` deploys the protocol and grants no roles.
 * A real deployment does the following separately, through governance. On a
 * local node this script does it as Hardhat account #0, the deployer:
 *
 *   1. grants ROLE_OPERATOR to the VerificationEngine. Without it the engine
 *      cannot move a file to PENDING, and `requestVerification` reverts with
 *      AccessManagedUnauthorized. Examples 03 and 07 need this.
 *   2. gives Hardhat accounts #1 to #3 10,000 NOTA each and stakes it, so
 *      there is a BASIC quorum of three validators. Example 03 uses them to
 *      take a file all the way to VERIFIED.
 *
 * It is safe to run more than once. It refuses to run on anything but chain
 * 31337, because it signs with Hardhat's published test keys.
 *
 * Run: npm run setup:local
 */

import { Contract } from "ethers";
import { NotareumAccessManagerABI, StakingClient, StakingTier } from "@notareum/sdk";
import {
  LOCAL_VALIDATORS,
  ROLE_OPERATOR,
  approveNota,
  connect,
  engineIsOperator,
  fund,
  hardhatAccount,
  mined,
} from "./chain.js";
import { exitWhenDone, formatNota, kv, say, section, step } from "./utils.js";

async function main(): Promise<void> {
  section("Local chain setup");
  const chain = await connect();
  if (!chain.online) {
    say("Start a node and deploy the contracts first:");
    say("  npx hardhat node                                           (in contracts/)");
    say("  npx hardhat run scripts/deploy-all.ts --network localhost  (in contracts/)");
    process.exitCode = 1;
    return;
  }
  if (!chain.local) {
    say(`Refusing to run on chain ${chain.deployment.chainId}: this script signs with Hardhat's public test keys.`);
    process.exitCode = 1;
    return;
  }

  step(1, "Grant ROLE_OPERATOR to the VerificationEngine.");
  if (await engineIsOperator(chain)) {
    say("Already granted.");
  } else {
    const admin = hardhatAccount(chain, 0);
    const accessManager = new Contract(chain.contracts.accessManager, NotareumAccessManagerABI, admin);
    const tx = await accessManager.grantRole(ROLE_OPERATOR, chain.contracts.verificationEngine, 0);
    await mined(chain, tx.hash as string);
    kv("granted in", tx.hash);
  }

  step(2, "Stake three validators: a BASIC quorum.");
  const stake = new StakingClient(chain.contracts.validatorStaking, chain.provider).getTierMinimum(
    StakingTier.BASIC
  ) as bigint;
  for (const index of LOCAL_VALIDATORS) {
    const validator = hardhatAccount(chain, index);
    const staking = new StakingClient(chain.contracts.validatorStaking, chain.provider, validator);
    if (await staking.isValidator(validator.address)) {
      say(`Account #${index} (${validator.address}) is already a validator.`);
      continue;
    }
    await fund(chain, validator.address, stake);
    await approveNota(chain, validator, chain.contracts.validatorStaking, stake);
    await mined(chain, staking.stake(stake));
    say(`Account #${index} (${validator.address}) staked ${formatNota(stake)}.`);
  }

  say("");
  say("Done. Every example can now run its on-chain steps.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
