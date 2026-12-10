/**
 * Example 08: Validator Staking
 *
 * The staking lifecycle through the SDK's StakingClient: tiers, staking,
 * daily limits, starting to unbond, and what happens if you try to withdraw
 * early.
 *
 * Staking has no offline part. Without a chain this example prints the tier
 * table, which is a set of protocol constants, and reports the rest as skipped.
 */

import { Notareum, StakingTier } from "@notareum/sdk";
import { approveNota, connect, mined, newActor, nota, notaBalance, onChain, revertNameOf } from "../shared/chain.js";
import { exitWhenDone, formatNota, formatTime, kv, say, section, step } from "../shared/utils.js";

const TIERS = [StakingTier.BASIC, StakingTier.PROFESSIONAL, StakingTier.ENTERPRISE, StakingTier.INSTITUTIONAL];

async function main(): Promise<void> {
  section("Example 08: Validator Staking");
  const chain = await connect();

  // A fresh validator key. Online it gets gas money and 10,000 NOTA, the
  // minimum stake.
  const stakeAmount = nota(10_000);
  const validator = await newActor(chain, stakeAmount);
  kv("Validator", validator.address);

  const ntm = Notareum({ provider: chain.provider, signer: validator, contracts: chain.contracts });

  step(1, "The tiers. Minimum stakes are constants of the staking contract.");
  for (const tier of TIERS) {
    // getTierMinimum needs no chain: the SDK carries the contract's constants.
    kv(StakingTier[tier].padEnd(13), formatNota(ntm.staking.getTierMinimum(tier)!));
  }
  await onChain(chain, "staking.getSlashRate", async () => {
    for (const tier of TIERS) {
      const bps = await ntm.staking.getSlashRate(tier);
      say(`${StakingTier[tier].padEnd(13)} loses ${Number(bps) / 100}% of its stake on a guilty verdict`);
    }
  });

  step(2, "Before staking: the account is not a validator.");
  await onChain(chain, "staking.getValidatorInfo", async () => {
    const info = await ntm.staking.getValidatorInfo(validator.address);
    kv("staked", formatNota(info.stakedAmount));
    kv("tier", StakingTier[info.tier]);
    kv("may attest", await ntm.staking.isValidator(validator.address));
  });

  step(3, `Stake ${formatNota(stakeAmount)}.`);
  const staked = await onChain(chain, "staking.stake", async () => {
    // The staking contract pulls the NOTA, so it needs an allowance first.
    await approveNota(chain, validator, chain.contracts.validatorStaking, stakeAmount);
    const receipt = await mined(chain, ntm.staking.stake(stakeAmount));
    kv("transaction", receipt.hash);
    return receipt;
  });

  step(4, "After staking: tier, and how many attestations are left today.");
  await onChain(
    chain,
    "staking.getValidatorInfo",
    async () => {
      const info = await ntm.staking.getValidatorInfo(validator.address);
      kv("staked", formatNota(info.stakedAmount));
      kv("tier", StakingTier[info.tier]);
      kv("may attest", await ntm.staking.isValidator(validator.address));
      const remaining = await ntm.staking.getDailyVerificationsRemaining(validator.address);
      kv("attestations left today", remaining === null ? "unlimited" : remaining);
      kv("rewards accrued", formatNota(info.rewardsAccrued));
      say("Attesting is example 03: submitAttestation(notaId, approved) on an open request.");
    },
    staked
  );

  step(5, "Start unbonding the whole stake.");
  const unbonding = await onChain(
    chain,
    "staking.requestUnstake",
    async () => {
      await mined(chain, ntm.staking.requestUnstake(stakeAmount));
      // The amount leaves the stake at once and stops counting toward the tier.
      const info = await ntm.staking.getValidatorInfo(validator.address);
      kv("staked", formatNota(info.stakedAmount));
      kv("tier", StakingTier[info.tier]);
      const [request] = await ntm.staking.getUnbondingRequests(validator.address);
      kv("unbonding", formatNota(request.amount));
      kv("withdrawable from", `${formatTime(request.releaseTime)} (14 days later)`);
      return request;
    },
    staked
  );

  step(6, "Try to withdraw before the 14 days are up.");
  await onChain(
    chain,
    "staking.completeUnstake",
    async () => {
      // SDK writes simulate first, so the revert is reported before anything is sent.
      const revert = await revertNameOf(() => ntm.staking.completeUnstake());
      kv("reverts with", revert);
      if (revert !== "NothingToClaim") throw new Error("expected the early withdrawal to be refused");
      kv("NOTA in the validator's wallet", formatNota(await notaBalance(chain, validator.address)));
      say("✔ Refused. After the release time, completeUnstake() pays out every matured request.");
    },
    unbonding
  );

  step(7, "Summary.");
  say("A higher tier attests more per day and earns a larger share of fees,");
  say("and loses a larger share of its stake if a dispute against it is upheld.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
