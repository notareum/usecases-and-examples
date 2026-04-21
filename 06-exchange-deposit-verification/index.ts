/**
 * Example 06: Exchange Deposit Verification
 *
 * An exchange mints a signed .nota for a user's deposit address. The user's
 * wallet checks the file against the exchange's well-known issuer identity
 * before sending funds. A phishing variant is simulated at the end.
 */

import { ethers } from "ethers";
import { Notareum } from "@notareum/sdk";
import { PROVIDER, CONTRACTS } from "../shared/config.js";
import { section, step, kv } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 06: Exchange Deposit Verification");

  // The exchange has a single "signing identity" held in a KMS/HSM. We model
  // it as a random wallet for the demo.
  const exchangeSigner = ethers.Wallet.createRandom();
  // Per-user deposit wallets are derived ahead of time. For this demo we
  // just generate one.
  const depositWallet = ethers.Wallet.createRandom();
  // The user who is about to deposit.
  const user = ethers.Wallet.createRandom();
  // The attacker.
  const phisher = ethers.Wallet.createRandom();

  kv("Exchange signer", exchangeSigner.address);
  kv("Deposit address", depositWallet.address);
  kv("User wallet", user.address);

  const ntm = Notareum({
    provider: PROVIDER,
    signer: exchangeSigner,
    contracts: CONTRACTS,
  });

  step(1, "Exchange issues a signed .nota for the deposit address.");
  const builder = ntm.nota.create({
    type: "address",
    chainName: "ethereum",
    chainId: 1,
    network: "mainnet",
    identifier: depositWallet.address,
    name: "USDT deposit address",
    alias: "acme-exchange.deposit.user42",
    description: "One-time-use deposit slot for user #42.",
    resourceMetadata: {
      purpose: "exchange_deposit",
      userId: "42",
      asset: "USDT",
      memo: "Send USDT on Ethereum. Other chains/tokens will be lost.",
      issuedAt: Math.floor(Date.now() / 1000),
      expiresAt: Math.floor(Date.now() / 1000) + 3 * 24 * 3600,
    },
    issuerName: "Acme Exchange",
    issuerEntityType: "organization",
  });
  await builder.sign(exchangeSigner);
  builder.validate();
  const serialized = builder.serialize();
  kv("serialized bytes", serialized.length);

  // ---------------------------------------------------------------------------
  // User side
  // ---------------------------------------------------------------------------

  step(2, "User's wallet parses the .nota and checks the issuer.");
  const parsed = ntm.nota.parse(serialized);
  ntm.nota.validate(parsed);

  // The user's wallet already trusts the exchange's signer address. In a
  // real app this comes from a curated registry of well-known issuers, or
  // from an on-chain registry resolved by `ntm.registry.resolveAlias(...)`.
  const WELL_KNOWN_EXCHANGE_SIGNER = exchangeSigner.address;

  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  const signerMatches =
    recovered.toLowerCase() === WELL_KNOWN_EXCHANGE_SIGNER.toLowerCase();
  kv("recovered signer", recovered);
  kv("matches known exchange key", signerMatches);

  step(3, "User's wallet renders the deposit prompt.");
  if (signerMatches) {
    const meta = parsed.resource.metadata as { asset: string; memo?: string };
    console.log("    ---------------------------------");
    console.log(`    Deposit ${meta.asset} to`);
    console.log(`    ${parsed.resource.identifier}`);
    console.log(`    verified as: ${parsed.issuer?.name}`);
    if (meta.memo) console.log(`    note: ${meta.memo}`);
    console.log("    ---------------------------------");
    console.log("    [Confirm]  [Cancel]");
  } else {
    console.log("    ✘ Rejecting: issuer does not match known exchange key.");
  }

  // ---------------------------------------------------------------------------
  // Phishing simulation
  // ---------------------------------------------------------------------------

  step(4, "Phisher mints a fake .nota with their own signer.");
  const fakeNtm = Notareum({
    provider: PROVIDER,
    signer: phisher,
    contracts: CONTRACTS,
  });
  const fakeBuilder = fakeNtm.nota.create({
    type: "address",
    chainName: "ethereum",
    chainId: 1,
    network: "mainnet",
    identifier: phisher.address,
    name: "USDT deposit address",
    alias: "acme-exchange.deposit.user42",
    description: "Pretend exchange deposit address.",
    issuerName: "Acme Exchange",
    issuerEntityType: "organization",
  });
  await fakeBuilder.sign(phisher);
  const fakeSerialized = fakeBuilder.serialize();

  step(5, "User's wallet evaluates the fake .nota.");
  const fakeParsed = ntm.nota.parse(fakeSerialized);
  const fakeRecovered = ethers.verifyMessage(
    fakeParsed.signature.message,
    fakeParsed.signature.signature
  );
  const fakeSignerMatches =
    fakeRecovered.toLowerCase() === WELL_KNOWN_EXCHANGE_SIGNER.toLowerCase();
  kv("recovered signer", fakeRecovered);
  kv("matches known exchange key", fakeSignerMatches);

  if (!fakeSignerMatches) {
    console.log("    ✔ Phishing attempt rejected. User funds are safe.");
  } else {
    console.log("    ✘ Phishing attempt slipped through. This should NOT happen.");
  }

  void user;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
