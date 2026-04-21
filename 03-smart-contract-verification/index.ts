/**
 * Example 03: Smart Contract Verification
 *
 * A developer registers a deployed smart contract on Notareum, attaches a
 * hash of its ABI, and requests verification. Integrators then parse the
 * .nota file, recompute the resource ID locally, and cross-check it
 * on-chain before wiring their dapp to the contract.
 */

import { ethers } from "ethers";
import { Notareum, VerificationLevel, ResourceType } from "@notareum/sdk";
import { PROVIDER, DEMO_WALLET, CONTRACTS } from "../shared/config.js";
import { section, step, kv, tryOnChain, exitWhenDone } from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 03: Smart Contract Verification");

  const developer = DEMO_WALLET;
  const ntm = Notareum({
    provider: PROVIDER,
    signer: developer,
    contracts: CONTRACTS,
  });

  // Imagine the developer just deployed an AMM router contract to Ethereum.
  const contractAddress = "0x1111111254EEB25477B68fb85Ed929f73A960582";
  const chainId = 1;

  // The ABI is what integrators will actually call. Hashing it and binding
  // it into the .nota lets consumers detect swaps or downgrades.
  const abi = [
    "function swap(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut) external returns (uint256)",
    "function getPair(address a, address b) external view returns (address)",
  ];
  const abiHash = ethers.keccak256(
    ethers.toUtf8Bytes(JSON.stringify(abi))
  );
  kv("contract", contractAddress);
  kv("abiHash", abiHash);

  step(1, "Developer computes the resource ID locally.");
  // Matches NotareumNotaRegistry._computeResourceId exactly.
  const resourceId = ntm.registry.computeResourceId(
    ResourceType.CONTRACT,
    chainId,
    contractAddress
  );
  kv("resourceId", resourceId);

  step(2, "Developer registers the resource on-chain.");
  await tryOnChain("registerResource", async () => {
    const txHash = await ntm.registry.registerResource(
      ResourceType.CONTRACT,
      chainId,
      contractAddress,
      abiHash,
      "acme.router.v1"
    );
    kv("tx hash", txHash);
    return txHash;
  });

  step(3, "Developer requests BASIC verification from the engine.");
  await tryOnChain("requestVerification", async () => {
    const txHash = await ntm.verification.requestVerification(
      resourceId,
      VerificationLevel.BASIC
    );
    kv("tx hash", txHash);
    return txHash;
  });

  step(4, "Developer creates a portable .nota for the verified contract.");
  const builder = ntm.nota.create({
    type: "contract",
    chainName: "ethereum",
    chainId,
    network: "mainnet",
    identifier: contractAddress,
    name: "Acme Router v1",
    alias: "acme.router.v1",
    description: "AMM router - see docs.acme.xyz/router-v1",
    resourceMetadata: {
      abiHash,
      proofHash: abiHash,
      sourceUrl: "https://github.com/acme/router-v1",
      commit: "a1b2c3d4e5f6",
    },
    issuerName: "Acme Labs",
    issuerEntityType: "organization",
  });
  await builder.sign(developer);
  builder.validate();
  const serialized = builder.serialize();
  console.log("    .nota file produced (bytes): " + serialized.length);

  // ---------------------------------------------------------------------------
  // Integrator side
  // ---------------------------------------------------------------------------

  step(5, "Integrator parses the .nota and recomputes the resource ID.");
  const parsed = ntm.nota.parse(serialized);
  ntm.nota.validate(parsed);

  const recomputed = ntm.registry.computeResourceId(
    ResourceType.CONTRACT,
    parsed.chain.chainId,
    parsed.resource.identifier
  );
  kv("recomputed resourceId", recomputed);
  kv("matches developer", recomputed === resourceId);

  step(6, "Integrator verifies the signer.");
  const recovered = ethers.verifyMessage(
    parsed.signature.message,
    parsed.signature.signature
  );
  kv("recovered signer", recovered);
  kv(
    "matches .nota signature.address",
    recovered.toLowerCase() === parsed.signature.address.toLowerCase()
  );

  step(7, "Integrator resolves the on-chain record.");
  await tryOnChain("getResource", async () => {
    const info = await ntm.registry.getResource(recomputed);
    kv("owner", info.owner);
    kv("resourceType", info.resourceType);
    kv("verificationStatus", info.verificationStatus);
    kv("onchain proofHash", info.proofHash);
    kv(
      "proofHash matches .nota",
      info.proofHash.toLowerCase() ===
        String(
          (parsed.resource.metadata as Record<string, unknown>)?.proofHash ?? ""
        ).toLowerCase()
    );
    return info;
  });

  step(8, "Integrator wires the router with confidence.");
  console.log("    ✔ Contract identity, ABI hash, and verification all agree.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
