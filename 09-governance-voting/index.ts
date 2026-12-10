/**
 * Example 09: Governance Voting (veNOTA)
 *
 * Lock NOTA, receive voting power. Every lock is its own NFT with a token ID,
 * its power is proportional to the time left on it, and an account's voting
 * power is the sum over the locks it owns.
 *
 * Like staking, this has no offline part: without a chain the steps are
 * reported as skipped.
 */

import { Notareum } from "@notareum/sdk";
import { approveNota, connect, mined, newActor, nota, onChain, revertNameOf } from "../shared/chain.js";
import { DURATIONS, exitWhenDone, formatNota, formatTime, kv, say, section, step } from "../shared/utils.js";

/** Voting power has 18 decimals, like NOTA. Two are plenty to read. */
function formatPower(power: bigint): string {
  const hundredths = power / 10n ** 16n;
  const whole = (hundredths / 100n).toLocaleString("en-US");
  return `${whole}.${(hundredths % 100n).toString().padStart(2, "0")} votes`;
}

async function main(): Promise<void> {
  section("Example 09: Governance Voting (veNOTA)");
  const chain = await connect();

  // A fresh voter key. Online it gets gas money and 2,500 NOTA to lock.
  const voter = await newActor(chain, nota(2500));
  kv("Voter", voter.address);

  const ntm = Notareum({ provider: chain.provider, signer: voter, contracts: chain.contracts });
  const amount = nota(1000);

  step(1, "Context: all locks together.");
  await onChain(chain, "governance.getTotalVotingPower", async () => {
    kv("locks in existence", await ntm.governance.getLockCount());
    kv("total voting power", formatPower(await ntm.governance.getTotalVotingPower()));
  });

  step(2, "A lock shorter than 91 days is refused.");
  const allowance = await onChain(chain, "governance.createLock (30 days)", async () => {
    // veNOTA pulls the NOTA, so it needs an allowance. One approval covers this script.
    await approveNota(chain, voter, chain.contracts.veNota, nota(2500));
    const revert = await revertNameOf(() => ntm.governance.createLock(amount, DURATIONS.ONE_DAY * 30n));
    kv("reverts with", revert);
    if (revert !== "DurationTooShort") throw new Error("expected a 30-day lock to be refused");
    return true as const;
  });

  step(3, "Lock 1,000 NOTA for 91 days, the minimum.");
  const short = await onChain(
    chain,
    "governance.createLock (91 days)",
    async () => {
      await mined(chain, ntm.governance.createLock(amount, DURATIONS.MIN_LOCK));
      // The lock is an NFT. Its token ID is the newest one the account owns.
      const ids = await ntm.governance.getLockIds(voter.address);
      return ids[ids.length - 1];
    },
    allowance
  );

  step(4, "Lock another 1,000 NOTA for 1,461 days, the maximum.");
  const long = await onChain(
    chain,
    "governance.createLock (1,461 days)",
    async () => {
      await mined(chain, ntm.governance.createLock(amount, DURATIONS.MAX_LOCK));
      const ids = await ntm.governance.getLockIds(voter.address);
      return ids[ids.length - 1];
    },
    short
  );

  step(5, "Same amount, different durations, very different power.");
  await onChain(
    chain,
    "governance.getLocks",
    async () => {
      for (const lock of await ntm.governance.getLocks(voter.address)) {
        say(`lock #${lock.tokenId}: ${formatNota(lock.amount)} until ${formatTime(lock.lockEnd).slice(0, 10)} -> ${formatPower(lock.votingPower)}`);
      }
      kv("the account's voting power", formatPower(await ntm.governance.getVotingPower(voter.address)));
      say("Power is amount x time left / 1,461 days x 10, so it decays to zero at expiry.");
    },
    long
  );

  step(6, "Add 500 NOTA to the short lock, then extend it to a year from now.");
  await onChain(
    chain,
    "governance.increaseLockAmount, extendLock",
    async () => {
      await mined(chain, ntm.governance.increaseLockAmount(short!, nota(500)));
      kv("after adding 500 NOTA", formatPower((await ntm.governance.getLock(short!)).votingPower));
      // extendLock takes a new duration counted from now, not a number of days to add.
      await mined(chain, ntm.governance.extendLock(short!, DURATIONS.ONE_YEAR));
      const lock = await ntm.governance.getLock(short!);
      kv("after extending", `${formatPower(lock.votingPower)}, until ${formatTime(lock.lockEnd).slice(0, 10)}`);
      kv("the account's voting power", formatPower(await ntm.governance.getVotingPower(voter.address)));
    },
    long
  );

  step(7, "Try to withdraw a lock that has not expired.");
  await onChain(
    chain,
    "governance.withdraw",
    async () => {
      const revert = await revertNameOf(() => ntm.governance.withdraw(short!));
      kv("reverts with", revert);
      if (revert !== "LockNotExpired") throw new Error("expected the early withdrawal to be refused");
      say("✔ Refused. Once a lock expires, withdraw(tokenId) returns the NOTA and burns the NFT.");
    },
    long
  );

  step(8, "Summary.");
  say("veNOTA rewards commitment: the longer NOTA is locked, the more it counts,");
  say("and a lock that is running out counts for less every day.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
