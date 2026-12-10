/**
 * Example 02: Payment Requests
 *
 * A merchant mints a short-lived .nota file that asks for a specific amount of
 * a specific token at a specific address. The customer's wallet confirms the
 * file with the registry and only then shows a "pay X to Y" prompt.
 *
 * Two things carry the request in v1.1: `metadata` (token, amount, invoice)
 * and `expiresAt`, a first-class member of the content that every reader
 * enforces. Composing and signing run anywhere. The request itself exists only
 * once it is minted.
 */

import { ethers } from "ethers";
import {
  Notareum,
  composeNotaDraft,
  computeNotaId,
  deriveNotaStanding,
  signNotaContent,
} from "@notareum/sdk";
import { approveNota, chainTime, connect, newActor, nota, onChain, skip } from "../shared/chain.js";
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

/** The shape this merchant and this wallet agreed on for a payment request's metadata. */
interface PaymentRequest {
  purpose: "payment_request";
  invoiceId: string;
  /** Base units, as a string: token amounts do not fit a JSON number. */
  amount: string;
  amountHuman: string;
  token: { symbol: string; address: string; decimals: number };
  memo: string;
}

async function main(): Promise<void> {
  section("Example 02: Payment Requests");
  const chain = await connect();

  // The point-of-sale key. Online it gets gas money and 10 NOTA, the most a
  // mint fee can be (the fee is 0 on a fresh deployment).
  const merchant = await newActor(chain, nota(10));
  kv("Merchant point of sale", merchant.address);

  const ntm = Notareum({ provider: chain.provider, signer: merchant, contracts: chain.contracts });

  // ---------------------------------------------------------------------------
  // Merchant side
  // ---------------------------------------------------------------------------

  step(1, "Merchant composes a payment request that expires in 15 minutes.");
  const now = await chainTime(chain);
  const request: PaymentRequest = {
    purpose: "payment_request",
    invoiceId: "INV-2026-000342",
    amount: "42500000", // 42.50 USDC: the token has 6 decimals
    amountHuman: "42.50",
    token: { symbol: "USDC", address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
    memo: "2x cappuccino, 1x pastry",
  };
  const draft = composeNotaDraft({
    type: "address",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      identifier: merchant.address,
      name: "Acme Coffee point of sale",
      description: `Payment request ${request.invoiceId}`,
    },
    issuer: { account: merchant.address, name: "Acme Coffee Inc.", entityType: "organization" },
    metadata: { ...request },
    issuedAt: now,
    expiresAt: now + 15 * 60,
  });
  showDraft(draft);
  kv("metadataHash", draft.content.metadataHash);
  say("The signed content carries only the hash of the metadata. The gate checks that they match.");
  say("Everything here is published on-chain for good, the amount and the memo included.");
  say("Keep anything confidential out of a payment request.");

  step(2, "Merchant signs with the point-of-sale key.");
  const signature = await signNotaContent(draft.content, chain.deployment, merchant);
  kv("signature", short(signature.signature));
  kv("notaId", computeNotaId(draft.content, chain.deployment));

  step(3, "Merchant mints the request and hands the file to the customer.");
  const minted = await onChain(chain, "registry.mint", async () => {
    const fees = await ntm.registry.quoteMintFees(draft);
    if (fees.total > 0n) await approveNota(chain, merchant, chain.contracts.notaRegistry, fees.total);
    const result = await ntm.registry.mint(draft, signature);
    kv("file", `${result.fileName} (${result.file.length} bytes), e.g. as a QR code or an NFC tap`);
    return result;
  });

  // ---------------------------------------------------------------------------
  // Customer side: all the wallet has is the bytes of the file
  // ---------------------------------------------------------------------------

  step(4, "Customer's wallet reads the file and confirms it with the registry.");
  const wallet = Notareum({ provider: chain.provider, contracts: chain.contracts });
  const verified = await onChain(chain, "nota.verify", () => wallet.nota.verify(minted!.file), minted);
  if (verified) showStanding(verified.standing);

  step(5, "Customer's wallet decides whether to show a payment prompt.");
  if (!verified) {
    skip("there is no file, and a draft is never shown to a payer");
  } else {
    const { file, standing } = verified;
    const payable = standing.state === "registered" || standing.state === "socially-verified";
    if (!payable) {
      say(`✘ Refusing to prompt: ${standing.label}.`);
    } else {
      const pay = file.metadata as unknown as PaymentRequest;
      say("---------------------------------");
      say(`Pay ${pay.amountHuman} ${pay.token.symbol}`);
      say(`to      ${file.content.resource.identifier}`);
      say(`invoice ${pay.invoiceId}`);
      say(`memo    ${pay.memo}`);
      say(`expires ${formatTime(file.content.expiresAt)}`);
      say(`payee   says it is "${file.content.issuer.name}" (${standing.label})`);
      say("---------------------------------");
      say("[Approve]  [Cancel]");
      if (standing.controlProof === "self") {
        say("The payee controls the receiving address: the gate established that at mint.");
      }
      say("Who the payee is has not been verified by anyone, and the prompt says so.");
    }
  }

  step(6, "Customer approves. The wallet builds the ERC-20 transfer from the file.");
  if (!verified) {
    skip("there is no file to pay from");
  } else {
    const pay = verified.file.metadata as unknown as PaymentRequest;
    const erc20 = new ethers.Interface(["function transfer(address to, uint256 amount) returns (bool)"]);
    kv("to (token contract)", pay.token.address);
    kv("data", short(erc20.encodeFunctionData("transfer", [verified.file.content.resource.identifier, pay.amount]), 34, 16));
    say("(not broadcast in this demo: the token lives on Ethereum mainnet)");
  }

  step(7, "Sixteen minutes later the same file is offered again.");
  if (!verified) {
    skip("there is no file to expire");
  } else {
    // The registry record does not change when a file expires; the clock does.
    // deriveNotaStanding is the decision verify() makes, as a pure function.
    const later = deriveNotaStanding(verified.file, {
      record: verified.standing.record,
      now: verified.file.content.expiresAt + 60,
    });
    kv("state", later.state);
    kv("shown to the user as", later.label);
    say("✔ An expired request is a warning, not a payment prompt.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
