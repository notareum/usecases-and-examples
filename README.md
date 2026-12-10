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
  <img src="https://img.shields.io/badge/SDK-1.x-blue" alt="Written for SDK 1.x" />
  <a href="https://github.com/notareum/protocol/tree/main/v1.0"><img src="https://img.shields.io/badge/protocol-v1.0-blue" alt="Protocol v1.0" /></a>
</p>

<p align="center">
  <a href="https://notareum.com">Website</a> ·
  <a href="https://docs.notareum.com">Docs</a> ·
  <a href="https://github.com/notareum/notareum-ts-sdk">TypeScript SDK</a> ·
  <a href="https://github.com/notareum/protocol">Protocol spec</a>
</p>

---

## About

Notareum is a trust layer for on-chain resources. Any address, transaction, contract, NFT, or IPFS CID can travel as a `.nota` file: a portable, signed credential that the recipient can check before acting on it. Validators stake NOTA to attest to files, and governance runs on veNOTA.

Each example here takes one real problem and works through it end to end in a single script, with a README that explains the use case.

> **These examples are written for SDK 1.x and protocol v1.0**, where a `.nota` file is a signed JSON document. They have not been ported to SDK 2.x (protocol v1.1), where a file is created by minting it, and they do not compile against it. The use cases still apply; the code is the part that changes. To run them, use the SDK at its `v1.0.0` tag as described below. For v1.1 code, see the [TypeScript SDK README](https://github.com/notareum/notareum-ts-sdk#readme).

## Examples

| # | Example | What it shows |
| --- | --- | --- |
| 01 | [Wallet Address Sharing](./01-wallet-address-sharing) | Sign an address attestation so the receiver knows the funds are going where they should. |
| 02 | [Payment Requests](./02-payment-requests) | A merchant issues signed payment requests with a token and an amount. |
| 03 | [Smart Contract Verification](./03-smart-contract-verification) | A contract author registers a deployment and its ABI hash, and requests verification. |
| 04 | [NFT Provenance](./04-nft-provenance) | A studio publishes signed provenance for an NFT that marketplaces can check. |
| 05 | [Cross-Chain Identity](./05-cross-chain-identity) | One address on many chains, linked by a signed identity manifest. |
| 06 | [Exchange Deposit Verification](./06-exchange-deposit-verification) | An exchange signs its deposit addresses so wallets can reject phishing sites. |
| 07 | [Institutional Treasury](./07-institutional-treasury) | A foundation registers its treasury and requests institutional verification. |
| 08 | [Validator Staking](./08-validator-staking) | The staking lifecycle: stake, tier, daily limits, unstake, claim. |
| 09 | [Governance Voting](./09-governance-voting) | Lock NOTA for veNOTA, measure time-weighted voting power, extend, unlock. |
| 10 | [.nota File Operations](./10-nota-file-operations) | A tour of create, sign, parse, validate, and serialize for every resource type. |

## Running the examples

Requires Node.js 18 or newer.

This repository depends on the SDK by path (`file:../notareum-ts-sdk`), so it expects a checkout of the SDK next to it. Clone the SDK at `v1.0.0` and build it:

```bash
git clone --branch v1.0.0 https://github.com/notareum/notareum-ts-sdk.git ../notareum-ts-sdk
cd ../notareum-ts-sdk
npm install
npm run build
```

Then, back in this repository:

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

### Offline and on-chain examples

Examples **01, 02, 04, 05, 06, and 10** are offline. They build, sign, parse, and validate `.nota` files without touching a network, and print real output every time.

Examples **03, 07, 08, and 09** also call the Notareum contracts. Those calls are wrapped, so against the placeholder addresses in [`shared/config.ts`](./shared/config.ts) each one is reported as skipped and the script still runs to the end. To execute them against a v1.0 deployment, set your endpoint and a funded key, and replace the addresses in `shared/config.ts`:

```bash
export RPC_URL=https://your-rpc-endpoint
export PRIVATE_KEY=0x...
```

Without `PRIVATE_KEY` the scripts use Hardhat's well-known test key. It is public. Never send it anything of value.

## Repository layout

```
usecases-and-examples/
├── shared/
│   ├── config.ts    Provider, demo wallet, contract addresses
│   └── utils.ts     Console helpers and the tryOnChain wrapper
├── 01-wallet-address-sharing/
│   ├── README.md    The use case, explained
│   └── index.ts     The script
├── ...
├── 10-nota-file-operations/
├── package.json     Depends on @notareum/sdk, ethers, tsx
└── tsconfig.json    Strict ESM, target ES2022
```

## Contributing

New use cases are welcome. Give each one its own numbered directory with a `README.md` that explains the problem and an `index.ts` that runs end to end, add it to the table above and to the scripts in `package.json`, and make sure `npm run typecheck` passes.

## License

[MIT](./LICENSE) © Notareum Labs
