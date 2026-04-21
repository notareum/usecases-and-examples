/**
 * Example 01: Wallet Address Sharing
 *
 * Alice wants to receive funds from Bob. Instead of pasting a raw address
 * into a chat, she sends a signed .nota file. Bob parses it, verifies the
 * signature, and only then sends funds.
 *
 * This example is fully offline. It does not need a live Notareum deployment.
 */

import { ethers } from "ethers";
import { Notareum } from "@notareum/sdk";
import { PROVIDER, CONTRACTS } from "../shared/config.js";
import { section, step, kv } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 01: Wallet Address Sharing");

  // Two fresh wallets so we can demonstrate the "sender -> receiver" flow in
  // a single script. Alice issues the .nota; Bob verifies it.
  const alice = ethers.Wallet.createRandom();
  const bob = ethers.Wallet.createRandom();

  kv("Alice address", alice.address);
  kv("Bob address", bob.address);

  // Create an SDK instance. For offline .nota operations only `nota.*` is used,
  // but we still pass the provider and contracts so the other sub-clients are
  // available if needed.
  const ntm = Notareum({
    provider: PROVIDER,
    signer: alice,
    contracts: CONTRACTS,
  });

  step(1, "Alice builds an unsigned .nota file for her Ethereum address.");
  const builder = ntm.nota.create({
    type: "address",
    chainName: "ethereum",
    chainId: 1,
    network: "mainnet",
    identifier: alice.address,
    name: "Alice's primary wallet",
    alias: "alice.nota",
    description: "Signed address credential for receiving payments.",
    issuerName: "Alice",
    issuerEntityType: "individual",
  });

  step(2, "Alice signs the .nota file with her private key.");
  await builder.sign(alice);
  builder.validate();
  const serialized = builder.serialize();

  console.log("    signed .nota JSON (what Alice would share):");
  console.log(indent(serialized, 6));

  // ---------------------------------------------------------------------------
  // Bob's side: he just received `serialized` as a file or a pasted string.
  // ---------------------------------------------------------------------------

  step(3, "Bob parses the .nota file he received from Alice.");
  const parsed = ntm.nota.parse(serialized);
  kv("version", parsed.version);
  kv("type", parsed.type);
  kv("chain", `${parsed.chain.name} (chainId=${parsed.chain.chainId})`);
  kv("identifier", parsed.resource.identifier);
  kv("name", parsed.resource.name ?? "(none)");
  kv("alias", parsed.resource.alias ?? "(none)");

  step(4, "Bob structurally validates the file.");
  const structurallyValid = ntm.nota.isValid(parsed);
  kv("structurally valid", structurallyValid);

  step(5, "Bob cryptographically verifies the signature.");
  // The signature was produced over `signature.message`. Recover the signer
  // and confirm it matches the declared address and the resource identifier.
  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  const matchesIssuer = recovered.toLowerCase() === parsed.signature.address.toLowerCase();
  const matchesResource = recovered.toLowerCase() === parsed.resource.identifier.toLowerCase();
  kv("recovered signer", recovered);
  kv("matches signature.address", matchesIssuer);
  kv("matches resource.identifier", matchesResource);

  step(6, "Bob's UI renders the verification result.");
  if (structurallyValid && matchesIssuer && matchesResource) {
    console.log(
      `    ✔ Verified: ${parsed.issuer?.name ?? "unknown"} (${labelForChain(parsed.chain.name)})`
    );
    console.log("    Safe to send funds to:", parsed.resource.identifier);
  } else {
    console.log("    ✘ Signature failed. Do NOT send funds.");
  }

  // Demonstrate a tamper check: flip one hex digit of the address and re-verify.
  step(7, "Tamper check: an attacker swaps one character of the address.");
  const tampered = { ...parsed, resource: { ...parsed.resource, identifier: tamper(parsed.resource.identifier) } };
  const recoveredAfterTamper = ethers.verifyMessage(
    tampered.signature.message,
    tampered.signature.signature
  );
  const tamperStillMatches =
    recoveredAfterTamper.toLowerCase() === tampered.resource.identifier.toLowerCase();
  kv("tampered identifier", tampered.resource.identifier);
  kv("recovered signer", recoveredAfterTamper);
  kv("matches tampered identifier", tamperStillMatches);
  if (!tamperStillMatches) {
    console.log("    ✔ Tamper detected. Bob's wallet rejects the file.");
  }

  // We do not hit the receiver's contract here, but you could also resolve the
  // alias on-chain once the registry is deployed:
  //
  //   const resourceId = await ntm.registry.resolveAlias("alice.nota");
  //   const onchain = await ntm.registry.getResource(resourceId);
  //
  // and cross-check against `parsed`.
  void bob;
}

function labelForChain(name: string): string {
  switch (name) {
    case "ethereum": return "ETH";
    case "polygon": return "MATIC";
    case "arbitrum": return "ARB";
    case "bitcoin": return "BTC";
    default: return name.toUpperCase();
  }
}

function tamper(address: string): string {
  // Swap the last character to something different.
  const last = address.slice(-1);
  const replacement = last === "0" ? "1" : "0";
  return address.slice(0, -1) + replacement;
}

function indent(text: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return text.split("\n").map((l) => pad + l).join("\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
