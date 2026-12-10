# 05. Cross-Chain Identity

Most users have the same address on several EVM chains. Each chain has its
own security assumptions and fee market, so "my address" really means a
separate resource on each of them.

Notareum models it that way: one resource per chain, each with its own
`resourceId` (the chain ID is part of the hash), and a file for each, all
signed by the same key and minted on the one registry.

## The control proof

When a file is minted, the gate records what it could establish about the
issuer's control of the resource:

- `self`: the type is `address`, the identifier is the issuer's own account,
  and the issuer signed as an externally owned account. That key is the same
  on every EVM chain, so the signature proves control of the address on all
  of them.
- `claimed`: every other case. The issuer asserts an association and nothing
  on-chain establishes it.

A reader must show the two differently. In this example the three address
files are `self` and the manifest that lists them is `claimed`.

## What this example demonstrates

- `ntm.registry.computeResourceId(type, chainId, identifier)`: three chains,
  three `resourceId`s, computed locally
- Three drafts signed with one key, and `deriveControlProof(...)`, which
  works out locally what the gate will record
- That the resource's chain and the registry's chain are different things: a
  file about a Polygon address is minted on the registry chain
- A manifest of type `"metadata"` (its identifier is a URI) whose metadata
  lists the three files by `notaId`
- A consumer following the manifest: each link is rebuilt from the chain with
  `reconstruct`, verified, and counted only if it is registered, has the
  manifest's issuer, and carries a `self` proof. The manifest alone proves
  nothing
- `ntm.registry.listMinted({ issuer })`

## Run

```bash
npm run 05
```

Without a chain the resource IDs are computed and the three drafts are
composed and signed. The mints, the manifest, and the consumer's side need a
local chain (see the [root README](../README.md#running-against-a-local-chain)).
