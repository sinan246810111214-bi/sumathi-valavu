/**
 * Procedural 3D Spatial Web Audio API Engine for Sumathi Valavu.
 * Zero external audio file dependencies — 100% synthesized in real-time.
 */
export class SumathiAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // 3D Positional audio for Sumathi
  private sumathiPanner: PannerNode | null = null;
  private sumathiGain: GainNode | null = null;

  // Continuous ambient nodes
  private windFilter: BiquadFilterNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // Bike engine nodes (for Action Ending)
  private bikeOsc: OscillatorNode | null = null;
  private bikeSubOsc: OscillatorNode | null = null;
  private bikeGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private cricketTimer = 0;
  private ankletTimer = 0;
  private cryTimer = 2.5;
  private heartbeatTimer = 0;

  public init(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Pre-generate 2 seconds of white noise buffer for wind, footsteps, rustles
      const sampleRate = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Continuous Midnight Wind
      const ambientGain = ctx.createGain();
      ambientGain.gain.value = 0.24;
      ambientGain.connect(master);
      this.ambientGain = ambientGain;

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 1.6;
      this.windFilter = windFilter;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.28;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ambientGain);
      windSrc.start();

      // Subtle eerie sub-drone
      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'sine';
      droneOsc.frequency.value = 46;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.04;
      droneOsc.connect(droneGain);
      droneGain.connect(ambientGain);
      droneOsc.start();
      this.droneOsc = droneOsc;
      this.droneGain = droneGain;

      // 3D Positional Panner for Sumathi (Anklets + Wail)
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.5;
      panner.maxDistance = 45;
      panner.rolloffFactor = 1.25;
      panner.coneInnerAngle = 360;
      const sGain = ctx.createGain();
      sGain.gain.value = 0.9;
      panner.connect(sGain);
      sGain.connect(master);
      this.sumathiPanner = panner;
      this.sumathiGain = sGain;

      this.unlocked = true;
    } catch {
      // Headless or restricted audio contexts fail silently
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.85,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public pauseLoops(): void {
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    this.stopBikeEngine();
  }

  public resumeLoops(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.12);
    }
  }

  public updateListener(
    px: number,
    py: number,
    pz: number,
    fx: number,
    fy: number,
    fz: number
  ): void {
    if (!this.ctx || !this.unlocked) return;
    const l = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(px, now);
      l.positionY.setValueAtTime(py, now);
      l.positionZ.setValueAtTime(pz, now);
      l.forwardX.setValueAtTime(fx, now);
      l.forwardY.setValueAtTime(fy, now);
      l.forwardZ.setValueAtTime(fz, now);
      l.upX.setValueAtTime(0, now);
      l.upY.setValueAtTime(1, now);
      l.upZ.setValueAtTime(0, now);
    } else if (typeof l.setPosition === 'function') {
      l.setPosition(px, py, pz);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  public updateAmbientAndHorror(params: {
    dt: number;
    elapsed: number;
    dangerLevel: number;
    fear: number;
    sumathiActive: boolean;
    sumathiPos: { x: number; y: number; z: number };
    sumathiMoving: boolean;
    sumathiDist: number;
    dawnProgress: number;
  }): void {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const {
      dt,
      elapsed,
      dangerLevel,
      fear,
      sumathiActive,
      sumathiPos,
      sumathiMoving,
      sumathiDist,
      dawnProgress,
    } = params;
    const now = this.ctx.currentTime;

    // Wind gust modulation
    if (this.windFilter) {
      const freq =
        210 +
        Math.sin(elapsed * 0.45) * 90 +
        Math.sin(elapsed * 1.1) * 45 +
        dangerLevel * 180;
      this.windFilter.frequency.setTargetAtTime(freq, now, 0.15);
    }

    // Eerie drone intensity rises with horror danger, fades at dawn
    if (this.droneGain && this.droneOsc) {
      const targetDrone =
        Math.max(0, 1 - dawnProgress) *
        (0.03 + dangerLevel * 0.14 + (fear / 100) * 0.08);
      this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.2);
      this.droneOsc.frequency.setTargetAtTime(
        46 + dangerLevel * 14,
        now,
        0.2
      );
    }

    // Kerala midnight crickets (ചീവീടുകൾ) — silence eerily when Sumathi is super close!
    this.cricketTimer -= dt;
    if (this.cricketTimer <= 0 && dangerLevel < 0.65 && dawnProgress < 0.7) {
      this.playCricketChirp();
      this.cricketTimer = 0.35 + Math.random() * 0.9;
    }

    // Update 3D position of Sumathi
    if (this.sumathiPanner) {
      if (this.sumathiPanner.positionX) {
        this.sumathiPanner.positionX.setValueAtTime(sumathiPos.x, now);
        this.sumathiPanner.positionY.setValueAtTime(sumathiPos.y + 0.8, now);
        this.sumathiPanner.positionZ.setValueAtTime(sumathiPos.z, now);
      } else if (typeof this.sumathiPanner.setPosition === 'function') {
        this.sumathiPanner.setPosition(
          sumathiPos.x,
          sumathiPos.y + 0.8,
          sumathiPos.z
        );
      }
    }

    // Sumathi's 3D Positional Anklet Jingle (കൊലുസിന്റെ ശബ്ദം) & Wail (കരച്ചിൽ)
    if (sumathiActive && sumathiDist < 42 && dawnProgress < 0.3) {
      if (sumathiMoving) {
        this.ankletTimer -= dt;
        const interval = dangerLevel > 0.65 ? 0.36 : 0.72;
        if (this.ankletTimer <= 0) {
          this.playAnkletJingle(dangerLevel > 0.65 ? 1.0 : 0.7);
          this.ankletTimer = interval + Math.random() * 0.12;
        }
      }

      this.cryTimer -= dt;
      if (this.cryTimer <= 0 && sumathiDist < 34) {
        this.playEerieCry();
        this.cryTimer = 4.2 + Math.random() * 4.5;
      }
    }

    // Dynamic Heartbeat (ഹൃദയമിടിപ്പ്) driven by danger or high fear
    const stress = Math.max(dangerLevel, fear / 100);
    if (stress > 0.2 && dawnProgress < 0.5) {
      this.heartbeatTimer -= dt;
      const beatInterval = Math.max(0.36, 1.05 - stress * 0.65);
      if (this.heartbeatTimer <= 0) {
        this.playHeartbeat(Math.min(1, stress * 1.15));
        this.heartbeatTimer = beatInterval;
      }
    }
  }

  private playCricketChirp(): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 4100 + Math.random() * 750;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(baseFreq + 120, now + 0.04);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.095);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private playAnkletJingle(intensity: number): void {
    if (!this.ctx || !this.sumathiPanner) return;
    const now = this.ctx.currentTime;
    // Cluster of high metallic bell partials simulating traditional Kerala chilanka / kolusu
    const freqs = [3420, 4890, 6240, 7910];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sumathiPanner) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const offset = idx * 0.014;
      osc.frequency.setValueAtTime(
        f * (0.96 + Math.random() * 0.08),
        now + offset
      );
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(
        0.16 * intensity,
        now + offset + 0.012
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
      osc.connect(gain);
      gain.connect(this.sumathiPanner);
      osc.start(now + offset);
      osc.stop(now + offset + 0.26);
    });
  }

  private playEerieCry(): void {
    if (!this.ctx || !this.sumathiPanner) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(510 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 1.5);

    // Trembling sob vibrato
    lfo.frequency.value = 5.8;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Vocal formant bandpass
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 1.5);
    filter.Q.value = 5.5;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sumathiPanner);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.7);
    lfo.stop(now + 1.7);
  }

  private playHeartbeat(strength: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const thump = (startTime: number, peak: number, freq: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.frequency.exponentialRampToValueAtTime(34, startTime + 0.12);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + 0.18);
    };
    thump(now, 0.36 * strength, 72);
    thump(now + 0.14, 0.22 * strength, 60);
  }

  public playFootstep(onRoad: boolean, sprinting: boolean, crouched: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const pitchJitter = 0.92 + Math.random() * 0.16;
    filter.frequency.value = (onRoad ? 640 : 380) * pitchJitter;
    filter.Q.value = onRoad ? 1.8 : 1.1;

    const gain = this.ctx.createGain();
    const vol = crouched ? 0.045 : sprinting ? 0.22 : 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (onRoad ? 0.09 : 0.14));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.18);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1750 : 1250, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 950 : 620, now + 0.025);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playPickup(isClue: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isClue ? [440, 554.37, 659.25] : [523.25, 659.25];
    notes.forEach((n, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(n, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playHideRustle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1100;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random(), 0.3);
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Harsh dissonant shriek + sub-bass impact
    const freqs = [110, 466, 622, 932, 1380];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.75);
      gain.gain.setValueAtTime(idx === 0 ? 0.45 : 0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.85);
    });
  }

  public playLampIgnitionAndDawn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Warm golden major chord swell
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 4.7);
    });
  }

  public startBikeEngine(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.stopBikeEngine();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(42, now);

    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(21, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.35);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    sub.start(now);
    this.bikeOsc = osc;
    this.bikeSubOsc = sub;
    this.bikeGain = gain;
  }

  public updateBikeRev(speedRatio: number): void {
    if (!this.ctx || !this.bikeOsc || !this.bikeSubOsc) return;
    const now = this.ctx.currentTime;
    const base = 52 + speedRatio * 145;
    this.bikeOsc.frequency.setTargetAtTime(base, now, 0.08);
    this.bikeSubOsc.frequency.setTargetAtTime(base * 0.5, now, 0.08);
  }

  public stopBikeEngine(): void {
    try {
      if (this.bikeOsc) {
        this.bikeOsc.stop();
        this.bikeOsc.disconnect();
        this.bikeOsc = null;
      }
      if (this.bikeSubOsc) {
        this.bikeSubOsc.stop();
        this.bikeSubOsc.disconnect();
        this.bikeSubOsc = null;
      }
      if (this.bikeGain) {
        this.bikeGain.disconnect();
        this.bikeGain = null;
      }
    } catch {
      // Ignore already-stopped oscillators
    }
  }

  public dispose(): void {
    this.stopBikeEngine();
    try {
      if (this.droneOsc) this.droneOsc.stop();
      if (this.ctx) void this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
