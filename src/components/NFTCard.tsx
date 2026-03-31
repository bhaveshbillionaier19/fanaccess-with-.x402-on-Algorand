"use client";

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useMemo, useState } from "react";
import Image from "next/image";
import algosdk from "algosdk";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import Confetti from "react-confetti";
import { Loader2, LockKeyhole, Copy, Check, ShieldCheck, ExternalLink, Video } from "lucide-react";
import { motion } from "framer-motion";

import {
  createPaymentSession,
  verifyPayment,
  type CatalogNft,
  type ProtectedNft,
} from "@/lib/backend";
import {
  algodClient,
  buildTxnExplorerUrl,
  formatAlgoAmount,
} from "@/lib/algorand";
import { usePeraWallet } from "@/components/pera-wallet-provider";

interface NFTCardProps {
  nft: CatalogNft;
  index?: number;
}

const isImageLike = (url: string) =>
  /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(url);

export default function NFTCard({ nft, index = 0 }: NFTCardProps) {
  const {
    id: assetId,
    title,
    description,
    creatorAddress,
    previewUrl,
    previewMediaType,
    contentMode,
    price,
  } = nft;
  const { accountAddress, signTransactions } = usePeraWallet();
  const [showConfetti, setShowConfetti] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [content, setContent] = useState<ProtectedNft | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isWatchLinkOpened, setIsWatchLinkOpened] = useState(false);
  const { toast } = useToast();

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(creatorAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const listedPrice = useMemo(
    () => formatAlgoAmount(price),
    [price],
  );

  const handleUnlock = async () => {
    if (!accountAddress) {
      toast({
        title: "Connect your wallet",
        description: "A Pera Wallet connection is required before unlocking NFT content.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsPaying(true);

      const session = await createPaymentSession({
        nftId: assetId,
        walletAddress: accountAddress,
      });

      if (!session.session) {
        throw new Error("Payment session could not be created.");
      }

      const suggestedParams = await algodClient.getTransactionParams().do();
      const paymentTxn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
        sender: accountAddress,
        receiver: session.session.paymentInstructions.to,
        amount: BigInt(session.session.paymentInstructions.amountMicroAlgos),
        note: new TextEncoder().encode(session.session.paymentInstructions.note),
        suggestedParams,
      });

      const signedTransactions = await signTransactions([
        [
          {
            txn: paymentTxn,
            signers: [accountAddress],
          },
        ],
      ]);

      const submission = await algodClient.sendRawTransaction(signedTransactions).do();
      const txId = submission.txid;
      await algosdk.waitForConfirmation(algodClient, txId, 20);

      const verifiedPayment = await verifyPayment({
        walletAddress: accountAddress,
        nftId: assetId,
        txId,
      });

      setContent(verifiedPayment.nft);
      setIsWatchLinkOpened(false);
      setIsDialogOpen(true);
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 5000);

      toast({
        title: "Access granted",
        description: `Fresh ALGO payment confirmed for this view. Explorer: ${buildTxnExplorerUrl(txId)}`,
      });
    } catch (error) {
      toast({
        title: "Unlock failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive",
      });
    } finally {
      setIsPaying(false);
    }
  };
  const isProcessing = isPaying;

  return (
    <>
      {showConfetti && <Confetti />}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          setIsDialogOpen(open);

          if (!open) {
            setContent(null);
          }
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: index * 0.08, ease: "easeOut" }}
        >
          <Card className="overflow-hidden glass-card glow-border-hover border-white/[0.06] transition-all duration-500 hover:scale-[1.02] group">
            <CardHeader className="p-0">
              <div className="relative w-full h-64 overflow-hidden">
                {previewUrl ? (
                  previewMediaType === "video" ? (
                    <video
                      src={previewUrl}
                      className={`h-full w-full object-cover transition-all duration-700 group-hover:scale-110 ${
                        content
                          ? "group-hover:brightness-110"
                          : "scale-105 brightness-90"
                      }`}
                      controls
                      muted
                      playsInline
                      loop
                    />
                  ) : (
                    <Image
                      src={previewUrl}
                      alt={title}
                      fill
                      className={`object-cover transition-all duration-700 group-hover:scale-110 ${
                        content
                          ? "group-hover:brightness-110"
                          : "scale-105 brightness-90"
                      }`}
                      unoptimized={!isImageLike(previewUrl)}
                    />
                  )
                ) : (
                  <div className="w-full h-full shimmer rounded-t-lg" />
                )}
                {!content && (
                  <div className="absolute inset-0 bg-black/20" />
                )}
                <div className="absolute top-3 right-3 glow-badge rounded-full bg-black/50 backdrop-blur-sm px-3 py-1 text-xs font-bold text-white">
                  {content ? "Unlocked" : `${listedPrice} ALGO`}
                </div>
                {!content && (
                  <div className="absolute inset-x-0 bottom-3 flex justify-center">
                    <div className="rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                      {contentMode === "one-time-video-link"
                        ? "Pay for each view to unlock a one-time video link"
                        : "Pay for each view to reveal the content"}
                    </div>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-2.5">
              <CardTitle className="text-base font-bold">{title}</CardTitle>
              <p className="text-sm text-muted-foreground truncate leading-relaxed">
                {description}
              </p>
              <div className="rounded-xl bg-white/[0.04] px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                  Unlock Price
                </p>
                <p className="text-sm font-semibold gradient-text">{listedPrice} ALGO</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                  Algorand ASA ID
                </p>
                <p className="text-sm font-semibold">{assetId}</p>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                    Creator
                  </p>
                  <p className="text-sm font-mono">
                    {creatorAddress.slice(0, 6)}...{creatorAddress.slice(-4)}
                  </p>
                </div>
                <button
                  onClick={handleCopyAddress}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-green-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </CardContent>

            <CardFooter className="px-4 pb-4 pt-0">
              <button
                onClick={() => {
                  void handleUnlock();
                }}
                disabled={isProcessing}
                className="w-full gradient-btn text-white font-semibold px-4 py-3 rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying Payment...
                  </>
                ) : (
                  <>
                    <LockKeyhole className="w-4 h-4" />
                    Pay To View
                  </>
                )}
              </button>
            </CardFooter>
          </Card>
        </motion.div>

        <DialogContent className="glass-card border-white/[0.08] max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-green-400" />
              {content?.title || title}
            </DialogTitle>
            <DialogDescription>
              {content?.contentMode === "one-time-video-link"
                ? "Access verified through your Algorand wallet. The full video link can be opened only once."
                : "Access verified through your Algorand wallet."}
            </DialogDescription>
          </DialogHeader>
          {content ? (
            <div className="space-y-4">
              {content.contentMode === "one-time-video-link" ? (
                <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/5 p-5">
                  <div className="mb-3 flex items-center gap-2 text-cyan-200">
                    <Video className="h-4 w-4" />
                    <span className="text-sm font-semibold">One-Time Full Video Access</span>
                  </div>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Open the redirect once to watch the private full video. To watch again, make a new payment.
                  </p>
                  <button
                    type="button"
                    disabled={!content.watchUrl || isWatchLinkOpened}
                    onClick={() => {
                      if (!content.watchUrl) {
                        return;
                      }

                      window.open(content.watchUrl, "_blank", "noopener,noreferrer");
                      setIsWatchLinkOpened(true);
                    }}
                    className="gradient-btn inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {isWatchLinkOpened ? "Link Opened" : "Open One-Time Watch Link"}
                  </button>
                  {content.watchExpiresAt && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Expires at: {new Date(content.watchExpiresAt).toLocaleString()}
                    </p>
                  )}
                </div>
              ) : content.contentUrl ? (
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black/20">
                  {content.contentMediaType === "video" ? (
                    <video
                      src={content.contentUrl}
                      className="h-full w-full object-contain"
                      controls
                      playsInline
                    />
                  ) : (
                    <Image
                      src={content.contentUrl}
                      alt={content.title}
                      fill
                      className="object-contain"
                      unoptimized={!isImageLike(content.contentUrl)}
                    />
                  )}
                </div>
              ) : null}
              <div className="text-sm text-muted-foreground">{content.description}</div>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No protected content available yet.
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
