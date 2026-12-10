# 01. Wallet Address Sharing

The canonical Notareum use case.

Today, sharing a wallet address is terrifying. You paste it into a chat, the
recipient has no way to check it, and a single character swapped by an
attacker or a clipboard hijacker redirects the funds.

A `.nota` file fixes that. Alice mints a file for her address and sends the
file instead of the string. Bob's wallet reads it, confirms it with the
registry, and can then say something specific: this exact content was signed
by this account, the registry holds it, and the signer controls the address.

## The v1.1 flow

In protocol v1.1 a `.nota` file is created by minting it. Until the mint
transaction is final, what Alice has is a **draft**, and a draft is not a file.
This example walks the mint flow one call at a time:

| Step | Call | Needs a chain |
| --- | --- | --- |
| Compose | `composeNotaDraft(input)` | No |
| Preflight | `ntm.registry.check(draft)` | Yes |
| Sign | `notaTypedData(...)`, `signNotaContent(...)` | No |
| Fees | `ntm.registry.quoteMintFees(draft)`, then an ERC-20 `approve` | Yes |
| Mint | `ntm.registry.mint(draft, signature)` | Yes |

`ntm.nota.create(input)` does all five in one call. They are separate here so
you can see where the chain comes in.

On Bob's side:

- `readNota(bytes)` reads the file strictly, offline. The result is always
  `unconfirmed`: the file is well formed and signed, but a receipt can be
  fabricated.
- `ntm.nota.verify(bytes)` adds the registry. For Alice's file the result is
  `registered`, shown as "Registered. Not socially verified.", with a `self`
  control proof because she signed for her own address.
- Flipping one byte of the file makes the strict reader refuse it.
- `ntm.registry.resolveAlias(alias)` returns the `notaId` her alias points to.

**Registered is not verified.** The registry vouches for the content and the
signature. Nobody has vouched for the name "Alice", and Bob's wallet says so.

## Run

```bash
npm run 01
```

Without a chain, Alice's draft is composed and signed, the registry steps are
reported as skipped, and Bob's offline steps run on the specification's sample
file instead. With a local chain (see the [root README](../README.md#running-against-a-local-chain))
the whole flow runs and the minted file is saved under `out/`.
