/**
 * Example 04: NFT Provenance
 *
 * A studio issues a signed .nota that binds an NFT (collection + tokenId)
 * to its metadata hash and mint provenance. A marketplace parses the
 * .nota before promoting the NFT as authentic.
 */

import { ethers } from "ethers";
import { Notareum, ResourceType } from "@notareum/sdk";
import { PROVIDER, DEMO_WALLET, CONTRACTS } from "../shared/config.js";
import { section, step, kv, tryOnChain, exitWhenDone } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 04: NFT Provenance");

  const studio = DEMO_WALLET;
  const ntm = Notareum({
    provider: PROVIDER,
    signer: studio,
    contracts: CONTRACTS,
  });

  // ERC-721 collection + token id.
  const collection = "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"; // BAYC, used illustratively
  const tokenId = "1234";
  const chainId = 1;

  // The canonical identifier combines both. Consumers must recompute it the
  // same way. We use `<collection>/<tokenId>` which is common practice.
  const identifier = `${collection}/${tokenId}`;

  // Hash the token's metadata JSON so we can prove nobody swapped the art.
  const tokenMetadata = {
    name: "Acme Studio Genesis #1234",
    description: "First edition of the Acme Studio Genesis series.",
    image: "ipfs://bafybeigdyrxyz.../1234.png",
    attributes: [
      { trait_type: "background", value: "aurora" },
      { trait_type: "edition", value: "genesis" },
    ],
  };
  const metadataHash = ethers.keccak256(
    ethers.toUtf8Bytes(JSON.stringify(tokenMetadata))
  );
  kv("collection", collection);
  kv("tokenId", tokenId);
  kv("metadataHash", metadataHash);

  step(1, "Studio computes the resource ID.");
  const resourceId = ntm.registry.computeResourceId(
    ResourceType.NFT,
    chainId,
    identifier
  );
  kv("resourceId", resourceId);

  step(2, "Studio registers the NFT on-chain (optional).");
  await tryOnChain("registerResource(NFT)", async () => {
    const txHash = await ntm.registry.registerResource(
      ResourceType.NFT,
      chainId,
      identifier,
      metadataHash,
      `acme.genesis.${tokenId}`
    );
    kv("tx hash", txHash);
    return txHash;
  });

  step(3, "Studio builds and signs a provenance .nota.");
  const builder = ntm.nota.create({
    type: "nft",
    chainName: "ethereum",
    chainId,
    network: "mainnet",
    identifier,
    name: tokenMetadata.name,
    alias: `acme.genesis.${tokenId}`,
    description: "Signed provenance for Acme Studio Genesis #1234",
    resourceMetadata: {
      collection,
      tokenId,
      tokenStandard: "ERC-721",
      metadataHash,
      metadataUri: "ipfs://bafybeigdyrxyz.../1234.json",
      originalMinter: studio.address,
      mintBlock: 17_500_000,
      editionOf: 10_000,
    },
    issuerName: "Acme Studio",
    issuerEntityType: "organization",
  });
  await builder.sign(studio);
  builder.validate();
  const serialized = builder.serialize();
  console.log("    provenance .nota serialized (bytes): " + serialized.length);

  // ---------------------------------------------------------------------------
  // Marketplace side
  // ---------------------------------------------------------------------------

  step(4, "Marketplace parses and validates the .nota.");
  const parsed = ntm.nota.parse(serialized);
  ntm.nota.validate(parsed);
  kv("type", parsed.type);
  kv("chain", `${parsed.chain.name}/${parsed.chain.chainId}`);
  kv("identifier", parsed.resource.identifier);

  step(5, "Marketplace verifies the studio signature.");
  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  const signerOk =
    recovered.toLowerCase() === parsed.signature.address.toLowerCase();
  kv("recovered", recovered);
  kv("signer ok", signerOk);

  step(6, "Marketplace recomputes the resource ID and (optionally) resolves it.");
  const recomputed = ntm.registry.computeResourceId(
    ResourceType.NFT,
    parsed.chain.chainId,
    parsed.resource.identifier
  );
  kv("recomputed", recomputed);
  kv("matches studio", recomputed === resourceId);

  await tryOnChain("getResource(NFT)", async () => {
    const info = await ntm.registry.getResource(recomputed);
    kv("owner", info.owner);
    kv("status", info.verificationStatus);
    return info;
  });

  step(7, "Marketplace renders the authenticity badge.");
  if (signerOk) {
    console.log(
      `    ✔ Authentic: ${parsed.resource.name} by ${parsed.issuer?.name}`
    );
  } else {
    console.log("    ✘ Provenance failed signature check.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
