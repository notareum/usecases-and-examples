# 03. Smart Contract Verification

DeFi is full of spoofed contracts with familiar names and similar addresses.
Notareum gives a contract's author a way to publish a signed, registered
statement about a deployment and the hash of its ABI, and gives integrators
something to check before they call it.

This is the example that shows both stages of verification.

## Registered is not verified

| Stage | What it establishes | Who vouches |
| --- | --- | --- |
| Registry verification | The content passed the Conformance Gate and its issuer signed it. Every minted file has this. | A contract |
| Social verification | A quorum of staked validators attested to the file. `VERIFIED` is its outcome. | Validators, with stake at risk |

Anyone can mint a file for any contract address. So for a contract, the
control proof is `claimed`, and a careful integrator does not wire a router on
a registered file alone. In this script the integrator looks twice: once after
the mint, and once after validators have attested.

## What this example demonstrates

- Minting a file of type `"contract"`, with the ABI hash, a source link, and a
  commit in `metadata` (a link is not allowed in a name or description)
- The two identifiers: `notaId` for this file, `resourceId` for the contract
- `ntm.verification.getVerificationFee(level)` and `getQuorum(level)`
- `ntm.registry.isVerifiable(notaId)`, approving the fee to the engine, and
  `ntm.verification.requestVerification(notaId, VerificationLevel.BASIC)`,
  which moves the file to `PENDING`
- Three validators calling `submitAttestation(notaId, true)` until the quorum
  resolves the request
- The integrator's second `verify`: "Socially verified (basic)", and the file
  is now canonical for the contract (`ntm.registry.getResource(resourceId)`)

## Run

```bash
npm run 03
```

Without a chain the content is composed and signed and the rest is skipped.

With a local chain, run `npm run setup:local` once first (see the
[root README](../README.md#running-against-a-local-chain)). The deploy script
grants no roles, and the VerificationEngine needs `ROLE_OPERATOR` before
`requestVerification` can work. The setup script grants it and stakes Hardhat
accounts #1 to #3, which this example uses as its three validators. On a
public network validators are independent parties, so the script only plays
them on chain 31337.
