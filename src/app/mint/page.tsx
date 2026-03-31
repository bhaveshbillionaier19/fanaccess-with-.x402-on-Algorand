"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { uploadToIPFS } from "@/lib/ipfs";
import { prepareNftAssetMint } from "@/lib/backend";
import { CheckCircle2, ExternalLink, Loader2, Sparkles, Image as ImageIcon } from "lucide-react";
import Image from "next/image";
import Confetti from "react-confetti";

import {
  algodClient,
  buildAssetExplorerUrl,
  buildNftAssetCreateTxn,
  buildTxnExplorerUrl,
  toMicroAlgos,
  waitForConfirmedTransaction,
} from "@/lib/algorand";
import { usePeraWallet } from "@/components/pera-wallet-provider";

interface MintSuccessState {
  assetId: number;
  txId: string;
  title: string;
}

export default function MintPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceAlgo, setPriceAlgo] = useState("");
  const [contentMode, setContentMode] = useState<"direct-asset" | "one-time-video-link">("direct-asset");
  const [fullVideoUrl, setFullVideoUrl] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [isMinting, setIsMinting] = useState(false);
  const [mintSuccess, setMintSuccess] = useState<MintSuccessState | null>(null);
  const successRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();
  const { accountAddress, signTransactions } = usePeraWallet();

  useEffect(() => {
    if (!mintSuccess) {
      return;
    }

    successRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [mintSuccess]);

  const handleFileChange = (files: FileList | null) => {
    if (files && files[0]) {
      const selectedFile = files[0];
      setFile(selectedFile);
      setPreviewUrl(URL.createObjectURL(selectedFile));
    }
  };

  const onDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const files = event.dataTransfer.files;
    handleFileChange(files);
  }, []);

  const handleMint = async () => {
    if (!accountAddress) {
      toast({
        title: "Wallet required",
        description: "Connect Pera Wallet before minting.",
        variant: "destructive",
      });
      return;
    }

    if (
      !file ||
      !name ||
      !description ||
      !priceAlgo ||
      (contentMode === "one-time-video-link" && !fullVideoUrl)
    ) {
      toast({
        title: "Missing fields",
        description:
          contentMode === "one-time-video-link"
            ? "Please add the preview clip, title, description, unlock price, and full video URL."
            : "Please fill in the media file, title, description, and unlock price.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsMinting(true);
      setMintSuccess(null);

      const priceMicroAlgos = toMicroAlgos(priceAlgo);
      const uploadedAsset = await uploadToIPFS(file, name, description, {
        mediaType: file.type.startsWith("video/") ? "video" : "image",
      });

      const preparedMint = await prepareNftAssetMint({
        title: name,
        description,
        previewUrl: uploadedAsset.imageUrl,
        previewMediaType: uploadedAsset.mediaType,
        contentMode,
        directContentUrl:
          contentMode === "direct-asset" ? uploadedAsset.imageUrl : undefined,
        directContentMediaType:
          contentMode === "direct-asset" ? uploadedAsset.mediaType : undefined,
        fullVideoUrl:
          contentMode === "one-time-video-link" ? fullVideoUrl : undefined,
        priceMicroAlgos,
        creatorAddress: accountAddress,
      });

      const createTxn = await buildNftAssetCreateTxn({
        sender: accountAddress,
        assetName: preparedMint.asset.assetName,
        assetUrl: preparedMint.asset.assetUrl,
        note: preparedMint.asset.note,
        unitName: preparedMint.asset.unitName,
      });

      const signedTransactions = await signTransactions([
        [
          {
            txn: createTxn,
            signers: [accountAddress],
          },
        ],
      ]);

      const submission = await algodClient.sendRawTransaction(signedTransactions).do();
      const txId = submission.txid;
      const confirmation = await waitForConfirmedTransaction(txId);
      const assetId = Number(confirmation.assetIndex || 0);

      if (!assetId) {
        throw new Error("Asset creation completed, but no ASA ID was returned by the network.");
      }

      toast({
        title: "ASA minted on TestNet",
        description: `Asset ${assetId} created successfully. It may take a few seconds to appear in the catalog.`,
      });
      setMintSuccess({
        assetId,
        txId,
        title: name,
      });
      window.alert(`Mint complete.\nASA ID: ${assetId}\nTransaction ID: ${txId}`);

      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 5000);
      setFile(null);
      setPreviewUrl(null);
      setName("");
      setDescription("");
      setPriceAlgo("");
      setFullVideoUrl("");
      setContentMode("direct-asset");
    } catch (error) {
      console.error(error);
      toast({
        title: "Minting Failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive",
      });
    } finally {
      setIsMinting(false);
    }
  };

  return (
    <>
      {showConfetti && <Confetti />}
      <div className="flex justify-center items-center min-h-[calc(100vh-80px)] p-4 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="w-full max-w-lg"
        >
          {mintSuccess ? (
            <motion.div
              ref={successRef}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-left shadow-lg shadow-emerald-500/10"
            >
              <div className="mb-3 flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-300" />
                <div>
                  <p className="text-sm font-semibold text-emerald-100">
                    Mint complete
                  </p>
                  <p className="text-sm text-emerald-50/80">
                    `{mintSuccess.title}` was minted successfully on Algorand TestNet.
                  </p>
                </div>
              </div>
              <div className="space-y-2 rounded-xl bg-black/20 p-3 text-sm">
                <p>
                  ASA ID: <span className="font-semibold">{mintSuccess.assetId}</span>
                </p>
                <p className="break-all">
                  Transaction ID: <span className="font-mono text-xs">{mintSuccess.txId}</span>
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={buildAssetExplorerUrl(mintSuccess.assetId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/15"
                >
                  View Asset
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={buildTxnExplorerUrl(mintSuccess.txId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/15"
                >
                  View Transaction
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </motion.div>
          ) : null}
          <Card className="glass-card glow-border border-white/[0.06] overflow-hidden">
            <CardHeader className="text-center pb-2">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
                className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-purple-500/20"
              >
                <Sparkles className="w-7 h-7 text-white" />
              </motion.div>
              <CardTitle className="text-2xl font-bold">Create Your Algorand NFT</CardTitle>
              <CardDescription className="text-muted-foreground">
                Any connected Pera wallet can mint either a direct gated media ASA or a preview-video ASA with a one-time full-video link.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5 pt-4">
              <motion.div
                className={`relative border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 ${
                  isDragOver
                    ? "border-purple-500/60 bg-purple-500/10 scale-[1.02]"
                    : previewUrl
                      ? "border-purple-500/30 bg-purple-500/5"
                      : "border-white/10 hover:border-white/20 hover:bg-white/[0.02]"
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={onDrop}
                onClick={() => document.getElementById("file-upload")?.click()}
                whileHover={{ scale: previewUrl ? 1 : 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  accept="image/*,video/*"
                  onChange={(e) => handleFileChange(e.target.files)}
                />
                {previewUrl ? (
                  <div className="relative w-full h-64">
                    {file?.type.startsWith("video/") ? (
                      <video
                        src={previewUrl}
                        className="h-full w-full rounded-xl object-contain"
                        controls
                        muted
                        playsInline
                      />
                    ) : (
                      <Image
                        src={previewUrl}
                        alt="Preview"
                        fill
                        className="rounded-xl object-contain"
                        unoptimized
                      />
                    )}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-white/70 bg-black/30 backdrop-blur-sm rounded-full px-3 py-1">
                      Click to change
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center space-y-3 py-4">
                    <div className="w-14 h-14 rounded-2xl bg-white/[0.05] flex items-center justify-center">
                      <ImageIcon className="w-7 h-7 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {contentMode === "one-time-video-link"
                          ? "Drop your free preview clip here"
                          : "Drop your gated media here"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">or click to browse files</p>
                    </div>
                    <div className="flex gap-2 text-[10px] text-muted-foreground/60">
                      <span>PNG</span>
                      <span>•</span>
                      <span>JPG</span>
                      <span>•</span>
                      <span>MP4</span>
                      <span>•</span>
                      <span>GIF</span>
                    </div>
                  </div>
                )}
              </motion.div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Access Mode</label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setContentMode("direct-asset")}
                    className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                      contentMode === "direct-asset"
                        ? "border-cyan-400/60 bg-cyan-500/10"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <p className="text-sm font-semibold">Direct Media</p>
                    <p className="text-xs text-muted-foreground">
                      Unlock the uploaded file itself after payment.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentMode("one-time-video-link")}
                    className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                      contentMode === "one-time-video-link"
                        ? "border-cyan-400/60 bg-cyan-500/10"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <p className="text-sm font-semibold">One-Time Video Link</p>
                    <p className="text-xs text-muted-foreground">
                      Show a free preview clip, then issue a single-use watch link.
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="name" className="text-sm font-medium">Title</label>
                <Input
                  id="name"
                  placeholder="VIP backstage drop"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="description" className="text-sm font-medium">Description</label>
                <Textarea
                  id="description"
                  placeholder="What do fans unlock after payment or ASA ownership verification?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                />
              </div>

              {contentMode === "one-time-video-link" && (
                <div className="space-y-2">
                  <label htmlFor="fullVideoUrl" className="text-sm font-medium">
                    Full Video URL
                  </label>
                  <Input
                    id="fullVideoUrl"
                    type="url"
                    placeholder="https://www.youtube.com/watch?v=... or private CDN link"
                    value={fullVideoUrl}
                    onChange={(e) => setFullVideoUrl(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    The backend encrypts this URL before publishing the ASA metadata.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="priceAlgo" className="text-sm font-medium">Unlock Price (ALGO)</label>
                <div className="relative">
                  <Input
                    id="priceAlgo"
                    type="number"
                    min="0"
                    step="0.001"
                    placeholder="1.25"
                    value={priceAlgo}
                    onChange={(e) => setPriceAlgo(e.target.value)}
                    className="pr-16"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    ALGO
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  void handleMint();
                }}
                disabled={isMinting}
                className="w-full gradient-btn text-white font-semibold px-4 py-3 rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isMinting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Minting On Algorand...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Mint ASA NFT
                  </>
                )}
              </button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </>
  );
}
