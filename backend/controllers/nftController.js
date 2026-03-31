import { asyncHandler } from "../utils/asyncHandler.js";
import { env } from "../config/env.js";
import {
  getPublicNftCatalog,
  getProtectedNftById,
} from "../services/nftService.js";
import { pinFileToIpfs, publishAssetMetadata } from "../services/metadataService.js";
import { HttpError } from "../utils/httpError.js";

const FANACCESS_UNIT_NAME = "FANPASS";

const hasAccess = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    walletAddress: req.query.wallet,
    nftId: Number(req.params.nftId || req.query.nftId),
    hasAccess: false,
  });
});

const listNfts = asyncHandler(async (_req, res) => {
  const nfts = await getPublicNftCatalog();

  res.status(200).json({
    success: true,
    nfts,
  });
});

const uploadPreviewAsset = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new HttpError(400, "A preview file is required.", {
      code: "MISSING_PREVIEW_FILE",
    });
  }

  const upload = await pinFileToIpfs({
    buffer: req.file.buffer,
    filename: req.file.originalname,
    contentType: req.file.mimetype,
  });

  res.status(201).json({
    success: true,
    asset: {
      imageUrl: upload.imageUrl,
      mediaType: req.file.mimetype.startsWith("video/") ? "video" : "image",
    },
  });
});

const mintAssetAndRegisterNft = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    previewUrl,
    previewMediaType,
    contentMode,
    directContentUrl,
    directContentMediaType,
    fullVideoUrl,
    priceMicroAlgos,
    creatorAddress,
  } = req.body;

  const metadata = await publishAssetMetadata({
    title,
    description,
    previewUrl,
    previewMediaType,
    directContentUrl,
    directContentMediaType,
    fullVideoUrl,
    priceMicroAlgos,
    creatorAddress,
  });

  res.status(201).json({
    success: true,
    metadata,
    asset: {
      unitName: FANACCESS_UNIT_NAME,
      assetName: title.slice(0, 32),
      assetUrl: metadata.tokenURI,
      note: `fanaccess:${env.FANACCESS_COLLECTION_ID}:create:${title}`,
    },
    nft: {
      id: 0,
      title,
      description,
      previewUrl,
      previewMediaType,
      contentMode,
      contentMediaType:
        contentMode === "one-time-video-link"
          ? "external-video"
          : directContentMediaType,
      contentUrl:
        contentMode === "direct-asset" ? directContentUrl : undefined,
      price: priceMicroAlgos,
      creatorAddress,
    },
  });
});

const getProtectedNft = asyncHandler(async (req, res) => {
  const nftId = Number(req.params.nftId);
  const nft = req.nft || (await getProtectedNftById(nftId));

  res.status(200).json({
    success: true,
    nft,
  });
});

export {
  getProtectedNft,
  hasAccess,
  listNfts,
  mintAssetAndRegisterNft,
  uploadPreviewAsset,
};
