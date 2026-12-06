import { cn } from "@/lib/utils";

interface StudyWatchLogoProps {
  variant?: "mark" | "pill" | "sidebar" | "full";
  collapsed?: boolean;
  showTagline?: boolean;
  className?: string;
  markClassName?: string;
  labelClassName?: string;
}

/**
 * Renders the Study Watch emblem and wordmark consistently across dark
 * Atmospheric Glass navigation, authentication, and onboarding surfaces.
 */
export function StudyWatchLogo({
  variant = "pill",
  collapsed = false,
  showTagline = true,
  className,
  markClassName,
  labelClassName,
}: StudyWatchLogoProps) {
  if (variant === "full") {
    return (
      <img
        src="/logo-full-dark.png"
        alt="Study Watch — Find your focus."
        className={cn("h-20 w-auto select-none object-contain", className)}
      />
    );
  }

  if (variant === "mark") {
    return (
      <img
        src="/logo-mark.png"
        alt="Study Watch"
        className={cn("size-8 shrink-0 select-none object-contain", markClassName)}
      />
    );
  }

  if (variant === "sidebar") {
    return (
      <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
        <img
          src="/logo-mark.png"
          alt="Study Watch"
          className={cn("size-9 shrink-0 select-none object-contain", markClassName)}
        />
        {!collapsed && (
          <div className={cn("min-w-0", labelClassName)}>
            <p className="truncate text-sm font-semibold tracking-tight text-foreground">
              Study <span className="text-[#9FC4A2]">Watch</span>
            </p>
            {showTagline && (
              <p className="truncate text-[11px] text-muted-foreground">Find your focus.</p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/logo-mark.png"
        alt=""
        aria-hidden="true"
        className={cn("size-7 shrink-0 select-none object-contain", markClassName)}
      />
      <div className="flex items-baseline gap-1.5">
        <span className="text-sm font-semibold tracking-tight text-white">
          Study <span className="text-[#9FC4A2]">Watch</span>
        </span>
        {showTagline && (
          <span className="hidden text-[11px] text-white/60 sm:inline">Find your focus.</span>
        )}
      </div>
    </div>
  );
}
