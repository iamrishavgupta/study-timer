"use client";

import * as React from "react";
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
  className,
  ariaLabel = "Options",
  compact = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        "glass-pill inline-flex max-w-full overflow-hidden rounded-full p-1",
        className
      )}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex w-full items-center gap-1 overflow-x-auto touch-pan-x overscroll-x-contain rounded-full [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={(e) => {
                onChange(option.value);
                e.currentTarget.scrollIntoView({
                  behavior: "smooth",
                  inline: "nearest",
                  block: "nearest",
                });
              }}
              className={cn(
                "relative inline-flex shrink-0 touch-pan-x select-none cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]/60",
                compact ? "min-h-8 px-3 text-xs" : "min-h-9 px-3.5 text-xs sm:px-4 sm:text-[13px]",
                active
                  ? "bg-[var(--sw-accent,#C8E6D5)] font-semibold text-[#090C0F] shadow-sm"
                  : "text-white/75 hover:text-white"
              )}
            >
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
      </div>
    </div>
  );
}
