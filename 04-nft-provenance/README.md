# 04. NFT Provenance

An NFT's provenance (who minted it, when, what its metadata was) is usually
scattered across marketplace databases. With Notareum the studio mints a
`.nota` file that binds:

- the collection address and token ID
- a hash of the token's metadata
- where it came from: original minter, mint block, edition size

Provenance is also a history, and v1.1 has a model for that. Content is
immutable, so a correction is a **successor**: a new file whose `supersedes`
names the one it replaces. The registry marks the old file `SUPERSEDED`.

## What this example demonstrates

- A file of type `"nft"`, whose identifier is
  `<EIP-55 collection address>/<decimal token ID>`. Each resource has exactly
  one valid spelling: `…/01234` is refused before anything is signed
- What a marketplace may say about a registered file: "Provenance claimed by
  0x…", not "Authentic". The claim is the issuer's own until the marketplace
  checks the issuer against the collection, or validators attest to it
- Succession with `ntm.nota.create(...)`, the whole mint flow in one call. It
  fills in `supersedes` from the registry
- A reader holding the old file: `verify` returns "Warning: superseded" and
  `standing.supersededBy`
- `ntm.registry.reconstruct(notaId)`: rebuilding a file from the chain, byte
  for byte, given only its `notaId`
- `ntm.registry.listMinted({ resourceId })`: every file minted for the token

## Run

```bash
npm run 04
```

Without a chain the first record is composed and signed and the rest is
skipped. With a local chain (see the
[root README](../README.md#running-against-a-local-chain)) both files are
minted and the marketplace's side runs.
