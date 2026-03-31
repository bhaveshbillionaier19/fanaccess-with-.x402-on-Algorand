import algosdk from "algosdk";

import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";
import { loadCreatorSigner } from "../utils/creatorSigner.js";

const algodClient = new algosdk.Algodv2(
  env.ALGORAND_ALGOD_TOKEN,
  env.ALGORAND_ALGOD_URL,
  "",
);
const indexerClient = new algosdk.Indexer(
  env.ALGORAND_ALGOD_TOKEN,
  env.ALGORAND_INDEXER_URL,
  "",
);

const networkGenesisMap = {
  mainnet: "mainnet-v1.0",
  testnet: "testnet-v1.0",
  betanet: "betanet-v1.0",
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const CONFIRMATION_ROUNDS = 40;

const normalizeAddress = (address) => address.toString();
let creatorAccountPromise;

const waitForConfirmedTransaction = async (txId) => {
  try {
    return await algosdk.waitForConfirmation(
      algodClient,
      txId,
      CONFIRMATION_ROUNDS,
    );
  } catch (error) {
    const pendingTransaction = await algodClient
      .pendingTransactionInformation(txId)
      .do()
      .catch(() => null);

    if (pendingTransaction?.confirmedRound) {
      return pendingTransaction;
    }

    throw new HttpError(
      504,
      `Transaction ${txId} was broadcast but was not confirmed within ${CONFIRMATION_ROUNDS} rounds on Algorand TestNet. Please wait a moment and refresh; the transaction may still finalize.`,
      {
        code: "TRANSACTION_CONFIRMATION_TIMEOUT",
        details: {
          txId,
        },
      },
    );
  }
};

const getCreatorAccount = async () => {
  creatorAccountPromise ??= loadCreatorSigner({
    mnemonic: env.ALGORAND_CREATOR_MNEMONIC,
    expectedAddress: env.ALGORAND_CREATOR_ADDRESS,
    bip39Passphrase: env.ALGORAND_BIP39_PASSPHRASE,
    explicitAccountIndex: env.ALGORAND_CREATOR_ACCOUNT,
    explicitKeyIndex: env.ALGORAND_CREATOR_KEY_INDEX,
    accountScanLimit: env.ALGORAND_XHD_ACCOUNT_SCAN_LIMIT,
    keyIndexScanLimit: env.ALGORAND_XHD_KEY_INDEX_SCAN_LIMIT,
  }).catch((error) => {
    creatorAccountPromise = undefined;
    throw error;
  });

  try {
    return await creatorAccountPromise;
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

    const message = error instanceof Error
      ? error.message
      : "Failed to load Algorand creator account from mnemonic.";

    const code = !env.ALGORAND_CREATOR_MNEMONIC
      ? "MISSING_ALGORAND_CREATOR_MNEMONIC"
      : "INVALID_CREATOR_MNEMONIC";

    throw new HttpError(500, message, { code });
  }
};

const resolveCreatorAddress = async () => {
  if (env.ALGORAND_CREATOR_ADDRESS) {
    return env.ALGORAND_CREATOR_ADDRESS;
  }

  const creatorAccount = await getCreatorAccount();
  return normalizeAddress(creatorAccount.addr);
};

const assertCreatorAddressMatch = async (creatorAddress) => {
  const configuredCreator = await resolveCreatorAddress();

  if (configuredCreator !== creatorAddress) {
    throw new HttpError(
      403,
      "The connected creator wallet does not match the backend signing account.",
      {
        code: "CREATOR_ADDRESS_MISMATCH",
        details: {
          expectedCreatorAddress: configuredCreator,
          receivedCreatorAddress: creatorAddress,
        },
      },
    );
  }
};

const assertAlgorandConnection = async () => {
  const [status, transactionParams] = await Promise.all([
    algodClient.status().do(),
    algodClient.getTransactionParams().do(),
  ]);

  const expectedGenesisId = networkGenesisMap[env.ALGORAND_NETWORK];

  if (expectedGenesisId && transactionParams.genesisID !== expectedGenesisId) {
    throw new Error(
      `RPC network mismatch. Expected ${expectedGenesisId}, received ${transactionParams.genesisID}.`,
    );
  }

  return {
    network: env.ALGORAND_NETWORK,
    genesisId: transactionParams.genesisID,
    latestRound: Number(status["last-round"]),
    rpcUrl: env.ALGORAND_ALGOD_URL,
  };
};

const getAccountAssets = async (walletAddress) => {
  const account = await algodClient.accountInformation(walletAddress).do();
  return account.assets || [];
};

const walletOwnsAsset = async (walletAddress, assetId) => {
  const assets = await getAccountAssets(walletAddress);

  return assets.some(
    (asset) =>
      Number(asset.assetId) === Number(assetId) &&
      Number(asset.amount) > 0 &&
      !asset.isFrozen,
  );
};

const createNftAsset = async ({
  title,
  assetUrl,
  creatorAddress,
}) => {
  await assertCreatorAddressMatch(creatorAddress);

  const creatorAccount = await getCreatorAccount();
  const suggestedParams = await algodClient.getTransactionParams().do();

  const transaction = algosdk.makeAssetCreateTxnWithSuggestedParamsFromObject({
    sender: creatorAccount.addr,
    total: 1n,
    decimals: 0,
    defaultFrozen: false,
    unitName: "FAN",
    assetName: title.slice(0, 32),
    assetURL: assetUrl.slice(0, 96),
    manager: creatorAccount.addr,
    reserve: creatorAccount.addr,
    freeze: creatorAccount.addr,
    clawback: creatorAccount.addr,
    note: textEncoder.encode(`fanaccess:create:${title}`),
    suggestedParams,
  });

  const signedTransaction = await creatorAccount.signTransaction(transaction);
  const { txId } = await algodClient.sendRawTransaction(signedTransaction).do();
  const confirmation = await waitForConfirmedTransaction(txId);
  const assetId = Number(confirmation.assetIndex);

  if (!assetId) {
    throw new HttpError(500, "Asset creation succeeded but no ASA ID was returned.", {
      code: "ASA_ID_MISSING",
    });
  }

  return {
    assetId,
    txId,
    confirmedRound: Number(confirmation.confirmedRound || 0),
  };
};

const sendAssetToUser = async ({ assetId, receiverAddress }) => {
  const creatorAccount = await getCreatorAccount();
  const suggestedParams = await algodClient.getTransactionParams().do();

  const transaction = algosdk.makeAssetTransferTxnWithSuggestedParamsFromObject({
    sender: creatorAccount.addr,
    receiver: receiverAddress,
    amount: 1n,
    assetIndex: BigInt(assetId),
    suggestedParams,
  });

  const signedTransaction = await creatorAccount.signTransaction(transaction);
  const { txId } = await algodClient.sendRawTransaction(signedTransaction).do();
  const confirmation = await waitForConfirmedTransaction(txId);

  return {
    assetId: Number(assetId),
    txId,
    confirmedRound: Number(confirmation.confirmedRound || 0),
  };
};

const assertAssetOwnership = async (assetId, expectedOwner) => {
  const ownsAsset = await walletOwnsAsset(expectedOwner, assetId);

  if (!ownsAsset) {
    throw new HttpError(
      403,
      "Wallet does not currently hold the Algorand ASA being registered.",
      {
        code: "ASA_OWNERSHIP_MISMATCH",
      },
    );
  }
};

const parseTransactionNote = (noteBytes) => {
  if (!noteBytes || noteBytes.length === 0) {
    return null;
  }

  try {
    return JSON.parse(textDecoder.decode(noteBytes));
  } catch {
    return null;
  }
};

const verifyPaymentTransaction = async ({
  walletAddress,
  txId,
  expectedRecipient,
  minAmountMicroAlgos,
  expectedNftId,
}) => {
  const pendingTransaction = await algodClient.pendingTransactionInformation(txId).do();

  if (!pendingTransaction.txn) {
    throw new HttpError(404, "Transaction not found on Algorand TestNet.", {
      code: "TRANSACTION_NOT_FOUND",
    });
  }

  if (pendingTransaction.poolError) {
    throw new HttpError(400, "Transaction was rejected by the network.", {
      code: "TRANSACTION_REJECTED",
      details: {
        poolError: pendingTransaction.poolError,
      },
    });
  }

  if (!pendingTransaction.confirmedRound) {
    throw new HttpError(400, "Transaction has not been confirmed yet.", {
      code: "TRANSACTION_NOT_CONFIRMED",
    });
  }

  const transaction = pendingTransaction.txn.txn;
  const paymentFields = transaction.payment;

  if (transaction.type !== "pay" || !paymentFields) {
    throw new HttpError(400, "Transaction is not an ALGO payment.", {
      code: "INVALID_TRANSACTION_TYPE",
    });
  }

  const sender = normalizeAddress(transaction.sender);
  const receiver = normalizeAddress(paymentFields.receiver);
  const amountMicroAlgos = paymentFields.amount.toString();
  const notePayload = parseTransactionNote(transaction.note);

  if (sender !== walletAddress) {
    throw new HttpError(
      400,
      "Transaction sender does not match the provided wallet address.",
      {
        code: "INVALID_TRANSACTION_SENDER",
      },
    );
  }

  if (receiver !== expectedRecipient) {
    throw new HttpError(
      400,
      "Transaction recipient does not match the configured payment recipient.",
      {
        code: "RECIPIENT_MISMATCH",
      },
    );
  }

  if (BigInt(amountMicroAlgos) < BigInt(minAmountMicroAlgos)) {
    throw new HttpError(400, "Transaction value is lower than the NFT price.", {
      code: "INSUFFICIENT_PAYMENT_VALUE",
      details: {
        expectedMicroAlgos: String(minAmountMicroAlgos),
        receivedMicroAlgos: amountMicroAlgos,
      },
    });
  }

  if (
    expectedNftId &&
    Number(notePayload?.nftId) !== Number(expectedNftId)
  ) {
    throw new HttpError(400, "Payment note does not match the requested NFT.", {
      code: "PAYMENT_NOTE_MISMATCH",
    });
  }

  return {
    txId,
    from: sender,
    to: receiver,
    amountMicroAlgos,
    confirmedRound: Number(pendingTransaction.confirmedRound),
    network: env.ALGORAND_NETWORK,
    explorerUrl: `${env.ALGORAND_EXPLORER_URL.replace(/\/$/, "")}/tx/${txId}`,
  };
};

export {
  algodClient,
  assertAlgorandConnection,
  assertAssetOwnership,
  assertCreatorAddressMatch,
  createNftAsset,
  getAccountAssets,
  getCreatorAccount,
  indexerClient,
  resolveCreatorAddress,
  sendAssetToUser,
  verifyPaymentTransaction,
  walletOwnsAsset,
};
