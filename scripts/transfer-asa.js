import algosdk from "algosdk";

import { env } from "../backend/config/env.js";
import { loadCreatorSigner } from "../backend/utils/creatorSigner.js";

const CONFIRMATION_ROUNDS = 40;

const algodClient = new algosdk.Algodv2(
  env.ALGORAND_ALGOD_TOKEN,
  env.ALGORAND_ALGOD_URL,
  "",
);
const [assetIdArg, receiverAddress] = process.argv.slice(2);
const assetId = Number(assetIdArg);

if (!assetId || !receiverAddress) {
  throw new Error("Usage: node scripts/transfer-asa.js <assetId> <receiverAddress>");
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
  const transaction = algosdk.makeAssetTransferTxnWithSuggestedParamsFromObject({
    sender: creator.addr,
    receiver: receiverAddress,
    amount: 1n,
    assetIndex: BigInt(assetId),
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
  console.log("Algorand ASA transferred successfully");
  console.log(`Creator Address: ${creator.address}`);
  if (creator.derivationPath) {
    console.log(`Derivation Path: ${creator.derivationPath}`);
  }
  console.log(`Asset ID: ${assetId}`);
  console.log(`Receiver: ${receiverAddress}`);
  console.log(`Transaction ID: ${txId}`);
  console.log(`Confirmed Round: ${confirmation.confirmedRound?.toString() || "unknown"}`);
  console.log("----------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
