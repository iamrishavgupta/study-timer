"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  MoreHorizontal,
  Settings,
  Sparkles,
} from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { SyncIndicator } from "./SyncIndicator";
import { useUiStore } from "@/stores/useUiStore";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAuth } from "@/features/authentication/AuthProvider";
import { cn } from "@/lib/utils";

const PRIMARY_ITEMS = [
  { href: "/", label: "Focus", icon: Sparkles },
  { href: "/planner", label: "Planner", icon: ListTodo },
  { href: "/insights", label: "Insights", icon: BarChart3 },
  { href: "/atmosphere", label: "Studio", icon: ImageIcon },
];

const MORE_ITEMS = [
  { href: "/calendar", label: "Study Calendar", icon: Calendar },
  { href: "/subjects", label: "Subjects", icon: BookOpen },
  { href: "/sessions", label: "Session History", icon: History },
  { href: "/exams", label: "Exam Prep", icon: GraduationCap },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function MobileBottomNav({ hidden = false }: { hidden?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);

  const isGuest = useStudyStore((s) => s.isGuest);
  const userEmail = useStudyStore((s) => s.userEmail);
  const isRunning = useStudyStore((s) => s.isRunning);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const persistTimerNow = useStudyStore((s) => s.persistTimerNow);
  const { logout } = useAuth();

  const handleLogout = async () => {
    setMoreOpen(false);
    if (isRunning) {
      pauseTimer();
      await persistTimerNow({ isRunning: false });
    }
    await logout();
    router.push("/login");
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 transition-opacity duration-500 md:hidden",
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      )}
    >
      <div className="glass-panel-elevated mx-auto grid max-w-md grid-cols-5 items-center rounded-2xl px-1.5 py-1.5 shadow-2xl">
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-medium transition-colors",
                active
                  ? "bg-[var(--sw-accent-tint,rgba(200,230,213,0.14))] text-[var(--sw-accent,#C8E6D5)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              aria-label="More navigation and account options"
            >
              <MoreHorizontal className="size-4" />
              <span>More</span>
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            title="Study Watch Workspace"
            description="Navigate sections, run commands, or manage your account"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StudyWatchLogo variant="mark" markClassName="size-8" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">
                      {isGuest ? "Guest workspace" : "Account"}
                    </p>
                    <p className="truncate text-xs font-semibold">
                      {isGuest ? "Local device storage" : userEmail || "Signed in"}
                    </p>
                  </div>
                </div>
                <SyncIndicator />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex min-h-12 items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors",
                        active
                          ? "border-[var(--sw-accent,#C8E6D5)]/40 bg-[var(--sw-accent-tint,rgba(200,230,213,0.12))] text-[var(--sw-accent,#C8E6D5)]"
                          : "border-white/10 bg-white/[0.03] text-foreground hover:bg-white/[0.07]"
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setCommandPaletteOpen(true);
                  }}
                  className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-foreground hover:bg-white/[0.07]"
                >
                  <CommandIcon className="size-4 shrink-0" />
                  <span>Command Bar</span>
                </button>
              </div>

              <div className="pt-1">
                {isGuest ? (
                  <Link
                    href="/login"
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent,#C8E6D5)] text-xs font-semibold text-[#090C0F]"
                  >
                    <LogIn className="size-4" />
                    Sign in to sync across devices
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 text-xs font-semibold text-destructive"
                  >
                    <LogOut className="size-4" />
                    Sign out
                  </button>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
