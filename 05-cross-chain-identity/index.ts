/**
 * Example 05: Cross-Chain Identity
 *
 * The same EVM address can be declared on several chains. Each chain
 * produces a distinct Notareum resourceId, but the issuer can link them
 * together with a single "identity manifest" .nota of type "metadata".
 */

import { ethers } from "ethers";
import { Notareum, ResourceType } from "@notareum/sdk";
import { PROVIDER, CONTRACTS } from "../shared/config.js";
import { section, step, kv } from "../shared/utils.js";

interface ChainSpec {
  name: string;
  chainId: number;
  network: string;
  label: string;
}

async function main(): Promise<void> {
  section("Example 05: Cross-Chain Identity");

  // Same wallet, many chains. For EVM chains the address is identical
  // because the derivation is chain-agnostic.
  const user = ethers.Wallet.createRandom();
  const ntm = Notareum({
    provider: PROVIDER,
    signer: user,
    contracts: CONTRACTS,
  });
  kv("user address (same on all EVM)", user.address);

  const chains: ChainSpec[] = [
    { name: "ethereum", chainId: 1, network: "mainnet", label: "ETH" },
    { name: "polygon", chainId: 137, network: "mainnet", label: "MATIC" },
    { name: "arbitrum", chainId: 42161, network: "mainnet", label: "ARB" },
  ];

  step(1, "Compute the resource ID on each chain.");
  const idsByChain: Record<string, string> = {};
  for (const c of chains) {
    const rid = ntm.registry.computeResourceId(
      ResourceType.ADDRESS,
      c.chainId,
      user.address
    );
    idsByChain[c.name] = rid;
    kv(`${c.name} (chainId=${c.chainId})`, rid);
  }
  console.log(
    "    note: same identifier, different chainIds -> different resourceIds."
  );

  step(2, "Produce a signed .nota for each chain.");
  const serializedByChain: Record<string, string> = {};
  for (const c of chains) {
    const builder = ntm.nota.create({
      type: "address",
      chainName: c.name,
      chainId: c.chainId,
      network: c.network,
      identifier: user.address,
      name: `Primary wallet on ${c.label}`,
      issuerName: "User",
      issuerEntityType: "individual",
    });
    await builder.sign(user);
    builder.validate();
    serializedByChain[c.name] = builder.serialize();
    kv(`${c.name} .nota bytes`, serializedByChain[c.name].length);
  }

  step(3, "Build a single identity manifest that links all three.");
  // A manifest is a type="metadata" .nota whose resource.metadata lists the
  // child resources. The identifier is a stable user-chosen namespace.
  const manifestIdentifier = `identity:${user.address}`;
  const manifest = ntm.nota.create({
    type: "metadata",
    chainName: "ethereum",
    chainId: 1,
    network: "mainnet",
    identifier: manifestIdentifier,
    name: "Unified Identity Manifest",
    description: "Links the same owner's addresses across multiple chains.",
    resourceMetadata: {
      purpose: "identity_manifest",
      owner: user.address,
      links: chains.map((c) => ({
        chain: c.name,
        chainId: c.chainId,
        address: user.address,
        resourceId: idsByChain[c.name],
      })),
    },
    issuerName: "User",
    issuerEntityType: "individual",
  });
  await manifest.sign(user);
  manifest.validate();
  const manifestSerialized = manifest.serialize();
  kv("manifest bytes", manifestSerialized.length);

  step(4, "A consumer verifies each link + the manifest signature.");
  const parsedManifest = ntm.nota.parse(manifestSerialized);
  ntm.nota.validate(parsedManifest);
  const recovered = ethers.verifyMessage(
    parsedManifest.signature.message,
    parsedManifest.signature.signature
  );
  kv(
    "manifest signer ok",
    recovered.toLowerCase() === parsedManifest.signature.address.toLowerCase()
  );

  for (const c of chains) {
    const parsed = ntm.nota.parse(serializedByChain[c.name]);
    const sigSigner = ethers.verifyMessage(
      parsed.signature.message,
      parsed.signature.signature
    );
    const ok =
      sigSigner.toLowerCase() === parsed.signature.address.toLowerCase() &&
      parsed.resource.identifier.toLowerCase() === user.address.toLowerCase();
    kv(`${c.name} link ok`, ok);
  }

  step(5, "Summary.");
  console.log("    One key, one identity, three chains.");
  console.log("    Same wallet. Different resource IDs. Linked via a signed manifest.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
