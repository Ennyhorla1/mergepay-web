"use client";

import { Toaster, toast } from "sonner";
import { CheckCircle2, AlertTriangle, Loader2, Copy, Check, ExternalLink } from "lucide-react";
import { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "group pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border-3 border-ink bg-cream p-4 shadow-brutal font-body",
          description: "text-xs font-mono text-ink/80",
          actionButton: "bg-lime text-ink border-2 border-ink font-display px-3 py-1.5 rounded-lg text-xs font-bold",
          cancelButton: "bg-surface text-ink border-2 border-ink font-display px-3 py-1.5 rounded-lg text-xs font-bold",
          error: "bg-flamingo text-ink",
          success: "bg-lime text-ink",
          info: "bg-butter text-ink",
        },
      }}
    />
  );
}
