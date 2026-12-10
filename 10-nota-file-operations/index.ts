/**
 * Example 10: .nota File Operations (reference tour)
 *
 * Everything the SDK does with a .nota file that needs no chain at all:
 * composing drafts for every resource type, the rules a draft must pass, the
 * EIP-712 request an issuer signs, the strict reader, and importing a v1.0
 * JSON document.
 *
 * It also marks the edge of what "offline" means in v1.1. You can compose,
 * sign and read here. You cannot create a file: that takes a mint, and the
 * other examples do it.
 */

import { ethers } from "ethers";
import {
  NOTA_ZERO_HASH,
  NotaConformanceError,
  NotaContainerError,
  NotaFileClient,
  ResourceType,
  UntrustedRegistryError,
  composeNotaDraft,
  computeNotaId,
  computeNotaResourceId,
  deriveNotaStanding,
  extractMintedBody,
  importLegacyNota,
  isLegacyNotaDocument,
  notaTypedData,
  readNota,
  recoverNotaSigner,
  registerResourceType,
  resolveResourceTypeId,
  signNotaContent,
  verifyNotaSignature,
} from "@notareum/sdk";
import type { NotaDraftInput, RegistryDeployment } from "@notareum/sdk";
import { DEPLOYMENT } from "../shared/config.js";
import { formatTime, kv, sampleFile, say, section, short, step } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 10: .nota File Operations");
  say("This example never touches a chain.");

  const issuer = ethers.Wallet.createRandom();
  kv("Issuer", issuer.address);

  // The registry a draft is meant for. Signing needs it even offline: it is
  // the EIP-712 domain, and it is what stops a signature being replayed elsewhere.
  const registry: RegistryDeployment = {
    chainId: DEPLOYMENT.chainId,
    address: ethers.getAddress(DEPLOYMENT.contracts.notaRegistry),
  };

  const base = (type: string, chainName: string, chainId: number, identifier: string): NotaDraftInput => ({
    type,
    chain: { name: chainName, chainId },
    resource: { identifier },
    issuer: { account: issuer.address },
  });

  // ---------------------------------------------------------------------------
  // Composing
  // ---------------------------------------------------------------------------

  step(1, "A draft for every resource type. Each type has one spelling for its identifier.");
  const evm = ethers.getAddress("0x52908400098527886e0f7030069857d2e4169ee7");
  const cases: Array<[string, NotaDraftInput]> = [
    ["an EVM address, EIP-55 checksummed", base("address", "ethereum", 1, evm)],
    ["a transaction hash, lowercase", base("transaction", "ethereum", 1, "0x" + "2f".repeat(32))],
    ["a contract on Polygon", base("contract", "polygon", 137, evm)],
    ["a bare CID, no ipfs:// prefix", base("ipfs", "ipfs", 0, "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi")],
    ["collection/tokenId", base("nft", "ethereum", 1, `${evm}/7`)],
    ["a URI", base("metadata", "ethereum", 1, "https://example.org/manifests/acme.json")],
    ["a non-EVM address: chainId 0", base("address", "bitcoin", 0, "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")],
  ];
  for (const [what, input] of cases) {
    const draft = composeNotaDraft(input);
    say(`${input.type.padEnd(11)} (type ${resolveResourceTypeId(input.type)})  ${what}`);
    say(`  ${short(draft.content.resource.identifier, 34, 6)}  ->  resourceId ${short(computeNotaResourceId(draft.content))}`);
  }
  kv("well-known type IDs", Object.entries(ResourceType).map(([name, id]) => `${id} ${name}`).join(", "));

  step(2, "What a draft is refused for, before anything is signed.");
  // composeNotaDraft applies every Conformance Gate rule that can be decided
  // from the content alone. The error names the rule and the member.
  const good = base("address", "ethereum", 1, evm);
  const refusals: Array<[string, NotaDraftInput]> = [
    ["an address without its checksum", base("address", "ethereum", 1, evm.toLowerCase())],
    ["an ipfs:// prefix (allowed in v1.0)", base("ipfs", "ipfs", 0, "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi")],
    ["a token ID with a leading zero", base("nft", "ethereum", 1, `${evm}/007`)],
    ["an alias that does not end in .nota", { ...good, resource: { identifier: evm, alias: "alice" } }],
    ["a link in a name", { ...good, resource: { identifier: evm, name: "Visit https://evil.example" } }],
    ["a second address in a name", { ...good, resource: { identifier: evm, name: `Send to 0x${"ab".repeat(20)}` } }],
    ["a right-to-left override in a name", { ...good, resource: { identifier: evm, name: "Alice‮ecila" } }],
    ["a zero-width space in a name", { ...good, resource: { identifier: evm, name: "Ali​ce" } }],
    ["two spaces in a row", { ...good, resource: { identifier: evm, name: "Alice  wallet" } }],
    ["a type the registry does not know", base("wallet", "ethereum", 1, evm)],
    ["an uppercase chain name", base("address", "Ethereum", 1, evm)],
  ];
  for (const [what, input] of refusals) {
    try {
      composeNotaDraft(input);
      say(`✘ ${what}: accepted. This should not happen.`);
      process.exitCode = 1;
    } catch (err) {
      if (!(err instanceof NotaConformanceError)) throw err;
      say(`${err.rule.padEnd(3)} ${err.field.padEnd(20)} ${what}`);
    }
  }
  say("G rules are the gate's. T rules are the text safety rules, which a reader enforces too.");

  step(3, "Governance adds a resource type. The SDK is told about it.");
  // On-chain this is registry.addResourceType(10, "did"), a governance action.
  // Off-chain code mirrors the mapping so it can turn the name into an ID.
  registerResourceType(10, "did");
  const did = composeNotaDraft(base("did", "ethereum", 1, "did:example:123456789abcdefghi"));
  kv("did", `type ${resolveResourceTypeId("did")}, resourceId ${short(computeNotaResourceId(did.content))}`);
  say("A governance-added type has no grammar in ruleset 1 beyond printable ASCII.");

  step(4, "Metadata is canonical JSON, bound to the content by its hash.");
  const withMetadata = composeNotaDraft({
    ...good,
    resource: { identifier: evm, name: "Treasury" },
    metadata: { tags: ["treasury"], website: "https://example.org", decimals: 18 },
  });
  kv("bytes as minted", new TextDecoder().decode(withMetadata.metadata!));
  kv("content.metadataHash", withMetadata.content.metadataHash);
  kv("with no metadata the hash is zero", composeNotaDraft(good).content.metadataHash === NOTA_ZERO_HASH);
  say("Member names are sorted and nothing is escaped, so one object has exactly one encoding.");

  // ---------------------------------------------------------------------------
  // Signing
  // ---------------------------------------------------------------------------

  step(5, "The EIP-712 request, its digest, and the signature.");
  const draft = composeNotaDraft({
    ...good,
    resource: { identifier: evm, name: "Treasury", alias: "treasury-example.nota" },
    issuer: { account: issuer.address, name: "Example Labs", entityType: "organization" },
  });
  const typed = notaTypedData(draft.content, registry);
  kv("primary type", typed.primaryType);
  kv("domain", `${typed.domain.name} ${typed.domain.version}, chain ${typed.domain.chainId}, ${typed.domain.verifyingContract}`);
  kv("issuedAt", `${formatTime(typed.message.issuedAt)} (the local clock; a mint needs the registry chain's)`);
  const notaId = computeNotaId(draft.content, registry);
  kv("notaId", notaId);
  const signature = await signNotaContent(draft.content, registry, issuer);
  kv("scheme", signature.scheme);
  kv("recovered signer is the issuer", recoverNotaSigner(notaId, signature.signature) === issuer.address);
  // Change anything and the signature no longer covers it.
  const edited = { ...draft.content, resource: { ...draft.content.resource, name: "Treasury 2" } };
  kv("valid for edited content", verifyNotaSignature(edited, registry, signature));
  // Another registry is another domain: another notaId, and the signature does not carry over.
  const elsewhere: RegistryDeployment = { chainId: 1, address: registry.address };
  kv("same notaId on another registry", computeNotaId(draft.content, elsewhere) === notaId);
  kv("valid on another registry", verifyNotaSignature(draft.content, elsewhere, signature));
  say("This is still a draft. Signed content becomes a .nota file when the registry mints it.");

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  step(6, "The strict reader, on the two sample files from the specification.");
  const registered = sampleFile("address-registered.nota");
  const verified = sampleFile("address-verified.nota");
  const file = readNota(verified);
  for (const revision of file.container.revisions) {
    say(`revision ${revision.revision}: ${revision.objects.map((o) => o.type).join(" ")}`);
  }
  kv("content", `${file.content.type} ${file.content.resource.identifier}, "${file.content.resource.name}"`);
  kv("issuer", `${file.content.issuer.account}, signature ${file.signatureVerified ? "checked" : "not checkable offline"}`);
  kv("receipt", `registry ${short(file.receipt.registry.address, 8, 4)} on chain ${file.receipt.registry.chainId}, block ${file.receipt.blockNumber}`);
  kv("status annex", `"${file.statusSnapshot?.status}" (${file.statusSnapshot?.level}) as of block ${file.statusSnapshot?.asOfBlock}`);
  // The annex is a cached snapshot someone appended. It is not a proof.
  const standing = deriveNotaStanding(file);
  kv("what a reader may show", `${standing.label}. ${standing.notes[0]}`);
  say("The annex says \"verified\" and the reader still shows \"Not confirmed\": only the");
  say("registry can say more. These two samples in fact carry placeholder receipts.");
  // An annex is appended after the minted body and never changes it.
  kv(
    "minted body equals the unannotated sample",
    ethers.hexlify(extractMintedBody(verified)) === ethers.hexlify(registered)
  );

  step(7, "A reader pins the registries it trusts. A file cannot nominate its own.");
  // A NotaFileClient with no registry still reads. Here it trusts one deployment.
  const reader = new NotaFileClient(undefined, { trustedRegistries: [registry] });
  try {
    await reader.open(registered);
    say("✘ Opened a file from an unknown registry. This should not happen.");
    process.exitCode = 1;
  } catch (err) {
    if (!(err instanceof UntrustedRegistryError)) throw err;
    kv("refused", `the file names chain ${err.registry.chainId}, ${err.registry.address}`);
  }

  step(8, "Damaged or foreign bytes. Each has its own error code.");
  const tampered = registered.slice();
  tampered[tampered.length >> 1] ^= 0x01;
  const broken: Array<[string, Uint8Array]> = [
    ["one bit flipped", tampered],
    ["cut short", registered.slice(0, registered.length - 20)],
    ["a byte appended", Uint8Array.from([...registered, 0])],
    ["not a .nota file", new TextEncoder().encode("hello")],
    ["a v1.0 JSON document", new TextEncoder().encode('{"version":"1.0"}')],
  ];
  for (const [what, bytes] of broken) {
    try {
      readNota(bytes);
      say(`✘ ${what}: accepted. This should not happen.`);
      process.exitCode = 1;
    } catch (err) {
      if (!(err instanceof NotaContainerError)) throw err;
      say(`${err.code.padEnd(16)} ${what}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Legacy documents
  // ---------------------------------------------------------------------------

  step(9, "A v1.0 JSON document is imported as a draft, never read as a file.");
  const legacy = JSON.stringify({
    version: "1.0",
    type: "address",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      identifier: evm.toLowerCase(),
      name: "Alice's wallet",
      description: "See https://alice.example for details",
    },
    verification: { status: "verified", level: "basic" },
    signature: {
      algorithm: "ECDSA",
      curve: "secp256k1",
      address: issuer.address,
      message: "legacy",
      signature: "0x00",
      timestamp: 1700000000,
    },
    issuer: { address: issuer.address, name: "Alice", verified: true },
  });
  kv("is a legacy document", isLegacyNotaDocument(legacy));
  const imported = importLegacyNota(legacy);
  for (const note of imported.notes) say(`changed: ${note}`);
  for (const issue of imported.issues) say(`blocks minting: ${issue.rule} ${issue.field} ${issue.message}`);
  say("Its \"verified\" block is dropped. A v1.0 document says that about itself, and is not believed.");
  // The issuer fixes what v1.1 refuses and composes the draft again.
  const c = imported.draft.content;
  const fixed = composeNotaDraft({
    type: c.type,
    chain: c.chain,
    resource: { ...c.resource, description: "Personal wallet. The website is in the metadata." },
    issuer: { account: c.issuer.account, name: c.issuer.name },
    metadata: { website: "https://alice.example" },
  });
  kv("after the fix", `a conforming draft for ${fixed.content.resource.identifier}`);
  say("From here it is an ordinary draft: sign it and mint it, as in example 01.");

  step(10, "Done.");
  say("Composed, checked, signed and read, all without a chain. No file was created.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
