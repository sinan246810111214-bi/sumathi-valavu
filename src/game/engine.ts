import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SumathiAudioEngine } from './audio';
import {
  clampToPlayableCorridor,
  getGroundHeight,
  getLandmarkForMeter,
  getRoadCenter,
  getRoadElevation,
  getRoadTangent,
  projectWorldToRoad,
  ROAD_HALF_WIDTH,
  roadToWorld,
  TOTAL_ROAD_METERS,
} from './roadCurve';
import {
  canLightStoneLamp,
  canRepairBike,
  CLUE_LORE,
  countClues,
  evaluateIllusionTrap,
  evaluateSumathiBehavior,
  getObjectiveHint,
  isStandardEscapeReached,
  ITEM_CATALOG,
  updateBatteryAndFlicker,
  updateFearMeter,
  updateStamina,
} from './rules';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  ClueLore,
  DeathReason,
  EndingType,
  GamePhase,
  HudSnapshot,
  InteractPrompt,
  InventoryItemId,
  RunStats,
  SumathiMode,
} from './types';
import {
  buildSumathiWorld,
  type BuiltWorld,
  type WorldInteractable,
} from './worldBuilder';

// Pre-allocated math scratch objects (zero GC in render loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _tmpVec2 = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _nightBg = new THREE.Color(0x05080f);
const _dawnBg = new THREE.Color(0xd99b66);
const _nightFog = new THREE.Color(0x060a12);
const _dawnFog = new THREE.Color(0xe0aa75);
const _nightMoon = new THREE.Color(0x7898c8);
const _dawnSun = new THREE.Color(0xffcfa0);

/**
 * Combined Vignette + Subtle Film Grain + Dynamic Danger Chromatic Aberration pass (GPU).
 */
const HorrorCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    vignetteDarkness: { value: 0.72 },
    chromaticAmount: { value: 0.0 },
    grainAmount: { value: 0.045 },
    redTint: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float vignetteDarkness;
    uniform float chromaticAmount;
    uniform float grainAmount;
    uniform float redTint;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);

      vec2 offset = dir * chromaticAmount * dist;
      float r = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      // Film grain
      float n = (rand(vUv * 400.0 + fract(time * 3.7)) - 0.5) * grainAmount;
      col += n;

      // Vignette
      float vig = smoothstep(0.88, 0.24, dist);
      col *= mix(1.0 - vignetteDarkness, 1.0, vig);

      // Subtle horror crimson edge when danger/fear spikes
      col.r += redTint * smoothstep(0.32, 0.85, dist) * 0.28;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SumathiValavuEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private cinemaPass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private textures: ProceduralTextureSet;
  private world: BuiltWorld;
  private audio: SumathiAudioEngine;

  // Lighting refs
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightMesh: THREE.Group;
  private bikeCockpitGroup: THREE.Group;

  // Frame loop handles
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private hudSyncTimer = 0;

  // Input state
  private keys = new Set<string>();
  private virtualForward = 0;
  private virtualStrafe = 0;
  private virtualSprint = false;
  private virtualAutoSprint = false;
  private touchControlsActive = false;
  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Game state
  private phase: GamePhase = 'title';
  private yaw = 0;
  private pitch = 0;
  private playerPos = new THREE.Vector3();
  private playerMeter = 0;
  private eyeHeight = 1.66;
  private bobDistance = 0;
  private stepAccum = 0;
  private trauma = 0;

  // Survival metrics
  private battery = 100;
  private flashlightOn = true;
  private stamina = 100;
  private fear = 0;
  private dangerLevel = 0;
  private isCrouching = false;
  private isHiding = false;
  private isSprinting = false;
  private preHidePos = new THREE.Vector3();
  private activeHideSpot: WorldInteractable | null = null;

  // Inventory & clues
  private inventory: InventoryItemId[] = [];
  private activeClue: ClueLore | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private currentPrompt: InteractPrompt | null = null;
  private activeInteractable: WorldInteractable | null = null;

  // Enemy (Sumathi) & Illusion Trap state
  private sumathiPos = new THREE.Vector3();
  private sumathiMode: SumathiMode = 'dormant';
  private sumathiModeTimer = 0;
  private sumathiMeter = 140;
  private illusionTriggered = false;
  private lampLit = false;

  // Cinematics timers
  private jumpscareTimer = 0;
  private pendingDeathReason: DeathReason = 'sumathi';
  private bikeRideMeter = 0;
  private bikeRideSpeed = 0;
  private dawnProgress = 0;

  // Run stats
  private stats: RunStats = this.createEmptyStats();

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new SumathiAudioEngine();

    // Renderer setup following Three.js & Software-WebGL guidelines
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & FogExp2 (Atmospheric layered Kerala midnight fog)
    this.scene = new THREE.Scene();
    this.scene.background = _nightBg.clone();
    this.scene.fog = new THREE.FogExp2(_nightFog.getHex(), 0.029);

    // Mandatory studio environment map for PBR reflections on wet road & metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.08, 195);
    this.scene.add(this.camera);

    // Moonlit night lighting rig (Cool blue-silver moonlight + dark forest hemi fill)
    this.moonLight = new THREE.DirectionalLight(_nightMoon.getHex(), 0.62);
    this.moonLight.position.set(22, 46, 18);
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight(0x2d466a, 0x0b0f12, 0.42);
    this.scene.add(this.hemiLight);

    // Player Hand-Held Flashlight (SpotLight with PCFSoftShadowMap on GPU)
    this.flashlight = new THREE.SpotLight(
      0xfff0d4,
      16.0,
      50,
      Math.PI / 5.0,
      0.52,
      1.25
    );
    this.flashlight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.flashlight.shadow.mapSize.set(1024, 1024);
      this.flashlight.shadow.camera.near = 0.4;
      this.flashlight.shadow.camera.far = 46;
      this.flashlight.shadow.bias = -0.0005;
      this.flashlight.shadow.normalBias = 0.02;
    }
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Subtle 3D Flashlight prop held in bottom-right view
    this.flashlightMesh = this.buildHandheldTorchProp();
    this.camera.add(this.flashlightMesh);

    // First-person Bike Cockpit Rig (hidden until Bike Escape cinematic)
    this.bikeCockpitGroup = this.buildBikeCockpitProp();
    this.bikeCockpitGroup.visible = false;
    this.camera.add(this.bikeCockpitGroup);

    // Procedural Textures & World
    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.world = buildSumathiWorld(this.scene, this.textures);

    // Post-processing (GPU only: Bloom + Film Grain + Vignette + Dynamic Chromatic Aberration)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.55,
        0.42,
        0.72
      );
      this.composer.addPass(this.bloomPass);

      this.cinemaPass = new ShaderPass(HorrorCinemaShader);
      this.composer.addPass(this.cinemaPass);

      // Pre-warm shaders once on GPU
      this.renderer.compile(this.scene, this.camera);
    }

    this.resetWorldState('title');
    this.bindEvents();
    this.syncBodyState();
    this.pushHudSnapshot();

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private createEmptyStats(): RunStats {
    return {
      elapsedSeconds: 0,
      maxDistanceMeters: 0,
      currentDistanceMeters: 0,
      cluesCollected: 0,
      itemsCollected: 0,
      timesHidden: 0,
    };
  }

  private buildHandheldTorchProp(): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x16191f,
      roughness: 0.5,
      metalness: 0.72,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x2b313a,
      roughness: 0.32,
      metalness: 0.85,
    });
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.016, 0.19, 10),
      bodyMat
    );
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.019, 0.05, 10),
      headMat
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.11;

    g.add(body, head);
    g.position.set(0.32, -0.28, -0.46);
    g.rotation.set(0.05, -0.14, 0);
    return g;
  }

  private buildBikeCockpitProp(): THREE.Group {
    const g = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xbcc4cc,
      metalness: 0.88,
      roughness: 0.24,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x15171a,
      roughness: 0.9,
    });
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xffc663 });

    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.84, 10),
      chromeMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, -0.34, -0.58);

    const leftGrip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.16, 10),
      gripMat
    );
    leftGrip.rotation.z = Math.PI / 2;
    leftGrip.position.set(-0.36, -0.34, -0.58);

    const rightGrip = leftGrip.clone();
    rightGrip.position.set(0.36, -0.34, -0.58);

    const dialHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.075, 0.06, 12),
      gripMat
    );
    dialHousing.rotation.x = Math.PI / 3;
    dialHousing.position.set(0, -0.29, -0.62);

    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.058, 12),
      dialMat
    );
    dialFace.rotation.x = -Math.PI / 6;
    dialFace.position.set(0, -0.26, -0.6);

    g.add(bar, leftGrip, rightGrip, dialHousing, dialFace);
    return g;
  }

  // --- Public API for React Shell ---

  public startGame(): void {
    this.audio.init();
    this.audio.resumeLoops();
    this.resetWorldState('playing');
    this.requestPointerLockSafe();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public restartGame(): void {
    this.audio.init();
    this.audio.resumeLoops();
    this.resetWorldState('playing');
    this.requestPointerLockSafe();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public returnToTitle(): void {
    this.exitPointerLockSafe();
    this.audio.pauseLoops();
    this.resetWorldState('title');
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.clearVirtualInputs();
      this.exitPointerLockSafe();
      this.audio.pauseLoops();
      this.syncBodyState();
      this.pushHudSnapshot();
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.keys.clear();
    this.audio.resumeLoops();
    this.requestPointerLockSafe();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.init();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHudSnapshot();
  }

  public closeClue(): void {
    if (!this.activeClue) return;
    this.activeClue = null;
    this.pushHudSnapshot();
  }

  public openClueById(id: ClueLore['id']): void {
    if (!this.inventory.includes(id)) return;
    this.activeClue = CLUE_LORE[id];
    this.pushHudSnapshot();
  }

  // --- Mobile / Touch Control API ---

  public setVirtualMove(
    forward: number,
    strafe: number,
    autoSprint = false
  ): void {
    this.audio.init();
    this.virtualForward = THREE.MathUtils.clamp(forward, -1, 1);
    this.virtualStrafe = THREE.MathUtils.clamp(strafe, -1, 1);
    this.virtualAutoSprint = autoSprint;
  }

  public setVirtualSprint(active: boolean): void {
    this.audio.init();
    this.virtualSprint = active;
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing' || this.activeClue) return;
    this.audio.init();
    const sensitivity = 0.005;
    this.yaw -= dx * sensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sensitivity,
      -1.15,
      1.15
    );
  }

  public toggleFlashlightAction(): void {
    if (this.phase !== 'playing' || this.activeClue) return;
    this.toggleFlashlight();
  }

  public toggleCrouchAction(): void {
    if (this.phase !== 'playing' || this.activeClue || this.isHiding) return;
    this.audio.init();
    this.isCrouching = !this.isCrouching;
    this.pushHudSnapshot();
  }

  public triggerInteractAction(): void {
    if (this.phase !== 'playing') return;
    if (this.activeClue) {
      this.closeClue();
      return;
    }
    this.handleInteract();
  }

  private clearVirtualInputs(): void {
    this.virtualForward = 0;
    this.virtualStrafe = 0;
    this.virtualSprint = false;
    this.virtualAutoSprint = false;
  }

  public setTouchControlsActive(active: boolean): void {
    this.touchControlsActive = active;
    if (active) {
      this.exitPointerLockSafe();
    }
  }

  public requestPointerLockSafe(): void {
    if (this.touchControlsActive) return;
    try {
      if (
        this.phase === 'playing' &&
        document.pointerLockElement !== this.renderer.domElement &&
        typeof this.renderer.domElement.requestPointerLock === 'function'
      ) {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignore headless / iframe pointer lock restrictions
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private resetWorldState(targetPhase: GamePhase): void {
    this.phase = targetPhase;
    this.keys.clear();
    this.clearVirtualInputs();
    this.activeClue = null;
    this.toastMessage = null;
    this.toastTimer = 0;
    this.currentPrompt = null;
    this.activeInteractable = null;

    // Spawn player at 0m facing straight down the open wet road with stalled bike framed front-right
    const startPt = roadToWorld(0.4, -0.55);
    const startTan = getRoadTangent(4);
    this.playerPos.set(startPt.x, startPt.y, startPt.z);
    this.playerMeter = 0;
    this.yaw = Math.atan2(-startTan.x, -startTan.z);
    this.pitch = -0.02;
    this.eyeHeight = 1.66;
    this.bobDistance = 0;
    this.stepAccum = 0;
    this.trauma = 0;

    // Survival state
    this.battery = 100;
    this.flashlightOn = true;
    this.stamina = 100;
    this.fear = 0;
    this.dangerLevel = 0;
    this.isCrouching = false;
    this.isHiding = false;
    this.isSprinting = false;
    this.activeHideSpot = null;

    // Inventory & pickups reset
    this.inventory = [];
    for (const item of this.world.interactables) {
      item.collected = false;
      if (item.mesh) item.mesh.visible = true;
    }

    // Reset landmarks & environment
    this.lampLit = false;
    this.dawnProgress = 0;
    this.world.stoneLampFlameGroup.visible = false;
    this.world.stoneLampLight.intensity = 0;
    this.world.bikeGroup.visible = true;
    this.bikeCockpitGroup.visible = false;
    this.flashlightMesh.visible = targetPhase === 'playing';
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    // Midnight atmosphere reset
    (this.scene.background as THREE.Color).copy(_nightBg);
    (this.scene.fog as THREE.FogExp2).color.copy(_nightFog);
    (this.scene.fog as THREE.FogExp2).density = 0.029;
    this.moonLight.color.copy(_nightMoon);
    this.moonLight.intensity = 0.62;
    this.hemiLight.intensity = 0.42;

    // Reset Sumathi & Illusion Trap
    this.sumathiMode = 'dormant';
    this.sumathiModeTimer = 0;
    this.sumathiMeter = 135;
    const sPt = roadToWorld(this.sumathiMeter, 1.5);
    this.sumathiPos.set(sPt.x, sPt.y, sPt.z);
    this.world.sumathiGroup.position.copy(this.sumathiPos);
    this.world.sumathiGroup.visible = false;
    this.illusionTriggered = false;
    this.world.illusionGroup.visible = false;

    this.bikeRideMeter = 0;
    this.bikeRideSpeed = 0;
    this.jumpscareTimer = 0;
    this.stats = this.createEmptyStats();

    if (targetPhase === 'playing') {
      this.showToast(
        'ബൈക്ക് കേടായി... തട്ടുകടയിലെത്തുക (950m) അല്ലെങ്കിൽ സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോളും തേടുക.',
        5.5
      );
    }
  }

  private showToast(msg: string, duration = 3.8): void {
    this.toastMessage = msg;
    this.toastTimer = duration;
    this.pushHudSnapshot();
  }

  private syncBodyState(): void {
    const mapped =
      this.phase === 'victory' || this.phase === 'gameover'
        ? 'gameover'
        : this.phase === 'jumpscare' ||
            this.phase === 'cinematic_bike' ||
            this.phase === 'cinematic_dawn'
          ? 'playing'
          : this.phase;
    document.body.dataset.state = mapped;
    document.body.dataset.outcome =
      this.phase === 'victory'
        ? 'victory'
        : this.phase === 'gameover'
          ? 'defeat'
          : '';
    document.body.dataset.distance = String(Math.round(this.playerMeter));
  }

  private computeWarningAlert(): string | null {
    if (this.phase !== 'playing') return null;
    if (this.sumathiMode === 'final_chase') {
      return 'സുമതി പിന്നാലെയുണ്ട് — തട്ടുകടയിലെ വെളിച്ചത്തിലേക്ക് ഓടൂ!';
    }
    if (this.sumathiMode === 'chase') {
      return this.isHiding
        ? this.flashlightOn
          ? 'ടോർച്ച് [F] ഉടൻ ഓഫ് ചെയ്യൂ!'
          : 'നിശ്ശബ്ദമായി ഒളിച്ചിരിക്കൂ...'
        : 'സുമതി പാഞ്ഞടുക്കുന്നു — ഓടൂ അല്ലെങ്കിൽ ടോർച്ച് ഓഫ് ചെയ്ത് ഒളിക്കൂ!';
    }
    if (this.sumathiMode === 'stalk' && this.dangerLevel > 0.25) {
      return this.flashlightOn
        ? 'സുമതി അടുത്തുണ്ട് — ടോർച്ച് [F] ഓഫ് ചെയ്ത് ഒളിക്കൂ!'
        : 'ചിലങ്കയുടെ ശബ്ദം അടുത്തുണ്ട്... ശാന്തമായി നീങ്ങൂ';
    }
    if (this.battery <= 18 && this.flashlightOn) {
      return 'ടോർച്ച് ബാറ്ററി കുറവാണ് — ഷെഡുകളിൽ എക്സ്ട്രാ ബാറ്ററി തേടുക';
    }
    return null;
  }

  private pushHudSnapshot(): void {
    const lm = getLandmarkForMeter(this.playerMeter);
    document.body.dataset.distance = String(Math.round(this.playerMeter));
    this.onHudUpdate({
      phase: this.phase,
      distanceMeters: Math.max(0, Math.min(TOTAL_ROAD_METERS, Math.round(this.playerMeter))),
      landmarkName: lm.nameMl,
      objectiveHint: getObjectiveHint(this.playerMeter, this.inventory),
      warningAlert: this.computeWarningAlert(),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      stamina: Math.round(this.stamina),
      fear: Math.round(this.fear),
      dangerLevel: this.dangerLevel,
      isCrouching: this.isCrouching,
      isHiding: this.isHiding,
      isSprinting: this.isSprinting,
      isPointerLocked: this.isPointerLocked,
      sumathiMode: this.sumathiMode,
      inventory: [...this.inventory],
      prompt: this.currentPrompt,
      toastMessage: this.toastMessage,
      activeClue: this.activeClue,
      bikeSpeedKmh: Math.round(this.bikeRideSpeed * 3.4),
      muted: this.audio.isMuted(),
      stats: { ...this.stats },
    });
  }

  // --- Input & Browser Events ---

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.phase === 'gameover' || this.phase === 'victory') {
      if (code === 'KeyR' || code === 'Enter') {
        e.preventDefault();
        this.restartGame();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (this.activeClue) {
        this.closeClue();
        return;
      }
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // One-shot actions (edge-triggered via !e.repeat)
    if (!e.repeat) {
      if (code === 'KeyF') {
        this.toggleFlashlight();
      } else if (code === 'KeyC') {
        if (!this.isHiding) {
          this.isCrouching = !this.isCrouching;
          this.pushHudSnapshot();
        }
      } else if (code === 'KeyE') {
        if (this.activeClue) {
          this.closeClue();
        } else {
          this.handleInteract();
        }
      } else if (code === 'Digit1') {
        this.openClueById('clue_newspaper');
      } else if (code === 'Digit2') {
        this.openClueById('clue_diary');
      } else if (code === 'Digit3') {
        this.openClueById('clue_locket');
      }
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.activeClue) return;
    if (this.isPointerLocked) {
      const sensitivity = 0.0022;
      this.yaw -= e.movementX * sensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * sensitivity,
        -1.15,
        1.15
      );
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * 0.0045;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0045, -1.15, 1.15);
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.activeClue) return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.init();
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.requestPointerLockSafe();
  };

  private onMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private onPointerLockChange = (): void => {
    this.isPointerLocked =
      document.pointerLockElement === this.renderer.domElement;
    this.pushHudSnapshot();
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.clearVirtualInputs();
    this.isDraggingLook = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.clearVirtualInputs();
      this.isDraggingLook = false;
    }
  };

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLost
    );
  }

  // --- Gameplay Actions ---

  private toggleFlashlight(): void {
    this.audio.init();
    if (this.battery <= 0.1) {
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
      this.showToast('ടോർച്ച് ബാറ്ററി തീർന്നു! 200m വെയിറ്റിംഗ് ഷെഡിൽ ബാറ്ററി തേടുക.', 3.0);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.pushHudSnapshot();
  }

  private handleInteract(): void {
    this.audio.init();

    // If currently hiding, pressing E exits the hiding spot cleanly
    if (this.isHiding) {
      this.isHiding = false;
      this.isCrouching = false;
      this.playerPos.copy(this.preHidePos);
      this.activeHideSpot = null;
      this.audio.playHideRustle();
      this.showToast('ഒളിയിടത്തിൽ നിന്ന് പുറത്തിറങ്ങി.', 2.0);
      this.pushHudSnapshot();
      return;
    }

    const target = this.activeInteractable;
    if (!target) return;

    if (target.kind === 'battery' && !target.collected) {
      target.collected = true;
      if (target.mesh) target.mesh.visible = false;
      this.battery = Math.min(100, this.battery + 70);
      this.stats.itemsCollected++;
      this.audio.playPickup(false);
      this.showToast('എക്സ്ട്രാ ബാറ്ററി ശേഖരിച്ചു! ടോർച്ച് ചാർജ് +70% വർദ്ധിച്ചു.', 3.2);
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'item' && target.itemId && !target.collected) {
      target.collected = true;
      if (target.mesh) target.mesh.visible = false;
      if (!this.inventory.includes(target.itemId)) {
        this.inventory.push(target.itemId);
      }
      this.stats.itemsCollected++;
      const meta = ITEM_CATALOG[target.itemId];
      this.stats.cluesCollected = countClues(this.inventory);
      this.audio.playPickup(meta.isClue);

      if (
        target.itemId === 'clue_newspaper' ||
        target.itemId === 'clue_diary' ||
        target.itemId === 'clue_locket'
      ) {
        this.activeClue = CLUE_LORE[target.itemId];
      } else {
        this.showToast(`${meta.nameMl} ശേഖരിച്ചു!`, 3.0);
      }
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'hide') {
      this.preHidePos.copy(this.playerPos);
      this.isHiding = true;
      this.isCrouching = true;
      this.activeHideSpot = target;
      this.stats.timesHidden++;
      const hY = getGroundHeight(target.position.x, target.position.z);
      this.playerPos.set(target.position.x, hY, target.position.z);
      if (target.hideLookDir) {
        this.yaw = Math.atan2(-target.hideLookDir.x, -target.hideLookDir.z);
      }
      this.audio.playHideRustle();
      this.showToast(
        this.flashlightOn
          ? 'ഒളിച്ചിരിക്കുന്നു — ടോർച്ച് [F] ഓഫ് ചെയ്യുക! പുറത്തിറങ്ങാൻ [E]'
          : 'ഇരുട്ടിൽ സുരക്ഷിതമായി ഒളിച്ചിരിക്കുന്നു. പുറത്തിറങ്ങാൻ [E]',
        3.2
      );
      this.pushHudSnapshot();
      return;
    }

    if (target.kind === 'bike') {
      if (canRepairBike(this.inventory)) {
        this.triggerBikeEscapeCinematic();
      } else {
        const hasSpark = this.inventory.includes('spark_plug');
        const hasPetrol = this.inventory.includes('petrol_can');
        const missing = !hasSpark && !hasPetrol
          ? 'സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോൾ ക്യാനും (450m വർക്ക്ഷോപ്പ്)'
          : !hasSpark
            ? 'സ്പാർക്ക് പ്ലഗ് (450m വർക്ക്ഷോപ്പ്)'
            : 'പെട്രോൾ ക്യാൻ (450m വർക്ക്ഷോപ്പ്)';
        this.showToast(`ബൈക്ക് സ്റ്റാർട്ടാകുന്നില്ല! ${missing} കൊണ്ടുവരൂ.`, 3.8);
      }
      return;
    }

    if (target.kind === 'stone_lamp') {
      if (canLightStoneLamp(this.inventory)) {
        this.triggerSecretDawnCinematic();
      } else {
        const clues = countClues(this.inventory);
        const hasMatch = this.inventory.includes('matchbox');
        this.showToast(
          `കൽവിളക്ക് തെളിയിക്കാൻ 3 ക്ലൂകളും (${clues}/3) തീപ്പെട്ടിയും (${hasMatch ? 'ഉണ്ട്' : 'ഇല്ല'}) ആവശ്യമാണ്.`,
          4.0
        );
      }
    }
  }

  private triggerJumpscare(reason: DeathReason): void {
    if (this.phase !== 'playing') return;
    this.phase = 'jumpscare';
    this.pendingDeathReason = reason;
    this.jumpscareTimer = 0.72;
    this.trauma = 1.0;
    this.keys.clear();
    this.activeClue = null;

    // Snap Sumathi right in front of the player camera for cinematic horror scare
    this.camera.getWorldDirection(_lookDir);
    _lookDir.y = 0;
    _lookDir.normalize();
    this.world.sumathiGroup.visible = true;
    this.world.sumathiGroup.position.set(
      this.playerPos.x + _lookDir.x * 1.15,
      this.playerPos.y - 0.12,
      this.playerPos.z + _lookDir.z * 1.15
    );
    this.world.sumathiGroup.lookAt(
      this.playerPos.x,
      this.playerPos.y + 1.5,
      this.playerPos.z
    );

    this.audio.playJumpscare();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  private triggerVictory(ending: EndingType): void {
    this.phase = 'victory';
    this.stats.ending = ending;
    this.stats.currentDistanceMeters = Math.round(this.playerMeter);
    this.stats.maxDistanceMeters = Math.max(
      this.stats.maxDistanceMeters,
      Math.round(this.playerMeter)
    );
    this.keys.clear();
    this.activeClue = null;
    this.exitPointerLockSafe();
    this.audio.stopBikeEngine();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  private triggerBikeEscapeCinematic(): void {
    this.phase = 'cinematic_bike';
    this.keys.clear();
    this.activeClue = null;
    this.isHiding = false;
    this.isCrouching = false;
    this.world.bikeGroup.visible = false;
    this.flashlightMesh.visible = false;
    this.bikeCockpitGroup.visible = true;
    this.flashlightOn = true;
    this.battery = 100;
    this.bikeRideMeter = 4;
    this.bikeRideSpeed = 8;

    // Place Sumathi near the 650m bend for a thrilling pass-by scare during the ride!
    const sPt = roadToWorld(640, -1.6);
    this.sumathiPos.set(sPt.x, sPt.y, sPt.z);
    this.world.sumathiGroup.position.copy(this.sumathiPos);
    this.world.sumathiGroup.visible = true;

    this.audio.startBikeEngine();
    this.showToast('ബൈക്ക് സ്റ്റാർട്ടായി! കൊടുംവളവ് കടന്ന് മെയിൻ റോഡിലേക്ക് പായുന്നു!', 4.5);
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  private triggerSecretDawnCinematic(): void {
    this.phase = 'cinematic_dawn';
    this.lampLit = true;
    this.dawnProgress = 0;
    this.keys.clear();
    this.activeClue = null;
    this.isHiding = false;
    this.world.stoneLampFlameGroup.visible = true;
    this.sumathiMode = 'banished';
    this.dangerLevel = 0;
    this.fear = 0;
    this.audio.playLampIgnitionAndDawn();
    this.showToast('കൽവിളക്ക് തെളിഞ്ഞു... കോടമഞ്ഞ് അകന്ന് പുലർച്ചെ വെളിച്ചം പരക്കുന്നു!', 5.0);
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  // --- Main Simulation Tick ---

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsedTotal += dt;

      this.update(dt);
      this.renderFrame();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private update(dt: number): void {
    // Always animate environmental flicker & floating mist for atmosphere
    this.updateEnvironmentFX(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.pushHudSnapshot();
      }
    }

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover' || this.phase === 'victory') {
      return;
    }

    if (this.phase === 'jumpscare') {
      this.updateJumpscare(dt);
      return;
    }

    if (this.phase === 'cinematic_bike') {
      this.updateBikeCinematic(dt);
      return;
    }

    if (this.phase === 'cinematic_dawn') {
      this.updateDawnCinematic(dt);
      return;
    }

    // Active First-Person Gameplay ('playing')
    this.stats.elapsedSeconds += dt;
    this.updatePlayerMovement(dt);
    this.updateInteractablePrompt();
    this.updateFlashlightAndSurvival(dt);
    this.updateSumathiAI(dt);
    this.updateIllusionTrap(dt);
    this.updateCameraAndTorchTransform(dt);
    this.updatePostProcessingUniforms();

    // Update 3D spatial audio
    this.camera.getWorldDirection(_lookDir);
    this.audio.updateListener(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      _lookDir.x,
      _lookDir.y,
      _lookDir.z
    );
    this.audio.updateAmbientAndHorror({
      dt,
      elapsed: this.elapsedTotal,
      dangerLevel: this.dangerLevel,
      fear: this.fear,
      sumathiActive: this.world.sumathiGroup.visible,
      sumathiPos: this.sumathiPos,
      sumathiMoving:
        this.sumathiMode === 'patrol' ||
        this.sumathiMode === 'stalk' ||
        this.sumathiMode === 'chase' ||
        this.sumathiMode === 'final_chase' ||
        this.sumathiMode === 'retreat',
      sumathiDist: this.sumathiPos.distanceTo(this.playerPos),
      dawnProgress: this.dawnProgress,
    });

    // Standard Ending Check (Reaching 950m Thattukada alive)
    if (isStandardEscapeReached(this.playerMeter)) {
      this.triggerVictory('standard');
      return;
    }

    // Throttled HUD sync (~10Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot();
    }
  }

  private updateTitleCamera(_dt: number): void {
    // Cinematic Title framing: stalled motorcycle with glowing amber headlight & wet curving road in right two-thirds
    const t = this.elapsedTotal;
    const base = roadToWorld(-1.2, -1.35);
    const lookTarget = roadToWorld(15, 0.95);
    this.camera.position.set(
      base.x + Math.sin(t * 0.26) * 0.45,
      base.y + 1.38 + Math.sin(t * 0.42) * 0.06,
      base.z + Math.cos(t * 0.22) * 0.3
    );
    this.camera.lookAt(lookTarget.x, lookTarget.y + 0.95, lookTarget.z);
    // Subtle moonlit accent spotlight along road for atmospheric depth on title screen
    this.flashlight.position.set(base.x + 1.2, base.y + 2.2, base.z);
    this.flashlightTarget.position.set(lookTarget.x, lookTarget.y + 0.4, lookTarget.z);
    this.flashlight.intensity = 6.5;
    this.updatePooledStreetlights(this.camera.position);
  }

  private updatePlayerMovement(dt: number): void {
    if (this.activeClue) {
      this.isSprinting = false;
      return;
    }

    // Keyboard turn support (ArrowLeft / ArrowRight) for non-pointer-lock convenience
    const turnSpeed = 1.9;
    if (this.keys.has('ArrowLeft')) this.yaw += turnSpeed * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= turnSpeed * dt;

    if (this.isHiding) {
      this.isSprinting = false;
      const st = updateStamina(this.stamina, false, false, true, dt);
      this.stamina = st.stamina;
      return;
    }

    let forwardInput = this.virtualForward;
    let strafeInput = this.virtualStrafe;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD')) strafeInput += 1;
    if (this.keys.has('KeyA')) strafeInput -= 1;

    const inputMag = Math.min(1, Math.hypot(forwardInput, strafeInput));
    const isMoving = inputMag > 0.05;
    const wantsSprint =
      (this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.virtualSprint ||
        this.virtualAutoSprint) &&
      forwardInput > 0.35;

    const st = updateStamina(
      this.stamina,
      wantsSprint,
      isMoving,
      this.isCrouching,
      dt
    );
    this.stamina = st.stamina;
    this.isSprinting = st.isSprinting;

    const speedWorld =
      (this.isCrouching ? 2.8 : this.isSprinting ? 8.4 : 5.2) *
      Math.max(0.35, inputMag);

    if (isMoving) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _moveDir
        .set(0, 0, 0)
        .addScaledVector(_forward, forwardInput)
        .addScaledVector(_right, strafeInput)
        .normalize();

      const nextX = this.playerPos.x + _moveDir.x * speedWorld * dt;
      const nextZ = this.playerPos.z + _moveDir.z * speedWorld * dt;
      const clamped = clampToPlayableCorridor(nextX, nextZ);

      const movedDist = Math.hypot(
        clamped.x - this.playerPos.x,
        clamped.z - this.playerPos.z
      );

      this.playerPos.x = clamped.x;
      this.playerPos.z = clamped.z;
      this.playerPos.y = getGroundHeight(
        clamped.x,
        clamped.z,
        clamped.meter,
        clamped.lateral
      );
      this.playerMeter = Math.max(0, clamped.meter);
      this.stats.currentDistanceMeters = Math.round(this.playerMeter);
      this.stats.maxDistanceMeters = Math.max(
        this.stats.maxDistanceMeters,
        Math.round(this.playerMeter)
      );

      // Gait-synced head bobbing & footstep audio
      this.bobDistance += movedDist;
      this.stepAccum += movedDist;
      const stepStride = this.isSprinting ? 2.1 : this.isCrouching ? 1.35 : 1.75;
      if (this.stepAccum >= stepStride) {
        this.stepAccum = 0;
        const onRoad = Math.abs(clamped.lateral) <= ROAD_HALF_WIDTH + 0.5;
        this.audio.playFootstep(onRoad, this.isSprinting, this.isCrouching);
      }
    }
  }

  private updateInteractablePrompt(): void {
    if (this.isHiding) {
      this.activeInteractable = null;
      this.currentPrompt = {
        id: 'exit_hide',
        kind: 'hide',
        label: 'ഒളിയിടത്തിൽ നിന്ന് പുറത്തിറങ്ങുക',
        sublabel: this.flashlightOn ? 'മുന്നറിയിപ്പ്: ടോർച്ച് [F] ഓഫ് ചെയ്യുക!' : 'ശാന്തമായി കാത്തിരിക്കുക',
      };
      return;
    }

    let best: WorldInteractable | null = null;
    let bestScore = Infinity;

    this.camera.getWorldDirection(_lookDir);

    for (const item of this.world.interactables) {
      if (item.collected) continue;
      const dist = this.playerPos.distanceTo(item.position);
      if (dist > item.radius) continue;

      _tmpVec.subVectors(item.position, this.camera.position).normalize();
      const dot = _lookDir.dot(_tmpVec);
      // Generous cone so pickups & hiding spots feel effortless in first-person
      if (dot < 0.25 && dist > 1.8) continue;

      const score = dist - dot * 0.9;
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }

    this.activeInteractable = best;
    if (!best) {
      this.currentPrompt = null;
      return;
    }

    let label = best.labelMl;
    let sublabel = best.sublabelMl;

    if (best.kind === 'bike' && canRepairBike(this.inventory)) {
      label = 'ബൈക്ക് നന്നാക്കി രക്ഷപ്പെടുക!';
      sublabel = 'സ്പാർക്ക് പ്ലഗ് + പെട്രോൾ തയ്യാറാണ്';
    } else if (best.kind === 'stone_lamp' && canLightStoneLamp(this.inventory)) {
      label = 'കൽവിളക്ക് കത്തിക്കുക (സീക്രട്ട് എൻഡിംഗ്)';
      sublabel = '3 ക്ലൂകളും തീപ്പെട്ടിയും തയ്യാറാണ്';
    }

    this.currentPrompt = {
      id: best.id,
      kind: best.kind,
      label,
      sublabel,
    };
  }

  private updateFlashlightAndSurvival(dt: number): void {
    const bat = updateBatteryAndFlicker(
      this.battery,
      this.flashlightOn,
      dt,
      this.elapsedTotal
    );
    this.battery = bat.battery;
    this.flashlightOn = bat.flashlightOn;
    this.flashlight.intensity = this.flashlightOn
      ? 16.0 * bat.flickerMultiplier
      : 0;

    // Safe warm light near 0m bike headlight, 950m Thattukada, or directly under a working streetlight
    let nearStreetlight = false;
    for (const pole of this.world.streetlights) {
      if (pole.isBroken) continue;
      const dx = pole.position.x - this.playerPos.x;
      const dz = pole.position.z - this.playerPos.z;
      if (dx * dx + dz * dz < 64) {
        nearStreetlight = true;
        break;
      }
    }
    const inSafeLight =
      this.playerMeter < 14 || this.playerMeter > 925 || nearStreetlight;
    const sumathiDist = this.sumathiPos.distanceTo(this.playerPos);

    const fearRes = updateFearMeter({
      fear: this.fear,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      isHiding: this.isHiding,
      sumathiWorldDist: sumathiDist,
      sumathiActive: this.world.sumathiGroup.visible,
      inSafeLight,
      dt,
    });
    this.fear = fearRes.fear;

    if (fearRes.darknessAttack) {
      this.triggerJumpscare('darkness');
    }
  }

  private updateSumathiAI(dt: number): void {
    const dist = this.sumathiPos.distanceTo(this.playerPos);
    const decision = evaluateSumathiBehavior({
      playerMeter: this.playerMeter,
      sumathiWorldDist: dist,
      flashlightOn: this.flashlightOn,
      isHiding: this.isHiding,
      isCrouching: this.isCrouching,
      currentMode: this.sumathiMode,
      modeTimer: this.sumathiModeTimer,
      elapsedSeconds: this.stats.elapsedSeconds,
      lampLit: this.lampLit,
    });

    if (decision.nextMode !== this.sumathiMode) {
      const prevMode = this.sumathiMode;
      this.sumathiMode = decision.nextMode;
      this.sumathiModeTimer = 0;

      if (decision.nextMode === 'patrol' && prevMode === 'dormant') {
        // Manifest Sumathi ahead in the mist!
        this.sumathiMeter = Math.min(900, this.playerMeter + 58);
        const sPt = roadToWorld(this.sumathiMeter, 0.8);
        this.sumathiPos.set(sPt.x, sPt.y, sPt.z);
        this.world.sumathiGroup.visible = true;
        this.showToast('ദൂരെ ചിലങ്കയുടെ ശബ്ദം... ടോർച്ച് കെടുത്തി ഒളിക്കൂ!', 4.0);
      } else if (decision.nextMode === 'chase') {
        this.showToast('അവൾ നിന്നെ കണ്ടു! ഓടൂ അല്ലെങ്കിൽ ടോർച്ച് ഓഫ് ചെയ്ത് ഒളിക്കൂ!', 3.2);
      } else if (decision.nextMode === 'final_chase') {
        // Position her dramatically behind player for the final 200m sprint to Thattukada
        if (dist > 28 || !this.world.sumathiGroup.visible) {
          const spawnM = Math.max(700, this.playerMeter - 28);
          const sp = roadToWorld(spawnM, 0);
          this.sumathiPos.set(sp.x, sp.y, sp.z);
          this.world.sumathiGroup.visible = true;
        }
        this.showToast('അവൾ പിന്നാലെയുണ്ട്! തട്ടുകടയിലെ വെളിച്ചത്തിലേക്ക് ഓടൂ!', 4.2);
      } else if (decision.nextMode === 'retreat') {
        this.showToast('നിഴൽ കോടമഞ്ഞിലേക്ക് മറയുന്നു...', 2.5);
      }
    } else {
      this.sumathiModeTimer += dt;
    }

    this.dangerLevel = decision.dangerLevel;

    if (decision.caughtPlayer) {
      this.triggerJumpscare('sumathi');
      return;
    }

    if (this.sumathiMode === 'dormant' || this.sumathiMode === 'banished') {
      this.world.sumathiGroup.visible = false;
      return;
    }

    this.world.sumathiGroup.visible = true;

    // Movement behavior per policy
    if (this.sumathiMode === 'chase' || this.sumathiMode === 'final_chase') {
      _tmpVec.subVectors(this.playerPos, this.sumathiPos);
      _tmpVec.y = 0;
      if (_tmpVec.lengthSq() > 0.01) {
        _tmpVec.normalize();
        this.sumathiPos.addScaledVector(_tmpVec, decision.moveSpeedWorld * dt);
      }
    } else if (this.sumathiMode === 'retreat') {
      // Drift away into the foggy roadside rubber grove
      _tmpVec.subVectors(this.sumathiPos, this.playerPos);
      _tmpVec.y = 0;
      if (_tmpVec.lengthSq() < 0.01) _tmpVec.set(1, 0, -1);
      _tmpVec.normalize();
      this.sumathiPos.addScaledVector(_tmpVec, decision.moveSpeedWorld * dt);
    } else {
      // 'patrol' or 'stalk': glide eerily along the misty road curve toward player's zone
      const targetMeter =
        this.playerMeter +
        (this.sumathiMode === 'stalk' ? 12 : Math.sin(this.elapsedTotal * 0.25) * 35);
      const diff = targetMeter - this.sumathiMeter;
      const stepM = Math.sign(diff) * Math.min(Math.abs(diff), decision.moveSpeedWorld * 1.9 * dt);
      this.sumathiMeter = THREE.MathUtils.clamp(this.sumathiMeter + stepM, 45, 905);
      const lat = Math.sin(this.elapsedTotal * 0.65) * 2.1;
      const pt = roadToWorld(this.sumathiMeter, lat);
      this.sumathiPos.lerp(_tmpVec2.set(pt.x, pt.y, pt.z), 1 - Math.exp(-3 * dt));

      // Keep her reasonably relevant along the 950m journey (re-manifest ahead if player outran her far)
      if (Math.abs(this.playerMeter - this.sumathiMeter) > 130) {
        this.sumathiMeter = THREE.MathUtils.clamp(this.playerMeter + 62, 60, 895);
        const respawnPt = roadToWorld(this.sumathiMeter, 0.5);
        this.sumathiPos.set(respawnPt.x, respawnPt.y, respawnPt.z);
      }
    }

    // Float eerily slightly above wet tar road with subtle sway
    const gy = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
    this.sumathiPos.y = gy;
    this.world.sumathiGroup.position.set(
      this.sumathiPos.x,
      gy + 0.08 + Math.sin(this.elapsedTotal * 3.1) * 0.06,
      this.sumathiPos.z
    );
    this.world.sumathiGroup.lookAt(
      this.playerPos.x,
      gy + 1.4,
      this.playerPos.z
    );

    // Subtle trauma camera shake when chased or high fear
    if (this.dangerLevel > 0.55 || this.fear > 65) {
      const targetTrauma = Math.max(
        (this.dangerLevel - 0.55) * 0.45,
        ((this.fear - 65) / 35) * 0.35
      );
      this.trauma = Math.max(this.trauma, targetTrauma);
    }
  }

  private updateIllusionTrap(_dt: number): void {
    const dist = this.playerPos.distanceTo(this.world.illusionPos);
    const trap = evaluateIllusionTrap({
      playerMeter: this.playerMeter,
      distanceToIllusionWorld: dist,
      alreadyTriggered: this.illusionTriggered,
      isHiding: this.isHiding,
    });

    this.world.illusionGroup.visible = trap.shouldAppear;
    if (!trap.shouldAppear) return;

    this.world.illusionGroup.lookAt(
      this.playerPos.x,
      this.world.illusionPos.y + 1.2,
      this.playerPos.z
    );

    if (trap.isWarningDistortion) {
      // Flickers ominously crimson when player gets too close!
      this.world.illusionLight.color.setHex(
        Math.sin(this.elapsedTotal * 26) > 0 ? 0xff3b2f : 0xffaa44
      );
      this.world.illusionLight.intensity = 4 + Math.random() * 5;
    } else {
      this.world.illusionLight.color.setHex(0xffb14a);
      this.world.illusionLight.intensity = 5.5 + Math.sin(this.elapsedTotal * 3.5) * 1.2;
    }

    if (trap.triggeredNow) {
      this.illusionTriggered = true;
      this.world.illusionGroup.visible = false;
      // Thrilling non-lethal ambush: sharp scare + fear burst + summons Sumathi nearby so player can fight/flee
      this.trauma = 0.85;
      this.fear = Math.min(88, this.fear + 32);
      this.audio.playJumpscare();
      const ambushPt = roadToWorld(Math.max(520, this.playerMeter - 20), 1.5);
      this.sumathiPos.set(ambushPt.x, ambushPt.y, ambushPt.z);
      this.sumathiMode = 'stalk';
      this.sumathiModeTimer = 0;
      this.world.sumathiGroup.visible = true;
      this.showToast(
        'അത് വ്യാജ വെളിച്ചമായിരുന്നു! ടോർച്ച് ഓഫ് ചെയ്ത് ഓടൂ അല്ലെങ്കിൽ ഒളിക്കൂ!',
        4.2
      );
      this.pushHudSnapshot();
    }
  }

  private updateCameraAndTorchTransform(dt: number): void {
    const targetEye = this.isCrouching || this.isHiding ? 1.02 : 1.66;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 9, dt);

    // Realistic distance-synced head-bobbing + subtle breathing effect
    const bobAmp = this.isSprinting ? 0.085 : this.isCrouching ? 0.025 : 0.045;
    const bobY = Math.sin(this.bobDistance * 3.1) * bobAmp;
    const bobX = Math.cos(this.bobDistance * 1.55) * bobAmp * 0.55;
    const breathY = Math.sin(this.elapsedTotal * 1.85) * 0.014;

    // Decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const shake = this.trauma * this.trauma;
    const shakeYaw = (Math.random() - 0.5) * 0.06 * shake;
    const shakePitch = (Math.random() - 0.5) * 0.06 * shake;
    const shakeRoll = (Math.random() - 0.5) * 0.05 * shake;

    this.camera.position.set(
      this.playerPos.x + bobX,
      this.playerPos.y + this.eyeHeight + bobY + breathY,
      this.playerPos.z
    );

    _euler.set(this.pitch + shakePitch, this.yaw + shakeYaw, shakeRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Subtle FOV kick while sprinting
    const targetFov = this.isSprinting ? 74 : this.isCrouching ? 64 : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Flashlight follows camera with organic subtle hand lag
    this.camera.getWorldDirection(_lookDir);
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _tmpVec
      .copy(this.camera.position)
      .addScaledVector(_right, 0.22)
      .addScaledVector(_lookDir, 0.15);
    _tmpVec.y -= 0.14;
    this.flashlight.position.lerp(_tmpVec, 1 - Math.exp(-18 * dt));

    _tmpVec2.copy(this.camera.position).addScaledVector(_lookDir, 18);
    this.flashlightTarget.position.lerp(_tmpVec2, 1 - Math.exp(-15 * dt));

    this.updatePooledStreetlights(this.playerPos);
  }

  private updateJumpscare(dt: number): void {
    this.jumpscareTimer -= dt;
    this.trauma = 1.0;

    // Violent horror shake while staring into Sumathi's face
    const s = 0.14;
    this.camera.rotation.z = (Math.random() - 0.5) * s;
    this.flashlight.intensity = Math.random() > 0.35 ? 24 : 2;
    this.world.sumathiRimLight.intensity = 9;

    if (this.jumpscareTimer <= 0) {
      this.phase = 'gameover';
      this.stats.deathReason = this.pendingDeathReason;
      this.stats.currentDistanceMeters = Math.round(this.playerMeter);
      this.exitPointerLockSafe();
      this.audio.pauseLoops();
      this.syncBodyState();
      this.pushHudSnapshot();
    }
  }

  private updateBikeCinematic(dt: number): void {
    // High-speed first-person motorcycle ride through Sumathi Valavu!
    this.bikeRideSpeed = THREE.MathUtils.damp(this.bikeRideSpeed, 44, 1.4, dt);
    this.bikeRideMeter += this.bikeRideSpeed * dt;
    this.playerMeter = Math.min(TOTAL_ROAD_METERS, this.bikeRideMeter);

    const pt = roadToWorld(this.bikeRideMeter, 0.2);
    const ahead = roadToWorld(this.bikeRideMeter + 16, 0.2);
    const tan = getRoadTangent(this.bikeRideMeter);
    const tanAhead = getRoadTangent(this.bikeRideMeter + 12);

    // Subtle banking lean into curves
    const curveCross = tan.x * tanAhead.z - tan.z * tanAhead.x;
    const targetLean = THREE.MathUtils.clamp(curveCross * 2.2, -0.22, 0.22);

    this.camera.position.set(
      pt.x,
      pt.y + 1.38 + Math.sin(this.elapsedTotal * 32) * 0.018,
      pt.z
    );
    this.camera.lookAt(ahead.x, ahead.y + 1.15, ahead.z);
    this.camera.rotation.z += targetLean;

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 82, 3.5, dt);
    this.camera.updateProjectionMatrix();

    // Bright motorcycle headlight beam cutting through the midnight fog
    this.flashlight.position.copy(this.camera.position);
    this.flashlight.position.y -= 0.25;
    this.flashlightTarget.position.set(ahead.x, ahead.y + 0.5, ahead.z);
    this.flashlight.intensity = 22;

    this.audio.updateBikeRev(Math.min(1, this.bikeRideSpeed / 44));
    this.updatePooledStreetlights(this.camera.position);

    // Thrilling pass-by near 640m where Sumathi lunges from the mist
    if (Math.abs(this.bikeRideMeter - 640) < 35) {
      this.dangerLevel = 0.85;
      this.trauma = 0.35;
    } else {
      this.dangerLevel = 0.15;
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot();
    }

    if (this.bikeRideMeter >= TOTAL_ROAD_METERS - 8) {
      this.triggerVictory('bike');
    }
  }

  private updateDawnCinematic(dt: number): void {
    this.dawnProgress = Math.min(1, this.dawnProgress + dt * 0.22);

    // Smoothly clear the heavy midnight fog and wash the Kerala forest in warm golden sunrise
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = THREE.MathUtils.lerp(0.04, 0.007, this.dawnProgress);
    fog.color.copy(_nightFog).lerp(_dawnFog, this.dawnProgress);
    (this.scene.background as THREE.Color)
      .copy(_nightBg)
      .lerp(_dawnBg, this.dawnProgress);

    this.moonLight.color.copy(_nightMoon).lerp(_dawnSun, this.dawnProgress);
    this.moonLight.intensity = THREE.MathUtils.lerp(0.52, 2.2, this.dawnProgress);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.36, 1.15, this.dawnProgress);

    // Flickering warm golden glow on the stone lamp
    this.world.stoneLampLight.intensity =
      14 + Math.sin(this.elapsedTotal * 12) * 2.5;
    this.world.stoneLampFlameGroup.scale.setScalar(
      0.92 + Math.sin(this.elapsedTotal * 14) * 0.12
    );

    // Gently frame the glowing Kalvilakku and sunrise canopy
    const kavuPt = roadToWorld(650, 7.6);
    const camOrbit = this.dawnProgress * 0.65;
    this.camera.position.set(
      kavuPt.x - 5.2 + Math.sin(camOrbit) * 1.4,
      kavuPt.y + 1.85 + this.dawnProgress * 0.7,
      kavuPt.z + 3.2 - Math.cos(camOrbit) * 1.2
    );
    this.camera.lookAt(kavuPt.x - 1.4, kavuPt.y + 1.8, kavuPt.z + 0.2);

    if (this.dawnProgress >= 1) {
      this.triggerVictory('secret');
    }
  }

  private updateEnvironmentFX(dt: number): void {
    const t = this.elapsedTotal;

    // 0m Stalled Bike Headlight intermittent eerie flicker
    const bikeFlicker =
      Math.sin(t * 11.4) * Math.sin(t * 3.1) > 0.72
        ? 0.22
        : 0.92 + Math.sin(t * 4.2) * 0.08;
    this.world.bikeHeadlightLight.intensity = 9.5 * bikeFlicker;
    (this.world.bikeHeadlightCone.material as THREE.MeshBasicMaterial).opacity =
      0.22 * bikeFlicker;

    // Dynamic fog density (slightly denser eerie mist around the haunted 650m Kavu hairpin bend)
    if (this.phase !== 'cinematic_dawn') {
      const kavuProximity = Math.max(0, 1 - Math.abs(this.playerMeter - 650) / 140);
      const targetDensity = 0.028 + kavuProximity * 0.008;
      (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp(
        (this.scene.fog as THREE.FogExp2).density,
        targetDensity,
        1.8,
        dt
      );
    }

    // Streetlight bulb & volumetric fog cone flickers
    for (const pole of this.world.streetlights) {
      if (pole.isBroken) continue;
      const flk =
        Math.sin(t * 9.5 + pole.flickerPhase) *
          Math.cos(t * 2.7 + pole.flickerPhase) >
        0.74;
      const mat = pole.bulbMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(flk ? 0x6b4f26 : 0xffd078);
      if (pole.coneMesh) {
        const cMat = pole.coneMesh.material as THREE.MeshBasicMaterial;
        cMat.opacity = (flk ? 0.04 : 0.14) * (1 - this.dawnProgress);
      }
    }

    // Keep glowing misty full moon anchored infinitely high in the sky above the road
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    this.world.moonMesh.position.set(cx + 38, cy + 54, cz - 92);
    (this.world.moonMesh.material as THREE.SpriteMaterial).opacity = Math.max(
      0,
      0.85 * (1 - this.dawnProgress * 1.15)
    );

    // Drift mist particles around active camera smoothly (zero allocations)
    const pos = this.world.mistPositions;
    const spd = this.world.mistSpeeds;
    const count = spd.length;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] += Math.sin(t * 0.4 + i) * spd[i] * dt * 0.65;
      pos[i3 + 2] += spd[i] * dt * 0.4;

      if (pos[i3] - cx > 24) pos[i3] -= 48;
      else if (pos[i3] - cx < -24) pos[i3] += 48;
      if (pos[i3 + 2] - cz > 24) pos[i3 + 2] -= 48;
      else if (pos[i3 + 2] - cz < -24) pos[i3 + 2] += 48;

      const baseGround = getRoadElevation(
        projectWorldToRoad(pos[i3], pos[i3 + 2]).meter
      );
      if (pos[i3 + 1] < baseGround + 0.3 || pos[i3 + 1] > baseGround + 5.8) {
        pos[i3 + 1] = baseGround + 0.6 + (i % 7) * 0.6;
      }
    }
    this.world.mistPoints.geometry.attributes.position.needsUpdate = true;

    const mistMat = this.world.mistPoints.material as THREE.PointsMaterial;
    mistMat.opacity = Math.max(0.03, 0.3 * (1 - this.dawnProgress));

    // Animate falling midnight rain streaks wrapping around the camera (zero GC)
    const rPos = this.world.rainPositions;
    const rVel = this.world.rainVelocities;
    const rCount = rVel.length;
    for (let i = 0; i < rCount; i++) {
      const i6 = i * 6;
      const fall = rVel[i] * dt;
      let x = rPos[i6] - 0.6 * dt;
      let y = rPos[i6 + 1] - fall;
      let z = rPos[i6 + 2] - 0.45 * dt;

      if (y < cy - 2.5) {
        y = cy + 9.5 + (i % 5) * 0.9;
        x = cx + ((i * 37) % 30 - 15) + Math.sin(t + i) * 1.2;
        z = cz + ((i * 53) % 30 - 15) + Math.cos(t + i) * 1.2;
      } else {
        if (x - cx > 16) x -= 32;
        else if (x - cx < -16) x += 32;
        if (z - cz > 16) z -= 32;
        else if (z - cz < -16) z += 32;
      }

      const streakLen = 0.38 + (i % 4) * 0.08;
      rPos[i6] = x;
      rPos[i6 + 1] = y;
      rPos[i6 + 2] = z;
      rPos[i6 + 3] = x + 0.04;
      rPos[i6 + 4] = y + streakLen;
      rPos[i6 + 5] = z + 0.03;
    }
    this.world.rainLines.geometry.attributes.position.needsUpdate = true;
    (this.world.rainLines.material as THREE.LineBasicMaterial).opacity = Math.max(
      0,
      0.24 * (1 - this.dawnProgress)
    );

    // Gently bob forest fireflies hovering around hiding bushes & Kavu
    const ffAttr = this.world.fireflyPoints.geometry.attributes.position;
    const ffArr = ffAttr.array as Float32Array;
    const ffBase = this.world.fireflyBasePositions;
    const ffPhase = this.world.fireflyPhases;
    for (let i = 0; i < ffPhase.length; i++) {
      const i3 = i * 3;
      const ph = ffPhase[i];
      ffArr[i3] = ffBase[i3] + Math.sin(t * 1.15 + ph) * 0.45;
      ffArr[i3 + 1] = ffBase[i3 + 1] + Math.sin(t * 1.8 + ph * 1.7) * 0.28;
      ffArr[i3 + 2] = ffBase[i3 + 2] + Math.cos(t * 1.05 + ph) * 0.45;
    }
    ffAttr.needsUpdate = true;
    (this.world.fireflyPoints.material as THREE.PointsMaterial).opacity =
      (0.65 + 0.3 * Math.sin(t * 2.8)) * (1 - this.dawnProgress);
  }

  private updatePooledStreetlights(refPos: THREE.Vector3): void {
    // Assign the 3 active PointLights to the 3 nearest working streetlight poles
    const poles = this.world.streetlights;
    const pooled = this.world.pooledStreetLights;
    const chosen: { idx: number; d2: number }[] = [];

    for (let i = 0; i < poles.length; i++) {
      if (poles[i].isBroken) continue;
      const d2 = poles[i].position.distanceToSquared(refPos);
      if (chosen.length < pooled.length) {
        chosen.push({ idx: i, d2 });
        chosen.sort((a, b) => a.d2 - b.d2);
      } else if (d2 < chosen[chosen.length - 1].d2) {
        chosen[chosen.length - 1] = { idx: i, d2 };
        chosen.sort((a, b) => a.d2 - b.d2);
      }
    }

    const t = this.elapsedTotal;
    for (let k = 0; k < pooled.length; k++) {
      const pl = pooled[k];
      if (k < chosen.length) {
        const pole = poles[chosen[k].idx];
        pl.position.copy(pole.position);
        const flicker =
          Math.sin(t * 9.5 + pole.flickerPhase) *
            Math.cos(t * 2.7 + pole.flickerPhase) >
          0.74
            ? 0.22
            : 1.0;
        pl.intensity = 9.5 * flicker * (1 - this.dawnProgress * 0.8);
      } else {
        pl.intensity = 0;
      }
    }
  }

  private updatePostProcessingUniforms(): void {
    if (!this.cinemaPass) return;
    const u = this.cinemaPass.uniforms;
    u.time.value = this.elapsedTotal;
    const stress = Math.max(this.dangerLevel, this.fear / 100);
    u.chromaticAmount.value = stress > 0.15 ? stress * 0.016 : 0.0012;
    u.vignetteDarkness.value = 0.68 + stress * 0.22;
    u.redTint.value = stress;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLost
    );

    this.exitPointerLockSafe();
    this.audio.dispose();
    this.world.dispose();
    this.textures.dispose();
    if (this.composer) {
      this.composer.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
