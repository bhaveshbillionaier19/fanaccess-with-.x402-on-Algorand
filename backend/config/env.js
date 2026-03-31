import { config as loadEnv } from "dotenv";
import algosdk from "algosdk";
import { z } from "zod";

loadEnv({ path: ".env.local" });
loadEnv({ path: "../.env.local" });
loadEnv();

const toBoolean = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
};

const resolveAddressEnv = (key, ...fallbackKeys) => {
  const candidates = [process.env[key], ...fallbackKeys.map((fallbackKey) => process.env[fallbackKey])];
  return candidates.find((candidate) => candidate !== undefined);
};

const optionalAddressSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || algosdk.isValidAddress(value), {
    message: "Must be a valid Algorand address.",
  })
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGIN: z.string().trim().default("*"),
  PUBLIC_API_BASE_URL: z.string().trim().url().optional(),
  ALGORAND_ALGOD_URL: z
    .string()
    .url()
    .default("https://testnet-api.algonode.cloud"),
  ALGORAND_ALGOD_TOKEN: z.string().default(""),
  ALGORAND_INDEXER_URL: z
    .string()
    .url()
    .default("https://testnet-idx.algonode.cloud"),
  ALGORAND_NETWORK: z.enum(["mainnet", "testnet", "betanet"]).default("testnet"),
  ALGORAND_PERA_CHAIN_ID: z.coerce.number().int().positive().default(416002),
  ALGORAND_EXPLORER_URL: z
    .string()
    .trim()
    .default("https://testnet.explorer.perawallet.app"),
  FANACCESS_COLLECTION_ID: z
    .string()
    .trim()
    .min(1)
    .default("fanaccess-default"),
  ALGORAND_CREATOR_ADDRESS: optionalAddressSchema,
  ALGORAND_CREATOR_MNEMONIC: z.string().trim().optional(),
  ALGORAND_BIP39_PASSPHRASE: z.string().optional().default(""),
  ALGORAND_CREATOR_ACCOUNT: z.coerce.number().int().nonnegative().optional(),
  ALGORAND_CREATOR_KEY_INDEX: z.coerce.number().int().nonnegative().optional(),
  ALGORAND_XHD_ACCOUNT_SCAN_LIMIT: z.coerce.number().int().nonnegative().default(20),
  ALGORAND_XHD_KEY_INDEX_SCAN_LIMIT: z.coerce.number().int().nonnegative().default(20),
  DEFAULT_PAYMENT_RECIPIENT: optionalAddressSchema,
  PAYMENT_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  WATCH_LINK_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  PINATA_JWT: z.string().min(1).optional(),
  CONTENT_PROTECTION_SECRET: z.string().min(1).optional(),
  WATCH_LINK_SECRET: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(1).optional(),
});

const parsedEnv = envSchema.safeParse({
  ...process.env,
  ALGORAND_CREATOR_ADDRESS: resolveAddressEnv(
    "ALGORAND_CREATOR_ADDRESS",
    "wallet_address",
    "WALLET_ADDRESS",
  ),
  ALGORAND_CREATOR_MNEMONIC:
    process.env.ALGORAND_CREATOR_MNEMONIC ||
    process.env.WALLET_MNEMONIC ||
    process.env.MNEMONIC,
});

if (!parsedEnv.success) {
  throw new Error(
    `Invalid environment configuration: ${parsedEnv.error.message}`,
  );
}

const env = Object.freeze({
  ...parsedEnv.data,
  PUBLIC_API_BASE_URL:
    parsedEnv.data.PUBLIC_API_BASE_URL ||
    `http://localhost:${parsedEnv.data.PORT}`,
});

export { env };
