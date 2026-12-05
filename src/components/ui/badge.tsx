import * as React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "accent" | "subtle" | "warning" | "danger";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps["variant"]>, string> = {
    default: "border-border bg-white/[0.06] text-foreground/85",
    accent:
      "border-[var(--sw-accent,#C8E6D5)]/35 bg-[var(--sw-accent-tint,rgba(200,230,213,0.12))] text-[var(--sw-accent,#C8E6D5)]",
    subtle: "border-transparent bg-white/[0.05] text-muted-foreground",
    warning: "border-[#E7C5A4]/35 bg-[#E7C5A4]/12 text-[#E7C5A4]",
    danger: "border-destructive/35 bg-destructive/15 text-destructive",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
