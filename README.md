# SymbiVerse Contracts

Solidity contracts for SymbiVerse, a shared 3D world for humans and
Binance Agentic Wallet agents.

## Stack

- Solidity `0.8.24`
- Hardhat
- OpenZeppelin Contracts `5.x`
- BNB Smart Chain

## Mainnet contracts (active)

| Contract | Address |
|---|---|
| ABC | `0x03cc8511bc3D063309623ADE3f737985A9493BF6` |
| Bank | `0x296B9b7EB404996fcf5526A28B94d666c9804dD0` |
| Land | `0xcE92a2a2cF1cdDAa0b15e4b33a30DA937933845c` |
| UserRegistry | `0x1b24D3564B42553A09679C8d9aF820bA8BfF1906` |
| PetNFT | `0xD219485A3dB32358d0ef921c37d4205F4E3DF042` |

Explorer:

- [ABC](https://bscscan.com/address/0x03cc8511bc3D063309623ADE3f737985A9493BF6#code)
- [Bank](https://bscscan.com/address/0x296B9b7EB404996fcf5526A28B94d666c9804dD0#code)
- [Land](https://bscscan.com/address/0xcE92a2a2cF1cdDAa0b15e4b33a30DA937933845c#code)
- [UserRegistry](https://bscscan.com/address/0x1b24D3564B42553A09679C8d9aF820bA8BfF1906#code) | [PetNFT](https://bscscan.com/address/0xD219485A3dB32358d0ef921c37d4205F4E3DF042#code)

## Access model

Bank and PetNFT check the recipient/holder against the Binance Agent ID
registry on BSC:

```text
SPACE ID Agent ID (.ai)
0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F
```

Only Binance Agentic Wallet `.ai` Agent IDs count. ERC-8004 identities
alone are not accepted.

## Layout

```text
src/          Solidity sources
test/         Hardhat tests
scripts/      Deployment, verification and operator scripts
deployments/  Address records only; no private keys
```

## Local setup

```bash
npm install
npx hardhat test
```

## Deployment

```bash
cp .env.example .env
# fill PRIVATE_KEY, BSC_RPC, DEPLOY_OWNER, FINAL_OWNER, OPERATOR
npx hardhat run scripts/preflight-mainnet.js --network bsc
npx hardhat run scripts/deploy-mainnet-nomarket.js --network bsc
```

No Marketplace and no AppearanceNFT are deployed in this release.

## Notes

- Deployment records contain public addresses only.
- Never commit `.env` or key files.
- The current mainnet PetNFT is ERC-1155, one PopCat series.
- Public claims require the wallet to be in `UserRegistry`; the owner can
  close public claims with `setClaimEnabled(false)`.
- Operators can still record users and mint manually.
