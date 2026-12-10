# 10. .nota File Operations

A reference tour of everything the SDK does with a `.nota` file that needs no
chain at all. Useful as a cheat sheet for anyone building a wallet or a
backend on Notareum.

It also marks the edge of what "offline" means in protocol v1.1. You can
compose, sign, and read. You cannot create a file: that takes a mint, and the
other examples do it. **A draft is not a file**, and nothing here is ever
saved with the `.nota` extension.

## What this example demonstrates

Composing:

- `composeNotaDraft(input)` for each of the six well-known resource types and
  for a non-EVM address. Each type has one spelling for its identifier
- What a draft is refused for, with the rule and the member named by a
  `NotaConformanceError`: a missing checksum, an `ipfs://` prefix, a link or a
  second address in a name, a right-to-left override, a zero-width space
- `registerResourceType(id, name)` for a governance-added type
- Metadata as canonical JSON, bound to the content by `metadataHash`

Signing:

- `notaTypedData(content, registry)`: the EIP-712 request a wallet signs
- `computeNotaId`, `signNotaContent`, `recoverNotaSigner`,
  `verifyNotaSignature`
- Why signing needs to know the registry even offline: it is the EIP-712
  domain. The same content has a different `notaId` on another registry, and a
  signature does not carry over

Reading:

- `readNota(bytes)` on the two sample files in [`samples/`](../samples): the
  container's revisions, the content, the receipt, and a status annex
- `deriveNotaStanding(file)`: a file whose annex says "verified" is still
  shown as "Not confirmed" until the registry is consulted
- `extractMintedBody(bytes)`: an annex never changes the minted body
- A reader pinned to one registry refusing a file that names another
  (`UntrustedRegistryError`)
- The error codes for damaged or foreign bytes: `BAD_DIGEST`, `TRUNCATED`,
  `TRAILING_DATA`, `BAD_MAGIC`, `LEGACY_DOCUMENT`

Legacy v1.0 documents:

- `isLegacyNotaDocument` and `importLegacyNota`. A v1.0 JSON document becomes
  a draft. Its `verification` block and signature are dropped, the import
  lists what stops the draft from being minted, and the issuer fixes that and
  composes again

## Run

```bash
npm run 10
```

No network is required, with or without a chain running.
