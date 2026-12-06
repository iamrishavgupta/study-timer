"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  layoutId: string;
  className?: string;
  ariaLabel?: string;
  compact?: boolean;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  layoutId,
  className,
  ariaLabel = "Options",
  compact = false,
}: SegmentedControlProps<T>) {
  return (
    <motion.div
      layoutScroll
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "glass-pill inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative isolate inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]/60",
              compact ? "min-h-8 px-3 text-xs" : "min-h-9 px-3.5 text-xs sm:px-4 sm:text-[13px]",
              active ? "text-[#090C0F] font-semibold" : "text-white/70 hover:text-white"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 -z-10 rounded-full bg-[var(--sw-accent,#C8E6D5)] shadow-sm"
              />
            )}
            {option.icon}
            <span className="whitespace-nowrap">{option.label}</span>
            {option.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px]",
                  active ? "bg-black/15 text-[#090C0F]" : "bg-white/10 text-white/75"
                )}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </motion.div>
  );
}
