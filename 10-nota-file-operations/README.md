# 10. .nota File Operations

A reference tour of every operation the SDK exposes on `.nota` files. Useful
as a cheat sheet for anyone integrating Notareum into a wallet or backend.

## What this example demonstrates

For each of the six well-known resource types (`address`, `transaction`,
`contract`, `ipfs`, `nft`, `metadata`):

- Build an unsigned `.nota` with `ntm.nota.create(...)`
- Sign it with an ethers Signer
- Serialize to canonical JSON
- Parse it back with `ntm.nota.parse(...)`
- Validate with `ntm.nota.validate` / `ntm.nota.isValid`
- Recompute the `resourceId` with `ntm.registry.computeResourceId`
- Register a brand-new governance-added resource type via
  `registerResourceType` (SDK-side mapping) and show a `.nota` built on top
  of it

No network is required.

## Run

```bash
npx tsx 10-nota-file-operations/index.ts
```
