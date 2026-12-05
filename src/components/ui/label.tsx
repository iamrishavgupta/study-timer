import * as React from "react";
import { cn } from "@/lib/utils";

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    data-slot="label"
    className={cn(
      "inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground select-none",
      className
    )}
    {...props}
  />
));
Label.displayName = "Label";
