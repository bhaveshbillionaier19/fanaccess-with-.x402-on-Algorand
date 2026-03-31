import algosdk from "algosdk";
import { z } from "zod";

const positiveIntFromString = z.coerce.number().int().positive();

const walletAddressSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine((value) => algosdk.isValidAddress(value), {
    message: "Invalid Algorand wallet address.",
  });

const optionalWalletAddressSchema = walletAddressSchema.optional();

const txIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => /^[A-Z2-7]{52}$/.test(value), {
    message: "Invalid Algorand transaction ID.",
  });

export {
  optionalWalletAddressSchema,
  positiveIntFromString,
  txIdSchema,
  walletAddressSchema,
};
