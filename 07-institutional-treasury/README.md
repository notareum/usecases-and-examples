# 07. Institutional Treasury

A foundation wants auditors, counterparties, and the public to be able to
check that "this really is the Acme Foundation treasury". For that, BASIC
verification is not enough. `INSTITUTIONAL` asks for the largest quorum and
charges the highest fee.

This example goes as far as an institution can go on its own: it mints the
file and requests verification. Then it shows what a counterparty sees while
the request is open, which is a file that is registered, pending, and not yet
good enough to wire a large transfer against.

Example 03 plays the validators on a local node and reaches `VERIFIED`. This
one does not. A quorum of fifteen independent validators is not something a
script should pretend to be.

## What this example demonstrates

- Reading the fee and the quorum from the VerificationEngine with
  `ntm.verification.getVerificationFee(level)` and `getQuorum(level)`. Prices
  live where they are charged
- Minting a file for a treasury the issuer account does not sign with (a
  multisig), so the control proof is `claimed`. Establishing that the
  foundation controls it is the validators' work
- Publishing only the hash of the legal package in `metadata`. The package
  itself stays off-chain
- Approving the fee to the engine and calling
  `requestVerification(notaId, VerificationLevel.INSTITUTIONAL)`
- `getAttestations(notaId)` and `getVerificationRequest(requestId)`
- A counterparty's rule for a large transfer: `socially-verified`, at level
  `institutional`, and canonical for the resource. A pending request meets
  none of those. Asking for verification is not verification

## Run

```bash
npm run 07
```

Without a chain the content is composed and signed and the rest is skipped.

With a local chain, run `npm run setup:local` once first (see the
[root README](../README.md#running-against-a-local-chain)): the
VerificationEngine needs `ROLE_OPERATOR` before `requestVerification` works,
and the deploy script does not grant it.
