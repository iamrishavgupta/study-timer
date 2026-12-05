"use client";

import { useEffect } from "react";
import { useStudyStore } from "@/stores/useStudyStore";
import { ACCENT_PRESETS, getWallpaper } from "@/lib/wallpapers";

export function ThemeEffects() {
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const setWallpaper = useStudyStore((s) => s.setWallpaper);

  // Day/Night automatic wallpaper switching (only when user explicitly enables it)
  useEffect(() => {
    if (!preferences.autoDayNightWallpaper) return undefined;
    const applyTimeBasedWallpaper = () => {
      const hour = new Date().getHours();
      const isNightHours = hour >= 19 || hour < 6;
      const targetId = isNightHours ? preferences.nightWallpaperId : preferences.dayWallpaperId;
      if (targetId && targetId !== preferences.wallpaperId) {
        setWallpaper(targetId);
      }
    };
    applyTimeBasedWallpaper();
    const timer = window.setInterval(applyTimeBasedWallpaper, 60000 * 5);
    return () => window.clearInterval(timer);
  }, [
    preferences.autoDayNightWallpaper,
    preferences.dayWallpaperId,
    preferences.nightWallpaperId,
    preferences.wallpaperId,
    setWallpaper,
  ]);

  // Apply adaptive accent colors, theme mode, font preference, glass, and performance flags
  useEffect(() => {
    const root = document.documentElement;
    const wallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);

    const resolveThemeClass = () => {
      if (preferences.theme === "system") {
        return window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
      }
      return preferences.theme;
    };

    const applyClasses = () => {
      const resolved = resolveThemeClass();
      root.classList.remove("light", "dark", "atmospheric");
      if (resolved === "light") {
        root.classList.add("light");
      } else if (resolved === "dark") {
        root.classList.add("dark");
      } else {
        root.classList.add("dark", "atmospheric");
      }

      const accentKey = preferences.adaptiveAccent
        ? wallpaper.accentToken
        : preferences.manualAccent;
      const preset = ACCENT_PRESETS[accentKey] ?? ACCENT_PRESETS.sage;

      if (resolved === "light") {
        root.style.setProperty("--sw-accent", "#1F5E4B");
        root.style.setProperty("--sw-accent-secondary", "#9E6A38");
        root.style.setProperty("--sw-accent-ring", "rgba(31, 94, 75, 0.35)");
        root.style.setProperty("--sw-accent-tint", "rgba(31, 94, 75, 0.12)");
      } else {
        root.style.setProperty(
          "--sw-accent",
          preferences.adaptiveAccent ? wallpaper.accentHex : preset.primary
        );
        root.style.setProperty(
          "--sw-accent-secondary",
          preferences.adaptiveAccent ? wallpaper.secondaryHex : preset.secondary
        );
        root.style.setProperty("--sw-accent-ring", preset.ring);
        root.style.setProperty("--sw-accent-tint", preset.tint);
      }
    };

    applyClasses();
    root.dataset.font = preferences.fontPreference;
    root.dataset.glass = preferences.glassTransparency;
    root.dataset.lowPerf = String(
      preferences.lowPerformanceMode ||
        preferences.disableAdvancedGlass ||
        preferences.batteryFriendlyMode
    );

    const systemPrefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reduced =
      preferences.reducedMotion === "reduce" ||
      preferences.lowPerformanceMode ||
      (preferences.reducedMotion === "system" && systemPrefersReduced);
    root.dataset.reducedMotion = String(reduced);

    if (preferences.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", applyClasses);
      return () => mq.removeEventListener("change", applyClasses);
    }
    return undefined;
  }, [preferences, customWallpapers]);

  return null;
}
