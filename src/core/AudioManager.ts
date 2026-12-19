import type { LocationId, SurfaceType } from '../types/game';
import { clamp } from '../utils/noise';

/**
 * Zero-dependency procedural Web Audio synthesizer for forest wind ambience,
 * surface-aware footsteps, water lapping near the lake, cave hum, and UI chimes.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private caveGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.65;
  private birdCooldown = 4.5;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second white noise buffer
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Forest wind breeze loop (bandpass filtered noise)
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.055;
      windSrc.connect(this.windFilter).connect(this.windGain).connect(this.masterGain);
      windSrc.start();

      // Crystal lake soft shoreline wash
      const waterSrc = this.ctx.createBufferSource();
      waterSrc.buffer = this.noiseBuffer;
      waterSrc.loop = true;
      const waterFilter = this.ctx.createBiquadFilter();
      waterFilter.type = 'lowpass';
      waterFilter.frequency.value = 520;
      this.waterGain = this.ctx.createGain();
      this.waterGain.gain.value = 0;
      waterSrc.connect(waterFilter).connect(this.waterGain).connect(this.masterGain);
      waterSrc.start();

      // Subtle atmospheric cave drone
      const caveOsc = this.ctx.createOscillator();
      caveOsc.type = 'sine';
      caveOsc.frequency.value = 54;
      this.caveGain = this.ctx.createGain();
      this.caveGain.gain.value = 0;
      caveOsc.connect(this.caveGain).connect(this.masterGain);
      caveOsc.start();

      this.unlocked = true;
    } catch {
      // Audio optional if browser blocks AudioContext
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(vol: number): void {
    this.volume = clamp(vol, 0, 1);
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public updateAmbience(dt: number, elapsed: number, locationId: LocationId, lakeProximity: number, altitude: number): void {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.windFilter && this.windGain) {
      const gust = Math.sin(elapsed * 0.27) * 0.5 + 0.5;
      const altBoost = clamp((altitude - 4) / 14, 0, 1);
      const isCave = locationId === 'dark_caves';
      this.windFilter.frequency.setTargetAtTime(isCave ? 180 : 280 + gust * 220 + altBoost * 180, now, 0.35);
      this.windGain.gain.setTargetAtTime(isCave ? 0.018 : 0.038 + gust * 0.03 + altBoost * 0.035, now, 0.35);
    }

    if (this.waterGain) {
      const wave = 0.72 + Math.sin(elapsed * 0.9) * 0.28;
      this.waterGain.gain.setTargetAtTime(lakeProximity * 0.11 * wave, now, 0.25);
    }

    if (this.caveGain) {
      this.caveGain.gain.setTargetAtTime(locationId === 'dark_caves' ? 0.045 : 0, now, 0.5);
    }

    // Occasional soft distant birdsong in forest/lake/ridge
    if (locationId !== 'dark_caves') {
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 6.5 + Math.random() * 8.5;
        this.playBirdChirp();
      }
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 1900 + Math.random() * 900;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.2);

    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const vol = sprinting ? 0.14 : 0.085;

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 680 + Math.random() * 240;
      filter.Q.value = 1.2;
      gain.gain.setValueAtTime(vol * 1.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (surface === 'stone' || surface === 'cave' || surface === 'rock') {
      filter.type = 'highpass';
      filter.frequency.value = 920 + Math.random() * 260;
      gain.gain.setValueAtTime(vol * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 340 + Math.random() * 90;
      filter.Q.value = 2.4;
      gain.gain.setValueAtTime(vol * 1.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else {
      // Grass / dirt / sand soft crunch
      filter.type = 'bandpass';
      filter.frequency.value = 460 + Math.random() * 180;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(vol * 0.72, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    }

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.22);
  }

  public playLand(surface: SurfaceType, impact: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playFootstep(surface, true);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    g.gain.setValueAtTime(0.11 * impact, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDiscoveryChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33]; // G4, B4, D5 mystical fifths
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.11;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.06, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
      osc.connect(g).connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 1.5);
    });
  }

  public playAxeChop(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620 + Math.random() * 180;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.12, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter).connect(ng).connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.12);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = now + i * 0.06;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playFishSplash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, now);
    f.frequency.exponentialRampToValueAtTime(340, now + 0.34);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.4);
  }

  public playBuildPlace(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSwordSlash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.15);
    filter.Q.value = 1.8;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.01, now);
    ng.gain.linearRampToValueAtTime(0.15, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(filter).connect(ng).connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 0.2);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    og.gain.setValueAtTime(0.06, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(og).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playDemolish(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 0.18);
  }

  public playCreatureHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playPlayerHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
