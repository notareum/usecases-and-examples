/**
 * Example 10: .nota File Operations (reference tour)
 *
 * Exercises the NotaFileClient across every well-known resource type,
 * plus a governance-style custom resource type registered at runtime.
 */

import { ethers } from "ethers";
import {
  Notareum,
  ResourceType,
  registerResourceType,
  resolveResourceTypeId,
  resolveResourceTypeString,
  computeResourceId,
} from "@notareum/sdk";
import { PROVIDER, CONTRACTS } from "../shared/config.js";
import { section, step, kv, truncate } from "../shared/utils.js";

interface Case {
  typeString: string;
  typeId: number;
  chainName: string;
  chainId: number;
  identifier: string;
  name: string;
  metadata?: Record<string, unknown>;
}

async function main(): Promise<void> {
  section("Example 10: .nota File Operations");

  const issuer = ethers.Wallet.createRandom();
  const ntm = Notareum({
    provider: PROVIDER,
    signer: issuer,
    contracts: CONTRACTS,
  });

  kv("Issuer address", issuer.address);
  kv("Well-known resource types", Object.entries(ResourceType));

  const cases: Case[] = [
    {
      typeString: "address",
      typeId: ResourceType.ADDRESS,
      chainName: "ethereum",
      chainId: 1,
      identifier: "0x1111111111111111111111111111111111111111",
      name: "EOA wallet",
    },
    {
      typeString: "transaction",
      typeId: ResourceType.TRANSACTION,
      chainName: "ethereum",
      chainId: 1,
      identifier:
        "0x2222222222222222222222222222222222222222222222222222222222222222",
      name: "Settlement tx",
    },
    {
      typeString: "contract",
      typeId: ResourceType.CONTRACT,
      chainName: "polygon",
      chainId: 137,
      identifier: "0x3333333333333333333333333333333333333333",
      name: "AMM router",
    },
    {
      typeString: "ipfs",
      typeId: ResourceType.IPFS,
      chainName: "ipfs",
      chainId: 0,
      identifier: "bafybeigdyrxyzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
      name: "Off-chain artifact (IPFS CID)",
    },
    {
      typeString: "nft",
      typeId: ResourceType.NFT,
      chainName: "ethereum",
      chainId: 1,
      identifier: "0x4444444444444444444444444444444444444444/7",
      name: "Acme Genesis #7",
      metadata: { tokenStandard: "ERC-721" },
    },
    {
      typeString: "metadata",
      typeId: ResourceType.METADATA,
      chainName: "ethereum",
      chainId: 1,
      identifier: "identity-manifest-0xDEADBEEF",
      name: "Identity manifest",
    },
  ];

  // ---------------------------------------------------------------------------
  // Run each type through the full lifecycle.
  // ---------------------------------------------------------------------------

  let caseIndex = 1;
  for (const c of cases) {
    step(caseIndex++, `Type "${c.typeString}" (id=${c.typeId})`);

    // create
    const builder = ntm.nota.create({
      type: c.typeString,
      chainName: c.chainName,
      chainId: c.chainId,
      identifier: c.identifier,
      name: c.name,
      resourceMetadata: c.metadata,
      issuerName: "Example Issuer",
      issuerEntityType: "individual",
    });

    // sign
    await builder.sign(issuer);

    // validate + serialize
    builder.validate();
    const serialized = builder.serialize();
    kv("    serialized bytes", serialized.length);

    // parse + isValid
    const parsed = ntm.nota.parse(serialized);
    kv("    isValid", ntm.nota.isValid(parsed));

    // compute resource ID (two equivalent ways)
    const ridA = ntm.registry.computeResourceId(
      c.typeId,
      c.chainId,
      c.identifier
    );
    const ridB = computeResourceId(c.typeId, c.chainId, c.identifier);
    kv("    resourceId", ridA);
    kv("    core + SDK agree", ridA === ridB);

    // type string / id round-trip
    const roundTripId = resolveResourceTypeId(c.typeString);
    const roundTripStr = resolveResourceTypeString(c.typeId);
    kv(
      "    type round-trip",
      `${c.typeString} -> ${roundTripId} -> ${roundTripStr}`
    );

    // signature recovery
    const recovered = ethers.verifyMessage(
      parsed.signature.message,
      parsed.signature.signature
    );
    kv(
      "    signer ok",
      recovered.toLowerCase() === parsed.signature.address.toLowerCase()
    );
  }

  // ---------------------------------------------------------------------------
  // Governance-added resource type.
  // ---------------------------------------------------------------------------

  step(caseIndex++, "Governance adds a new resource type: 'did' (typeId=10).");
  // In reality a governance proposal calls `registry.addResourceType(10, "did")`.
  // Off-chain code (like this SDK) must mirror that mapping so it can resolve
  // the string to an id when building .nota files. That's what
  // `registerResourceType` does locally.
  registerResourceType(10, "did");

  const didIdentifier = "did:notareum:0xDEADBEEF";
  const didBuilder = ntm.nota.create({
    type: "did",
    chainName: "ethereum",
    chainId: 1,
    identifier: didIdentifier,
    name: "Acme DID",
    issuerName: "Acme",
    issuerEntityType: "organization",
  });
  await didBuilder.sign(issuer);
  didBuilder.validate();
  const didSerialized = didBuilder.serialize();
  const didParsed = ntm.nota.parse(didSerialized);
  kv("did .nota bytes", didSerialized.length);
  kv("did isValid", ntm.nota.isValid(didParsed));
  // Note: computeResourceId for governance-added typeIds requires the current
  // SDK build to accept the new id. If your SDK version still caps the
  // resourceType at 0-5, skip the local compute and rely on the contract's
  // _computeResourceId (which is authoritative).
  try {
    const didRid = ntm.registry.computeResourceId(10, 1, didIdentifier);
    kv("did resourceId (local)", didRid);
  } catch (err) {
    kv(
      "did resourceId (local)",
      "unavailable in this SDK build (expected for custom typeIds > 5)"
    );
    void err;
  }

  // ---------------------------------------------------------------------------
  // Negative cases: what validation catches.
  // ---------------------------------------------------------------------------

  step(caseIndex++, "Negative cases: validation and parsing errors.");

  // Unknown type string -> create() throws before we ever sign.
  try {
    ntm.nota.create({
      type: "not-a-real-type",
      chainName: "ethereum",
      chainId: 1,
      identifier: "0x00",
    });
  } catch (err) {
    kv(
      "unknown type rejected",
      truncate(err instanceof Error ? err.message : String(err), 80)
    );
  }

  // Malformed JSON -> parse() throws.
  try {
    ntm.nota.parse("{ not json");
  } catch (err) {
    kv(
      "malformed JSON rejected",
      truncate(err instanceof Error ? err.message : String(err), 80)
    );
  }

  // Missing required field.
  try {
    ntm.nota.parse(JSON.stringify({ version: "1.0" }));
  } catch (err) {
    kv(
      "missing field rejected",
      truncate(err instanceof Error ? err.message : String(err), 80)
    );
  }

  step(caseIndex++, "Done. All operations exercised.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
