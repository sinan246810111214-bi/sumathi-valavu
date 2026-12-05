import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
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
  BIKE_AMBUSH_WAVES,
  BIKE_BAT_WAVES,
  BIKE_MAX_STABILITY,
  canLightStoneLamp,
  canRepairBike,
  CLUE_LORE,
  collectSpareBattery,
  computeBikeCameraShake,
  computeCameraBobAndSway,
  computeCharacterGroundingTransform,
  computeGunAimFocus,
  computeGunInspectTransform,
  computeMonsoonWeatherParams,
  computeReloadAmmo,
  computeVehicleGroundingTransform,
  countClues,
  evaluateBikeAmbushEncounter,
  evaluateBikeBatEncounter,
  evaluateCorpseCartFlashlightTension,
  evaluateGunshotEchoFlush,
  evaluateIllusionTrap,
  evaluateLandmarkJournalTriggers,
  evaluateStealthGunshot,
  evaluateSumathiBehavior,
  getObjectiveHint,
  GUN_INSPECT_DURATION_SEC,
  GUN_MAGAZINE_CAPACITY,
  isDarkHollowPickupRevealed,
  isStandardEscapeReached,
  ITEM_CATALOG,
  JOURNAL_CATALOG,
  type OrientedBox2D,
  resolveOrientedBoxCollision2D,
  stepBikeEscapePhysics,
  updateBatteryAndFlicker,
  updateFearMeter,
  updateStamina,
  useSpareBatteryCharge,
} from './rules';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  ClueLore,
  DeathReason,
  EndingType,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  InteractPrompt,
  InventoryItemId,
  JournalEntryId,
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
const _centerNdc = new THREE.Vector2(0, 0);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _nightBg = new THREE.Color(0x020306);
const _dawnBg = new THREE.Color(0xd99b66);
const _nightFog = new THREE.Color(0x030509);
const _dawnFog = new THREE.Color(0xe0aa75);
const _nightMoon = new THREE.Color(0x566f96);
const _dawnSun = new THREE.Color(0xffcfa0);

const SUMATHI_FBX_URL = 'https://files.catbox.moe/zy9e04.fbx';
const SUMATHI_TARGET_HEIGHT_METERS = 1.68;
const BIKE_GLB_URL = 'https://files.catbox.moe/kykixk.glb';
const BIKE_TARGET_LENGTH_METERS = 2.15;
const ABANDONED_CAR_GLB_URL = 'https://files.catbox.moe/mip2vg.glb';
const ABANDONED_CAR_TARGET_LENGTH_METERS = 4.85;
const ABANDONED_CAR_METER = 632;
const ABANDONED_CAR_LATERAL = -2.95;
const ABANDONED_CAR_YAW_OFFSET = Math.PI - 0.36;
const ABANDONED_CAR_TILT_Z = -0.075;
const ABANDONED_CAR_TILT_X = 0.025;
const CORPSE_CART_GLB_URL = 'https://files.catbox.moe/lotvw4.glb';
const CORPSE_CART_TARGET_LENGTH_METERS = 3.15;
const CORPSE_CART_METER = 835;
const CORPSE_CART_LATERAL = 2.55;
const CORPSE_CART_YAW_OFFSET = 0.62;
const CORPSE_CART_TILT_Z = 0.065;
const CORPSE_CART_TILT_X = -0.02;
const GUN_GLB_URL = 'https://files.catbox.moe/tamywp.glb';
const GUN_PICKUP_METER = 320;
const GUN_PICKUP_LATERAL = -2.15;
const CART_AMMO_METER = CORPSE_CART_METER - 1.45;
const CART_AMMO_LATERAL = CORPSE_CART_LATERAL - 1.55;
const NIGHT_FOG_DENSITY_BASE = 0.058;
const NIGHT_ENV_INTENSITY = 0.05;
const NIGHT_MOON_INTENSITY = 0.14;
const NIGHT_HEMI_INTENSITY = 0.12;
const FLASHLIGHT_MAX_INTENSITY = 58.0;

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
  private isMobileDevice: boolean;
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

  // Frame loop handles
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private hudSyncTimer = 0;
  private renderFrameCount = 0;

  // Input state
  private keys = new Set<string>();
  private virtualForward = 0;
  private virtualStrafe = 0;
  private virtualSprint = false;
  private virtualAutoSprint = false;
  private virtualBikeSteer = 0;
  private virtualBikeThrottle = 0;
  private virtualBikeBoost = false;
  private touchControlsActive = false;
  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Game state
  private phase: GamePhase = 'title';
  private phaseBeforePause: 'playing' | 'riding_bike' = 'playing';
  private yaw = 0;
  private pitch = 0;
  private playerPos = new THREE.Vector3();
  private playerMeter = 0;
  private eyeHeight = 1.66;
  private bobPhase = 0;
  private moveSpeedBlend = 0;
  private sprintBlend = 0;
  private crouchBlend = 0;
  private smoothedStrafe = 0;
  private isMovingThisFrame = false;
  private rawStrafeInput = 0;
  private stepAccum = 0;
  private trauma = 0;

  // Survival metrics
  private battery = 100;
  private spareBatteries = 0;
  private flashlightOn = true;
  private stamina = 100;
  private fear = 0;
  private dangerLevel = 0;
  private isCrouching = false;
  private isHiding = false;
  private isSprinting = false;
  private preHidePos = new THREE.Vector3();
  private activeHideSpot: WorldInteractable | null = null;

  // Inventory, journal & clues
  private inventory: InventoryItemId[] = [];
  private inventoryOpen = false;
  private journalEntries: JournalEntryId[] = [];
  private unreadJournalCount = 0;
  private activeClue: ClueLore | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private currentPrompt: InteractPrompt | null = null;
  private activeInteractable: WorldInteractable | null = null;

  // Enemy (Sumathi) & Illusion Trap state + FBX AnimationMixers
  private sumathiPos = new THREE.Vector3();
  private sumathiMode: SumathiMode = 'dormant';
  private sumathiModeTimer = 0;
  private sumathiMeter = 140;
  private illusionTriggered = false;
  private lampLit = false;
  private sumathiMixer: THREE.AnimationMixer | null = null;
  private sumathiWalkAction: THREE.AnimationAction | null = null;
  private illusionMixer: THREE.AnimationMixer | null = null;
  private illusionWalkAction: THREE.AnimationAction | null = null;
  private sumathiModelRoots: THREE.Object3D[] = [];
  private previewSumathiMode = false;
  private previewBikeRideMode = false;
  private previewCarMode = false;
  private previewCartMode = false;
  private previewHollowMode = false;
  private previewGunMode: 'none' | 'pickup' | 'equipped' | 'inspect' = 'none';
  private previewBikeStartMeter: number | null = null;
  private previewInitialFear: number | null = null;
  private graphicsQuality: GraphicsQuality = 'high';

  // Abandoned vintage rusted roadside car near the haunted bend (632m)
  private abandonedCarGroup: THREE.Group | null = null;
  private abandonedCarModelRoot: THREE.Object3D | null = null;
  private abandonedCarLight: THREE.PointLight | null = null;
  private abandonedCarBulbMat: THREE.MeshBasicMaterial | null = null;
  private abandonedCarHaloMat: THREE.SpriteMaterial | null = null;
  private abandonedCarDisposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = { geometries: [], materials: [], textures: [] };
  private abandonedCarCollider: OrientedBox2D | null = null;

  // Haunted wooden corpse cart near the end section of the road (835m)
  private corpseCartGroup: THREE.Group | null = null;
  private corpseCartModelRoot: THREE.Object3D | null = null;
  private corpseCartPos = new THREE.Vector3();
  private corpseCartCollider: OrientedBox2D | null = null;
  private corpseCartTensionCooldown = 0;

  // Custom 3D Gun (pickup prop + first-person viewmodel) & 6-bullet stealth combat state
  private gunPickupGroup: THREE.Group | null = null;
  private gunPickupModelRoot: THREE.Object3D | null = null;
  private gunViewGroup: THREE.Group | null = null;
  private gunViewModelRoot: THREE.Object3D | null = null;
  private gunMuzzleLight: THREE.PointLight | null = null;
  private gunMuzzleSprite: THREE.Sprite | null = null;
  private gunMuzzleSpriteMat: THREE.SpriteMaterial | null = null;
  private gunViewMaterials: THREE.MeshStandardMaterial[] = [];
  private gunCombatDisposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = { geometries: [], materials: [], textures: [] };
  private sumathiHitboxes: THREE.Mesh[] = [];
  private combatRaycaster = new THREE.Raycaster();
  private hasGun = false;
  private gunEquipped = false;
  private ammoLoaded = 0;
  private ammoReserve = 0;
  private gunReloadTimer = 0;
  private gunInspectTimer = 0;
  private gunFireCooldown = 0;
  private gunRecoil = 0;
  private muzzleFlashTimer = 0;
  private aimFocus = 0.4;
  private aimSpreadPx = 28;
  private aimTargetZone: 'none' | 'body' | 'head' = 'none';
  private sumathiHitsTaken = 0;
  private sumathiBanishedByGun = false;
  private sumathiStaggerTimer = 0;
  private sumathiDodgeLungeTimer = 0;
  private sumathiDodgeSide = 1;
  private enragedHuntTimer = 0;
  private lastGunshotEchoPos = new THREE.Vector3();
  private hasGunshotEchoTarget = false;
  private cartAmmoPos = new THREE.Vector3();
  private cartAmmoGlintMat: THREE.SpriteMaterial | null = null;
  private cartAmmoRingMat: THREE.MeshBasicMaterial | null = null;
  private cartAmmoLit = false;

  // Realistic 3D GLB Motorcycle state (wheels, manual steering, lean/tilt, ambushes, bats, crash)
  private bikeModelRoot: THREE.Object3D | null = null;
  private bikeWheelNodes: { node: THREE.Object3D; axis: 'x' | 'z'; sign: number }[] = [];
  private bikeMixer: THREE.AnimationMixer | null = null;
  private bikeLeanAngle = 0;
  private bikeLateral = 0;
  private bikeLateralVel = 0;
  private bikeSteerYaw = 0;
  private bikeSpeedKmh = 0;
  private bikeStability = BIKE_MAX_STABILITY;
  private bikeStumbleTimer = 0;
  private bikeInvulnTimer = 0;
  private bikeDodges = 0;
  private bikeBatDodges = 0;
  private bikeResolvedAmbushes: number[] = [];
  private bikeResolvedBats: number[] = [];
  private bikeScaredWaves = new Set<number>();
  private bikeScreechedBats = new Set<number>();
  private bikeNearMissAmbushIds = new Set<number>();
  private bikeNearMissBatIds = new Set<number>();
  private bikeNearMissBurst = 0;
  private bikeNearMissSide: -1 | 1 = 1;
  private bikeShakeIntensity = 0;
  private bikeThreatKind: 'sumathi' | 'bat' | null = null;
  private bikeDodgeHint: 'left' | 'right' | null = null;
  private bikeBoostActive = false;
  private bikeCrashTimer = 0;
  private bikeCrashRollDir = 1;
  private bikeCrashRoll = 0;
  private bikeCrashPitch = 0;
  private bikeCrashSlideSpeed = 0;
  private bikeCrashYaw = 0;
  private bikeCameraPos = new THREE.Vector3();
  private bikeCameraInitialized = false;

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
    const hasTouchPointer =
      typeof window !== 'undefined' &&
      ((typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches) ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (hasTouchPointer || Math.max(window.innerWidth, window.innerHeight) < 820);
    this.audio = new SumathiAudioEngine();
    const queryParams =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;
    this.previewSumathiMode = queryParams?.get('previewSumathi') === '1';
    this.previewBikeRideMode = queryParams?.get('previewBikeRide') === '1';
    this.previewCarMode = queryParams?.get('previewCar') === '1';
    this.previewCartMode = queryParams?.get('previewCart') === '1';
    this.previewHollowMode = queryParams?.get('previewHollow') === '1';
    const rawPreviewGun = queryParams?.get('previewGun');
    if (rawPreviewGun === 'equipped') {
      this.previewGunMode = 'equipped';
    } else if (rawPreviewGun === 'inspect') {
      this.previewGunMode = 'inspect';
    } else if (rawPreviewGun === '1' || rawPreviewGun === 'pickup') {
      this.previewGunMode = 'pickup';
    }
    const rawQuality = queryParams?.get('quality');
    let savedQuality: string | null = null;
    try {
      savedQuality =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('sumathi_graphics_quality')
          : null;
    } catch {
      savedQuality = null;
    }
    if (rawQuality === 'low' || rawQuality === 'high') {
      this.graphicsQuality = rawQuality;
    } else if (savedQuality === 'low' || savedQuality === 'high') {
      this.graphicsQuality = savedQuality;
    } else {
      this.graphicsQuality = this.isMobileDevice ? 'low' : 'high';
    }
    const rawBikeMeter = queryParams?.get('previewBikeMeter');
    if (rawBikeMeter !== null && rawBikeMeter !== '') {
      const parsed = Number(rawBikeMeter);
      if (Number.isFinite(parsed)) {
        this.previewBikeStartMeter = THREE.MathUtils.clamp(
          parsed,
          6,
          TOTAL_ROAD_METERS - 25
        );
      }
    }
    const rawFear = queryParams?.get('previewFear');
    if (rawFear !== null && rawFear !== '') {
      const parsedFear = Number(rawFear);
      if (Number.isFinite(parsedFear)) {
        this.previewInitialFear = THREE.MathUtils.clamp(parsedFear, 0, 100);
      }
    }

    // Renderer setup following Three.js, Mobile GPU & Software-WebGL guidelines (DPR strictly capped <= 1.5)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const maxDpr = this.isSoftwareGl || this.graphicsQuality === 'low' ? 1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsQuality === 'high';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Thick FogExp2 (Oppressive dark Kerala midnight fog so figures emerge eerily)
    this.scene = new THREE.Scene();
    this.scene.background = _nightBg.clone();
    this.scene.fog = new THREE.FogExp2(_nightFog.getHex(), NIGHT_FOG_DENSITY_BASE);

    // Subtle low-intensity studio environment map for realistic PBR response without washing out night darkness
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = NIGHT_ENV_INTENSITY;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.08, 195);
    this.scene.add(this.camera);

    // Very dim midnight ambient/moon rig so Sumathi remains concealed in dark fog until lit
    this.moonLight = new THREE.DirectionalLight(
      _nightMoon.getHex(),
      NIGHT_MOON_INTENSITY
    );
    this.moonLight.position.set(22, 46, 18);
    this.scene.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight(
      0x162238,
      0x040507,
      NIGHT_HEMI_INTENSITY
    );
    this.scene.add(this.hemiLight);

    // Player Hand-Held Flashlight (Sole real-time shadow caster with lightweight shadow map)
    this.flashlight = new THREE.SpotLight(
      0xfff1d6,
      FLASHLIGHT_MAX_INTENSITY,
      54,
      Math.PI / 4.6,
      0.48,
      1.1
    );
    this.flashlight.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
    if (!this.isSoftwareGl) {
      const shadowRes = this.isMobileDevice ? 512 : 1024;
      this.flashlight.shadow.mapSize.set(shadowRes, shadowRes);
      this.flashlight.shadow.camera.near = 0.4;
      this.flashlight.shadow.camera.far = this.isMobileDevice ? 34 : 42;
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

    // Procedural Textures & World (capped anisotropy for smooth mobile GPU performance)
    this.textures = createProceduralTextures(
      this.isMobileDevice || this.graphicsQuality === 'low'
        ? 1
        : Math.min(2, this.renderer.capabilities.getMaxAnisotropy())
    );
    this.world = buildSumathiWorld(this.scene, this.textures);
    this.setupSumathiCombatHitboxes();
    this.loadSumathiFbxModel();
    this.loadBikeGlbModel();
    this.loadAbandonedCarGlbModel();
    this.loadCorpseCartGlbModel();
    this.loadCustomGunGlbModel();
    this.buildBulletScavengePickups();
    this.optimizeStaticSceneMeshes();

    // Post-processing (GPU High quality only; bypassed automatically in Low quality / Software WebGL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      const bloomScale = this.isMobileDevice ? 0.5 : 1.0;
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.round(width * bloomScale)),
          Math.max(1, Math.round(height * bloomScale))
        ),
        this.isMobileDevice ? 0.42 : 0.55,
        0.42,
        0.74
      );
      this.composer.addPass(this.bloomPass);

      this.cinemaPass = new ShaderPass(HorrorCinemaShader);
      this.composer.addPass(this.cinemaPass);

      // Pre-warm shaders once on GPU
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyGraphicsQualitySettings();
    this.resetWorldState('title');
    this.bindEvents();
    this.syncBodyState();
    this.pushHudSnapshot();

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private optimizeStaticSceneMeshes(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean };
      if (!mesh.isMesh) return;
      if (!mesh.isSkinnedMesh) {
        mesh.frustumCulled = true;
      }
      if (mesh.isInstancedMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      }
    });
  }

  private optimizeLoadedTexture(
    tex: THREE.Texture | null | undefined,
    isSrgb = false
  ): void {
    if (!tex) return;
    if (isSrgb) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    const lowBudget = this.isMobileDevice || this.graphicsQuality === 'low';
    tex.anisotropy = lowBudget
      ? 1
      : Math.min(2, this.renderer.capabilities.getMaxAnisotropy());
    if (lowBudget) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
    }
    if (tex.image) {
      tex.needsUpdate = true;
    }
  }

  private applyGraphicsQualitySettings(): void {
    const isLow = this.graphicsQuality === 'low';
    const maxDpr = this.isSoftwareGl || isLow ? 1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

    const shadowsOn = !this.isSoftwareGl && !isLow;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.needsUpdate = true;
    this.flashlight.castShadow = shadowsOn;

    // Reduce particle draw budget in Low quality mode for mobile frame pacing
    if (this.world?.rainPoints) {
      const maxRain = this.world.rainVelocities.length;
      this.world.rainPoints.geometry.setDrawRange(
        0,
        isLow ? Math.min(110, maxRain) : maxRain
      );
    }
    if (this.world?.mistPoints) {
      const maxMist = this.world.mistSpeeds.length;
      this.world.mistPoints.geometry.setDrawRange(
        0,
        isLow ? Math.min(110, maxMist) : maxMist
      );
    }

    document.body.dataset.graphicsQuality = this.graphicsQuality;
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

  /**
   * Loads the realistic 3D motorcycle GLB via GLTFLoader, preserving all embedded
   * textures & PBR materials, grounding both tires firmly on y = 0, aligning forward
   * travel direction along +Z, positioning the headlight beam, and detecting wheel nodes.
   */
  private loadBikeGlbModel(): void {
    document.body.dataset.bikeModel = 'loading';
    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      BIKE_GLB_URL,
      (gltf) => {
        if (this.disposed) {
          this.disposeObjectHierarchy(gltf.scene);
          return;
        }

        const model = gltf.scene;
        let meshCount = 0;

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshCount++;
          mesh.frustumCulled = true;
          mesh.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
          mesh.receiveShadow = true;

          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          for (const mat of mats) {
            const pbr = mat as THREE.MeshStandardMaterial & {
              fog?: boolean;
              map?: THREE.Texture | null;
              normalMap?: THREE.Texture | null;
              roughnessMap?: THREE.Texture | null;
              metalnessMap?: THREE.Texture | null;
              emissiveMap?: THREE.Texture | null;
              aoMap?: THREE.Texture | null;
            };
            if ('fog' in pbr) {
              pbr.fog = true;
            }
            this.optimizeLoadedTexture(pbr.map, true);
            this.optimizeLoadedTexture(pbr.emissiveMap, true);
            this.optimizeLoadedTexture(pbr.normalMap, false);
            this.optimizeLoadedTexture(pbr.roughnessMap, false);
            this.optimizeLoadedTexture(pbr.metalnessMap, false);
            this.optimizeLoadedTexture(pbr.aoMap, false);
            mat.needsUpdate = true;
          }
        });

        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const grounding = computeVehicleGroundingTransform({
          minX: rawBox.min.x,
          minY: rawBox.min.y,
          minZ: rawBox.min.z,
          maxX: rawBox.max.x,
          maxY: rawBox.max.y,
          maxZ: rawBox.max.z,
          targetLengthMeters: BIKE_TARGET_LENGTH_METERS,
        });

        // Wrap in a pivot aligned to local +Z forward with both tires planted cleanly at y = 0
        const bikePivot = new THREE.Group();
        bikePivot.name = 'PlayerMotorcycleGlbPivot';
        model.scale.setScalar(grounding.scale);
        model.position.set(grounding.offsetX, grounding.offsetY, grounding.offsetZ);
        bikePivot.rotation.y = grounding.baseYawOffset;
        bikePivot.add(model);
        this.world.bikeLeanGroup.add(bikePivot);

        // Align headlamp glow, volumetric cone, and forward SpotLight with the loaded bike front
        this.world.bikeHeadlightBulb.position.set(
          0,
          grounding.headlightY,
          grounding.headlightZ
        );
        this.world.bikeHeadlightCone.position.set(
          0,
          grounding.headlightY,
          grounding.headlightZ + 0.04
        );
        this.world.bikeHeadlightSpot.position.set(
          0,
          grounding.headlightY + 0.02,
          grounding.headlightZ + 0.06
        );
        this.world.bikeHeadlightTarget.position.set(
          0,
          Math.max(0.2, grounding.headlightY - 0.62),
          grounding.headlightZ + 16.0
        );
        this.world.bikeHeadlightLight.position.set(
          0,
          grounding.headlightY + 0.08,
          grounding.headlightZ + 0.9
        );

        // Detect wheel nodes for smooth speed-synced wheel rotation while riding
        const wheelNodes: { node: THREE.Object3D; axis: 'x' | 'z'; sign: number }[] = [];
        const wheelAncestorSet = new Set<THREE.Object3D>();
        const isAlignedAlongX = rawSize.x > rawSize.z;
        const wheelAxis: 'x' | 'z' = isAlignedAlongX ? 'z' : 'x';
        const wheelNames: string[] = [];

        model.traverse((obj) => {
          if (!obj.name) return;
          if (!/wheel|tire|tyre|rim|spoke|front_w|rear_w|back_w/i.test(obj.name)) {
            return;
          }
          // Skip child meshes whose parent wheel group is already tracked
          let cur: THREE.Object3D | null = obj.parent;
          while (cur) {
            if (wheelAncestorSet.has(cur)) return;
            cur = cur.parent;
          }
          wheelAncestorSet.add(obj);
          wheelNodes.push({
            node: obj,
            axis: wheelAxis,
            sign: isAlignedAlongX ? -1 : 1,
          });
          wheelNames.push(obj.name);
        });

        this.bikeWheelNodes = wheelNodes;
        this.bikeModelRoot = model;

        if (gltf.animations && gltf.animations.length > 0) {
          this.bikeMixer = new THREE.AnimationMixer(model);
          for (const clip of gltf.animations) {
            const act = this.bikeMixer.clipAction(clip);
            act.setLoop(THREE.LoopRepeat, Infinity);
            act.play();
          }
        }

        document.body.dataset.bikeModel = 'loaded';
        document.body.dataset.bikeMeta = JSON.stringify({
          rawSize: [
            Number(rawSize.x.toFixed(3)),
            Number(rawSize.y.toFixed(3)),
            Number(rawSize.z.toFixed(3)),
          ],
          scale: Number(grounding.scale.toFixed(5)),
          yawOffsetDeg: Math.round((grounding.baseYawOffset * 180) / Math.PI),
          offsetY: Number(grounding.offsetY.toFixed(3)),
          meshCount,
          wheelNodes: wheelNames.slice(0, 8),
        });
      },
      undefined,
      (err) => {
        document.body.dataset.bikeModel = 'error';
        console.error('Failed to load Bike GLB model:', err);
      }
    );
  }

  /**
   * Loads the abandoned vintage rusted car GLB asynchronously via GLTFLoader,
   * normalizes its proportions relative to the player & road width, grounds it firmly
   * on the roadside near the haunted Sumathi Valavu bend (632m) with a natural crash angle
   * & tilt, adds an eerie flickering dim warm headlight/hazard glow on the road-facing corner,
   * and registers a solid 2D oriented bounding-box collider for both player and Sumathi.
   */
  private loadAbandonedCarGlbModel(): void {
    document.body.dataset.abandonedCarModel = 'loading';

    const carPt = roadToWorld(ABANDONED_CAR_METER, ABANDONED_CAR_LATERAL);
    const carTan = getRoadTangent(ABANDONED_CAR_METER);
    const roadYaw = Math.atan2(carTan.x, carTan.z);
    const carYaw = roadYaw + ABANDONED_CAR_YAW_OFFSET;

    // Register immediate fallback collider matching classic sedan dimensions until GLB settles
    const defaultHalfW = 0.94;
    const defaultHalfL = ABANDONED_CAR_TARGET_LENGTH_METERS * 0.5;
    this.abandonedCarCollider = {
      centerX: carPt.x,
      centerZ: carPt.z,
      yaw: carYaw,
      halfX: defaultHalfW,
      halfZ: defaultHalfL,
    };

    const carRoot = new THREE.Group();
    carRoot.name = 'AbandonedRustedCarRoot';
    carRoot.position.set(
      carPt.x,
      getGroundHeight(carPt.x, carPt.z),
      carPt.z
    );
    carRoot.rotation.set(ABANDONED_CAR_TILT_X, carYaw, ABANDONED_CAR_TILT_Z);
    this.scene.add(carRoot);
    this.abandonedCarGroup = carRoot;

    // Eerie flickering dim warm headlight / hazard glow mounted on the road-facing front lamp
    const hazardGroup = new THREE.Group();
    hazardGroup.name = 'AbandonedCarHazardGlow';
    carRoot.add(hazardGroup);

    const bulbGeo = new THREE.SphereGeometry(0.085, 12, 10);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: 0xffb34d,
      transparent: true,
      opacity: 0.9,
      fog: true,
    });
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
    hazardGroup.add(bulbMesh);

    // Soft radial halo sprite (eliminates harsh cone geometry edges in dark fog)
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hCtx = haloCanvas.getContext('2d');
    if (hCtx) {
      const grad = hCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 210, 130, 0.95)');
      grad.addColorStop(0.28, 'rgba(255, 158, 56, 0.45)');
      grad.addColorStop(0.65, 'rgba(255, 118, 28, 0.12)');
      grad.addColorStop(1, 'rgba(255, 95, 20, 0)');
      hCtx.fillStyle = grad;
      hCtx.fillRect(0, 0, 128, 128);
    }
    const haloTex = new THREE.CanvasTexture(haloCanvas);
    haloTex.colorSpace = THREE.SRGBColorSpace;
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xffa642,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.set(1.45, 1.45, 1);
    haloSprite.position.set(0, 0, 0.08);
    hazardGroup.add(haloSprite);

    const hazardLight = new THREE.PointLight(0xff9c38, 4.0, 16.0, 1.75);
    hazardLight.position.set(-0.26, 0.18, 0.65);
    hazardGroup.add(hazardLight);

    this.abandonedCarLight = hazardLight;
    this.abandonedCarBulbMat = bulbMat;
    this.abandonedCarHaloMat = haloMat;
    this.abandonedCarDisposables.geometries.push(bulbGeo);
    this.abandonedCarDisposables.materials.push(bulbMat, haloMat);
    this.abandonedCarDisposables.textures.push(haloTex);

    const positionHazardCorner = (halfW: number, height: number, halfL: number) => {
      // Road-facing front headlight corner (-X, +Z in spun-out car local frame)
      hazardGroup.position.set(
        -halfW * 0.66,
        Math.max(0.46, height * 0.44),
        halfL * 0.94
      );
    };
    positionHazardCorner(defaultHalfW, 1.32, defaultHalfL);

    const groundCarOnTerrain = (halfW: number, halfL: number) => {
      const cosY = Math.cos(carYaw);
      const sinY = Math.sin(carYaw);
      const corners: [number, number][] = [
        [-halfW, -halfL],
        [halfW, -halfL],
        [-halfW, halfL],
        [halfW, halfL],
      ];
      let minCornerY = getGroundHeight(carPt.x, carPt.z);
      let sumCornerY = 0;
      for (const [lx, lz] of corners) {
        const wx = carPt.x + lx * cosY + lz * sinY;
        const wz = carPt.z - lx * sinY + lz * cosY;
        const gy = getGroundHeight(wx, wz);
        if (gy < minCornerY) minCornerY = gy;
        sumCornerY += gy;
      }
      const avgCornerY = sumCornerY / corners.length;
      const tiltSinkComp = Math.sin(Math.abs(ABANDONED_CAR_TILT_Z)) * halfW * 0.55;
      carRoot.position.y = Math.min(avgCornerY, minCornerY + 0.05) - tiltSinkComp;
    };
    groundCarOnTerrain(defaultHalfW, defaultHalfL);

    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      ABANDONED_CAR_GLB_URL,
      (gltf) => {
        if (this.disposed) {
          this.disposeObjectHierarchy(gltf.scene);
          return;
        }

        const model = gltf.scene;
        let meshCount = 0;
        const studioPlanesToStrip: THREE.Object3D[] = [];

        // First strip any baked flat studio floor plane (e.g. Sketchfab Plane001) so bounding box reflects only the car body
        model.updateMatrixWorld(true);
        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mBox = new THREE.Box3().setFromObject(mesh);
          const mSize = mBox.getSize(new THREE.Vector3());
          const isStudioFloorPlane =
            /^plane\d*/i.test(mesh.name) ||
            (mSize.y < 1e-2 && Math.max(mSize.x, mSize.z) > 10);
          if (isStudioFloorPlane) {
            studioPlanesToStrip.push(mesh);
          }
        });
        for (const planeObj of studioPlanesToStrip) {
          planeObj.parent?.remove(planeObj);
          this.disposeObjectHierarchy(planeObj);
        }

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshCount++;
          mesh.frustumCulled = true;
          mesh.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
          mesh.receiveShadow = true;

          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          for (const mat of mats) {
            const pbr = mat as THREE.MeshStandardMaterial & {
              fog?: boolean;
              map?: THREE.Texture | null;
              normalMap?: THREE.Texture | null;
              roughnessMap?: THREE.Texture | null;
              metalnessMap?: THREE.Texture | null;
              emissiveMap?: THREE.Texture | null;
              aoMap?: THREE.Texture | null;
            };
            if ('fog' in pbr) {
              pbr.fog = true;
            }
            // Calibrate glTF metallic-roughness for weathered rusted iron in a dark scene without IBL
            if (typeof pbr.metalness === 'number') {
              pbr.metalness = Math.min(pbr.metalness, 0.18);
            }
            if (typeof pbr.roughness === 'number') {
              pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.58, 0.86);
            }
            if (pbr.aoMap && typeof pbr.aoMapIntensity === 'number') {
              pbr.aoMapIntensity = 0.48;
            }
            this.optimizeLoadedTexture(pbr.map, true);
            this.optimizeLoadedTexture(pbr.emissiveMap, true);
            this.optimizeLoadedTexture(pbr.normalMap, false);
            this.optimizeLoadedTexture(pbr.roughnessMap, false);
            this.optimizeLoadedTexture(pbr.metalnessMap, false);
            this.optimizeLoadedTexture(pbr.aoMap, false);
            mat.needsUpdate = true;
          }
        });

        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const grounding = computeVehicleGroundingTransform({
          minX: rawBox.min.x,
          minY: rawBox.min.y,
          minZ: rawBox.min.z,
          maxX: rawBox.max.x,
          maxY: rawBox.max.y,
          maxZ: rawBox.max.z,
          targetLengthMeters: ABANDONED_CAR_TARGET_LENGTH_METERS,
        });

        const carPivot = new THREE.Group();
        carPivot.name = 'AbandonedRustedCarPivot';
        model.scale.setScalar(grounding.scale);
        model.position.set(grounding.offsetX, grounding.offsetY, grounding.offsetZ);
        carPivot.rotation.y = grounding.baseYawOffset;
        carPivot.add(model);
        carRoot.add(carPivot);

        // Compute exact scaled width/height/length after pivot alignment
        carPivot.updateMatrixWorld(true);
        const savedRotX = carRoot.rotation.x;
        const savedRotY = carRoot.rotation.y;
        const savedRotZ = carRoot.rotation.z;
        const savedPos = carRoot.position.clone();
        carRoot.position.set(0, 0, 0);
        carRoot.rotation.set(0, 0, 0);
        carRoot.updateMatrixWorld(true);
        const localAlignedBox = new THREE.Box3().setFromObject(carPivot);
        carRoot.position.copy(savedPos);
        carRoot.rotation.set(savedRotX, savedRotY, savedRotZ);
        carRoot.updateMatrixWorld(true);

        const alignedSize = localAlignedBox.getSize(new THREE.Vector3());
        const halfW = THREE.MathUtils.clamp(alignedSize.x * 0.49, 0.72, 1.25);
        const halfL = THREE.MathUtils.clamp(alignedSize.z * 0.49, 1.9, 2.7);
        const height = THREE.MathUtils.clamp(alignedSize.y, 1.05, 2.2);

        this.abandonedCarCollider = {
          centerX: carPt.x,
          centerZ: carPt.z,
          yaw: carYaw,
          halfX: halfW,
          halfZ: halfL,
        };
        groundCarOnTerrain(halfW, halfL);
        positionHazardCorner(halfW, height, halfL);

        this.abandonedCarModelRoot = model;
        document.body.dataset.abandonedCarModel = 'loaded';
        document.body.dataset.abandonedCarMeta = JSON.stringify({
          rawSize: [
            Number(rawSize.x.toFixed(3)),
            Number(rawSize.y.toFixed(3)),
            Number(rawSize.z.toFixed(3)),
          ],
          alignedSize: [
            Number(alignedSize.x.toFixed(2)),
            Number(alignedSize.y.toFixed(2)),
            Number(alignedSize.z.toFixed(2)),
          ],
          scale: Number(grounding.scale.toFixed(5)),
          meshCount,
          strippedPlanes: studioPlanesToStrip.length,
          meter: ABANDONED_CAR_METER,
        });
      },
      undefined,
      (err) => {
        console.warn('Abandoned car GLB failed to load:', err);
        document.body.dataset.abandonedCarModel = 'error';
      }
    );
  }

  /**
   * Mounts invisible head & body raycast proxy hitboxes on Sumathi so stealth
   * headshots (1-shot banish) vs body hits (stagger + 2-shot banish) are exact and fast.
   */
  private setupSumathiCombatHitboxes(): void {
    const invisMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    });
    const headGeo = new THREE.SphereGeometry(0.25, 10, 8);
    const headMesh = new THREE.Mesh(headGeo, invisMat);
    headMesh.name = 'SumathiHeadHitbox';
    headMesh.position.set(0, 1.5, 0);
    headMesh.userData.hitZone = 'head';
    this.world.sumathiGroup.add(headMesh);

    const bodyGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.24, 10);
    const bodyMesh = new THREE.Mesh(bodyGeo, invisMat);
    bodyMesh.name = 'SumathiBodyHitbox';
    bodyMesh.position.set(0, 0.74, 0);
    bodyMesh.userData.hitZone = 'body';
    this.world.sumathiGroup.add(bodyMesh);

    this.sumathiHitboxes = [headMesh, bodyMesh];
    this.gunCombatDisposables.geometries.push(headGeo, bodyGeo);
    this.gunCombatDisposables.materials.push(invisMat);
  }

  /**
   * Loads the haunted wooden corpse cart GLB (lotvw4.glb) near the end section of the road (835m),
   * auto-normalizes scale to realistic cart & human body proportions, grounds firmly with diagonal
   * panic angle + slight tilt, enables shadows, and registers a solid 2D OBB collider.
   */
  private loadCorpseCartGlbModel(): void {
    document.body.dataset.corpseCartModel = 'loading';

    const cartPt = roadToWorld(CORPSE_CART_METER, CORPSE_CART_LATERAL);
    const cartTan = getRoadTangent(CORPSE_CART_METER);
    const roadYaw = Math.atan2(cartTan.x, cartTan.z);
    const cartYaw = roadYaw + CORPSE_CART_YAW_OFFSET;
    this.corpseCartPos.set(cartPt.x, getGroundHeight(cartPt.x, cartPt.z), cartPt.z);

    const defaultHalfW = 0.85;
    const defaultHalfL = CORPSE_CART_TARGET_LENGTH_METERS * 0.5;
    this.corpseCartCollider = {
      centerX: cartPt.x,
      centerZ: cartPt.z,
      yaw: cartYaw,
      halfX: defaultHalfW,
      halfZ: defaultHalfL,
    };

    const cartRoot = new THREE.Group();
    cartRoot.name = 'HauntedCorpseCartRoot';
    cartRoot.position.copy(this.corpseCartPos);
    cartRoot.rotation.set(CORPSE_CART_TILT_X, cartYaw, CORPSE_CART_TILT_Z);
    this.scene.add(cartRoot);
    this.corpseCartGroup = cartRoot;

    const groundCartOnTerrain = (halfW: number, halfL: number) => {
      const cosY = Math.cos(cartYaw);
      const sinY = Math.sin(cartYaw);
      const corners: [number, number][] = [
        [-halfW, -halfL],
        [halfW, -halfL],
        [-halfW, halfL],
        [halfW, halfL],
      ];
      let minCornerY = getGroundHeight(cartPt.x, cartPt.z);
      let sumCornerY = 0;
      for (const [lx, lz] of corners) {
        const wx = cartPt.x + lx * cosY + lz * sinY;
        const wz = cartPt.z - lx * sinY + lz * cosY;
        const gy = getGroundHeight(wx, wz);
        if (gy < minCornerY) minCornerY = gy;
        sumCornerY += gy;
      }
      const avgCornerY = sumCornerY / corners.length;
      const tiltSinkComp = Math.sin(Math.abs(CORPSE_CART_TILT_Z)) * halfW * 0.5;
      cartRoot.position.y = Math.min(avgCornerY, minCornerY + 0.04) - tiltSinkComp;
      this.corpseCartPos.y = cartRoot.position.y;
    };
    groundCartOnTerrain(defaultHalfW, defaultHalfL);

    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      CORPSE_CART_GLB_URL,
      (gltf) => {
        if (this.disposed) {
          this.disposeObjectHierarchy(gltf.scene);
          return;
        }

        const model = gltf.scene;
        let meshCount = 0;

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshCount++;
          mesh.frustumCulled = true;
          mesh.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
          mesh.receiveShadow = true;

          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          for (const mat of mats) {
            const pbr = mat as THREE.MeshStandardMaterial & {
              fog?: boolean;
              map?: THREE.Texture | null;
              normalMap?: THREE.Texture | null;
              roughnessMap?: THREE.Texture | null;
              metalnessMap?: THREE.Texture | null;
              emissiveMap?: THREE.Texture | null;
              aoMap?: THREE.Texture | null;
            };
            if ('fog' in pbr) pbr.fog = true;
            // Calibrate weathered wood & linen shroud PBR for dark scene visibility without IBL
            if (typeof pbr.metalness === 'number') {
              pbr.metalness = Math.min(pbr.metalness, 0.14);
            }
            if (typeof pbr.roughness === 'number') {
              pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.65, 0.92);
            }
            if (pbr.aoMap && typeof pbr.aoMapIntensity === 'number') {
              pbr.aoMapIntensity = 0.32;
            }
            if (pbr.emissive && typeof pbr.emissive.setHex === 'function') {
              pbr.emissive.setHex(0x2d261d);
              pbr.emissiveIntensity = 0.28;
            }
            this.optimizeLoadedTexture(pbr.map, true);
            this.optimizeLoadedTexture(pbr.emissiveMap, true);
            this.optimizeLoadedTexture(pbr.normalMap, false);
            this.optimizeLoadedTexture(pbr.roughnessMap, false);
            this.optimizeLoadedTexture(pbr.metalnessMap, false);
            this.optimizeLoadedTexture(pbr.aoMap, false);
            mat.needsUpdate = true;
          }
        });

        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const grounding = computeVehicleGroundingTransform({
          minX: rawBox.min.x,
          minY: rawBox.min.y,
          minZ: rawBox.min.z,
          maxX: rawBox.max.x,
          maxY: rawBox.max.y,
          maxZ: rawBox.max.z,
          targetLengthMeters: CORPSE_CART_TARGET_LENGTH_METERS,
        });

        const cartPivot = new THREE.Group();
        cartPivot.name = 'HauntedCorpseCartPivot';
        model.scale.setScalar(grounding.scale);
        model.position.set(grounding.offsetX, grounding.offsetY, grounding.offsetZ);
        cartPivot.rotation.y = grounding.baseYawOffset;
        cartPivot.add(model);
        cartRoot.add(cartPivot);

        const savedRotX = cartRoot.rotation.x;
        const savedRotY = cartRoot.rotation.y;
        const savedRotZ = cartRoot.rotation.z;
        const savedPos = cartRoot.position.clone();
        cartRoot.position.set(0, 0, 0);
        cartRoot.rotation.set(0, 0, 0);
        cartRoot.updateMatrixWorld(true);
        const localAlignedBox = new THREE.Box3().setFromObject(cartPivot);
        cartRoot.position.copy(savedPos);
        cartRoot.rotation.set(savedRotX, savedRotY, savedRotZ);
        cartRoot.updateMatrixWorld(true);

        const alignedSize = localAlignedBox.getSize(new THREE.Vector3());
        const halfW = THREE.MathUtils.clamp(alignedSize.x * 0.48, 0.62, 1.35);
        const halfL = THREE.MathUtils.clamp(alignedSize.z * 0.48, 1.15, 1.95);

        this.corpseCartCollider = {
          centerX: cartPt.x,
          centerZ: cartPt.z,
          yaw: cartYaw,
          halfX: halfW,
          halfZ: halfL,
        };
        groundCartOnTerrain(halfW, halfL);

        this.corpseCartModelRoot = model;
        document.body.dataset.corpseCartModel = 'loaded';
        document.body.dataset.corpseCartMeta = JSON.stringify({
          rawSize: [
            Number(rawSize.x.toFixed(2)),
            Number(rawSize.y.toFixed(2)),
            Number(rawSize.z.toFixed(2)),
          ],
          alignedSize: [
            Number(alignedSize.x.toFixed(2)),
            Number(alignedSize.y.toFixed(2)),
            Number(alignedSize.z.toFixed(2)),
          ],
          scale: Number(grounding.scale.toFixed(5)),
          meshCount,
          meter: CORPSE_CART_METER,
        });
      },
      undefined,
      (err) => {
        console.warn('Corpse cart GLB failed to load:', err);
        document.body.dataset.corpseCartModel = 'error';
      }
    );
  }

  /**
   * Loads the custom 3D gun model (tamywp.glb) for BOTH:
   * 1. The in-world roadside crate pickup at 320m (with subtle amber highlight, 0 loaded bullets)
   * 2. The first-person right-hand viewmodel with forward-aligned barrel, sway, recoil & muzzle flash.
   */
  private loadCustomGunGlbModel(): void {
    document.body.dataset.gunModel = 'loading';

    // 1. Roadside wooden crate + subtle glowing pickup rig at 320m
    const gunWorldPt = roadToWorld(GUN_PICKUP_METER, GUN_PICKUP_LATERAL);
    const groundY = getGroundHeight(gunWorldPt.x, gunWorldPt.z);
    const crateGeo = new THREE.BoxGeometry(0.76, 0.56, 0.58);
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.textures.rubberBark,
      color: 0x8c7054,
      emissive: 0x1c140b,
      emissiveIntensity: 0.25,
      roughness: 0.86,
      metalness: 0.05,
    });
    const crateMesh = new THREE.Mesh(crateGeo, crateMat);
    crateMesh.position.set(gunWorldPt.x, groundY + 0.28, gunWorldPt.z);
    crateMesh.rotation.y = 0.42;
    crateMesh.castShadow = false;
    crateMesh.receiveShadow = true;
    crateMesh.frustumCulled = true;
    this.scene.add(crateMesh);
    this.gunCombatDisposables.geometries.push(crateGeo);
    this.gunCombatDisposables.materials.push(crateMat);

    const gunPickupGroup = new THREE.Group();
    gunPickupGroup.name = 'CustomGunPickupProp';
    const pickupBaseY = groundY + 0.68;
    gunPickupGroup.position.set(gunWorldPt.x, pickupBaseY, gunWorldPt.z);

    // Lightweight additive glow sprite instead of an extra PointLight (mobile GPU optimization)
    const pickupHaloMat = new THREE.SpriteMaterial({
      map: this.textures.fireflySprite,
      color: 0xf6b95c,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pickupHaloSprite = new THREE.Sprite(pickupHaloMat);
    pickupHaloSprite.scale.set(0.72, 0.72, 1);
    pickupHaloSprite.position.set(0, 0.14, 0);
    gunPickupGroup.add(pickupHaloSprite);
    this.gunCombatDisposables.materials.push(pickupHaloMat);

    const ringGeo = new THREE.RingGeometry(0.18, 0.24, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4c46b,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -0.1;
    gunPickupGroup.add(ringMesh);
    this.gunCombatDisposables.geometries.push(ringGeo);
    this.gunCombatDisposables.materials.push(ringMat);

    this.scene.add(gunPickupGroup);
    this.gunPickupGroup = gunPickupGroup;

    this.world.interactables.push({
      id: 'pickup_custom_gun',
      kind: 'gun',
      labelMl: 'പഴയ തോക്ക് എടുക്കുക / Pick up Gun [E]',
      sublabelMl: 'ബുള്ളറ്റുകൾ ഇല്ല (0/0) — 3 സ്ഥലങ്ങളിൽ നിന്ന് 6 ബുള്ളറ്റുകൾ തേടുക',
      position: new THREE.Vector3(gunWorldPt.x, pickupBaseY, gunWorldPt.z),
      radius: 3.1,
      mesh: gunPickupGroup,
      baseY: pickupBaseY,
      collected: false,
    });

    // 2. First-person right-hand gun viewmodel container attached to camera
    const gunViewGroup = new THREE.Group();
    gunViewGroup.name = 'FirstPersonGunViewmodel';
    gunViewGroup.position.set(0.22, -0.2, -0.44);
    gunViewGroup.visible = false;
    this.camera.add(gunViewGroup);
    this.gunViewGroup = gunViewGroup;

    // Muzzle flash point light & radial additive flash sprite at the barrel tip (-Z forward)
    const flashCanvas = document.createElement('canvas');
    flashCanvas.width = 128;
    flashCanvas.height = 128;
    const fCtx = flashCanvas.getContext('2d');
    if (fCtx) {
      const grad = fCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
      grad.addColorStop(0, 'rgba(255, 250, 220, 1)');
      grad.addColorStop(0.28, 'rgba(255, 196, 86, 0.85)');
      grad.addColorStop(0.65, 'rgba(255, 118, 30, 0.25)');
      grad.addColorStop(1, 'rgba(255, 90, 10, 0)');
      fCtx.fillStyle = grad;
      fCtx.fillRect(0, 0, 128, 128);
    }
    const flashTex = new THREE.CanvasTexture(flashCanvas);
    flashTex.colorSpace = THREE.SRGBColorSpace;
    flashTex.generateMipmaps = false;
    flashTex.minFilter = THREE.LinearFilter;
    const flashMat = new THREE.SpriteMaterial({
      map: flashTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.scale.set(0.32, 0.32, 1);
    flashSprite.position.set(0, 0.045, -0.34);
    flashSprite.visible = false;
    gunViewGroup.add(flashSprite);

    const muzzleLight = new THREE.PointLight(0xffbb55, 0, 12, 1.8);
    muzzleLight.position.set(0, 0.045, -0.38);
    gunViewGroup.add(muzzleLight);

    this.gunMuzzleSprite = flashSprite;
    this.gunMuzzleSpriteMat = flashMat;
    this.gunMuzzleLight = muzzleLight;
    this.gunCombatDisposables.textures.push(flashTex);
    this.gunCombatDisposables.materials.push(flashMat);

    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      GUN_GLB_URL,
      (gltf) => {
        if (this.disposed) {
          this.disposeObjectHierarchy(gltf.scene);
          return;
        }

        const rawModel = gltf.scene;
        let meshCount = 0;

        rawModel.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(rawModel);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const rawCenter = rawBox.getCenter(new THREE.Vector3());
        const longestAxis = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

        // Optimize textures once across the shared GLB before creating the pickup clone
        const seenTextures = new Set<THREE.Texture>();
        rawModel.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshCount++;
          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          for (const mat of mats) {
            const pbr = mat as THREE.MeshStandardMaterial & {
              fog?: boolean;
              map?: THREE.Texture | null;
              normalMap?: THREE.Texture | null;
              roughnessMap?: THREE.Texture | null;
              metalnessMap?: THREE.Texture | null;
              emissiveMap?: THREE.Texture | null;
              aoMap?: THREE.Texture | null;
            };
            const opt = (tex: THREE.Texture | null | undefined, isSrgb: boolean) => {
              if (!tex || seenTextures.has(tex)) return;
              seenTextures.add(tex);
              this.optimizeLoadedTexture(tex, isSrgb);
            };
            opt(pbr.map, true);
            opt(pbr.emissiveMap, true);
            opt(pbr.normalMap, false);
            opt(pbr.roughnessMap, false);
            opt(pbr.metalnessMap, false);
            opt(pbr.aoMap, false);
          }
        });

        // Clone for the glowing in-world roadside crate pickup prop (fog-aware world lighting)
        const pickupClone = rawModel.clone(true);
        pickupClone.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.frustumCulled = true;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          for (const mat of mats) {
            const pbr = mat as THREE.MeshStandardMaterial;
            if ('fog' in pbr) pbr.fog = true;
            if (typeof pbr.metalness === 'number') {
              pbr.metalness = Math.min(pbr.metalness, 0.28);
            }
            if (typeof pbr.roughness === 'number') {
              pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.36, 0.72);
            }
            if (pbr.aoMap && typeof pbr.aoMapIntensity === 'number') {
              pbr.aoMapIntensity = 0.35;
            }
            if (pbr.emissive && typeof pbr.emissive.setHex === 'function') {
              pbr.emissive.setHex(0x3a2d1b);
              pbr.emissiveIntensity = 0.38;
            }
            mat.needsUpdate = true;
          }
        });

        // Dedicated cloned material(s) once at load time for the first-person viewmodel (zero per-frame allocations)
        const viewMatCache = new Map<THREE.Material, THREE.Material>();
        this.gunViewMaterials = [];
        rawModel.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          // Camera-attached viewmodel must never frustum-cull during close-up inspect rotations
          mesh.frustumCulled = false;
          mesh.castShadow = false;
          mesh.receiveShadow = false;

          const cloneViewMat = (mat: THREE.Material): THREE.Material => {
            const existing = viewMatCache.get(mat);
            if (existing) return existing;
            const cloned = mat.clone();
            const pbr = cloned as THREE.MeshStandardMaterial;
            if ('fog' in pbr) pbr.fog = false;
            if (pbr.color && typeof pbr.color.setHex === 'function') {
              pbr.color.setHex(pbr.map ? 0xffffff : 0xcbd4e0);
            }
            if (typeof pbr.metalness === 'number') {
              pbr.metalness = Math.min(pbr.metalness, 0.22);
            }
            if (typeof pbr.roughness === 'number') {
              pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.36, 0.64);
            }
            if (pbr.aoMap && typeof pbr.aoMapIntensity === 'number') {
              pbr.aoMapIntensity = 0.22;
            }
            if (pbr.emissive && typeof pbr.emissive.setHex === 'function') {
              // Subtle dark steel ambient lift so gunmetal silhouette & ornate details read clearly in horror night lighting without pale washout
              pbr.emissive.setHex(0x282f3a);
              pbr.emissiveIntensity = 0.42;
              this.gunViewMaterials.push(pbr);
            }
            cloned.needsUpdate = true;
            viewMatCache.set(mat, cloned);
            this.gunCombatDisposables.materials.push(cloned);
            return cloned;
          };

          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(cloneViewMat);
          } else if (mesh.material) {
            mesh.material = cloneViewMat(mesh.material);
          }
        });

        // Normalize first-person viewmodel: scale length to 0.48m and align barrel cleanly straight forward along camera -Z
        const viewScale = 0.48 / longestAxis;
        const viewPivot = new THREE.Group();
        viewPivot.name = 'GunViewmodelPivot';
        rawModel.scale.setScalar(viewScale);
        rawModel.position.set(
          -rawCenter.x * viewScale,
          -rawCenter.y * viewScale,
          -rawCenter.z * viewScale
        );
        // Align longest barrel axis (+X in tamywp.glb) straight down camera -Z
        viewPivot.rotation.y = rawSize.x >= rawSize.z ? Math.PI / 2 : 0;
        viewPivot.add(rawModel);
        gunViewGroup.add(viewPivot);
        this.gunViewModelRoot = rawModel;

        // Position muzzle flash cleanly right at the normalized barrel tip
        const muzzleZ = -(rawSize.x >= rawSize.z ? rawSize.x : rawSize.z) * viewScale * 0.52;
        const muzzleY = rawSize.y * viewScale * 0.14;
        flashSprite.position.set(0, muzzleY, muzzleZ);
        muzzleLight.position.set(0, muzzleY, muzzleZ - 0.04);

        const pickupScale = 0.54 / longestAxis;
        pickupClone.scale.setScalar(pickupScale);
        pickupClone.position.set(
          -rawCenter.x * pickupScale,
          -rawCenter.y * pickupScale + 0.04,
          -rawCenter.z * pickupScale
        );
        const pickupPivot = new THREE.Group();
        pickupPivot.rotation.set(0.18, 0.35, -0.1);
        pickupPivot.add(pickupClone);
        gunPickupGroup.add(pickupPivot);
        this.gunPickupModelRoot = pickupClone;

        if (this.phase === 'playing') {
          if (this.previewGunMode === 'inspect') {
            this.gunInspectTimer = GUN_INSPECT_DURATION_SEC * 0.64;
          }
          this.updateCameraAndTorchTransform(0.016);
        }

        document.body.dataset.gunModel = 'loaded';
        document.body.dataset.gunMeta = JSON.stringify({
          rawSize: [
            Number(rawSize.x.toFixed(2)),
            Number(rawSize.y.toFixed(2)),
            Number(rawSize.z.toFixed(2)),
          ],
          viewScale: Number(viewScale.toFixed(5)),
          meshCount,
          pickupMeter: GUN_PICKUP_METER,
        });
      },
      undefined,
      (err) => {
        console.warn('Custom gun GLB failed to load:', err);
        document.body.dataset.gunModel = 'error';
      }
    );
  }

  /**
   * Builds 3 risky 2-bullet metallic scavenging pickups (6 bullets total):
   * - Spot 1 (2 bullets): Beside the broken-down rusted vintage car (mip2vg.glb, 632m)
   * - Spot 2 (2 bullets): Hidden near the foggy haunted bend / Kavu shrine area (656m)
   * - Spot 3 (2 bullets): Beside the weathered wooden crate next to the abandoned corpse cart
   *   (lotvw4.glb, 835m) near the end of the road, with a subtle metallic glint that brightens under the flashlight.
   */
  private buildBulletScavengePickups(): void {
    // Weathered wooden crate resting beside the road-facing flank of the abandoned corpse cart (835m)
    const cartCratePt = roadToWorld(CART_AMMO_METER, CART_AMMO_LATERAL);
    const cartCrateGroundY = getGroundHeight(cartCratePt.x, cartCratePt.z);
    const cartTan = getRoadTangent(CORPSE_CART_METER);
    const cartCrateYaw = Math.atan2(cartTan.x, cartTan.z) + 0.34;

    const cartCrateGroup = new THREE.Group();
    cartCrateGroup.name = 'CorpseCartAmmoCrate';
    cartCrateGroup.position.set(cartCratePt.x, cartCrateGroundY, cartCratePt.z);
    cartCrateGroup.rotation.set(0.03, cartCrateYaw, -0.04);

    const crateWoodMat = new THREE.MeshStandardMaterial({
      map: this.textures.rubberBark,
      color: 0x7b5f44,
      emissive: 0x1a120a,
      emissiveIntensity: 0.22,
      roughness: 0.88,
      metalness: 0.05,
    });
    const crateBoxGeo = new THREE.BoxGeometry(0.62, 0.42, 0.5);
    const crateBox = new THREE.Mesh(crateBoxGeo, crateWoodMat);
    crateBox.position.set(0, 0.21, 0);
    crateBox.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
    crateBox.receiveShadow = true;
    crateBox.frustumCulled = true;

    const crateSlatGeo = new THREE.BoxGeometry(0.64, 0.05, 0.48);
    const crateSlat = new THREE.Mesh(crateSlatGeo, crateWoodMat);
    crateSlat.position.set(0.18, 0.04, 0.34);
    crateSlat.rotation.set(0.14, 0.38, -0.18);
    crateSlat.castShadow = false;
    crateSlat.receiveShadow = true;
    crateSlat.frustumCulled = true;

    cartCrateGroup.add(crateBox, crateSlat);
    this.scene.add(cartCrateGroup);
    cartCrateGroup.updateMatrixWorld(true);
    const cartAmmoWorldPt = new THREE.Vector3(0, 0.5, 0).applyMatrix4(
      cartCrateGroup.matrixWorld
    );
    this.gunCombatDisposables.geometries.push(crateBoxGeo, crateSlatGeo);
    this.gunCombatDisposables.materials.push(crateWoodMat);

    const spots = [
      {
        id: 'ammo_spot_car',
        meter: ABANDONED_CAR_METER - 1.4,
        lateral: ABANDONED_CAR_LATERAL + 1.35,
        overrideWorldPos: null as THREE.Vector3 | null,
        isCartSpot: false,
        labelMl: '2 ബുള്ളറ്റുകൾ എടുക്കുക / Pick up 2 Bullets [E]',
        sublabelMl: 'തുരുമ്പിച്ച കാറിനരികിൽ നിന്ന് (+2 വെടിയുണ്ട)',
      },
      {
        id: 'ammo_spot_bend',
        meter: 656.0,
        lateral: 5.1,
        overrideWorldPos: null as THREE.Vector3 | null,
        isCartSpot: false,
        labelMl: '2 ബുള്ളറ്റുകൾ എടുക്കുക / Pick up 2 Bullets [E]',
        sublabelMl: 'കാവ് കൊടുംവളവിലെ ഇരുട്ടിൽ നിന്ന് (+2 വെടിയുണ്ട)',
      },
      {
        id: 'ammo_spot_cart',
        meter: CART_AMMO_METER,
        lateral: CART_AMMO_LATERAL,
        overrideWorldPos: cartAmmoWorldPt,
        isCartSpot: true,
        labelMl: '2 ബുള്ളറ്റുകൾ എടുക്കുക / Pick up 2 Bullets [E]',
        sublabelMl: 'ഉപേക്ഷിക്കപ്പെട്ട ശവവണ്ടിക്കരികിലെ പെട്ടിയിൽ നിന്ന് (+2 വെടിയുണ്ട)',
      },
    ];

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6b95c,
      emissive: 0x6b470c,
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.65,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xc87442,
      emissive: 0x4f2409,
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.6,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffcf70,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glintSpriteMat = new THREE.SpriteMaterial({
      map: this.textures.fireflySprite,
      color: 0xffcf66,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cartRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd57a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cartGlintMat = new THREE.SpriteMaterial({
      map: this.textures.fireflySprite,
      color: 0xffd880,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cartAmmoRingMat = cartRingMat;
    this.cartAmmoGlintMat = cartGlintMat;

    const caseGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10);
    const tipGeo = new THREE.ConeGeometry(0.022, 0.048, 10);
    const ringGeo = new THREE.RingGeometry(0.11, 0.155, 20);
    this.gunCombatDisposables.geometries.push(caseGeo, tipGeo, ringGeo);
    this.gunCombatDisposables.materials.push(
      brassMat,
      tipMat,
      ringMat,
      glintSpriteMat,
      cartRingMat,
      cartGlintMat
    );

    for (const spot of spots) {
      const pt = spot.overrideWorldPos ?? roadToWorld(spot.meter, spot.lateral);
      const gy = getGroundHeight(pt.x, pt.z);
      const baseY = spot.overrideWorldPos ? spot.overrideWorldPos.y : gy + 0.16;

      if (spot.isCartSpot) {
        this.cartAmmoPos.set(pt.x, baseY, pt.z);
      }

      const pairGroup = new THREE.Group();
      pairGroup.name = `BulletPickup_${spot.id}`;
      pairGroup.position.set(pt.x, baseY, pt.z);

      for (const offset of [-0.048, 0.048]) {
        const shell = new THREE.Group();
        const casing = new THREE.Mesh(caseGeo, brassMat);
        casing.castShadow = false;
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.castShadow = false;
        tip.position.y = 0.074;
        shell.add(casing, tip);
        shell.position.set(offset, 0.02, offset * 0.45);
        shell.rotation.set(0.32, offset * 9, offset * 3.5);
        pairGroup.add(shell);
      }

      const glintRing = new THREE.Mesh(
        ringGeo,
        spot.isCartSpot ? cartRingMat : ringMat
      );
      glintRing.rotation.x = -Math.PI / 2;
      glintRing.position.y = -0.08;
      pairGroup.add(glintRing);

      // Lightweight glowing sprite replaces per-pickup PointLight for mobile GPU performance
      const glintSprite = new THREE.Sprite(
        spot.isCartSpot ? cartGlintMat : glintSpriteMat
      );
      glintSprite.scale.set(0.5, 0.5, 1);
      glintSprite.position.set(0, 0.12, 0);
      pairGroup.add(glintSprite);

      this.scene.add(pairGroup);
      this.world.interactables.push({
        id: spot.id,
        kind: 'ammo',
        ammoCount: 2,
        labelMl: spot.labelMl,
        sublabelMl: spot.sublabelMl,
        position: new THREE.Vector3(pt.x, baseY, pt.z),
        radius: 3.3,
        mesh: pairGroup,
        baseY,
        collected: false,
      });
    }

    document.body.dataset.ammoSpotCount = String(spots.length);
  }

  /**
   * Loads the realistic animated 3D FBX model for Sumathi and populates both
   * the main entity (`sumathiGroup`) and the Illusion Trap (`illusionGroup`).
   */
  private loadSumathiFbxModel(): void {
    document.body.dataset.sumathiModel = 'loading';
    const loader = new FBXLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      SUMATHI_FBX_URL,
      (fbx) => {
        if (this.disposed) {
          this.disposeObjectHierarchy(fbx);
          return;
        }

        // Normalize materials & embedded textures (fog-aware, zero self-glow, sRGB albedo)
        this.prepareSumathiMaterials(fbx);

        // Extract and sanitize walking clip so horizontal root motion stays in-place
        const walkClip =
          fbx.animations && fbx.animations.length > 0
            ? this.sanitizeWalkClipRootMotion(fbx.animations[0])
            : null;

        // Bind mixer and evaluate frame 0 BEFORE computing bounding box so feet sit cleanly in walk pose
        const primaryMixer = new THREE.AnimationMixer(fbx);
        let primaryAction: THREE.AnimationAction | null = null;
        if (walkClip) {
          primaryAction = primaryMixer.clipAction(walkClip);
          primaryAction.setLoop(THREE.LoopRepeat, Infinity);
          primaryAction.play();
          primaryMixer.update(0);
        }

        fbx.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(fbx);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const grounding = computeCharacterGroundingTransform({
          minX: rawBox.min.x,
          minY: rawBox.min.y,
          minZ: rawBox.min.z,
          maxX: rawBox.max.x,
          maxY: rawBox.max.y,
          maxZ: rawBox.max.z,
          targetHeightMeters: SUMATHI_TARGET_HEIGHT_METERS,
        });

        // Clone via SkeletonUtils before modifying transforms so SkinnedMesh bones stay bound
        const illusionFbx = cloneSkeleton(fbx);
        this.prepareSumathiMaterials(illusionFbx);

        // Mount grounded primary Sumathi model inside sumathiGroup
        const sumathiPivot = new THREE.Group();
        sumathiPivot.name = 'SumathiFbxPivot';
        fbx.scale.setScalar(grounding.scale);
        fbx.position.set(grounding.offsetX, grounding.offsetY, grounding.offsetZ);
        sumathiPivot.add(fbx);
        this.world.sumathiGroup.add(sumathiPivot);

        // Mount grounded Illusion Trap Sumathi clone inside illusionGroup
        const illusionPivot = new THREE.Group();
        illusionPivot.name = 'IllusionFbxPivot';
        illusionFbx.scale.setScalar(grounding.scale);
        illusionFbx.position.set(
          grounding.offsetX,
          grounding.offsetY,
          grounding.offsetZ
        );
        illusionPivot.add(illusionFbx);
        this.world.illusionGroup.add(illusionPivot);

        const illusionMixer = new THREE.AnimationMixer(illusionFbx);
        let illusionAction: THREE.AnimationAction | null = null;
        if (walkClip) {
          illusionAction = illusionMixer.clipAction(walkClip);
          illusionAction.setLoop(THREE.LoopRepeat, Infinity);
          illusionAction.timeScale = 0.72;
          illusionAction.play();
          illusionMixer.update(0.35);
        }

        this.sumathiMixer = primaryMixer;
        this.sumathiWalkAction = primaryAction;
        this.illusionMixer = illusionMixer;
        this.illusionWalkAction = illusionAction;
        this.sumathiModelRoots.push(fbx, illusionFbx);

        document.body.dataset.sumathiModel = 'loaded';
        document.body.dataset.sumathiMeta = JSON.stringify({
          rawHeight: Number(rawSize.y.toFixed(3)),
          scale: Number(grounding.scale.toFixed(5)),
          offsetY: Number(grounding.offsetY.toFixed(3)),
          clips: fbx.animations.map((c) => ({
            name: c.name,
            duration: Number(c.duration.toFixed(2)),
          })),
        });
      },
      undefined,
      (err) => {
        document.body.dataset.sumathiModel = 'error';
        console.error('Failed to load Sumathi FBX model:', err);
      }
    );
  }

  private prepareSumathiMaterials(root: THREE.Object3D): void {
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = !this.isSoftwareGl && this.graphicsQuality === 'high';
      mesh.receiveShadow = true;
      // SkinnedMesh bounding spheres can lag behind skeletal animations; disable culling so she never blinks out
      mesh.frustumCulled = false;

      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];

      for (const mat of mats) {
        // Ensure zero constant self-illumination so she only appears when light hits her
        const litMat = mat as THREE.MeshStandardMaterial &
          THREE.MeshPhongMaterial & {
            fog?: boolean;
            emissive?: THREE.Color;
            emissiveIntensity?: number;
            map?: THREE.Texture | null;
            alphaMap?: THREE.Texture | null;
            normalMap?: THREE.Texture | null;
            bumpMap?: THREE.Texture | null;
            specularMap?: THREE.Texture | null;
            roughnessMap?: THREE.Texture | null;
            shininess?: number;
            specular?: THREE.Color;
          };

        if ('fog' in litMat) {
          litMat.fog = true;
        }

        if (litMat.emissive && typeof litMat.emissive.setHex === 'function') {
          litMat.emissive.setHex(0x000000);
        }
        if (typeof litMat.emissiveIntensity === 'number') {
          litMat.emissiveIntensity = 0;
        }

        this.optimizeLoadedTexture(litMat.map, true);
        this.optimizeLoadedTexture(litMat.normalMap, false);
        this.optimizeLoadedTexture(litMat.bumpMap, false);

        // Prevent crushed black FBX diffuse multiplier so Sumathi catches flashlight & moonlight naturally
        if (litMat.color && typeof litMat.color.getHSL === 'function') {
          const lum =
            litMat.color.r * 0.299 +
            litMat.color.g * 0.587 +
            litMat.color.b * 0.114;
          if (litMat.map && lum < 0.72) {
            litMat.color.setHex(0xd6d2cc);
          } else if (!litMat.map && lum < 0.22) {
            litMat.color.setHex(0x6b6660);
          }
        }

        // Moderate glossy plastic FBX specular so skin & cloth look eerie and realistic under a flashlight
        if (typeof litMat.shininess === 'number') {
          litMat.shininess = Math.min(litMat.shininess, 16);
        }
        if (litMat.specular && typeof litMat.specular.multiplyScalar === 'function') {
          const maxSpec = Math.max(
            litMat.specular.r,
            litMat.specular.g,
            litMat.specular.b
          );
          if (maxSpec > 0.25) {
            litMat.specular.multiplyScalar(0.25 / maxSpec);
          }
        }

        // Guard against common FBX importer opacity / alpha sorting glitches
        if (mat.opacity <= 0.01) {
          mat.opacity = 1;
          mat.transparent = false;
        } else if (mat.transparent && !litMat.alphaMap && mat.opacity >= 0.99) {
          mat.transparent = false;
          mat.depthWrite = true;
        }

        mat.needsUpdate = true;
      }
    });
  }

  /**
   * Clones an animation clip and locks horizontal X/Z translation on root/hips
   * position tracks to frame 0 so walking plays seamlessly in place while the
   * engine drives world-space navigation along the road.
   */
  private sanitizeWalkClipRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
    const clean = clip.clone();
    for (const track of clean.tracks) {
      if (
        track.name.endsWith('.position') &&
        /hips|root|pelvis/i.test(track.name) &&
        track.values.length >= 3
      ) {
        const vals = track.values;
        const baseX = vals[0];
        const baseZ = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = baseX;
          vals[i + 2] = baseZ;
        }
      }
    }
    return clean;
  }

  private updateSumathiAnimation(dt: number): void {
    if (this.sumathiMixer && this.world.sumathiGroup.visible) {
      if (this.sumathiWalkAction) {
        const isFast =
          this.sumathiMode === 'chase' || this.sumathiMode === 'final_chase';
        const isRetreat = this.sumathiMode === 'retreat';
        const chaseAccel =
          this.sumathiMode === 'chase'
            ? Math.min(1, this.sumathiModeTimer / 13) * 0.75
            : 0.25;
        this.sumathiWalkAction.timeScale = isFast
          ? 1.55 + chaseAccel
          : isRetreat
            ? 1.15
            : 1.0;
      }
      this.sumathiMixer.update(dt);
    }

    if (this.illusionMixer && this.world.illusionGroup.visible) {
      this.illusionMixer.update(dt);
    }
  }

  private disposeObjectHierarchy(root: THREE.Object3D): void {
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const mat of mats) {
        const texMat = mat as unknown as Record<string, unknown>;
        for (const key of [
          'map',
          'normalMap',
          'bumpMap',
          'specularMap',
          'roughnessMap',
          'metalnessMap',
          'alphaMap',
          'emissiveMap',
          'aoMap',
        ]) {
          const tex = texMat[key];
          if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
            (tex as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    });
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
    if (this.phase === 'playing') {
      this.requestPointerLockSafe();
    }
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public retryBikeEscape(): void {
    this.audio.init();
    this.audio.resumeLoops();
    const prevPreview = this.previewBikeRideMode;
    this.previewBikeRideMode = false;
    this.resetWorldState('playing');
    this.previewBikeRideMode = prevPreview;
    if (!this.inventory.includes('spark_plug')) this.inventory.push('spark_plug');
    if (!this.inventory.includes('petrol_can')) this.inventory.push('petrol_can');
    this.startManualBikeEscape();
  }

  public returnToTitle(): void {
    this.exitPointerLockSafe();
    this.audio.stopBikeEngine();
    this.audio.pauseLoops();
    this.resetWorldState('title');
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'riding_bike') {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      this.keys.clear();
      this.clearVirtualInputs();
      this.exitPointerLockSafe();
      if (this.phaseBeforePause === 'riding_bike') {
        this.audio.stopBikeEngine();
      }
      this.audio.pauseLoops();
      this.syncBodyState();
      this.pushHudSnapshot();
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = this.phaseBeforePause;
    this.keys.clear();
    this.audio.resumeLoops();
    if (this.phase === 'riding_bike') {
      this.audio.startBikeEngine();
    } else {
      this.requestPointerLockSafe();
    }
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.init();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHudSnapshot();
  }

  public syncAmbientDangerLevel(dangerLevel: number): void {
    this.audio.setDangerLevel(dangerLevel, this.dawnProgress, this.elapsedTotal);
  }

  public syncFearAudio(fear: number): void {
    this.audio.setFearLevel(fear, this.dawnProgress);
  }

  public closeClue(): void {
    if (!this.activeClue) return;
    this.activeClue = null;
    this.pushHudSnapshot();
  }

  public openClueById(id: ClueLore['id']): void {
    if (!this.inventory.includes(id)) return;
    this.inventoryOpen = false;
    this.activeClue = CLUE_LORE[id];
    this.exitPointerLockSafe();
    this.pushHudSnapshot();
  }

  public toggleInventory(): void {
    if (this.phase !== 'playing') return;
    this.inventoryOpen = !this.inventoryOpen;
    if (this.inventoryOpen) {
      this.activeClue = null;
      this.keys.clear();
      this.clearVirtualInputs();
      this.isDraggingLook = false;
      this.exitPointerLockSafe();
    }
    this.pushHudSnapshot();
  }

  public closeInventory(): void {
    if (!this.inventoryOpen) return;
    this.inventoryOpen = false;
    this.pushHudSnapshot();
  }

  public markJournalRead(): void {
    if (this.unreadJournalCount === 0) return;
    this.unreadJournalCount = 0;
    this.pushHudSnapshot();
  }

  public useSpareBattery(): void {
    if (this.phase !== 'playing') return;
    this.audio.init();
    const res = useSpareBatteryCharge(this.battery, this.spareBatteries);
    if (!res.used) {
      if (this.spareBatteries <= 0) {
        this.showToast('എക്സ്ട്രാ ബാറ്ററി കയ്യിലില്ല — റോഡരികിലും ഷെഡുകളിലും തേടുക.', 3.0);
      } else {
        this.showToast('ടോർച്ച് ബാറ്ററി ഇതിനകം പൂർണ്ണമായി ചാർജ്ജ് ആണ്.', 2.4);
      }
      return;
    }
    this.battery = res.battery;
    this.spareBatteries = res.spareBatteries;
    this.audio.playPickup(false);
    this.showToast(
      `എക്സ്ട്രാ ബാറ്ററി ഉപയോഗിച്ചു! ടോർച്ച് ചാർജ് +${res.gained}% (ബാക്കി: ${this.spareBatteries}).`,
      3.2
    );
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
    if (this.phase !== 'playing' || this.activeClue || this.inventoryOpen) return;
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
    if (this.phase !== 'playing' || this.activeClue || this.inventoryOpen) return;
    this.toggleFlashlight();
  }

  public toggleCrouchAction(): void {
    if (this.phase !== 'playing' || this.activeClue || this.inventoryOpen || this.isHiding) return;
    this.audio.init();
    this.isCrouching = !this.isCrouching;
    this.pushHudSnapshot();
  }

  public triggerInteractAction(): void {
    if (this.phase !== 'playing') return;
    if (this.inventoryOpen) {
      this.closeInventory();
      return;
    }
    if (this.activeClue) {
      this.closeClue();
      return;
    }
    this.handleInteract();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    try {
      window.localStorage.setItem('sumathi_graphics_quality', quality);
    } catch {
      // Ignore storage failures in sandboxed frames
    }
    this.applyGraphicsQualitySettings();
    this.pushHudSnapshot();
  }

  public toggleGraphicsQuality(): void {
    this.setGraphicsQuality(this.graphicsQuality === 'high' ? 'low' : 'high');
  }

  public toggleGunEquipAction(): void {
    if (this.phase !== 'playing' || !this.hasGun || this.activeClue || this.inventoryOpen) {
      return;
    }
    this.audio.init();
    this.gunInspectTimer = 0;
    this.gunEquipped = !this.gunEquipped;
    if (this.gunViewGroup) {
      this.gunViewGroup.visible = this.gunEquipped;
    }
    this.audio.playFlashlightClick(this.gunEquipped);
    this.pushHudSnapshot();
  }

  public inspectGunAction(): void {
    if (
      this.phase !== 'playing' ||
      !this.hasGun ||
      this.activeClue ||
      this.inventoryOpen
    ) {
      return;
    }
    this.audio.init();
    if (!this.gunEquipped) {
      this.gunEquipped = true;
      if (this.gunViewGroup) this.gunViewGroup.visible = true;
    }
    if (this.gunReloadTimer > 0) return;

    if (this.gunInspectTimer > 0) {
      this.gunInspectTimer = 0;
    } else {
      this.gunInspectTimer = GUN_INSPECT_DURATION_SEC;
      this.audio.playFlashlightClick(true);
    }
    this.pushHudSnapshot();
  }

  public reloadGunAction(): void {
    if (this.phase !== 'playing' || !this.hasGun || this.activeClue || this.inventoryOpen) {
      return;
    }
    this.audio.init();
    this.gunInspectTimer = 0;
    if (!this.gunEquipped) {
      this.gunEquipped = true;
      if (this.gunViewGroup) this.gunViewGroup.visible = true;
    }
    if (this.gunReloadTimer > 0) return;

    const preview = computeReloadAmmo(
      this.ammoLoaded,
      this.ammoReserve,
      GUN_MAGAZINE_CAPACITY
    );
    if (!preview.reloaded) {
      if (this.ammoReserve <= 0) {
        this.showToast(
          'ബുള്ളറ്റില്ല! തകർന്ന കാർ, കാവ് വളവ്, റോഡരികിലെ മരപ്പൊത്ത് എന്നിവിടങ്ങളിൽ തേടുക / No reserve bullets!',
          3.4
        );
      } else {
        this.showToast('തോക്കിൽ ബുള്ളറ്റ് നിറഞ്ഞിരിക്കുന്നു / Magazine full', 2.0);
      }
      return;
    }

    this.gunReloadTimer = 1.15;
    this.audio.playGunReload();
    this.showToast('റീലോഡ് ചെയ്യുന്നു... / Reloading...', 1.3);
    this.pushHudSnapshot();
  }

  public fireGunAction(): void {
    if (
      this.phase !== 'playing' ||
      !this.hasGun ||
      !this.gunEquipped ||
      this.activeClue ||
      this.inventoryOpen
    ) {
      return;
    }
    this.audio.init();
    this.gunInspectTimer = 0;
    if (this.gunReloadTimer > 0 || this.gunFireCooldown > 0) return;

    if (this.ammoLoaded <= 0) {
      this.audio.playDryFireClick();
      this.gunFireCooldown = 0.35;
      this.showToast(
        this.ammoReserve > 0
          ? 'ബുള്ളറ്റ് ഇല്ല — [R] അമർത്തി റീലോഡ് ചെയ്യൂ! / Empty — Press [R] to reload!'
          : 'ബുള്ളറ്റുകൾ തീർന്നു! / Out of ammo!',
        2.8
      );
      this.pushHudSnapshot();
      return;
    }

    // Fire 1 chambered bullet with recoil, muzzle flash & valley echo
    this.ammoLoaded = Math.max(0, this.ammoLoaded - 1);
    this.gunFireCooldown = 0.45;
    this.gunRecoil = 1.0;
    this.muzzleFlashTimer = 0.085;
    this.trauma = Math.max(this.trauma, 0.34);
    this.audio.playGunshotWithEcho();

    // Determine raycast hit zone on Sumathi right at the moment of firing
    const sumathiActive =
      this.world.sumathiGroup.visible &&
      this.sumathiMode !== 'dormant' &&
      this.sumathiMode !== 'banished';
    const sumathiDist = sumathiActive
      ? this.sumathiPos.distanceTo(this.playerPos)
      : 999;

    let hitZone: 'none' | 'body' | 'head' = 'none';
    if (sumathiActive && sumathiDist < 42 && this.sumathiHitboxes.length > 0) {
      this.camera.updateMatrixWorld(true);
      this.world.sumathiGroup.updateMatrixWorld(true);
      this.combatRaycaster.setFromCamera(_centerNdc, this.camera);
      this.combatRaycaster.far = 42;
      const hits = this.combatRaycaster.intersectObjects(this.sumathiHitboxes, false);
      if (hits.length > 0) {
        const z = hits[0].object.userData.hitZone;
        if (z === 'head' || z === 'body') {
          hitZone = z;
        }
      }
    }

    const shot = evaluateStealthGunshot({
      isHiding: this.isHiding,
      isCrouching: this.isCrouching,
      hitZone,
      sumathiVisible: sumathiActive,
      sumathiDistWorld: sumathiDist,
      currentHitsOnSumathi: this.sumathiHitsTaken,
      sumathiBanished: this.sumathiBanishedByGun,
    });

    this.sumathiHitsTaken = shot.nextHitsOnSumathi;

    if (shot.alertsEcho) {
      this.lastGunshotEchoPos.copy(this.playerPos);
      this.hasGunshotEchoTarget = true;
      this.enragedHuntTimer = 15.0;
    }

    if (shot.outcome === 'open_shot_dodge_catch') {
      this.sumathiDodgeLungeTimer = 0.44;
      this.sumathiDodgeSide = Math.random() < 0.5 ? -1 : 1;
      this.sumathiMode = 'chase';
      this.sumathiModeTimer = 0;
      this.trauma = Math.max(this.trauma, 0.72);
      this.audio.playSumathiDodgeWhoosh();
      this.showToast(
        'തുറസ്സായി വെടിവെച്ചു! സുമതി ഒഴിഞ്ഞുമാറി പാഞ്ഞടുക്കുന്നു! / Open shot — Sumathi dodged and lunged!',
        2.5
      );
    } else if (
      shot.outcome === 'banished_headshot' ||
      shot.outcome === 'banished_body'
    ) {
      this.sumathiBanishedByGun = true;
      this.sumathiMode = 'banished';
      this.sumathiModeTimer = 0;
      this.world.sumathiGroup.visible = false;
      this.dangerLevel = 0;
      this.enragedHuntTimer = 0;
      this.hasGunshotEchoTarget = false;
      this.fear = Math.max(0, this.fear - 35);
      this.audio.playSumathiBanishCry();
      this.showToast(
        shot.outcome === 'banished_headshot'
          ? 'കൃത്യമായ ഹെഡ്ഷോട്ട്! സുമതി അപ്രത്യക്ഷയായി — തട്ടുകടയിലേക്കുള്ള വഴി തുറന്നു! / Stealth Headshot! Sumathi banished — escape route open!'
          : 'രണ്ടാമത്തെ വെടിയിൽ സുമതി അപ്രത്യക്ഷയായി — വഴി തുറന്നു! / Sumathi banished — escape route open!',
        5.5
      );
    } else if (shot.outcome === 'stagger_body') {
      this.sumathiStaggerTimer = 1.45;
      this.sumathiMode = 'chase';
      this.sumathiModeTimer = 0;
      this.audio.playSumathiBanishCry();
      this.showToast(
        'ശരീരത്തിൽ കൊണ്ടു! അവൾ കുപിതയായി — സ്ഥലം മാറി വീണ്ടും ഒളിച്ച് വെടിവെക്കൂ! / Body hit! She is enraged — relocate & hide!',
        4.2
      );
    } else if (shot.outcome === 'missed_echo_alert') {
      if (this.sumathiMode === 'dormant' && !this.sumathiBanishedByGun) {
        this.sumathiMode = 'chase';
        this.sumathiModeTimer = 0;
        this.sumathiMeter = THREE.MathUtils.clamp(this.playerMeter + 26, 60, 890);
        const sPt = roadToWorld(this.sumathiMeter, 0.6);
        this.sumathiPos.set(sPt.x, getGroundHeight(sPt.x, sPt.z), sPt.z);
        this.world.sumathiGroup.position.copy(this.sumathiPos);
        this.world.sumathiGroup.visible = true;
      } else if (sumathiActive) {
        this.sumathiMode = 'chase';
        this.sumathiModeTimer = 0;
      }
      this.showToast(
        'വെടിയൊച്ച പ്രതിധ്വനിച്ചു! സുമതി ഈ സ്ഥലത്തേക്ക് പാഞ്ഞടുക്കുന്നു — മാറി ഒളിക്കൂ! / Gunshot echo alerted Sumathi — relocate & hide!',
        4.0
      );
    }

    this.pushHudSnapshot();
  }

  public setVirtualBikeControls(
    steer: number,
    throttle: number,
    boost: boolean
  ): void {
    this.audio.init();
    this.virtualBikeSteer = THREE.MathUtils.clamp(steer, -1, 1);
    this.virtualBikeThrottle = THREE.MathUtils.clamp(throttle, -1, 1);
    this.virtualBikeBoost = boost;
  }

  private clearVirtualInputs(): void {
    this.virtualForward = 0;
    this.virtualStrafe = 0;
    this.virtualSprint = false;
    this.virtualAutoSprint = false;
    this.virtualBikeSteer = 0;
    this.virtualBikeThrottle = 0;
    this.virtualBikeBoost = false;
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

    // Spawn player at 0m facing straight down the open wet road (or verification preview spot)
    if (this.previewCartMode && targetPhase === 'playing') {
      const viewPt = roadToWorld(CORPSE_CART_METER - 6.0, 0.2);
      const cartLookPt = roadToWorld(CORPSE_CART_METER - 0.5, CORPSE_CART_LATERAL - 0.65);
      this.playerPos.set(viewPt.x, viewPt.y, viewPt.z);
      this.playerMeter = CORPSE_CART_METER - 6.0;
      this.yaw = Math.atan2(
        -(cartLookPt.x - viewPt.x),
        -(cartLookPt.z - viewPt.z)
      );
      this.pitch = -0.14;
    } else if (this.previewGunMode === 'pickup' && targetPhase === 'playing') {
      const viewPt = roadToWorld(GUN_PICKUP_METER - 4.2, -0.45);
      const gunLookPt = roadToWorld(GUN_PICKUP_METER, GUN_PICKUP_LATERAL);
      this.playerPos.set(viewPt.x, viewPt.y, viewPt.z);
      this.playerMeter = GUN_PICKUP_METER - 4.2;
      this.yaw = Math.atan2(
        -(gunLookPt.x - viewPt.x),
        -(gunLookPt.z - viewPt.z)
      );
      this.pitch = -0.14;
    } else if (
      (this.previewGunMode === 'equipped' || this.previewGunMode === 'inspect') &&
      targetPhase === 'playing'
    ) {
      const viewPt = roadToWorld(ABANDONED_CAR_METER - 14.5, 0.35);
      const lookPt = roadToWorld(ABANDONED_CAR_METER - 2.0, -0.4);
      this.playerPos.set(viewPt.x, viewPt.y, viewPt.z);
      this.playerMeter = ABANDONED_CAR_METER - 14.5;
      this.yaw = Math.atan2(
        -(lookPt.x - viewPt.x),
        -(lookPt.z - viewPt.z)
      );
      this.pitch = -0.03;
    } else if (this.previewCarMode && targetPhase === 'playing') {
      const viewPt = roadToWorld(ABANDONED_CAR_METER - 15.5, 0.15);
      const carLookPt = roadToWorld(ABANDONED_CAR_METER, ABANDONED_CAR_LATERAL);
      this.playerPos.set(viewPt.x, viewPt.y, viewPt.z);
      this.playerMeter = ABANDONED_CAR_METER - 15.5;
      this.yaw = Math.atan2(
        -(carLookPt.x - viewPt.x),
        -(carLookPt.z - viewPt.z)
      );
      this.pitch = -0.06;
    } else {
      const startPt = roadToWorld(0.4, -0.55);
      const startTan = getRoadTangent(4);
      this.playerPos.set(startPt.x, startPt.y, startPt.z);
      this.playerMeter = 0;
      this.yaw = Math.atan2(-startTan.x, -startTan.z);
      this.pitch = -0.02;
    }
    this.eyeHeight = 1.66;
    this.bobPhase = 0;
    this.moveSpeedBlend = 0;
    this.sprintBlend = 0;
    this.crouchBlend = 0;
    this.smoothedStrafe = 0;
    this.isMovingThisFrame = false;
    this.rawStrafeInput = 0;
    this.stepAccum = 0;
    this.trauma = 0;

    // Survival state
    this.battery = 100;
    this.spareBatteries = 0;
    this.flashlightOn = true;
    this.stamina = 100;
    this.fear = this.previewInitialFear ?? 0;
    this.dangerLevel = 0;
    this.audio.setDangerLevel(0, 0, this.elapsedTotal);
    this.audio.setFearLevel(this.fear, 0);
    const previewHasGun =
      (this.previewGunMode === 'equipped' || this.previewGunMode === 'inspect') &&
      targetPhase === 'playing';
    this.isCrouching = previewHasGun;
    this.isHiding = false;
    this.isSprinting = false;
    this.activeHideSpot = null;

    // Gun, 6-bullet scavenging & combat reset
    this.hasGun = previewHasGun;
    this.gunEquipped = this.hasGun;
    this.ammoLoaded = this.hasGun ? 2 : 0;
    this.ammoReserve = this.hasGun ? 4 : 0;
    this.gunReloadTimer = 0;
    this.gunInspectTimer =
      this.previewGunMode === 'inspect' && targetPhase === 'playing'
        ? GUN_INSPECT_DURATION_SEC * 0.56
        : 0;
    this.gunFireCooldown = 0;
    this.gunRecoil = 0;
    this.muzzleFlashTimer = 0;
    this.aimFocus = this.isCrouching ? 0.88 : 0.4;
    this.aimSpreadPx = this.isCrouching ? 10 : 28;
    this.aimTargetZone = 'none';
    this.sumathiHitsTaken = 0;
    this.sumathiBanishedByGun = false;
    this.sumathiStaggerTimer = 0;
    this.sumathiDodgeLungeTimer = 0;
    this.enragedHuntTimer = 0;
    this.hasGunshotEchoTarget = false;
    this.corpseCartTensionCooldown = 0;
    if (this.gunViewGroup) {
      this.gunViewGroup.visible = this.hasGun && this.gunEquipped;
    }
    this.flashlightMesh.position.x = this.hasGun && this.gunEquipped ? -0.3 : 0.32;
    if (this.gunMuzzleLight) this.gunMuzzleLight.intensity = 0;
    if (this.gunMuzzleSprite) this.gunMuzzleSprite.visible = false;

    // Inventory, journal & pickups reset
    this.inventory = [];
    this.inventoryOpen = false;
    this.journalEntries = targetPhase === 'playing' ? ['landmark_start'] : [];
    this.unreadJournalCount = 0;
    for (const item of this.world.interactables) {
      item.collected = false;
      if (item.mesh) {
        item.mesh.visible = true;
        if (item.baseY !== undefined) {
          item.mesh.position.y = item.baseY;
        }
      }
    }

    // Reset landmarks, parked motorcycle & environment
    this.phaseBeforePause = 'playing';
    this.audio.stopBikeEngine();
    this.lampLit = false;
    this.dawnProgress = 0;
    this.world.stoneLampFlameGroup.visible = false;
    this.world.stoneLampLight.intensity = 0;
    const parkedBikePt = roadToWorld(5.2, 2.05);
    const parkedBikeTan = getRoadTangent(5.2);
    this.world.bikeGroup.position.set(
      parkedBikePt.x,
      getGroundHeight(parkedBikePt.x, parkedBikePt.z),
      parkedBikePt.z
    );
    this.world.bikeGroup.rotation.set(
      0,
      Math.atan2(parkedBikeTan.x, parkedBikeTan.z) - 0.08,
      0
    );
    this.world.bikeLeanGroup.rotation.set(0, 0, 0);
    this.world.bikeGroup.visible = true;
    this.world.bikeRider.root.visible = false;
    this.world.bikeRider.torsoPivot.position.set(0, 0.79, -0.2);
    this.world.bikeRider.torsoPivot.rotation.set(0.36, 0, 0);
    this.world.bikeRider.headPivot.rotation.set(-0.3, 0, 0);
    this.world.bikeRider.coatTailCenter.rotation.set(0.45, 0, 0);
    this.world.bikeRider.coatTailLeft.rotation.set(0.35, -0.45, -0.18);
    this.world.bikeRider.coatTailRight.rotation.set(0.35, 0.45, 0.18);
    this.world.bikeRider.tailLightGlow.intensity = 2.8;
    (this.world.bikeRider.tailLightMesh.material as THREE.MeshBasicMaterial).color.setHex(
      0xff2218
    );
    this.world.batFlockGroup.visible = false;
    this.bikeLeanAngle = 0;
    this.bikeLateral = 0;
    this.bikeLateralVel = 0;
    this.bikeSteerYaw = 0;
    this.bikeSpeedKmh = 0;
    this.bikeStability = BIKE_MAX_STABILITY;
    this.bikeStumbleTimer = 0;
    this.bikeInvulnTimer = 0;
    this.bikeDodges = 0;
    this.bikeBatDodges = 0;
    this.bikeResolvedAmbushes = [];
    this.bikeResolvedBats = [];
    this.bikeScaredWaves.clear();
    this.bikeScreechedBats.clear();
    this.bikeNearMissAmbushIds.clear();
    this.bikeNearMissBatIds.clear();
    this.bikeNearMissBurst = 0;
    this.bikeNearMissSide = 1;
    this.bikeShakeIntensity = 0;
    this.bikeThreatKind = null;
    this.bikeDodgeHint = null;
    this.bikeBoostActive = false;
    this.bikeCrashTimer = 0;
    this.bikeCameraInitialized = false;
    this.flashlightMesh.visible = targetPhase === 'playing';
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    // Midnight atmosphere reset (dark night + thick FogExp2)
    (this.scene.background as THREE.Color).copy(_nightBg);
    (this.scene.fog as THREE.FogExp2).color.copy(_nightFog);
    (this.scene.fog as THREE.FogExp2).density = NIGHT_FOG_DENSITY_BASE;
    this.scene.environmentIntensity = NIGHT_ENV_INTENSITY;
    this.moonLight.color.copy(_nightMoon);
    this.moonLight.intensity = NIGHT_MOON_INTENSITY;
    this.hemiLight.intensity = NIGHT_HEMI_INTENSITY;

    // Reset Sumathi & Illusion Trap
    if (
      (this.previewSumathiMode ||
        this.previewGunMode === 'equipped' ||
        this.previewGunMode === 'inspect') &&
      targetPhase === 'playing'
    ) {
      // Verification preview placement: visible on the road under flashlight beam
      this.sumathiMode = 'stalk';
      this.sumathiModeTimer = 0;
      const isGunPreview =
        this.previewGunMode === 'equipped' || this.previewGunMode === 'inspect';
      this.sumathiMeter = isGunPreview ? ABANDONED_CAR_METER - 4.2 : 7.0;
      const previewPt = roadToWorld(
        this.sumathiMeter,
        isGunPreview ? 0.15 : -0.35
      );
      const previewGy = getGroundHeight(previewPt.x, previewPt.z);
      this.sumathiPos.set(previewPt.x, previewGy, previewPt.z);
      this.world.sumathiGroup.position.set(previewPt.x, previewGy, previewPt.z);
      this.world.sumathiGroup.lookAt(this.playerPos.x, previewGy, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
    } else {
      this.sumathiMode = 'dormant';
      this.sumathiModeTimer = 0;
      this.sumathiMeter = 135;
      const sPt = roadToWorld(this.sumathiMeter, 1.5);
      const sGy = getGroundHeight(sPt.x, sPt.z);
      this.sumathiPos.set(sPt.x, sGy, sPt.z);
      this.world.sumathiGroup.position.copy(this.sumathiPos);
      this.world.sumathiGroup.visible = false;
    }
    this.illusionTriggered = false;
    const illGy = getGroundHeight(
      this.world.illusionPos.x,
      this.world.illusionPos.z
    );
    this.world.illusionPos.y = illGy;
    this.world.illusionGroup.position.copy(this.world.illusionPos);
    this.world.illusionGroup.visible = false;

    this.bikeRideMeter = 0;
    this.bikeRideSpeed = 0;
    this.jumpscareTimer = 0;
    this.stats = this.createEmptyStats();

    if (targetPhase === 'playing') {
      if (this.previewBikeRideMode) {
        this.startManualBikeEscape();
      } else {
        this.showToast(
          'ബൈക്ക് കേടായി... തട്ടുകടയിലെത്തുക (950m) അല്ലെങ്കിൽ സ്പാർക്ക് പ്ലഗ്ഗും പെട്രോളും തേടുക.',
          5.5
        );
      }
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
            this.phase === 'riding_bike' ||
            this.phase === 'bike_crash' ||
            this.phase === 'cinematic_dawn'
          ? 'playing'
          : this.phase;
    document.body.dataset.state = mapped;
    document.body.dataset.phase = this.phase;
    document.body.dataset.outcome =
      this.phase === 'victory'
        ? 'victory'
        : this.phase === 'gameover'
          ? 'defeat'
          : '';
    document.body.dataset.deathReason = this.stats.deathReason ?? '';
    document.body.dataset.distance = String(Math.round(this.playerMeter));
    document.body.dataset.bikeLateral = this.bikeLateral.toFixed(2);
    document.body.dataset.bikeDodges = String(this.bikeDodges);
    document.body.dataset.bikeBatDodges = String(this.bikeBatDodges);
    document.body.dataset.bikeShake = this.bikeShakeIntensity.toFixed(2);
  }

  private computeWarningAlert(): string | null {
    if (this.phase === 'riding_bike') {
      if (this.bikeThreatKind === 'bat' && this.bikeDodgeHint) {
        return this.bikeDodgeHint === 'left'
          ? 'വവ്വാൽ പക്ഷി പാഞ്ഞടുക്കുന്നു! ഇടത്തേക്ക് [A / ←] വെട്ടിക്കൂ!'
          : 'വവ്വാൽ പക്ഷി പാഞ്ഞടുക്കുന്നു! വലത്തേക്ക് [D / →] വെട്ടിക്കൂ!';
      }
      if (this.bikeThreatKind === 'sumathi' && this.bikeDodgeHint) {
        return this.bikeDodgeHint === 'left'
          ? 'സുമതി മുന്നിൽ! ഇടത്തേക്ക് [A / ←] വെട്ടിച്ചു പോകൂ!'
          : 'സുമതി മുന്നിൽ! വലത്തേക്ക് [D / →] വെട്ടിച്ചു പോകൂ!';
      }
      return null;
    }
    if (this.phase !== 'playing') return null;
    if (
      this.hasGun &&
      this.gunEquipped &&
      this.sumathiMode !== 'dormant' &&
      this.sumathiMode !== 'banished' &&
      this.getActiveSumathiDistance() < 26
    ) {
      if (this.ammoLoaded === 0 && this.ammoReserve > 0) {
        return 'റീലോഡ് ചെയ്യൂ [R] / Reload [R]';
      }
      if (this.ammoLoaded > 0) {
        return this.isHiding || this.isCrouching
          ? 'ഒളിച്ചിരുന്ന് തലയ്ക്ക് ലക്ഷ്യം വെക്കുക / Hide & aim for the head'
          : 'തുറസ്സായി വെടിവെക്കരുത്! ഒളിച്ചിരുന്ന് തലയ്ക്ക് ലക്ഷ്യം വെക്കുക / Hide & aim for the head';
      }
    }
    if (this.sumathiMode === 'final_chase') {
      return 'സുമതി പിന്നാലെയുണ്ട് — തട്ടുകടയിലെ വെളിച്ചത്തിലേക്ക് ഓടൂ!';
    }
    if (this.sumathiMode === 'chase') {
      return this.isHiding
        ? this.flashlightOn
          ? 'ടോർച്ച് [F] ഉടൻ ഓഫ് ചെയ്യൂ!'
          : 'നിശ്ശബ്ദമായി ഒളിച്ചിരിക്കൂ...'
        : 'സുമതി പാഞ്ഞടുക്കുന്നു! വെറും ഓട്ടം പോരാ — ടോർച്ച് [F] ഓഫ് ചെയ്ത് ഒളിക്കൂ!';
    }
    if (this.sumathiMode === 'stalk' && this.dangerLevel > 0.25) {
      return this.flashlightOn
        ? 'സുമതി അടുത്തുണ്ട് — ടോർച്ച് [F] ഓഫ് ചെയ്ത് ഒളിക്കൂ!'
        : 'ചിലങ്കയുടെ ശബ്ദം അടുത്തുണ്ട്... ശാന്തമായി നീങ്ങൂ';
    }
    if (this.battery <= 18 && this.flashlightOn) {
      return this.spareBatteries > 0
        ? 'ടോർച്ച് ബാറ്ററി കുറവാണ് — എക്സ്ട്രാ ബാറ്ററി ഉപയോഗിക്കാൻ [B] അല്ലെങ്കിൽ [I]'
        : 'ടോർച്ച് ബാറ്ററി കുറവാണ് — റോഡരികിലും ഷെഡുകളിലും എക്സ്ട്രാ ബാറ്ററി തേടുക';
    }
    return null;
  }

  private getActiveSumathiDistance(): number {
    if (this.sumathiMode === 'dormant' || this.sumathiMode === 'banished') {
      return 999;
    }
    return this.sumathiPos.distanceTo(this.playerPos);
  }

  private pushHudSnapshot(): void {
    const lm = getLandmarkForMeter(this.playerMeter);
    const sumathiDistance = this.getActiveSumathiDistance();
    const weather = computeMonsoonWeatherParams({
      sumathiWorldDist: sumathiDistance,
      sumathiMode: this.sumathiMode,
      dangerLevel: this.dangerLevel,
      bikeThreatKind: this.bikeThreatKind,
      isDawnCinematic: this.phase === 'cinematic_dawn',
    });
    document.body.dataset.distance = String(Math.round(this.playerMeter));
    document.body.dataset.phase = this.phase;
    document.body.dataset.fear = String(Math.round(this.fear));
    document.body.dataset.weather = weather.stormIntensity.toFixed(2);
    document.body.dataset.bikeLateral = this.bikeLateral.toFixed(2);
    document.body.dataset.bikeDodges = String(this.bikeDodges);
    document.body.dataset.bikeBatDodges = String(this.bikeBatDodges);
    document.body.dataset.hasGun = this.hasGun ? '1' : '0';
    document.body.dataset.ammo = `${this.ammoLoaded}/${this.ammoReserve}`;
    document.body.dataset.gunInspecting = this.gunInspectTimer > 0 ? '1' : '0';
    document.body.dataset.graphicsQuality = this.graphicsQuality;
    this.onHudUpdate({
      phase: this.phase,
      distanceMeters: Math.max(0, Math.min(TOTAL_ROAD_METERS, Math.round(this.playerMeter))),
      landmarkName: lm.nameMl,
      objectiveHint: getObjectiveHint(this.playerMeter, this.inventory),
      warningAlert: this.computeWarningAlert(),
      battery: Math.round(this.battery),
      spareBatteries: this.spareBatteries,
      flashlightOn: this.flashlightOn,
      stamina: Math.round(this.stamina),
      fear: Math.round(this.fear),
      dangerLevel: this.dangerLevel,
      isCrouching: this.isCrouching,
      isHiding: this.isHiding,
      isSprinting: this.isSprinting,
      isPointerLocked: this.isPointerLocked,
      sumathiMode: this.sumathiMode,
      sumathiDistance: Math.round(sumathiDistance * 10) / 10,
      inventory: [...this.inventory],
      inventoryOpen: this.inventoryOpen,
      journalEntries: [...this.journalEntries],
      unreadJournalCount: this.unreadJournalCount,
      prompt: this.currentPrompt,
      toastMessage: this.toastMessage,
      activeClue: this.activeClue,
      bikeSpeedKmh: this.bikeSpeedKmh,
      bikeStability: this.bikeStability,
      bikeMaxStability: BIKE_MAX_STABILITY,
      bikeDodges: this.bikeDodges,
      bikeTotalAmbushes: BIKE_AMBUSH_WAVES.length,
      bikeBatDodges: this.bikeBatDodges,
      bikeTotalBats: BIKE_BAT_WAVES.length,
      bikeThreatKind: this.bikeThreatKind,
      bikeDodgeHint: this.bikeDodgeHint,
      bikeBoostActive: this.bikeBoostActive,
      hasGun: this.hasGun,
      gunEquipped: this.gunEquipped,
      ammoLoaded: this.ammoLoaded,
      ammoReserve: this.ammoReserve,
      ammoMagCapacity: GUN_MAGAZINE_CAPACITY,
      gunReloading: this.gunReloadTimer > 0,
      gunInspecting: this.gunInspectTimer > 0,
      aimFocus: this.aimFocus,
      aimSpreadPx: this.aimSpreadPx,
      aimTargetZone: this.aimTargetZone,
      sumathiHitsTaken: this.sumathiHitsTaken,
      sumathiBanishedByGun: this.sumathiBanishedByGun,
      graphicsQuality: this.graphicsQuality,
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
        if (this.phase === 'gameover' && this.stats.wasRidingBike) {
          this.retryBikeEscape();
        } else {
          this.restartGame();
        }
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
      if (this.inventoryOpen) {
        this.closeInventory();
        return;
      }
      if (
        this.phase === 'playing' ||
        this.phase === 'riding_bike' ||
        this.phase === 'paused'
      ) {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'riding_bike') {
      if (!e.repeat && code === 'KeyR') {
        e.preventDefault();
        this.retryBikeEscape();
        return;
      }
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      this.audio.init();
      this.keys.add(code);
      return;
    }

    if (this.phase !== 'playing') return;

    // One-shot actions (edge-triggered via !e.repeat)
    if (!e.repeat) {
      if (code === 'KeyI' || code === 'KeyJ') {
        e.preventDefault();
        this.toggleInventory();
        return;
      }
      if (code === 'KeyB') {
        this.useSpareBattery();
        return;
      }
      if (this.inventoryOpen) {
        return;
      }
      if (code === 'KeyF') {
        this.toggleFlashlight();
      } else if (code === 'KeyR' && this.hasGun) {
        e.preventDefault();
        this.reloadGunAction();
        return;
      } else if (code === 'KeyV' && this.hasGun) {
        e.preventDefault();
        this.inspectGunAction();
        return;
      } else if (code === 'KeyQ' && this.hasGun) {
        this.toggleGunEquipAction();
        return;
      } else if ((code === 'Space' || code === 'KeyG') && this.hasGun && this.gunEquipped) {
        e.preventDefault();
        this.fireGunAction();
        return;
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

    if (!this.inventoryOpen) {
      this.keys.add(code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.activeClue || this.inventoryOpen) return;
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
    if (this.phase !== 'playing' || this.activeClue || this.inventoryOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.init();
    if (e.button === 0 && this.isPointerLocked && this.hasGun && this.gunEquipped) {
      this.fireGunAction();
      return;
    }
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

    const maxDpr = this.isSoftwareGl || this.graphicsQuality === 'low' ? 1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      const bloomScale = this.isMobileDevice ? 0.5 : 1.0;
      this.bloomPass.resolution.set(
        Math.max(1, Math.round(width * bloomScale)),
        Math.max(1, Math.round(height * bloomScale))
      );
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
    window.addEventListener('orientationchange', this.onResize);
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
      if (this.spareBatteries > 0) {
        const res = useSpareBatteryCharge(this.battery, this.spareBatteries);
        if (res.used) {
          this.battery = res.battery;
          this.spareBatteries = res.spareBatteries;
          this.flashlightOn = true;
          this.audio.playPickup(false);
          this.audio.playFlashlightClick(true);
          this.showToast(
            `എക്സ്ട്രാ ബാറ്ററി ഇട്ട് ടോർച്ച് ഓണാക്കി (+${res.gained}%).`,
            3.0
          );
          this.pushHudSnapshot();
          return;
        }
      }
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
      this.showToast('ടോർച്ച് ബാറ്ററി തീർന്നു! റോഡരികിലും ഷെഡുകളിലും എക്സ്ട്രാ ബാറ്ററി തേടുക.', 3.2);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.pushHudSnapshot();
  }

  private collectInteractable(
    target: WorldInteractable,
    viaProximity: boolean
  ): boolean {
    if (target.collected) return false;

    if (target.kind === 'gun') {
      target.collected = true;
      if (target.mesh) target.mesh.visible = false;
      this.hasGun = true;
      this.gunEquipped = true;
      if (this.gunViewGroup) this.gunViewGroup.visible = true;
      this.stats.itemsCollected++;
      this.audio.playBulletPickup();
      this.showToast(
        'തോക്ക് ലഭിച്ചു (0 ബുള്ളറ്റ്) — തകർന്ന കാർ, കാവ് വളവ്, ശവവണ്ടി എന്നിവിടങ്ങളിൽ നിന്ന് 6 ബുള്ളറ്റുകൾ കണ്ടെത്തി [R] റീലോഡ് ചെയ്യൂ! / Gun found (0 bullets)',
        5.2
      );
      this.pushHudSnapshot();
      return true;
    }

    if (target.kind === 'ammo') {
      target.collected = true;
      if (target.mesh) target.mesh.visible = false;
      const gained = target.ammoCount ?? 2;
      this.ammoReserve += gained;
      this.stats.itemsCollected++;
      this.audio.playBulletPickup();
      this.showToast(
        `+${gained} ബുള്ളറ്റുകൾ ലഭിച്ചു! (${this.ammoLoaded}/${this.ammoReserve}) — റീലോഡ് ചെയ്യാൻ [R] / +${gained} Bullets collected! Press [R] to reload`,
        4.0
      );
      this.pushHudSnapshot();
      return true;
    }

    if (target.kind === 'battery') {
      target.collected = true;
      if (target.mesh) target.mesh.visible = false;
      const res = collectSpareBattery(this.battery, this.spareBatteries);
      this.battery = res.battery;
      this.spareBatteries = res.spareBatteries;
      this.stats.itemsCollected++;
      this.audio.playPickup(false);
      if (res.rechargedImmediately) {
        this.showToast(
          `എക്സ്ട്രാ ബാറ്ററി ശേഖരിച്ചു! ടോർച്ച് ചാർജ് +${res.rechargedAmount}% വർദ്ധിച്ചു.`,
          3.2
        );
      } else {
        this.showToast(
          `എക്സ്ട്രാ ബാറ്ററി ഇൻവെന്ററിയിൽ സൂക്ഷിച്ചു (${this.spareBatteries}) — റീചാർജ് [B] / [I].`,
          3.4
        );
      }
      this.pushHudSnapshot();
      return true;
    }

    if (target.kind === 'item' && target.itemId) {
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
        if (!this.journalEntries.includes(target.itemId)) {
          this.journalEntries.push(target.itemId);
          if (viaProximity) {
            this.unreadJournalCount++;
          }
        }
      }

      if (
        !viaProximity &&
        (target.itemId === 'clue_newspaper' ||
          target.itemId === 'clue_diary' ||
          target.itemId === 'clue_locket')
      ) {
        this.activeClue = CLUE_LORE[target.itemId];
        this.exitPointerLockSafe();
      } else {
        const suffix = meta.isClue
          ? ' — ജേണലിൽ വായിക്കാൻ [I]'
          : ' — ഇൻവെന്ററി [I]';
        this.showToast(`${meta.nameMl} ശേഖരിച്ചു${suffix}`, 3.4);
      }
      this.pushHudSnapshot();
      return true;
    }

    return false;
  }

  private unlockJournalEntry(id: JournalEntryId, notify = true): void {
    if (this.journalEntries.includes(id)) return;
    this.journalEntries.push(id);
    if (notify) {
      this.unreadJournalCount++;
      const entry = JOURNAL_CATALOG[id];
      this.showToast(`പുതിയ ജേണൽ കുറിപ്പ്: ${entry.title} — [I]`, 3.8);
    }
    this.pushHudSnapshot();
  }

  private updateLandmarkJournalTriggers(): void {
    const newlyUnlocked = evaluateLandmarkJournalTriggers(
      this.playerMeter,
      this.journalEntries
    );
    for (const id of newlyUnlocked) {
      this.unlockJournalEntry(id, true);
    }
  }

  private updateItemCollectionTriggers(dt: number): void {
    const t = this.elapsedTotal;
    const allowAutoCollect =
      !this.isHiding && !this.inventoryOpen && !this.activeClue;

    for (let i = 0; i < this.world.interactables.length; i++) {
      const item = this.world.interactables[i];
      if (item.collected) continue;
      if (
        item.kind !== 'battery' &&
        item.kind !== 'item' &&
        item.kind !== 'gun' &&
        item.kind !== 'ammo'
      ) {
        continue;
      }

      // Subtle floating hover + gentle spin so 3D pickups catch the flashlight beam
      if (item.mesh && item.baseY !== undefined) {
        item.mesh.position.y = item.baseY + Math.sin(t * 2.5 + i * 1.3) * 0.045;
        item.mesh.rotation.y += dt * 1.1;
      }

      // Walk-over proximity item collection trigger in the 3D world
      if (allowAutoCollect) {
        const dx = this.playerPos.x - item.position.x;
        const dz = this.playerPos.z - item.position.z;
        if (dx * dx + dz * dz < 1.35 * 1.35) {
          this.collectInteractable(item, true);
        }
      }
    }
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

    if (
      (target.kind === 'battery' ||
        target.kind === 'item' ||
        target.kind === 'gun' ||
        target.kind === 'ammo') &&
      !target.collected
    ) {
      this.collectInteractable(target, false);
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
        this.startManualBikeEscape();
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
    if (this.phase !== 'playing' && this.phase !== 'riding_bike') return;
    const wasRiding = this.phase === 'riding_bike';
    this.phase = 'jumpscare';
    this.pendingDeathReason = reason;
    this.jumpscareTimer = 0.72;
    this.trauma = 1.0;
    this.keys.clear();
    this.clearVirtualInputs();
    this.activeClue = null;
    this.bikeThreatKind = null;
    this.bikeDodgeHint = null;
    this.world.batFlockGroup.visible = false;
    this.world.bikeRider.root.visible = false;
    if (this.gunViewGroup) this.gunViewGroup.visible = false;
    this.audio.stopBikeEngine();

    if (wasRiding) {
      this.stats.wasRidingBike = true;
      this.stats.bikeDodges = this.bikeDodges;
      this.stats.bikeBatDodges = this.bikeBatDodges;
    }

    // Snap Sumathi firmly on the ground right in front of the active camera, illuminated by flickering light
    this.camera.getWorldDirection(_lookDir);
    _lookDir.y = 0;
    if (_lookDir.lengthSq() < 0.001) _lookDir.set(0, 0, 1);
    _lookDir.normalize();
    const originX = wasRiding ? this.camera.position.x : this.playerPos.x;
    const originZ = wasRiding ? this.camera.position.z : this.playerPos.z;
    const jx = originX + _lookDir.x * 1.15;
    const jz = originZ + _lookDir.z * 1.15;
    const jgy = getGroundHeight(jx, jz);
    this.world.sumathiGroup.visible = true;
    this.world.sumathiGroup.position.set(jx, jgy, jz);
    this.world.sumathiGroup.lookAt(originX, jgy, originZ);
    this.flashlight.position.set(originX, jgy + 1.55, originZ);
    this.flashlightTarget.position.set(jx, jgy + 1.48, jz);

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
    if (ending === 'bike') {
      this.stats.wasRidingBike = true;
      this.stats.bikeDodges = this.bikeDodges;
      this.stats.bikeBatDodges = this.bikeBatDodges;
    }
    this.keys.clear();
    this.clearVirtualInputs();
    this.activeClue = null;
    this.bikeThreatKind = null;
    this.bikeDodgeHint = null;
    this.world.batFlockGroup.visible = false;
    this.exitPointerLockSafe();
    this.audio.stopBikeEngine();
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  private startManualBikeEscape(): void {
    this.phase = 'riding_bike';
    this.phaseBeforePause = 'riding_bike';
    this.keys.clear();
    this.clearVirtualInputs();
    this.exitPointerLockSafe();
    this.activeClue = null;
    this.inventoryOpen = false;
    this.currentPrompt = null;
    this.activeInteractable = null;
    this.isHiding = false;
    this.isCrouching = false;
    this.world.bikeGroup.visible = true;
    this.world.bikeRider.root.visible = true;
    this.world.bikeRider.torsoPivot.position.set(0, 0.79, -0.2);
    this.world.bikeRider.torsoPivot.rotation.set(0.36, 0, 0);
    this.world.bikeRider.headPivot.rotation.set(-0.3, 0, 0);
    this.world.bikeRider.coatTailCenter.rotation.set(0.45, 0, 0);
    this.world.bikeRider.coatTailLeft.rotation.set(0.35, -0.45, -0.18);
    this.world.bikeRider.coatTailRight.rotation.set(0.35, 0.45, 0.18);
    this.world.bikeRider.tailLightGlow.intensity = 2.8;
    (this.world.bikeRider.tailLightMesh.material as THREE.MeshBasicMaterial).color.setHex(
      0xff2218
    );
    this.world.sumathiGroup.visible = false;
    this.world.illusionGroup.visible = false;
    this.world.batFlockGroup.visible = false;
    this.flashlightMesh.visible = false;
    if (this.gunViewGroup) this.gunViewGroup.visible = false;
    this.flashlightOn = false;
    this.flashlight.intensity = 0;
    this.battery = 100;
    this.fear = 10;
    this.dangerLevel = 0.14;

    const startMeter = this.previewBikeStartMeter ?? 6;
    this.bikeRideMeter = startMeter;
    this.playerMeter = startMeter;
    this.bikeRideSpeed = 16;
    this.bikeSpeedKmh = Math.round(this.bikeRideSpeed * 2.65);
    this.bikeLateral = 0;
    this.bikeLateralVel = 0;
    this.bikeSteerYaw = 0;
    this.bikeLeanAngle = 0;
    this.bikeStability = BIKE_MAX_STABILITY;
    this.bikeStumbleTimer = 0;
    this.bikeInvulnTimer = 0;
    this.bikeDodges = 0;
    this.bikeBatDodges = 0;
    this.bikeResolvedAmbushes = BIKE_AMBUSH_WAVES.filter(
      (w) => w.meter < startMeter - 4
    ).map((w) => w.id);
    this.bikeResolvedBats = BIKE_BAT_WAVES.filter(
      (w) => w.meter < startMeter - 4
    ).map((w) => w.id);
    this.bikeScaredWaves.clear();
    this.bikeScreechedBats.clear();
    this.bikeNearMissAmbushIds.clear();
    this.bikeNearMissBatIds.clear();
    this.bikeNearMissBurst = 0;
    this.bikeNearMissSide = 1;
    this.bikeShakeIntensity = 0;
    this.bikeThreatKind = null;
    this.bikeDodgeHint = null;
    this.bikeBoostActive = false;
    this.bikeCrashTimer = 0;
    this.bikeCameraInitialized = false;
    this.stats.wasRidingBike = true;
    this.stats.bikeDodges = 0;
    this.stats.bikeBatDodges = 0;

    const startPt = roadToWorld(this.bikeRideMeter, this.bikeLateral);
    const startGy = getGroundHeight(startPt.x, startPt.z);
    const startTan = getRoadTangent(this.bikeRideMeter);
    this.world.bikeGroup.position.set(startPt.x, startGy, startPt.z);
    this.world.bikeGroup.rotation.set(0, Math.atan2(startTan.x, startTan.z), 0);
    this.world.bikeLeanGroup.rotation.set(0, 0, 0);

    this.audio.startBikeEngine();
    this.showToast(
      'ബൈക്ക് തയ്യാറായി! A/D അല്ലെങ്കിൽ ←/→ വെട്ടിക്കുക · W/↑ വേഗം · Shift ബൂസ്റ്റ് — സുമതിയെയും വവ്വാലിനെയും വെട്ടിക്കൂ!',
      5.2
    );
    this.syncBodyState();
    this.pushHudSnapshot();
  }

  private triggerBikeFlipCrash(): void {
    if (this.phase !== 'riding_bike') return;
    this.phase = 'bike_crash';
    this.keys.clear();
    this.clearVirtualInputs();
    this.bikeThreatKind = 'bat';
    this.bikeDodgeHint = null;
    this.bikeBoostActive = false;
    this.bikeCrashTimer = 1.35;
    this.bikeCrashRollDir = this.bikeLateral >= 0 ? -1 : 1;
    this.bikeCrashRoll = this.bikeLeanAngle;
    this.bikeCrashPitch = 0;
    this.bikeCrashSlideSpeed = Math.max(15, this.bikeRideSpeed * 0.72);
    this.bikeCrashYaw = this.world.bikeGroup.rotation.y;
    this.trauma = 1.0;
    this.dangerLevel = 1.0;
    this.fear = 100;
    this.stats.wasRidingBike = true;
    this.stats.bikeDodges = this.bikeDodges;
    this.stats.bikeBatDodges = this.bikeBatDodges;

    this.audio.stopBikeEngine();
    this.audio.playBikeCrashFlip();
    this.audio.playBatScreech();
    this.showToast('വവ്വാൽ പക്ഷി ബൈക്കിൽ വന്നിടിച്ചു! ബൈക്ക് മറിയുന്നു!', 2.4);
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
    if (
      this.composer &&
      !this.isSoftwareGl &&
      this.graphicsQuality === 'high'
    ) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.renderFrameCount += 1;
    document.body.dataset.renderFrame = String(this.renderFrameCount);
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

    if (this.phase === 'riding_bike') {
      this.updateBikeRiding(dt);
      return;
    }

    if (this.phase === 'bike_crash') {
      this.updateBikeCrash(dt);
      return;
    }

    if (this.phase === 'cinematic_dawn') {
      this.updateDawnCinematic(dt);
      return;
    }

    // Active First-Person Gameplay ('playing')
    this.stats.elapsedSeconds += dt;
    this.updatePlayerMovement(dt);
    this.updateItemCollectionTriggers(dt);
    this.updateLandmarkJournalTriggers();
    this.updateInteractablePrompt();
    this.updateFlashlightAndSurvival(dt);
    this.updateGunCombat(dt);
    this.updateSumathiAI(dt);
    this.updateIllusionTrap(dt);
    this.updateSumathiAnimation(dt);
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
    this.isMovingThisFrame = false;
    this.rawStrafeInput = 0;

    if (this.activeClue || this.inventoryOpen) {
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

      let nextX = this.playerPos.x + _moveDir.x * speedWorld * dt;
      let nextZ = this.playerPos.z + _moveDir.z * speedWorld * dt;
      if (this.abandonedCarCollider) {
        const carCol = resolveOrientedBoxCollision2D(
          nextX,
          nextZ,
          0.46,
          this.abandonedCarCollider
        );
        nextX = carCol.x;
        nextZ = carCol.z;
      }
      if (this.corpseCartCollider) {
        const cartCol = resolveOrientedBoxCollision2D(
          nextX,
          nextZ,
          0.46,
          this.corpseCartCollider
        );
        nextX = cartCol.x;
        nextZ = cartCol.z;
      }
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

      if (movedDist > 0.0005) {
        this.isMovingThisFrame = true;
        this.rawStrafeInput = THREE.MathUtils.clamp(strafeInput, -1, 1);
      }

      // Gait-synced head bobbing, camera sway & footstep audio (PI radians per stride)
      const stepStride = this.isSprinting ? 2.05 : this.isCrouching ? 1.35 : 1.72;
      this.bobPhase += (movedDist / stepStride) * Math.PI;
      this.stepAccum += movedDist;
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
      ? FLASHLIGHT_MAX_INTENSITY * bat.flickerMultiplier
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
      return;
    }

    // Eerie tension & heartbeat stinger when shining flashlight on the abandoned corpse cart
    if (this.corpseCartTensionCooldown > 0) {
      this.corpseCartTensionCooldown = Math.max(
        0,
        this.corpseCartTensionCooldown - dt
      );
    }
    if (this.corpseCartGroup && !this.previewCartMode) {
      const cartDist = this.playerPos.distanceTo(this.corpseCartPos);
      if (cartDist < 18) {
        this.camera.getWorldDirection(_lookDir);
        _tmpVec
          .set(
            this.corpseCartPos.x,
            this.corpseCartPos.y + 0.8,
            this.corpseCartPos.z
          )
          .sub(this.camera.position)
          .normalize();
        const lookDot = _lookDir.dot(_tmpVec);
        const tension = evaluateCorpseCartFlashlightTension({
          flashlightOn: this.flashlightOn,
          distanceWorld: cartDist,
          lookDotCart: lookDot,
          cooldownRemaining: this.corpseCartTensionCooldown,
        });
        if (tension.trigger) {
          this.corpseCartTensionCooldown = 28;
          this.fear = Math.min(96, this.fear + tension.fearPulse);
          this.trauma = Math.max(this.trauma, 0.34);
          this.audio.playCorpseCartStinger();
          this.showToast(
            'ഉപേക്ഷിക്കപ്പെട്ട മൃതദേഹ വണ്ടി... ആരോ തിടുക്കത്തിൽ ഓടിപ്പോയതാണ്! / An abandoned wooden corpse cart...',
            4.2
          );
        }
      }
    }
  }

  private updateGunCombat(dt: number): void {
    if (this.gunFireCooldown > 0) {
      this.gunFireCooldown = Math.max(0, this.gunFireCooldown - dt);
    }
    if (this.gunRecoil > 0) {
      this.gunRecoil = Math.max(0, this.gunRecoil - dt * 5.2);
    }
    if (this.gunInspectTimer > 0 && this.previewGunMode !== 'inspect') {
      this.gunInspectTimer = Math.max(0, this.gunInspectTimer - dt);
      if (this.gunInspectTimer === 0) {
        this.pushHudSnapshot();
      }
    }

    // Muzzle flash light & sprite decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const frac = this.muzzleFlashTimer / 0.085;
      if (this.gunMuzzleLight) {
        this.gunMuzzleLight.intensity = 18 * frac;
      }
      if (this.gunMuzzleSprite && this.gunMuzzleSpriteMat) {
        this.gunMuzzleSprite.visible = true;
        this.gunMuzzleSpriteMat.opacity = frac;
        this.gunMuzzleSprite.scale.setScalar(0.16 + (1 - frac) * 0.14);
      }
    } else {
      if (this.gunMuzzleLight) this.gunMuzzleLight.intensity = 0;
      if (this.gunMuzzleSprite) this.gunMuzzleSprite.visible = false;
    }

    // Manual reload timer completion
    if (this.gunReloadTimer > 0) {
      this.gunReloadTimer = Math.max(0, this.gunReloadTimer - dt);
      if (this.gunReloadTimer <= 0) {
        const res = computeReloadAmmo(
          this.ammoLoaded,
          this.ammoReserve,
          GUN_MAGAZINE_CAPACITY
        );
        this.ammoLoaded = res.loaded;
        this.ammoReserve = res.reserve;
        this.showToast(
          `റീലോഡ് പൂർത്തിയായി (${this.ammoLoaded}/${this.ammoReserve}) / Reloaded`,
          2.2
        );
        this.pushHudSnapshot();
      }
    }

    // Dynamic Focus Aim Reticle (steady when hiding/crouched, wide when standing/moving)
    const aim = computeGunAimFocus({
      isHiding: this.isHiding,
      isCrouching: this.isCrouching,
      isMoving: this.isMovingThisFrame,
      isSprinting: this.isSprinting,
      recoilAmount: this.gunRecoil,
    });
    this.aimFocus = THREE.MathUtils.damp(this.aimFocus, aim.focusRatio, 8, dt);
    this.aimSpreadPx = THREE.MathUtils.damp(this.aimSpreadPx, aim.spreadPx, 10, dt);

    // Live target zone detection for reticle lock feedback (zero allocations)
    if (
      this.hasGun &&
      this.gunEquipped &&
      this.gunInspectTimer <= 0 &&
      this.world.sumathiGroup.visible &&
      this.sumathiMode !== 'dormant' &&
      this.sumathiMode !== 'banished' &&
      this.sumathiHitboxes.length > 0
    ) {
      this.combatRaycaster.setFromCamera(_centerNdc, this.camera);
      this.combatRaycaster.far = 42;
      const hits = this.combatRaycaster.intersectObjects(this.sumathiHitboxes, false);
      if (hits.length > 0) {
        const z = hits[0].object.userData.hitZone;
        this.aimTargetZone = z === 'head' || z === 'body' ? z : 'none';
      } else {
        this.aimTargetZone = 'none';
      }
    } else {
      this.aimTargetZone = 'none';
    }

    // Spot 3 beside the abandoned corpse cart: subtle metallic glint that intensifies when illuminated by the flashlight
    if (this.cartAmmoGlintMat && this.cartAmmoRingMat) {
      const cartAmmoDist = this.camera.position.distanceTo(this.cartAmmoPos);
      let lookDotCartAmmo = -1;
      if (cartAmmoDist < 22) {
        this.camera.getWorldDirection(_lookDir);
        _tmpVec.subVectors(this.cartAmmoPos, this.camera.position).normalize();
        lookDotCartAmmo = _lookDir.dot(_tmpVec);
      }
      const reveal = isDarkHollowPickupRevealed({
        flashlightOn: this.flashlightOn && this.battery > 0.01,
        distanceWorld: cartAmmoDist,
        lookDotPickup: lookDotCartAmmo,
      });
      this.cartAmmoLit = reveal.revealed;
      if (this.previewCartMode) {
        document.body.dataset.cartAmmoLit = String(this.cartAmmoLit);
      }
      const targetGlintOpacity = reveal.revealed
        ? 0.94 * Math.max(0.65, reveal.glintIntensity)
        : 0.24;
      const targetRingOpacity = reveal.revealed
        ? 0.58 * Math.max(0.65, reveal.glintIntensity)
        : 0.16;
      this.cartAmmoGlintMat.opacity = THREE.MathUtils.damp(
        this.cartAmmoGlintMat.opacity,
        targetGlintOpacity,
        9,
        dt
      );
      this.cartAmmoRingMat.opacity = THREE.MathUtils.damp(
        this.cartAmmoRingMat.opacity,
        targetRingOpacity,
        9,
        dt
      );
    }
  }

  private updateSumathiAI(dt: number): void {
    if (this.previewCartMode || this.previewHollowMode) {
      this.world.sumathiGroup.visible = false;
      this.dangerLevel = 0;
      return;
    }

    // In preview verification mode, keep Sumathi standing/walking in place facing the player
    if (
      this.previewSumathiMode ||
      this.previewGunMode === 'equipped' ||
      this.previewGunMode === 'inspect'
    ) {
      const gy = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
      this.sumathiPos.y = gy;
      this.world.sumathiGroup.position.set(this.sumathiPos.x, gy, this.sumathiPos.z);
      this.world.sumathiGroup.lookAt(this.playerPos.x, gy, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
      const previewDist = this.sumathiPos.distanceTo(this.playerPos);
      this.dangerLevel = Math.max(0.35, Math.min(0.85, 1 - previewDist / 24));
      return;
    }

    // Supernatural dodge-and-lunge lethal counterattack after an open frontal shot
    if (this.sumathiDodgeLungeTimer > 0) {
      this.sumathiDodgeLungeTimer = Math.max(0, this.sumathiDodgeLungeTimer - dt);
      _tmpVec.subVectors(this.playerPos, this.sumathiPos);
      _tmpVec.y = 0;
      const d = _tmpVec.length();
      if (d > 0.05) {
        _tmpVec.normalize();
        const lateralBurst =
          this.sumathiDodgeLungeTimer > 0.22 ? this.sumathiDodgeSide * 10.5 : 0;
        const sideX = -_tmpVec.z;
        const sideZ = _tmpVec.x;
        this.sumathiPos.x += (_tmpVec.x * 22 + sideX * lateralBurst) * dt;
        this.sumathiPos.z += (_tmpVec.z * 22 + sideZ * lateralBurst) * dt;
      }
      const gyDodge = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
      this.sumathiPos.y = gyDodge;
      this.world.sumathiGroup.position.set(
        this.sumathiPos.x,
        gyDodge,
        this.sumathiPos.z
      );
      this.world.sumathiGroup.lookAt(this.playerPos.x, gyDodge, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
      this.dangerLevel = 1;
      if (this.sumathiDodgeLungeTimer <= 0 || d <= 1.85) {
        this.sumathiDodgeLungeTimer = 0;
        this.triggerJumpscare('open_shot_lunge');
      }
      return;
    }

    // Stagger recoil after taking a stealth body shot (gives player time to relocate)
    if (this.sumathiStaggerTimer > 0) {
      this.sumathiStaggerTimer = Math.max(0, this.sumathiStaggerTimer - dt);
      const jitter = Math.sin(this.elapsedTotal * 38) * 0.08;
      const gyStag = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
      this.sumathiPos.y = gyStag;
      this.world.sumathiGroup.position.set(
        this.sumathiPos.x + jitter,
        gyStag,
        this.sumathiPos.z
      );
      this.world.sumathiGroup.lookAt(this.playerPos.x, gyStag, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
      this.dangerLevel = Math.max(0.55, this.dangerLevel);
      return;
    }

    if (this.enragedHuntTimer > 0) {
      this.enragedHuntTimer = Math.max(0, this.enragedHuntTimer - dt);
      if (this.enragedHuntTimer <= 0) {
        this.hasGunshotEchoTarget = false;
      }
    }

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
      lampLit: this.lampLit || this.sumathiBanishedByGun,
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
        this.showToast('അവൾ പാഞ്ഞടുക്കുന്നു! വെറും ഓട്ടം കൊണ്ട് രക്ഷയില്ല — ടോർച്ച് ഓഫ് ചെയ്ത് ഒളിക്കൂ!', 3.6);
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

    // Movement behavior per policy (enraged gunshot echo hunts last firing spot and flushes out stationary campers)
    if (
      this.enragedHuntTimer > 0 &&
      this.hasGunshotEchoTarget &&
      (this.isHiding || !this.flashlightOn)
    ) {
      _tmpVec.subVectors(this.lastGunshotEchoPos, this.sumathiPos);
      _tmpVec.y = 0;
      const echoDist = _tmpVec.length();
      const playerDistToEcho = this.playerPos.distanceTo(this.lastGunshotEchoPos);
      const flush = evaluateGunshotEchoFlush({
        enragedHuntTimer: this.enragedHuntTimer,
        hasGunshotEchoTarget: this.hasGunshotEchoTarget,
        sumathiDistToEchoPos: echoDist,
        playerDistToEchoPos: playerDistToEcho,
        sumathiBanished: this.sumathiBanishedByGun,
      });
      if (flush.flushedAndCaught) {
        this.hasGunshotEchoTarget = false;
        this.isHiding = false;
        this.activeHideSpot = null;
        this.triggerJumpscare('sumathi');
        return;
      }
      if (flush.echoCleared) {
        this.hasGunshotEchoTarget = false;
      } else if (echoDist > 1.4) {
        _tmpVec.normalize();
        this.sumathiPos.addScaledVector(
          _tmpVec,
          Math.max(decision.moveSpeedWorld, 7.6) * dt
        );
      }
    } else if (this.sumathiMode === 'chase' || this.sumathiMode === 'final_chase') {
      _tmpVec.subVectors(this.playerPos, this.sumathiPos);
      _tmpVec.y = 0;
      if (_tmpVec.lengthSq() > 0.01) {
        _tmpVec.normalize();
        const chaseBoost = this.enragedHuntTimer > 0 ? 1.12 : 1.0;
        this.sumathiPos.addScaledVector(
          _tmpVec,
          decision.moveSpeedWorld * chaseBoost * dt
        );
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

    // Keep Sumathi from walking through the solid abandoned roadside car & wooden corpse cart
    if (this.abandonedCarCollider) {
      const sumathiCol = resolveOrientedBoxCollision2D(
        this.sumathiPos.x,
        this.sumathiPos.z,
        0.48,
        this.abandonedCarCollider
      );
      this.sumathiPos.x = sumathiCol.x;
      this.sumathiPos.z = sumathiCol.z;
    }
    if (this.corpseCartCollider) {
      const sumathiCartCol = resolveOrientedBoxCollision2D(
        this.sumathiPos.x,
        this.sumathiPos.z,
        0.48,
        this.corpseCartCollider
      );
      this.sumathiPos.x = sumathiCartCol.x;
      this.sumathiPos.z = sumathiCartCol.z;
    }

    // Stand firmly on the wet tar road surface (no floating) and face straight toward the player upright
    const gy = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
    this.sumathiPos.y = gy;
    this.world.sumathiGroup.position.set(this.sumathiPos.x, gy, this.sumathiPos.z);
    this.world.sumathiGroup.lookAt(this.playerPos.x, gy, this.playerPos.z);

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

    const illGy = getGroundHeight(
      this.world.illusionPos.x,
      this.world.illusionPos.z
    );
    this.world.illusionPos.y = illGy;
    this.world.illusionGroup.position.set(
      this.world.illusionPos.x,
      illGy,
      this.world.illusionPos.z
    );
    // Keep the illusion Sumathi upright and facing the player out of the dark fog
    this.world.illusionGroup.lookAt(
      this.playerPos.x,
      illGy,
      this.playerPos.z
    );

    if (this.illusionWalkAction) {
      this.illusionWalkAction.timeScale = trap.isWarningDistortion ? 1.35 : 0.72;
    }

    if (trap.triggeredNow) {
      this.illusionTriggered = true;
      this.world.illusionGroup.visible = false;
      // Thrilling non-lethal ambush: sharp scare + fear burst + summons Sumathi nearby so player can fight/flee
      this.trauma = 0.85;
      this.fear = Math.min(88, this.fear + 32);
      this.audio.playJumpscare();
      const ambushPt = roadToWorld(Math.max(520, this.playerMeter - 20), 1.5);
      const ambushGy = getGroundHeight(ambushPt.x, ambushPt.z);
      this.sumathiPos.set(ambushPt.x, ambushGy, ambushPt.z);
      this.sumathiMode = 'stalk';
      this.sumathiModeTimer = 0;
      this.world.sumathiGroup.position.set(ambushPt.x, ambushGy, ambushPt.z);
      this.world.sumathiGroup.lookAt(this.playerPos.x, ambushGy, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
      this.showToast(
        'അത് സുമതിയുടെ മായാരൂപമായിരുന്നു! ടോർച്ച് ഓഫ് ചെയ്ത് ഓടൂ അല്ലെങ്കിൽ ഒളിക്കൂ!',
        4.2
      );
      this.pushHudSnapshot();
    }
  }

  private updateCameraAndTorchTransform(dt: number): void {
    const targetEye = this.isCrouching || this.isHiding ? 1.02 : 1.66;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 9, dt);

    // Smoothly blend movement, sprint, crouch, and strafe weights so transitions feel organic
    this.moveSpeedBlend = THREE.MathUtils.damp(
      this.moveSpeedBlend,
      this.isMovingThisFrame ? 1 : 0,
      9,
      dt
    );
    this.sprintBlend = THREE.MathUtils.damp(
      this.sprintBlend,
      this.isMovingThisFrame && this.isSprinting ? 1 : 0,
      7,
      dt
    );
    this.crouchBlend = THREE.MathUtils.damp(
      this.crouchBlend,
      this.isCrouching || this.isHiding ? 1 : 0,
      8,
      dt
    );
    this.smoothedStrafe = THREE.MathUtils.damp(
      this.smoothedStrafe,
      this.rawStrafeInput,
      8,
      dt
    );

    const bob = computeCameraBobAndSway({
      phase: this.bobPhase,
      moveBlend: this.moveSpeedBlend,
      sprintBlend: this.sprintBlend,
      crouchBlend: this.crouchBlend,
      strafeInput: this.smoothedStrafe,
      elapsed: this.elapsedTotal,
      fear: this.fear,
    });

    // Decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const shake = this.trauma * this.trauma;
    const shakeYaw = (Math.random() - 0.5) * 0.06 * shake;
    const shakePitch = (Math.random() - 0.5) * 0.06 * shake;
    const shakeRoll = (Math.random() - 0.5) * 0.05 * shake;

    // Apply lateral sway along the camera's local horizontal right axis (not world X)
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    this.camera.position.set(
      this.playerPos.x + rightX * bob.offsetRight,
      this.playerPos.y + this.eyeHeight + bob.offsetUp,
      this.playerPos.z + rightZ * bob.offsetRight
    );

    _euler.set(
      this.pitch + bob.pitchRad + shakePitch,
      this.yaw + shakeYaw,
      bob.rollRad + shakeRoll,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);

    // Subtle complementary arm sway on handheld 3D flashlight (shifts to left hand when gun is equipped)
    const holdingGun = this.hasGun && this.gunEquipped;
    const targetTorchX =
      (holdingGun ? -0.3 : 0.32) + bob.torchOffsetX * (holdingGun ? -0.75 : 1);
    this.flashlightMesh.position.set(
      THREE.MathUtils.damp(this.flashlightMesh.position.x, targetTorchX, 14, dt),
      -0.28 + bob.torchOffsetY,
      -0.46
    );
    this.flashlightMesh.rotation.set(
      0.05 + bob.pitchRad * 1.4,
      holdingGun ? 0.14 : -0.14,
      bob.torchRoll
    );

    // First-person custom 3D gun viewmodel kinematics: breathing sway, walk bob, cover steady brace, recoil kickback, reload dip & close-up inspection
    if (this.gunViewGroup) {
      this.gunViewGroup.visible = holdingGun;
      if (holdingGun) {
        const steady = THREE.MathUtils.clamp((this.aimFocus - 0.35) / 0.65, 0, 1);
        const swayAmp = (1 - steady * 0.62) * 0.0065;
        const swayX = Math.sin(this.elapsedTotal * 1.7) * swayAmp;
        const swayY = Math.cos(this.elapsedTotal * 3.1) * swayAmp * 0.85;
        const reloadDip =
          this.gunReloadTimer > 0
            ? Math.sin((this.gunReloadTimer / 1.15) * Math.PI)
            : 0;
        const recoilZ = this.gunRecoil * 0.075;
        const recoilPitch = this.gunRecoil * 0.24;

        let inspectWeight = 0;
        let insX = 0;
        let insY = 0;
        let insZ = 0;
        let insRotX = 0;
        let insRotY = 0;
        let insRotZ = 0;
        if (this.gunInspectTimer > 0 && this.gunReloadTimer <= 0) {
          const progress =
            1 -
            THREE.MathUtils.clamp(
              this.gunInspectTimer / GUN_INSPECT_DURATION_SEC,
              0,
              1
            );
          const ins = computeGunInspectTransform(progress);
          inspectWeight = ins.blend;
          insX = ins.offsetX;
          insY = ins.offsetY;
          insZ = ins.offsetZ;
          insRotX = ins.rotX;
          insRotY = ins.rotY;
          insRotZ = ins.rotZ;
        }
        const bobAtten = 1 - inspectWeight * 0.82;

        this.gunViewGroup.position.set(
          THREE.MathUtils.lerp(0.22, 0.165, steady) +
            (bob.torchOffsetX * 0.72 + swayX) * bobAtten +
            insX,
          THREE.MathUtils.lerp(-0.155, -0.13, steady) +
            (bob.torchOffsetY * 0.78 + swayY) * bobAtten -
            reloadDip * 0.14 +
            insY,
          -0.4 + recoilZ + reloadDip * 0.04 + insZ
        );
        this.gunViewGroup.rotation.set(
          0.02 + bob.pitchRad * 1.1 * bobAtten + recoilPitch - reloadDip * 0.58 + insRotX,
          -0.06 + steady * 0.04 + insRotY,
          bob.torchRoll * 0.8 * bobAtten + reloadDip * 0.42 + insRotZ
        );

        // Smoothly lift viewmodel steel contour lighting during close-up inspection (zero extra PointLights)
        const targetGunEmissive = 0.42 + inspectWeight * 0.48;
        for (let i = 0; i < this.gunViewMaterials.length; i++) {
          this.gunViewMaterials[i].emissiveIntensity = targetGunEmissive;
        }
      }
    }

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
      .addScaledVector(_right, 0.22 + bob.torchOffsetX * 0.8)
      .addScaledVector(_lookDir, 0.15);
    _tmpVec.y -= 0.14 - bob.torchOffsetY * 0.8;
    this.flashlight.position.lerp(_tmpVec, 1 - Math.exp(-18 * dt));

    _tmpVec2.copy(this.camera.position).addScaledVector(_lookDir, 18);
    this.flashlightTarget.position.lerp(_tmpVec2, 1 - Math.exp(-15 * dt));

    this.updatePooledStreetlights(this.playerPos);
  }

  private updateJumpscare(dt: number): void {
    this.jumpscareTimer -= dt;
    this.trauma = 1.0;

    // Violent horror shake while the flickering flashlight reveals Sumathi's face
    const s = 0.14;
    this.camera.rotation.z = (Math.random() - 0.5) * s;
    this.flashlight.intensity = Math.random() > 0.3 ? 28 : 2;
    this.updateSumathiAnimation(dt);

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

  private updateBikeRiding(dt: number): void {
    this.stats.elapsedSeconds += dt;
    if (this.bikeStumbleTimer > 0) {
      this.bikeStumbleTimer = Math.max(0, this.bikeStumbleTimer - dt);
    }
    if (this.bikeInvulnTimer > 0) {
      this.bikeInvulnTimer = Math.max(0, this.bikeInvulnTimer - dt);
    }

    // Read manual keyboard + virtual touch motorcycle controls
    let steerInput = this.virtualBikeSteer;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput -= 1;
    steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);

    let throttleInput = this.virtualBikeThrottle;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttleInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttleInput -= 1;
    throttleInput = THREE.MathUtils.clamp(throttleInput, -1, 1);

    const boostActive =
      (this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.keys.has('Space') ||
        this.virtualBikeBoost) &&
      throttleInput >= -0.1;
    this.bikeBoostActive = boostActive;

    const tanBefore = getRoadTangent(this.bikeRideMeter);
    const tanAhead = getRoadTangent(this.bikeRideMeter + 14);
    const roadCurveCross =
      tanBefore.x * tanAhead.z - tanBefore.z * tanAhead.x;

    const phys = stepBikeEscapePhysics({
      dt,
      meter: this.bikeRideMeter,
      lateral: this.bikeLateral,
      lateralVel: this.bikeLateralVel,
      speed: this.bikeRideSpeed,
      leanAngle: this.bikeLeanAngle,
      steerInput,
      throttleInput,
      boostActive,
      roadCurveCross,
      stumbleTimer: this.bikeStumbleTimer,
    });

    this.bikeRideMeter = phys.meter;
    this.bikeLateral = phys.lateral;
    this.bikeLateralVel = phys.lateralVel;
    this.bikeRideSpeed = phys.speed;
    this.bikeLeanAngle = phys.leanAngle;
    this.bikeSteerYaw = phys.steerYaw;
    this.bikeSpeedKmh = phys.speedKmh;

    this.playerMeter = Math.min(TOTAL_ROAD_METERS, this.bikeRideMeter);
    this.stats.currentDistanceMeters = Math.round(this.playerMeter);
    this.stats.maxDistanceMeters = Math.max(
      this.stats.maxDistanceMeters,
      Math.round(this.playerMeter)
    );

    const pt = roadToWorld(this.bikeRideMeter, this.bikeLateral);
    const gy = getGroundHeight(pt.x, pt.z);
    const tan = getRoadTangent(this.bikeRideMeter);
    const ahead = roadToWorld(this.bikeRideMeter + 22, this.bikeLateral * 0.65);

    this.playerPos.set(pt.x, gy, pt.z);
    this.updateLandmarkJournalTriggers();

    // Position realistic 3D GLB motorcycle firmly on the wet road matching steering direction
    const headingYaw = Math.atan2(tan.x, tan.z);
    this.world.bikeGroup.position.set(pt.x, gy, pt.z);
    this.world.bikeGroup.rotation.set(0, headingYaw + this.bikeSteerYaw, 0);

    // Steering bank/lean + subtle road vibration + graze wobble
    const stumbleWobble =
      this.bikeStumbleTimer > 0
        ? Math.sin(this.elapsedTotal * 34) * 0.24 * (this.bikeStumbleTimer / 0.7)
        : 0;
    const roadRipplePitch = Math.sin(this.elapsedTotal * 24) * 0.009;
    this.world.bikeLeanGroup.rotation.set(
      roadRipplePitch,
      0,
      this.bikeLeanAngle + stumbleWobble
    );

    // Speed-synchronized wheel rotation on detected GLB wheel meshes
    const wheelDeltaRad = (this.bikeRideSpeed / 0.34) * dt;
    for (let i = 0; i < this.bikeWheelNodes.length; i++) {
      const w = this.bikeWheelNodes[i];
      if (w.axis === 'x') {
        w.node.rotation.x += wheelDeltaRad * w.sign;
      } else {
        w.node.rotation.z += wheelDeltaRad * w.sign;
      }
    }
    this.bikeMixer?.update(dt * Math.max(0.45, this.bikeRideSpeed / 18));

    // Animate articulated raincoat motorcycle rider (body-English lean, throttle tuck, head look-in, wind-whipped coat)
    const rider = this.world.bikeRider;
    rider.root.visible = true;
    const tRider = this.elapsedTotal;
    const targetTorsoPitch = boostActive
      ? 0.5
      : throttleInput > 0.1
        ? 0.42
        : throttleInput < -0.1
          ? 0.27
          : 0.35;
    const roadBob = Math.sin(tRider * 24) * 0.011;
    rider.torsoPivot.rotation.x = THREE.MathUtils.damp(
      rider.torsoPivot.rotation.x,
      targetTorsoPitch + roadBob,
      7.5,
      dt
    );
    rider.torsoPivot.rotation.z = THREE.MathUtils.damp(
      rider.torsoPivot.rotation.z,
      this.bikeLeanAngle * 0.26,
      8.0,
      dt
    );
    rider.torsoPivot.position.x = THREE.MathUtils.damp(
      rider.torsoPivot.position.x,
      -Math.sin(this.bikeLeanAngle) * 0.08,
      8.0,
      dt
    );
    rider.torsoPivot.position.y = 0.79 + Math.sin(tRider * 24 + 0.6) * 0.008;

    // Head looks smoothly into the turn while staying level down the misty road
    rider.headPivot.rotation.y = THREE.MathUtils.damp(
      rider.headPivot.rotation.y,
      this.bikeSteerYaw * 0.9,
      8.5,
      dt
    );
    rider.headPivot.rotation.x = THREE.MathUtils.damp(
      rider.headPivot.rotation.x,
      -(rider.torsoPivot.rotation.x - 0.06),
      9.0,
      dt
    );
    rider.headPivot.rotation.z = THREE.MathUtils.damp(
      rider.headPivot.rotation.z,
      -this.bikeLeanAngle * 0.35,
      8.0,
      dt
    );

    // Wind-whipped raincoat tail panels billowing dynamically with speed & boost
    const windRatio =
      THREE.MathUtils.clamp(this.bikeRideSpeed / 34, 0.28, 1.35) +
      (boostActive ? 0.28 : 0);
    const flapFreq = 15 + windRatio * 13;
    rider.coatTailCenter.rotation.x =
      0.38 + windRatio * 0.42 + Math.sin(tRider * flapFreq) * 0.15 * windRatio;
    rider.coatTailCenter.rotation.z =
      -this.bikeLeanAngle * 0.4 +
      Math.cos(tRider * flapFreq * 0.72) * 0.07 * windRatio;
    rider.coatTailLeft.rotation.x =
      0.32 +
      windRatio * 0.36 +
      Math.sin(tRider * flapFreq + 1.3) * 0.14 * windRatio;
    rider.coatTailLeft.rotation.z =
      -0.18 - windRatio * 0.12 + Math.sin(tRider * flapFreq * 0.85) * 0.09 * windRatio;
    rider.coatTailRight.rotation.x =
      0.32 +
      windRatio * 0.36 +
      Math.sin(tRider * flapFreq + 2.6) * 0.14 * windRatio;
    rider.coatTailRight.rotation.z =
      0.18 + windRatio * 0.12 + Math.cos(tRider * flapFreq * 0.85) * 0.09 * windRatio;

    // Crimson motorcycle brake/taillight flare
    const isBraking = throttleInput < -0.1;
    rider.tailLightGlow.intensity = THREE.MathUtils.damp(
      rider.tailLightGlow.intensity,
      isBraking ? 7.2 : boostActive ? 4.2 : 2.9,
      10,
      dt
    );
    (rider.tailLightMesh.material as THREE.MeshBasicMaterial).color.setHex(
      isBraking ? 0xff452b : 0xe61e16
    );

    // Motorcycle bright headlight beam & volumetric fog cone cutting through midnight fog
    this.world.bikeHeadlightSpot.intensity = 82;
    this.world.bikeHeadlightLight.intensity = 16;
    (this.world.bikeHeadlightCone.material as THREE.MeshBasicMaterial).opacity = 0.34;
    this.flashlight.intensity = 0;

    this.audio.updateBikeRev(Math.min(1, this.bikeRideSpeed / 38.5));
    this.updatePooledStreetlights(this.world.bikeGroup.position);

    // 1) Evaluate 3 Sumathi Scare Ambush Places along the dark foggy road
    const ambush = evaluateBikeAmbushEncounter({
      bikeMeter: this.bikeRideMeter,
      bikeLateral: this.bikeLateral,
      elapsed: this.elapsedTotal,
      resolvedIds: this.bikeResolvedAmbushes,
      invulnTimer: this.bikeInvulnTimer,
    });

    if (ambush.activeWaveId !== null) {
      const sPt = roadToWorld(ambush.sumathiMeter, ambush.sumathiLateral);
      const sGy = getGroundHeight(sPt.x, sPt.z);
      this.sumathiPos.set(sPt.x, sGy, sPt.z);
      this.world.sumathiGroup.position.set(sPt.x, sGy, sPt.z);
      this.world.sumathiGroup.lookAt(pt.x, sGy, pt.z);
      this.world.sumathiGroup.visible = true;
      this.sumathiMode = 'chase';
      this.updateSumathiAnimation(dt);

      if (
        ambush.distanceAhead <= 58 &&
        ambush.distanceAhead > 0 &&
        !this.bikeScaredWaves.has(ambush.activeWaveId)
      ) {
        this.bikeScaredWaves.add(ambush.activeWaveId);
        this.trauma = Math.max(this.trauma, 0.38);
        this.fear = Math.min(82, this.fear + 14);
      }

      // Close-shave near-miss shockwave when whipping past Sumathi!
      if (
        ambush.nearMiss &&
        !this.bikeNearMissAmbushIds.has(ambush.activeWaveId)
      ) {
        this.bikeNearMissAmbushIds.add(ambush.activeWaveId);
        this.bikeNearMissBurst = 1.0;
        this.bikeNearMissSide = ambush.nearMissSide;
        this.trauma = Math.max(this.trauma, 0.56);
        this.fear = Math.min(88, this.fear + 10);
        this.audio.playBikeDodgeWhoosh();
      }
    } else {
      this.world.sumathiGroup.visible = false;
    }

    if (ambush.outcome === 'dodged' && ambush.resolvedWaveId !== null) {
      this.bikeResolvedAmbushes.push(ambush.resolvedWaveId);
      this.bikeDodges++;
      this.stats.bikeDodges = this.bikeDodges;
      this.fear = Math.max(8, this.fear - 12);
      if (!this.bikeNearMissAmbushIds.has(ambush.resolvedWaveId)) {
        this.audio.playBikeDodgeWhoosh();
      }
      this.showToast(
        `സുമതിയെ വെട്ടിച്ചു! (${this.bikeDodges}/${BIKE_AMBUSH_WAVES.length})`,
        2.3
      );
    } else if (ambush.outcome === 'hit' && ambush.resolvedWaveId !== null) {
      this.bikeResolvedAmbushes.push(ambush.resolvedWaveId);
      this.bikeStability = Math.max(0, this.bikeStability - 1);
      this.bikeStumbleTimer = 0.7;
      this.bikeInvulnTimer = 1.6;
      this.trauma = 0.95;
      this.fear = Math.min(96, this.fear + 28);
      this.audio.playBikeGrazeHit();
      if (this.bikeStability <= 0) {
        this.triggerJumpscare('bike_crash');
        return;
      }
      this.showToast('സുമതി ബൈക്കിൽ തട്ടി! ബാലൻസ് പിടിച്ചു വെട്ടിക്കൂ!', 2.6);
    }

    // 2) Evaluate Swooping Bats ("വവ്വാൽ പക്ഷി") — hitting a bat flips the bike!
    const bat = evaluateBikeBatEncounter({
      bikeMeter: this.bikeRideMeter,
      bikeLateral: this.bikeLateral,
      elapsed: this.elapsedTotal,
      resolvedIds: this.bikeResolvedBats,
    });

    if (bat.activeWaveId !== null) {
      const bPt = roadToWorld(bat.batMeter, bat.batLateral);
      const bGy = getGroundHeight(bPt.x, bPt.z);
      this.world.batFlockGroup.position.set(bPt.x, bGy + bat.batHeight, bPt.z);
      this.world.batFlockGroup.lookAt(pt.x, gy + 1.1, pt.z);
      this.world.batFlockGroup.visible = true;

      // Rapid leathery wing flapping animation across the 3-bat flock
      const t = this.elapsedTotal;
      for (let i = 0; i < this.world.batWingPivots.length; i++) {
        const p = this.world.batWingPivots[i];
        const flap = Math.sin(t * 23 + p.phaseOffset) * 0.78;
        p.left.rotation.z = flap;
        p.right.rotation.z = -flap;
      }

      if (
        bat.distanceAhead <= 58 &&
        bat.distanceAhead > 0 &&
        !this.bikeScreechedBats.has(bat.activeWaveId)
      ) {
        this.bikeScreechedBats.add(bat.activeWaveId);
        this.audio.playBatScreech();
        this.trauma = Math.max(this.trauma, 0.34);
      }

      // Close-shave near-miss shockwave when swooping bat whips right past the helmet!
      if (bat.nearMiss && !this.bikeNearMissBatIds.has(bat.activeWaveId)) {
        this.bikeNearMissBatIds.add(bat.activeWaveId);
        this.bikeNearMissBurst = 1.0;
        this.bikeNearMissSide = bat.nearMissSide;
        this.trauma = Math.max(this.trauma, 0.58);
        this.audio.playBikeDodgeWhoosh();
      }
    } else {
      this.world.batFlockGroup.visible = false;
    }

    if (bat.outcome === 'dodged' && bat.resolvedWaveId !== null) {
      this.bikeResolvedBats.push(bat.resolvedWaveId);
      this.bikeBatDodges++;
      this.stats.bikeBatDodges = this.bikeBatDodges;
      if (!this.bikeNearMissBatIds.has(bat.resolvedWaveId)) {
        this.audio.playBikeDodgeWhoosh();
      }
      this.showToast(
        `വവ്വാലിനെ വെട്ടിച്ചു! (${this.bikeBatDodges}/${BIKE_BAT_WAVES.length})`,
        2.2
      );
    } else if (bat.outcome === 'hit' && bat.resolvedWaveId !== null) {
      this.bikeResolvedBats.push(bat.resolvedWaveId);
      this.triggerBikeFlipCrash();
      return;
    }

    // 3) Cinematic over-the-shoulder chase camera + speed & near-miss intensity camera shake
    const camDist = boostActive ? 3.24 : 3.02;
    const desiredCamX = pt.x - tan.x * camDist;
    const desiredCamY = gy + 1.84 + Math.sin(this.elapsedTotal * 26) * 0.011;
    const desiredCamZ = pt.z - tan.z * camDist;

    if (!this.bikeCameraInitialized) {
      this.bikeCameraPos.set(desiredCamX, desiredCamY, desiredCamZ);
      this.bikeCameraInitialized = true;
    } else {
      this.bikeCameraPos.x = THREE.MathUtils.damp(this.bikeCameraPos.x, desiredCamX, 10, dt);
      this.bikeCameraPos.y = THREE.MathUtils.damp(this.bikeCameraPos.y, desiredCamY, 10, dt);
      this.bikeCameraPos.z = THREE.MathUtils.damp(this.bikeCameraPos.z, desiredCamZ, 10, dt);
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.bikeNearMissBurst = Math.max(0, this.bikeNearMissBurst - dt * 2.15);

    const shakeFx = computeBikeCameraShake({
      speed: this.bikeRideSpeed,
      maxSpeed: 38.5,
      boostActive,
      elapsed: this.elapsedTotal,
      trauma: this.trauma,
      nearMissBurst: this.bikeNearMissBurst,
      nearMissSide: this.bikeNearMissSide,
      stumbleTimer: this.bikeStumbleTimer,
    });
    this.bikeShakeIntensity = shakeFx.intensity;
    document.body.dataset.bikeShake = shakeFx.intensity.toFixed(2);

    // Apply lateral/vertical camera shake in road-right / world-up frame so it feels authentic around bends
    const roadRightX = -tan.z;
    const roadRightZ = tan.x;
    this.camera.position.set(
      this.bikeCameraPos.x + roadRightX * shakeFx.offsetX,
      this.bikeCameraPos.y + shakeFx.offsetY,
      this.bikeCameraPos.z + roadRightZ * shakeFx.offsetX
    );
    this.camera.lookAt(ahead.x, ahead.y + 1.12, ahead.z);
    this.camera.rotation.x += shakeFx.pitchRad;
    this.camera.rotation.z -= this.bikeLeanAngle * 0.36 - shakeFx.rollRad;

    const baseFov = boostActive
      ? 79
      : THREE.MathUtils.clamp(68 + (this.bikeRideSpeed / 38.5) * 8, 68, 77);
    const targetFov = Math.min(88, baseFov + shakeFx.fovPunch);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.2, dt);
      this.camera.updateProjectionMatrix();
    }

    // Prioritize dodge cue & HUD threat kind for whichever hazard is closer ahead
    if (bat.dodgeHint && ambush.dodgeHint) {
      if (bat.distanceAhead <= ambush.distanceAhead) {
        this.bikeThreatKind = 'bat';
        this.bikeDodgeHint = bat.dodgeHint;
      } else {
        this.bikeThreatKind = 'sumathi';
        this.bikeDodgeHint = ambush.dodgeHint;
      }
    } else if (bat.dodgeHint) {
      this.bikeThreatKind = 'bat';
      this.bikeDodgeHint = bat.dodgeHint;
    } else if (ambush.dodgeHint) {
      this.bikeThreatKind = 'sumathi';
      this.bikeDodgeHint = ambush.dodgeHint;
    } else {
      this.bikeThreatKind = null;
      this.bikeDodgeHint = null;
    }

    this.dangerLevel = Math.max(ambush.dangerLevel, bat.dangerLevel);
    this.fear = THREE.MathUtils.damp(
      this.fear,
      12 + this.dangerLevel * 58,
      1.8,
      dt
    );
    this.updatePostProcessingUniforms();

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
      sumathiMoving: this.world.sumathiGroup.visible,
      sumathiDist: this.world.sumathiGroup.visible
        ? this.sumathiPos.distanceTo(this.world.bikeGroup.position)
        : 99,
      dawnProgress: 0,
    });

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot();
    }

    if (this.bikeRideMeter >= TOTAL_ROAD_METERS - 8) {
      this.triggerVictory('bike');
    }
  }

  private updateBikeCrash(dt: number): void {
    this.bikeCrashTimer -= dt;
    this.trauma = Math.max(0.35, this.bikeCrashTimer / 1.35);

    // Bike skids forward & violently flips onto its side on the wet road
    this.bikeCrashSlideSpeed = THREE.MathUtils.damp(
      this.bikeCrashSlideSpeed,
      0,
      2.6,
      dt
    );
    this.bikeRideMeter = Math.min(
      TOTAL_ROAD_METERS - 12,
      this.bikeRideMeter + this.bikeCrashSlideSpeed * dt
    );
    this.bikeLateral = THREE.MathUtils.clamp(
      this.bikeLateral + this.bikeCrashRollDir * this.bikeCrashSlideSpeed * 0.14 * dt,
      -3.4,
      3.4
    );

    const pt = roadToWorld(this.bikeRideMeter, this.bikeLateral);
    const gy = getGroundHeight(pt.x, pt.z);
    const tan = getRoadTangent(this.bikeRideMeter);

    // Roll onto side (~98 deg) with spinout yaw & bounce pitch
    this.bikeCrashRoll = THREE.MathUtils.damp(
      this.bikeCrashRoll,
      this.bikeCrashRollDir * 1.72,
      6.5,
      dt
    );
    this.bikeCrashPitch = THREE.MathUtils.damp(
      this.bikeCrashPitch,
      -0.18 + Math.sin(this.elapsedTotal * 18) * 0.06 * this.trauma,
      5.5,
      dt
    );
    this.bikeCrashYaw += this.bikeCrashRollDir * 2.2 * dt * this.trauma;

    this.world.bikeGroup.position.set(pt.x, gy + 0.12 * this.trauma, pt.z);
    this.world.bikeGroup.rotation.set(0, this.bikeCrashYaw, 0);
    this.world.bikeLeanGroup.rotation.set(
      this.bikeCrashPitch,
      0,
      this.bikeCrashRoll
    );

    // Rider jolts with the bike tumble & coat tails whip wildly during crash
    const rider = this.world.bikeRider;
    rider.root.visible = true;
    rider.torsoPivot.rotation.x = THREE.MathUtils.damp(
      rider.torsoPivot.rotation.x,
      0.66,
      6.5,
      dt
    );
    rider.torsoPivot.rotation.z = THREE.MathUtils.damp(
      rider.torsoPivot.rotation.z,
      this.bikeCrashRollDir * 0.42,
      6.5,
      dt
    );
    rider.headPivot.rotation.y = THREE.MathUtils.damp(
      rider.headPivot.rotation.y,
      -this.bikeCrashRollDir * 0.45,
      6.0,
      dt
    );
    rider.coatTailCenter.rotation.x = 0.88 + Math.sin(this.elapsedTotal * 32) * 0.35;
    rider.coatTailLeft.rotation.x = 0.78 + Math.cos(this.elapsedTotal * 29) * 0.32;
    rider.coatTailRight.rotation.x = 0.78 + Math.sin(this.elapsedTotal * 31) * 0.32;

    // Headlight & taillight sputter erratically across the wet tar
    const flicker = Math.random() > 0.35 ? 1 : 0.15;
    this.world.bikeHeadlightSpot.intensity = 65 * flicker;
    this.world.bikeHeadlightLight.intensity = 12 * flicker;
    (this.world.bikeHeadlightCone.material as THREE.MeshBasicMaterial).opacity =
      0.24 * flicker;
    rider.tailLightGlow.intensity = 5.5 * flicker;

    // Scatter bat flock upward into the dark canopy flapping wildly
    if (this.world.batFlockGroup.visible) {
      this.world.batFlockGroup.position.y += 4.2 * dt;
      this.world.batFlockGroup.position.x -= this.bikeCrashRollDir * 2.5 * dt;
      const t = this.elapsedTotal;
      for (let i = 0; i < this.world.batWingPivots.length; i++) {
        const p = this.world.batWingPivots[i];
        const flap = Math.sin(t * 28 + p.phaseOffset) * 0.85;
        p.left.rotation.z = flap;
        p.right.rotation.z = -flap;
      }
    }

    // Dramatic low-angle tumbling crash camera watching the flipped motorcycle
    const desiredCamX = pt.x - tan.x * 3.8 + this.bikeCrashRollDir * 1.1;
    const desiredCamY = gy + 0.82 + 0.35 * this.trauma;
    const desiredCamZ = pt.z - tan.z * 3.8;
    this.bikeCameraPos.x = THREE.MathUtils.damp(this.bikeCameraPos.x, desiredCamX, 5.5, dt);
    this.bikeCameraPos.y = THREE.MathUtils.damp(this.bikeCameraPos.y, desiredCamY, 5.5, dt);
    this.bikeCameraPos.z = THREE.MathUtils.damp(this.bikeCameraPos.z, desiredCamZ, 5.5, dt);

    const s = this.trauma * 0.18;
    this.camera.position.set(
      this.bikeCameraPos.x + (Math.random() - 0.5) * s,
      this.bikeCameraPos.y + (Math.random() - 0.5) * s,
      this.bikeCameraPos.z
    );
    this.camera.lookAt(pt.x, gy + 0.45, pt.z);
    this.camera.rotation.z += this.bikeCrashRoll * 0.28 + (Math.random() - 0.5) * s;

    this.updatePostProcessingUniforms();
    this.updatePooledStreetlights(this.world.bikeGroup.position);

    if (this.bikeCrashTimer <= 0) {
      this.phase = 'gameover';
      this.stats.deathReason = 'bat_crash';
      this.stats.wasRidingBike = true;
      this.stats.bikeDodges = this.bikeDodges;
      this.stats.bikeBatDodges = this.bikeBatDodges;
      this.stats.currentDistanceMeters = Math.round(this.playerMeter);
      this.world.batFlockGroup.visible = false;
      this.exitPointerLockSafe();
      this.audio.pauseLoops();
      this.audio.playGameOverVoice();
      this.syncBodyState();
      this.pushHudSnapshot();
    }
  }

  private updateDawnCinematic(dt: number): void {
    this.dawnProgress = Math.min(1, this.dawnProgress + dt * 0.22);

    // Smoothly clear the heavy midnight fog and wash the Kerala forest in warm golden sunrise
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = THREE.MathUtils.lerp(
      NIGHT_FOG_DENSITY_BASE,
      0.007,
      this.dawnProgress
    );
    fog.color.copy(_nightFog).lerp(_dawnFog, this.dawnProgress);
    (this.scene.background as THREE.Color)
      .copy(_nightBg)
      .lerp(_dawnBg, this.dawnProgress);

    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      NIGHT_ENV_INTENSITY,
      0.42,
      this.dawnProgress
    );
    this.moonLight.color.copy(_nightMoon).lerp(_dawnSun, this.dawnProgress);
    this.moonLight.intensity = THREE.MathUtils.lerp(
      NIGHT_MOON_INTENSITY,
      2.2,
      this.dawnProgress
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      NIGHT_HEMI_INTENSITY,
      1.15,
      this.dawnProgress
    );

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

    this.audio.updateAmbientAndHorror({
      dt,
      elapsed: this.elapsedTotal,
      dangerLevel: 0,
      fear: 0,
      sumathiActive: false,
      sumathiPos: this.sumathiPos,
      sumathiMoving: false,
      sumathiDist: 100,
      dawnProgress: this.dawnProgress,
    });

    if (this.dawnProgress >= 1) {
      this.triggerVictory('secret');
    }
  }

  private updateEnvironmentFX(dt: number): void {
    const t = this.elapsedTotal;

    // 0m Stalled Bike Headlight intermittent eerie flicker (steady bright beam while riding)
    if (this.phase !== 'riding_bike' && this.phase !== 'bike_crash') {
      const bikeFlicker =
        Math.sin(t * 11.4) * Math.sin(t * 3.1) > 0.72
          ? 0.22
          : 0.92 + Math.sin(t * 4.2) * 0.08;
      this.world.bikeHeadlightLight.intensity = 12.0 * bikeFlicker;
      this.world.bikeHeadlightSpot.intensity = 46.0 * bikeFlicker;
      (this.world.bikeHeadlightCone.material as THREE.MeshBasicMaterial).opacity =
        0.24 * bikeFlicker;
    }

    // Dynamic thick horror fog density (thickens around 650m Kavu bend + when Sumathi is nearby)
    if (this.phase !== 'cinematic_dawn') {
      const kavuProximity = Math.max(0, 1 - Math.abs(this.playerMeter - 650) / 140);
      const weather = computeMonsoonWeatherParams({
        sumathiWorldDist: this.getActiveSumathiDistance(),
        sumathiMode: this.sumathiMode,
        dangerLevel: this.dangerLevel,
        bikeThreatKind: this.bikeThreatKind,
        isDawnCinematic: false,
      });
      const targetDensity =
        NIGHT_FOG_DENSITY_BASE + kavuProximity * 0.016 + weather.fogDensityBoost;
      (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp(
        (this.scene.fog as THREE.FogExp2).density,
        targetDensity,
        1.8,
        dt
      );
    }

    // Eerie flickering dim warm headlight / broken hazard glow on the abandoned roadside car
    if (this.abandonedCarLight && this.abandonedCarBulbMat && this.abandonedCarHaloMat) {
      const nightFactor = Math.max(0, 1 - this.dawnProgress * 1.15);
      // Slow erratic dying-battery hazard pulse + short electrical sputters
      const hazardCycle = Math.sin(t * 2.4) > -0.25 ? 1.0 : 0.22;
      const sputter =
        Math.sin(t * 17.3) * Math.cos(t * 7.1) > 0.62
          ? 0.14
          : 0.78 + Math.sin(t * 5.3) * 0.18;
      const glow = hazardCycle * sputter * nightFactor;
      this.abandonedCarLight.intensity = 4.2 * glow;
      this.abandonedCarBulbMat.opacity = Math.max(0.08 * nightFactor, 0.94 * glow);
      this.abandonedCarHaloMat.opacity = 0.78 * glow;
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

    // Animate falling midnight rain droplets via single THREE.Points buffer (zero GC)
    const rPos = this.world.rainPositions;
    const rVel = this.world.rainVelocities;
    const rCount =
      this.graphicsQuality === 'low'
        ? Math.min(110, rVel.length)
        : rVel.length;
    for (let i = 0; i < rCount; i++) {
      const i3 = i * 3;
      const fall = rVel[i] * dt;
      let x = rPos[i3] - 0.6 * dt;
      let y = rPos[i3 + 1] - fall;
      let z = rPos[i3 + 2] - 0.45 * dt;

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

      rPos[i3] = x;
      rPos[i3 + 1] = y;
      rPos[i3 + 2] = z;
    }
    this.world.rainPoints.geometry.attributes.position.needsUpdate = true;
    (this.world.rainPoints.material as THREE.PointsMaterial).opacity = Math.max(
      0,
      0.34 * (1 - this.dawnProgress)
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
    window.removeEventListener('orientationchange', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLost
    );

    this.exitPointerLockSafe();
    this.sumathiMixer?.stopAllAction();
    this.illusionMixer?.stopAllAction();
    for (const root of this.sumathiModelRoots) {
      this.sumathiMixer?.uncacheRoot(root);
      this.illusionMixer?.uncacheRoot(root);
      this.disposeObjectHierarchy(root);
    }
    this.sumathiModelRoots = [];
    this.sumathiMixer = null;
    this.illusionMixer = null;
    this.bikeMixer?.stopAllAction();
    if (this.bikeModelRoot) {
      this.bikeMixer?.uncacheRoot(this.bikeModelRoot);
      this.disposeObjectHierarchy(this.bikeModelRoot);
      this.bikeModelRoot = null;
    }
    this.bikeWheelNodes = [];
    this.bikeMixer = null;
    if (this.abandonedCarModelRoot) {
      this.disposeObjectHierarchy(this.abandonedCarModelRoot);
      this.abandonedCarModelRoot = null;
    }
    for (const g of this.abandonedCarDisposables.geometries) g.dispose();
    for (const m of this.abandonedCarDisposables.materials) m.dispose();
    for (const tex of this.abandonedCarDisposables.textures) tex.dispose();
    this.abandonedCarDisposables = { geometries: [], materials: [], textures: [] };
    this.abandonedCarGroup = null;
    this.abandonedCarLight = null;
    this.abandonedCarBulbMat = null;
    this.abandonedCarHaloMat = null;
    this.abandonedCarCollider = null;
    if (this.corpseCartModelRoot) {
      this.disposeObjectHierarchy(this.corpseCartModelRoot);
      this.corpseCartModelRoot = null;
    }
    this.corpseCartGroup = null;
    this.corpseCartCollider = null;
    if (this.gunViewModelRoot) {
      this.disposeObjectHierarchy(this.gunViewModelRoot);
      this.gunViewModelRoot = null;
    }
    if (this.gunPickupModelRoot) {
      this.disposeObjectHierarchy(this.gunPickupModelRoot);
      this.gunPickupModelRoot = null;
    }
    for (const g of this.gunCombatDisposables.geometries) g.dispose();
    for (const m of this.gunCombatDisposables.materials) m.dispose();
    for (const tex of this.gunCombatDisposables.textures) tex.dispose();
    this.gunCombatDisposables = { geometries: [], materials: [], textures: [] };
    this.gunPickupGroup = null;
    this.gunViewGroup = null;
    this.gunMuzzleLight = null;
    this.gunMuzzleSprite = null;
    this.gunMuzzleSpriteMat = null;
    this.sumathiHitboxes = [];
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
