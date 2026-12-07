"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Command as CommandIcon,
  GraduationCap,
  History,
  Image as ImageIcon,
  ListTodo,
  LogIn,
  LogOut,
  Settings,
  Timer,
  UserRound,
} from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { SyncIndicator } from "./SyncIndicator";
import { useUiStore } from "@/stores/useUiStore";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAuth } from "@/features/authentication/AuthProvider";
import { cn } from "@/lib/utils";

export function FloatingTopNav({ hidden = false }: { hidden?: boolean }) {
  const router = useRouter();
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const isGuest = useStudyStore((s) => s.isGuest);
  const userEmail = useStudyStore((s) => s.userEmail);
  const isRunning = useStudyStore((s) => s.isRunning);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const persistTimerNow = useStudyStore((s) => s.persistTimerNow);
  const { logout } = useAuth();

  const handleLogout = async () => {
    if (isRunning) {
      pauseTimer();
      await persistTimerNow({ isRunning: false });
    }
    await logout();
    router.push("/login");
  };

  return (
    <header
      className={cn(
        "relative z-30 flex items-center justify-between gap-3 transition-opacity duration-500",
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      )}
    >
      {/* Brand mark */}
      <Link
        href="/"
        className="flex shrink-0 items-center py-1 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
      >
        <StudyWatchLogo variant="pill" />
      </Link>

      {/* Compact Tablet (icons) & Desktop (icon + label) Workspace Pills */}
      <nav
        aria-label="Primary workspace navigation"
        className="glass-pill hidden max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] md:flex"
      >
        {[
          { href: "/planner", label: "Planner", icon: ListTodo },
          { href: "/calendar", label: "Calendar", icon: Calendar },
          { href: "/subjects", label: "Subjects", icon: BookOpen },
          { href: "/insights", label: "Insights", icon: BarChart3 },
          { href: "/atmosphere", label: "Atmosphere", icon: ImageIcon },
          { href: "/exams", label: "Exams", icon: GraduationCap },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white lg:px-3"
            >
              <Icon className="size-3.5" />
              <span className="hidden lg:inline">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Right controls */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden sm:block">
          <SyncIndicator compact />
        </div>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="glass-pill inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-2.5 text-xs font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white lg:px-3"
          title="Command Palette (Ctrl/Cmd + K)"
          aria-label="Open command palette"
        >
          <CommandIcon className="size-3.5" />
          <span className="hidden lg:inline">Command</span>
          <kbd className="hidden rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/65 lg:inline">
            ⌘K
          </kbd>
        </button>

        {/* Account menu */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="glass-pill inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-xs font-semibold text-white transition-colors hover:border-white/25"
              aria-label="Account and workspace menu"
            >
              {isGuest ? (
                <UserRound className="size-4 text-white/80" />
              ) : (
                <span className="uppercase text-[var(--sw-accent,#C8E6D5)]">
                  {userEmail?.[0] ?? "U"}
                </span>
              )}
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="glass-panel-elevated z-50 w-56 max-w-[calc(100vw-1.5rem)] rounded-2xl p-2 text-sm text-foreground shadow-2xl"
            >
              <div className="mb-1.5 rounded-xl bg-white/[0.04] px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  {isGuest ? "Guest session" : "Signed in as"}
                </p>
                <p className="truncate text-xs font-semibold text-foreground">
                  {isGuest ? "Saved locally on device" : userEmail || "Account"}
                </p>
              </div>
              <DropdownMenu.Item asChild>
                <Link
                  href="/sessions"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-white/[0.08]"
                >
                  <History className="size-3.5 text-muted-foreground" />
                  Session History
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Link
                  href="/settings"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-white/[0.08]"
                >
                  <Settings className="size-3.5 text-muted-foreground" />
                  Settings
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Link
                  href="/welcome"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-white/[0.08]"
                >
                  <Timer className="size-3.5 text-muted-foreground" />
                  Product Overview
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1.5 h-px bg-white/10" />
              {isGuest ? (
                <DropdownMenu.Item asChild>
                  <Link
                    href="/login"
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--sw-accent,#C8E6D5)] outline-none hover:bg-white/[0.08]"
                  >
                    <LogIn className="size-3.5" />
                    Sign in / Create account
                  </Link>
                </DropdownMenu.Item>
              ) : (
                <DropdownMenu.Item
                  onSelect={handleLogout}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-destructive outline-none hover:bg-destructive/15"
                >
                  <LogOut className="size-3.5" />
                  Sign out
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
