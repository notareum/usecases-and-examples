/**
 * Example 05: Cross-Chain Identity
 *
 * The same EVM address exists on Ethereum, Polygon and Arbitrum. Each one is
 * a different resource with its own resourceId, and the owner mints a file
 * for each from a single key. A manifest of type "metadata" then lists the
 * three files.
 *
 * What this example adds: the control proof. An externally owned account's
 * key is the same on every EVM chain, so its signature proves control of that
 * address on all of them, and the gate records "self" for each. The manifest
 * is only "claimed": it is a statement, not an address.
 */

import {
  Notareum,
  ResourceType,
  composeNotaDraft,
  computeNotaId,
  deriveControlProof,
  signNotaContent,
} from "@notareum/sdk";
import type { MintResult, NotaDraft, NotaSignature } from "@notareum/sdk";
import { approveNota, chainTime, connect, newActor, nota, onChain } from "../shared/chain.js";
import { exitWhenDone, kv, say, section, short, step } from "../shared/utils.js";

interface ChainSpec {
  name: string;
  chainId: number;
  label: string;
}

const CHAINS: ChainSpec[] = [
  { name: "ethereum", chainId: 1, label: "ETH" },
  { name: "polygon", chainId: 137, label: "POL" },
  { name: "arbitrum", chainId: 42161, label: "ARB" },
];

async function main(): Promise<void> {
  section("Example 05: Cross-Chain Identity");
  const chain = await connect();

  // One key. Four mints, so room for four mint fees.
  const user = await newActor(chain, nota(40));
  kv("User address (the same on every EVM chain)", user.address);

  const ntm = Notareum({ provider: chain.provider, signer: user, contracts: chain.contracts });

  step(1, "One address, three chains, three resources.");
  for (const c of CHAINS) {
    // keccak256(abi.encodePacked(uint8 type, uint256 chainId, bytes identifier)), computed locally.
    kv(`${c.name} (chainId ${c.chainId})`, ntm.registry.computeResourceId(ResourceType.ADDRESS, c.chainId, user.address));
  }
  say("The chain ID is part of the hash, so the same identifier gives three resourceIds.");

  step(2, "The user composes and signs one draft per chain, with the one key.");
  const issuedAt = await chainTime(chain);
  const drafts: Array<{ spec: ChainSpec; draft: NotaDraft; signature: NotaSignature }> = [];
  for (const spec of CHAINS) {
    const draft = composeNotaDraft({
      type: "address",
      chain: { name: spec.name, chainId: spec.chainId },
      resource: { identifier: user.address, name: `Primary wallet on ${spec.label}` },
      issuer: { account: user.address, entityType: "individual" },
      issuedAt,
    });
    const signature = await signNotaContent(draft.content, chain.deployment, user);
    drafts.push({ spec, draft, signature });
    // What the gate will record, worked out locally from its published rule.
    const proof = deriveControlProof(draft.content, signature.scheme, chain.deployment);
    say(`${spec.name.padEnd(9)} notaId ${short(computeNotaId(draft.content, chain.deployment))}  control proof will be "${proof}"`);
  }
  say("All three are signed for one registry. The resource's chain and the registry's chain");
  say("are different things: a file about a Polygon address is still minted on the registry chain.");

  step(3, "The user mints the three files.");
  const files = await onChain(chain, "registry.mint x3", async () => {
    const minted: Array<{ spec: ChainSpec; result: MintResult }> = [];
    for (const { spec, draft, signature } of drafts) {
      const fees = await ntm.registry.quoteMintFees(draft);
      if (fees.total > 0n) await approveNota(chain, user, chain.contracts.notaRegistry, fees.total);
      const result = await ntm.registry.mint(draft, signature);
      minted.push({ spec, result });
      say(`${spec.name.padEnd(9)} ${short(result.notaId)}  receipt says control proof "${result.nota.receipt.controlProof}"`);
    }
    return minted;
  });

  step(4, "The user mints a manifest that lists the three files.");
  // The manifest refers to files by notaId, so it can only be written once
  // they exist. Its identifier is a URI, as type "metadata" requires.
  const manifest = await onChain(
    chain,
    "nota.create",
    async () => {
      const result = await ntm.nota.create({
        type: "metadata",
        chainName: "ethereum",
        chainId: 1,
        identifier: `identity:${user.address}`,
        name: "Identity manifest",
        description: "Lists the files the same owner minted for one address on several chains.",
        issuerEntityType: "individual",
        metadata: {
          purpose: "identity_manifest",
          links: files!.map(({ spec, result }) => ({
            chain: spec.name,
            chainId: spec.chainId,
            notaId: result.notaId,
            resourceId: result.resourceId,
          })),
        },
      });
      kv("manifest", `${short(result.notaId)}  control proof "${result.nota.receipt.controlProof}"`);
      return result;
    },
    files
  );

  step(5, "A consumer follows the manifest and checks every link against the registry.");
  const consumer = Notareum({ provider: chain.provider, contracts: chain.contracts });
  await onChain(
    chain,
    "manifest links",
    async () => {
      const { file, standing } = await consumer.nota.verify(manifest!.file);
      kv("manifest", `${standing.label} Control: ${standing.controlProof}.`);
      const links = file.metadata!.links as Array<{ chain: string; notaId: string }>;
      for (const link of links) {
        // Each linked file is rebuilt from the chain and judged on its own.
        const linked = await consumer.nota.verify(await consumer.registry.reconstruct(link.notaId));
        const sameIssuer = linked.file.content.issuer.account === file.content.issuer.account;
        const ok =
          sameIssuer && linked.standing.controlProof === "self" && linked.standing.state === "registered";
        say(`${ok ? "✔" : "✘"} ${link.chain.padEnd(9)} ${linked.standing.label} Control: ${linked.standing.controlProof}. Same issuer: ${sameIssuer}.`);
      }
      say("A link counts because the linked file is registered, has the manifest's issuer, and");
      say("carries a \"self\" control proof. The manifest by itself proves nothing: it is a claim.");
    },
    manifest
  );

  step(6, "Everything this key has minted, straight from the registry's logs.");
  await onChain(
    chain,
    "registry.listMinted",
    async () => {
      for (const entry of await consumer.registry.listMinted({ issuer: user.address })) {
        say(`${entry.type.padEnd(8)} ${entry.chain.name.padEnd(9)} ${short(entry.notaId)}  ${entry.controlProof}`);
      }
    },
    manifest
  );

  step(7, "Summary.");
  say("One key, one address, three chains: three registered files, each with a \"self\" proof.");
  if (!chain.online) say("Without a chain only the drafts and their signatures exist. No file was created.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
