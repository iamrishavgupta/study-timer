import { Howl } from "howler";
import { SOUND_CHANNELS } from "@/lib/soundCatalog";
import type { SoundChannelId } from "@/types/study";

interface ActiveTrack {
  kind: "howl" | "synth";
  howl?: Howl;
  stopSynth?: () => void;
  setSynthGain?: (gain: number) => void;
  volume: number;
}

class AmbientAudioEngine {
  private tracks = new Map<SoundChannelId, ActiveTrack>();
  private audioCtx: AudioContext | null = null;
  private masterVolume = 0.65;
  private muted = false;

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private effectiveVolume(trackVolume: number): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, trackVolume * this.masterVolume));
  }

  private startSynthChannel(channelId: SoundChannelId, initialVol: number): ActiveTrack | null {
    const ctx = this.ensureAudioContext();
    if (!ctx) return null;

    const gainNode = ctx.createGain();
    const targetGain = this.effectiveVolume(initialVol) * 0.45;
    gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), ctx.currentTime + 0.55);
    gainNode.connect(ctx.destination);

    // 4-second seamless noise buffer tailored per channel character
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (channelId === "brown-noise" || channelId === "thunder") {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      } else if (channelId === "pink-noise" || channelId === "wind" || channelId === "fireplace") {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        if (channelId === "fireplace") {
          const crackle = Math.random() > 0.9988 ? (Math.random() * 2 - 1) * 0.85 : 0;
          data[i] = pink * 0.65 + crackle;
        } else {
          data[i] = pink;
        }
      } else if (channelId === "keyboard") {
        // Gentle rhythmic soft mechanical clicks
        const isTapWindow = i % Math.floor(ctx.sampleRate * 0.19) < 380 && Math.random() > 0.35;
        data[i] = isTapWindow ? white * 0.25 : white * 0.008;
      } else if (channelId === "night") {
        // Subtle cricket-like harmonic pulse mixed with soft pink bed
        b0 = 0.99 * b0 + white * 0.02;
        const t = i / ctx.sampleRate;
        const pulse = Math.sin(2 * Math.PI * 3.4 * t) > 0.45 ? Math.sin(2 * Math.PI * 4100 * t) * 0.035 : 0;
        data[i] = b0 * 1.4 + pulse;
      } else {
        data[i] = white * 0.35;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (channelId === "thunder") {
      filter.type = "lowpass";
      filter.frequency.value = 140;
    } else if (channelId === "brown-noise") {
      filter.type = "lowpass";
      filter.frequency.value = 340;
    } else if (channelId === "wind") {
      filter.type = "bandpass";
      filter.frequency.value = 460;
      filter.Q.value = 0.85;
    } else if (channelId === "fireplace") {
      filter.type = "lowpass";
      filter.frequency.value = 1800;
    } else if (channelId === "keyboard") {
      filter.type = "bandpass";
      filter.frequency.value = 1350;
      filter.Q.value = 1.2;
    } else if (channelId === "night") {
      filter.type = "lowpass";
      filter.frequency.value = 4400;
    } else if (channelId === "pink-noise") {
      filter.type = "lowpass";
      filter.frequency.value = 2800;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 6000;
    }

    // Slow LFO modulation for wind / thunder breathing
    let lfo: OscillatorNode | null = null;
    if (channelId === "wind" || channelId === "thunder") {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = channelId === "wind" ? 0.12 : 0.07;
      lfoGain.gain.value = channelId === "wind" ? 210 : 70;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    }

    source.connect(filter);
    filter.connect(gainNode);
    source.start();

    return {
      kind: "synth",
      volume: initialVol,
      setSynthGain: (vol: number) => {
        if (!this.audioCtx) return;
        const scaled = this.effectiveVolume(vol) * 0.45;
        gainNode.gain.setTargetAtTime(Math.max(0.0001, scaled), this.audioCtx.currentTime, 0.08);
      },
      stopSynth: () => {
        try {
          if (this.audioCtx) {
            gainNode.gain.setTargetAtTime(0.0001, this.audioCtx.currentTime, 0.08);
          }
          window.setTimeout(() => {
            try {
              source.stop();
              source.disconnect();
              lfo?.stop();
              lfo?.disconnect();
              filter.disconnect();
              gainNode.disconnect();
            } catch {
              // Already stopped.
            }
          }, 180);
        } catch {
          // Ignore teardown errors.
        }
      },
    };
  }

  public syncMix(
    tracksConfig: Partial<Record<SoundChannelId, number>>,
    masterVolume: number,
    muted: boolean
  ): void {
    this.masterVolume = masterVolume;
    this.muted = muted;

    // Stop tracks that are no longer active (> 0)
    for (const [channelId, active] of this.tracks.entries()) {
      const nextVol = tracksConfig[channelId] ?? 0;
      if (nextVol <= 0) {
        if (active.kind === "howl" && active.howl) {
          const howl = active.howl;
          howl.fade(howl.volume(), 0, 320);
          window.setTimeout(() => {
            howl.stop();
            howl.unload();
          }, 340);
        } else {
          active.stopSynth?.();
        }
        this.tracks.delete(channelId);
      }
    }

    // Start or update active tracks
    for (const channel of SOUND_CHANNELS) {
      const targetVol = tracksConfig[channel.id] ?? 0;
      if (targetVol <= 0) continue;

      const existing = this.tracks.get(channel.id);
      if (existing) {
        existing.volume = targetVol;
        if (existing.kind === "howl" && existing.howl) {
          existing.howl.volume(this.effectiveVolume(targetVol));
        } else {
          existing.setSynthGain?.(targetVol);
        }
        continue;
      }

      if (channel.sourceType === "mp3" && channel.src) {
        const targetEffective = this.effectiveVolume(targetVol);
        const howl = new Howl({
          src: [channel.src],
          loop: true,
          volume: 0,
          html5: true,
        });
        howl.play();
        howl.fade(0, targetEffective, 450);
        this.tracks.set(channel.id, {
          kind: "howl",
          howl,
          volume: targetVol,
        });
      } else {
        const synth = this.startSynthChannel(channel.id, targetVol);
        if (synth) {
          this.tracks.set(channel.id, synth);
        }
      }
    }
  }

  public fadeOutAll(durationMs = 800): void {
    for (const active of this.tracks.values()) {
      if (active.kind === "howl" && active.howl) {
        const howl = active.howl;
        howl.fade(howl.volume(), 0, durationMs);
        window.setTimeout(() => {
          howl.stop();
          howl.unload();
        }, durationMs + 50);
      } else {
        active.stopSynth?.();
      }
    }
    this.tracks.clear();
  }

  public stopAll(): void {
    this.fadeOutAll(180);
  }
}

export const ambientEngine = new AmbientAudioEngine();
