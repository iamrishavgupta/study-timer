import type { SoundChannelId } from "@/types/study";

export interface SoundChannelMeta {
  id: SoundChannelId;
  name: string;
  category: "Weather" | "Nature" | "Spaces" | "Noise" | "Ambience";
  description: string;
  sourceType: "mp3" | "synth";
  src?: string;
}

export const SOUND_CHANNELS: SoundChannelMeta[] = [
  {
    id: "rain",
    name: "Rain",
    category: "Weather",
    description: "Steady rainfall outside the study window",
    sourceType: "mp3",
    src: "/sound/rain.mp3",
  },
  {
    id: "thunder",
    name: "Thunder",
    category: "Weather",
    description: "Distant low rolling storm ambience",
    sourceType: "synth",
  },
  {
    id: "ocean",
    name: "Ocean",
    category: "Nature",
    description: "Rolling coastal waves and tide",
    sourceType: "mp3",
    src: "/sound/ocean.mp3",
  },
  {
    id: "forest",
    name: "Forest",
    category: "Nature",
    description: "Woodland breeze and subtle birdsong",
    sourceType: "mp3",
    src: "/sound/nature.mp3",
  },
  {
    id: "wind",
    name: "Wind",
    category: "Weather",
    description: "Soft mountain air sweeping past trees",
    sourceType: "synth",
  },
  {
    id: "fireplace",
    name: "Fireplace",
    category: "Spaces",
    description: "Warm hearth crackle and gentle embers",
    sourceType: "synth",
  },
  {
    id: "cafe",
    name: "Café",
    category: "Spaces",
    description: "Quiet coffeehouse murmur and cups",
    sourceType: "mp3",
    src: "/sound/cafe.mp3",
  },
  {
    id: "keyboard",
    name: "Keyboard",
    category: "Spaces",
    description: "Gentle tactile mechanical typing cadence",
    sourceType: "synth",
  },
  {
    id: "night",
    name: "Night Ambience",
    category: "Ambience",
    description: "Calm late-evening crickets and quiet air",
    sourceType: "synth",
  },
  {
    id: "brown-noise",
    name: "Brown Noise",
    category: "Noise",
    description: "Deep warm low-frequency focus masking",
    sourceType: "synth",
  },
  {
    id: "pink-noise",
    name: "Pink Noise",
    category: "Noise",
    description: "Balanced organic spectrum for reading",
    sourceType: "synth",
  },
  {
    id: "white-noise",
    name: "White Noise",
    category: "Noise",
    description: "Crisp uniform acoustic masking",
    sourceType: "synth",
  },
];
