import crypto from "crypto";

import { env } from "../config/env.js";
import { resolveCreatorAddress } from "./algorandService.js";
import { HttpError } from "../utils/httpError.js";

const resolvePaymentRecipient = async (nft) => {
  const candidate =
    nft.creator_address ||
    nft.creatorAddress ||
    env.DEFAULT_PAYMENT_RECIPIENT ||
    (await resolveCreatorAddress());

  if (!candidate) {
    throw new HttpError(
      500,
      "Unable to resolve the Algorand payment recipient.",
      {
        code: "INVALID_PAYMENT_RECIPIENT",
      },
    );
  }

  return candidate;
};

const buildPaymentSession = async ({ nft }) => {
  const sessionId = crypto.randomUUID();
  const issuedAt = new Date();
  const expiresAt = new Date(
    issuedAt.getTime() + env.PAYMENT_SESSION_TTL_SECONDS * 1000,
  );
  const payTo = await resolvePaymentRecipient(nft);

  return {
    sessionId,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    network: env.ALGORAND_NETWORK,
    assetId: nft.id,
    resource: `asa:${nft.id}`,
    paymentInstructions: {
      to: payTo,
      amountMicroAlgos: String(nft.price),
      algodUrl: env.ALGORAND_ALGOD_URL,
      explorerUrl: env.ALGORAND_EXPLORER_URL,
      note: JSON.stringify({
        app: "fanaccess",
        nftId: nft.id,
        sessionId,
        mode: "pay-per-view",
      }),
    },
  };
};

export { buildPaymentSession, resolvePaymentRecipient };
