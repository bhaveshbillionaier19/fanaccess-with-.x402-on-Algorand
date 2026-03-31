import algosdk from "algosdk";

import { algodRpcUrl, algorandExplorerUrl } from "@/constants";

export const algodClient = new algosdk.Algodv2("", algodRpcUrl, "");
export const fanaccessUnitName = "FANPASS";
const confirmationRounds = 40;

export interface AccountAssetHolding {
  assetId: number;
  amount: number;
  isFrozen?: boolean;
}

export const formatAlgoAmount = (microAlgos: bigint | number | string) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 6,
  }).format(Number(microAlgos) / 1_000_000);

export const toMicroAlgos = (algoAmount: string) => {
  const parsed = Number(algoAmount);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("Enter a valid ALGO amount.");
  }

  return String(Math.round(parsed * 1_000_000));
};

export const fetchAccountAssets = async (
  address: string,
): Promise<AccountAssetHolding[]> => {
  const account = await algodClient.accountInformation(address).do();

  return (account.assets || []).map((asset) => ({
    assetId: Number(asset.assetId),
    amount: Number(asset.amount),
    isFrozen: asset.isFrozen,
  }));
};

export const accountOwnsAsset = async (address: string, assetId: number) => {
  const assets = await fetchAccountAssets(address);

  return assets.some(
    (asset) => asset.assetId === assetId && asset.amount > 0 && !asset.isFrozen,
  );
};

export const buildNftAssetCreateTxn = async ({
  sender,
  assetName,
  assetUrl,
  note,
  unitName = fanaccessUnitName,
}: {
  sender: string;
  assetName: string;
  assetUrl: string;
  note: string;
  unitName?: string;
}) => {
  const suggestedParams = await algodClient.getTransactionParams().do();

  return algosdk.makeAssetCreateTxnWithSuggestedParamsFromObject({
    sender,
    total: 1n,
    decimals: 0,
    defaultFrozen: false,
    unitName: unitName.slice(0, 8),
    assetName: assetName.slice(0, 32),
    assetURL: assetUrl.slice(0, 96),
    manager: sender,
    reserve: sender,
    freeze: sender,
    clawback: sender,
    note: new TextEncoder().encode(note),
    suggestedParams,
  });
};

export const waitForConfirmedTransaction = async (txId: string) => {
  try {
    return await algosdk.waitForConfirmation(algodClient, txId, confirmationRounds);
  } catch {
    const pendingTransaction = await algodClient
      .pendingTransactionInformation(txId)
      .do()
      .catch(() => null);

    if (pendingTransaction?.confirmedRound) {
      return pendingTransaction;
    }

    throw new Error(
      `Transaction ${txId} was sent but not confirmed within ${confirmationRounds} rounds on Algorand TestNet.`,
    );
  }
};

export const buildTxnExplorerUrl = (txId: string) =>
  `${algorandExplorerUrl.replace(/\/$/, "")}/tx/${txId}`;

export const buildAssetExplorerUrl = (assetId: number | string) =>
  `${algorandExplorerUrl.replace(/\/$/, "")}/asset/${assetId}`;
