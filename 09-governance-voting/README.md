# 09. Governance Voting

Notareum governance runs on veNOTA: NOTA locked for a period of time. Three
things are worth knowing before reading the code.

- **Every lock is an NFT.** `createLock` mints an ERC-721 position with its
  own token ID. An account can hold several.
- **Power follows the time left.** A lock's voting power is
  `amount x time left / 1,461 days x 10`, so a maximum lock starts at ten
  votes per NOTA and every lock decays to zero at its expiry.
- **An account's voting power is a sum** over the locks it owns.

A lock lasts between 91 and 1,461 days.

## What this example demonstrates

- `ntm.governance.getLockCount()` and `getTotalVotingPower()`
- `createLock(amount, duration)` with a 30-day duration, which the contract
  refuses with `DurationTooShort`
- Two locks of 1,000 NOTA, one for 91 days and one for 1,461 days, and
  `getLocks(owner)` showing how far apart their voting power is
- `getVotingPower(owner)`, the sum over the account's locks
- `increaseLockAmount(tokenId, amount)` and `extendLock(tokenId, newDuration)`.
  The new duration counts from now; it is not a number of days to add
- `withdraw(tokenId)` on a lock that has not expired, which the contract
  refuses with `LockNotExpired`

If you are coming from SDK 1.x: `lock()`, `unlock()`, and `getTotalSupply()`
are now `createLock()`, `withdraw(tokenId)`, and `getTotalVotingPower()`.
`getLockCount()` is the number of lock NFTs, not an amount.

## Run

```bash
npm run 09
```

Governance has no offline part. Without a chain every step is reported as
skipped. With a local chain (see the
[root README](../README.md#running-against-a-local-chain)) it locks from a
fresh account that the script funds with 2,500 NOTA.
