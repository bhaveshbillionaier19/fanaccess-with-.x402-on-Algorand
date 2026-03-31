"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { PeraWalletProvider } from "@/components/pera-wallet-provider";

const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <PeraWalletProvider>{children}</PeraWalletProvider>
    </QueryClientProvider>
  );
}
