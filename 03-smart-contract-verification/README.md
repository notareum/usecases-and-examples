# 03. Smart Contract Verification

DeFi is full of spoofed contracts with identical names and similar addresses
pointing at malicious code. Notareum gives contract authors a way to publish
a signed, on-chain-registered attestation of their deployment and its ABI
hash. Integrators then verify the `.nota` file before calling.

## What this example demonstrates

- Registering a contract as a resource of type `"contract"`
- Embedding the ABI hash in `resource.metadata` and as the on-chain `proofHash`
- Requesting `BASIC` verification from the Notareum Verification Engine
- On the integrator side: parsing the `.nota`, recomputing the resource ID
  locally, and resolving it on-chain to confirm the verification status

On-chain calls (`registry.registerResource`, `verification.requestVerification`,
`registry.getResource`) are wrapped in `tryOnChain` so the example still
completes without a live network.

## Run

```bash
npx tsx 03-smart-contract-verification/index.ts
```

Set `RPC_URL` and update `shared/config.ts` with real contract addresses to
execute the on-chain steps for real.
