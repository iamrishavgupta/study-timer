import React, { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "study-stopwatch-theme";

const ThemeContext = createContext({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

function systemPrefersDark() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

// Turn a chosen theme ("light" | "dark" | "system") into the concrete one to apply.
function resolve(theme) {
  return theme === "system" ? (systemPrefersDark() ? "dark" : "light") : theme;
}

function applyTheme(resolved) {
  const root = window.document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = STORAGE_KEY,
}) {
  const [theme, setThemeState] = useState(() => {
    if (typeof window === "undefined") return defaultTheme;
    return localStorage.getItem(storageKey) || defaultTheme;
  });
  const [resolvedTheme, setResolvedTheme] = useState(() => resolve(theme));

  // Apply the theme to <html> whenever the choice changes.
  useEffect(() => {
    const r = resolve(theme);
    setResolvedTheme(r);
    applyTheme(r);
  }, [theme]);

  // Cycle the background photo daily: /bg/1.jpg … /bg/7.jpg, repeating weekly.
  useEffect(() => {
    const applyDailyBackground = () => {
      const d = new Date();
      const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const dayEpoch = Math.floor(startOfDay.getTime() / 86400000);
      const img = (((dayEpoch % 7) + 7) % 7) + 1; // 1..7
      document.documentElement.style.setProperty('--bg-image', `url('/bg/${img}.jpg')`);
    };
    applyDailyBackground();
    // Re-check periodically so it swaps at midnight without a reload.
    const id = setInterval(applyDailyBackground, 60000);
    return () => clearInterval(id);
  }, []);

  // Follow the OS setting live while the user is in "system" mode.
  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      const r = systemPrefersDark() ? "dark" : "light";
      setResolvedTheme(r);
      applyTheme(r);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme]);

  const setTheme = (next) => {
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // ignore storage errors (private mode, etc.)
    }
    setThemeState(next);
  };

  // Flip directly between light and dark based on what's currently showing.
  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const value = { theme, resolvedTheme, setTheme, toggleTheme };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
