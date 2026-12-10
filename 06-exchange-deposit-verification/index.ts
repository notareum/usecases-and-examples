/**
 * Example 06: Exchange Deposit Verification
 *
 * An exchange mints a .nota file for a deposit address. The user's wallet
 * accepts it only if the registry confirms it AND its issuer is the account
 * the wallet already knows as the exchange. Two attacks follow: a phisher who
 * mints a perfectly valid look-alike, and one who fabricates a file that was
 * never minted.
 *
 * The lesson of this example is the one integrators most need: anyone can
 * mint. "Registered" says the content passed the gate and its issuer signed
 * it. It never says the issuer is who the file's name says.
 */

import { ethers } from "ethers";
import {
  Notareum,
  buildReceipt,
  composeNotaDraft,
  computeNotaId,
  computeNotaResourceId,
  deriveControlProof,
  readNota,
  signNotaContent,
  writeNota,
} from "@notareum/sdk";
import type { NotaStanding, NotaFile } from "@notareum/sdk";
import { approveNota, chainTime, connect, mined, newActor, nota, onChain } from "../shared/chain.js";
import { exitWhenDone, kv, say, section, short, showDraft, showStanding, step } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 06: Exchange Deposit Verification");
  const chain = await connect();

  // The exchange's issuing key (in production: an HSM), and the attacker's.
  const exchange = await newActor(chain, nota(10));
  const phisher = await newActor(chain, nota(10));
  // A per-user deposit address the exchange derived ahead of time.
  const depositAddress = ethers.Wallet.createRandom().address;

  kv("Exchange issuer account", exchange.address);
  kv("Deposit address", depositAddress);
  kv("Phisher", phisher.address);

  const ntm = Notareum({ provider: chain.provider, signer: exchange, contracts: chain.contracts });

  // The wallet ships with the issuer accounts of the exchanges it supports.
  // This pin, not the name inside a file, is what identifies the exchange.
  const KNOWN_ISSUERS: Record<string, string> = { "Acme Exchange": exchange.address };

  /** The wallet's rule for a deposit file. */
  const accept = (file: NotaFile, standing: NotaStanding | undefined): string | null => {
    if (!standing) return "not confirmed with the registry";
    if (standing.state !== "registered" && standing.state !== "socially-verified") return standing.label;
    if (file.content.issuer.account !== KNOWN_ISSUERS["Acme Exchange"]) {
      return `the issuer ${short(file.content.issuer.account, 8, 4)} is not Acme Exchange's known account`;
    }
    return null;
  };

  // ---------------------------------------------------------------------------
  // The exchange
  // ---------------------------------------------------------------------------

  step(1, "Exchange composes and signs a file for the deposit address.");
  const now = await chainTime(chain);
  const draft = composeNotaDraft({
    type: "address",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      identifier: depositAddress,
      name: "USDT deposit address",
      description: "Deposit address issued by Acme Exchange. Send USDT on Ethereum only.",
    },
    issuer: { account: exchange.address, name: "Acme Exchange", entityType: "organization" },
    // No customer identifier: everything in a file is public and permanent.
    metadata: { purpose: "exchange_deposit", asset: "USDT" },
    issuedAt: now,
    expiresAt: now + 3 * 24 * 3600,
  });
  showDraft(draft);
  const signature = await signNotaContent(draft.content, chain.deployment, exchange);
  kv("notaId", computeNotaId(draft.content, chain.deployment));

  step(2, "Exchange mints it and shows the file on the user's deposit page.");
  const genuine = await onChain(chain, "registry.mint", async () => {
    const fees = await ntm.registry.quoteMintFees(draft);
    if (fees.total > 0n) await approveNota(chain, exchange, chain.contracts.notaRegistry, fees.total);
    return ntm.registry.mint(draft, signature);
  });

  // ---------------------------------------------------------------------------
  // The user's wallet
  // ---------------------------------------------------------------------------

  const wallet = Notareum({ provider: chain.provider, contracts: chain.contracts });

  step(3, "User's wallet checks the file: the registry, then the issuer pin.");
  const checked = await onChain(chain, "nota.verify", () => wallet.nota.verify(genuine!.file), genuine);
  if (checked) {
    showStanding(checked.standing);
    const refusal = accept(checked.file, checked.standing);
    if (refusal === null) {
      say("---------------------------------");
      say(`Deposit ${checked.file.metadata?.asset} to`);
      say(`${checked.file.content.resource.identifier}`);
      say("issued by Acme Exchange (known issuer account)");
      say("---------------------------------");
      say("✔ The address is \"claimed\": the exchange asserts it, and the wallet trusts the exchange.");
    } else {
      say(`✘ Rejected: ${refusal}.`);
      process.exitCode = 1;
    }
  }

  // ---------------------------------------------------------------------------
  // Attack 1: a real mint by the wrong issuer
  // ---------------------------------------------------------------------------

  step(4, "Phisher mints a look-alike: same name, same wording, their own address.");
  const attacker = Notareum({ provider: chain.provider, signer: phisher, contracts: chain.contracts });
  const lookalike = await onChain(chain, "nota.create (phisher)", async () => {
    const result = await attacker.nota.create({
      type: "address",
      chainName: "ethereum",
      chainId: 1,
      identifier: phisher.address,
      name: "USDT deposit address",
      description: "Deposit address issued by Acme Exchange. Send USDT on Ethereum only.",
      issuerName: "Acme Exchange",
      issuerEntityType: "organization",
      metadata: { purpose: "exchange_deposit", asset: "USDT" },
    });
    say("The mint succeeds. The gate checks form and signatures. It cannot check who someone is.");
    return result;
  });

  step(5, "User's wallet checks the look-alike.");
  const fake = await onChain(chain, "nota.verify", () => wallet.nota.verify(lookalike!.file), lookalike);
  if (fake) {
    showStanding(fake.standing);
    say("It is registered, and its control proof is even \"self\": the phisher does control");
    say("the phisher's address. Neither fact makes it the exchange's.");
    const refusal = accept(fake.file, fake.standing);
    say(refusal === null ? "✘ Accepted. This should never happen." : `✔ Rejected: ${refusal}.`);
    if (refusal === null) process.exitCode = 1;
  }

  // ---------------------------------------------------------------------------
  // Attack 2: a file that was never minted
  // ---------------------------------------------------------------------------

  step(6, "Phisher skips the mint and fabricates a file with a made-up receipt.");
  // Nothing stops anyone from writing these bytes. This is the reason an
  // offline read can never be shown as "registered".
  const forgedDraft = composeNotaDraft({
    type: "address",
    chain: { name: "ethereum", chainId: 1 },
    resource: { identifier: phisher.address, name: "USDT deposit address" },
    issuer: { account: phisher.address, name: "Acme Exchange", entityType: "organization" },
    issuedAt: now,
  });
  const forgedSignature = await signNotaContent(forgedDraft.content, chain.deployment, phisher);
  const forged = writeNota({
    content: forgedDraft.content,
    signature: forgedSignature,
    receipt: buildReceipt({
      registry: chain.deployment,
      notaId: computeNotaId(forgedDraft.content, chain.deployment),
      resourceId: computeNotaResourceId(forgedDraft.content),
      ruleset: 1,
      controlProof: deriveControlProof(forgedDraft.content, forgedSignature.scheme, chain.deployment),
      transactionHash: ethers.hexlify(ethers.randomBytes(32)), // no such transaction
      blockNumber: 1,
      logIndex: 0,
      mintedAt: now + 12,
    }),
  });
  const forgedRead = readNota(forged);
  kv("offline read", `passes, state "${forgedRead.state}"`);
  say("It parses, the hashes recompute and the signature is the phisher's own. Offline, that is");
  say("all there is to check, which is why the state is \"unconfirmed\" and never more.");
  const forgedCheck = await onChain(chain, "nota.verify", () => wallet.nota.verify(forged));
  if (forgedCheck) {
    kv("state", forgedCheck.standing.state);
    for (const note of forgedCheck.standing.notes) say(`note: ${note}`);
    say("✔ The registry has no such record. The wallet refuses to load the file.");
  }

  // ---------------------------------------------------------------------------
  // Retiring the address
  // ---------------------------------------------------------------------------

  step(7, "The deposit arrives. The exchange retires the address by revoking the file.");
  const revoked = await onChain(
    chain,
    "registry.revoke",
    async () => {
      await mined(chain, ntm.registry.revoke(genuine!.notaId));
      return (await wallet.nota.verify(genuine!.file)).standing;
    },
    genuine
  );
  if (revoked) {
    kv("shown to the user as", revoked.label);
    for (const note of revoked.notes) say(`note: ${note}`);
    say("✔ A saved copy of the file now warns. Revocation marks the record; it does not erase it.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
