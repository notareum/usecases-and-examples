<p align="center">
  <a href="https://notareum.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/notareum/.github/main/assets/lockup_horizontal_dark.png" />
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/notareum/.github/main/assets/lockup_horizontal_light.png" />
      <img src="https://raw.githubusercontent.com/notareum/.github/main/assets/lockup_horizontal_light.png" alt="Notareum" width="320" />
    </picture>
  </a>
</p>

<h1 align="center">Notareum Use Cases and Examples</h1>

<p align="center">
  Ten runnable TypeScript examples that show what the Notareum Protocol is for,<br />
  from sharing a wallet address safely to verifying an institutional treasury.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <a href="https://www.npmjs.com/package/@notareum/sdk"><img src="https://img.shields.io/badge/SDK-2.x-blue" alt="@notareum/sdk 2.x" /></a>
  <a href="https://github.com/notareum/protocol/tree/main/v1.1"><img src="https://img.shields.io/badge/protocol-v1.1%20draft-blue" alt="Protocol v1.1 (draft)" /></a>
</p>

<p align="center">
  <a href="https://notareum.com">Website</a> ·
  <a href="https://docs.notareum.com">Docs</a> ·
  <a href="https://github.com/notareum/notareum-ts-sdk">TypeScript SDK</a> ·
  <a href="https://github.com/notareum/protocol">Protocol spec</a>
</p>

---

## About

Notareum is a trust layer for on-chain resources. Any address, transaction, contract, NFT, or IPFS CID can travel as a `.nota` file: a portable, signed container that the recipient can check before acting on it. Validators stake NOTA to attest to files, and governance runs on veNOTA.

Each example here takes one real problem and works through it end to end in a single script, with a README that explains the use case. They are written for [`@notareum/sdk`](https://www.npmjs.com/package/@notareum/sdk) 2.x, which implements [protocol v1.1](https://github.com/notareum/protocol/tree/main/v1.1).

## Three things to know about v1.1

- **A draft is not a file.** A `.nota` file is created by minting its content through the registry. Until the mint is final, what you have is a draft: you can compose it and sign it anywhere, but it is not a `.nota` file and must not be saved or shared as one.
- **Registered is not verified.** Every minted file is *registered*: it passed the Conformance Gate and its issuer signed it. That says nothing about whether the issuer is who the file's name says. *Socially verified* is the optional second stage, in which staked validators attest to the file. A reader must never blur the two.
- **Offline, a file is "not confirmed".** Reading a file without the registry shows that it is well formed and signed, and no more. A receipt can be fabricated. Only the registry can say that a file was minted.

## Examples

| # | Example | What it shows |
| --- | --- | --- |
| 01 | [Wallet Address Sharing](./01-wallet-address-sharing) | The mint flow one call at a time, and how a receiver confirms a file before sending funds. |
| 02 | [Payment Requests](./02-payment-requests) | A merchant mints a payment request with a token, an amount, and an expiry. |
| 03 | [Smart Contract Verification](./03-smart-contract-verification) | Both stages of verification: a contract's file goes from registered to socially verified. |
| 04 | [NFT Provenance](./04-nft-provenance) | Provenance as a history: a successor file, and rebuilding a file from the chain. |
| 05 | [Cross-Chain Identity](./05-cross-chain-identity) | One key, one address, three chains, and what the gate records about control. |
| 06 | [Exchange Deposit Verification](./06-exchange-deposit-verification) | Anyone can mint: why a wallet pins the issuer, with two phishing attempts. |
| 07 | [Institutional Treasury](./07-institutional-treasury) | Requesting institutional verification, and what a counterparty sees while it is pending. |
| 08 | [Validator Staking](./08-validator-staking) | The staking lifecycle: tiers, stake, daily limits, unbonding. |
| 09 | [Governance Voting](./09-governance-voting) | Lock NOTA for veNOTA: locks as NFTs, time-weighted voting power. |
| 10 | [.nota File Operations](./10-nota-file-operations) | Everything that needs no chain: drafts, the gate's rules, EIP-712 signing, the strict reader. |

## Running the examples

Requires Node.js 18 or newer.

```bash
npm install
```

Run an example by number or by path:

```bash
npm run 01
```

```bash
npx tsx 10-nota-file-operations/index.ts
```

`npm run typecheck` type-checks all ten.

Every example runs to the end as soon as it is installed. With no chain in reach, a script does what v1.1 allows offline and reports each step that needs the registry as skipped:

```
[3] Merchant mints the request and hands the file to the customer.
    on-chain [registry.mint] skipped: no chain
```

### What runs offline and what needs a chain

| Examples | Without a chain | With a chain |
| --- | --- | --- |
| **10** | Everything. It never touches a chain. | The same. |
| **01 to 07** | Compose a draft and sign it as EIP-712 typed data. 01 also reads the specification's sample file offline, and 06 builds and reads a fabricated file. | Mint the draft into a real file, then confirm, supersede, revoke, or verify it against the registry. |
| **08, 09** | 08 prints the tier minimums. Every other step is skipped: staking and governance are contract calls and nothing else. | The full lifecycle. |

In SDK 1.x most of these examples were fully offline, because a `.nota` file was a JSON document anyone could build. That is the part v1.1 changed: there is no unminted file, so creating one needs the registry.

### Running against a local chain

There is no public deployment yet, so "a chain" means a local Hardhat node with the [contracts](https://github.com/notareum/contracts) deployed. In a checkout of that repository:

```bash
npm install
```

```bash
npx hardhat node
```

Leave the node running. In a second terminal, still in the contracts repository:

```bash
npx hardhat run scripts/deploy-all.ts --network localhost
```

Then, back in this repository:

```bash
npm run setup:local
```

[`setup:local`](./shared/setup-local.ts) does two things the deploy script leaves undone. It grants `ROLE_OPERATOR` to the VerificationEngine, without which `requestVerification` reverts (examples 03 and 07). And it stakes Hardhat accounts #1 to #3 as validators, so example 03 has a quorum to attest with. It is safe to run again and refuses to run on any chain but 31337.

Now `npm run 01` through `npm run 09` execute their on-chain steps for real. A step that fails on a live chain is reported as `FAILED` with the gate rule or the contract's error, and the script exits non-zero: a failure is never dressed up as a skip.

A few things that are useful to know:

- **Addresses.** The defaults in [`shared/config.ts`](./shared/config.ts) are the addresses `deploy-all.ts` produces on a fresh node. If you deployed to a node that had already seen transactions, yours differ: copy [`deployment.example.json`](./deployment.example.json), fill in your addresses, and set `NOTAREUM_DEPLOYMENT` to its path.
- **Accounts.** Each run creates fresh keys for its actors (Alice, the merchant, a validator) and funds them from Hardhat account #0, which deployed the contracts and holds the NOTA supply. Fresh keys keep runs independent, so you can run any example as often as you like.
- **The node's clock.** The contracts repository pins the Hardhat node's start date, so the chain's clock is not your machine's. The gate judges `issuedAt` and `expiresAt` by the chain's clock, and the examples read it from the registry for that reason.
- **Output.** Example 01 saves the file it mints under `out/`, which is gitignored.

### Another deployment

| Variable | Meaning |
| --- | --- |
| `RPC_URL` | JSON-RPC endpoint. Default `http://127.0.0.1:8545`. |
| `NOTAREUM_DEPLOYMENT` | Path to a JSON file with the chain ID and contract addresses, in the shape of `deployment.example.json`. |
| `PRIVATE_KEY` | The account that pays: it funds each script's actors with gas money and NOTA. Required on any chain other than a local Hardhat node. |

The built-in keys are Hardhat's published test keys. They are public, the scripts use them on chain 31337 only, and you should never send them anything of value.

## Repository layout

```
usecases-and-examples/
├── shared/
│   ├── config.ts          RPC endpoint and contract addresses
│   ├── chain.ts           Chain detection, funding, the onChain step wrapper
│   ├── utils.ts           Console helpers
│   └── setup-local.ts     Roles and validators for a local node
├── samples/               The specification's two sample .nota files
├── 01-wallet-address-sharing/
│   ├── README.md          The use case, explained
│   └── index.ts           The script
├── ...
├── 10-nota-file-operations/
├── deployment.example.json
├── package.json           Depends on @notareum/sdk, ethers, tsx
└── tsconfig.json          Strict ESM, target ES2022
```

## Contributing

New use cases are welcome. Give each one its own numbered directory with a `README.md` that explains the problem and an `index.ts` that runs end to end, add it to the table above and to the scripts in `package.json`, and make sure `npm run typecheck` passes. A script must run to the end with no chain in reach: put every call that needs one inside `onChain()` from [`shared/chain.ts`](./shared/chain.ts).

## License

[MIT](./LICENSE) © Notareum Labs
