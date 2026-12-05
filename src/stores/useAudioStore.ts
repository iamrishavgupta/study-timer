import { create } from "zustand";
import { createId } from "@/lib/utils";
import {
  DEFAULT_AUDIO_PREFS,
  readAudioPreferences,
  saveAudioPreferences,
} from "@/features/migrations/dataMigrations";
import { ambientEngine } from "@/services/audio/ambientEngine";
import type { AudioPreferences, SoundChannelId, SoundMix } from "@/types/study";

interface AudioState {
  uid: string;
  prefs: AudioPreferences;
  isAnyPlaying: boolean;
  youtubeEmbedUrl: string;
  initForUser: (uid: string) => void;
  setTrackVolume: (channelId: SoundChannelId, volume: number) => void;
  toggleTrack: (channelId: SoundChannelId) => void;
  setMasterVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleFavorite: (channelId: SoundChannelId) => void;
  applyMix: (mix: SoundMix) => void;
  saveCurrentMix: (name: string) => void;
  deleteMix: (mixId: string) => void;
  setAudioOption: <K extends keyof AudioPreferences>(
    key: K,
    value: AudioPreferences[K]
  ) => void;
  setYoutubeEmbedUrl: (url: string) => void;
  stopAll: () => void;
  onFocusStarted: () => void;
  onSessionEnded: () => void;
}

function hasActiveAudio(prefs: AudioPreferences): boolean {
  if (prefs.muted) return false;
  return Object.values(prefs.tracks).some((v) => typeof v === "number" && v > 0);
}

export const useAudioStore = create<AudioState>((set, get) => ({
  uid: "guest",
  prefs: DEFAULT_AUDIO_PREFS,
  isAnyPlaying: false,
  youtubeEmbedUrl: "",

  initForUser: (uid) => {
    ambientEngine.stopAll();
    const prefs = readAudioPreferences(uid);
    // Respect browser autoplay restrictions: zero active playback on reload until user interacts.
    const safePrefs: AudioPreferences = { ...prefs, tracks: {} };
    set({ uid, prefs: safePrefs, isAnyPlaying: false, youtubeEmbedUrl: "" });
  },

  setTrackVolume: (channelId, volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const { uid, prefs } = get();
    const nextTracks = { ...prefs.tracks, [channelId]: clamped };
    if (clamped <= 0) delete nextTracks[channelId];
    const next: AudioPreferences = { ...prefs, tracks: nextTracks };
    saveAudioPreferences(uid, next);
    ambientEngine.syncMix(next.tracks, next.masterVolume, next.muted);
    set({ prefs: next, isAnyPlaying: hasActiveAudio(next) });
  },

  toggleTrack: (channelId) => {
    const currentVol = get().prefs.tracks[channelId] ?? 0;
    get().setTrackVolume(channelId, currentVol > 0 ? 0 : 0.55);
  },

  setMasterVolume: (volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const { uid, prefs } = get();
    const next = { ...prefs, masterVolume: clamped };
    saveAudioPreferences(uid, next);
    ambientEngine.syncMix(next.tracks, next.masterVolume, next.muted);
    set({ prefs: next, isAnyPlaying: hasActiveAudio(next) });
  },

  toggleMute: () => {
    const { uid, prefs } = get();
    const next = { ...prefs, muted: !prefs.muted };
    saveAudioPreferences(uid, next);
    ambientEngine.syncMix(next.tracks, next.masterVolume, next.muted);
    set({ prefs: next, isAnyPlaying: hasActiveAudio(next) });
  },

  toggleFavorite: (channelId) => {
    const { uid, prefs } = get();
    const exists = prefs.favorites.includes(channelId);
    const favorites = exists
      ? prefs.favorites.filter((id) => id !== channelId)
      : [...prefs.favorites, channelId];
    const next = { ...prefs, favorites };
    saveAudioPreferences(uid, next);
    set({ prefs: next });
  },

  applyMix: (mix) => {
    const { uid, prefs } = get();
    const next: AudioPreferences = {
      ...prefs,
      tracks: { ...mix.tracks },
      masterVolume: mix.masterVolume,
      muted: false,
    };
    saveAudioPreferences(uid, next);
    ambientEngine.syncMix(next.tracks, next.masterVolume, next.muted);
    set({ prefs: next, isAnyPlaying: hasActiveAudio(next) });
  },

  saveCurrentMix: (name) => {
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return;
    const { uid, prefs } = get();
    const newMix: SoundMix = {
      id: createId("mix"),
      name: trimmed,
      tracks: { ...prefs.tracks },
      masterVolume: prefs.masterVolume,
      createdAt: Date.now(),
    };
    const next: AudioPreferences = {
      ...prefs,
      savedMixes: [newMix, ...prefs.savedMixes],
    };
    saveAudioPreferences(uid, next);
    set({ prefs: next });
  },

  deleteMix: (mixId) => {
    const { uid, prefs } = get();
    const next: AudioPreferences = {
      ...prefs,
      savedMixes: prefs.savedMixes.filter((m) => m.id !== mixId),
    };
    saveAudioPreferences(uid, next);
    set({ prefs: next });
  },

  setAudioOption: (key, value) => {
    const { uid, prefs } = get();
    const next = { ...prefs, [key]: value };
    saveAudioPreferences(uid, next);
    set({ prefs: next });
  },

  setYoutubeEmbedUrl: (youtubeEmbedUrl) => set({ youtubeEmbedUrl }),

  stopAll: () => {
    const { uid, prefs } = get();
    ambientEngine.stopAll();
    const next = { ...prefs, tracks: {} };
    saveAudioPreferences(uid, next);
    set({ prefs: next, isAnyPlaying: false });
  },

  onFocusStarted: () => {
    const { prefs } = get();
    if (!prefs.autoPlayOnFocus) return;
    if (Object.keys(prefs.tracks).length > 0) {
      ambientEngine.syncMix(prefs.tracks, prefs.masterVolume, prefs.muted);
      set({ isAnyPlaying: hasActiveAudio(prefs) });
    } else if (prefs.favorites.length > 0) {
      get().setTrackVolume(prefs.favorites[0], 0.45);
    }
  },

  onSessionEnded: () => {
    const { prefs, uid } = get();
    if (!prefs.fadeOnSessionEnd) return;
    if (!hasActiveAudio(prefs)) return;
    ambientEngine.fadeOutAll(1200);
    const next = { ...prefs, tracks: {} };
    saveAudioPreferences(uid, next);
    set({ prefs: next, isAnyPlaying: false });
  },
}));
