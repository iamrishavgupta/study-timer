"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Command as CommandIcon,
  GraduationCap,
  History,
  Image as ImageIcon,
  ListTodo,
  LogIn,
  LogOut,
  Settings,
  Sparkles,
} from "lucide-react";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { WORKSPACE_ROUTES, type NavRoute } from "./navConfig";
import { SyncIndicator } from "./SyncIndicator";
import { useUiStore } from "@/stores/useUiStore";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAuth } from "@/features/authentication/AuthProvider";
import { cn } from "@/lib/utils";

export function RouteIcon({
  name,
  className,
}: {
  name: NavRoute["iconName"];
  className?: string;
}) {
  switch (name) {
    case "Sparkles":
      return <Sparkles className={className} />;
    case "ListTodo":
      return <ListTodo className={className} />;
    case "Calendar":
      return <Calendar className={className} />;
    case "BookOpen":
      return <BookOpen className={className} />;
    case "BarChart3":
      return <BarChart3 className={className} />;
    case "History":
      return <History className={className} />;
    case "GraduationCap":
      return <GraduationCap className={className} />;
    case "Image":
      return <ImageIcon className={className} />;
    case "Settings":
      return <Settings className={className} />;
  }
}

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);

  const isGuest = useStudyStore((s) => s.isGuest);
  const userEmail = useStudyStore((s) => s.userEmail);
  const isRunning = useStudyStore((s) => s.isRunning);
  const persistTimerNow = useStudyStore((s) => s.persistTimerNow);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const { logout } = useAuth();

  const handleSignOut = async () => {
    if (isRunning) {
      pauseTimer();
      await persistTimerNow({ isRunning: false });
    }
    await logout();
    router.push("/login");
  };

  return (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "glass-panel sticky top-4 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col rounded-2xl p-3 transition-[width] duration-200 md:flex",
        collapsed ? "w-[4.5rem]" : "w-[4.5rem] lg:w-64"
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex items-center gap-2 px-1 pb-3",
          collapsed ? "justify-center" : "justify-center lg:justify-between"
        )}
      >
        <Link
          href="/"
          className="flex min-w-0 items-center rounded-xl p-1 outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
        >
          <StudyWatchLogo variant="sidebar" collapsed={collapsed} labelClassName="hidden lg:block" />
        </Link>

        <button
          type="button"
          onClick={toggleCollapsed}
          className="hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)] lg:inline-flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </button>
      </div>

      {/* Command trigger */}
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        className={cn(
          "mb-3 flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]",
          collapsed ? "justify-center px-0" : "justify-center px-0 lg:justify-start lg:px-2.5"
        )}
        title="Command Palette (Ctrl/Cmd + K)"
      >
        <CommandIcon className="size-3.5 shrink-0" />
        {!collapsed && (
          <>
            <span className="hidden flex-1 text-left lg:inline">Search commands…</span>
            <kbd className="hidden rounded border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] lg:inline">
              ⌘K
            </kbd>
          </>
        )}
      </button>

      {/* Main routes */}
      <nav className="flex-1 space-y-1 overflow-y-auto pr-0.5">
        {WORKSPACE_ROUTES.map((route) => {
          const active =
            route.href === "/"
              ? pathname === "/"
              : pathname === route.href || pathname.startsWith(`${route.href}/`);
          return (
            <Link
              key={route.href}
              href={route.href}
              title={route.label}
              aria-label={route.label}
              className={cn(
                "relative isolate flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]",
                collapsed ? "justify-center px-0" : "justify-center px-0 lg:justify-start lg:px-3",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-xl border border-[var(--sw-accent,#C8E6D5)]/25 bg-[var(--sw-accent-tint,rgba(200,230,213,0.12))]"
                />
              )}
              <RouteIcon
                name={route.iconName}
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-[var(--sw-accent,#C8E6D5)]" : "text-muted-foreground"
                )}
              />
              {!collapsed && <span className="hidden truncate lg:inline">{route.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Bottom account & sync */}
      <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
        {!collapsed && (
          <>
            <div className="hidden lg:block">
              <SyncIndicator />
            </div>
            <div className="flex justify-center lg:hidden">
              <SyncIndicator compact />
            </div>
          </>
        )}
        {collapsed && (
          <div className="flex justify-center">
            <SyncIndicator compact />
          </div>
        )}

        {isGuest ? (
          <Link
            href="/login"
            className={cn(
              "flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.09]",
              collapsed ? "justify-center px-0" : "justify-center px-0 lg:justify-start lg:px-3"
            )}
            title="Sign in to sync across devices"
          >
            <LogIn className="size-4 shrink-0 text-[var(--sw-accent,#C8E6D5)]" />
            {!collapsed && <span className="hidden lg:inline">Sign in to sync</span>}
          </Link>
        ) : (
          <div
            className={cn(
              "flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2",
              collapsed ? "justify-center" : "justify-center lg:justify-start"
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--sw-accent-tint,rgba(200,230,213,0.15))] text-xs font-semibold uppercase text-[var(--sw-accent,#C8E6D5)]">
              {userEmail?.[0] ?? "S"}
            </div>
            {!collapsed && (
              <>
                <div className="hidden min-w-0 flex-1 lg:block">
                  <p className="truncate text-xs font-medium text-foreground" title={userEmail || ""}>
                    {userEmail || "Account"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground lg:inline-flex"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="size-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
