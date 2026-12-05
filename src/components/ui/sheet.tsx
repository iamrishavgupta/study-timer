"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  className,
  children,
  side = "bottom",
  title,
  description,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  side?: "bottom" | "right" | "left";
  title?: string;
  description?: string;
}) {
  const positionClasses =
    side === "bottom"
      ? "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))] data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom"
      : side === "left"
        ? "inset-y-0 left-0 h-dvh w-[min(24rem,92vw)] rounded-r-2xl data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
        : "inset-y-0 right-0 h-dvh w-[min(26rem,92vw)] rounded-l-2xl data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right";

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        className={cn(
          "glass-panel-elevated fixed z-50 flex flex-col overflow-y-auto p-5 text-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out",
          positionClasses,
          className
        )}
        {...props}
      >
        {side === "bottom" && (
          <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-white/25" aria-hidden="true" />
        )}
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && (
              <DialogPrimitive.Title className="text-base font-semibold tracking-tight">
                {title}
              </DialogPrimitive.Title>
            )}
            {description && (
              <DialogPrimitive.Description className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
            aria-label="Close panel"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
