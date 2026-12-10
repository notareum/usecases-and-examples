# Sample files

The two `.nota` files here are the sample files of the protocol specification,
copied unchanged from
[`protocol/v1.1/examples`](https://github.com/notareum/protocol/tree/main/v1.1/examples).
The examples use them to show what reading a file offline can and cannot
establish.

| File | What it is |
| --- | --- |
| `address-registered.nota` | Revision 0 only: content, metadata, signature, receipt. |
| `address-verified.nota` | The same minted body, plus an annex with a cached status snapshot that says "verified". |

Their receipts are placeholders. No mint transaction produced these files: the
registry address, transaction hash, and block numbers in them are made up, and
the signing key is Hardhat's public test account #0. They parse, their hashes
recompute, and their signature checks out, which is exactly as far as an
offline read goes. A reader shows them as "Not confirmed", and a client pinned
to any real registry refuses them.
