/**
 * Example 01: Wallet Address Sharing
 *
 * Alice wants to receive funds from Bob. Instead of pasting a raw address
 * into a chat, she mints a .nota file for it and sends him the file. Bob's
 * wallet reads it strictly, confirms it against the registry, and only then
 * offers the address as a destination.
 *
 * This is the reference walk through the v1.1 mint flow, one call at a time:
 * compose, preflight, sign, mint, write. Composing and signing need no chain.
 * Everything else needs the registry, because in v1.1 a .nota file exists
 * only once its content has been minted.
 */

import {
  Notareum,
  NotaContainerError,
  composeNotaDraft,
  computeNotaId,
  notaTypedData,
  readNota,
  signNotaContent,
} from "@notareum/sdk";
import { approveNota, chainTime, connect, newActor, nota, onChain } from "../shared/chain.js";
import {
  exitWhenDone,
  formatNota,
  kv,
  runTag,
  sampleFile,
  saveNota,
  say,
  section,
  short,
  showDraft,
  showFile,
  showStanding,
  step,
} from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 01: Wallet Address Sharing");
  const chain = await connect();

  // A fresh key for Alice. Online she is given gas money and 100 NOTA, the
  // fee for binding an alias. Bob needs no key at all: reading is free.
  const alice = await newActor(chain, nota(100));
  kv("Alice", alice.address);

  const ntm = Notareum({ provider: chain.provider, signer: alice, contracts: chain.contracts });

  // ---------------------------------------------------------------------------
  // Alice's side: the mint flow
  // ---------------------------------------------------------------------------

  step(1, "Compose. Alice assembles the content for her Ethereum address.");
  // composeNotaDraft needs no provider. It fills the empty members, normalizes
  // the strings and checks every gate rule that can be decided locally, so a
  // mistake is reported here and not by a reverted transaction.
  const draft = composeNotaDraft({
    type: "address",
    chain: { name: "ethereum", chainId: 1, network: "mainnet" },
    resource: {
      identifier: alice.address,
      name: "Alice's primary wallet",
      alias: `alice-${runTag()}.nota`,
      description: "Receiving address for payments to Alice.",
    },
    issuer: { account: alice.address, name: "Alice", entityType: "individual" },
    // The gate judges issuedAt by the registry chain's clock, not this machine's.
    issuedAt: await chainTime(chain),
  });
  showDraft(draft);
  say("This is a draft. It is not a .nota file and must not be saved or shared as one.");

  step(2, "Preflight. The Conformance Gate checks the draft, as a free read call.");
  await onChain(chain, "registry.check", async () => {
    const preflight = await ntm.registry.check(draft);
    // Unsigned, the only rule left to fail is the signature rule, which the gate evaluates last.
    kv("ready to sign", preflight.readyToSign);
    if (!preflight.readyToSign) throw new Error(`${preflight.ruleId}: ${preflight.message}`);
  });

  step(3, "Sign. Alice signs the content as EIP-712 typed data.");
  // The domain names the registry deployment, so the signature cannot be
  // replayed on another registry or chain. A browser wallet is handed
  // `typed` through eth_signTypedData_v4; here an ethers Wallet signs.
  const typed = notaTypedData(draft.content, chain.deployment);
  kv("domain", `${typed.domain.name} ${typed.domain.version}, chain ${typed.domain.chainId}, ${typed.domain.verifyingContract}`);
  const signature = await signNotaContent(draft.content, chain.deployment, alice);
  const notaId = computeNotaId(draft.content, chain.deployment);
  kv("signature", short(signature.signature));
  kv("notaId", notaId);
  say("The notaId is the digest Alice signed. It will identify the file once it is minted.");

  step(4, "Fees. The registry collects them from whoever submits the mint.");
  const fees = await onChain(chain, "registry.quoteMintFees", async () => {
    const quote = await ntm.registry.quoteMintFees(draft);
    kv("mint fee", formatNota(quote.mintFee));
    kv("alias fee", formatNota(quote.aliasFee));
    // Fees are pulled with transferFrom, so the registry needs an allowance first.
    if (quote.total > 0n) await approveNota(chain, alice, chain.contracts.notaRegistry, quote.total);
    return quote;
  });

  step(5, "Mint. The registry runs the gate, stores the record and emits the content.");
  const minted = await onChain(
    chain,
    "registry.mint",
    async () => {
      // mint() waits for the transaction, then writes the container from the
      // NotaMinted event and reads it back with the strict reader.
      const result = await ntm.registry.mint(draft, signature);
      kv("transaction", result.transactionHash);
      kv("block", result.blockNumber);
      kv("file", `${result.file.length} bytes, saved as ${saveNota(result.fileName, result.file)}`);
      return result;
    },
    fees
  );
  if (minted) say("Only now is there a .nota file. Alice sends it to Bob.");

  // ---------------------------------------------------------------------------
  // Bob's side: he has some bytes that claim to be a .nota file
  // ---------------------------------------------------------------------------

  // Without a mint there is no file of Alice's to hand over. Bob's offline
  // steps then run on the sample file from the protocol specification.
  const received = minted?.file ?? sampleFile("address-registered.nota");
  if (!minted) {
    say("");
    say("Nothing was minted, so Bob reads the specification's sample file instead.");
  }

  step(6, "Bob reads the file. The read is strict and needs no network.");
  const file = readNota(received);
  showFile(file);
  kv("state after an offline read", file.state);
  say("The file is well formed and the issuer signed it. That is all an offline read shows.");
  say("A receipt can be fabricated, so Bob does not yet know that it was minted.");

  step(7, "Bob confirms it with the registry.");
  // Bob's client has no signer. verify() applies all five reader trust rules:
  // strict parse, recomputation, signature, pinned registry, on-chain record.
  const reader = Notareum({ provider: chain.provider, contracts: chain.contracts });
  const standing = await onChain(
    chain,
    "nota.verify",
    async () => (await reader.nota.verify(received)).standing,
    minted
  );
  if (standing) showStanding(standing);

  step(8, "Bob's wallet decides what to show.");
  if (!standing) {
    say("Not confirmed. The wallet shows the address but does not vouch for it.");
  } else if (standing.state === "registered" || standing.state === "socially-verified") {
    say(`✔ ${standing.label}`);
    say(`  Send to ${file.content.resource.identifier}`);
    if (standing.controlProof === "self") {
      say("  The signer of this file controls that address: the gate checked it at mint.");
    }
    say(`  The name "${file.content.issuer.name}" is what the issuer calls itself. Nobody has vouched for it.`);
  } else {
    say(`✘ ${standing.label}. The wallet does not offer this address as a destination.`);
  }

  step(9, "Tamper check: someone changes one byte of the file in transit.");
  const tampered = received.slice();
  tampered[tampered.length >> 1] ^= 0x01;
  try {
    readNota(tampered);
    say("✘ The altered file was accepted. This should never happen.");
    process.exitCode = 1;
  } catch (err) {
    if (!(err instanceof NotaContainerError)) throw err;
    kv("rejected with", err.code);
    say("✔ The strict reader refuses the file. There is no lenient mode.");
  }

  step(10, "Later, anyone can resolve Alice's alias to her current file.");
  await onChain(
    chain,
    "registry.resolveAlias",
    async () => {
      const alias = draft.content.resource.alias;
      const resolved = await reader.registry.resolveAlias(alias);
      kv(alias, resolved);
      kv("is the file Bob holds", resolved === file.notaId);
      say("Resolving an alias is not verification. The file it points to is judged like any other.");
    },
    minted
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
