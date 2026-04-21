/**
 * Example 07: Institutional Treasury
 *
 * A foundation registers its treasury wallet and requests INSTITUTIONAL
 * verification. Counterparties then verify the .nota + on-chain record
 * before wiring large transfers.
 */

import { ethers } from "ethers";
import {
  Notareum,
  ResourceType,
  VerificationLevel,
  VerificationStatus,
} from "@notareum/sdk";
import { PROVIDER, DEMO_WALLET, CONTRACTS } from "../shared/config.js";
import { section, step, kv, tryOnChain, formatNota, exitWhenDone } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 07: Institutional Treasury");

  const treasurySigner = DEMO_WALLET;
  const ntm = Notareum({
    provider: PROVIDER,
    signer: treasurySigner,
    contracts: CONTRACTS,
  });

  const treasuryAddress = "0xBe9895146f7AF43049ca1c1AE358B0541Ea49704"; // illustrative
  const chainId = 1;

  step(1, "Read the INSTITUTIONAL verification fee from the Fee Manager.");
  await tryOnChain("getVerificationFee(INSTITUTIONAL)", async () => {
    const fee = await ntm.fee.getVerificationFee(VerificationLevel.INSTITUTIONAL);
    kv("fee", formatNota(fee));
    return fee;
  });

  step(2, "Register the treasury address as a resource.");
  const resourceId = ntm.registry.computeResourceId(
    ResourceType.ADDRESS,
    chainId,
    treasuryAddress
  );
  kv("resourceId", resourceId);

  // Bind a hash of the foundation's legal/KYC package into the resource
  // registration so validators can cross-check it off-chain.
  const kycProofHash = ethers.keccak256(
    ethers.toUtf8Bytes(
      JSON.stringify({
        entity: "Acme Foundation",
        jurisdiction: "Delaware, USA",
        ein: "00-0000000",
        kycProvider: "Acme KYC Partners",
        proofVersion: 1,
      })
    )
  );
  kv("kycProofHash", kycProofHash);

  await tryOnChain("registerResource(ADDRESS)", async () => {
    const txHash = await ntm.registry.registerResource(
      ResourceType.ADDRESS,
      chainId,
      treasuryAddress,
      kycProofHash,
      "acme.foundation.treasury"
    );
    kv("tx hash", txHash);
    return txHash;
  });

  step(3, "Request INSTITUTIONAL verification.");
  await tryOnChain("requestVerification(INSTITUTIONAL)", async () => {
    const txHash = await ntm.verification.requestVerification(
      resourceId,
      VerificationLevel.INSTITUTIONAL
    );
    kv("tx hash", txHash);
    return txHash;
  });

  step(4, "Issue a .nota stating the claimed institutional status.");
  const builder = ntm.nota.create({
    type: "address",
    chainName: "ethereum",
    chainId,
    network: "mainnet",
    identifier: treasuryAddress,
    name: "Acme Foundation Treasury",
    alias: "acme.foundation.treasury",
    description: "Institutional-grade treasury wallet. KYC on file with Acme KYC Partners.",
    resourceMetadata: {
      requestedVerificationLevel: "institutional",
      kycProofHash,
      kycProvider: "Acme KYC Partners",
      entity: {
        name: "Acme Foundation",
        jurisdiction: "Delaware, USA",
        ein: "00-0000000",
      },
    },
    issuerName: "Acme Foundation",
    issuerEntityType: "organization",
  });
  await builder.sign(treasurySigner);
  builder.validate();
  const serialized = builder.serialize();
  kv("serialized bytes", serialized.length);

  // ---------------------------------------------------------------------------
  // Counterparty side
  // ---------------------------------------------------------------------------

  step(5, "Counterparty parses the .nota.");
  const parsed = ntm.nota.parse(serialized);
  ntm.nota.validate(parsed);
  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  kv(
    "signer ok",
    recovered.toLowerCase() === parsed.signature.address.toLowerCase()
  );

  step(6, "Counterparty resolves the on-chain status.");
  const info = await tryOnChain("getResource", async () =>
    ntm.registry.getResource(resourceId)
  );

  if (info) {
    const statusName =
      VerificationStatus[info.verificationStatus as VerificationStatus] ??
      String(info.verificationStatus);
    kv("on-chain status", statusName);
    kv(
      "proofHash agrees with .nota",
      info.proofHash.toLowerCase() === kycProofHash.toLowerCase()
    );
    if (info.verificationStatus === VerificationStatus.VERIFIED) {
      console.log("    ✔ Treasury is registry-verified at INSTITUTIONAL level.");
    } else {
      console.log(
        "    ! On-chain status is not yet VERIFIED. Wait for validator quorum."
      );
    }
  } else {
    console.log(
      "    (on-chain step skipped; the .nota alone asserts the claim but is not a proof)"
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
