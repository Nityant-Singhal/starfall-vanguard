// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import type { AnyWeaponId, SimEvent } from '../sim/types';

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

/** Zero-asset Web Audio API synthesizer with graceful fallback when blocked/unavailable. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private ambientOn = true;
  private ambientTimer: number | null = null;
  private ambientStep = 0;
  private lastShotAt = 0;
  private lastHitAt = 0;
  private lastXpAt = 0;

  constructor(muted = false, ambientOn = true) {
    this.muted = muted;
    this.ambientOn = ambientOn;
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.36;
        this.masterGain.connect(this.ctx.destination);
        this.buildNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.syncAmbientLoop();
    } catch {
      // Ignore blocked audio contexts cleanly
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
    this.syncAmbientLoop();
  }

  public setAmbient(on: boolean): void {
    this.ambientOn = on;
    this.syncAmbientLoop();
  }

  private syncAmbientLoop(): void {
    const shouldPlay = this.ambientOn && !this.muted && this.ctx && this.ctx.state === 'running';
    if (shouldPlay && this.ambientTimer === null) {
      const notes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 130.81];
      this.ambientTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.muted || !this.ambientOn) return;
        const now = this.ctx.currentTime;
        const freq = notes[this.ambientStep % notes.length]!;
        this.ambientStep += 1;

        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.065, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.36);
      }, 380);
    } else if (!shouldPlay && this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  public dispose(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  public handleEvents(events: readonly SimEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      switch (ev.type) {
        case 'shoot':
          this.playShoot(ev.weapon);
          break;
        case 'hit':
          this.playHit(ev.crit);
          break;
        case 'zap':
          this.playZap();
          break;
        case 'explosion':
          this.playExplosion(ev.large);
          break;
        case 'xp':
          this.playXp(ev.streak);
          break;
        case 'levelup':
          this.playLevelUp();
          break;
        case 'evolution':
          this.playEvolution();
          break;
        case 'dash':
          this.playDash();
          break;
        case 'ult':
          this.playUlt();
          break;
        case 'boss_spawn':
          this.playBossSpawn();
          break;
        case 'boss_kill':
          this.playExplosion(true);
          this.playEvolution();
          break;
        case 'player_hit':
          this.playPlayerHit();
          break;
        case 'victory':
          this.playVictory();
          break;
        case 'gameover':
          this.playGameOver();
          break;
        case 'pickup':
          this.playPickup();
          break;
      }
    }
  }

  private get ready(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    const r = this.ready;
    if (!r) return;
    const now = r.ctx.currentTime + delay;
    const osc = r.ctx.createOscillator();
    const gain = r.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(r.out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, freq: number, q: number, volume: number): void {
    const r = this.ready;
    if (!r || !this.noiseBuffer) return;
    const now = r.ctx.currentTime;
    const src = r.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;
    const gain = r.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(r.out);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.tone('sine', 640, 880, 0.055, 0.14);
  }

  public playShoot(weapon: AnyWeaponId | 'ult'): void {
    const nowMs = performance.now();
    if (nowMs - this.lastShotAt < 70) return;
    this.lastShotAt = nowMs;

    if (weapon === 'rail_lance') {
      this.tone('sawtooth', 920, 210, 0.18, 0.16);
      this.noise(0.11, 2200, 1.8, 0.12);
    } else if (weapon === 'nova_mortar' || weapon === 'supernova_barrage') {
      this.tone('triangle', 220, 85, 0.14, 0.18);
    } else if (weapon === 'gravity_well') {
      this.tone('sine', 300, 120, 0.28, 0.15);
    } else if (weapon === 'boomerang_chakram') {
      this.tone('triangle', 480, 740, 0.09, 0.12);
    } else {
      this.tone('triangle', 680 + Math.random() * 140, 240, 0.065, 0.095);
    }
  }

  public playHit(crit: boolean): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHitAt < 45) return;
    this.lastHitAt = nowMs;
    if (crit) {
      this.tone('square', 920, 1480, 0.075, 0.12);
      this.noise(0.05, 3400, 2.5, 0.08);
    } else {
      this.tone('triangle', 260, 150, 0.04, 0.06);
    }
  }

  public playZap(): void {
    this.tone('sawtooth', 1200, 320, 0.09, 0.11);
    this.noise(0.07, 4200, 2.2, 0.09);
  }

  public playExplosion(large: boolean): void {
    this.tone('sine', large ? 130 : 170, 34, large ? 0.42 : 0.24, large ? 0.34 : 0.2);
    this.noise(large ? 0.38 : 0.2, large ? 480 : 780, 0.9, large ? 0.26 : 0.16);
  }

  public playXp(streak: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastXpAt < 50) return;
    this.lastXpAt = nowMs;
    const freq = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.floor(streak / 2))]!;
    this.tone('sine', freq, freq * 1.03, 0.11, 0.11);
  }

  public playPickup(): void {
    this.tone('sine', 523.25, 783.99, 0.14, 0.16);
    this.tone('sine', 783.99, 1046.5, 0.18, 0.14, 0.06);
  }

  public playLevelUp(): void {
    const arp = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    arp.forEach((f, idx) => this.tone('triangle', f, f, 0.28, 0.18, idx * 0.055));
  }

  public playEvolution(): void {
    const chord = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    chord.forEach((f, idx) => this.tone('sawtooth', f * 0.5, f, 0.45, 0.12, idx * 0.06));
  }

  public playDash(): void {
    this.noise(0.16, 1600, 1.4, 0.19);
    this.tone('sine', 420, 180, 0.12, 0.14);
  }

  public playUlt(): void {
    this.tone('sawtooth', 160, 620, 0.42, 0.18);
    this.tone('triangle', 320, 960, 0.5, 0.16, 0.05);
    this.noise(0.32, 1200, 1.1, 0.15);
  }

  public playBossSpawn(): void {
    this.tone('sawtooth', 92, 74, 0.55, 0.28);
    this.tone('sawtooth', 110, 68, 0.65, 0.25, 0.35);
    this.noise(0.4, 240, 1.2, 0.15);
  }

  public playPlayerHit(): void {
    this.tone('square', 165, 62, 0.16, 0.24);
    this.noise(0.11, 520, 1.3, 0.18);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => this.tone('triangle', f, f, 0.5, 0.22, idx * 0.11));
  }

  public playGameOver(): void {
    const notes = [329.63, 293.66, 246.94, 196.0];
    notes.forEach((f, idx) => this.tone('triangle', f, f * 0.94, 0.42, 0.18, idx * 0.13));
  }
}
