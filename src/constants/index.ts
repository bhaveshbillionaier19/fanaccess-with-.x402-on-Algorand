export const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
export const algodRpcUrl =
  process.env.NEXT_PUBLIC_ALGORAND_RPC_URL || "https://testnet-api.algonode.cloud";
export const algorandNetwork =
  process.env.NEXT_PUBLIC_ALGORAND_NETWORK || "testnet";
export const algorandExplorerUrl =
  process.env.NEXT_PUBLIC_ALGORAND_EXPLORER_URL ||
  "https://testnet.explorer.perawallet.app";
export const peraChainId = 416002;
