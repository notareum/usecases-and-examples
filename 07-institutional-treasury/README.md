# 07. Institutional Treasury

A DAO or corporate treasury wants external auditors, counterparties, and the
public to be able to verify "this is really the Acme Foundation treasury".
Basic verification is not enough: at this scale you want `INSTITUTIONAL`,
which on Notareum demands the strongest quorum and the highest fee.

## What this example demonstrates

- Registering a treasury wallet as a resource of type `"address"`
- Reading the current `INSTITUTIONAL` verification fee from the Fee Manager
- Requesting `VerificationLevel.INSTITUTIONAL` from the Verification Engine
- Producing a `.nota` that declares the target verification level
- A counterparty parsing the file and resolving the on-chain verification
  status

On-chain steps are wrapped so the example still runs without a live network.

## Run

```bash
npx tsx 07-institutional-treasury/index.ts
```
