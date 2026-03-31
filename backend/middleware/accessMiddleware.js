import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { getNftById } from "../services/nftService.js";
import { verifyPaymentTransaction } from "../services/algorandService.js";
import { resolvePaymentRecipient } from "../services/paymentSessionService.js";

const requireNftAccess = asyncHandler(async (req, _res, next) => {
  const nftId = Number(req.params.nftId);
  const walletAddress = req.query.walletAddress || req.query.wallet;
  const txId = req.query.txId;

  const nft = await getNftById(nftId);

  if (!nft) {
    throw new HttpError(404, "NFT not found.", { code: "NFT_NOT_FOUND" });
  }

  await verifyPaymentTransaction({
    walletAddress,
    txId,
    expectedRecipient: await resolvePaymentRecipient(nft),
    minAmountMicroAlgos: String(nft.price),
    expectedNftId: nft.id,
  });

  req.nft = nft;
  next();
});

export { requireNftAccess };
