# DNZN // DROP

A table of who gets what, that pays on request.

by **Ðenizen.** // dxnzn.wei

A drop is one address that holds one asset — ETH or a token — and a table of recipients and amounts. The owner seeds it and lists the table; each recipient sends `claim()`, which takes no value, no approval and no arguments, and receives their entry in the same transaction. The table lives in the contract, is readable by anyone, and cannot promise more than the drop holds. The dapp and the widget are served from the chain by a contract of their own.

## Release Info

### Project Status

| STATUS | VERSION | AUDIT |
|:---|:---|:---|
| `pre-mvp` | `1.0` | two-model agent review, 2026-12-09 ([SECURITY.md](SECURITY.md)) |

This is pre-release software. No contract is drafted yet beyond the scaffold's placeholder; nothing is deployed beyond a local dev chain. Milestones and their status are in the [roadmap](docs/ROADMAP.md).

**Alpha software is alpha, act accordingly.** See [Disclaimer](#disclaimer).

### Opening the page

The dapp is served by its own contract, `App`, and opened at [`drop.dnzn.dev`](https://drop.dnzn.dev/) once M04 has uploaded it; until then that address serves nothing. The gateway you open this page through is the party you trust to deliver the bytes the contract holds unaltered: `drop.dnzn.dev` is static files that read the contract in your browser and add nothing, each upload's sha256 is published to compare against, and a native `web3://` client or a gateway you run yourself takes no gateway's word, only that of the endpoint it reads the chain through. The hashes are in [RUNBOOK.md § Uploads](RUNBOOK.md#uploads), and [SECURITY.md § Threat model](SECURITY.md#what-a-visitor-is-promised) says what backs each part.

### Disclaimer

Alpha software. The contracts will be reviewed before mainnet by the shared two-model method and Slither; they are never audited. No warranty. The contracts are immutable: a found bug is not patched, it is a new address. The alpha marks come off 90 days after the mainnet milestone closes with no `bug` issue filed and no accepted security finding ([decision 24](docs/ROADMAP.md#decisions)).

## Documentation

| DOCUMENT | DESCRIPTION |
|----------|-------------|
| [Roadmap](docs/ROADMAP.md) | Milestones, decisions and status |
| [Project overview](docs/brainstorming/PROJECT_OVERVIEW.md) | The spec the roadmap was planned from |
| [Design brief](docs/brainstorming/DESIGN_HANDOFF.md) | The UI contract: constraints, pages, the claim panel, the roster |
| [M01](docs/milestones/m01/MILESTONE.md) | The contract |
| [Runbook](RUNBOOK.md) | Deploying the contracts and uploading the documents, chain by chain |
| [Working Conventions](AGENTS.md) | Workflow, commands and gotchas for contributors, human or agent |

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

## Development Team

| Name | GPG Key | GitHub | EOA |
|:-----|:--------|:-------|:----|
| Ðenizen. | [`0DC6C60CFBD5E456`](https://keys.openpgp.org/search?q=CD435BB6A7BED718D95616450DC6C60CFBD5E456) | [`dxnzn`](https://github.com/dxnzn) | [`0x3578...902B`](https://etherscan.io/address/0x357836fFcB45307FA7ff2A574F505753c961902B) *dxnzn.wei* |
| Elanik. | [`70B6B0BB5F26178A`](https://keys.openpgp.org/search?q=DC49D48844590FA752780FFE70B6B0BB5F26178A) | [`elanikk`](https://github.com/elanikk) | [`0x5A15...C50d`](https://etherscan.io/address/0x5A158aF8DC28FE756dB81Ef669e4Db2536bBC50d) *elanik.wei* |
| Lakos. | [`591DE0ECA387697A`](https://keys.openpgp.org/search?q=B7EABCBD80422BCC1AE0B23F591DE0ECA387697A) | [`lakkoss`](https://github.com/lakkoss) | [`0x9a54...4529`](https://etherscan.io/address/0x9a5489bB67d68ABABdA050A3b52d4F98Fe224529) *lakos.wei* |

## License

MIT — see [LICENSE](LICENSE).
