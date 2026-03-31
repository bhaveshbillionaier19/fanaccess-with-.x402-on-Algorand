import crypto from "crypto";

import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";

const issuedLinks = new Map();

const resolveSigningSecret = () =>
  env.WATCH_LINK_SECRET ||
  env.JWT_SECRET ||
  env.CONTENT_PROTECTION_SECRET ||
  env.ALGORAND_CREATOR_MNEMONIC ||
  env.ALGORAND_CREATOR_ADDRESS;

const getSigningSecret = () => {
  const signingSecret = resolveSigningSecret();

  if (!signingSecret) {
    throw new HttpError(
      500,
      "A backend secret is required to generate one-time watch links.",
      {
        code: "MISSING_WATCH_LINK_SECRET",
      },
    );
  }

  return signingSecret;
};

const encodePayload = (payload) =>
  Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");

const decodePayload = (value) =>
  JSON.parse(Buffer.from(value, "base64url").toString("utf8"));

const signPayload = (encodedPayload) =>
  crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");

const timingSafeEqual = (left, right) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

const cleanupExpiredLinks = () => {
  const now = Date.now();

  for (const [nonce, record] of issuedLinks.entries()) {
    if (record.expiresAt <= now) {
      issuedLinks.delete(nonce);
    }
  }
};

const issueOneTimeWatchLink = ({
  nftId,
  walletAddress,
  txId,
  targetUrl,
}) => {
  cleanupExpiredLinks();

  const nonce = crypto.randomUUID();
  const expiresAt = Date.now() + env.WATCH_LINK_TTL_SECONDS * 1000;
  const payload = {
    nftId: Number(nftId),
    walletAddress,
    txId,
    nonce,
    exp: expiresAt,
  };
  const encodedPayload = encodePayload(payload);
  const signature = signPayload(encodedPayload);

  issuedLinks.set(nonce, {
    nftId: Number(nftId),
    walletAddress,
    txId,
    targetUrl,
    expiresAt,
    used: false,
  });

  return {
    watchUrl: `${env.PUBLIC_API_BASE_URL}/api/payments/watch?token=${encodeURIComponent(`${encodedPayload}.${signature}`)}`,
    expiresAt: new Date(expiresAt).toISOString(),
  };
};

const redeemOneTimeWatchLink = (token) => {
  cleanupExpiredLinks();

  if (!token || !token.includes(".")) {
    throw new HttpError(400, "Watch link token is missing or invalid.", {
      code: "INVALID_WATCH_LINK_TOKEN",
    });
  }

  const [encodedPayload, providedSignature] = token.split(".");
  const expectedSignature = signPayload(encodedPayload);

  if (!timingSafeEqual(providedSignature, expectedSignature)) {
    throw new HttpError(403, "Watch link signature is invalid.", {
      code: "WATCH_LINK_SIGNATURE_INVALID",
    });
  }

  const payload = decodePayload(encodedPayload);

  if (!payload?.nonce || typeof payload.exp !== "number") {
    throw new HttpError(400, "Watch link payload is malformed.", {
      code: "WATCH_LINK_PAYLOAD_INVALID",
    });
  }

  if (Date.now() > payload.exp) {
    issuedLinks.delete(payload.nonce);
    throw new HttpError(410, "This watch link has expired.", {
      code: "WATCH_LINK_EXPIRED",
    });
  }

  const issuedLink = issuedLinks.get(payload.nonce);

  if (!issuedLink) {
    throw new HttpError(410, "This watch link is no longer available.", {
      code: "WATCH_LINK_NOT_FOUND",
    });
  }

  if (issuedLink.used) {
    throw new HttpError(410, "This watch link has already been used.", {
      code: "WATCH_LINK_ALREADY_USED",
    });
  }

  issuedLink.used = true;

  return issuedLink.targetUrl;
};

export { issueOneTimeWatchLink, redeemOneTimeWatchLink };
