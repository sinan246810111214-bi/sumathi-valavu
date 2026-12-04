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

export function computeDynamicAmbientMix(
  dangerLevel: number,
  dawnProgress = 0
): DynamicAmbientMix {
  const d = Math.max(0, Math.min(1, Number.isFinite(dangerLevel) ? dangerLevel : 0));
  const dawn = Math.max(0, Math.min(1, Number.isFinite(dawnProgress) ? dawnProgress : 0));
  const fullGameFactor = Math.max(0.8, 1 - dawn * 0.2);

  const whisperNorm = Math.max(0, (d - 0.06) / 0.94);
  const hauntingCurve = Math.pow(d, 1.2);
  const whisperCurve = Math.pow(whisperNorm, 1.15);

  return {
    danger: d,
    ambientMasterGain: (0.7 + d * 0.3) * fullGameFactor,
    baseWindGain: (0.8 + d * 0.2) * fullGameFactor,
    baseWindFreq: 210 + d * 240,
    baseWindQ: 1.4 + d * 1.6,
    hauntingWindGain: (0.2 + hauntingCurve * 0.6) * fullGameFactor,
    hauntingWindFreq: 420 + d * 360,
    hauntingWindQ: 6.5 + d * 7.5,
    hauntingMoanGain: hauntingCurve * 0.16 * fullGameFactor,
    hauntingMoanFreq: 185 + d * 115,
    whisperBedGain: whisperCurve * 0.54 * fullGameFactor,
    whisperFormantFreq: 1280 + d * 680,
    whisperPanRate: 0.24 + d * 0.68,
    whisperBurstVolume: (0.09 + Math.pow(d, 1.1) * 0.42) * fullGameFactor,
    whisperMinInterval: Math.max(1.1, 5.4 - d * 4.1),
    whisperMaxInterval: Math.max(2.2, 9.2 - d * 6.5),
  };
}

export interface PanicBreathingParams {
  active: boolean;
  panicIntensity: number;
  volume: number;
  pitchMultiplier: number;
  cycleIntervalSec: number;
  inhaleDurationSec: number;
  exhaleDurationSec: number;
  inhaleFreq: number;
  exhaleFreq: number;
  throatTensionFreq: number;
}

export function computePanicBreathingParams(
  fear: number,
  dawnProgress = 0
): PanicBreathingParams {
  const f = Math.max(0, Math.min(100, Number.isFinite(fear) ? fear : 0));
  const dawn = Math.max(0, Math.min(1, Number.isFinite(dawnProgress) ? dawnProgress : 0));
  const fullGameFactor = Math.max(0.45, 1 - dawn * 0.55);

  if (f <= 70) {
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
    volume: (0.16 + Math.pow(panic, 0.9) * 0.32) * fullGameFactor,
    pitchMultiplier: 1.0 + panic * 0.58,
    cycleIntervalSec: 1.32 - panic * 0.76,
    inhaleDurationSec: 0.42 - panic * 0.19,
    exhaleDurationSec: 0.52 - panic * 0.24,
    inhaleFreq: 780 + panic * 580,
    exhaleFreq: 520 + panic * 420,
    throatTensionFreq: 240 + panic * 150,
  };
}

export const HORROR_AUDIO_URLS = {
  ambientWindCrickets: 'https://files.catbox.moe/d979ss.mp3',
  heartbeat: 'https://files.catbox.moe/hne7jf.mp3',
  jumpscare: 'https://files.catbox.moe/ycddbw.mp3',
  anklet: 'https://files.catbox.moe/rorbb7.mp3',
  cryWhisper: 'https://files.catbox.moe/7lq5d8.mp3',
  gameOverVoice: 'https://files.catbox.moe/xxfdmf.mp3',
} as const;

export class SumathiAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private sumathiPanner: PannerNode | null = null;
  private sumathiGain: GainNode | null = null;
  private breathPanner: PannerNode | null = null;
  private breathBusGain: GainNode | null = null;

  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  private bikeOsc: OscillatorNode | null = null;
  private bikeSubOsc: OscillatorNode | null = null;
  private bikeGain: GainNode | null = null;

  private ambientAudio: HTMLAudioElement | null = null;
  private ankletAudio: HTMLAudioElement | null = null;
  private heartbeatAudio: HTMLAudioElement | null = null;
  private cryWhisperAudio: HTMLAudioElement | null = null;
  private jumpscareAudio: HTMLAudioElement | null = null;
  private gameOverVoiceAudio: HTMLAudioElement | null = null;
  private mp3Initialized = false;

  private muted = false;
  private unlocked = false;
  private loopsActive = true;
  private gameplayElapsed = 0;
  private currentDangerLevel = 0;
  private currentFear = 0;
  private currentDawnProgress = 0;
  private cryLeadCooldown = 0;
  private breathTimer = 0.2;

  private setupMp3Players(): void {
    if (this.mp3Initialized || typeof Audio === 'undefined') return;
    this.mp3Initialized = true;

    const createLoop = (url: string, initialVol = 1): HTMLAudioElement => {
      const el = new Audio(url);
      el.loop = true;
      el.preload = 'auto';
      el.volume = Math.max(0, Math.min(1, initialVol));
      return el;
    };

    const createOneShot = (url: string, vol: number): HTMLAudioElement => {
      const el = new Audio(url);
      el.loop = false;
      el.preload = 'auto';
      el.volume = Math.max(0, Math.min(1, vol));
      return el;
    };

    this.ambientAudio = createLoop(HORROR_AUDIO_URLS.ambientWindCrickets, 1);
    this.ankletAudio = createLoop(HORROR_AUDIO_URLS.anklet, 1);
    this.heartbeatAudio = createLoop(HORROR_AUDIO_URLS.heartbeat, 1);
    this.cryWhisperAudio = createOneShot(HORROR_AUDIO_URLS.cryWhisper, 0.92);
    this.jumpscareAudio = createOneShot(HORROR_AUDIO_URLS.jumpscare, 1);
    this.gameOverVoiceAudio = createOneShot(HORROR_AUDIO_URLS.gameOverVoice, 1);
  }

  private safePlay(el: HTMLAudioElement | null, restart = false): void {
    if (!el) return;
    if (restart) {
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }
    if (el.paused) {
      void el.play().catch(() => {
        // Handled cleanly on user interaction
      });
    }
  }

  private safePause(el: HTMLAudioElement | null): void {
    if (!el) return;
    if (!el.paused) {
      el.pause();
    }
  }

  private syncMp3Loops(): void {
    if (!this.mp3Initialized) return;

    if (this.muted || !this.loopsActive) {
      this.safePause(this.ambientAudio);
      this.safePause(this.ankletAudio);
      this.safePause(this.heartbeatAudio);
      return;
    }

    const mix = computeDynamicAmbientMix(
      this.currentDangerLevel,
      this.currentDawnProgress
    );

    // 1. Combined Wind + Crickets: plays at full loudness throughout the entire game
    if (this.ambientAudio) {
      this.ambientAudio.volume = 1;
      this.safePlay(this.ambientAudio);
    }

    // 2. Heartbeat: starts ONLY after 10 seconds of gameplay, standalone,
    // loud and scales higher as Sumathi / danger / fear gets closer
    if (this.heartbeatAudio) {
      if (this.gameplayElapsed >= 10) {
        const catchProximity = Math.max(mix.danger, this.currentFear / 100);
        const hbVol = Math.max(0.68, Math.min(1, 0.68 + catchProximity * 0.32));
        this.heartbeatAudio.volume = hbVol;
        this.safePlay(this.heartbeatAudio);
      } else {
        this.heartbeatAudio.volume = 0;
        this.safePause(this.heartbeatAudio);
      }
    }
  }

  public init(): void {
    this.setupMp3Players();
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.syncMp3Loops();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      this.unlocked = true;
      this.syncMp3Loops();
      return;
    }

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 1;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 16;
        comp.ratio.value = 4;
        comp.attack.value = 0.01;
        comp.release.value = 0.2;
        master.connect(comp);
        comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
      this.masterGain = master;

      const sampleRate = ctx.sampleRate;
      const whiteBuf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const whiteData = whiteBuf.getChannelData(0);
      for (let i = 0; i < whiteData.length; i++) {
        whiteData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = whiteBuf;

      const pinkBuf = ctx.createBuffer(1, sampleRate * 3, sampleRate);
      const pinkData = pinkBuf.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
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

      const ambientGain = ctx.createGain();
      ambientGain.gain.value = this.loopsActive ? 0.15 : 0;
      ambientGain.connect(master);
      this.ambientGain = ambientGain;

      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'sine';
      droneOsc.frequency.value = 46;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.02;
      droneOsc.connect(droneGain);
      droneGain.connect(ambientGain);
      droneOsc.start();
      this.droneOsc = droneOsc;
      this.droneGain = droneGain;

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
      this.syncMp3Loops();
    } catch {
      this.unlocked = true;
      this.syncMp3Loops();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 1,
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.cryWhisperAudio) {
      this.cryWhisperAudio.muted = muted;
    }
    if (this.jumpscareAudio) {
      this.jumpscareAudio.muted = muted;
    }
    if (this.gameOverVoiceAudio) {
      this.gameOverVoiceAudio.muted = muted;
    }
    this.syncMp3Loops();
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
    this.syncMp3Loops();
  }

  public resumeLoops(): void {
    this.setupMp3Players();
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
        mix.ambientMasterGain * 0.3,
        this.ctx.currentTime,
        0.12
      );
    }
    if (this.breathBusGain && this.ctx) {
      this.breathBusGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.08);
    }
    this.syncMp3Loops();
  }

  public setFearLevel(
    fear: number,
    dawnProgress = this.currentDawnProgress
  ): void {
    const prevFear = this.currentFear;
    const clampedFear = Math.max(0, Math.min(100, Number.isFinite(fear) ? fear : 0));
    this.currentFear = clampedFear;
    this.currentDawnProgress = Math.max(0, Math.min(1, dawnProgress));

    if (clampedFear > 70 && prevFear <= 70) {
      this.breathTimer = Math.min(this.breathTimer, 0.08);
    } else if (clampedFear <= 70) {
      this.breathTimer = 0.25;
    }
    this.syncMp3Loops();
  }

  public setDangerLevel(
    dangerLevel: number,
    dawnProgress = this.currentDawnProgress,
    _elapsed = 0
  ): void {
    const mix = computeDynamicAmbientMix(dangerLevel, dawnProgress);
    this.currentDangerLevel = mix.danger;
    this.currentDawnProgress = Math.max(0, Math.min(1, dawnProgress));
    this.syncMp3Loops();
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
    this.setupMp3Players();
    const {
      dt,
      elapsed,
      dangerLevel,
      fear,
      sumathiActive,
      sumathiPos,
      sumathiDist,
      dawnProgress,
    } = params;

    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    this.gameplayElapsed += safeDt;
    this.setFearLevel(fear, dawnProgress);
    this.setDangerLevel(dangerLevel, dawnProgress, elapsed);

    if (this.muted || !this.loopsActive) {
      this.safePause(this.ankletAudio);
      return;
    }

    const mix = computeDynamicAmbientMix(dangerLevel, dawnProgress);

    // Anklet / Kolusu: play raw downloaded MP3 unaltered
    if (this.ankletAudio) {
      if (sumathiActive && sumathiDist < 42) {
        this.ankletAudio.volume = 1;
        this.ankletAudio.playbackRate = 1;
        this.safePlay(this.ankletAudio);
      } else {
        this.safePause(this.ankletAudio);
      }
    }

    // Cry / Whisper: trigger 3 seconds BEFORE Sumathi arrives to offset the 3-4s silent intro
    if (this.cryLeadCooldown > 0) {
      this.cryLeadCooldown -= safeDt;
    }

    const sumathiApproachingEarly =
      sumathiActive && sumathiDist < 52 && sumathiDist >= 10;
    const dangerBuildingEarly = mix.danger >= 0.25;

    if (
      (sumathiApproachingEarly || dangerBuildingEarly) &&
      this.cryLeadCooldown <= 0
    ) {
      this.triggerCryWhisperEarly();
      this.cryLeadCooldown = 8.5;
    }

    if (this.ctx && this.unlocked) {
      const now = this.ctx.currentTime;
      if (this.droneGain && this.droneOsc) {
        const targetDrone = 0.015 + mix.danger * 0.04;
        this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.2);
        this.droneOsc.frequency.setTargetAtTime(46 + mix.danger * 14, now, 0.2);
      }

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
    }

    const breath = computePanicBreathingParams(fear, dawnProgress);
    if (breath.active) {
      this.breathTimer -= safeDt;
      if (this.breathTimer <= 0) {
        this.playHeavyBreathCycle(breath);
        this.breathTimer = breath.cycleIntervalSec * (0.94 + Math.random() * 0.12);
      }
    }
  }

  private triggerCryWhisperEarly(): void {
    this.setupMp3Players();
    if (!this.muted && this.cryWhisperAudio && this.cryWhisperAudio.paused) {
      this.cryWhisperAudio.volume = 0.92;
      this.safePlay(this.cryWhisperAudio, true);
    }
  }

  private playHeavyBreathCycle(params: PanicBreathingParams): void {
    if (!this.ctx || !this.pinkNoiseBuffer) return;
    const dest: AudioNode | null =
      this.breathPanner ?? this.breathBusGain ?? this.masterGain;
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
    } = params;

    const inSrc = this.ctx.createBufferSource();
    inSrc.buffer = this.pinkNoiseBuffer;
    inSrc.playbackRate.setValueAtTime(pitchMultiplier, now);

    const inFilter = this.ctx.createBiquadFilter();
    inFilter.type = 'bandpass';
    inFilter.frequency.setValueAtTime(inhaleFreq * 0.88, now);
    inFilter.frequency.exponentialRampToValueAtTime(
      inhaleFreq * 1.12,
      now + inhaleDurationSec
    );
    inFilter.Q.value = 3.2 + panicIntensity * 2.2;

    const inGain = this.ctx.createGain();
    inGain.gain.setValueAtTime(0.0001, now);
    inGain.gain.linearRampToValueAtTime(
      volume * 0.85,
      now + inhaleDurationSec * 0.42
    );
    inGain.gain.exponentialRampToValueAtTime(0.0001, now + inhaleDurationSec);

    inSrc.connect(inFilter);
    inFilter.connect(inGain);
    inGain.connect(dest);
    inSrc.start(now, Math.random() * 1.6, inhaleDurationSec + 0.04);

    const pauseGap = Math.max(0.035, 0.08 - panicIntensity * 0.04);
    const exStart = now + inhaleDurationSec + pauseGap;

    const exSrc = this.ctx.createBufferSource();
    exSrc.buffer = this.pinkNoiseBuffer;
    exSrc.playbackRate.setValueAtTime(pitchMultiplier * 0.96, exStart);

    const exFilter = this.ctx.createBiquadFilter();
    exFilter.type = 'bandpass';
    exFilter.frequency.setValueAtTime(exhaleFreq * 1.06, exStart);
    exFilter.frequency.exponentialRampToValueAtTime(
      Math.max(260, exhaleFreq * 0.82),
      exStart + exhaleDurationSec
    );
    exFilter.Q.value = 2.6 + panicIntensity * 1.6;

    const exGain = this.ctx.createGain();
    exGain.gain.setValueAtTime(0.0001, exStart);
    exGain.gain.linearRampToValueAtTime(volume, exStart + exhaleDurationSec * 0.22);
    exGain.gain.exponentialRampToValueAtTime(
      0.0001,
      exStart + exhaleDurationSec
    );

    exSrc.connect(exFilter);
    exFilter.connect(exGain);
    exGain.connect(dest);
    exSrc.start(exStart, Math.random() * 1.6, exhaleDurationSec + 0.05);
  }

  public playFootstep(onRoad: boolean, sprinting: boolean, crouched: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (onRoad ? 640 : 380) * (0.92 + Math.random() * 0.16);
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

  public playGameOverVoice(): void {
    this.setupMp3Players();
    if (!this.muted && this.gameOverVoiceAudio) {
      this.gameOverVoiceAudio.volume = 1;
      this.safePlay(this.gameOverVoiceAudio, true);
    }
  }

  public playJumpscare(): void {
    this.setupMp3Players();
    if (!this.muted) {
      if (this.gameOverVoiceAudio) {
        this.gameOverVoiceAudio.volume = 1;
        this.safePlay(this.gameOverVoiceAudio, true);
      } else if (this.jumpscareAudio) {
        this.jumpscareAudio.volume = 1;
        this.safePlay(this.jumpscareAudio, true);
      }
    }
  }

  public playLampIgnitionAndDawn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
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

  public playBikeDodgeWhoosh(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.3);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playBikeGrazeHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(135, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    thudGain.gain.setValueAtTime(0.36, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.4);

    const shriek = this.ctx.createOscillator();
    const shriekGain = this.ctx.createGain();
    shriek.type = 'sawtooth';
    shriek.frequency.setValueAtTime(680, now);
    shriek.frequency.exponentialRampToValueAtTime(310, now + 0.45);
    shriekGain.gain.setValueAtTime(0.14, now);
    shriekGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    shriek.connect(shriekGain);
    shriekGain.connect(this.masterGain);
    shriek.start(now);
    shriek.stop(now + 0.5);
  }

  public playBatScreech(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Rapid high-pitched echolocation screeches + leathery wing-flap burst
    const chirps = [0, 0.11, 0.23];
    chirps.forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const f0 = 3100 + idx * 320;
      osc.frequency.setValueAtTime(f0, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1450, now + offset + 0.085);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.11, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.095);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });

    if (this.noiseBuffer) {
      const flap = this.ctx.createBufferSource();
      flap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 1.6;
      const fGain = this.ctx.createGain();
      fGain.gain.setValueAtTime(0.0001, now);
      fGain.gain.linearRampToValueAtTime(0.24, now + 0.08);
      fGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      flap.connect(bp);
      bp.connect(fGain);
      fGain.connect(this.masterGain);
      flap.start(now, 0.2, 0.4);
    }
  }

  public playBikeCrashFlip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Heavy impact thud as motorcycle flips onto wet tar
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(150, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    thudGain.gain.setValueAtTime(0.55, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.55);

    // Metallic skid & asphalt scrape
    if (this.noiseBuffer) {
      const scrape = this.ctx.createBufferSource();
      scrape.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.95);
      bp.Q.value = 2.4;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.32, now + 0.06);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      scrape.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.masterGain);
      scrape.start(now, 0.1, 1.05);
    }
  }

  /**
   * Layered pistol/revolver crack + sub-bass blast + 3 staggered forest valley echoes.
   */
  public playGunshotWithEcho(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Primary low-end muzzle punch
    const punch = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(195, now);
    punch.frequency.exponentialRampToValueAtTime(34, now + 0.19);
    punchGain.gain.setValueAtTime(0.75, now);
    punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    punch.connect(punchGain);
    punchGain.connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.26);

    // 2. Sharp muzzle crack + 3 rolling Kerala forest valley echoes
    if (this.noiseBuffer) {
      const echoes = [
        { delay: 0, gain: 0.72, cutoff: 3400, dur: 0.24 },
        { delay: 0.28, gain: 0.3, cutoff: 1450, dur: 0.34 },
        { delay: 0.64, gain: 0.17, cutoff: 880, dur: 0.44 },
        { delay: 1.08, gain: 0.085, cutoff: 540, dur: 0.56 },
      ];
      for (const e of echoes) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(e.cutoff, now + e.delay);
        lp.frequency.exponentialRampToValueAtTime(
          Math.max(180, e.cutoff * 0.28),
          now + e.delay + e.dur
        );
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + e.delay);
        g.gain.linearRampToValueAtTime(e.gain, now + e.delay + 0.009);
        g.gain.exponentialRampToValueAtTime(0.0001, now + e.delay + e.dur);
        src.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);
        src.start(now + e.delay, Math.random() * 0.6, e.dur + 0.04);
      }
    }
  }

  /**
   * Dry empty-chamber metallic hammer click when firing with 0 loaded bullets.
   */
  public playDryFireClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.022);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /**
   * 3-stage metallic reload sequence: breech open -> brass shell clinks -> lock snap.
   */
  public playGunReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const clicks = [
      { t: 0.0, f0: 1120, f1: 680, dur: 0.055, vol: 0.16, type: 'triangle' as OscillatorType },
      { t: 0.24, f0: 2150, f1: 1680, dur: 0.065, vol: 0.14, type: 'sine' as OscillatorType },
      { t: 0.44, f0: 2380, f1: 1840, dur: 0.065, vol: 0.14, type: 'sine' as OscillatorType },
      { t: 0.72, f0: 1580, f1: 420, dur: 0.085, vol: 0.24, type: 'square' as OscillatorType },
    ];
    for (const c of clicks) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = c.type;
      osc.frequency.setValueAtTime(c.f0, now + c.t);
      osc.frequency.exponentialRampToValueAtTime(c.f1, now + c.t + c.dur);
      gain.gain.setValueAtTime(0.0001, now + c.t);
      gain.gain.linearRampToValueAtTime(c.vol, now + c.t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + c.t + c.dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + c.t);
      osc.stop(now + c.t + c.dur + 0.015);
    }
  }

  /**
   * Crisp brass cartridge clink when collecting 2-bullet pickups or the vintage gun.
   */
  public playBulletPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const tones = [
      { t: 0, f: 1860, dur: 0.14, vol: 0.15 },
      { t: 0.065, f: 2480, dur: 0.18, vol: 0.16 },
      { t: 0.13, f: 1480, dur: 0.16, vol: 0.12 },
    ];
    for (const tn of tones) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tn.f, now + tn.t);
      osc.frequency.exponentialRampToValueAtTime(tn.f * 0.88, now + tn.t + tn.dur);
      gain.gain.setValueAtTime(0.0001, now + tn.t);
      gain.gain.linearRampToValueAtTime(tn.vol, now + tn.t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tn.t + tn.dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + tn.t);
      osc.stop(now + tn.t + tn.dur + 0.02);
    }
  }

  /**
   * Subtle unsettling horror swell + heavy heartbeat double-thump when shining the
   * flashlight onto the abandoned haunted wooden corpse cart near the end of the road.
   */
  public playCorpseCartStinger(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Deep double heartbeat thump
    for (const offset of [0, 0.24]) {
      const thump = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(76, now + offset);
      thump.frequency.exponentialRampToValueAtTime(34, now + offset + 0.18);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.36, now + offset + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      thump.connect(g);
      g.connect(this.masterGain);
      thump.start(now + offset);
      thump.stop(now + offset + 0.24);
    }

    // Dissonant eerie bowed tension swell
    for (const freq of [146.83, 155.56]) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.7);
    }
  }

  /**
   * Supernatural wind-snap dodge whoosh when Sumathi evades an open frontal shot and lunges.
   */
  public playSumathiDodgeWhoosh(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.36);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /**
   * Banishment shriek fading into peaceful release when defeated from stealth cover.
   */
  public playSumathiBanishCry(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [780, 520, 392];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      osc.frequency.exponentialRampToValueAtTime(f * 0.42, now + 1.4);
      g.gain.setValueAtTime(0.0001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.12, now + i * 0.08 + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + 1.55);
    });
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
    this.gameplayElapsed = 0;
    [
      this.ambientAudio,
      this.ankletAudio,
      this.heartbeatAudio,
      this.cryWhisperAudio,
      this.jumpscareAudio,
      this.gameOverVoiceAudio,
    ].forEach((el) => {
      if (!el) return;
      el.pause();
      el.src = '';
    });
    this.ambientAudio = null;
    this.ankletAudio = null;
    this.heartbeatAudio = null;
    this.cryWhisperAudio = null;
    this.jumpscareAudio = null;
    this.gameOverVoiceAudio = null;
    this.mp3Initialized = false;

    if (this.droneOsc) {
      try {
        this.droneOsc.stop();
      } catch {
        // Ignore already-stopped oscillator
      }
    }
    try {
      if (this.ctx) void this.ctx.close();
    } catch {
      // Ignore close error
    }
    this.ctx = null;
    this.unlocked = false;
  }
}