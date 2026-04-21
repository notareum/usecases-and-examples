# 05. Cross-Chain Identity

Most users today have the same wallet address on several EVM chains
(Ethereum, Polygon, Arbitrum, Base, Optimism...) and often non-EVM addresses
too. Each chain has different security assumptions and fee markets, so the
address alone is not enough to express identity.

Notareum handles this cleanly: a single identity can have multiple resources,
one per chain. Each chain produces a different `resourceId` (because `chainId`
is part of the hash), but the issuer signs across all of them to link them
into a coherent identity.

## What this example demonstrates

- Creating three `.nota` files for the same EVM address on
  Ethereum mainnet, Polygon, and Arbitrum
- Showing that the resource IDs differ per chain
- Producing a single "identity manifest" `.nota` (type `"metadata"`) that
  references all three

## Run

```bash
npx tsx 05-cross-chain-identity/index.ts
```
