# 06. Exchange Deposit Verification

Exchanges lose user funds every year to phishing pages that show the
attacker's address where the deposit address should be. An exchange can mint
a `.nota` file for each deposit address, and the user's wallet can check the
file before sending.

The check has two parts, and the second one matters most.

## Anyone can mint

The Conformance Gate checks that content is well formed and that its issuer
signed it. It cannot check who someone is. A phisher can mint a file named
"USDT deposit address" by "Acme Exchange" for their own address, and that
file will be **registered**, with a `self` control proof, because the phisher
really does control the phisher's address.

So the wallet's rule is:

1. the registry confirms the file (`registered` or `socially-verified`), and
2. the file's issuer is the account the wallet already knows as the exchange.

The pin in step 2, not the name inside the file, identifies the exchange.
Never describe a registered file as safe on registration alone.

## What this example demonstrates

- The exchange minting a file for a deposit address it does not sign with, so
  the control proof is `claimed`. The wallet accepts it because it trusts the
  issuer
- No customer identifier in the file. Everything in a file is public and
  permanent
- **Attack 1:** a look-alike minted with `ntm.nota.create(...)` by the wrong
  issuer. It is registered, and the wallet rejects it on the issuer pin
- **Attack 2:** a file that was never minted, written with `writeNota` and a
  made-up receipt. An offline read passes, which is why an offline read is
  never more than `unconfirmed`. `verify` finds no record and returns
  `invalid`
- `ntm.registry.revoke(notaId)`: the exchange retires the address, and a
  saved copy of the file now reads "Warning: revoked"

## Run

```bash
npm run 06
```

Without a chain the exchange's draft is composed and signed, and the
fabricated file is built and read offline. Minting, both registry checks, and
revocation need a local chain (see the
[root README](../README.md#running-against-a-local-chain)).
