import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "glossy-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold transition-all duration-200 ease-out disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-ring/60 focus-visible:ring-[3px] cursor-pointer hover:-translate-y-0.5 active:translate-y-px active:scale-[0.98]",
  {
    variants: {
      variant: {
        default: "glossy-button--primary",
        destructive: "glossy-button--destructive focus-visible:ring-destructive/40",
        outline: "glossy-button--outline",
        secondary: "glossy-button--secondary",
        success: "glossy-button--success",
        ghost: "glossy-button--ghost",
        link: "glossy-button--link text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11 rounded-full px-5 py-2 has-[>svg]:px-4",
        sm: "min-h-11 rounded-full gap-1.5 px-4 has-[>svg]:px-3",
        lg: "min-h-12 rounded-full px-7 text-base has-[>svg]:px-5",
        icon: "size-11 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      ref={ref}
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
});

export { Button, buttonVariants };
