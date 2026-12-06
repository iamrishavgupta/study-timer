"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  EyeOff,
  Headphones,
  Image as ImageIcon,
  ListTodo,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Settings,
  Target,
} from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAudioStore } from "@/stores/useAudioStore";
import { useUiStore } from "@/stores/useUiStore";
import { cn } from "@/lib/utils";
import type { DockItemKey } from "@/types/study";

interface FloatingDockProps {
  hidden?: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenMiniTimer: () => void;
}

export function FloatingDock({
  hidden = false,
  isFullscreen,
  onToggleFullscreen,
  onOpenMiniTimer,
}: FloatingDockProps) {
  const preferences = useStudyStore((s) => s.preferences);
  const setPreference = useStudyStore((s) => s.setPreference);
  const isAnyPlaying = useAudioStore((s) => s.isAnyPlaying);
  const activeFocusDrawer = useUiStore((s) => s.activeFocusDrawer);
  const setActiveFocusDrawer = useUiStore((s) => s.setActiveFocusDrawer);
  const zenMode = useUiStore((s) => s.zenMode);
  const toggleZenMode = useUiStore((s) => s.toggleZenMode);

  const visible = new Set<DockItemKey>(preferences.visibleDockItems);

  const dockItems: Array<{
    key: DockItemKey;
    label: string;
    shortcut?: string;
    active?: boolean;
    icon: React.ReactNode;
    onClick?: () => void;
    href?: string;
  }> = [
    {
      key: "atmosphere",
      label: "Atmosphere Studio",
      active: activeFocusDrawer === "atmosphere",
      icon: <ImageIcon className="size-4.5" />,
      onClick: () =>
        setActiveFocusDrawer(activeFocusDrawer === "atmosphere" ? null : "atmosphere"),
    },
    {
      key: "audio",
      label: "Ambient Sounds",
      active: activeFocusDrawer === "audio" || isAnyPlaying,
      icon: <Headphones className="size-4.5" />,
      onClick: () => setActiveFocusDrawer(activeFocusDrawer === "audio" ? null : "audio"),
    },
    {
      key: "tasks",
      label: "Study Tasks",
      active: preferences.showPlanWidget || activeFocusDrawer === "tasks",
      icon: <ListTodo className="size-4.5" />,
      onClick: () => {
        if (window.innerWidth < 1280) {
          setActiveFocusDrawer(activeFocusDrawer === "tasks" ? null : "tasks");
        } else {
          setPreference("showPlanWidget", !preferences.showPlanWidget);
        }
      },
    },
    {
      key: "progress",
      label: "Progress Widget",
      active: preferences.showProgressWidget || activeFocusDrawer === "progress",
      icon: <Target className="size-4.5" />,
      onClick: () => {
        if (window.innerWidth < 1280) {
          setActiveFocusDrawer(activeFocusDrawer === "progress" ? null : "progress");
        } else {
          setPreference("showProgressWidget", !preferences.showProgressWidget);
        }
      },
    },
    {
      key: "mini",
      label: "Mini Timer",
      icon: <PictureInPicture2 className="size-4.5" />,
      onClick: onOpenMiniTimer,
    },
    {
      key: "fullscreen",
      label: isFullscreen ? "Exit Fullscreen" : "Fullscreen",
      shortcut: "F",
      active: isFullscreen,
      icon: isFullscreen ? <Minimize2 className="size-4.5" /> : <Maximize2 className="size-4.5" />,
      onClick: onToggleFullscreen,
    },
    {
      key: "zen",
      label: "Zen Mode",
      shortcut: "Z",
      active: zenMode,
      icon: <EyeOff className="size-4.5" />,
      onClick: toggleZenMode,
    },
    {
      key: "settings",
      label: "Settings",
      icon: <Settings className="size-4.5" />,
      href: "/settings",
    },
  ];

  return (
    <Tooltip.Provider delayDuration={250}>
      <nav
        aria-label="Utility dock"
        className={cn(
          "relative z-30 mx-auto max-w-full transition-opacity duration-500",
          hidden ? "pointer-events-none opacity-0" : "opacity-100"
        )}
      >
        <div className="glass-panel-elevated flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl px-2 py-1.5 [scrollbar-width:none] sm:gap-1.5 sm:px-3 sm:py-2 [@media(max-height:520px)]:py-1">
          {dockItems
            .filter((item) => visible.has(item.key))
            .map((item) => {
              const btnClass = cn(
                "relative inline-flex size-10 cursor-pointer items-center justify-center rounded-xl transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)] sm:size-10",
                item.active
                  ? "bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                  : "text-white/70 hover:bg-white/[0.08] hover:text-white"
              );

              const inner = item.href ? (
                <Link href={item.href} className={btnClass} aria-label={item.label}>
                  {item.icon}
                </Link>
              ) : (
                <motion.button
                  type="button"
                  onClick={item.onClick}
                  whileHover={{ scale: 1.08, y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                  className={btnClass}
                  aria-label={item.label}
                  aria-pressed={item.active}
                >
                  {item.icon}
                  {item.active && (
                    <span className="absolute -bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-[var(--sw-accent,#C8E6D5)]" />
                  )}
                </motion.button>
              );

              return (
                <Tooltip.Root key={item.key}>
                  <Tooltip.Trigger asChild>{inner}</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="top"
                      sideOffset={10}
                      className="glass-panel-elevated z-50 hidden items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white shadow-xl md:flex"
                    >
                      <span>{item.label}</span>
                      {item.shortcut && (
                        <kbd className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] text-white/70">
                          {item.shortcut}
                        </kbd>
                      )}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}
        </div>
      </nav>
    </Tooltip.Provider>
  );
}
