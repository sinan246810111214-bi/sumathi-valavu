export interface DynamicAmbientMix {
  danger: number;
  ambientMasterGain: number;
  baseWindGain: number;
  baseWindFreq: number;
  baseWindQ: number;
  hauntingWindGain: number;
  hauntingWindFreq: number;
  hauntingWindQ: number;
  hauntingMoanGain: number;
  hauntingMoanFreq: number;
  whisperBedGain: number;
  whisperFormantFreq: number;
  whisperPanRate: number;
  whisperBurstVolume: number;
  whisperMinInterval: number;
  whisperMaxInterval: number;
}

/**
 * Pure perceptual mix curve mapping HUD `dangerLevel` (0..1) and `dawnProgress` (0..1)
 * to continuous haunting wind and spectral whisper intensities.
 */
export function computeDynamicAmbientMix(
  dangerLevel: number,
  dawnProgress = 0
): DynamicAmbientMix {
  const d = Math.max(0, Math.min(1, Number.isFinite(dangerLevel) ? dangerLevel : 0));
  const dawn = Math.max(0, Math.min(1, Number.isFinite(dawnProgress) ? dawnProgress : 0));
  const night = 1 - dawn;

  const whisperNorm = Math.max(0, (d - 0.06) / 0.94);
  const hauntingCurve = Math.pow(d, 1.2);
  const whisperCurve = Math.pow(whisperNorm, 1.15);

  return {
    danger: d,
    ambientMasterGain: (0.25 + d * 0.25) * Math.max(0.15, night),
    baseWindGain: (0.22 + d * 0.56) * night,
    baseWindFreq: 210 + d * 240,
    baseWindQ: 1.4 + d * 1.6,
    hauntingWindGain: (0.02 + hauntingCurve * 0.62) * night,
    hauntingWindFreq: 420 + d * 360,
    hauntingWindQ: 6.5 + d * 7.5,
    hauntingMoanGain: hauntingCurve * 0.16 * night,
    hauntingMoanFreq: 185 + d * 115,
    whisperBedGain: whisperCurve * 0.54 * night,
    whisperFormantFreq: 1280 + d * 680,
    whisperPanRate: 0.24 + d * 0.68,
    whisperBurstVolume:
      d >= 0.12 && night > 0.2 ? (0.09 + Math.pow(d, 1.1) * 0.42) * night : 0,
    whisperMinInterval: Math.max(1.1, 5.4 - d * 4.1),
    whisperMaxInterval: Math.max(2.2, 9.2 - d * 6.5),
  };
}

export interface PanicBreathingParams {
  active: boolean;
  panicIntensity: number; // 0..1 across fear (70..100]
  volume: number;
  pitchMultiplier: number;
  cycleIntervalSec: number;
  inhaleDurationSec: number;
  exhaleDurationSec: number;
  inhaleFreq: number;
  exhaleFreq: number;
  throatTensionFreq: number;
}

/**
 * Pure panic-breathing curve active when HUD `fear` exceeds 70%.
 * Accelerates breathing cadence, pitch, vocal-tract formant tension, and volume up to 100% fear.
 */
export function computePanicBreathingParams(
  fear: number,
  dawnProgress = 0
): PanicBreathingParams {
  const f = Math.max(0, Math.min(100, Number.isFinite(fear) ? fear : 0));
  const dawn = Math.max(0, Math.min(1, Number.isFinite(dawnProgress) ? dawnProgress : 0));
  const night = 1 - dawn;

  if (f <= 70 || dawn >= 0.5) {
    return {
      active: false,
      panicIntensity: 0,
      volume: 0,
      pitchMultiplier: 1,
      cycleIntervalSec: 1.4,
      inhaleDurationSec: 0.45,
      exhaleDurationSec: 0.55,
      inhaleFreq: 780,
      exhaleFreq: 520,
      throatTensionFreq: 240,
    };
  }

  const panic = Math.max(0, Math.min(1, (f - 70) / 30));
  return {
    active: true,
    panicIntensity: panic,
    volume: (0.16 + Math.pow(panic, 0.9) * 0.32) * night,
    pitchMultiplier: 1.0 + panic * 0.58,
    cycleIntervalSec: 1.32 - panic * 0.76,
    inhaleDurationSec: 0.42 - panic * 0.19,
    exhaleDurationSec: 0.52 - panic * 0.24,
    inhaleFreq: 780 + panic * 580,
    exhaleFreq: 520 + panic * 420,
    throatTensionFreq: 240 + panic * 150,
  };
}

/**
 * Procedural 3D Spatial Web Audio API Engine for Sumathi Valavu.
 * Zero external audio file dependencies — 100% synthesized in real-time.
 */
export class SumathiAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // 3D Positional audio for Sumathi & close-field localized player panic breathing
  private sumathiPanner: PannerNode | null = null;
  private sumathiGain: GainNode | null = null;
  private breathPanner: PannerNode | null = null;
  private breathBusGain: GainNode | null = null;

  // Continuous ambient layers (Base Midnight Wind + Haunting Howling Wind + Spectral Whispers + Sub-Drone)
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private hauntingWindSrc: AudioBufferSourceNode | null = null;
  private hauntingWindFilter: BiquadFilterNode | null = null;
  private hauntingWindGain: GainNode | null = null;
  private hauntingMoanOsc: OscillatorNode | null = null;
  private hauntingMoanLfo: OscillatorNode | null = null;
  private hauntingMoanGain: GainNode | null = null;

  private whisperBedSrc: AudioBufferSourceNode | null = null;
  private whisperFormant1: BiquadFilterNode | null = null;
  private whisperFormant2: BiquadFilterNode | null = null;
  private whisperBreathLfo: OscillatorNode | null = null;
  private whisperBedGain: GainNode | null = null;
  private whisperPanner: StereoPannerNode | null = null;

  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // Bike engine nodes (for Action Ending)
  private bikeOsc: OscillatorNode | null = null;
  private bikeSubOsc: OscillatorNode | null = null;
  private bikeGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private loopsActive = false;
  private currentDangerLevel = 0;
  private currentFear = 0;
  private currentDawnProgress = 0;
  private cricketTimer = 0;
  private ankletTimer = 0;
  private cryTimer = 2.5;
  private heartbeatTimer = 0;
  private whisperTimer = 2.4;
  private breathTimer = 0.2;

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
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.01;
        comp.release.value = 0.2;
        master.connect(comp);
        comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
      this.masterGain = master;

      // Pre-generate 2s white noise buffer (footsteps, rustles, crisp sibilants)
      const sampleRate = ctx.sampleRate;
      const whiteBuf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const whiteData = whiteBuf.getChannelData(0);
      for (let i = 0; i < whiteData.length; i++) {
        whiteData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = whiteBuf;

      // Pre-generate 3s pink noise buffer (organic wind, haunting gusts, breathy whispers)
      const pinkBuf = ctx.createBuffer(1, sampleRate * 3, sampleRate);
      const pinkData = pinkBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < pinkData.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      this.pinkNoiseBuffer = pinkBuf;

      // Master Ambient Bus
      const ambientGain = ctx.createGain();
      ambientGain.gain.value = this.loopsActive ? 0.25 : 0;
      ambientGain.connect(master);
      this.ambientGain = ambientGain;

      // --- Layer 1: Base Midnight Wind ---
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 210;
      windFilter.Q.value = 1.4;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.22;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ambientGain);
      windSrc.start();

      this.windSrc = windSrc;
      this.windFilter = windFilter;
      this.windGain = windGain;

      // --- Layer 2: Haunting Howling Wind (high-Q whistling gusts + eerie hollow moan) ---
      const hauntingWindSrc = ctx.createBufferSource();
      hauntingWindSrc.buffer = pinkBuf;
      hauntingWindSrc.loop = true;

      const hauntingWindFilter = ctx.createBiquadFilter();
      hauntingWindFilter.type = 'bandpass';
      hauntingWindFilter.frequency.value = 420;
      hauntingWindFilter.Q.value = 6.5;

      const hauntingWindGain = ctx.createGain();
      hauntingWindGain.gain.value = 0.02;

      hauntingWindSrc.connect(hauntingWindFilter);
      hauntingWindFilter.connect(hauntingWindGain);
      hauntingWindGain.connect(ambientGain);
      hauntingWindSrc.start(0, 0.7);

      const hauntingMoanOsc = ctx.createOscillator();
      hauntingMoanOsc.type = 'sine';
      hauntingMoanOsc.frequency.value = 185;

      const hauntingMoanLfo = ctx.createOscillator();
      hauntingMoanLfo.type = 'sine';
      hauntingMoanLfo.frequency.value = 0.32;
      const moanLfoDepth = ctx.createGain();
      moanLfoDepth.gain.value = 22;
      hauntingMoanLfo.connect(moanLfoDepth);
      moanLfoDepth.connect(hauntingMoanOsc.frequency);

      const hauntingMoanGain = ctx.createGain();
      hauntingMoanGain.gain.value = 0.0;

      hauntingMoanOsc.connect(hauntingMoanGain);
      hauntingMoanGain.connect(ambientGain);
      hauntingMoanOsc.start();
      hauntingMoanLfo.start();

      this.hauntingWindSrc = hauntingWindSrc;
      this.hauntingWindFilter = hauntingWindFilter;
      this.hauntingWindGain = hauntingWindGain;
      this.hauntingMoanOsc = hauntingMoanOsc;
      this.hauntingMoanLfo = hauntingMoanLfo;
      this.hauntingMoanGain = hauntingMoanGain;

      // --- Layer 3: Continuous Spectral Whisper Bed (dual vocal formant filters + breath LFO + stereo drift) ---
      const whisperBedSrc = ctx.createBufferSource();
      whisperBedSrc.buffer = whiteBuf;
      whisperBedSrc.loop = true;

      const whisperFormant1 = ctx.createBiquadFilter();
      whisperFormant1.type = 'bandpass';
      whisperFormant1.frequency.value = 1280;
      whisperFormant1.Q.value = 4.4;

      const whisperFormant2 = ctx.createBiquadFilter();
      whisperFormant2.type = 'bandpass';
      whisperFormant2.frequency.value = 2650;
      whisperFormant2.Q.value = 5.2;

      // Breath-like amplitude modulation so whispers inhale/exhale organically
      const whisperBreathGate = ctx.createGain();
      whisperBreathGate.gain.value = 0.65;
      const whisperBreathLfo = ctx.createOscillator();
      whisperBreathLfo.type = 'sine';
      whisperBreathLfo.frequency.value = 0.48;
      const whisperBreathDepth = ctx.createGain();
      whisperBreathDepth.gain.value = 0.35;
      whisperBreathLfo.connect(whisperBreathDepth);
      whisperBreathDepth.connect(whisperBreathGate.gain);

      const whisperBedGain = ctx.createGain();
      whisperBedGain.gain.value = 0.0;

      whisperBedSrc.connect(whisperFormant1);
      whisperBedSrc.connect(whisperFormant2);
      whisperFormant1.connect(whisperBreathGate);
      whisperFormant2.connect(whisperBreathGate);
      whisperBreathGate.connect(whisperBedGain);

      if (typeof ctx.createStereoPanner === 'function') {
        const whisperPanner = ctx.createStereoPanner();
        whisperPanner.pan.value = 0;
        whisperBedGain.connect(whisperPanner);
        whisperPanner.connect(ambientGain);
        this.whisperPanner = whisperPanner;
      } else {
        whisperBedGain.connect(ambientGain);
      }

      whisperBedSrc.start(0, 0.35);
      whisperBreathLfo.start();

      this.whisperBedSrc = whisperBedSrc;
      this.whisperFormant1 = whisperFormant1;
      this.whisperFormant2 = whisperFormant2;
      this.whisperBreathLfo = whisperBreathLfo;
      this.whisperBedGain = whisperBedGain;

      // --- Layer 4: Subtle Eerie Sub-Drone ---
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

      // Close-field localized 3D panner anchored to the player's mouth/chest for panicked heavy breathing
      const breathBus = ctx.createGain();
      breathBus.gain.value = this.loopsActive ? 1.0 : 0.0;
      breathBus.connect(master);
      this.breathBusGain = breathBus;

      const breathPanner = ctx.createPanner();
      breathPanner.panningModel = 'HRTF';
      breathPanner.distanceModel = 'inverse';
      breathPanner.refDistance = 0.25;
      breathPanner.maxDistance = 4;
      breathPanner.rolloffFactor = 1.0;
      breathPanner.coneInnerAngle = 360;
      breathPanner.connect(breathBus);
      this.breathPanner = breathPanner;

      this.unlocked = true;
      this.setDangerLevel(this.currentDangerLevel, this.currentDawnProgress, 0);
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
    this.loopsActive = false;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    if (this.breathBusGain && this.ctx) {
      this.breathBusGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
    this.stopBikeEngine();
  }

  public resumeLoops(): void {
    this.loopsActive = true;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ambientGain && this.ctx) {
      const mix = computeDynamicAmbientMix(
        this.currentDangerLevel,
        this.currentDawnProgress
      );
      this.ambientGain.gain.setTargetAtTime(
        mix.ambientMasterGain,
        this.ctx.currentTime,
        0.12
      );
    }
    if (this.breathBusGain && this.ctx) {
      this.breathBusGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Synchronizes the player's HUD `fear` value (0..100) for localized heavy breathing (>70%).
   */
  public setFearLevel(
    fear: number,
    dawnProgress = this.currentDawnProgress
  ): void {
    const prevFear = this.currentFear;
    const clampedFear = Math.max(0, Math.min(100, Number.isFinite(fear) ? fear : 0));
    this.currentFear = clampedFear;
    this.currentDawnProgress = Math.max(0, Math.min(1, dawnProgress));

    if (clampedFear > 70 && prevFear <= 70) {
      // Trigger the first heavy breath almost immediately upon crossing the 70% panic threshold
      this.breathTimer = Math.min(this.breathTimer, 0.08);
    } else if (clampedFear <= 70) {
      this.breathTimer = 0.25;
    }
  }

  /**
   * Synchronizes continuous haunting wind and spectral whisper layers directly to
   * the current HUD `dangerLevel` (0..1) and optional dawn fade (0..1).
   */
  public setDangerLevel(
    dangerLevel: number,
    dawnProgress = this.currentDawnProgress,
    elapsed = 0
  ): void {
    const prevDanger = this.currentDangerLevel;
    const mix = computeDynamicAmbientMix(dangerLevel, dawnProgress);
    this.currentDangerLevel = mix.danger;
    this.currentDawnProgress = Math.max(0, Math.min(1, dawnProgress));

    // If danger jumps upward sharply, shorten pending whisper timer so eerie whispers react promptly
    if (mix.danger - prevDanger > 0.15 && this.whisperTimer > mix.whisperMinInterval) {
      this.whisperTimer = mix.whisperMinInterval * 0.5;
    }

    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;

    if (this.ambientGain && this.loopsActive) {
      this.ambientGain.gain.setTargetAtTime(mix.ambientMasterGain, now, 0.18);
    }

    // Layer 1: Midnight Wind swells in gain, pitch, and gust turbulence with dangerLevel
    if (this.windFilter && this.windGain) {
      const gustMod =
        Math.sin(elapsed * 0.45) * (75 + mix.danger * 65) +
        Math.sin(elapsed * 1.15) * (35 + mix.danger * 45);
      this.windFilter.frequency.setTargetAtTime(
        Math.max(120, mix.baseWindFreq + gustMod),
        now,
        0.15
      );
      this.windFilter.Q.setTargetAtTime(mix.baseWindQ, now, 0.18);
      this.windGain.gain.setTargetAtTime(mix.baseWindGain, now, 0.18);
    }

    // Layer 2: Haunting Howling Wind & hollow canyon moan
    if (this.hauntingWindFilter && this.hauntingWindGain) {
      const howlSweep =
        Math.sin(elapsed * 0.62) * (95 + mix.danger * 110) +
        Math.cos(elapsed * 1.42) * (40 + mix.danger * 55);
      this.hauntingWindFilter.frequency.setTargetAtTime(
        Math.max(240, mix.hauntingWindFreq + howlSweep),
        now,
        0.16
      );
      this.hauntingWindFilter.Q.setTargetAtTime(mix.hauntingWindQ, now, 0.18);
      this.hauntingWindGain.gain.setTargetAtTime(mix.hauntingWindGain, now, 0.18);
    }

    if (this.hauntingMoanOsc && this.hauntingMoanGain) {
      const moanDrift = Math.sin(elapsed * 0.37) * 18;
      this.hauntingMoanOsc.frequency.setTargetAtTime(
        mix.hauntingMoanFreq + moanDrift,
        now,
        0.2
      );
      this.hauntingMoanGain.gain.setTargetAtTime(mix.hauntingMoanGain, now, 0.22);
    }

    // Layer 3: Continuous Spectral Whisper Bed + circling stereo pan
    if (this.whisperBedGain && this.whisperFormant1 && this.whisperFormant2) {
      const formantSweep = Math.sin(elapsed * 0.85) * 210;
      this.whisperFormant1.frequency.setTargetAtTime(
        Math.max(800, mix.whisperFormantFreq + formantSweep),
        now,
        0.14
      );
      this.whisperFormant2.frequency.setTargetAtTime(
        Math.max(1600, mix.whisperFormantFreq * 1.95 - formantSweep * 0.8),
        now,
        0.14
      );
      this.whisperBedGain.gain.setTargetAtTime(mix.whisperBedGain, now, 0.18);
    }

    if (this.whisperPanner) {
      const pan = Math.sin(elapsed * mix.whisperPanRate * Math.PI * 2) * 0.82;
      this.whisperPanner.pan.setTargetAtTime(pan, now, 0.15);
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

    // Keep close-field heavy breathing panner localized right in front/below the player's face
    if (this.breathPanner) {
      const bx = px + fx * 0.16;
      const by = py - 0.14;
      const bz = pz + fz * 0.16;
      if (this.breathPanner.positionX) {
        this.breathPanner.positionX.setValueAtTime(bx, now);
        this.breathPanner.positionY.setValueAtTime(by, now);
        this.breathPanner.positionZ.setValueAtTime(bz, now);
      } else if (typeof this.breathPanner.setPosition === 'function') {
        this.breathPanner.setPosition(bx, by, bz);
      }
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

    // Continuous dynamic haunting wind & spectral whisper bed modulation
    this.setDangerLevel(dangerLevel, dawnProgress, elapsed);
    const mix = computeDynamicAmbientMix(dangerLevel, dawnProgress);

    // Intermittent directional ghost whisper phrases that grow louder & more frequent with dangerLevel
    if (mix.whisperBurstVolume > 0 && this.loopsActive) {
      this.whisperTimer -= dt;
      if (this.whisperTimer <= 0) {
        this.playSpectralWhisper(mix.whisperBurstVolume, mix.danger);
        const span = Math.max(0.2, mix.whisperMaxInterval - mix.whisperMinInterval);
        this.whisperTimer = mix.whisperMinInterval + Math.random() * span;
      }
    } else {
      this.whisperTimer = Math.min(this.whisperTimer, 1.4);
    }

    // Eerie drone intensity rises with horror danger, fades at dawn
    if (this.droneGain && this.droneOsc) {
      const targetDrone =
        Math.max(0, 1 - dawnProgress) *
        (0.03 + mix.danger * 0.15 + (fear / 100) * 0.08);
      this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.2);
      this.droneOsc.frequency.setTargetAtTime(
        46 + mix.danger * 14,
        now,
        0.2
      );
    }

    // Kerala midnight crickets (ചീവീടുകൾ) — silence eerily when Sumathi is super close!
    this.cricketTimer -= dt;
    if (this.cricketTimer <= 0 && mix.danger < 0.65 && dawnProgress < 0.7) {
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
        const interval = mix.danger > 0.65 ? 0.36 : 0.72;
        if (this.ankletTimer <= 0) {
          this.playAnkletJingle(mix.danger > 0.65 ? 1.0 : 0.7);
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
    const stress = Math.max(mix.danger, fear / 100);
    if (stress > 0.2 && dawnProgress < 0.5) {
      this.heartbeatTimer -= dt;
      const beatInterval = Math.max(0.36, 1.05 - stress * 0.65);
      if (this.heartbeatTimer <= 0) {
        this.playHeartbeat(Math.min(1, stress * 1.15));
        this.heartbeatTimer = beatInterval;
      }
    }

    // Localized Panicked Heavy Breathing when HUD fear exceeds 70%
    this.setFearLevel(fear, dawnProgress);
    const breath = computePanicBreathingParams(fear, dawnProgress);
    if (breath.active && this.loopsActive) {
      this.breathTimer -= dt;
      if (this.breathTimer <= 0) {
        this.playHeavyBreathCycle(breath);
        this.breathTimer = breath.cycleIntervalSec * (0.94 + Math.random() * 0.12);
      }
    }
  }

  /**
   * Synthesizes a localized panicked inhale + ragged exhale breath cycle anchored to the player's
   * close-field 3D panner, accelerating in pitch, vocal-tract tension, and volume above 70% fear.
   */
  private playHeavyBreathCycle(params: PanicBreathingParams): void {
    if (!this.ctx || !this.pinkNoiseBuffer || !this.noiseBuffer) return;
    const dest: AudioNode | null = this.breathPanner ?? this.breathBusGain ?? this.masterGain;
    if (!dest) return;

    const now = this.ctx.currentTime;
    const {
      panicIntensity,
      volume,
      pitchMultiplier,
      inhaleDurationSec,
      exhaleDurationSec,
      inhaleFreq,
      exhaleFreq,
      throatTensionFreq,
    } = params;

    // Subtle organic stereo sway per breath so hyperventilation feels claustrophobic & intimate
    let cycleDest: AudioNode = dest;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const sway = this.ctx.createStereoPanner();
      const offset = (Math.random() - 0.5) * 0.22;
      sway.pan.setValueAtTime(offset, now);
      sway.pan.linearRampToValueAtTime(
        -offset * 0.7,
        now + inhaleDurationSec + exhaleDurationSec
      );
      sway.connect(dest);
      cycleDest = sway;
    }

    // --- 1. Sharp Panicked Inhale (Gasp) ---
    const inSrc = this.ctx.createBufferSource();
    inSrc.buffer = this.pinkNoiseBuffer;
    inSrc.playbackRate.setValueAtTime(pitchMultiplier, now);

    const inFormant1 = this.ctx.createBiquadFilter();
    inFormant1.type = 'bandpass';
    inFormant1.frequency.setValueAtTime(inhaleFreq * 0.88, now);
    inFormant1.frequency.exponentialRampToValueAtTime(
      inhaleFreq * 1.12,
      now + inhaleDurationSec
    );
    inFormant1.Q.value = 3.2 + panicIntensity * 2.2;

    const inFormant2 = this.ctx.createBiquadFilter();
    inFormant2.type = 'bandpass';
    inFormant2.frequency.setValueAtTime(inhaleFreq * 1.85, now);
    inFormant2.Q.value = 4.2;

    const inGain = this.ctx.createGain();
    inGain.gain.setValueAtTime(0.0001, now);
    inGain.gain.linearRampToValueAtTime(
      volume * 0.9,
      now + inhaleDurationSec * 0.42
    );
    inGain.gain.exponentialRampToValueAtTime(0.0001, now + inhaleDurationSec);

    inSrc.connect(inFormant1);
    inSrc.connect(inFormant2);
    inFormant1.connect(inGain);
    inFormant2.connect(inGain);
    inGain.connect(cycleDest);
    inSrc.start(now, Math.random() * 1.6, inhaleDurationSec + 0.04);

    // Subtle vocal-tract catch / gasping pitch tension during intense panic
    if (panicIntensity > 0.25) {
      const gaspOsc = this.ctx.createOscillator();
      const gaspFilter = this.ctx.createBiquadFilter();
      const gaspGain = this.ctx.createGain();
      gaspOsc.type = 'triangle';
      gaspOsc.frequency.setValueAtTime(throatTensionFreq, now);
      gaspOsc.frequency.exponentialRampToValueAtTime(
        throatTensionFreq * 1.22,
        now + inhaleDurationSec * 0.85
      );
      gaspFilter.type = 'bandpass';
      gaspFilter.frequency.value = throatTensionFreq * 1.6;
      gaspFilter.Q.value = 3.0;
      gaspGain.gain.setValueAtTime(0.0001, now);
      gaspGain.gain.linearRampToValueAtTime(
        volume * 0.14 * panicIntensity,
        now + inhaleDurationSec * 0.35
      );
      gaspGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + inhaleDurationSec * 0.95
      );
      gaspOsc.connect(gaspFilter);
      gaspFilter.connect(gaspGain);
      gaspGain.connect(cycleDest);
      gaspOsc.start(now);
      gaspOsc.stop(now + inhaleDurationSec);
    }

    // --- 2. Ragged Panicked Exhale ---
    const pauseGap = Math.max(0.035, 0.08 - panicIntensity * 0.04);
    const exStart = now + inhaleDurationSec + pauseGap;

    const exSrc = this.ctx.createBufferSource();
    exSrc.buffer = this.pinkNoiseBuffer;
    exSrc.playbackRate.setValueAtTime(pitchMultiplier * 0.96, exStart);

    const exFormant = this.ctx.createBiquadFilter();
    exFormant.type = 'bandpass';
    exFormant.frequency.setValueAtTime(exhaleFreq * 1.06, exStart);
    exFormant.frequency.exponentialRampToValueAtTime(
      Math.max(260, exhaleFreq * 0.82),
      exStart + exhaleDurationSec
    );
    exFormant.Q.value = 2.6 + panicIntensity * 1.6;

    const exAir = this.ctx.createBiquadFilter();
    exAir.type = 'bandpass';
    exAir.frequency.setValueAtTime(exhaleFreq * 2.1, exStart);
    exAir.Q.value = 3.6;

    const exGain = this.ctx.createGain();
    exGain.gain.setValueAtTime(0.0001, exStart);
    exGain.gain.linearRampToValueAtTime(
      volume,
      exStart + exhaleDurationSec * 0.22
    );
    exGain.gain.linearRampToValueAtTime(
      volume * 0.62,
      exStart + exhaleDurationSec * 0.58
    );
    exGain.gain.exponentialRampToValueAtTime(
      0.0001,
      exStart + exhaleDurationSec
    );

    exSrc.connect(exFormant);
    exSrc.connect(exAir);
    exFormant.connect(exGain);
    exAir.connect(exGain);
    exGain.connect(cycleDest);
    exSrc.start(exStart, Math.random() * 1.6, exhaleDurationSec + 0.05);
  }

  /**
   * Synthesizes a multi-syllable hushed spectral whisper panned left or right near the ear.
   */
  private playSpectralWhisper(volume: number, danger: number): void {
    if (!this.ctx || !this.ambientGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const syllables = danger > 0.55 ? 3 : 2;
    const startPan = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.45);
    const endPan = startPan * (0.35 + Math.random() * 0.5);

    let dest: AudioNode = this.ambientGain;
    let panner: StereoPannerNode | null = null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(startPan, now);
      panner.pan.linearRampToValueAtTime(endPan, now + syllables * 0.34);
      panner.connect(this.ambientGain);
      dest = panner;
    }

    let cursor = now;
    for (let s = 0; s < syllables; s++) {
      const dur = 0.24 + Math.random() * 0.18;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      // Primary sibilant vocal formant filter
      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      const fStart = 1450 + Math.random() * 950;
      const fEnd = Math.max(900, fStart - (260 + Math.random() * 340));
      formant.frequency.setValueAtTime(fStart, cursor);
      formant.frequency.exponentialRampToValueAtTime(fEnd, cursor + dur);
      formant.Q.value = 5.5 + danger * 3.0;

      // Secondary airy high-shelf hiss
      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'highpass';
      airFilter.frequency.value = 950;

      const gain = this.ctx.createGain();
      const peak = volume * (s === 0 ? 1.0 : 0.82);
      gain.gain.setValueAtTime(0.0001, cursor);
      gain.gain.linearRampToValueAtTime(peak, cursor + dur * 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

      src.connect(airFilter);
      airFilter.connect(formant);
      formant.connect(gain);
      gain.connect(dest);

      src.start(cursor, Math.random() * 1.1, dur + 0.04);

      // Subtle eerie breathy pitch shadow on higher danger levels
      if (danger > 0.35 && s === syllables - 1) {
        const breathOsc = this.ctx.createOscillator();
        const breathGain = this.ctx.createGain();
        breathOsc.type = 'sine';
        breathOsc.frequency.setValueAtTime(340 + Math.random() * 90, cursor);
        breathOsc.frequency.exponentialRampToValueAtTime(240, cursor + dur * 1.2);
        breathGain.gain.setValueAtTime(0.0001, cursor);
        breathGain.gain.linearRampToValueAtTime(peak * 0.14, cursor + dur * 0.3);
        breathGain.gain.exponentialRampToValueAtTime(0.0001, cursor + dur * 1.25);
        breathOsc.connect(breathGain);
        breathGain.connect(dest);
        breathOsc.start(cursor);
        breathOsc.stop(cursor + dur * 1.3);
      }

      cursor += dur + 0.06 + Math.random() * 0.08;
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
    this.loopsActive = false;
    const stopSafe = (node: { stop: () => void } | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // ignore already-stopped nodes
      }
    };
    stopSafe(this.windSrc);
    stopSafe(this.hauntingWindSrc);
    stopSafe(this.hauntingMoanOsc);
    stopSafe(this.hauntingMoanLfo);
    stopSafe(this.whisperBedSrc);
    stopSafe(this.whisperBreathLfo);
    stopSafe(this.droneOsc);
    try {
      if (this.ctx) void this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
