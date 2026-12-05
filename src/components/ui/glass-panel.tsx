import * as React from "react";
import { cn } from "@/lib/utils";

interface GlassPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
}

export const GlassPanel = React.forwardRef<HTMLDivElement, GlassPanelProps>(
  ({ className, elevated = false, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        elevated ? "glass-panel-elevated" : "glass-panel",
        "rounded-2xl",
        className
      )}
      {...props}
    />
  )
);
GlassPanel.displayName = "GlassPanel";
