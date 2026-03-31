"use client";

import { PeraWalletConnect } from "@perawallet/connect";
import { useRouter } from "next/navigation";
import React from "react";
import type { Transaction } from "algosdk";

import { peraChainId } from "@/constants";

interface PeraWalletContextValue {
  accountAddress: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  platform: "mobile" | "web" | null;
  connectWallet: () => Promise<string | null>;
  disconnectWallet: () => Promise<void>;
  signTransactions: (
    txGroups: SignerTransaction[][],
  ) => Promise<Uint8Array[]>;
}

interface SignerTransaction {
  txn: Transaction;
  authAddr?: string;
  signers?: string[];
  message?: string;
}

const PeraWalletContext = React.createContext<PeraWalletContextValue | null>(null);

export function PeraWalletProvider({ children }: { children: React.ReactNode }) {
  const [accountAddress, setAccountAddress] = React.useState<string | null>(null);
  const [isConnecting, setIsConnecting] = React.useState(false);
  const [platform, setPlatform] = React.useState<"mobile" | "web" | null>(null);
  const peraWalletRef = React.useRef<PeraWalletConnect | null>(null);
  const router = useRouter();

  const getPeraWallet = React.useCallback(() => {
    if (typeof window === "undefined") {
      return null;
    }

    if (!peraWalletRef.current) {
      peraWalletRef.current = new PeraWalletConnect({
        chainId: peraChainId,
        compactMode: true,
        shouldShowSignTxnToast: false,
      });
    }

    return peraWalletRef.current;
  }, []);

  const disconnectWallet = React.useCallback(async () => {
    const peraWallet = getPeraWallet();

    if (!peraWallet) {
      return;
    }

    await peraWallet.disconnect();
    setAccountAddress(null);
    setPlatform(null);
    router.refresh();
  }, [getPeraWallet, router]);

  React.useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      try {
        const peraWallet = getPeraWallet();

        if (!peraWallet) {
          return;
        }

        const accounts = await peraWallet.reconnectSession();

        if (!mounted) {
          return;
        }

        if (accounts.length > 0) {
          peraWallet.connector?.on("disconnect", () => {
            void disconnectWallet();
          });

          setAccountAddress(accounts[0]);
          setPlatform(peraWallet.platform);
        }
      } catch (error) {
        console.error("Failed to reconnect Pera Wallet session:", error);
      }
    };

    void restoreSession();

    return () => {
      mounted = false;
    };
  }, [disconnectWallet, getPeraWallet]);

  const connectWallet = React.useCallback(async () => {
    setIsConnecting(true);

    try {
      const peraWallet = getPeraWallet();

      if (!peraWallet) {
        throw new Error("Pera Wallet is only available in the browser.");
      }

      const accounts = await peraWallet.connect();
      const nextAccount = accounts[0] ?? null;

      peraWallet.connector?.on("disconnect", () => {
        void disconnectWallet();
      });

      setAccountAddress(nextAccount);
      setPlatform(peraWallet.platform);
      return nextAccount;
    } catch (error: any) {
      if (error?.data?.type !== "CONNECT_MODAL_CLOSED") {
        console.error("Pera Wallet connection failed:", error);
        throw error;
      }

      return null;
    } finally {
      setIsConnecting(false);
    }
  }, [disconnectWallet, getPeraWallet]);

  const signTransactions = React.useCallback(
    async (txGroups: SignerTransaction[][]) => {
      const peraWallet = getPeraWallet();

      if (!peraWallet) {
        throw new Error("Pera Wallet is only available in the browser.");
      }

      if (!accountAddress) {
        throw new Error("Connect Pera Wallet before signing transactions.");
      }

      return peraWallet.signTransaction(txGroups, accountAddress);
    },
    [accountAddress, getPeraWallet],
  );

  const value = React.useMemo<PeraWalletContextValue>(
    () => ({
      accountAddress,
      isConnected: Boolean(accountAddress),
      isConnecting,
      platform,
      connectWallet,
      disconnectWallet,
      signTransactions,
    }),
    [
      accountAddress,
      connectWallet,
      disconnectWallet,
      isConnecting,
      platform,
      signTransactions,
    ],
  );

  return (
    <PeraWalletContext.Provider value={value}>
      {children}
    </PeraWalletContext.Provider>
  );
}

export function usePeraWallet() {
  const context = React.useContext(PeraWalletContext);

  if (!context) {
    throw new Error("usePeraWallet must be used inside PeraWalletProvider.");
  }

  return context;
}
