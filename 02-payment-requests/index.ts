/**
 * Example 02: Payment Requests
 *
 * A merchant generates a signed payment request as a .nota file. The customer
 * parses it and sees a trustworthy "pay X token to Y" prompt before approving.
 *
 * Entirely offline: no contracts required.
 */

import { ethers } from "ethers";
import { Notareum } from "@notareum/sdk";
import { PROVIDER, CONTRACTS } from "../shared/config.js";
import { section, step, kv } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 02: Payment Requests");

  const merchant = ethers.Wallet.createRandom();
  const customer = ethers.Wallet.createRandom();

  kv("Merchant wallet", merchant.address);
  kv("Customer wallet", customer.address);

  const ntm = Notareum({
    provider: PROVIDER,
    signer: merchant,
    contracts: CONTRACTS,
  });

  step(1, "Merchant builds a payment request .nota.");
  // USDC has 6 decimals. 42.50 USDC = 42_500_000 base units.
  const invoiceId = "INV-2026-000342";
  const usdcMainnet = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
  const amountBaseUnits = "42500000"; // string to avoid bigint JSON issues

  const builder = ntm.nota.create({
    type: "address",
    chainName: "ethereum",
    chainId: 1,
    network: "mainnet",
    identifier: merchant.address,
    name: "Acme Coffee - Point of Sale",
    alias: "acme.coffee",
    description: `Payment request ${invoiceId}`,
    resourceMetadata: {
      purpose: "payment_request",
      invoiceId,
      amount: amountBaseUnits,
      amountHuman: "42.50",
      token: {
        symbol: "USDC",
        address: usdcMainnet,
        decimals: 6,
      },
      expiresAt: Math.floor(Date.now() / 1000) + 15 * 60, // 15 minutes
      memo: "2x cappuccino, 1x pastry",
    },
    issuerName: "Acme Coffee Inc.",
    issuerEntityType: "organization",
  });

  step(2, "Merchant signs with the point-of-sale key.");
  await builder.sign(merchant);
  builder.validate();
  const serialized = builder.serialize();

  step(3, "Merchant hands the serialized file to the customer.");
  console.log("    (truncated preview)");
  console.log(truncateBlock(serialized, 12));

  // ---------------------------------------------------------------------------
  // Customer side
  // ---------------------------------------------------------------------------

  step(4, "Customer's wallet parses and validates the .nota file.");
  const parsed = ntm.nota.parse(serialized);
  ntm.nota.validate(parsed);

  const meta = (parsed.resource.metadata ?? {}) as {
    invoiceId: string;
    amount: string;
    amountHuman: string;
    token: { symbol: string; address: string; decimals: number };
    expiresAt: number;
    memo?: string;
  };

  step(5, "Customer's wallet verifies the merchant signature.");
  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  const sigOk = recovered.toLowerCase() === parsed.signature.address.toLowerCase();
  kv("recovered signer", recovered);
  kv("signature ok", sigOk);

  step(6, "Customer's wallet renders the payment prompt.");
  if (!sigOk) {
    console.log("    ✘ Refusing to prompt: signature invalid.");
    return;
  }

  console.log("    ---------------------------------");
  console.log(`    Pay ${meta.amountHuman} ${meta.token.symbol}`);
  console.log(`    to:    ${parsed.issuer?.name ?? "unknown merchant"}`);
  console.log(`    wallet ${parsed.resource.identifier}`);
  console.log(`    invoice ${meta.invoiceId}`);
  if (meta.memo) console.log(`    memo:  ${meta.memo}`);
  console.log(
    `    expires ${new Date(meta.expiresAt * 1000).toISOString()}`
  );
  console.log("    ---------------------------------");
  console.log("    [Approve]  [Cancel]");

  // Customer pretends to approve:
  step(7, "Customer approves. Wallet builds an ERC-20 transfer.");
  // Fully local demo: we do not broadcast. This is just what the wallet
  // would do under the hood.
  const erc20 = new ethers.Interface([
    "function transfer(address to, uint256 amount) returns (bool)",
  ]);
  const data = erc20.encodeFunctionData("transfer", [
    parsed.resource.identifier,
    meta.amount,
  ]);
  kv("to", meta.token.address);
  kv("data", data);
  console.log("    (not broadcast in this demo)");

  void customer;
}

function truncateBlock(text: string, indent: number): string {
  const pad = " ".repeat(indent);
  const lines = text.split("\n");
  const preview = lines.slice(0, 12);
  if (lines.length > 12) preview.push("... (truncated)");
  return preview.map((l) => pad + l).join("\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
