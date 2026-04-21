# 08. Validator Staking

Notareum validators stake NOTA to earn the right to attest to verification
requests. The amount staked determines the validator's tier, which in turn
caps how many verifications the validator can process per day.

## What this example demonstrates

- Checking current validator info via `StakingClient.getValidatorInfo`
- Reading tier thresholds (`BRONZE`, `SILVER`, `GOLD`, `PLATINUM`)
- Staking NOTA with `staking.stake(amount)`
- Inspecting the daily verification budget remaining
- Unstaking (starts the unbonding period) and later claiming the stake

## Run

```bash
npx tsx 08-validator-staking/index.ts
```

All writes require a live deployment and a funded signer. The example wraps
each on-chain call so it still prints a coherent flow without crashing.
