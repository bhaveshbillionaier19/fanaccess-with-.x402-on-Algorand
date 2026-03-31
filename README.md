# Fan Access on Algorand TestNet

This version is stateless and database-free.

## Flow

1. Creator uploads media and metadata to IPFS.
2. Backend mints an Algorand ASA with `total = 1` and `decimals = 0`.
3. The ASA `url` points at the IPFS metadata JSON.
4. The frontend reads the creator's ASAs and builds the catalog from on-chain asset params plus IPFS metadata.
5. Every time a fan wants to view content, they make a fresh ALGO payment with Pera Wallet.
6. Backend verifies that payment directly on Algorand and immediately returns the protected content.

No PostgreSQL tables, no stored access records, and no saved payment state are required.

For one-time video links, the backend keeps a short-lived in-memory redemption map so each generated watch link can only be opened once. This stays database-free, but those links are invalidated on server restart.

## Frontend

- Next.js 14
- `@perawallet/connect`
- `algosdk`

## Backend

- Express
- `algosdk`
- Algod RPC: `https://testnet-api.algonode.cloud`

## Environment

Use [.env.example](/home/bhavesh/Desktop/intern/fanaccess on algorand/fanaccess-with-.x402-testing/.env.example) as the template.

Required:

- `NEXT_PUBLIC_BACKEND_URL`
- `NEXT_PUBLIC_ALGORAND_RPC_URL`
- `NEXT_PUBLIC_PINATA_JWT` or `PINATA_JWT`
- `ALGORAND_CREATOR_ADDRESS`
- `ALGORAND_CREATOR_MNEMONIC`

`ALGORAND_CREATOR_MNEMONIC` accepts either:

- a legacy 25-word Algorand mnemonic
- a 24-word Pera Universal Wallet BIP-39 seed phrase

Optional if you use a 24-word Pera seed with multiple derived accounts:

- `ALGORAND_CREATOR_ACCOUNT`
- `ALGORAND_CREATOR_KEY_INDEX`
- `ALGORAND_XHD_ACCOUNT_SCAN_LIMIT`
- `ALGORAND_XHD_KEY_INDEX_SCAN_LIMIT`
- `PINATA_JWT`

Optional for encrypted one-time video links:

- `CONTENT_PROTECTION_SECRET`
- `WATCH_LINK_SECRET`
- `WATCH_LINK_TTL_SECONDS`

## Deployment Scripts

Create an ASA:

```bash
npm run deploy:asa -- "Backstage Pass" "https://gateway.pinata.cloud/ipfs/<cid>"
```

Transfer an ASA:

```bash
npm run transfer:asa -- <assetId> <receiverAddress>
```

Verify ownership:

```bash
npm run verify:asa -- <walletAddress> <assetId>
```

## Security Notes

- Keep the mnemonic backend-only.
- Each view is backed by a fresh ALGO payment verification.
- Because the system is stateless, it does not persist prior access or payment history.
- One-time video links are HMAC-signed and redeemed once through an in-memory nonce map.
