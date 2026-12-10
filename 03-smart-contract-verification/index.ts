/**
 * Example 03: Smart Contract Verification
 *
 * A developer mints a .nota file for a deployed contract, with a hash of its
 * ABI in the metadata, and asks validators to verify it. An integrator reads
 * the file twice: once when it is merely registered, and once after a quorum
 * of validators has attested to it.
 *
 * This is the example that shows both stages of verification. Minting is
 * registry verification: the content is well formed and the issuer signed it.
 * Social verification is the second, optional stage, and VERIFIED is its
 * outcome. Registered is not verified.
 */

import { ethers } from "ethers";
import {
  NotaStatus,
  Notareum,
  VerificationLevel,
  composeNotaDraft,
  computeNotaId,
  computeNotaResourceId,
  signNotaContent,
} from "@notareum/sdk";
import {
  LOCAL_VALIDATORS,
  approveNota,
  chainTime,
  connect,
  engineIsOperator,
  hardhatAccount,
  mined,
  newActor,
  nota,
  onChain,
  skip,
} from "../shared/chain.js";
import {
  exitWhenDone,
  formatNota,
  kv,
  runTag,
  say,
  section,
  short,
  showDraft,
  showStanding,
  step,
} from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 03: Smart Contract Verification");
  const chain = await connect();

  // The developer's key. Online it gets gas money and 250 NOTA: 100 to bind an
  // alias, 100 for a BASIC verification request, and room for a mint fee.
  const developer = await newActor(chain, nota(250));
  kv("Developer", developer.address);

  // Stands in for an AMM router the developer deployed on Ethereum. A new
  // address every run, so that runs do not compete for the same resource.
  const contractAddress = ethers.Wallet.createRandom().address;

  // The ABI is what integrators will call. Publishing its hash lets them
  // detect a swapped or downgraded interface.
  const abi = [
    "function swap(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut) external returns (uint256)",
    "function getPair(address a, address b) external view returns (address)",
  ];
  const abiHash = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(abi)));
  kv("contract", contractAddress);
  kv("abiHash", abiHash);

  const ntm = Notareum({ provider: chain.provider, signer: developer, contracts: chain.contracts });

  // ---------------------------------------------------------------------------
  // Developer: mint
  // ---------------------------------------------------------------------------

  step(1, "Developer composes and signs the content for the contract.");
  const draft = composeNotaDraft({
    type: "contract",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      identifier: contractAddress,
      name: "Acme Router v1",
      alias: `acme-router-${runTag()}.nota`,
      description: "AMM router. The source link and commit are in the metadata.",
    },
    issuer: { account: developer.address, name: "Acme Labs", entityType: "organization" },
    // A link is not allowed in a name or description (gate rule G6). It belongs here.
    metadata: { abiHash, sourceUrl: "https://github.com/acme/router-v1", commit: "a1b2c3d4e5f6" },
    issuedAt: await chainTime(chain),
  });
  showDraft(draft);
  const signature = await signNotaContent(draft.content, chain.deployment, developer);
  const notaId = computeNotaId(draft.content, chain.deployment);
  const resourceId = computeNotaResourceId(draft.content);
  kv("notaId", `${notaId} (this file)`);
  kv("resourceId", `${resourceId} (the contract, whoever describes it)`);

  step(2, "Developer mints. The file is now registered.");
  const minted = await onChain(chain, "registry.mint", async () => {
    const fees = await ntm.registry.quoteMintFees(draft);
    if (fees.total > 0n) await approveNota(chain, developer, chain.contracts.notaRegistry, fees.total);
    const result = await ntm.registry.mint(draft, signature);
    kv("file", `${result.fileName} (${result.file.length} bytes)`);
    return result;
  });

  // ---------------------------------------------------------------------------
  // Integrator: first look
  // ---------------------------------------------------------------------------

  const integrator = Notareum({ provider: chain.provider, contracts: chain.contracts });

  step(3, "Integrator reads the file and confirms it with the registry.");
  const first = await onChain(chain, "nota.verify", () => integrator.nota.verify(minted!.file), minted);
  if (first) {
    showStanding(first.standing);
    // The integrator hashes the ABI it is about to compile against and compares.
    const expected = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(abi)));
    kv("ABI hash matches the file", first.file.metadata?.abiHash === expected);
    say("Registered means the registry holds this exact content, signed by the issuer.");
    say("It does not mean the issuer deployed the contract. Anyone could mint this file.");
    say("! The integrator does not wire the router on a registered, claimed file alone.");
  }

  // ---------------------------------------------------------------------------
  // Developer: social verification
  // ---------------------------------------------------------------------------

  step(4, "Developer requests BASIC social verification.");
  const requested = await onChain(
    chain,
    "verification.requestVerification",
    async () => {
      const [fee, quorum] = await Promise.all([
        ntm.verification.getVerificationFee(VerificationLevel.BASIC),
        ntm.verification.getQuorum(VerificationLevel.BASIC),
      ]);
      kv("fee", formatNota(fee));
      kv("quorum", `${quorum} validators`);
      if (!(await engineIsOperator(chain))) {
        throw new Error(
          "the VerificationEngine does not hold ROLE_OPERATOR, so it cannot mark a file PENDING. On a local node, run `npm run setup:local`"
        );
      }
      if (!(await ntm.registry.isVerifiable(notaId))) throw new Error("the registry says the file is not verifiable");
      // The engine pulls the fee, so it needs an allowance.
      await approveNota(chain, developer, chain.contracts.verificationEngine, fee);
      await mined(chain, ntm.verification.requestVerification(notaId, VerificationLevel.BASIC));
      const record = await ntm.registry.getNota(notaId);
      kv("status", NotaStatus[record!.status]);
      return quorum;
    },
    minted
  );

  step(5, "Validators check the contract off-chain and attest.");
  let attested: true | undefined;
  if (chain.online && !chain.local) {
    skip("on a public network the validators are independent, staked parties");
    say("This script only plays them on a local node.");
  } else {
    attested = await onChain(
      chain,
      "verification.submitAttestation",
      async () => {
        for (const index of LOCAL_VALIDATORS) {
          const account = hardhatAccount(chain, index);
          const validator = Notareum({ provider: chain.provider, signer: account, contracts: chain.contracts });
          if (!(await validator.staking.isValidator(account.address))) {
            throw new Error(`Hardhat account #${index} has no stake. Run \`npm run setup:local\``);
          }
          // What a validator checks before this call: that the contract exists
          // at that address on Ethereum and that the issuer controls it.
          await mined(chain, validator.verification.submitAttestation(notaId, true));
          const counts = await validator.verification.getAttestations(notaId);
          say(
            counts.requestId === 0n
              ? `validator ${short(account.address, 8, 4)} approves: quorum reached, request resolved`
              : `validator ${short(account.address, 8, 4)} approves: ${counts.approvals} of ${requested}`
          );
        }
        return true as const;
      },
      requested
    );
  }

  // ---------------------------------------------------------------------------
  // Integrator: second look
  // ---------------------------------------------------------------------------

  step(6, "Integrator checks the same file again.");
  const second = await onChain(chain, "nota.verify", () => integrator.nota.verify(minted!.file), attested);
  if (second) {
    showStanding(second.standing);
    const resource = await integrator.registry.getResource(resourceId);
    kv("registry's canonical file for the contract", resource?.canonical === notaId ? "this file" : resource?.canonical);
  }

  step(7, "Integrator decides.");
  if (second?.standing.state === "socially-verified" && second.standing.canonical) {
    say(`✔ ${second.standing.label}. Validators with stake at risk attested to this file,`);
    say("  and it is the canonical file for the contract. The integrator wires the router.");
  } else if (first) {
    say("! Still only registered. The integrator waits for social verification.");
  } else {
    skip("no file was minted, so there is nothing to decide");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
