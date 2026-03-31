import crypto from "crypto";

import { env } from "../config/env.js";
import { HttpError } from "./httpError.js";

const IV_LENGTH = 12;

const resolveSecretMaterial = () =>
  env.CONTENT_PROTECTION_SECRET ||
  env.JWT_SECRET ||
  env.ALGORAND_CREATOR_MNEMONIC ||
  env.ALGORAND_CREATOR_ADDRESS;

const getEncryptionKey = () => {
  const secretMaterial = resolveSecretMaterial();

  if (!secretMaterial) {
    throw new HttpError(
      500,
      "A backend content protection secret is required for protected video links.",
      {
        code: "MISSING_CONTENT_PROTECTION_SECRET",
      },
    );
  }

  return crypto
    .createHash("sha256")
    .update(`fanaccess:content:${secretMaterial}`)
    .digest();
};

const encryptContentUrl = (contentUrl) => {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(contentUrl, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
    tag: tag.toString("base64url"),
  };
};

const decryptContentUrl = (encryptedPayload) => {
  if (
    !encryptedPayload ||
    typeof encryptedPayload.iv !== "string" ||
    typeof encryptedPayload.ciphertext !== "string" ||
    typeof encryptedPayload.tag !== "string"
  ) {
    throw new HttpError(500, "Encrypted content payload is invalid.", {
      code: "INVALID_ENCRYPTED_CONTENT_PAYLOAD",
    });
  }

  try {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(encryptedPayload.iv, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(encryptedPayload.tag, "base64url"));

    return Buffer.concat([
      decipher.update(Buffer.from(encryptedPayload.ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new HttpError(500, "Failed to decrypt the protected content URL.", {
      code: "CONTENT_URL_DECRYPTION_FAILED",
    });
  }
};

export { decryptContentUrl, encryptContentUrl };
