import { Router } from "express";
import { z } from "zod";

import {
  createPaymentSession,
  redeemWatchLink,
  verifyPayment,
} from "../controllers/paymentController.js";
import { validate } from "../middleware/validate.js";
import {
  optionalWalletAddressSchema,
  positiveIntFromString,
  txIdSchema,
  walletAddressSchema,
} from "../utils/validators.js";

const router = Router();

const createPaymentSessionSchema = z.object({
  nftId: positiveIntFromString,
  walletAddress: optionalWalletAddressSchema,
});

const verifyPaymentSchema = z.object({
  walletAddress: walletAddressSchema,
  nftId: positiveIntFromString,
  txId: txIdSchema,
});

const watchLinkQuerySchema = z.object({
  token: z.string().trim().min(1),
});

router.post(
  "/session",
  validate({ body: createPaymentSessionSchema }),
  createPaymentSession,
);

router.post(
  "/verify-payment",
  validate({ body: verifyPaymentSchema }),
  verifyPayment,
);

router.get(
  "/watch",
  validate({ query: watchLinkQuerySchema }),
  redeemWatchLink,
);

export default router;
