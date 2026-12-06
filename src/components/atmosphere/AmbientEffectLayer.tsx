"use client";

import * as React from "react";
import type { DynamicEnvironmentEffect, UserPreferences } from "@/types/study";

const RAIN_DROPS = Array.from({ length: 44 }, (_, i) => ({
  left: `${(i * 2.3 + (i % 5) * 1.1) % 100}%`,
  duration: `${0.7 + (i % 5) * 0.16}s`,
  delay: `-${(i * 0.23) % 1.4}s`,
  height: `${24 + (i % 4) * 12}px`,
  opacity: 0.42 + (i % 3) * 0.16,
}));

const SNOW_FLAKES = Array.from({ length: 32 }, (_, i) => ({
  left: `${(i * 3.2 + (i % 3) * 1.7) % 100}%`,
  duration: `${5.5 + (i % 5) * 1.6}s`,
  delay: `-${(i * 1.1) % 7}s`,
  size: `${3.5 + (i % 3) * 1.5}px`,
}));

const DUST_MOTES = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 3.7 + 3) % 95}%`,
  top: `${(i * 6.9 + 6) % 90}%`,
  duration: `${5.5 + (i % 4) * 2}s`,
  delay: `-${(i * 1.4) % 6}s`,
  size: `${2.5 + (i % 3) * 1.2}px`,
}));

export function resolveShouldAnimateAmbient(
  preferences: Pick<
    UserPreferences,
    | "dynamicEffect"
    | "lowPerformanceMode"
    | "disableAnimatedWallpapers"
    | "batteryFriendlyMode"
    | "reducedMotion"
  >,
  isVisibleTab = true,
  systemPrefersReduced = false
): boolean {
  if (
    !isVisibleTab ||
    preferences.lowPerformanceMode ||
    preferences.disableAnimatedWallpapers ||
    preferences.batteryFriendlyMode ||
    preferences.reducedMotion === "reduce"
  ) {
    return false;
  }

  // Respect OS reduced motion for automatic scene defaults, while allowing explicit user choices.
  if (
    preferences.dynamicEffect === "none" &&
    preferences.reducedMotion === "system" &&
    systemPrefersReduced
  ) {
    return false;
  }

  return true;
}

export function AmbientEffectLayer({
  effect,
  animated,
  className = "absolute inset-0 overflow-hidden pointer-events-none",
}: {
  effect: DynamicEnvironmentEffect;
  animated: boolean;
  className?: string;
}) {
  if (!animated || effect === "none") return null;

  return (
    <div className={className} aria-hidden="true">
      {effect === "rain" && (
        <div className="sw-ambient-item absolute inset-0 overflow-hidden opacity-75">
          {RAIN_DROPS.map((drop, i) => (
            <span
              key={i}
              className="sw-ambient-item sw-rain-streak absolute top-0 w-[1.5px] rounded-full bg-gradient-to-b from-transparent via-white/70 to-[#C8E6D5]/25"
              style={{
                left: drop.left,
                height: drop.height,
                opacity: drop.opacity,
                animationDuration: drop.duration,
                animationDelay: drop.delay,
              }}
            />
          ))}
        </div>
      )}

      {effect === "snow" && (
        <div className="sw-ambient-item absolute inset-0 overflow-hidden opacity-80">
          {SNOW_FLAKES.map((flake, i) => (
            <span
              key={i}
              className="sw-ambient-item sw-snow-flake absolute top-0 rounded-full bg-white/85 shadow-[0_0_6px_rgba(255,255,255,0.45)]"
              style={{
                left: flake.left,
                width: flake.size,
                height: flake.size,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
              }}
            />
          ))}
        </div>
      )}

      {effect === "dust" && (
        <div className="sw-ambient-item absolute inset-0 overflow-hidden">
          {DUST_MOTES.map((mote, i) => (
            <span
              key={i}
              className="sw-ambient-item sw-dust-mote absolute rounded-full bg-[#E7C5A4]/85 shadow-[0_0_8px_rgba(231,197,164,0.45)]"
              style={{
                left: mote.left,
                top: mote.top,
                width: mote.size,
                height: mote.size,
                animationDuration: mote.duration,
                animationDelay: mote.delay,
              }}
            />
          ))}
        </div>
      )}

      {effect === "clouds" && (
        <div className="sw-ambient-item sw-cloud-band absolute inset-y-0 -left-1/4 w-[150%] opacity-40">
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_28%_30%,rgba(255,255,255,0.28),transparent_58%),radial-gradient(ellipse_at_72%_55%,rgba(200,230,213,0.18),transparent_54%)]" />
        </div>
      )}

      {effect === "firelight" && (
        <div
          className="sw-ambient-item sw-fire-glow absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 68% 72%, rgba(235, 168, 98, 0.4), transparent 58%)",
          }}
        />
      )}
    </div>
  );
}
