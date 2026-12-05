import type { AccentPresetKey, Wallpaper, WallpaperCategory } from "@/types/study";

const WALLPAPER_STORAGE_PREFIX = "study-focus-wallpaper:";
const RECENT_WALLPAPERS_PREFIX = "study-watch:recent-wallpapers:";
const FAVORITE_WALLPAPERS_PREFIX = "study-watch:favorite-wallpapers:";
const CUSTOM_WALLPAPERS_PREFIX = "study-watch:custom-wallpapers:";

export const ACCENT_PRESETS: Record<
  AccentPresetKey,
  { label: string; primary: string; secondary: string; ring: string; tint: string }
> = {
  sage: {
    label: "Sage Mint",
    primary: "#C8E6D5",
    secondary: "#94C9AE",
    ring: "rgba(200, 230, 213, 0.45)",
    tint: "rgba(200, 230, 213, 0.12)",
  },
  sand: {
    label: "Warm Sand",
    primary: "#E7C5A4",
    secondary: "#D5A77B",
    ring: "rgba(231, 197, 164, 0.45)",
    tint: "rgba(231, 197, 164, 0.12)",
  },
  lavender: {
    label: "Soft Lavender",
    primary: "#B8ADE3",
    secondary: "#9A8CD6",
    ring: "rgba(184, 173, 227, 0.45)",
    tint: "rgba(184, 173, 227, 0.12)",
  },
  slate: {
    label: "Slate Blue",
    primary: "#A5C4D4",
    secondary: "#7FA9C2",
    ring: "rgba(165, 196, 212, 0.45)",
    tint: "rgba(165, 196, 212, 0.12)",
  },
  amber: {
    label: "Cozy Amber",
    primary: "#E8BC82",
    secondary: "#CF9853",
    ring: "rgba(232, 188, 130, 0.45)",
    tint: "rgba(232, 188, 130, 0.12)",
  },
  monochrome: {
    label: "Monochrome",
    primary: "#EAECE8",
    secondary: "#B8C0C7",
    ring: "rgba(234, 236, 232, 0.4)",
    tint: "rgba(234, 236, 232, 0.1)",
  },
};

export const WALLPAPERS: Wallpaper[] = [
  {
    id: "classic",
    name: "Sunset Study Loft",
    category: "Cozy rooms",
    tags: ["Cozy rooms", "Anime"],
    src: "/bg/7.png",
    accentHex: "#E7C5A4",
    secondaryHex: "#D98A6C",
    accentToken: "sand",
    isNight: false,
    defaultEffect: "dust",
  },
  {
    id: "amber-library",
    name: "Sunlit Vine Library",
    category: "Libraries",
    tags: ["Libraries", "Cozy rooms"],
    src: "/bg/wallpapers/amber-library.jpg",
    accentHex: "#E8BC82",
    secondaryHex: "#9AC29C",
    accentToken: "amber",
    isNight: false,
    defaultEffect: "dust",
  },
  {
    id: "rainy-window",
    name: "Misty Pine Cabin",
    category: "Nature",
    tags: ["Nature", "Rainy environments"],
    src: "/bg/wallpapers/rainy-window.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#89A697",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "rain",
  },
  {
    id: "forest-cabin",
    name: "Mountain Horizon Studio",
    category: "Mountains",
    tags: ["Mountains", "Nature"],
    src: "/bg/wallpapers/forest-cabin.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#A5C4D4",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "clouds",
  },
  {
    id: "golden-study",
    name: "Warm Lamp Study",
    category: "Cozy rooms",
    tags: ["Cozy rooms", "Night environments"],
    src: "/bg/wallpapers/golden-study.jpg",
    accentHex: "#E8BC82",
    secondaryHex: "#E7C5A4",
    accentToken: "amber",
    isNight: true,
    defaultEffect: "firelight",
  },
  {
    id: "blue-hour",
    name: "Twilight Lake Desk",
    category: "Night environments",
    tags: ["Night environments", "Nature"],
    src: "/bg/wallpapers/blue-hour.jpg",
    accentHex: "#A5C4D4",
    secondaryHex: "#E7C5A4",
    accentToken: "slate",
    isNight: true,
    defaultEffect: "none",
  },
  {
    id: "city-lights",
    name: "Rainy City Window",
    category: "Rainy environments",
    tags: ["Rainy environments", "City", "Night environments", "Anime"],
    src: "/bg/wallpapers/city-lights.jpg",
    accentHex: "#A5C4D4",
    secondaryHex: "#E7C5A4",
    accentToken: "slate",
    isNight: true,
    defaultEffect: "rain",
  },
  {
    id: "midnight-books",
    name: "Skyline Library Desk",
    category: "Libraries",
    tags: ["Libraries", "City", "Anime", "Night environments"],
    src: "/bg/wallpapers/midnight-books.jpg",
    accentHex: "#B8ADE3",
    secondaryHex: "#E7C5A4",
    accentToken: "lavender",
    isNight: true,
    defaultEffect: "none",
  },
  {
    id: "quiet-cafe",
    name: "Morning Espresso Desk",
    category: "Café",
    tags: ["Café", "Minimal"],
    src: "/bg/wallpapers/quiet-cafe.jpg",
    accentHex: "#E7C5A4",
    secondaryHex: "#D1C4B4",
    accentToken: "sand",
    isNight: false,
    defaultEffect: "none",
  },
  {
    id: "moss-and-oak",
    name: "Twilight Lofi Window",
    category: "Anime",
    tags: ["Anime", "Cozy rooms", "City"],
    src: "/bg/wallpapers/moss-and-oak.jpg",
    accentHex: "#E7C5A4",
    secondaryHex: "#B8ADE3",
    accentToken: "sand",
    isNight: false,
    defaultEffect: "dust",
  },
  {
    id: "sunset-loft",
    name: "Astrophysics Night Corner",
    category: "Space",
    tags: ["Space", "Night environments", "Cozy rooms"],
    src: "/bg/wallpapers/solar%20orbit.jpg",
    accentHex: "#B8ADE3",
    secondaryHex: "#E7C5A4",
    accentToken: "lavender",
    isNight: true,
    defaultEffect: "dust",
  },
  {
    id: "terracotta-room",
    name: "Stormy Rainforest Desk",
    category: "Rainy environments",
    tags: ["Rainy environments", "Nature"],
    src: "/bg/wallpapers/terracotta-room.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#E7C5A4",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "rain",
  },
  {
    id: "sage-studio",
    name: "Midnight Edit Suite",
    category: "City",
    tags: ["City", "Night environments"],
    src: "/bg/wallpapers/sage-studio.jpg",
    accentHex: "#A5C4D4",
    secondaryHex: "#B8ADE3",
    accentToken: "slate",
    isNight: true,
    defaultEffect: "none",
  },
  {
    id: "lavender-dusk",
    name: "Amber Shelf Desk",
    category: "Minimal",
    tags: ["Minimal", "Cozy rooms", "Night environments"],
    src: "/bg/wallpapers/lavender-dusk.jpg",
    accentHex: "#E7C5A4",
    secondaryHex: "#A5C4D4",
    accentToken: "sand",
    isNight: true,
    defaultEffect: "none",
  },
  {
    id: "northern-night",
    name: "Golden Rooftop Study",
    category: "Cozy rooms",
    tags: ["Cozy rooms", "City"],
    src: "/bg/wallpapers/northern-night.jpg",
    accentHex: "#E8BC82",
    secondaryHex: "#C8E6D5",
    accentToken: "amber",
    isNight: false,
    defaultEffect: "dust",
  },
  {
    id: "moonlit-desk",
    name: "Alpine Tram Sunset",
    category: "Mountains",
    tags: ["Mountains", "Anime", "Cozy rooms"],
    src: "/bg/wallpapers/moonlit-desk.jpg",
    accentHex: "#E7C5A4",
    secondaryHex: "#C8E6D5",
    accentToken: "sand",
    isNight: false,
    defaultEffect: "clouds",
  },
  {
    id: "rose-dawn",
    name: "Charcoal Creator Studio",
    category: "Minimal",
    tags: ["Minimal", "Cozy rooms"],
    src: "/bg/wallpapers/rose-dawn.jpg",
    accentHex: "#EAECE8",
    secondaryHex: "#E7C5A4",
    accentToken: "monochrome",
    isNight: false,
    defaultEffect: "none",
  },
  {
    id: "soft-peach",
    name: "Mountain Cat Desk",
    category: "Anime",
    tags: ["Anime", "Mountains"],
    src: "/bg/wallpapers/soft-peach.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#A5C4D4",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "clouds",
  },
  {
    id: "winter-window",
    name: "Sunny Library Cat",
    category: "Libraries",
    tags: ["Libraries", "Anime"],
    src: "/bg/wallpapers/winter-window.jpg",
    accentHex: "#A5C4D4",
    secondaryHex: "#E7C5A4",
    accentToken: "slate",
    isNight: false,
    defaultEffect: "clouds",
  },
  {
    id: "cloudy-morning",
    name: "Sunlit Alpine Meadow",
    category: "Anime",
    tags: ["Anime", "Nature", "Mountains"],
    src: "/bg/wallpapers/cloudy-morning.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#E7C5A4",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "clouds",
  },
  {
    id: "deep-green",
    name: "Wildflower Meadow",
    category: "Anime",
    tags: ["Anime", "Nature"],
    src: "/bg/wallpapers/deep-green.jpg",
    accentHex: "#C8E6D5",
    secondaryHex: "#E8BC82",
    accentToken: "sage",
    isNight: false,
    defaultEffect: "dust",
  },
];

export const WALLPAPER_CATEGORIES: WallpaperCategory[] = [
  "All",
  "Cozy rooms",
  "Libraries",
  "Nature",
  "Rainy environments",
  "Café",
  "Anime",
  "City",
  "Mountains",
  "Space",
  "Minimal",
  "Night environments",
  "Custom",
];

export function getWallpaper(wallpaperId: string | null | undefined, customWallpapers: Wallpaper[] = []): Wallpaper {
  const all = [...customWallpapers, ...WALLPAPERS];
  return all.find((wallpaper) => wallpaper.id === wallpaperId) || WALLPAPERS[0];
}

export function readWallpaperPreference(userId?: string | null): string {
  if (!userId || typeof window === "undefined") return WALLPAPERS[0].id;
  try {
    return getWallpaper(localStorage.getItem(`${WALLPAPER_STORAGE_PREFIX}${userId}`)).id;
  } catch {
    return WALLPAPERS[0].id;
  }
}

export function writeWallpaperPreference(userId: string | null | undefined, wallpaperId: string): void {
  if (!userId || typeof window === "undefined") return;
  try {
    localStorage.setItem(`${WALLPAPER_STORAGE_PREFIX}${userId}`, wallpaperId);
  } catch {
    // Ignore browser storage errors.
  }
}

export function clearWallpaperPreference(userId?: string | null): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    localStorage.removeItem(`${WALLPAPER_STORAGE_PREFIX}${userId}`);
    return true;
  } catch {
    return false;
  }
}

export function readFavoriteWallpapers(userId?: string | null): string[] {
  if (typeof window === "undefined") return [];
  const key = `${FAVORITE_WALLPAPERS_PREFIX}${userId || "guest"}`;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function writeFavoriteWallpapers(userId: string | null | undefined, ids: string[]): void {
  if (typeof window === "undefined") return;
  const key = `${FAVORITE_WALLPAPERS_PREFIX}${userId || "guest"}`;
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    // Ignore storage quota issues.
  }
}

export function readRecentWallpapers(userId?: string | null): string[] {
  if (typeof window === "undefined") return [];
  const key = `${RECENT_WALLPAPERS_PREFIX}${userId || "guest"}`;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function recordRecentWallpaper(userId: string | null | undefined, wallpaperId: string): string[] {
  const existing = readRecentWallpapers(userId).filter((id) => id !== wallpaperId);
  const next = [wallpaperId, ...existing].slice(0, 8);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(`${RECENT_WALLPAPERS_PREFIX}${userId || "guest"}`, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues.
    }
  }
  return next;
}

export function readCustomWallpapersMeta(userId?: string | null): Wallpaper[] {
  if (typeof window === "undefined") return [];
  const key = `${CUSTOM_WALLPAPERS_PREFIX}${userId || "guest"}`;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCustomWallpapersMeta(userId: string | null | undefined, items: Wallpaper[]): void {
  if (typeof window === "undefined") return;
  const key = `${CUSTOM_WALLPAPERS_PREFIX}${userId || "guest"}`;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues.
  }
}
