/**
 * Example 08: Validator Staking
 *
 * Demonstrates the full staking lifecycle against the SDK's StakingClient:
 * inspect, stake, read tier and daily limits, unstake, claim.
 */

import { Notareum, ValidatorTier } from "@notareum/sdk";
import { PROVIDER, DEMO_WALLET, CONTRACTS } from "../shared/config.js";
import { section, step, kv, tryOnChain, formatNota, exitWhenDone } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 08: Validator Staking");

  const validator = DEMO_WALLET;
  const ntm = Notareum({
    provider: PROVIDER,
    signer: validator,
    contracts: CONTRACTS,
  });

  kv("Validator address", validator.address);

  step(1, "Read tier thresholds from the staking contract.");
  for (const tier of [
    ValidatorTier.BRONZE,
    ValidatorTier.SILVER,
    ValidatorTier.GOLD,
    ValidatorTier.PLATINUM,
  ]) {
    await tryOnChain(`TIER_THRESHOLDS(${ValidatorTier[tier]})`, async () => {
      const min = await ntm.staking.getTierThreshold(tier);
      kv(`  ${ValidatorTier[tier]} minimum`, formatNota(min));
      return min;
    });
  }

  step(2, "Read current validator info (pre-stake).");
  await tryOnChain("getValidator(pre)", async () => {
    const info = await ntm.staking.getValidatorInfo(validator.address);
    kv("  stakedAmount", formatNota(info.stakedAmount));
    kv("  tier", ValidatorTier[info.tier] ?? String(info.tier));
    kv("  isActive", info.isActive);
    kv("  slashCount", info.slashCount);
    kv("  dailyVerifications", info.dailyVerifications);
    return info;
  });

  // Stake enough to reach BRONZE (10,000 NOTA is the protocol's BASIC tier
  // minimum; see NotareumValidatorStaking).
  const stakeAmount = 10_000n * 10n ** 18n;

  step(3, `Stake ${formatNota(stakeAmount)}.`);
  console.log(
    "    note: the caller must first approve() this amount on the NOTA ERC-20."
  );
  await tryOnChain("stake", async () => {
    const txHash = await ntm.staking.stake(stakeAmount);
    kv("tx hash", txHash);
    return txHash;
  });

  step(4, "Re-read validator info and current tier.");
  await tryOnChain("getTier", async () => {
    const tier = await ntm.staking.getTier(validator.address);
    kv("tier", ValidatorTier[tier] ?? String(tier));
    return tier;
  });
  await tryOnChain("getValidator(post)", async () => {
    const info = await ntm.staking.getValidatorInfo(validator.address);
    kv("stakedAmount", formatNota(info.stakedAmount));
    kv("tier", ValidatorTier[info.tier] ?? String(info.tier));
    kv("isActive", info.isActive);
    return info;
  });

  step(5, "Check remaining daily verifications for today.");
  await tryOnChain("getDailyVerificationsRemaining", async () => {
    const remaining = await ntm.staking.getDailyVerificationsRemaining(
      validator.address
    );
    kv("remaining today", remaining);
    return remaining;
  });

  step(6, "Begin the unbonding process (unstake).");
  await tryOnChain("unstake", async () => {
    const txHash = await ntm.staking.unstake();
    kv("tx hash", txHash);
    return txHash;
  });

  step(7, "After the unbonding period, claim the stake.");
  console.log(
    "    note: the protocol enforces a 14-day unbonding window before claim succeeds."
  );
  await tryOnChain("claimStake", async () => {
    const txHash = await ntm.staking.claimStake();
    kv("tx hash", txHash);
    return txHash;
  });

  step(8, "Summary.");
  console.log(
    "    Tiers map to daily verification budgets. Higher tier -> higher budget,"
  );
  console.log(
    "    more attestation rewards, but also larger exposure to slashing."
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
