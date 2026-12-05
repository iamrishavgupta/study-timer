"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-white/15 bg-white/10 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]/60 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[var(--sw-accent,#C8E6D5)]/50 data-[state=checked]:bg-[var(--sw-accent-tint,rgba(200,230,213,0.2))]",
      className
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        "pointer-events-none block size-4 translate-x-1 rounded-full bg-white/80 shadow-sm transition-transform data-[state=checked]:translate-x-5.5 data-[state=checked]:bg-[var(--sw-accent,#C8E6D5)]"
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = "Switch";

export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center py-2",
      className
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/12">
      <SliderPrimitive.Range className="absolute h-full bg-[var(--sw-accent,#C8E6D5)]" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block size-4 rounded-full border border-black/30 bg-[var(--sw-accent,#C8E6D5)] shadow transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]" />
  </SliderPrimitive.Root>
));
Slider.displayName = "Slider";
