"use client";

import { Cloud, CloudOff, Loader2, HardDrive } from "lucide-react";
import { useStudyStore } from "@/stores/useStudyStore";
import { cn } from "@/lib/utils";

export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const isGuest = useStudyStore((s) => s.isGuest);
  const isOnline = useStudyStore((s) => s.isOnline);
  const syncStatus = useStudyStore((s) => s.syncStatus);
  const localSaveStatus = useStudyStore((s) => s.localSaveStatus);

  let icon = <Cloud className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />;
  let label = "Synced to cloud";

  if (localSaveStatus === "error") {
    icon = <CloudOff className="size-3.5 text-destructive" />;
    label = "Local save issue";
  } else if (isGuest) {
    icon = <HardDrive className="size-3.5 text-[#E7C5A4]" />;
    label = "Guest · Saved on device";
  } else if (!isOnline || syncStatus === "offline") {
    icon = <CloudOff className="size-3.5 text-[#E7C5A4]" />;
    label = "Offline · Queued locally";
  } else if (syncStatus === "saving") {
    icon = <Loader2 className="size-3.5 animate-spin text-[var(--sw-accent,#C8E6D5)]" />;
    label = "Syncing…";
  } else if (syncStatus === "local" || syncStatus === "error") {
    icon = <Cloud className="size-3.5 text-[#E7C5A4]" />;
    label = "Saved locally · Pending sync";
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-muted-foreground",
        compact && "px-2 py-1"
      )}
      title={label}
    >
      {icon}
      {!compact && <span className="truncate">{label}</span>}
    </div>
  );
}
