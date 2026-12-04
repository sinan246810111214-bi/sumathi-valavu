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
  computeMonsoonWeatherParams,
  computeVehicleGroundingTransform,
  countClues,
  evaluateBikeAmbushEncounter,
  evaluateBikeBatEncounter,
  evaluateIllusionTrap,
  evaluateLandmarkJournalTriggers,
  evaluateSumathiBehavior,
  getObjectiveHint,
  isStandardEscapeReached,
  ITEM_CATALOG,
  JOURNAL_CATALOG,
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
  private previewBikeStartMeter: number | null = null;
  private previewInitialFear: number | null = null;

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
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      ((typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches) ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
        Math.min(window.innerWidth, window.innerHeight) < 768);
    this.audio = new SumathiAudioEngine();
    const queryParams =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;
    this.previewSumathiMode = queryParams?.get('previewSumathi') === '1';
    this.previewBikeRideMode = queryParams?.get('previewBikeRide') === '1';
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

    // Renderer setup following Three.js, Mobile GPU & Software-WebGL guidelines
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const maxDpr = this.isSoftwareGl ? 1 : this.isMobileDevice ? 1.35 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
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

    // Player Hand-Held Flashlight (Focused beam piercing thick midnight fog)
    this.flashlight = new THREE.SpotLight(
      0xfff1d6,
      FLASHLIGHT_MAX_INTENSITY,
      54,
      Math.PI / 4.6,
      0.48,
      1.1
    );
    this.flashlight.castShadow = !this.isSoftwareGl;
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

    // Procedural Textures & World
    this.textures = createProceduralTextures(
      this.isMobileDevice
        ? Math.min(4, this.renderer.capabilities.getMaxAnisotropy())
        : this.renderer.capabilities.getMaxAnisotropy()
    );
    this.world = buildSumathiWorld(this.scene, this.textures);
    this.loadSumathiFbxModel();
    this.loadBikeGlbModel();

    // Post-processing (GPU only; half-res bloom on mobile for smooth 60 FPS)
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
        const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
        let meshCount = 0;

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshCount++;
          mesh.castShadow = !this.isSoftwareGl;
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
            if (pbr.map) {
              pbr.map.colorSpace = THREE.SRGBColorSpace;
              pbr.map.anisotropy = maxAniso;
              pbr.map.needsUpdate = true;
            }
            if (pbr.emissiveMap) {
              pbr.emissiveMap.colorSpace = THREE.SRGBColorSpace;
              pbr.emissiveMap.anisotropy = maxAniso;
              pbr.emissiveMap.needsUpdate = true;
            }
            if (pbr.normalMap) pbr.normalMap.anisotropy = maxAniso;
            if (pbr.roughnessMap) pbr.roughnessMap.anisotropy = maxAniso;
            if (pbr.metalnessMap) pbr.metalnessMap.anisotropy = maxAniso;
            if (pbr.aoMap) pbr.aoMap.anisotropy = maxAniso;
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
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = !this.isSoftwareGl;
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

        if (litMat.map) {
          litMat.map.colorSpace = THREE.SRGBColorSpace;
          litMat.map.anisotropy = maxAniso;
          litMat.map.needsUpdate = true;
        }
        if (litMat.normalMap) litMat.normalMap.anisotropy = maxAniso;
        if (litMat.bumpMap) litMat.bumpMap.anisotropy = maxAniso;

        // Moderate glossy plastic FBX specular so skin & cloth look eerie and realistic under a flashlight
        if (typeof litMat.shininess === 'number') {
          litMat.shininess = Math.min(litMat.shininess, 18);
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

    // Spawn player at 0m facing straight down the open wet road with stalled bike framed front-right
    const startPt = roadToWorld(0.4, -0.55);
    const startTan = getRoadTangent(4);
    this.playerPos.set(startPt.x, startPt.y, startPt.z);
    this.playerMeter = 0;
    this.yaw = Math.atan2(-startTan.x, -startTan.z);
    this.pitch = -0.02;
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
    this.isCrouching = false;
    this.isHiding = false;
    this.isSprinting = false;
    this.activeHideSpot = null;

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
    if (this.previewSumathiMode && targetPhase === 'playing') {
      // Verification preview placement: 6.5m straight ahead on the road under flashlight beam
      this.sumathiMode = 'stalk';
      this.sumathiModeTimer = 0;
      this.sumathiMeter = 7.0;
      const previewPt = roadToWorld(7.0, -0.35);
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

    const maxDpr = this.isSoftwareGl ? 1 : this.isMobileDevice ? 1.35 : 2;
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
      if (item.kind !== 'battery' && item.kind !== 'item') continue;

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
      (target.kind === 'battery' || target.kind === 'item') &&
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
    }
  }

  private updateSumathiAI(dt: number): void {
    // In preview verification mode, keep Sumathi standing/walking in place facing the player
    if (this.previewSumathiMode) {
      const gy = getGroundHeight(this.sumathiPos.x, this.sumathiPos.z);
      this.sumathiPos.y = gy;
      this.world.sumathiGroup.position.set(this.sumathiPos.x, gy, this.sumathiPos.z);
      this.world.sumathiGroup.lookAt(this.playerPos.x, gy, this.playerPos.z);
      this.world.sumathiGroup.visible = true;
      const previewDist = this.sumathiPos.distanceTo(this.playerPos);
      this.dangerLevel = Math.max(0.35, Math.min(0.85, 1 - previewDist / 24));
      return;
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

    // Subtle complementary arm sway on the handheld 3D flashlight prop
    this.flashlightMesh.position.set(
      0.32 + bob.torchOffsetX,
      -0.28 + bob.torchOffsetY,
      -0.46
    );
    this.flashlightMesh.rotation.set(0.05 + bob.pitchRad * 1.4, -0.14, bob.torchRoll);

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
