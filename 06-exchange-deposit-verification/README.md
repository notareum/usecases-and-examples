# 06. Exchange Deposit Verification

Centralized exchanges lose a painful amount of user funds every year to
phishing sites that spoof deposit addresses. A Notareum `.nota` file is a
clean fix: the exchange signs the user's deposit address and the user's
wallet confirms the attestation before sending funds.

## What this example demonstrates

- An exchange generates a per-user deposit address
- It issues a signed `.nota` binding (user id, asset, deposit address, chain)
- The user's wallet parses the file and confirms the issuer is the real
  exchange before broadcasting a transfer
- A phishing variant is simulated and detected

## Run

```bash
npx tsx 06-exchange-deposit-verification/index.ts
```
