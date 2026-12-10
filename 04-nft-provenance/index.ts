/**
 * Example 04: NFT Provenance
 *
 * A studio mints a .nota file that binds an NFT (collection and token ID) to
 * a hash of its metadata and to where it came from. Later the studio corrects
 * the record. Content is immutable in v1.1, so the correction is a successor:
 * a new file that names the one it replaces. A marketplace holding the old
 * file is told so by the registry and fetches the new one from the chain.
 *
 * What this example adds to 01: the NFT identifier grammar, succession, and
 * rebuilding a file from the chain given only its notaId.
 */

import { ethers } from "ethers";
import {
  NotaConformanceError,
  Notareum,
  composeNotaDraft,
  computeNotaId,
  computeNotaResourceId,
  signNotaContent,
} from "@notareum/sdk";
import { approveNota, chainTime, connect, newActor, nota, onChain } from "../shared/chain.js";
import {
  exitWhenDone,
  formatTime,
  kv,
  say,
  section,
  short,
  showDraft,
  showStanding,
  step,
} from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 04: NFT Provenance");
  const chain = await connect();

  // The studio's key. Two mints, so room for two mint fees.
  const studio = await newActor(chain, nota(20));
  kv("Studio", studio.address);

  // Stands in for the studio's ERC-721 collection on Ethereum.
  const collection = ethers.Wallet.createRandom().address;
  const tokenId = "1234";

  // Hash the token's metadata JSON so nobody can swap the art unnoticed.
  const tokenMetadata = {
    name: "Acme Studio Genesis #1234",
    description: "First edition of the Acme Studio Genesis series.",
    image: "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/1234.png",
    attributes: [
      { trait_type: "background", value: "aurora" },
      { trait_type: "edition", value: "genesis" },
    ],
  };
  const tokenMetadataHash = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(tokenMetadata)));

  const ntm = Notareum({ provider: chain.provider, signer: studio, contracts: chain.contracts });

  // What the studio says about the token. Only `metadataUri` changes later.
  const provenance = (metadataUri: string, issuedAt?: number) => ({
    type: "nft",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      // An NFT is identified as <EIP-55 collection address>/<decimal token ID>.
      identifier: `${collection}/${tokenId}`,
      name: tokenMetadata.name,
      description: "Provenance record for token 1234 of the Genesis series.",
    },
    issuer: { account: studio.address, name: "Acme Studio", entityType: "organization" as const },
    metadata: {
      tokenStandard: "ERC-721",
      tokenMetadataHash,
      metadataUri,
      originalMinter: studio.address,
      mintBlock: 17_500_000,
      editionOf: 10_000,
    },
    issuedAt,
  });

  // ---------------------------------------------------------------------------
  // Studio
  // ---------------------------------------------------------------------------

  step(1, "Studio composes and signs the provenance record.");
  // Every resource has exactly one valid spelling, so it has exactly one
  // resourceId. A leading zero in the token ID is refused before anything is signed.
  try {
    composeNotaDraft({ ...provenance("ipfs://example"), resource: { identifier: `${collection}/01234` } });
  } catch (err) {
    if (!(err instanceof NotaConformanceError)) throw err;
    kv(`"…/01234" is refused`, `rule ${err.rule} on ${err.field}`);
  }
  const draft = composeNotaDraft(
    provenance("ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/1234.json", await chainTime(chain))
  );
  showDraft(draft);
  const signature = await signNotaContent(draft.content, chain.deployment, studio);
  const resourceId = computeNotaResourceId(draft.content);
  kv("notaId", computeNotaId(draft.content, chain.deployment));
  kv("resourceId", resourceId);

  step(2, "Studio mints the record.");
  const original = await onChain(chain, "registry.mint", async () => {
    const fees = await ntm.registry.quoteMintFees(draft);
    if (fees.total > 0n) await approveNota(chain, studio, chain.contracts.notaRegistry, fees.total);
    const result = await ntm.registry.mint(draft, signature);
    kv("file", `${result.fileName} (${result.file.length} bytes)`);
    return result;
  });

  // ---------------------------------------------------------------------------
  // Marketplace
  // ---------------------------------------------------------------------------

  const marketplace = Notareum({ provider: chain.provider, contracts: chain.contracts });

  step(3, "Marketplace confirms the file and decides what badge it may show.");
  const listing = await onChain(chain, "nota.verify", () => marketplace.nota.verify(original!.file), original);
  if (listing) {
    showStanding(listing.standing);
    // The marketplace fetched the token's metadata itself and compares hashes.
    kv("token metadata hash matches", listing.file.metadata?.tokenMetadataHash === tokenMetadataHash);
    say(`Badge: "Provenance claimed by ${short(listing.file.content.issuer.account, 8, 4)}". Not "Authentic".`);
    say("The file is registered and the claim is the issuer's own. Whether the issuer is the");
    say("studio behind the collection is for the marketplace to check against the collection");
    say("contract, or for validators to attest to.");
  }

  // ---------------------------------------------------------------------------
  // Succession
  // ---------------------------------------------------------------------------

  step(4, "Studio moves the metadata to a new CID and corrects the record.");
  // A minted file cannot be edited. The studio mints a successor instead.
  // nota.create() is the whole mint flow in one call, and compose() inside it
  // fills in `supersedes` from the registry: the gate requires a successor to
  // name the issuer's current file for the resource.
  const successor = await onChain(
    chain,
    "nota.create",
    async () => {
      const result = await ntm.nota.create(
        provenance("ipfs://bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku/1234.json")
      );
      kv("new notaId", result.notaId);
      kv("supersedes", result.nota.content.supersedes);
      kv("names the first file", result.nota.content.supersedes === original!.notaId);
      return result;
    },
    original
  );

  step(5, "Marketplace still holds the first file. It checks it again.");
  const stale = await onChain(chain, "nota.verify", () => marketplace.nota.verify(original!.file), successor);
  if (stale) {
    showStanding(stale.standing);
    kv("superseded by", stale.standing.supersededBy);
    say("✔ The old file still parses and is still signed, and the registry says it is out of date.");
  }

  step(6, "Marketplace rebuilds the successor from the chain, given only its notaId.");
  const current = await onChain(
    chain,
    "registry.reconstruct",
    async () => {
      // The NotaMinted event carries everything in the file.
      const bytes = await marketplace.registry.reconstruct(stale!.standing.supersededBy!);
      kv("rebuilt", `${bytes.length} bytes`);
      kv("identical to the studio's copy", ethers.hexlify(bytes) === ethers.hexlify(successor!.file));
      const { file, standing } = await marketplace.nota.verify(bytes);
      kv("metadataUri", file.metadata?.metadataUri);
      kv("shown to the user as", standing.label);
      return file;
    },
    stale
  );

  step(7, "The provenance trail: every file minted for this token, newest first.");
  await onChain(
    chain,
    "registry.listMinted",
    async () => {
      for (const entry of await marketplace.registry.listMinted({ resourceId })) {
        say(
          `${formatTime(entry.issuedAt)}  ${short(entry.notaId)}  by ${short(entry.issuer, 8, 4)}` +
            (/^0x0+$/.test(entry.supersedes) ? "" : `  supersedes ${short(entry.supersedes)}`)
        );
      }
      say("This reads logs. It is a convenience for a small range, not an index.");
    },
    current
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
