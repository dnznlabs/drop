# DNZN // DROP

A table of who gets what, that pays on request.

by **Ðenizen.** // dxnzn.wei

A drop is one address that holds one asset — ETH or a token — and a table of recipients and amounts. The owner seeds it and lists the table; each recipient sends `claim()`, which takes no value, no approval and no arguments, and receives their entry in the same transaction. The table lives in the contract, is readable by anyone, and cannot promise more than the drop holds. The dapp and the widget are served from the chain by a contract of their own.

## Release Info

### Project Status

| STATUS | VERSION | AUDIT |
|:---|:---|:---|
| `pre-mvp` | `1.0` | two-model agent review and Slither, 2026-12-09, the review of record; three commissioned $1 AI reviews of the mainnet contracts, 2026-12-13, not yet triaged; no professional audit ([SECURITY.md](SECURITY.md)) |

This is pre-release software and the contracts are unaudited. They are deployed on **Ethereum and Base**, and on Sepolia and Base Sepolia; see [Contracts](#contracts) for the addresses. The dapp is uploaded on all four and served at [`drop.dnzn.dev`](https://drop.dnzn.dev/); see [Opening the page](#opening-the-page). Milestones and their status are in the [roadmap](docs/ROADMAP.md).

**Alpha software is alpha, act accordingly.** See [Disclaimer](#disclaimer).

### Disclaimer

Alpha software. The contracts are reviewed by a two-model agent method, by Slither and by three commissioned $1 AI reviews ([SECURITY.md](SECURITY.md)), none of which is a professional audit. No warranty. The contracts are immutable: a found bug is not patched, it is a new address. The alpha marks come off 90 days after the mainnet milestone closes with no `bug` issue filed and no accepted security finding ([decision 24](docs/ROADMAP.md#decisions)).

## Contracts

Every address below is **the same on all four chains** it is deployed to: Ethereum, Base, Sepolia and Base Sepolia. `DropFactory` and `App` are placed by a salted `CREATE2`, which binds the address to the init code, so an address repeats on a new chain only while the compiled bytes are unchanged.

| CONTRACT | ADDRESS | ROLE |
|:---|:---|:---|
| `DropFactory` | [`0x00d767F0555d73105703afc65F3AC15eDfC570C0`](https://etherscan.io/address/0x00d767F0555d73105703afc65F3AC15eDfC570C0) | Creates each drop. Permissionless and unowned: anyone may call `create`, and the caller names the owner |
| `Drop` | [`0x0B63F03853535bF026407B74EC62B580CC35F5a1`](https://etherscan.io/address/0x0B63F03853535bF026407B74EC62B580CC35F5a1) | The implementation every drop is a clone of, created by the factory's constructor |
| `App` | [`0x00a39330a4bc65aB9C86267daA595af4c88e66af`](https://etherscan.io/address/0x00a39330a4bc65aB9C86267daA595af4c88e66af) | Serves the dapp and the widget from the chain over [ERC-5219](https://eips.ethereum.org/EIPS/eip-5219) |
| `App`'s owner | [`0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790`](https://etherscan.io/address/0x00c0e88778E3e3d17AcaaBC7550deC7Ab61F3790) | DNZN Ops, a multisig behind a time lock. Only it can change what `App` serves, and it owns nothing else here |

A drop is not listed here: each one has its own address, created through the factory. The one the dapp features is DNZN's, [`0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3`](https://etherscan.io/address/0xbFc7060a92bC27Dcddf32cFdc0acdDC37E7209E3), at the same address on all four chains.

### Deployment Status

| CHAIN | CHAIN ID | FACTORY | APP | DOCUMENT | SOURCE VERIFIED |
|:---|:---|:---|:---|:---|:---|
| Ethereum | `1` | live, 2026-12-13 | live, 2026-12-13 | uploaded; hashes in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads) | explorer [factory](https://etherscan.io/address/0x00d767F0555d73105703afc65F3AC15eDfC570C0#code) · [impl](https://etherscan.io/address/0x0B63F03853535bF026407B74EC62B580CC35F5a1#code) · [app](https://etherscan.io/address/0x00a39330a4bc65aB9C86267daA595af4c88e66af#code) · Sourcify [factory](https://repo.sourcify.dev/1/0x00d767F0555d73105703afc65F3AC15eDfC570C0) · [impl](https://repo.sourcify.dev/1/0x0B63F03853535bF026407B74EC62B580CC35F5a1) · [app](https://repo.sourcify.dev/1/0x00a39330a4bc65aB9C86267daA595af4c88e66af) |
| Base | `8453` | live, 2026-12-12 | live, 2026-12-13 | uploaded; hashes in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads) | explorer [factory](https://basescan.org/address/0x00d767F0555d73105703afc65F3AC15eDfC570C0#code) · [impl](https://basescan.org/address/0x0B63F03853535bF026407B74EC62B580CC35F5a1#code) · [app](https://basescan.org/address/0x00a39330a4bc65aB9C86267daA595af4c88e66af#code) · Sourcify [factory](https://repo.sourcify.dev/8453/0x00d767F0555d73105703afc65F3AC15eDfC570C0) · [impl](https://repo.sourcify.dev/8453/0x0B63F03853535bF026407B74EC62B580CC35F5a1) · [app](https://repo.sourcify.dev/8453/0x00a39330a4bc65aB9C86267daA595af4c88e66af) |
| Sepolia | `11155111` | live, 2026-12-11 | live, 2026-12-11 | uploaded; hashes in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads) | explorer [factory](https://sepolia.etherscan.io/address/0x00d767F0555d73105703afc65F3AC15eDfC570C0#code) · [impl](https://sepolia.etherscan.io/address/0x0B63F03853535bF026407B74EC62B580CC35F5a1#code) · [app](https://sepolia.etherscan.io/address/0x00a39330a4bc65aB9C86267daA595af4c88e66af#code) · Sourcify [factory](https://repo.sourcify.dev/11155111/0x00d767F0555d73105703afc65F3AC15eDfC570C0) · [impl](https://repo.sourcify.dev/11155111/0x0B63F03853535bF026407B74EC62B580CC35F5a1) · [app](https://repo.sourcify.dev/11155111/0x00a39330a4bc65aB9C86267daA595af4c88e66af) |
| Base Sepolia | `84532` | live, 2026-12-11 | live, 2026-12-11 | uploaded; hashes in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads) | explorer [factory](https://sepolia.basescan.org/address/0x00d767F0555d73105703afc65F3AC15eDfC570C0#code) · [impl](https://sepolia.basescan.org/address/0x0B63F03853535bF026407B74EC62B580CC35F5a1#code) · [app](https://sepolia.basescan.org/address/0x00a39330a4bc65aB9C86267daA595af4c88e66af#code) · Sourcify [factory](https://repo.sourcify.dev/84532/0x00d767F0555d73105703afc65F3AC15eDfC570C0) · [impl](https://repo.sourcify.dev/84532/0x0B63F03853535bF026407B74EC62B580CC35F5a1) · [app](https://repo.sourcify.dev/84532/0x00a39330a4bc65aB9C86267daA595af4c88e66af) |
| Arbitrum One, OP Mainnet, MegaETH, Robinhood Chain | | not deployed | not deployed | | |

`make addresses CHAIN_ID=<id>` prints the addresses from the broadcast logs. The record of each deploy is [RUNBOOK.md § Record](RUNBOOK.md#record). Source is `exact_match` on Sourcify for all three contracts on all four chains, and verified on each chain's explorer. A drop is a clone, so its function and event signatures are registered on OpenChain instead.

### Opening the page

`App` holds the dapp as gzipped chunks and answers ERC-5219 requests, so it needs a client that speaks [`web3://`](https://eips.ethereum.org/EIPS/eip-4804), natively or through a gateway.

| CHAIN | A `web3://` client | DNZN's gateway |
|:---|:---|:---|
| Ethereum (`1`) | `web3://0x00a39330a4bc65aB9C86267daA595af4c88e66af:1/` | [`drop.dnzn.dev/`](https://drop.dnzn.dev/), where the bare root lands |
| Base (`8453`) | `web3://0x00a39330a4bc65aB9C86267daA595af4c88e66af:8453/` | [`drop.dnzn.dev/8453/`](https://drop.dnzn.dev/8453/) |
| Sepolia (`11155111`) | `web3://0x00a39330a4bc65aB9C86267daA595af4c88e66af:11155111/` | [`drop.dnzn.dev/11155111/`](https://drop.dnzn.dev/11155111/) |
| Base Sepolia (`84532`) | `web3://0x00a39330a4bc65aB9C86267daA595af4c88e66af:84532/` | [`drop.dnzn.dev/84532/`](https://drop.dnzn.dev/84532/) |

The widget is the same URL plus `/widget.js`. A gateway can alter the page it delivers, so you are trusting the one you use. `drop.dnzn.dev` is static files that read the contract in your browser, and each upload's sha256 is published to compare against. A `web3://` client, or a gateway you run yourself, trusts only the endpoint it reads the chain through. The hashes are in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads), and [SECURITY.md § Threat model](SECURITY.md#what-a-visitor-is-promised) says what backs each part.

## Documentation

| DOCUMENT | DESCRIPTION |
|----------|-------------|
| [Roadmap](docs/ROADMAP.md) | Milestones, decisions and status |
| [Reference](docs/REFERENCE.md) | The contracts' functions, events, errors and structs |
| [Security](SECURITY.md) | The threat model, the reviews and the disposition of every finding |
| [Project overview](docs/brainstorming/PROJECT_OVERVIEW.md) | The spec the roadmap was planned from |
| [Design brief](docs/brainstorming/DESIGN_HANDOFF.md) | The UI contract: constraints, pages, the claim panel, the roster |
| [M01](docs/milestones/m01/MILESTONE.md) | The contract |
| [Runbook](RUNBOOK.md) | Deploying the contracts and uploading the documents, chain by chain |
| [Working Conventions](AGENTS.md) | Workflow, commands and gotchas for contributors, human or agent |

The roadmap's decisions, `docs/milestones/` and `docs/brainstorming/` are the record of how Drop was built, kept as it was written. Using a drop needs none of them.

## Development

### Common Helpers

```bash
make init           # Initialize the development environment (devbox, git hooks)
make setup          # Fetch the pinned submodules: forge-std and solady
make serve          # Start anvil, deploy, and serve the dapp on :3000
make test           # Run the contract and node tests
make addresses      # Print deployed addresses
make dapp-nodev     # Build the bundle that ships
make chunks         # Upload it to App on the dev chain
make chain-doc      # Read back and hash the documents the chain serves
make chunks-write   # Where the vault owns App: write the chunks, then see RUNBOOK.md step 4
make help           # List every command
```

Tools come from devbox, loaded by direnv; run forge through devbox, since the pinned version is the one the gas snapshot matches. See [Contracts and the dev chain](AGENTS.md#contracts-and-the-dev-chain).

```bash
make setup                                # forge-std and solady, pinned to a tag
devbox run -- forge build                 # Build, with no warnings expected
devbox run -- forge snapshot --check      # Gas snapshot, as CI runs it
node --test test/*.test.mjs               # Dapp tests
```

## Credits

The design of these contracts derives from [multisig.software](https://multisig.software) by Src Co / z0r0z: the factory, the PUSH0 clones and the sender-bound salt, by way of [Rake](https://github.com/dnznlabs/rake). The low-level patterns follow [Solady](https://github.com/Vectorized/solady).

Drop is a fully on-chain contract-hosted dapp, also after z0r0z's work: the dapp is served by the `html()` view of a contract, as [ERC-8244](https://eip.tools/eip/8244) proposes, and gateways reach the same contract through ERC-5219. There is no server behind it; the widget is served the same way.

## Development Team

| Name | GPG Key | GitHub | EOA |
|:-----|:--------|:-------|:----|
| Ðenizen. | [`0DC6C60CFBD5E456`](https://keys.openpgp.org/search?q=CD435BB6A7BED718D95616450DC6C60CFBD5E456) | [`dxnzn`](https://github.com/dxnzn) | [`0x3578...902B`](https://etherscan.io/address/0x357836fFcB45307FA7ff2A574F505753c961902B) *dxnzn.wei* |
| Elanik. | [`70B6B0BB5F26178A`](https://keys.openpgp.org/search?q=DC49D48844590FA752780FFE70B6B0BB5F26178A) | [`elanikk`](https://github.com/elanikk) | [`0x5A15...C50d`](https://etherscan.io/address/0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d) *elanik.wei* |
| Lakos. | [`591DE0ECA387697A`](https://keys.openpgp.org/search?q=B7EABCBD80422BCC1AE0B23F591DE0ECA387697A) | [`lakkoss`](https://github.com/lakkoss) | [`0x9a54...4529`](https://etherscan.io/address/0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529) *lakos.wei* |

## License

MIT — see [LICENSE](LICENSE).
