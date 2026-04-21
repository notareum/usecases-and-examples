# 02. Payment Requests

A merchant wants a customer to pay a specific amount of a specific token to a
specific address. Sending a bare address-and-amount in plaintext is fragile:
amounts can be off by an order of magnitude, tokens can be swapped, and the
recipient can be silently replaced.

A `.nota` file lets a merchant mint a signed payment request that encodes:

- the receiving address (type `"address"`)
- the requested token (in `resource.metadata.token`)
- the amount (in `resource.metadata.amount`, as base units)
- the merchant identity (`issuer`)

The customer's wallet parses the file, renders "Pay 42.50 USDC to Acme Coffee",
and the customer approves once.

## What this example demonstrates

- Using `resource.metadata` for type-specific data (amount, token, invoice id)
- Signing with an organization issuer
- Parsing on the customer side and surfacing the payment UI fields
- Verifying the signature before prompting for approval

## Run

```bash
npx tsx 02-payment-requests/index.ts
```
