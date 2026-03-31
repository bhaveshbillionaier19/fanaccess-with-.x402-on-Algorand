import { HttpError } from "../utils/httpError.js";
import { env } from "../config/env.js";
import { decryptContentUrl } from "../utils/contentCipher.js";
import { algodClient, indexerClient } from "./algorandService.js";

const ASSET_SEARCH_LIMIT = 100;
const ASSET_SEARCH_PAGE_LIMIT = 10;
const TRANSACTION_LOOKBACK_DAYS = 90;

const getFanAccessNotePrefix = () =>
  `fanaccess:${env.FANACCESS_COLLECTION_ID}:create:`;

const fetchMetadata = async (url) => {
  if (!url) {
    throw new HttpError(500, "Asset metadata URL is missing.", {
      code: "MISSING_ASSET_URL",
    });
  }

  const response = await fetch(url, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new HttpError(502, "Failed to fetch NFT metadata from IPFS.", {
      code: "METADATA_FETCH_FAILED",
      details: {
        url,
        status: response.status,
      },
    });
  }

  return response.json();
};

const normalizePrice = (value, assetId) => {
  const normalizedValue = String(value ?? "").trim();

  if (!/^\d+$/.test(normalizedValue)) {
    throw new HttpError(
      500,
      `Asset ${assetId} metadata is missing a valid microAlgo price.`,
      {
        code: "INVALID_ASSET_PRICE_METADATA",
      },
    );
  }

  return normalizedValue;
};

const normalizeCatalogAsset = async (asset) => {
  const assetId = Number(asset.index);
  const params = asset.params;

  if (!params) {
    return null;
  }

  if (Number(params.decimals) !== 0 || Number(params.total) !== 1) {
    return null;
  }

  const metadata = await fetchMetadata(params.url);
  const isFanAccessAsset =
    (metadata?.app === "fanaccess" ||
      metadata?.access?.mode === "pay-per-view") &&
    metadata?.collectionId === env.FANACCESS_COLLECTION_ID;

  if (!isFanAccessAsset) {
    return null;
  }
  const contentUrl = metadata?.contentUrl || metadata?.image;
  const previewUrl = metadata?.previewUrl || metadata?.image || contentUrl;
  const previewMediaType = metadata?.previewMediaType || "image";
  const contentMode = metadata?.contentMode || "direct-asset";
  const contentMediaType = metadata?.contentMediaType || "image";
  const price = normalizePrice(
    metadata?.access?.amountMicroAlgos,
    assetId,
  );

  if (contentMode === "direct-asset" && !contentUrl) {
    throw new HttpError(500, `Asset ${assetId} metadata is missing contentUrl/image.`, {
      code: "INVALID_ASSET_CONTENT_METADATA",
    });
  }

  let lockedContentUrl;
  if (contentMode === "one-time-video-link") {
    try {
      lockedContentUrl = decryptContentUrl(metadata?.lockedContent?.encryptedUrl);
    } catch {
      lockedContentUrl = undefined;
    }
  }

  return {
    id: assetId,
    title: metadata?.name || params.name || `Asset #${assetId}`,
    description: metadata?.description || "Fan access content",
    price,
    creatorAddress: params.creator,
    previewUrl,
    previewMediaType,
    contentMode,
    contentMediaType,
    contentUrl,
    lockedContentUrl,
    assetUrl: params.url,
  };
};

const getIndexedAssetIds = async () => {
  const assetIds = [];
  let nextToken;
  const afterTime = new Date(
    Date.now() - TRANSACTION_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  for (let page = 0; page < ASSET_SEARCH_PAGE_LIMIT; page += 1) {
    const request = indexerClient
      .searchForTransactions()
      .txType("acfg")
      .notePrefix(Buffer.from(getFanAccessNotePrefix()))
      .afterTime(afterTime)
      .limit(ASSET_SEARCH_LIMIT);

    if (nextToken) {
      request.nextToken(nextToken);
    }

    const response = await request.do();
    assetIds.push(
      ...(response.transactions || [])
        .map((transaction) => Number(transaction.createdAssetIndex || 0))
        .filter((assetId) => Number.isFinite(assetId) && assetId > 0),
    );

    nextToken = response.nextToken || response["next-token"];

    if (!nextToken) {
      break;
    }
  }

  return [...new Set(assetIds)];
};

const getPublicNftCatalog = async () => {
  const assetIds = await getIndexedAssetIds();
  const normalizedAssets = await Promise.all(
    assetIds.map((assetId) =>
      algodClient
        .getAssetByID(assetId)
        .do()
        .then((asset) => normalizeCatalogAsset(asset))
        .catch((error) => {
          console.error(`Failed to normalize asset ${assetId}:`, error);
          return null;
        }),
    ),
  );

  return normalizedAssets
    .filter(Boolean)
    .sort((left, right) => left.id - right.id)
    .map((asset) => ({
      id: asset.id,
      title: asset.title,
      description: asset.description,
      price: asset.price,
      creatorAddress: asset.creatorAddress,
      previewUrl: asset.previewUrl,
      previewMediaType: asset.previewMediaType,
      contentMode: asset.contentMode,
    }));
};

const getNftById = async (nftId) => {
  try {
    const asset = await algodClient.getAssetByID(nftId).do();
    return normalizeCatalogAsset(asset);
  } catch (error) {
    throw new HttpError(404, "NFT not found.", {
      code: "NFT_NOT_FOUND",
      details: {
        assetId: nftId,
      },
    });
  }
};

const getProtectedNftById = async (nftId) => {
  const nft = await getNftById(nftId);

  if (!nft) {
    throw new HttpError(404, "NFT not found.", { code: "NFT_NOT_FOUND" });
  }

  return {
    id: nft.id,
    title: nft.title,
    description: nft.description,
    price: nft.price,
    creatorAddress: nft.creatorAddress,
    previewUrl: nft.previewUrl,
    previewMediaType: nft.previewMediaType,
    contentMode: nft.contentMode,
    contentMediaType: nft.contentMediaType,
    contentUrl: nft.contentMode === "direct-asset" ? nft.contentUrl : undefined,
  };
};

const userHasAccessToNft = async () => false;

export {
  getNftById,
  getProtectedNftById,
  getPublicNftCatalog,
  userHasAccessToNft,
};
