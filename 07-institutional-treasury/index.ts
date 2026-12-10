/**
 * Example 07: Institutional Treasury
 *
 * A foundation mints a .nota file for its treasury and requests INSTITUTIONAL
 * social verification: the largest quorum and the highest fee. A counterparty
 * about to wire a large transfer reads the file while the request is open.
 *
 * Example 03 plays the validators and reaches VERIFIED. This one does not: a
 * quorum of fifteen independent validators is not something a script should
 * pretend to be. It stops where an institution really stops, with a file that
 * is registered, pending, and not yet good enough for the counterparty.
 */

import { ethers } from "ethers";
import {
  NotaStatus,
  Notareum,
  VerificationLevel,
  composeNotaDraft,
  computeNotaId,
  signNotaContent,
} from "@notareum/sdk";
import {
  approveNota,
  chainTime,
  connect,
  engineIsOperator,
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
  showDraft,
  showStanding,
  step,
} from "../shared/utils.js";

async function main(): Promise<void> {
  section("Example 07: Institutional Treasury");
  const chain = await connect();

  // The foundation's issuing key. Online it gets gas money and 2,110 NOTA:
  // 2,000 for the INSTITUTIONAL request, 100 for the alias, room for a mint fee.
  const foundation = await newActor(chain, nota(2110));
  kv("Foundation issuer account", foundation.address);

  // Stands in for the foundation's multisig on Ethereum. The issuer account
  // is not the treasury, so the control proof will be "claimed": establishing
  // that the foundation controls the multisig is the validators' work.
  const treasury = ethers.Wallet.createRandom().address;
  kv("Treasury", treasury);

  const ntm = Notareum({ provider: chain.provider, signer: foundation, contracts: chain.contracts });
  const level = VerificationLevel.INSTITUTIONAL;

  step(1, "Read what INSTITUTIONAL verification costs and how many validators it takes.");
  const terms = await onChain(chain, "verification fee and quorum", async () => {
    // Prices live where they are charged: verification fees on the engine.
    const [fee, quorum] = await Promise.all([
      ntm.verification.getVerificationFee(level),
      ntm.verification.getQuorum(level),
    ]);
    kv("fee", formatNota(fee));
    kv("quorum", `${quorum} validators`);
    return { fee, quorum };
  });

  step(2, "Foundation composes and signs the content for its treasury.");
  // The legal package stays off-chain. Only its hash is published, so that a
  // validator who is shown the package can tell it is the one that was meant.
  const kycPackageHash = ethers.keccak256(
    ethers.toUtf8Bytes(
      JSON.stringify({ entity: "Acme Foundation", jurisdiction: "Delaware, USA", provider: "Acme KYC Partners", version: 1 })
    )
  );
  const draft = composeNotaDraft({
    type: "address",
    chain: { name: "ethereum", chainId: 1 },
    resource: {
      identifier: treasury,
      name: "Acme Foundation Treasury",
      alias: `acme-foundation-${runTag()}.nota`,
      description: "Treasury multisig of the Acme Foundation.",
    },
    issuer: { account: foundation.address, name: "Acme Foundation", entityType: "organization" },
    metadata: {
      entity: { name: "Acme Foundation", jurisdiction: "Delaware, USA" },
      kycProvider: "Acme KYC Partners",
      kycPackageHash,
    },
    issuedAt: await chainTime(chain),
  });
  showDraft(draft);
  const signature = await signNotaContent(draft.content, chain.deployment, foundation);
  const notaId = computeNotaId(draft.content, chain.deployment);
  kv("notaId", notaId);

  step(3, "Foundation mints the file.");
  const minted = await onChain(chain, "registry.mint", async () => {
    const fees = await ntm.registry.quoteMintFees(draft);
    if (fees.total > 0n) await approveNota(chain, foundation, chain.contracts.notaRegistry, fees.total);
    const result = await ntm.registry.mint(draft, signature);
    kv("file", `${result.fileName} (${result.file.length} bytes)`);
    return result;
  });

  step(4, "Foundation requests INSTITUTIONAL verification.");
  const requested = await onChain(
    chain,
    "verification.requestVerification",
    async () => {
      if (!(await engineIsOperator(chain))) {
        throw new Error(
          "the VerificationEngine does not hold ROLE_OPERATOR, so it cannot mark a file PENDING. On a local node, run `npm run setup:local`"
        );
      }
      await approveNota(chain, foundation, chain.contracts.verificationEngine, terms!.fee);
      await mined(chain, ntm.verification.requestVerification(notaId, level));
      const counts = await ntm.verification.getAttestations(notaId);
      const request = await ntm.verification.getVerificationRequest(counts.requestId);
      kv("request", `#${counts.requestId}, ${formatNota(request!.feeDeposited)} deposited`);
      kv("status", NotaStatus[(await ntm.registry.getNota(notaId))!.status]);
      return counts;
    },
    minted,
    terms
  );

  // ---------------------------------------------------------------------------
  // Counterparty
  // ---------------------------------------------------------------------------

  step(5, "A counterparty is handed the file and confirms it with the registry.");
  const counterparty = Notareum({ provider: chain.provider, contracts: chain.contracts });
  const seen = await onChain(chain, "nota.verify", () => counterparty.nota.verify(minted!.file), requested);
  if (seen) {
    showStanding(seen.standing);
    const counts = await counterparty.verification.getAttestations(notaId);
    kv("attestations so far", `${counts.approvals + counts.rejections} of ${terms!.quorum}`);
  }

  step(6, "Counterparty applies its own rule for a large transfer.");
  if (!seen) {
    skip("there is no confirmed file, so there is nothing to decide");
  } else {
    const { standing } = seen;
    const good = standing.state === "socially-verified" && standing.level === "institutional" && standing.canonical === true;
    if (good) {
      say("✔ Socially verified at INSTITUTIONAL level and canonical. The transfer may proceed.");
    } else {
      say(`! "${standing.label}" is not enough for this transfer.`);
      say("  The file is registered: the foundation's issuer account signed it and the registry holds it.");
      say("  The treasury address is claimed, and no validator has attested to the claim yet.");
      say("  The counterparty waits, and checks the registry again before it sends anything.");
      say("  Asking for verification is not verification.");
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(exitWhenDone);
