"use client";

import * as React from "react";
import gsap from "gsap";
import { useStudyStore } from "@/stores/useStudyStore";
import { getWallpaper } from "@/lib/wallpapers";
import { AmbientEffectLayer, resolveShouldAnimateAmbient } from "./AmbientEffectLayer";
import type { DynamicEnvironmentEffect } from "@/types/study";

export function WallpaperBackdrop() {
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const wallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);

  const [isVisibleTab, setIsVisibleTab] = React.useState(true);
  const [systemReduced, setSystemReduced] = React.useState(false);
  const [previousSrc, setPreviousSrc] = React.useState<string | null>(null);
  const lastSettledSrcRef = React.useRef<string>(wallpaper.src);
  const activeImgRef = React.useRef<HTMLImageElement>(null);

  React.useEffect(() => {
    const onVis = () => setIsVisibleTab(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateReduced = () => setSystemReduced(mq.matches);
    updateReduced();
    mq.addEventListener("change", updateReduced);

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", updateReduced);
    };
  }, []);

  // GSAP crossfade sequence on wallpaper transitions
  React.useEffect(() => {
    const img = activeImgRef.current;
    const prev = lastSettledSrcRef.current;
    if (!img || wallpaper.src === prev) return undefined;

    const reduced =
      preferences.reducedMotion === "reduce" ||
      preferences.lowPerformanceMode ||
      preferences.batteryFriendlyMode;

    if (reduced) {
      lastSettledSrcRef.current = wallpaper.src;
      return undefined;
    }

    const frame = requestAnimationFrame(() => setPreviousSrc(prev));
    const tween = gsap.fromTo(
      img,
      { opacity: 0, scale: 1.03 },
      {
        opacity: 1,
        scale: 1,
        duration: 0.75,
        ease: "power2.out",
        onComplete: () => {
          lastSettledSrcRef.current = wallpaper.src;
          setPreviousSrc(null);
        },
      }
    );
    return () => {
      cancelAnimationFrame(frame);
      tween.kill();
    };
  }, [
    wallpaper.src,
    preferences.reducedMotion,
    preferences.lowPerformanceMode,
    preferences.batteryFriendlyMode,
  ]);

  const activeEffect: DynamicEnvironmentEffect =
    preferences.dynamicEffect !== "none"
      ? preferences.dynamicEffect
      : wallpaper.defaultEffect;

  const animationsAllowed = resolveShouldAnimateAmbient(
    preferences,
    isVisibleTab,
    systemReduced
  );

  const imageFilter = `brightness(${preferences.wallpaperBrightness}%) blur(${preferences.wallpaperBlur}px)`;

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#090C0F]" aria-hidden="true">
      {previousSrc && (
        <img
          src={previousSrc}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ filter: imageFilter }}
        />
      )}
      <img
        ref={activeImgRef}
        src={wallpaper.src}
        alt=""
        className="absolute inset-0 h-full w-full object-cover will-change-transform"
        style={{ filter: imageFilter }}
      />

      {/* Controlled darkening overlay + vignette for guaranteed WCAG AA readability */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{ backgroundColor: `rgba(9, 12, 15, ${preferences.overlayOpacity / 100})` }}
      />
      <div className="focus-vignette absolute inset-0" />

      {/* Optional dynamic environmental layers */}
      <AmbientEffectLayer effect={activeEffect} animated={animationsAllowed} />
    </div>
  );
}
