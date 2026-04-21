# 01. Wallet Address Sharing

The canonical Notareum use case.

Today, sharing a wallet address is terrifying. You paste it into a chat, the
recipient has no way to verify it belongs to you, and a single character swap
by an attacker or clipboard hijacker can redirect the funds. There is no trust
layer.

A `.nota` file fixes that. The sender creates a signed, portable credential
that binds:

1. The wallet address.
2. The chain context (name + EIP-155 chainId + network).
3. An issuer identity.
4. A cryptographic signature proving the address owner attests to all of the above.

The receiver parses the file, checks the signature, and sees something like
"Verified: Alice (ETH)" before hitting send.

## What this example demonstrates

- Building an unsigned `.nota` file with `ntm.nota.create(...)`
- Signing it with an ethers Signer
- Serializing to JSON for transport
- Parsing the received JSON
- Validating structure
- Recovering the signer address and confirming it matches the issuer

All of the above is fully offline. No contracts required.

## Run

```bash
npx tsx 01-wallet-address-sharing/index.ts
```
