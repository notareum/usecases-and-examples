# 08. Validator Staking

Validators stake NOTA to earn the right to attest to social verification
requests. The amount staked decides the validator's tier. The tier caps how
many attestations it can submit per day, sets its share of rewards, and sets
how much of its stake it loses if a dispute against it is upheld.

| Tier | Minimum stake | Daily limit | Slash rate |
| --- | --- | --- | --- |
| `BASIC` | 10,000 NOTA | 100 | 25% |
| `PROFESSIONAL` | 50,000 NOTA | 500 | 35% |
| `ENTERPRISE` | 250,000 NOTA | 2,500 | 50% |
| `INSTITUTIONAL` | 1,000,000 NOTA | Unlimited | 75% |

## What this example demonstrates

- `ntm.staking.getTierMinimum(tier)`, which needs no chain, and
  `getSlashRate(tier)`
- `getValidatorInfo(address)` and `isValidator(address)` before and after
- Approving NOTA to the staking contract, then `ntm.staking.stake(amount)`
- `getDailyVerificationsRemaining(address)`
- `requestUnstake(amount)`: the amount leaves the stake at once and starts a
  14-day unbonding period. `getUnbondingRequests(address)` shows when it can
  be withdrawn
- `completeUnstake()` before that time, which the contract refuses with
  `NothingToClaim`. SDK writes simulate first, so the refusal is reported
  before anything is sent

Attesting itself is in [example 03](../03-smart-contract-verification).

If you are coming from SDK 1.x: `unstake()`, `claimStake()`,
`getTierThreshold()`, and the `BRONZE`/`SILVER`/`GOLD`/`PLATINUM` tier names
are gone. They called functions the contract never had.

## Run

```bash
npm run 08
```

Staking has no offline part. Without a chain the example prints the tier
minimums and reports every other step as skipped. With a local chain (see the
[root README](../README.md#running-against-a-local-chain)) it stakes from a
fresh account that the script funds with 10,000 NOTA.
