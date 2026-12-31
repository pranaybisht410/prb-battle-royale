export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private sfxVolume = 0.85;
  private shieldOsc: OscillatorNode | null = null;
  private shieldGain: GainNode | null = null;
  private lastZoneAlarmTime = 0;

  constructor(muted = false) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : this.sfxVolume;
    }
    if (muted) {
      this.stopShieldHum();
    }
  }

  public setVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.value = this.sfxVolume;
    }
  }

  private out(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.sfxVolume;
      this.masterGain.connect(this.ctx.destination);
      // Pre-build 1.5s white noise buffer for gunfire & explosions
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    } catch {
      this.ctx = null;
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public playArShot(volume = 0.28): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Sharp crack noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + Math.random() * 350, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.085);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + 0.12);

    // Low mechanical punch
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(volume * 0.9, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(punchGain);
    punchGain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSniperShot(volume = 0.42): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Massive muzzle crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3800, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.48);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + 0.58);

    // Deep chest boom
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 380;
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(volume * 0.85, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(lowFilter);
    lowFilter.connect(boomGain);
    boomGain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.32);

    // Metallic bolt tail
    const bolt = ctx.createOscillator();
    bolt.type = 'square';
    bolt.frequency.setValueAtTime(720, now + 0.19);
    bolt.frequency.exponentialRampToValueAtTime(420, now + 0.26);
    const boltGain = ctx.createGain();
    boltGain.gain.setValueAtTime(0.001, now);
    boltGain.gain.setValueAtTime(volume * 0.12, now + 0.19);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    bolt.connect(boltGain);
    boltGain.connect(this.out(ctx));
    bolt.start(now + 0.18);
    bolt.stop(now + 0.3);
  }

  public playHitMarker(isHeadshot = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 1950 : 1200, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 880 : 620, now + 0.055);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isHeadshot ? 0.22 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playKillConfirm(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [660, 880, 1320];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const t = now + i * 0.05;
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playReload(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 480].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const t = now + idx * 0.11;
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  public playDash(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.42);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + 0.46);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.22);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(og);
    og.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public startShieldHum(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.stopShieldHum();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 12;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.15);

    osc.connect(gain);
    gain.connect(this.out(ctx));
    osc.start(now);
    lfo.start(now);

    this.shieldOsc = osc;
    this.shieldGain = gain;
    // Also stop LFO cleanly when osc stops
    osc.onended = () => {
      try {
        lfo.stop();
      } catch {
        // noop
      }
    };
  }

  public stopShieldHum(): void {
    if (this.shieldOsc && this.shieldGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.shieldGain.gain.cancelScheduledValues(now);
        this.shieldGain.gain.setValueAtTime(this.shieldGain.gain.value, now);
        this.shieldGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        this.shieldOsc.stop(now + 0.18);
      } catch {
        // noop
      }
    }
    this.shieldOsc = null;
    this.shieldGain = null;
  }

  public playShieldDeflect(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(1800, now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playDroneCall(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1175, 1568].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const t = now + i * 0.09;
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  public playExplosion(volume = 0.45): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 0.72);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + 0.8);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    const og = ctx.createGain();
    og.gain.setValueAtTime(volume * 0.9, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(og);
    og.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playLootPickup(isHeal = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = isHeal ? [523, 659, 784] : [587, 880];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = isHeal ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.06;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playZoneAlarm(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastZoneAlarmTime < 1.35) return;
    this.lastZoneAlarmTime = now;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.25);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playVictory(): void {
    this.stopShieldHum();
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Triumphant brass-like chord progression
    const seq = [
      { f: 523.25, t: 0, d: 0.18 },
      { f: 659.25, t: 0.14, d: 0.18 },
      { f: 783.99, t: 0.28, d: 0.22 },
      { f: 1046.5, t: 0.44, d: 0.65 },
      { f: 783.99, t: 0.44, d: 0.65 },
      { f: 659.25, t: 0.44, d: 0.65 },
    ];
    seq.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = n.f;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      const g = ctx.createGain();
      const start = now + n.t;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + n.d);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.out(ctx));
      osc.start(start);
      osc.stop(start + n.d + 0.02);
    });
  }

  public playDefeat(): void {
    this.stopShieldHum();
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [329.63, 293.66, 246.94, 196.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const start = now + i * 0.18;
      g.gain.setValueAtTime(0.12, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playPlayerHit(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playUnlock(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.055;
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playSpinWin(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.07;
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playCoinShower(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chimeNotes = [987.77, 1318.5, 1567.98, 1760, 2093, 1567.98, 2349.32, 2637.02];
    chimeNotes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = ctx.createGain();
      const t = now + i * 0.055;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playEmoteChime(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.065;
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playShotgunShot(volume = 0.44): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.28);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + 0.34);

    const boom = ctx.createOscillator();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(110, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.2);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(volume * 0.72, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    boom.connect(bg);
    bg.connect(this.out(ctx));
    boom.start(now);
    boom.stop(now + 0.24);
  }

  public playKnockdown(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 210].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.14;
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playRevive(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.08;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCalloutPing(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [784, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t = now + i * 0.055;
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }
}
