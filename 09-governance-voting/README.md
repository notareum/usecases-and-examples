# 09. Governance Voting

Notareum governance runs on veNOTA: locked NOTA tokens that produce
time-weighted voting power. Longer locks produce more voting power per token.
This aligns governance influence with long-term commitment.

## What this example demonstrates

- Locking NOTA for different durations (1 month, 1 year, 4 years)
- Reading the resulting `voting power` for each lock
- Extending an existing lock
- Unlocking after expiry

## Run

```bash
npx tsx 09-governance-voting/index.ts
```

All writes require a live deployment and a funded signer. Calls are wrapped
so the example still prints a coherent flow against the placeholder addresses.
