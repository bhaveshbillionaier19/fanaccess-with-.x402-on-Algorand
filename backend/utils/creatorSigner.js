import algosdk from "algosdk";
import bip39 from "bip39";
import {
  KeyContext,
  XHDWalletAPI,
  fromSeed,
} from "@algorandfoundation/xhd-wallet-api";

const LEGACY_ALGORAND_MNEMONIC_WORDS = 25;
const PERA_BIP39_WORDS = 24;
const DEFAULT_ACCOUNT_INDEX = 0;
const DEFAULT_KEY_INDEX = 0;

const normalizeAddress = (address) => address.toString();

const countMnemonicWords = (mnemonic) =>
  mnemonic
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

const createLegacySigner = (mnemonic) => {
  const account = algosdk.mnemonicToSecretKey(mnemonic);
  const address = normalizeAddress(account.addr);

  return {
    addr: address,
    address,
    mnemonicType: "algorand-25-word",
    signTransaction: async (transaction) => transaction.signTxn(account.sk),
  };
};

const createXhdCandidate = async ({
  wallet,
  rootKey,
  accountIndex,
  keyIndex,
}) => {
  const publicKey = await wallet.keyGen(
    rootKey,
    KeyContext.Address,
    accountIndex,
    keyIndex,
  );
  const address = algosdk.encodeAddress(publicKey);

  return {
    addr: address,
    address,
    mnemonicType: "pera-bip39-24-word",
    accountIndex,
    keyIndex,
    derivationPath: `m/44'/283'/${accountIndex}'/0/${keyIndex}`,
    signTransaction: async (transaction) => {
      const signature = await wallet.signAlgoTransaction(
        rootKey,
        KeyContext.Address,
        accountIndex,
        keyIndex,
        transaction.bytesToSign(),
      );

      return transaction.attachSignature(address, signature);
    },
  };
};

const deriveXhdSigner = async ({
  mnemonic,
  bip39Passphrase = "",
  expectedAddress,
  explicitAccountIndex,
  explicitKeyIndex,
  accountScanLimit,
  keyIndexScanLimit,
}) => {
  if (!bip39.validateMnemonic(mnemonic)) {
    throw new Error(
      "The configured 24-word Pera seed phrase is not a valid BIP-39 mnemonic.",
    );
  }

  const seed = bip39.mnemonicToSeedSync(mnemonic, bip39Passphrase);
  const rootKey = fromSeed(seed);
  const wallet = new XHDWalletAPI();
  const normalizedExpectedAddress = expectedAddress
    ? normalizeAddress(expectedAddress)
    : undefined;

  const resolveCandidate = (accountIndex, keyIndex) =>
    createXhdCandidate({
      wallet,
      rootKey,
      accountIndex,
      keyIndex,
    });

  if (
    explicitAccountIndex !== undefined ||
    explicitKeyIndex !== undefined
  ) {
    const candidate = await resolveCandidate(
      explicitAccountIndex ?? DEFAULT_ACCOUNT_INDEX,
      explicitKeyIndex ?? DEFAULT_KEY_INDEX,
    );

    if (
      normalizedExpectedAddress &&
      candidate.address !== normalizedExpectedAddress
    ) {
      throw new Error(
        `Derived address ${candidate.address} does not match ALGORAND_CREATOR_ADDRESS ${normalizedExpectedAddress} at ${candidate.derivationPath}.`,
      );
    }

    return candidate;
  }

  if (!normalizedExpectedAddress) {
    return resolveCandidate(DEFAULT_ACCOUNT_INDEX, DEFAULT_KEY_INDEX);
  }

  for (let accountIndex = 0; accountIndex <= accountScanLimit; accountIndex += 1) {
    for (let keyIndex = 0; keyIndex <= keyIndexScanLimit; keyIndex += 1) {
      const candidate = await resolveCandidate(accountIndex, keyIndex);

      if (candidate.address === normalizedExpectedAddress) {
        return candidate;
      }
    }
  }

  throw new Error(
    `Unable to derive ${normalizedExpectedAddress} from the configured 24-word Pera seed while scanning m/44'/283'/account'/0/index for account 0-${accountScanLimit} and key index 0-${keyIndexScanLimit}. Set ALGORAND_CREATOR_ACCOUNT and ALGORAND_CREATOR_KEY_INDEX if this wallet uses a deeper path.`,
  );
};

const loadCreatorSigner = async ({
  mnemonic,
  expectedAddress,
  bip39Passphrase = "",
  explicitAccountIndex,
  explicitKeyIndex,
  accountScanLimit = 20,
  keyIndexScanLimit = 20,
}) => {
  if (!mnemonic) {
    throw new Error(
      "ALGORAND_CREATOR_MNEMONIC is missing. Add the creator wallet recovery phrase before signing Algorand transactions.",
    );
  }

  const wordCount = countMnemonicWords(mnemonic);

  if (wordCount === LEGACY_ALGORAND_MNEMONIC_WORDS) {
    const signer = createLegacySigner(mnemonic);

    if (
      expectedAddress &&
      signer.address !== normalizeAddress(expectedAddress)
    ) {
      throw new Error(
        `Creator mnemonic resolves to ${signer.address}, which does not match ALGORAND_CREATOR_ADDRESS ${normalizeAddress(expectedAddress)}.`,
      );
    }

    return signer;
  }

  if (wordCount === PERA_BIP39_WORDS) {
    return deriveXhdSigner({
      mnemonic,
      bip39Passphrase,
      expectedAddress,
      explicitAccountIndex,
      explicitKeyIndex,
      accountScanLimit,
      keyIndexScanLimit,
    });
  }

  throw new Error(
    `Unsupported recovery phrase length: ${wordCount} words. Use either a 25-word Algorand mnemonic or a 24-word Pera BIP-39 seed phrase.`,
  );
};

export { loadCreatorSigner };
