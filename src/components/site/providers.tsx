"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { HashHistoryFix } from "./hash-history";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <HashHistoryFix />
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  );
}
