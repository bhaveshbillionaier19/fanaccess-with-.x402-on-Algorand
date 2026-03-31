"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Layers, LockKeyhole, ShieldCheck, ArrowRight } from "lucide-react";

import NFTCard from "@/components/NFTCard";
import SkeletonCard from "@/components/SkeletonCard";
import Hero from "@/components/Hero";
import StatsCard from "@/components/StatsCard";
import { fetchCatalog, type CatalogNft } from "@/lib/backend";
import { fetchAccountAssets } from "@/lib/algorand";
import { usePeraWallet } from "@/components/pera-wallet-provider";

export default function Home() {
  const { accountAddress } = usePeraWallet();
  const [catalog, setCatalog] = useState<CatalogNft[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [heldAssetCount, setHeldAssetCount] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const loadCatalog = async () => {
      try {
        const backendNfts = await fetchCatalog();

        if (isMounted) {
          setCatalog(backendNfts);
        }
      } catch (error) {
        console.error("Failed to load backend NFT catalog:", error);
      } finally {
        if (isMounted) {
          setIsCatalogLoading(false);
        }
      }
    };

    void loadCatalog();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    if (!accountAddress) {
      setHeldAssetCount(0);
      return () => {
        isMounted = false;
      };
    }

    const loadHoldings = async () => {
      try {
        const assets = await fetchAccountAssets(accountAddress);

        if (isMounted) {
          setHeldAssetCount(assets.filter((asset) => asset.amount > 0).length);
        }
      } catch (error) {
        console.error("Failed to load Algorand assets:", error);
      }
    };

    void loadHoldings();

    return () => {
      isMounted = false;
    };
  }, [accountAddress]);

  const listedCount = useMemo(
    () => catalog.length,
    [catalog],
  );

  return (
    <main className="relative z-10">
      <Hero />

      <section className="container mx-auto px-4 -mt-8 mb-12">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatsCard
            icon={Layers}
            label="Total NFTs"
            value={String(catalog.length)}
            numericValue={catalog.length}
          />
          <StatsCard
            icon={LockKeyhole}
            label="Gated Content"
            value={String(listedCount)}
            numericValue={listedCount}
          />
          <StatsCard
            icon={ShieldCheck}
            label="Wallet"
            value={
              accountAddress
                ? `${accountAddress.slice(0, 6)}...${accountAddress.slice(-4)}`
                : "Not connected"
            }
            numericValue={heldAssetCount}
          />
        </div>
      </section>

      <section id="nfts" className="container mx-auto px-4 pb-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex items-center justify-between mb-6"
        >
          <div>
            <h2 className="text-2xl font-bold">Algorand Fan Access Catalog</h2>
            <p className="text-sm text-muted-foreground">
              Each unlock is a fresh ALGO payment on TestNet, verified directly from chain state.
            </p>
          </div>
          {catalog.length > 0 && (
            <Link href="/mint">
              <button className="gradient-btn-outline text-foreground text-sm font-medium px-4 py-2 rounded-full inline-flex items-center gap-2 hover:bg-white/5 transition-colors">
                Create ASA NFT
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </Link>
          )}
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {isCatalogLoading
            ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
            : catalog.length > 0
              ? catalog.map((nft, index) => (
                  <NFTCard
                    key={nft.id}
                    nft={nft}
                    index={index}
                  />
                ))
              : (
                  <div className="col-span-full text-center py-16">
                    <div className="glass-card glow-border rounded-2xl p-10 max-w-md mx-auto">
                      <LockKeyhole className="w-12 h-12 text-purple-400/60 mx-auto mb-4" />
                      <p className="mb-2 text-lg font-semibold">No Algorand NFTs found yet</p>
                      <p className="mb-6 text-sm text-muted-foreground">
                        Connect any Pera wallet, mint on TestNet, and the catalog will pick it up from chain state.
                      </p>
                      <Link href="/mint">
                        <button className="gradient-btn text-white font-semibold px-6 py-2.5 rounded-full text-sm inline-flex items-center gap-2">
                          Create NFT
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </Link>
                    </div>
                  </div>
                )}
        </div>
      </section>
    </main>
  );
}
