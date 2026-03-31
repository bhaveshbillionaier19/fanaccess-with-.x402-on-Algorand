import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { getNftById, getProtectedNftById } from "../services/nftService.js";
import { verifyPaymentTransaction } from "../services/algorandService.js";
import { buildPaymentSession, resolvePaymentRecipient } from "../services/paymentSessionService.js";
import { issueOneTimeWatchLink, redeemOneTimeWatchLink } from "../services/watchLinkService.js";

const createPaymentSession = asyncHandler(async (req, res) => {
  const { nftId } = req.body;

  const nft = await getNftById(nftId);

  if (!nft) {
    throw new HttpError(404, "NFT not found.", { code: "NFT_NOT_FOUND" });
  }

  const session = await buildPaymentSession({ nft });

  res.status(200).json({
    success: true,
    hasAccess: false,
    nft: {
      id: nft.id,
      title: nft.title,
      description: nft.description,
      price: String(nft.price),
      creatorAddress: nft.creatorAddress,
    },
    session,
  });
});

const verifyPayment = asyncHandler(async (req, res) => {
  const { walletAddress, nftId, txId } = req.body;

  const nft = await getNftById(nftId);

  if (!nft) {
    throw new HttpError(404, "NFT not found.", { code: "NFT_NOT_FOUND" });
  }

  const expectedRecipient = await resolvePaymentRecipient(nft);

  const transaction = await verifyPaymentTransaction({
    walletAddress,
    txId,
    expectedRecipient,
    minAmountMicroAlgos: String(nft.price),
    expectedNftId: nft.id,
  });

  const protectedNft = await getProtectedNftById(nftId);
  const oneTimeWatchLink =
    nft.contentMode === "one-time-video-link" && nft.lockedContentUrl
      ? issueOneTimeWatchLink({
          nftId: nft.id,
          walletAddress,
          txId,
          targetUrl: nft.lockedContentUrl,
        })
      : null;

  res.status(200).json({
    success: true,
    message: "Payment verified for this view request.",
    transaction,
    nft: oneTimeWatchLink
      ? {
          ...protectedNft,
          watchUrl: oneTimeWatchLink.watchUrl,
          watchExpiresAt: oneTimeWatchLink.expiresAt,
        }
      : protectedNft,
  });
});

const redeemWatchLink = asyncHandler(async (req, res) => {
  const { token } = req.query;
  const targetUrl = redeemOneTimeWatchLink(String(token || ""));

  res.redirect(302, targetUrl);
});

export { createPaymentSession, redeemWatchLink, verifyPayment };
