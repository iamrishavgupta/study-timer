"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Sparkles, Loader2, CloudUpload } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { MobileBottomNav } from "./MobileBottomNav";
import { Button } from "@/components/ui/button";
import { useStudyStore } from "@/stores/useStudyStore";
import { getWallpaper } from "@/lib/wallpapers";

interface WorkspaceShellProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceShell({ title, subtitle, actions, children }: WorkspaceShellProps) {
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const dataLoaded = useStudyStore((s) => s.dataLoaded);
  const dataLoadError = useStudyStore((s) => s.dataLoadError);
  const guestMergePromptOpen = useStudyStore((s) => s.guestMergePromptOpen);
  const guestMergeCounts = useStudyStore((s) => s.guestMergeCounts);
  const mergeGuestIntoAccount = useStudyStore((s) => s.mergeGuestIntoAccount);
  const dismissGuestMerge = useStudyStore((s) => s.dismissGuestMerge);
  const [merging, setMerging] = React.useState(false);

  const wallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);

  const handleMerge = async () => {
    setMerging(true);
    try {
      await mergeGuestIntoAccount();
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      {/* Subtle atmospheric backdrop hint */}
      {preferences.theme === "atmospheric" && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={wallpaper.src}
            alt=""
            className="h-full w-full scale-105 object-cover opacity-20 blur-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090C0F]/85 via-[#0E1114]/90 to-[#090C0F]" />
        </div>
      )}

      <div className="relative z-10 mx-auto flex max-w-[96rem] gap-5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 md:pb-8">
        <AppSidebar />

        <main className="min-w-0 flex-1">
          {guestMergePromptOpen && (
            <div className="glass-panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[var(--sw-accent,#C8E6D5)]/30 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sw-accent-tint,rgba(200,230,213,0.14))] text-[var(--sw-accent,#C8E6D5)]">
                  <CloudUpload className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Merge local guest study data?</p>
                  <p className="text-xs text-muted-foreground">
                    Found {guestMergeCounts.sessions} session(s) and {guestMergeCounts.tasks} task(s) saved locally before signing in.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={dismissGuestMerge} disabled={merging}>
                  Later
                </Button>
                <Button size="sm" onClick={handleMerge} disabled={merging}>
                  {merging && <Loader2 className="size-3.5 animate-spin" />}
                  Merge safely
                </Button>
              </div>
            </div>
          )}

          {/* Workspace header */}
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <Button asChild variant="glass" size="sm">
                <Link href="/">
                  <Sparkles className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
                  Focus Room
                </Link>
              </Button>
            </div>
          </header>

          {!dataLoaded && dataLoadError ? (
            <div className="glass-panel rounded-2xl p-8 text-center">
              <p className="text-sm text-destructive">{dataLoadError}</p>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="min-w-0"
            >
              {children}
            </motion.div>
          )}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
}
