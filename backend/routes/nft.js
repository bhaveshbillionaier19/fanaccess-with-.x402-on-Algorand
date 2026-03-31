import { Router } from "express";
import multer from "multer";
import { z } from "zod";

import {
  getProtectedNft,
  hasAccess,
  listNfts,
  mintAssetAndRegisterNft,
  uploadPreviewAsset,
} from "../controllers/nftController.js";
import { requireNftAccess } from "../middleware/accessMiddleware.js";
import { validate } from "../middleware/validate.js";
import {
  positiveIntFromString,
  txIdSchema,
  walletAddressSchema,
} from "../utils/validators.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024,
  },
});

const mintAssetBodySchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1),
  previewUrl: z.string().trim().url(),
  previewMediaType: z.enum(["image", "video"]),
  contentMode: z.enum(["direct-asset", "one-time-video-link"]),
  directContentUrl: z.string().trim().url().optional(),
  directContentMediaType: z.enum(["image", "video"]).optional(),
  fullVideoUrl: z.string().trim().url().optional(),
  priceMicroAlgos: z
    .string()
    .trim()
    .regex(/^\d+$/, "priceMicroAlgos must be a whole-number microAlgo string."),
  creatorAddress: walletAddressSchema,
}).superRefine((value, ctx) => {
  if (value.contentMode === "direct-asset" && !value.directContentUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "directContentUrl is required for direct-asset mode.",
      path: ["directContentUrl"],
    });
  }

  if (value.contentMode === "one-time-video-link" && !value.fullVideoUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "fullVideoUrl is required for one-time-video-link mode.",
      path: ["fullVideoUrl"],
    });
  }
});

const nftIdParamsSchema = z.object({
  nftId: positiveIntFromString,
});

const hasAccessQuerySchema = z.object({
  wallet: walletAddressSchema,
});

const hasAccessAliasQuerySchema = z.object({
  nftId: positiveIntFromString,
  wallet: walletAddressSchema,
});

const protectedNftQuerySchema = z.object({
  walletAddress: walletAddressSchema,
  txId: txIdSchema,
});

router.get("/", listNfts);
router.post(
  "/upload-preview",
  upload.single("file"),
  uploadPreviewAsset,
);
router.post(
  "/mint-asset",
  validate({ body: mintAssetBodySchema }),
  mintAssetAndRegisterNft,
);

router.get(
  "/has-access",
  validate({ query: hasAccessAliasQuerySchema }),
  hasAccess,
);

router.get(
  "/has-access/:nftId",
  validate({ params: nftIdParamsSchema, query: hasAccessQuerySchema }),
  hasAccess,
);

router.get(
  "/:nftId",
  validate({ params: nftIdParamsSchema, query: protectedNftQuerySchema }),
  requireNftAccess,
  getProtectedNft,
);

export default router;
