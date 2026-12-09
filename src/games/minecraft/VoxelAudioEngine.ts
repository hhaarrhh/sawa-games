import { BlockId } from './types';

/**
 * PART 12.1: Zero-Asset Procedural Web Audio Foley & Pentatonic Piano Synthesizer
 */
export class VoxelAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private pianoTimer = 18;

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.01) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate; // 1-second cached noise buffer
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private playFilteredNoise(
    filterType: BiquadFilterType,
    freq: number,
    duration: number,
    gainLevel: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainLevel * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, Math.random() * 0.5, duration);
  }

  public playBlockSound(blockId: BlockId, isBreak = true): void {
    const pitchScale = isBreak ? 1.0 : 1.18;
    if (
      blockId === BlockId.GRASS_BLOCK ||
      blockId === BlockId.OAK_LEAVES ||
      blockId === BlockId.SNOW_BLOCK ||
      blockId === BlockId.SNOW_GRASS
    ) {
      // Grass/Leaves crunch
      this.playFilteredNoise('bandpass', 1100 * pitchScale, 0.11, 0.25);
    } else if (
      blockId === BlockId.OAK_PLANKS ||
      blockId === BlockId.OAK_LOG ||
      blockId === BlockId.BIRCH_LOG ||
      blockId === BlockId.BIRCH_PLANKS ||
      blockId === BlockId.CRAFTING_TABLE ||
      blockId === BlockId.CHEST
    ) {
      // Wood hollow thud
      this.playFilteredNoise('lowpass', 420 * pitchScale, 0.13, 0.34);
    } else if (blockId === BlockId.SAND || blockId === BlockId.GRAVEL) {
      // Sand/Gravel rustle
      this.playFilteredNoise('highpass', 1800 * pitchScale, 0.12, 0.2);
    } else {
      // Stone/Ore crisp clink
      this.playFilteredNoise('bandpass', 2400 * pitchScale, 0.09, 0.28);
    }
  }

  public playWaterSplash(): void {
    this.playFilteredNoise('bandpass', 650, 0.28, 0.32);
  }

  public playPickupPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.18 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playHurtImpact(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
    gain.gain.setValueAtTime(0.28 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCreeperHiss(): void {
    this.playFilteredNoise('bandpass', 3200, 0.75, 0.35);
  }

  public playTntExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    gain.gain.setValueAtTime(0.55 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
    this.playFilteredNoise('lowpass', 320, 0.65, 0.45);
  }

  public tickAmbientPiano(dt: number): void {
    this.pianoTimer -= dt;
    if (this.pianoTimer > 0) return;
    this.pianoTimer = 24 + Math.random() * 20;

    const ctx = this.ensureContext();
    if (!ctx) return;
    // Gentle C-major pentatonic ambient chord
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06 * this.volume, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 2.9);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
