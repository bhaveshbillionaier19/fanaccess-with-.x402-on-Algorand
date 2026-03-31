import algosdk from "algosdk";

import { env } from "../backend/config/env.js";
import { loadCreatorSigner } from "../backend/utils/creatorSigner.js";

const CONFIRMATION_ROUNDS = 40;

const algodClient = new algosdk.Algodv2(
  env.ALGORAND_ALGOD_TOKEN,
  env.ALGORAND_ALGOD_URL,
  "",
);

const [assetName, assetUrl = "https://fanaccess.local/metadata.json"] = process.argv.slice(2);

if (!assetName) {
  throw new Error("Usage: node scripts/deploy.js \"Asset Name\" \"https://metadata-url\"");
}

async function main() {
  const creator = await loadCreatorSigner({
    mnemonic: env.ALGORAND_CREATOR_MNEMONIC,
    expectedAddress: env.ALGORAND_CREATOR_ADDRESS,
    bip39Passphrase: env.ALGORAND_BIP39_PASSPHRASE,
    explicitAccountIndex: env.ALGORAND_CREATOR_ACCOUNT,
    explicitKeyIndex: env.ALGORAND_CREATOR_KEY_INDEX,
    accountScanLimit: env.ALGORAND_XHD_ACCOUNT_SCAN_LIMIT,
    keyIndexScanLimit: env.ALGORAND_XHD_KEY_INDEX_SCAN_LIMIT,
  });
  const params = await algodClient.getTransactionParams().do();
  const transaction = algosdk.makeAssetCreateTxnWithSuggestedParamsFromObject({
    sender: creator.addr,
    total: 1n,
    decimals: 0,
    defaultFrozen: false,
    unitName: "FANPASS",
    assetName: assetName.slice(0, 32),
    assetURL: assetUrl.slice(0, 96),
    manager: creator.addr,
    reserve: creator.addr,
    freeze: creator.addr,
    clawback: creator.addr,
    note: new TextEncoder().encode(
      `fanaccess:${env.FANACCESS_COLLECTION_ID}:create:${assetName}`,
    ),
    suggestedParams: params,
  });

  const signedTransaction = await creator.signTransaction(transaction);
  const { txId } = await algodClient.sendRawTransaction(signedTransaction).do();
  const confirmation = await algosdk.waitForConfirmation(
    algodClient,
    txId,
    CONFIRMATION_ROUNDS,
  );

  console.log("----------------------------------------------------");
  console.log("Algorand ASA created successfully");
  console.log(`Creator Address: ${creator.address}`);
  if (creator.derivationPath) {
    console.log(`Derivation Path: ${creator.derivationPath}`);
  }
  console.log(`Asset ID: ${confirmation.assetIndex?.toString() || "unknown"}`);
  console.log(`Transaction ID: ${txId}`);
  console.log("----------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
