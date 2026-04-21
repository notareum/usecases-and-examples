# 04. NFT Provenance

An NFT's provenance (who minted it, when, for whom) is typically scattered
across opaque marketplace metadata and a dozen off-chain registries. Notareum
lets the collection issuer (or the current owner) publish a signed `.nota`
file that binds:

- The ERC-721/1155 collection address and token id
- A hash of the token metadata
- Provenance breadcrumbs (mint block, original minter, edition)

Marketplaces and wallets can verify the `.nota` before rendering a
"Verified by Acme Studio" badge.

## What this example demonstrates

- Creating a `nft`-type `.nota` where the `identifier` is
  `<collectionAddress>/<tokenId>`
- Carrying provenance data in `resource.metadata`
- Recomputing the resource ID and resolving it on-chain (optional)
- Verifying the signer on the marketplace side

## Run

```bash
npx tsx 04-nft-provenance/index.ts
```
