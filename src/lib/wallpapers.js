const WALLPAPER_STORAGE_PREFIX = 'study-focus-wallpaper:';

export const WALLPAPERS = [
  { id: 'classic', name: 'Classic room', category: 'Original', src: '/bg/7.png' },
  { id: 'forest-cabin', name: 'Alpine cabin', category: 'Nature', src: '/bg/wallpapers/forest-cabin.jpg' },
  { id: 'moss-and-oak', name: 'Misty highlands', category: 'Nature', src: '/bg/wallpapers/moss-and-oak.jpg' },
  { id: 'deep-green', name: 'Emerald lake', category: 'Nature', src: '/bg/wallpapers/deep-green.jpg' },
  { id: 'winter-window', name: 'Winter peaks', category: 'Nature', src: '/bg/wallpapers/winter-window.jpg' },
  { id: 'amber-library', name: 'Amber library', category: 'Cozy', src: '/bg/wallpapers/amber-library.jpg' },
  { id: 'quiet-cafe', name: 'Quiet cafe', category: 'Cozy', src: '/bg/wallpapers/quiet-cafe.jpg' },
  { id: 'midnight-books', name: 'Midnight books', category: 'Cozy', src: '/bg/wallpapers/midnight-books.jpg' },
  { id: 'golden-study', name: 'Golden study', category: 'Cozy', src: '/bg/wallpapers/golden-study.jpg' },
  { id: 'rainy-window', name: 'Rainy skyline', category: 'City', src: '/bg/wallpapers/rainy-window.jpg' },
  { id: 'blue-hour', name: 'Blue hour', category: 'City', src: '/bg/wallpapers/blue-hour.jpg' },
  { id: 'city-lights', name: 'City lights', category: 'City', src: '/bg/wallpapers/city-lights.jpg' },
  { id: 'northern-night', name: 'Northern city', category: 'City', src: '/bg/wallpapers/northern-night.jpg' },
  { id: 'moonlit-desk', name: 'Lunar horizon', category: 'Space', src: '/bg/wallpapers/moonlit-desk.jpg' },
  { id: 'rose-dawn', name: 'Rose nebula', category: 'Space', src: '/bg/wallpapers/rose-dawn.jpg' },
  { id: 'sunset-loft', name: 'Solar orbit', category: 'Space', src: '/bg/wallpapers/solar%20orbit.jpg' },
  { id: 'lavender-dusk', name: 'Lavender Saturn', category: 'Space', src: '/bg/wallpapers/lavender-dusk.jpg' },
  { id: 'sage-studio', name: 'Sage geometry', category: 'Minimal', src: '/bg/wallpapers/sage-studio.jpg' },
  { id: 'cloudy-morning', name: 'Cloud forms', category: 'Minimal', src: '/bg/wallpapers/cloudy-morning.jpg' },
  { id: 'terracotta-room', name: 'Terracotta', category: 'Minimal', src: '/bg/wallpapers/terracotta-room.jpg' },
  { id: 'soft-peach', name: 'Soft peach', category: 'Minimal', src: '/bg/wallpapers/soft-peach.jpg' },
];

export const WALLPAPER_CATEGORIES = ['All', 'Nature', 'Cozy', 'City', 'Space', 'Minimal'];

export function getWallpaper(wallpaperId) {
  return WALLPAPERS.find((wallpaper) => wallpaper.id === wallpaperId) || WALLPAPERS[0];
}

export function readWallpaperPreference(userId) {
  if (!userId) return WALLPAPERS[0].id;
  try {
    return getWallpaper(localStorage.getItem(`${WALLPAPER_STORAGE_PREFIX}${userId}`)).id;
  } catch {
    return WALLPAPERS[0].id;
  }
}

export function writeWallpaperPreference(userId, wallpaperId) {
  if (!userId) return;
  try {
    localStorage.setItem(
      `${WALLPAPER_STORAGE_PREFIX}${userId}`,
      getWallpaper(wallpaperId).id
    );
  } catch {
    // The current choice still works when browser storage is unavailable.
  }
}

export function clearWallpaperPreference(userId) {
  if (!userId) return false;
  try {
    localStorage.removeItem(`${WALLPAPER_STORAGE_PREFIX}${userId}`);
    return true;
  } catch {
    return false;
  }
}