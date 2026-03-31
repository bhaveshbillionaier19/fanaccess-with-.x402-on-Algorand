import { backendUrl } from "@/constants";

export interface CatalogNft {
  id: number;
  title: string;
  description: string;
  price: string;
  creatorAddress: string;
  previewUrl: string;
  previewMediaType?: "image" | "video";
  contentMode?: "direct-asset" | "one-time-video-link";
}

export interface ProtectedNft {
  id: number;
  title: string;
  description: string;
  price: string;
  creatorAddress: string;
  previewUrl?: string;
  previewMediaType?: "image" | "video";
  contentMode?: "direct-asset" | "one-time-video-link";
  contentMediaType?: "image" | "video" | "external-video";
  contentUrl?: string;
  watchUrl?: string;
  watchExpiresAt?: string;
}

export interface PaymentSessionResponse {
  success: boolean;
  hasAccess: false;
  message?: string;
  nft?: {
    id: number;
    title: string;
    description: string;
    price: string;
    creatorAddress: string;
  };
  session?: {
    sessionId: string;
    issuedAt: string;
    expiresAt: string;
    network: string;
    assetId: number;
    resource: string;
    paymentInstructions: {
      to: string;
      amountMicroAlgos: string;
      algodUrl: string;
      explorerUrl: string;
      note: string;
    };
  };
}

const getBackendUrl = () => {
  if (!backendUrl) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not configured.");
  }

  return backendUrl.replace(/\/$/, "");
};

const backendFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);

  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${getBackendUrl()}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error?.message ||
        data?.message ||
        `Backend request failed with status ${response.status}.`,
    );
  }

  return data as T;
};

export const fetchCatalog = async (): Promise<CatalogNft[]> => {
  const response = await backendFetch<{ success: boolean; nfts: CatalogNft[] }>(
    "/api/nfts",
  );

  return response.nfts;
};

export const createPaymentSession = (payload: {
  nftId: number;
  walletAddress?: string;
}) =>
  backendFetch<PaymentSessionResponse>("/api/payments/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const verifyPayment = (payload: {
  walletAddress: string;
  nftId: number;
  txId: string;
}) =>
  backendFetch<{ success: boolean; message: string; nft: ProtectedNft }>("/api/payments/verify-payment", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const prepareNftAssetMint = (payload: {
  title: string;
  description: string;
  previewUrl: string;
  previewMediaType: "image" | "video";
  contentMode: "direct-asset" | "one-time-video-link";
  directContentUrl?: string;
  directContentMediaType?: "image" | "video";
  fullVideoUrl?: string;
  priceMicroAlgos: string;
  creatorAddress: string;
}) =>
  backendFetch<{
    success: boolean;
    metadata: { ipfsHash: string; tokenURI: string };
    asset: {
      unitName: string;
      assetName: string;
      assetUrl: string;
      note: string;
    };
    nft: ProtectedNft;
  }>("/api/nfts/mint-asset", {
    method: "POST",
    body: JSON.stringify(payload),
  });
