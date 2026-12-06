"use client";

import * as React from "react";
import {
  Check,
  Expand,
  Headphones,
  Heart,
  Image as ImageIcon,
  Search,
  Shuffle,
  Sparkles,
  SunMoon,
  Trash2,
  Upload,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider, Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AmbientMixerPanel } from "@/components/audio/AmbientMixerPanel";
import { AmbientEffectLayer, resolveShouldAnimateAmbient } from "@/components/atmosphere/AmbientEffectLayer";
import { useStudyStore } from "@/stores/useStudyStore";
import {
  ACCENT_PRESETS,
  WALLPAPERS,
  WALLPAPER_CATEGORIES,
  getWallpaper,
} from "@/lib/wallpapers";
import { cn } from "@/lib/utils";
import type {
  AccentPresetKey,
  DynamicEnvironmentEffect,
  Wallpaper,
  WallpaperCategory,
} from "@/types/study";

export default function AtmosphereStudioPage() {
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const favoriteWallpapers = useStudyStore((s) => s.favoriteWallpapers);
  const recentWallpapers = useStudyStore((s) => s.recentWallpapers);
  const setWallpaper = useStudyStore((s) => s.setWallpaper);
  const toggleFavoriteWallpaper = useStudyStore((s) => s.toggleFavoriteWallpaper);
  const uploadCustomWallpaper = useStudyStore((s) => s.uploadCustomWallpaper);
  const deleteCustomWallpaper = useStudyStore((s) => s.deleteCustomWallpaper);
  const setPreference = useStudyStore((s) => s.setPreference);

  const [studioTab, setStudioTab] = React.useState<"wallpapers" | "sound">("wallpapers");
  const [category, setCategory] = React.useState<WallpaperCategory | "Favorites" | "Recent">("All");
  const [query, setQuery] = React.useState("");
  const [previewWallpaper, setPreviewWallpaper] = React.useState<Wallpaper | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement>(null);

  const allWallpapers = React.useMemo(
    () => [...customWallpapers, ...WALLPAPERS],
    [customWallpapers]
  );
  const activeWallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);
  const previewEffect =
    preferences.dynamicEffect !== "none"
      ? preferences.dynamicEffect
      : activeWallpaper.defaultEffect;
  const animatePreviewEffect = resolveShouldAnimateAmbient(preferences, true, false);

  const filteredWallpapers = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return allWallpapers.filter((wp) => {
      if (category === "Favorites" && !favoriteWallpapers.includes(wp.id)) return false;
      if (category === "Recent" && !recentWallpapers.includes(wp.id)) return false;
      if (
        category !== "All" &&
        category !== "Favorites" &&
        category !== "Recent" &&
        wp.category !== category &&
        !wp.tags.includes(category)
      ) {
        return false;
      }
      if (
        q &&
        !wp.name.toLowerCase().includes(q) &&
        !wp.category.toLowerCase().includes(q) &&
        !wp.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [allWallpapers, category, favoriteWallpapers, recentWallpapers, query]);

  const handleRandom = () => {
    const pool = allWallpapers.filter((w) => w.id !== activeWallpaper.id);
    const picked = pool[Math.floor(Math.random() * pool.length)] || allWallpapers[0];
    setWallpaper(picked.id);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadCustomWallpaper(file);
  };

  return (
    <WorkspaceShell
      title="Atmosphere Studio"
      subtitle="Curate your focus room wallpaper, adaptive lighting, environmental effects, and multi-track soundscape."
      actions={
        <SegmentedControl
          value={studioTab}
          onChange={setStudioTab}
          layoutId="atmosphere-studio-tab"
          compact
          options={[
            { value: "wallpapers", label: "Wallpapers", icon: <ImageIcon className="size-3.5" /> },
            { value: "sound", label: "Sound Mixer", icon: <Headphones className="size-3.5" /> },
          ]}
        />
      }
    >
      {studioTab === "sound" ? (
        <Card>
          <CardHeader>
            <CardTitle>Ambient Sound Studio</CardTitle>
          </CardHeader>
          <CardContent>
            <AmbientMixerPanel />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Active Scene Preview & Controls */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="glass-panel relative overflow-hidden rounded-2xl">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#090C0F]">
                <img
                  src={activeWallpaper.src}
                  alt={activeWallpaper.name}
                  className="h-full w-full object-cover transition-all duration-300"
                  style={{
                    filter: `brightness(${preferences.wallpaperBrightness}%) blur(${preferences.wallpaperBlur}px)`,
                  }}
                />
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: `rgba(9, 12, 15, ${preferences.overlayOpacity / 100})` }}
                />
                <div className="focus-vignette absolute inset-0" />
                <AmbientEffectLayer effect={previewEffect} animated={animatePreviewEffect} />
                <div className="absolute inset-0 z-10 flex flex-col justify-between p-3.5 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="accent">Active Scene</Badge>
                    <Button
                      size="sm"
                      variant="glass"
                      onClick={() => setPreviewWallpaper(activeWallpaper)}
                    >
                      <Expand className="size-3.5" />
                      Fullscreen preview
                    </Button>
                  </div>

                  <div>
                    <p className="text-base font-semibold text-white sm:text-lg">{activeWallpaper.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/70">
                      <span>{activeWallpaper.category}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: activeWallpaper.accentHex }}
                        />
                        Adaptive accent
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Scene Tuning &amp; Dynamic Effects</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs">
                    <span>Brightness</span>
                    <span className="font-mono">{preferences.wallpaperBrightness}%</span>
                  </div>
                  <Slider
                    value={[preferences.wallpaperBrightness]}
                    min={25}
                    max={120}
                    onValueChange={([v]) => setPreference("wallpaperBrightness", v)}
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span>Background blur</span>
                    <span className="font-mono">{preferences.wallpaperBlur}px</span>
                  </div>
                  <Slider
                    value={[preferences.wallpaperBlur]}
                    min={0}
                    max={24}
                    onValueChange={([v]) => setPreference("wallpaperBlur", v)}
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span>Overlay darkness</span>
                    <span className="font-mono">{preferences.overlayOpacity}%</span>
                  </div>
                  <Slider
                    value={[preferences.overlayOpacity]}
                    min={0}
                    max={85}
                    onValueChange={([v]) => setPreference("overlayOpacity", v)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Ambient visual layer</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {(["none", "rain", "snow", "clouds", "dust", "firelight"] as DynamicEnvironmentEffect[]).map(
                      (eff) => (
                        <button
                          key={eff}
                          type="button"
                          onClick={() => setPreference("dynamicEffect", eff)}
                          className={cn(
                            "cursor-pointer rounded-full border px-2.5 py-1 text-xs capitalize",
                            preferences.dynamicEffect === eff
                              ? "border-[var(--sw-accent,#C8E6D5)] bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                              : "border-white/10 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {eff === "none" ? "Scene default" : eff}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium">Adaptive accent from wallpaper</span>
                    <Switch
                      checked={preferences.adaptiveAccent}
                      onCheckedChange={(v) => setPreference("adaptiveAccent", v)}
                    />
                  </div>
                  {!preferences.adaptiveAccent && (
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(ACCENT_PRESETS) as AccentPresetKey[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreference("manualAccent", key)}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
                            preferences.manualAccent === key
                              ? "border-white bg-white/10"
                              : "border-white/10 text-muted-foreground"
                          )}
                        >
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: ACCENT_PRESETS[key].primary }}
                          />
                          {ACCENT_PRESETS[key].label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="flex items-center gap-1.5 text-xs font-medium">
                      <SunMoon className="size-3.5 text-[#E7C5A4]" />
                      Auto day / night wallpaper switching
                    </span>
                    <Switch
                      checked={preferences.autoDayNightWallpaper}
                      onCheckedChange={(v) => setPreference("autoDayNightWallpaper", v)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Search, Random, Upload, and Categories */}
          <div className="glass-panel space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-0 flex-1 basis-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search atmospheres by scene or mood…"
                  className="pl-8 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleRandom}>
                  <Shuffle className="size-3.5" />
                  Random scene
                </Button>
                <Button size="sm" onClick={() => uploadInputRef.current?.click()}>
                  <Upload className="size-3.5" />
                  Upload custom
                </Button>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleUpload}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {(["All", "Favorites", "Recent", ...WALLPAPER_CATEGORIES.slice(1)] as Array<
                WallpaperCategory | "Favorites" | "Recent"
              >).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    category === cat
                      ? "border-[var(--sw-accent,#C8E6D5)]/50 bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                      : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Wallpaper Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredWallpapers.map((wp) => {
              const selected = wp.id === activeWallpaper.id;
              const isFav = favoriteWallpapers.includes(wp.id);

              return (
                <article
                  key={wp.id}
                  className={cn(
                    "glass-panel group relative overflow-hidden rounded-2xl transition-all",
                    selected &&
                      "border-[var(--sw-accent,#C8E6D5)] ring-2 ring-[var(--sw-accent,#C8E6D5)]/35"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setWallpaper(wp.id)}
                    className="block w-full cursor-pointer text-left"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#090C0F]">
                      <img
                        src={wp.src}
                        alt={wp.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      {selected && (
                        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--sw-accent,#C8E6D5)] px-2.5 py-0.5 text-[10px] font-semibold text-[#090C0F]">
                          <Check className="size-3" /> Active
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">{wp.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{wp.category}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewWallpaper(wp)}
                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-white/10 hover:text-foreground"
                        aria-label={`Preview ${wp.name}`}
                      >
                        <Expand className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteWallpaper(wp.id)}
                        className={cn(
                          "inline-flex size-7 cursor-pointer items-center justify-center rounded-lg",
                          isFav ? "text-[#E7C5A4]" : "text-muted-foreground hover:text-foreground"
                        )}
                        aria-label={isFav ? `Unfavorite ${wp.name}` : `Favorite ${wp.name}`}
                      >
                        <Heart className={cn("size-3.5", isFav && "fill-current")} />
                      </button>
                      {wp.isCustom && (
                        <button
                          type="button"
                          onClick={() => void deleteCustomWallpaper(wp.id)}
                          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-destructive"
                          aria-label={`Delete custom wallpaper ${wp.name}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Preview Dialog */}
      <Dialog open={Boolean(previewWallpaper)} onOpenChange={(o) => !o && setPreviewWallpaper(null)}>
        <DialogContent className="max-w-5xl p-3">
          {previewWallpaper && (
            <>
              <DialogHeader className="px-2 pt-2">
                <DialogTitle>{previewWallpaper.name}</DialogTitle>
                <DialogDescription>{previewWallpaper.category}</DialogDescription>
              </DialogHeader>
              <img
                src={previewWallpaper.src}
                alt={previewWallpaper.name}
                className="aspect-video w-full rounded-xl object-cover"
              />
              <div className="flex justify-end gap-2 px-2 pb-1">
                <Button
                  onClick={() => {
                    setWallpaper(previewWallpaper.id);
                    setPreviewWallpaper(null);
                  }}
                >
                  <Sparkles className="size-4" />
                  Apply to Focus Room
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
