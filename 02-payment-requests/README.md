# 02. Payment Requests

A merchant wants a customer to pay a specific amount of a specific token to a
specific address. A bare address and a number in plain text are fragile: the
amount can be off by an order of magnitude, the token can be swapped, and the
recipient can be silently replaced.

The merchant mints a short-lived `.nota` file instead. It carries:

- the receiving address (type `"address"`)
- the token and the amount, in `metadata`
- an expiry, in `expiresAt`
- the merchant's issuer account, which signs it

The customer's wallet confirms the file with the registry and renders
"Pay 42.50 USDC" only if the file is registered and has not expired.

## What this example demonstrates

- `metadata`: type-specific data that is serialized as canonical JSON and
  bound to the signed content by `metadataHash`
- `expiresAt`: a first-class member of the content. After it passes, a reader
  shows a warning, not a payment prompt
- Minting with the draft and signature prepared up front
- `ntm.nota.verify(bytes)` on the customer's side, and a prompt that states
  what is known: the payee controls the receiving address, and the payee's
  name has not been verified by anyone
- `deriveNotaStanding(file, evidence)`, the decision `verify` makes, as a pure
  function, used here to show the same file one minute after it expires

## Everything in a file is public

Content and metadata are published on-chain permanently when a file is
minted. An invoice number and an amount for two coffees is fine. Anything
confidential is not: keep it out of a payment request.

## Run

```bash
npm run 02
```

Without a chain the request is composed and signed and the rest is skipped:
a draft is never shown to a payer. With a local chain (see the
[root README](../README.md#running-against-a-local-chain)) the request is
minted and the customer's side runs.
