/**
 * Example 09: Governance Voting
 *
 * Illustrates veNOTA mechanics: lock NOTA for a duration, receive voting
 * power, extend the lock, then unlock when the window expires. Longer locks
 * yield more voting power per NOTA.
 */

import { Notareum } from "@notareum/sdk";
import { PROVIDER, DEMO_WALLET, CONTRACTS } from "../shared/config.js";
import {
  section,
  step,
  kv,
  tryOnChain,
  formatNota,
  DURATIONS,
  exitWhenDone,
} from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 09: Governance Voting (veNOTA)");

  const voter = DEMO_WALLET;
  const ntm = Notareum({
    provider: PROVIDER,
    signer: voter,
    contracts: CONTRACTS,
  });

  kv("Voter address", voter.address);

  const amount = 1_000n * 10n ** 18n; // 1,000 NOTA
  kv("amount to lock", formatNota(amount));

  step(1, "Read total veNOTA supply (context).");
  await tryOnChain("totalSupply", async () => {
    const supply = await ntm.governance.getTotalSupply();
    kv("totalSupply", supply);
    return supply;
  });

  step(2, "Lock 1,000 NOTA for 1 month.");
  console.log(
    "    note: the caller must first approve() this amount on the NOTA ERC-20."
  );
  await tryOnChain("lock(1 month)", async () => {
    const txHash = await ntm.governance.lock(amount, DURATIONS.ONE_MONTH);
    kv("tx hash", txHash);
    return txHash;
  });

  step(3, "Read voting power after a short lock.");
  await tryOnChain("votingPower(short)", async () => {
    const power = await ntm.governance.getVotingPower(voter.address);
    kv("voting power", power);
    return power;
  });

  step(4, "Lock another 1,000 NOTA for 4 years (max window).");
  await tryOnChain("lock(4 years)", async () => {
    const txHash = await ntm.governance.lock(amount, DURATIONS.FOUR_YEARS);
    kv("tx hash", txHash);
    return txHash;
  });

  step(5, "Read the new voting power.");
  console.log(
    "    same NOTA amount, much longer lock -> much higher voting power."
  );
  await tryOnChain("votingPower(long)", async () => {
    const power = await ntm.governance.getVotingPower(voter.address);
    kv("voting power", power);
    return power;
  });

  step(6, "Extend an existing lock by 1 year.");
  // In a real flow you would pass the exact lockId returned by `lock`. We
  // demonstrate the call shape; the wrapper swallows the "lock not found"
  // error when running offline.
  const lockId = 1n;
  await tryOnChain(`extendLock(lockId=${lockId}, +1y)`, async () => {
    const txHash = await ntm.governance.extendLock(lockId, DURATIONS.ONE_YEAR);
    kv("tx hash", txHash);
    return txHash;
  });

  step(7, "After the lock expires, unlock and withdraw.");
  await tryOnChain(`unlock(lockId=${lockId})`, async () => {
    const txHash = await ntm.governance.unlock(lockId);
    kv("tx hash", txHash);
    return txHash;
  });

  step(8, "Summary.");
  console.log("    veNOTA rewards long-term alignment:");
  console.log("      - 1 NOTA locked for 1 month   -> small voting weight");
  console.log("      - 1 NOTA locked for 4 years   -> maximum voting weight");
  console.log("    Governance proposals weight votes by veNOTA at snapshot.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
