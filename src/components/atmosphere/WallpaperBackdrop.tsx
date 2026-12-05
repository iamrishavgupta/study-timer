"use client";

import * as React from "react";
import gsap from "gsap";
import { useStudyStore } from "@/stores/useStudyStore";
import { getWallpaper } from "@/lib/wallpapers";
import type { DynamicEnvironmentEffect } from "@/types/study";

const RAIN_DROPS = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 3.7 + (i % 5) * 1.9) % 100}%`,
  duration: `${0.75 + (i % 4) * 0.18}s`,
  delay: `-${(i * 0.27) % 1.4}s`,
  height: `${18 + (i % 3) * 10}px`,
}));

const SNOW_FLAKES = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 4.3 + (i % 3) * 2.1) % 100}%`,
  duration: `${6 + (i % 5) * 1.8}s`,
  delay: `-${(i * 1.3) % 8}s`,
  size: `${3 + (i % 3) * 1.5}px`,
}));

const DUST_MOTES = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 5.7 + 4) % 96}%`,
  top: `${(i * 7.3 + 8) % 88}%`,
  duration: `${6 + (i % 4) * 2.2}s`,
  delay: `-${(i * 1.7) % 6}s`,
  size: `${2 + (i % 2) * 1.5}px`,
}));

export function WallpaperBackdrop() {
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const wallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);

  const [isVisibleTab, setIsVisibleTab] = React.useState(true);
  const [previousSrc, setPreviousSrc] = React.useState<string | null>(null);
  const lastSettledSrcRef = React.useRef<string>(wallpaper.src);
  const activeImgRef = React.useRef<HTMLImageElement>(null);

  React.useEffect(() => {
    const onVis = () => setIsVisibleTab(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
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

  const animationsAllowed =
    isVisibleTab &&
    !preferences.lowPerformanceMode &&
    !preferences.disableAnimatedWallpapers &&
    !preferences.batteryFriendlyMode &&
    preferences.reducedMotion !== "reduce";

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
      {animationsAllowed && activeEffect === "rain" && (
        <div className="absolute inset-0 overflow-hidden opacity-45">
          {RAIN_DROPS.map((drop, i) => (
            <span
              key={i}
              className="sw-rain-streak absolute top-0 w-px bg-gradient-to-b from-transparent via-white/45 to-white/10"
              style={{
                left: drop.left,
                height: drop.height,
                animationDuration: drop.duration,
                animationDelay: drop.delay,
              }}
            />
          ))}
        </div>
      )}

      {animationsAllowed && activeEffect === "snow" && (
        <div className="absolute inset-0 overflow-hidden opacity-60">
          {SNOW_FLAKES.map((flake, i) => (
            <span
              key={i}
              className="sw-snow-flake absolute top-0 rounded-full bg-white/75"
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

      {animationsAllowed && activeEffect === "dust" && (
        <div className="absolute inset-0 overflow-hidden">
          {DUST_MOTES.map((mote, i) => (
            <span
              key={i}
              className="sw-dust-mote absolute rounded-full bg-[#E7C5A4]/70"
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

      {animationsAllowed && activeEffect === "clouds" && (
        <div className="sw-cloud-band absolute inset-y-0 -left-1/4 w-[150%] opacity-20">
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_30%_30%,rgba(255,255,255,0.22),transparent_55%),radial-gradient(ellipse_at_70%_55%,rgba(255,255,255,0.14),transparent_50%)]" />
        </div>
      )}

      {animationsAllowed && activeEffect === "firelight" && (
        <div
          className="sw-fire-glow absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 68% 72%, rgba(231, 167, 104, 0.22), transparent 54%)",
          }}
        />
      )}
    </div>
  );
}
