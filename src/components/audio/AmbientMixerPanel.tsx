"use client";

import * as React from "react";
import {
  CloudLightning,
  CloudRain,
  Coffee,
  ExternalLink,
  Flame,
  Heart,
  Keyboard,
  Moon,
  Plus,
  Radio,
  Trash2,
  TreePine,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from "lucide-react";
import { SOUND_CHANNELS, type SoundChannelMeta } from "@/lib/soundCatalog";
import { useAudioStore } from "@/stores/useAudioStore";
import { useStudyStore } from "@/stores/useStudyStore";
import { Slider, Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SoundChannelId } from "@/types/study";

function ChannelIcon({ id, className }: { id: SoundChannelId; className?: string }) {
  switch (id) {
    case "rain":
      return <CloudRain className={className} />;
    case "thunder":
      return <CloudLightning className={className} />;
    case "ocean":
      return <Waves className={className} />;
    case "forest":
      return <TreePine className={className} />;
    case "fireplace":
      return <Flame className={className} />;
    case "cafe":
      return <Coffee className={className} />;
    case "wind":
      return <Wind className={className} />;
    case "keyboard":
      return <Keyboard className={className} />;
    case "night":
      return <Moon className={className} />;
    default:
      return <Radio className={className} />;
  }
}

export function getYouTubeEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    const isYouTube = /(^|\.)youtube\.com$/i.test(url.hostname);
    const isShortLink = url.hostname.toLowerCase() === "youtu.be";
    if (!isYouTube && !isShortLink) return null;

    const videoId = isShortLink
      ? url.pathname.split("/").filter(Boolean)[0]
      : url.searchParams.get("v") ||
        url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
    const playlistId = url.searchParams.get("list");
    const validId = (id: unknown): id is string =>
      typeof id === "string" && /^[\w-]+$/.test(id);
    const params = new URLSearchParams({ autoplay: "1" });

    if (playlistId && validId(playlistId)) params.set("list", playlistId);
    if (videoId && validId(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?${params}`;
    }
    if (playlistId && validId(playlistId)) {
      params.set("listType", "playlist");
      return `https://www.youtube-nocookie.com/embed/videoseries?${params}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function AmbientMixerPanel({ compact = false }: { compact?: boolean }) {
  const prefs = useAudioStore((s) => s.prefs);
  const youtubeEmbedUrl = useAudioStore((s) => s.youtubeEmbedUrl);
  const setTrackVolume = useAudioStore((s) => s.setTrackVolume);
  const toggleTrack = useAudioStore((s) => s.toggleTrack);
  const setMasterVolume = useAudioStore((s) => s.setMasterVolume);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const toggleFavorite = useAudioStore((s) => s.toggleFavorite);
  const applyMix = useAudioStore((s) => s.applyMix);
  const saveCurrentMix = useAudioStore((s) => s.saveCurrentMix);
  const deleteMix = useAudioStore((s) => s.deleteMix);
  const setAudioOption = useAudioStore((s) => s.setAudioOption);
  const setYoutubeEmbedUrl = useAudioStore((s) => s.setYoutubeEmbedUrl);
  const stopAll = useAudioStore((s) => s.stopAll);

  const isOnline = useStudyStore((s) => s.isOnline);
  const [mixName, setMixName] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<"all" | "favorites" | "active">("all");
  const [ytError, setYtError] = React.useState("");

  const visibleChannels = React.useMemo(() => {
    return SOUND_CHANNELS.filter((ch) => {
      if (filterMode === "favorites") return prefs.favorites.includes(ch.id);
      if (filterMode === "active") return (prefs.tracks[ch.id] ?? 0) > 0;
      return true;
    });
  }, [filterMode, prefs.favorites, prefs.tracks]);

  const activeCount = Object.values(prefs.tracks).filter((v) => (v ?? 0) > 0).length;

  const handleSaveMix = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mixName.trim() || activeCount === 0) return;
    saveCurrentMix(mixName);
    setMixName("");
  };

  const handleLoadYt = () => {
    setYtError("");
    if (!isOnline) {
      setYtError("YouTube requires an internet connection.");
      return;
    }
    const embed = getYouTubeEmbedUrl(prefs.youtubeUrl);
    if (!embed) {
      setYtError("Paste a valid YouTube or YouTube Music video or playlist link.");
      return;
    }
    setYoutubeEmbedUrl(embed);
  };

  return (
    <div className="space-y-5">
      {/* Master Control Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <button
          type="button"
          onClick={toggleMute}
          className={cn(
            "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors",
            prefs.muted
              ? "border-destructive/40 bg-destructive/15 text-destructive"
              : "border-white/15 bg-white/[0.06] text-foreground hover:bg-white/10"
          )}
          aria-label={prefs.muted ? "Unmute all audio" : "Mute all audio"}
          title={prefs.muted ? "Unmute all" : "Mute all"}
        >
          {prefs.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>

        <div className="min-w-32 flex-1">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Master volume</span>
            <span className="font-mono text-muted-foreground">
              {Math.round(prefs.masterVolume * 100)}%
            </span>
          </div>
          <Slider
            value={[prefs.masterVolume * 100]}
            min={0}
            max={100}
            step={1}
            onValueChange={([v]) => setMasterVolume(v / 100)}
            aria-label="Master volume"
          />
        </div>

        {activeCount > 0 && (
          <Button size="sm" variant="outline" onClick={stopAll}>
            Stop all ({activeCount})
          </Button>
        )}
      </div>

      {/* Saved Mixes */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">Soundscapes &amp; Saved Mixes</p>
          <div className="flex items-center gap-1">
            {(["all", "favorites", "active"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterMode(tab)}
                className={cn(
                  "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition-colors",
                  filterMode === tab
                    ? "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                    : "bg-white/[0.05] text-muted-foreground hover:text-foreground"
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {prefs.savedMixes.map((mix) => (
            <div
              key={mix.id}
              className="inline-flex items-center overflow-hidden rounded-xl border border-white/12 bg-white/[0.04]"
            >
              <button
                type="button"
                onClick={() => applyMix(mix)}
                className="cursor-pointer px-3 py-1.5 text-xs font-medium text-foreground hover:bg-white/[0.08]"
              >
                {mix.name}
              </button>
              <button
                type="button"
                onClick={() => deleteMix(mix.id)}
                className="cursor-pointer border-l border-white/10 px-2 py-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                aria-label={`Delete mix ${mix.name}`}
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          ))}
        </div>

        {activeCount > 0 && (
          <form onSubmit={handleSaveMix} className="flex gap-2 pt-1">
            <input
              value={mixName}
              onChange={(e) => setMixName(e.target.value)}
              placeholder="Name current mix (e.g., Late Night Thesis)…"
              maxLength={60}
              className="h-9 min-w-0 flex-1 rounded-xl border border-input bg-white/[0.04] px-3 text-xs text-foreground outline-none focus:border-[var(--sw-accent,#C8E6D5)]/60"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={!mixName.trim()}>
              <Plus className="size-3.5" />
              Save mix
            </Button>
          </form>
        )}
      </div>

      {/* 12-Channel Multi-Track Mixer */}
      <div
        className={cn(
          "grid gap-2.5",
          compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        )}
      >
        {visibleChannels.map((channel: SoundChannelMeta) => {
          const vol = prefs.tracks[channel.id] ?? 0;
          const active = vol > 0;
          const isFav = prefs.favorites.includes(channel.id);

          return (
            <div
              key={channel.id}
              className={cn(
                "rounded-2xl border p-3.5 transition-colors",
                active
                  ? "border-[var(--sw-accent,#C8E6D5)]/40 bg-[var(--sw-accent-tint,rgba(200,230,213,0.1))]"
                  : "border-white/10 bg-white/[0.03]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleTrack(channel.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-xl",
                      active
                        ? "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                        : "bg-white/[0.06] text-muted-foreground"
                    )}
                  >
                    <ChannelIcon id={channel.id} className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">{channel.name}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{channel.category}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(channel.id)}
                  className={cn(
                    "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors",
                    isFav ? "text-[#E7C5A4]" : "text-muted-foreground/50 hover:text-foreground"
                  )}
                  aria-label={isFav ? `Unfavorite ${channel.name}` : `Favorite ${channel.name}`}
                >
                  <Heart className={cn("size-3.5", isFav && "fill-current")} />
                </button>
              </div>

              <div className="mt-2.5 flex items-center gap-3">
                <Slider
                  value={[Math.round(vol * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={([v]) => setTrackVolume(channel.id, v / 100)}
                  aria-label={`${channel.name} volume`}
                />
                <span className="w-8 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                  {Math.round(vol * 100)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Automation options */}
      <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium">Auto-play on focus start</p>
            <p className="text-[11px] text-muted-foreground">
              Starts your active or favorite sound when timer begins
            </p>
          </div>
          <Switch
            checked={prefs.autoPlayOnFocus}
            onCheckedChange={(checked) => setAudioOption("autoPlayOnFocus", checked)}
            aria-label="Auto-play ambient audio on focus start"
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium">Fade out on session end</p>
            <p className="text-[11px] text-muted-foreground">
              Smoothly fades sound down when you pause or finish
            </p>
          </div>
          <Switch
            checked={prefs.fadeOnSessionEnd}
            onCheckedChange={(checked) => setAudioOption("fadeOnSessionEnd", checked)}
            aria-label="Fade out ambient audio on session end"
          />
        </div>
      </div>

      {/* YouTube Music Integration (preserved) */}
      <div className="space-y-2.5 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-foreground">YouTube / YouTube Music</p>
            <p className="text-[11px] text-muted-foreground">
              Paste any YouTube or YouTube Music video or playlist link
            </p>
          </div>
          <a
            href="https://music.youtube.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-medium text-foreground/85 hover:bg-white/[0.08]"
          >
            <ExternalLink className="size-3" />
            Open
          </a>
        </div>
        <div className="flex gap-2">
          <input
            type="url"
            value={prefs.youtubeUrl}
            onChange={(e) => {
              setAudioOption("youtubeUrl", e.target.value);
              setYtError("");
            }}
            placeholder="https://music.youtube.com/watch?v=…"
            className="h-9 min-w-0 flex-1 rounded-xl border border-input bg-white/[0.04] px-3 text-xs text-foreground outline-none focus:border-[var(--sw-accent,#C8E6D5)]/60"
            aria-label="YouTube or YouTube Music URL"
          />
          <Button size="sm" variant="secondary" onClick={handleLoadYt} disabled={!isOnline}>
            Load
          </Button>
        </div>
        {!isOnline && (
          <p className="text-[11px] text-[#E7C5A4]">
            Offline: built-in rain, ocean, forest, café, and synthesized noise channels remain available.
          </p>
        )}
        {ytError && <p className="text-xs text-destructive">{ytError}</p>}
        {youtubeEmbedUrl && (
          <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
            <iframe
              className="aspect-video w-full"
              src={youtubeEmbedUrl}
              title="YouTube music player"
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        )}
      </div>
    </div>
  );
}
