import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  CharacterRig,
  createCharacterRig,
  createDroneMesh,
  createFpsWeaponViewmodel,
  createLobbyPodium,
  createTransportPlaneMesh,
} from './characterBuilder';
import {
  applyMatchOutcome,
  BotDifficultyProfile,
  computeBotDifficultyForLevel,
  computeGearDamageFactor,
  KNOCKDOWN_DURATION_SEC,
  MATCH_DURATION_SEC,
  REVIVE_DURATION_SEC,
  TOTAL_MATCH_PLAYERS,
  ZONE_WAIT_SEC,
} from './rules';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  CameraMode,
  DamageNumberItem,
  EMOTE_OPTIONS,
  EmoteId,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  IndoorLootKind,
  KillFeedItem,
  LightingMode,
  MapZoneLabel,
  MatchSummary,
  ParachuteStage,
  PlayerProfile,
  RadarBlip,
  RadarBox,
  SKIN_OPTIONS,
  SkinOption,
  SquadCalloutBanner,
  SquadHudMember,
  SquadMember,
  TACTICAL_CALLOUTS,
  TacticalCalloutId,
  WeaponId,
  getEffectiveWeaponStats,
  getGunSkinById,
} from './types';
import { BuiltWorld, buildBattlegroundWorld } from './worldBuilder';

const BOT_NAMES = [
  'Kestrel-04', 'ViperX', 'IronMask', 'GhostLine', 'Raptor99', 'BlazeOps', 'NovaStrike', 'CobraJet',
  'Arjun_OP', 'KaranFF', 'Vikram_99', 'DesiSniper', 'ShivaYT', 'RohanPro', 'AaravX', 'Kabir_07',
  'RudraFF', 'SuryaOP', 'DevStrike', 'YashGaming', 'Veer_IND', 'NikhilX', 'AdityaFF', 'KartikPro',
  'Zenith_7', 'DriftWolf', 'ApexPulse', 'TitanByte', 'CrimsonFox', 'EchoHawk', 'StormKira', 'Bheem_OP',
  'AgniShot', 'Indra_99', 'KaliViper', 'GarudaX', 'SagarFF', 'PranavOP', 'Manish_77', 'TarunX',
  'AkashPro', 'SiddhuFF', 'Varun_01', 'MayankOP', 'Harsh_IND', 'DeepakX', 'Vishal99', 'AnkitFF',
  'ShadowIND', 'AlphaRaj', 'PahadiOP', 'HimalayaX', 'GangaBoy', 'GhatOP', 'KashiFF', 'ShaktiX',
  'Thunder7', 'NightOwl', 'Phantom9', 'FrostBit', 'EmberFox', 'ZeroPing', 'LaserEye', 'HawkEye',
  'IronClad', 'RedComet', 'BlueBolt', 'ValleyKing', 'PineWolf',
];

const ZONE_PHASES = [
  { wait: ZONE_WAIT_SEC, shrink: 44, targetRadius: 185, dps: 2.5 },
  { wait: ZONE_WAIT_SEC, shrink: 38, targetRadius: 112, dps: 5 },
  { wait: 90, shrink: 32, targetRadius: 52, dps: 9 },
  { wait: 75, shrink: 26, targetRadius: 12, dps: 15 },
];

interface BotEntity {
  id: number;
  uid?: string;
  name: string;
  rig: CharacterRig;
  pos: THREE.Vector3;
  velY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isAlly: boolean;
  knocked: boolean;
  bleedoutTimer: number;
  weapon: WeaponId;
  gunSkinId?: string;
  fireCooldown: number;
  recoil: number;
  flashTimer: number;
  targetPos: THREE.Vector3;
  decisionTimer: number;
  strafeDir: number;
  coverTimer: number;
  lastSeenPlayerTime: number;
  radarRevealTimer: number;
  moveSpeed: number;
  airState: 'plane' | 'freefall' | 'gliding' | 'ground';
  jumpAtProgress: number;
  dropTarget: THREE.Vector3;
  isElite?: boolean;
  aiScanTimer: number;
  cachedTargetIdx: number; // -1 none, -2 player, >=0 bots[idx]
}

interface LootEntity {
  id: number;
  kind: IndoorLootKind;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  baseY: number;
  value: number;
  phase: number;
}

interface TracerEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  scaleGrow: number;
}

interface MissileEntity {
  mesh: THREE.Mesh;
  target: THREE.Vector3;
  speed: number;
}

interface ShockwaveEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareFromContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class WebGLUnavailableError extends Error {
  constructor() {
    super('WebGL context could not be acquired in this browser tab.');
    this.name = 'WebGLUnavailableError';
  }
}

function createSafeWebGLRenderer(): THREE.WebGLRenderer {
  const canvas = document.createElement('canvas');
  const attrsList: WebGLContextAttributes[] = [
    { antialias: true, powerPreference: 'default', alpha: false, depth: true, stencil: false, failIfMajorPerformanceCaveat: false },
    { antialias: false, powerPreference: 'default', alpha: false, depth: true, stencil: false, failIfMajorPerformanceCaveat: false },
  ];

  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  for (const attrs of attrsList) {
    gl = (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null);
    if (gl && !gl.isContextLost()) break;
    gl = (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null);
    if (gl && !gl.isContextLost()) break;
    gl = null;
  }

  if (!gl) {
    throw new WebGLUnavailableError();
  }

  return new THREE.WebGLRenderer({
    canvas,
    context: gl,
    antialias: Boolean(gl.getContextAttributes()?.antialias),
    powerPreference: 'default',
  });
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onContextLost: () => void;
  onContextRestored?: () => void;
}

export class PrbGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private profile: PlayerProfile;
  public readonly sound: SoundEngine;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;
  private textures: ProceduralTextures;
  private world: BuiltWorld;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private lightingMode: LightingMode = 'sunset';
  private skyDome!: THREE.Mesh;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private skySunsetTex!: THREE.CanvasTexture;
  private skyDayTex!: THREE.CanvasTexture;

  private playerRig: CharacterRig;
  private lobbyPodium: { group: THREE.Group; ringOuter: THREE.Mesh; ringInner: THREE.Mesh; holoArc: THREE.Mesh };
  private fpsView: {
    group: THREE.Group;
    ar: THREE.Group;
    sniper: THREE.Group;
    shotgun: THREE.Group;
    flash: THREE.Mesh;
    setGunSkin: (weapon: WeaponId, skin: ReturnType<typeof getGunSkinById>) => void;
  };
  private lobbySquadMembers: SquadMember[] = [];
  private lobbySquadRigs: CharacterRig[] = [];

  private phase: GamePhase = 'login';
  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private activeEmote: EmoteId | null = null;
  private emoteTimer = 0;
  private emoteElapsed = 0;
  private lobbyWeaponPreview: WeaponId = 'ar';
  private lobbyDragActive = false;
  private lobbyDragLastX = 0;
  private lobbyCharYaw = Math.PI + 0.28;
  private lobbyAutoSpin = true;
  private lobbyFocusMode: 'center' | 'right-stage' | 'left-stage' = 'right-stage';
  private rotatedLandscape = false;

  // Dynamic gameplay collections & reusable low-RAM rig pool
  private bots: BotEntity[] = [];
  private botRigPool: CharacterRig[] = [];
  private matchStarting = false;
  private botDifficulty: BotDifficultyProfile = computeBotDifficultyForLevel(1);
  private readonly isLowEndDevice: boolean;
  private tickCount = 0;
  private loots: LootEntity[] = [];
  private tracers: TracerEntity[] = [];
  private particles: ParticleEntity[] = [];
  private missiles: MissileEntity[] = [];
  private shockwaves: ShockwaveEntity[] = [];
  private nextLootId = 1;
  private nextKillId = 1;

  // Player state
  private playerPos = new THREE.Vector3(0, 0, 0);
  private playerVelY = 0;
  private playerYaw = 0;
  private playerPitch = 0.08;
  private isGrounded = true;
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerArmor = 25;
  private playerMaxArmor = 100;
  private helmetLevel = 0;
  private vestLevel = 0;
  private activeWeapon: WeaponId = 'ar';
  private cameraMode: CameraMode = 'tps';
  private scoped = false;
  private sprinting = false;
  private crouching = false;
  private inPlane = false;
  private planeProgress = 0;
  private planeStart = new THREE.Vector3(-240, 88, -220);
  private planeEnd = new THREE.Vector3(240, 88, 220);
  private plane!: { group: THREE.Group; props: THREE.Object3D[] };
  private graphicsQuality: GraphicsQuality = 'hd';
  private generalSens = 1.0;
  private adsSens = 0.85;
  private parachuting = false;
  private parachuteStage: ParachuteStage = 'none';
  private fastDropHeld = false;
  private knockedDown = false;
  private bleedoutTimer = 0;
  private reviveTargetId: number | null = null;
  private reviveHeld = false;
  private reviveProgress = 0;
  private allyRallyTimer = 0;
  private fireHeld = false;
  private fireCooldown = 0;
  private playerRecoil = 0;
  private playerFlashTimer = 0;
  private cameraShake = 0;

  private ammoInMag: Record<WeaponId, number> = { ar: 30, sniper: 5, shotgun: 6 };
  private reserveAmmo: Record<WeaponId, number> = { ar: 150, sniper: 25, shotgun: 36 };
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.4;

  // Match stats
  private matchTime = 0;
  private kills = 0;
  private damageDealt = 0;
  private coinsEarned = 0;
  private aliveCount = TOTAL_MATCH_PLAYERS;
  private killFeed: KillFeedItem[] = [];
  private squadCallout: SquadCalloutBanner | null = null;
  private squadCalloutTimer = 0;
  private nextCalloutId = 1;

  // Visual feedback timers
  private hitMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageIndicatorAngle: number | null = null;
  private damageIndicatorTimer = 0;
  private pickupToast: string | null = null;
  private pickupToastTimer = 0;
  private damagePopups: Array<{
    id: number;
    text: string;
    worldPos: THREE.Vector3;
    isHeadshot: boolean;
    isKill: boolean;
    life: number;
    maxLife: number;
  }> = [];
  private nextDamageId = 1;
  private casings: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
    life: number;
  }> = [];
  private casingGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.085, 6);
  private casingMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.92,
    roughness: 0.22,
  });

  // Superpowers state
  private dashCooldown = 0;
  private readonly dashMaxCooldown = 6;
  private dashActive = 0;

  private shieldCooldown = 0;
  private readonly shieldMaxCooldown = 14;
  private shieldActive = 0;

  private droneCooldown = 0;
  private readonly droneMaxCooldown = 22;
  private droneActive = 0;
  private droneMesh: THREE.Group;
  private droneTarget = new THREE.Vector3();
  private droneMissilesLeft = 0;
  private droneFireTimer = 0;

  // Shrinking Energy Safe Zone
  private zonePhase = 0;
  private zoneTimer = ZONE_PHASES[0].wait;
  private zoneShrinking = false;
  private zoneCenter = new THREE.Vector2(0, 0);
  private zoneRadius = 268;
  private zoneStartRadius = 268;
  private nextZoneCenter = new THREE.Vector2(0, 0);
  private nextZoneRadius = ZONE_PHASES[0].targetRadius;
  private zoneDamageAccum = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private moveInput = { x: 0, y: 0 };
  private pointerLocked = false;
  private lobbyAngle = 0.55;
  private currentSpeed = 0;
  private sharedTracerGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 5);
  private sharedParticleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  private sharedShockGeo = new THREE.RingGeometry(0.75, 1, 28);

  constructor(container: HTMLElement, profile: PlayerProfile, callbacks: EngineCallbacks) {
    this.container = container;
    this.profile = profile;
    this.callbacks = callbacks;
    this.cameraMode = profile.cameraMode;
    this.sound = new SoundEngine(profile.muted);
    // Rotate tracer cylinder to point along +Z
    this.sharedTracerGeo.rotateX(Math.PI / 2);
    this.sharedShockGeo.rotateX(-Math.PI / 2);

    // Create the real renderer directly (never call loseContext() on a probe canvas!)
    this.renderer = createSafeWebGLRenderer();
    this.isSoftwareGl = detectSoftwareFromContext(this.renderer.getContext());
    this.isLowEndDevice = (() => {
      try {
        const nav = navigator as Navigator & { deviceMemory?: number };
        const mem = nav.deviceMemory ?? 8;
        const cores = nav.hardwareConcurrency ?? 8;
        const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
        return mem <= 4 || cores <= 4 || (coarse && window.innerWidth <= 920);
      } catch {
        return false;
      }
    })();

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Cap pixel ratio tightly on low-RAM / budget phones to prevent GPU memory exhaustion & hangs
    const dprCap = this.isLowEndDevice ? 1.25 : 1.5;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isLowEndDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    // WebGL context loss & restoration guards
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Scene & Atmosphere (crisp daylight tactical coast)
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x9ec5df);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xbad2e2, 0.0052);

    // Mandatory RoomEnvironment IBL reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera (far plane increased to 980 so distant Himalayan snow peaks never clip across 560x560m map!)
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.12, 980);
    this.scene.add(this.camera);

    // 3-Point Outdoor Lighting Rig (Warm Sun + Cool Sky Hemisphere + Rim Light)
    this.hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x6b6048, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    this.sunLight.position.set(55, 95, 48);
    this.sunLight.castShadow = !this.isSoftwareGl && !this.isLowEndDevice;
    const shadowSize = this.isLowEndDevice ? 512 : 1024;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 68;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    this.rimLight.position.set(-48, 36, -55);
    this.scene.add(this.rimLight);

    // Procedural gradient Sky Dome (large radius wraps snow-capped Himalayas)
    this.skySunsetTex = this.buildSkyTexture('sunset');
    this.skyDayTex = this.buildSkyTexture('day');
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: this.skySunsetTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(840, 32, 20), this.skyDomeMat);
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    this.applyLightingMode(profile.lightingMode ?? 'sunset');

    // Procedural Textures & Indian Battleground World (compact sizes on low-RAM phones)
    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isLowEndDevice,
    );
    this.world = buildBattlegroundWorld(this.textures);
    this.scene.add(this.world.group);

    // Player Character Rig (passes full textures for cloth folds + skin micro-grain!)
    const skin = this.findSkin(profile.skinId);
    this.playerRig = createCharacterRig(skin, this.textures, { isPlayer: true });
    this.playerRig.setGunSkin('ar', getGunSkinById(profile.equippedGunSkins.ar, 'ar'));
    this.playerRig.setGunSkin('sniper', getGunSkinById(profile.equippedGunSkins.sniper, 'sniper'));
    this.playerRig.setGunSkin('shotgun', getGunSkinById(profile.equippedGunSkins.shotgun, 'shotgun'));
    this.playerRig.setNeonHat(Boolean(profile.neonHatEquipped));
    this.scene.add(this.playerRig.root);

    this.lobbyPodium = createLobbyPodium();
    this.scene.add(this.lobbyPodium.group);

    // Transport Plane for Aeroplane Drop Intro
    this.plane = createTransportPlaneMesh();
    this.plane.group.visible = false;
    this.scene.add(this.plane.group);

    // Apply saved graphics / sensitivity / audio volume settings
    if (profile.settings) {
      this.graphicsQuality = profile.settings.graphics;
      this.generalSens = profile.settings.generalSens;
      this.adsSens = profile.settings.adsSens;
      this.sound.setVolume(profile.settings.sfxVolume);
      this.applyGraphicsQuality(profile.settings.graphics);
    }

    // FPS Weapon Viewmodel (attached to camera)
    this.fpsView = createFpsWeaponViewmodel();
    this.fpsView.setGunSkin('ar', getGunSkinById(profile.equippedGunSkins.ar, 'ar'));
    this.fpsView.setGunSkin('sniper', getGunSkinById(profile.equippedGunSkins.sniper, 'sniper'));
    this.fpsView.setGunSkin('shotgun', getGunSkinById(profile.equippedGunSkins.shotgun, 'shotgun'));
    this.fpsView.group.visible = false;
    this.camera.add(this.fpsView.group);

    // Air-Strike Drone
    this.droneMesh = createDroneMesh();
    this.droneMesh.visible = false;
    this.scene.add(this.droneMesh);

    // Spawn initial indoor world loot
    this.resetLoot();
    this.updateZoneVisuals();

    // Listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('pointerdown', this.handleLobbyPointerDown);
    window.addEventListener('pointermove', this.handleLobbyPointerMove);
    window.addEventListener('pointerup', this.handleLobbyPointerUp);

    document.body.dataset.state = 'title';

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock = new THREE.Clock();
    this.tick();
  }

  public getRadarBoxes(): RadarBox[] {
    return this.world.radarBoxes;
  }

  public getArenaRadius(): number {
    return this.world.arenaRadius;
  }

  public getZones(): MapZoneLabel[] {
    return this.world.zones;
  }

  public getZoneNameAt(x: number, z: number): string {
    let bestName = 'Mandir Chowk';
    let bestDist = Infinity;
    for (let i = 0; i < this.world.zones.length; i++) {
      const zn = this.world.zones[i];
      const d = Math.hypot(x - zn.x, z - zn.z);
      if (d < bestDist) {
        bestDist = d;
        bestName = zn.name;
      }
    }
    return bestName;
  }

  public updateProfile(next: PlayerProfile): void {
    this.profile = next;
    this.sound.setMuted(next.muted);
    this.playerRig.setSkin(this.findSkin(next.skinId));
    const arSkin = getGunSkinById(next.equippedGunSkins.ar, 'ar');
    const sniperSkin = getGunSkinById(next.equippedGunSkins.sniper, 'sniper');
    const shotgunSkin = getGunSkinById(next.equippedGunSkins.shotgun, 'shotgun');
    this.playerRig.setGunSkin('ar', arSkin);
    this.playerRig.setGunSkin('sniper', sniperSkin);
    this.playerRig.setGunSkin('shotgun', shotgunSkin);
    this.playerRig.setNeonHat(Boolean(next.neonHatEquipped));
    this.fpsView.setGunSkin('ar', arSkin);
    this.fpsView.setGunSkin('sniper', sniperSkin);
    this.fpsView.setGunSkin('shotgun', shotgunSkin);
    if (this.phase === 'lobby' || this.phase === 'login') {
      this.cameraMode = next.cameraMode;
    }
    const nextLight = next.lightingMode ?? 'sunset';
    if (nextLight !== this.lightingMode) {
      this.applyLightingMode(nextLight);
    }
    if (next.settings) {
      if (next.settings.graphics !== this.graphicsQuality) {
        this.applyGraphicsQuality(next.settings.graphics);
      }
      this.generalSens = next.settings.generalSens;
      this.adsSens = next.settings.adsSens;
      this.sound.setVolume(next.settings.sfxVolume);
    }
  }

  public applyGraphicsQuality(mode: GraphicsQuality): void {
    this.graphicsQuality = mode;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }
    const dprCap = this.isLowEndDevice ? 1.25 : 1.5;
    if (mode === 'smooth') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (mode === 'hd') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      const sz = this.isLowEndDevice ? 512 : 1024;
      this.sunLight.shadow.mapSize.set(sz, sz);
    } else {
      // Cap pixel ratio tightly even on Ultra so budget/low-RAM phones stay smooth at 60 FPS
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      const sz = this.isLowEndDevice ? 512 : 1024;
      this.sunLight.shadow.mapSize.set(sz, sz);
    }
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
  }

  public setSensitivity(general: number, ads: number): void {
    this.generalSens = Math.max(0.3, Math.min(2.5, general));
    this.adsSens = Math.max(0.3, Math.min(2.0, ads));
  }

  public setSfxVolume(vol: number): void {
    this.sound.setVolume(vol);
  }

  private buildSkyTexture(mode: LightingMode): THREE.CanvasTexture {
    const logicalW = 1024;
    const logicalH = 512;
    const canvas = document.createElement('canvas');
    canvas.width = this.isLowEndDevice ? 512 : logicalW;
    canvas.height = this.isLowEndDevice ? 256 : logicalH;
    const ctx = canvas.getContext('2d')!;
    if (this.isLowEndDevice) ctx.scale(0.5, 0.5);

    const grad = ctx.createLinearGradient(0, 0, 0, logicalH);
    if (mode === 'sunset') {
      grad.addColorStop(0.0, '#1e1b4b');   // deep twilight indigo zenith
      grad.addColorStop(0.24, '#4c1d4f');  // dusk plum
      grad.addColorStop(0.41, '#a64d56');  // warm rose band
      grad.addColorStop(0.50, '#df8a56');  // exact horizon glow matching fog (0xdf8a56)
      grad.addColorStop(0.58, '#c97852');  // lower horizon bounce
      grad.addColorStop(1.0, '#5e3731');   // nadir shadow
    } else {
      grad.addColorStop(0.0, '#1d5ea8');   // crisp zenith blue
      grad.addColorStop(0.26, '#4d98d6');  // clear mid sky
      grad.addColorStop(0.43, '#8ec2e6');  // airy lower sky
      grad.addColorStop(0.50, '#bad2e2');  // exact horizon haze matching fog (0xbad2e2)
      grad.addColorStop(0.62, '#9ec0d4');  // ocean mist reflection
      grad.addColorStop(1.0, '#6a8ea6');   // nadir
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, logicalW, logicalH);

    // Glowing sun disk + atmospheric halo
    const sunX = mode === 'sunset' ? 740 : 660;
    const sunY = mode === 'sunset' ? 236 : 148;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, mode === 'sunset' ? 160 : 120);
    if (mode === 'sunset') {
      halo.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
      halo.addColorStop(0.18, 'rgba(255, 198, 110, 0.65)');
      halo.addColorStop(0.55, 'rgba(245, 120, 68, 0.22)');
      halo.addColorStop(1, 'rgba(245, 120, 68, 0)');
    } else {
      halo.addColorStop(0, 'rgba(255, 255, 242, 0.95)');
      halo.addColorStop(0.22, 'rgba(255, 245, 210, 0.45)');
      halo.addColorStop(1, 'rgba(255, 245, 210, 0)');
    }
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, logicalW, logicalH);

    // Soft distant horizon cloud wisps (deterministic pseudo-random positions)
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const cx = ((i * 197 + 80) % 1024);
      const cy = 115 + ((i * 53) % 118);
      const rx = 44 + ((i * 29) % 72);
      const ry = 8 + ((i * 11) % 14);
      ctx.fillStyle =
        mode === 'sunset'
          ? `rgba(255, ${188 + (i % 4) * 12}, ${142 + (i % 3) * 18}, ${0.12 + (i % 3) * 0.05})`
          : `rgba(255, 255, 255, ${0.18 + (i % 3) * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public applyLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
    if (mode === 'sunset') {
      this.scene.background = new THREE.Color(0xdf8a56);
      this.scene.fog = new THREE.FogExp2(0xdf8a56, 0.0016);
      if (this.skyDomeMat) {
        this.skyDomeMat.map = this.skySunsetTex;
        this.skyDomeMat.needsUpdate = true;
      }
      this.hemiLight.color.setHex(0xffd2a6);
      this.hemiLight.groundColor.setHex(0x4a2f35);
      this.hemiLight.intensity = 1.04;
      this.sunLight.color.setHex(0xffb870);
      this.sunLight.intensity = 2.55;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.85;
    } else {
      this.scene.background = new THREE.Color(0xbad2e2);
      this.scene.fog = new THREE.FogExp2(0xbad2e2, 0.0014);
      if (this.skyDomeMat) {
        this.skyDomeMat.map = this.skyDayTex;
        this.skyDomeMat.needsUpdate = true;
      }
      this.hemiLight.color.setHex(0xcbe8ff);
      this.hemiLight.groundColor.setHex(0x6b6048);
      this.hemiLight.intensity = 0.96;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.25;
      this.rimLight.color.setHex(0x7dd3fc);
      this.rimLight.intensity = 0.58;
    }
  }

  public setLobbySquad(members: SquadMember[]): void {
    // Exclude leader (playerRig occupies center pedestal)
    this.lobbySquadMembers = members.filter((m) => !m.isLeader).slice(0, 2);
    this.rebuildLobbySquadRigs();
  }

  private rebuildLobbySquadRigs(): void {
    for (const r of this.lobbySquadRigs) {
      this.scene.remove(r.root);
    }
    this.lobbySquadRigs = [];
    const slots = [
      { x: -2.05, y: 0.4, z: -0.45, yaw: Math.PI + 0.34 },
      { x: 2.05, y: 0.4, z: -0.45, yaw: Math.PI - 0.34 },
    ];
    this.lobbySquadMembers.forEach((m, idx) => {
      const skin = this.findSkin(m.skinId);
      const rig = createCharacterRig(skin, this.textures, { isAlly: true });
      rig.setWeapon(m.weaponId);
      rig.setGunSkin(m.weaponId, getGunSkinById(m.gunSkinId, m.weaponId));
      const slot = slots[idx];
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      rig.root.visible = this.phase !== 'playing';
      this.scene.add(rig.root);
      this.lobbySquadRigs.push(rig);
    });
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'playing') {
      document.body.dataset.state = 'playing';
      this.lobbyPodium.group.visible = false;
      this.lobbySquadRigs.forEach((r) => (r.root.visible = false));
    } else if (phase === 'victory' || phase === 'defeat') {
      document.body.dataset.state = 'gameover';
      this.lobbyPodium.group.visible = true;
      this.lobbySquadRigs.forEach((r) => (r.root.visible = true));
      this.lobbyCharYaw = Math.PI + 0.15;
      this.lobbyFocusMode = 'center';
    } else {
      document.body.dataset.state = 'title';
      this.lobbyPodium.group.visible = true;
      this.lobbySquadRigs.forEach((r) => (r.root.visible = true));
      this.lobbyFocusMode = phase === 'login' ? 'right-stage' : 'center';
      this.lobbyCharYaw = Math.PI + 0.16;
      this.playerRig.setWeapon(this.lobbyWeaponPreview);
    }
  }

  public setLobbyFocusMode(mode: 'center' | 'right-stage' | 'left-stage'): void {
    this.lobbyFocusMode = mode;
  }

  public setRotatedLandscape(rotated: boolean): void {
    this.rotatedLandscape = rotated;
    // Sync renderer and camera aspect after the rotated container updates layout
    requestAnimationFrame(() => this.handleResize());
  }

  public setLobbyPreviewWeapon(weaponId: WeaponId): void {
    this.lobbyWeaponPreview = weaponId;
    if (this.phase !== 'playing') {
      this.playerRig.setWeapon(weaponId);
      // Angle nicely to show off the weapon silhouette!
      this.lobbyCharYaw = Math.PI - 0.55;
    }
  }

  public triggerEmote(emoteId: EmoteId): void {
    const opt = EMOTE_OPTIONS.find((e) => e.id === emoteId);
    if (!opt) return;
    this.sound.unlock();
    this.activeEmote = emoteId;
    this.emoteTimer = opt.duration;
    this.emoteElapsed = 0;
    this.sound.playEmoteChime();
    if (this.phase === 'playing') {
      this.showToast(`EMOTE: ${opt.name.toUpperCase()}`);
    }
  }

  public playUnlockSound(): void {
    this.sound.unlock();
    this.sound.playUnlock();
  }

  public playSpinWinSound(): void {
    this.sound.unlock();
    this.sound.playSpinWin();
  }

  public playCoinShowerSound(): void {
    this.sound.unlock();
    this.sound.playCoinShower();
  }

  private findSkin(id: string): SkinOption {
    return SKIN_OPTIONS.find((s) => s.id === id) || SKIN_OPTIONS[0];
  }

  private prepareMatchState(): boolean {
    this.sound.unlock();
    this.activeEmote = null;
    this.emoteTimer = 0;
    this.hitstopTimer = 0;
    this.lobbyPodium.group.visible = false;
    this.lobbySquadRigs.forEach((r) => (r.root.visible = false));

    const skipDrop =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('nodrop') === '1';
    this.inPlane = !skipDrop;
    this.planeProgress = 0;
    this.planeStart.set(-240, 88, -220);
    this.planeEnd.set(240, 88, 220);
    this.plane.group.visible = this.inPlane;
    this.plane.group.position.copy(this.planeStart);
    this.plane.group.lookAt(this.planeEnd);

    this.parachuting = false;
    this.parachuteStage = 'none';
    this.fastDropHeld = false;
    this.playerPos.set(skipDrop ? 0 : this.planeStart.x, skipDrop ? 0 : 84, skipDrop ? 0 : this.planeStart.z);
    this.playerVelY = 0;
    this.playerYaw = 0;
    this.playerPitch = skipDrop ? 0.04 : -0.22;
    this.isGrounded = skipDrop;
    this.playerHp = this.playerMaxHp;
    this.playerArmor = 25;
    this.helmetLevel = 0;
    this.vestLevel = 0;
    this.activeWeapon = 'ar';
    this.playerRig.setWeapon('ar');
    this.fpsView.ar.visible = true;
    this.fpsView.sniper.visible = false;
    this.fpsView.shotgun.visible = false;
    this.scoped = false;
    this.sprinting = false;
    this.crouching = false;
    if (this.inPlane) {
      this.showToast('FLIGHT INBOUND • TAP EJECT / JUMP TO DROP');
    }
    this.knockedDown = false;
    this.bleedoutTimer = 0;
    this.reviveTargetId = null;
    this.reviveHeld = false;
    this.reviveProgress = 0;
    this.allyRallyTimer = 0;
    this.fireHeld = false;
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.ammoInMag = { ar: 30, sniper: 5, shotgun: 6 };
    this.reserveAmmo = { ar: 150, sniper: 25, shotgun: 36 };
    this.squadCallout = null;
    this.squadCalloutTimer = 0;

    // Reset stats
    this.matchTime = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.coinsEarned = 0;
    this.killFeed = [];
    this.hitMarker = 'none';
    this.hitMarkerTimer = 0;
    this.damageIndicatorAngle = null;
    this.damageIndicatorTimer = 0;
    this.pickupToast = null;
    this.pickupToastTimer = 0;

    // Reset superpowers
    this.dashCooldown = 0;
    this.dashActive = 0;
    this.shieldCooldown = 0;
    this.shieldActive = 0;
    this.playerRig.shieldDome.visible = false;
    this.sound.stopShieldHum();
    this.droneCooldown = 0;
    this.droneActive = 0;
    this.droneMesh.visible = false;
    this.droneMissilesLeft = 0;

    // Reset Shrinking Safe Zone (560x560m map, 2-min wait per phase!)
    this.zonePhase = 0;
    this.zoneTimer = ZONE_PHASES[0].wait;
    this.zoneShrinking = false;
    this.zoneCenter.set(0, 0);
    this.zoneRadius = 268;
    this.zoneStartRadius = 268;
    this.nextZoneCenter.set((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60);
    this.nextZoneRadius = ZONE_PHASES[0].targetRadius;
    this.updateZoneVisuals();

    this.clearTransients();
    this.renderer.renderLists.dispose();
    return skipDrop;
  }

  private finalizeMatchLaunch(): void {
    this.aliveCount = TOTAL_MATCH_PLAYERS;
    this.phase = 'playing';
    this.lobbyPodium.group.visible = false;
    this.lobbySquadRigs.forEach((r) => (r.root.visible = false));
    document.body.dataset.state = 'playing';
    this.applyCameraModeVisibility();
    if (this.inPlane) {
      this.plane.group.visible = true;
      this.playerRig.root.visible = false;
      this.fpsView.group.visible = false;
      this.camera.fov = 66;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(this.planeStart.x - 16, this.planeStart.y + 11, this.planeStart.z - 16);
      this.camera.lookAt(0, 12, -10);
    }
    this.emitHudSnapshot();
  }

  public startMatch(): void {
    const skipDrop = this.prepareMatchState();
    this.resetLoot();
    this.spawnBots(skipDrop);
    this.finalizeMatchLaunch();
  }

  public async startMatchAsync(
    onProgress?: (pct: number, stageLabel: string) => void,
  ): Promise<void> {
    if (this.matchStarting) return;
    this.matchStarting = true;
    const yieldFrame = () => new Promise<void>((res) => requestAnimationFrame(() => res()));

    try {
      onProgress?.(6, 'Preparing island terrain & flight path...');
      await yieldFrame();

      const skipDrop = this.prepareMatchState();
      onProgress?.(18, 'Stocking houses, Factory & Bazaar loot...');
      await yieldFrame();

      this.resetLoot();
      this.botDifficulty = computeBotDifficultyForLevel(this.profile.level);
      onProgress?.(28, `Pooling 70 ${this.botDifficulty.tierName} operators for zero-lag combat...`);
      await yieldFrame();

      await this.spawnBotsAsync(skipDrop, (ratio) => {
        onProgress?.(28 + ratio * 60, `Pooling 70 ${this.botDifficulty.tierName} operators for zero-lag combat...`);
      });

      onProgress?.(94, 'Warming up shaders & C-130 engines...');
      await yieldFrame();

      this.finalizeMatchLaunch();
      onProgress?.(100, 'Drop inbound!');
      await yieldFrame();
    } finally {
      this.matchStarting = false;
    }
  }

  public ejectFromPlane(): void {
    if (this.phase !== 'playing' || !this.inPlane) return;
    this.inPlane = false;
    this.parachuting = true;
    this.parachuteStage = 'freefall';
    this.fastDropHeld = false;
    // Keep C-130 visible so it continues dropping remaining enemies across the island!
    this.plane.group.visible = true;
    const p = this.plane.group.position;
    this.playerPos.set(p.x, p.y - 9.5, p.z);
    this.playerYaw = Math.atan2(-(this.planeEnd.x - p.x), -(this.planeEnd.z - p.z));
    this.playerRig.root.visible = true;
    this.fpsView.group.visible = false;
    // Bring Trio squadmates out with player into Stage 1 freefall!
    this.bots.forEach((b, idx) => {
      if (b.isAlly && b.alive) {
        b.airState = 'freefall';
        b.pos.set(p.x + (idx === 0 ? -4.2 : 4.2), p.y - 10.5, p.z + 2.6);
        b.dropTarget.set(p.x + (idx === 0 ? -12 : 12), 0, p.z + 18);
        b.rig.root.visible = true;
      }
    });
    this.showToast('FREEFALL • STEER & OPEN PARACHUTE AT 50% ALT');
    this.sound.playDash();
    this.emitHudSnapshot();
  }

  public openParachute(): void {
    if (this.phase !== 'playing' || !this.parachuting || this.parachuteStage !== 'freefall') return;
    this.parachuteStage = 'gliding';
    this.fastDropHeld = false;
    this.sound.playDash();
    this.showToast('PARACHUTE OPENED • GLIDE TO ROOF OR GROUND');
    this.emitHudSnapshot();
  }

  public returnToLobby(): void {
    this.phase = 'lobby';
    document.body.dataset.state = 'title';
    this.lobbyPodium.group.visible = true;
    this.lobbySquadRigs.forEach((r) => (r.root.visible = true));
    this.fireHeld = false;
    this.scoped = false;
    this.crouching = false;
    this.knockedDown = false;
    this.reviveHeld = false;
    this.reviveProgress = 0;
    this.activeEmote = null;
    this.emoteTimer = 0;
    this.moveInput.x = 0;
    this.moveInput.y = 0;
    this.inPlane = false;
    this.parachuting = false;
    this.parachuteStage = 'none';
    this.plane.group.visible = false;
    this.sound.stopShieldHum();
    this.playerRig.shieldDome.visible = false;
    this.droneMesh.visible = false;
    this.playerPos.set(0, 0, 0);
    this.playerRig.root.visible = true;
    this.playerRig.setWeapon(this.lobbyWeaponPreview);
    this.fpsView.group.visible = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.clearTransients();
    this.clearBots();
    this.renderer.renderLists.dispose();
  }

  public setMoveInput(x: number, y: number): void {
    this.moveInput.x = Math.max(-1, Math.min(1, x));
    this.moveInput.y = Math.max(-1, Math.min(1, y));
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const base = this.scoped ? 0.0024 * this.adsSens : 0.0046 * this.generalSens;
    this.playerYaw -= dx * base;
    this.playerPitch = Math.max(-0.85, Math.min(0.75, this.playerPitch - dy * base));
  }

  public setFireHeld(held: boolean): void {
    this.sound.unlock();
    this.fireHeld = held;
    if (held && this.phase === 'playing') {
      this.activeEmote = null;
      this.emoteTimer = 0;
      this.tryPlayerShoot();
    }
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    if (this.inPlane) {
      this.ejectFromPlane();
      return;
    }
    if (this.parachuting) {
      if (this.parachuteStage === 'freefall') {
        this.openParachute();
      } else {
        this.fastDropHeld = !this.fastDropHeld;
        this.showToast(this.fastDropHeld ? 'FAST GLIDE' : 'SLOW GLIDE');
      }
      return;
    }
    if (this.isGrounded) {
      this.playerVelY = 10.6;
      this.isGrounded = false;
    }
  }

  public toggleSprint(): void {
    this.sprinting = !this.sprinting;
  }

  public toggleScope(): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    this.scoped = !this.scoped;
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing' || this.knockedDown) return;
    this.crouching = !this.crouching;
    if (this.crouching) this.sprinting = false;
  }

  public setReviveHeld(held: boolean): void {
    this.reviveHeld = held;
    if (!held) this.reviveProgress = 0;
  }

  public sendTacticalCallout(calloutId: TacticalCalloutId): void {
    if (this.phase !== 'playing') return;
    const opt = TACTICAL_CALLOUTS.find((c) => c.id === calloutId);
    if (!opt) return;
    this.sound.unlock();
    this.sound.playCalloutPing();
    this.squadCallout = {
      id: this.nextCalloutId++,
      sender: this.profile.name,
      text: opt.text,
      color: opt.color,
    };
    this.squadCalloutTimer = 3.2;
    if (calloutId === 'follow' || calloutId === 'help' || calloutId === 'cover') {
      this.allyRallyTimer = 7.0;
    }
  }

  public switchWeapon(target?: WeaponId): void {
    if (this.phase !== 'playing') return;
    const order: WeaponId[] = ['ar', 'sniper', 'shotgun'];
    const curIdx = order.indexOf(this.activeWeapon);
    const next: WeaponId = target ?? order[(curIdx + 1) % order.length];
    if (next === this.activeWeapon) return;
    this.activeWeapon = next;
    this.reloading = false;
    this.reloadTimer = 0;
    this.playerRig.setWeapon(next);
    this.fpsView.ar.visible = next === 'ar';
    this.fpsView.sniper.visible = next === 'sniper';
    this.fpsView.shotgun.visible = next === 'shotgun';
    this.sound.playReload();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.reloading) return;
    const cfg = getEffectiveWeaponStats(
      this.activeWeapon,
      this.profile.weaponLevels[this.activeWeapon],
      this.profile.equippedGunSkins[this.activeWeapon],
    );
    if (this.ammoInMag[this.activeWeapon] >= cfg.magSize) return;
    if (this.reserveAmmo[this.activeWeapon] <= 0) return;
    this.reloading = true;
    this.reloadDuration = cfg.reloadTime;
    this.reloadTimer = cfg.reloadTime;
    this.scoped = false;
    this.sound.playReload();
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'tps' ? 'fps' : 'tps';
    this.applyCameraModeVisibility();
    return this.cameraMode;
  }

  private applyCameraModeVisibility(): void {
    const isFps = this.phase === 'playing' && this.cameraMode === 'fps';
    this.playerRig.root.visible = !isFps;
    this.fpsView.group.visible = isFps && !this.scoped;
  }

  public activateDash(): void {
    if (this.phase !== 'playing' || this.dashCooldown > 0) return;
    this.sound.unlock();
    this.dashCooldown = this.dashMaxCooldown;
    this.dashActive = 2.6;
    this.sound.playDash();
    // Immediate burst impulse forward
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    this.playerPos.x -= sinY * 4.5;
    this.playerPos.z -= cosY * 4.5;
    this.world.resolveActorCollision(this.playerPos, 0.65, this.playerPos.y);
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0x38bdf8, 14, 7);
    this.showToast('HYPER DASH ACTIVATED');
  }

  public activateShield(): void {
    if (this.phase !== 'playing' || this.shieldCooldown > 0) return;
    this.sound.unlock();
    this.shieldCooldown = this.shieldMaxCooldown;
    this.shieldActive = 5.0;
    this.playerRig.shieldDome.visible = true;
    this.sound.startShieldHum();
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 0x06b6d4, 16, 6);
    this.showToast('CYBER SHIELD ACTIVE (5s)');
  }

  public activateDroneStrike(): void {
    if (this.phase !== 'playing' || this.droneCooldown > 0) return;
    this.sound.unlock();
    this.droneCooldown = this.droneMaxCooldown;
    this.droneActive = 4.2;
    this.droneMissilesLeft = 4;
    this.droneFireTimer = 0.6;
    this.sound.playDroneCall();

    // Target nearest alive enemy within 85m, else 28m ahead of aim
    let bestBot: BotEntity | null = null;
    let bestDist = 88;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      const d = b.pos.distanceTo(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        bestBot = b;
      }
    }
    if (bestBot) {
      this.droneTarget.copy(bestBot.pos);
    } else {
      this.droneTarget.set(
        this.playerPos.x - Math.sin(this.playerYaw) * 28,
        0,
        this.playerPos.z - Math.cos(this.playerYaw) * 28,
      );
    }

    this.droneMesh.visible = true;
    this.droneMesh.position.set(this.playerPos.x, this.playerPos.y + 22, this.playerPos.z);
    this.showToast('DRONE AIR-STRIKE INBOUND');
  }

  private showToast(msg: string): void {
    this.pickupToast = msg;
    this.pickupToastTimer = 2.0;
  }

  private requestLockIfDesktop(): void {
    if (this.phase !== 'playing') return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (!isTouch && document.pointerLockElement !== this.renderer.domElement) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Ignore iframe pointer lock rejections
      }
    }
  }

  // Event Handlers
  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  private handleContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.handleResize();
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private handleWindowBlur = () => {
    this.keys = {};
    this.fireHeld = false;
    this.moveInput.x = 0;
    this.moveInput.y = 0;
    this.lobbyDragActive = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleLobbyPointerDown = (e: PointerEvent) => {
    if (this.phase === 'playing') return;
    this.lobbyDragActive = true;
    this.lobbyDragLastX = this.rotatedLandscape ? e.clientY : e.clientX;
    this.lobbyAutoSpin = false;
  };

  private handleLobbyPointerMove = (e: PointerEvent) => {
    if (!this.lobbyDragActive || this.phase === 'playing') return;
    const coord = this.rotatedLandscape ? e.clientY : e.clientX;
    const dx = coord - this.lobbyDragLastX;
    this.lobbyDragLastX = coord;
    this.lobbyCharYaw += dx * 0.012;
  };

  private handleLobbyPointerUp = () => {
    this.lobbyDragActive = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    // Allow typing player name/email cleanly when in inputs
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    this.keys[e.code] = true;
    if (this.phase !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'Digit1') {
      this.switchWeapon('ar');
    } else if (e.code === 'Digit2') {
      this.switchWeapon('sniper');
    } else if (e.code === 'Digit3') {
      this.switchWeapon('shotgun');
    } else if (e.code === 'KeyC') {
      this.toggleCrouch();
    } else if (e.code === 'KeyH') {
      this.setReviveHeld(true);
    } else if (e.code === 'KeyV') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyQ') {
      this.activateDash();
    } else if (e.code === 'KeyE') {
      this.activateShield();
    } else if (e.code === 'KeyF') {
      if (this.inPlane) this.ejectFromPlane();
      else this.activateDroneStrike();
    } else if (e.code === 'KeyG') {
      this.triggerEmote('dance');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    if (e.code === 'KeyH') this.setReviveHeld(false);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX, e.movementY);
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    // Only act when clicking the canvas itself (not HUD buttons)
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();
    if (e.button === 0) {
      this.requestLockIfDesktop();
      this.setFireHeld(true);
    } else if (e.button === 2) {
      this.toggleScope();
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.fireHeld = false;
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
  };

  // Spawning & Cleanup
  private clearBots(): void {
    this.bots.forEach((b) => {
      b.rig.root.visible = false;
      this.scene.remove(b.rig.root);
    });
    this.bots = [];
  }

  private clearTransients(): void {
    this.tracers.forEach((t) => {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
    });
    this.tracers = [];
    this.particles.forEach((p) => {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    this.particles = [];
    this.missiles.forEach((m) => this.scene.remove(m.mesh));
    this.missiles = [];
    this.shockwaves.forEach((s) => {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    });
    this.shockwaves = [];
    this.casings.forEach((c) => this.scene.remove(c.mesh));
    this.casings = [];
    this.damagePopups = [];
  }

  private spawnShellCasing(): void {
    if (this.casings.length > 26) {
      const oldest = this.casings.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    mesh.position.set(
      this.playerPos.x + rightX * 0.34,
      this.playerPos.y + (this.crouching ? 1.08 : 1.44),
      this.playerPos.z + rightZ * 0.34,
    );
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    this.scene.add(mesh);

    const ejectSpeed = 2.6 + Math.random() * 1.4;
    this.casings.push({
      mesh,
      vel: new THREE.Vector3(
        rightX * ejectSpeed + (Math.random() - 0.5) * 0.6,
        2.3 + Math.random() * 1.3,
        rightZ * ejectSpeed + (Math.random() - 0.5) * 0.6,
      ),
      rotVel: new THREE.Vector3(14 + Math.random() * 8, 11 + Math.random() * 8, 9),
      life: 1.45,
    });
  }

  private spawnDamagePopup(x: number, y: number, z: number, amount: number, isHeadshot: boolean, isKill: boolean): void {
    const label = isHeadshot
      ? `HEADSHOT -${amount}!`
      : isKill
      ? `ELIM -${amount}!`
      : `-${amount}`;
    this.damagePopups.push({
      id: this.nextDamageId++,
      text: label,
      worldPos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.35),
      isHeadshot,
      isKill,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.damagePopups.length > 10) {
      this.damagePopups.shift();
    }
  }

  private resetLoot(): void {
    this.loots.forEach((l) => this.scene.remove(l.mesh));
    this.loots = [];
    this.world.initialLootSpawns.forEach((sp) => {
      this.spawnLootCrate(sp.x, sp.y, sp.z, sp.kind);
    });
  }

  private spawnLootCrate(x: number, y: number, z: number, kind: IndoorLootKind): void {
    const g = new THREE.Group();
    const isWeapon = kind.startsWith('weapon-');
    const isHelmet = kind.startsWith('helmet-');
    const isVest = kind.startsWith('vest-');
    const tier = kind.endsWith('-3') ? 3 : kind.endsWith('-2') ? 2 : 1;

    const color =
      kind === 'medkit'
        ? 0xef4444
        : isHelmet || isVest || kind === 'armor'
        ? tier === 3
          ? 0xa855f7
          : tier === 2
          ? 0x38bdf8
          : 0x10b981
        : isWeapon
        ? 0xf97316
        : 0xf59e0b;

    if (isWeapon) {
      // Stylized rifle silhouette glowing indoors
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.24, kind === 'weapon-sniper' ? 1.35 : 0.95),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.78 }),
      );
      body.position.y = 0.65;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.08, 0.45),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65 }),
      );
      trim.position.y = 0.65;
      g.add(body, trim);
    } else if (isHelmet) {
      // Tactile Level 1-3 Helmet dome pickup
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
        new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.65 }),
      );
      dome.position.y = 0.56;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 }),
      );
      visor.position.set(0, 0.54, 0.22);
      g.add(dome, visor);
    } else if (isVest) {
      // Tactile Level 1-3 Armored Plate Vest
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.62, 0.32),
        new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.52 }),
      );
      plate.position.y = 0.6;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.12, 0.35),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: color, emissiveIntensity: 0.5 }),
      );
      stripe.position.y = 0.62;
      g.add(plate, stripe);
    } else {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.52, 0.68),
        new THREE.MeshStandardMaterial({
          color: kind === 'medkit' ? 0xf8fafc : kind === 'armor' ? 0x0e7490 : 0x451a03,
          roughness: 0.42,
          metalness: 0.45,
        }),
      );
      crate.position.y = 0.5;
      crate.castShadow = true;
      g.add(crate);

      if (kind === 'medkit') {
        const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.72), crossMat);
        bar1.position.y = 0.5;
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.72), crossMat);
        bar2.position.y = 0.5;
        g.add(bar1, bar2);
      } else {
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(0.92, 0.12, 0.72),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65 }),
        );
        band.position.y = 0.5;
        g.add(band);
      }
    }

    // Subtle short indoor glow ring (doesn't poke awkwardly through roofs!)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.56, 20),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);

    g.position.set(x, y, z);
    this.scene.add(g);

    this.loots.push({
      id: this.nextLootId++,
      kind,
      mesh: g,
      pos: new THREE.Vector3(x, y, z),
      baseY: y,
      value: kind === 'medkit' ? 45 : kind === 'armor' ? 40 : kind === 'coin' ? 60 : isHelmet || isVest ? tier : 35,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private createEnemyOutfits(): SkinOption[] {
    return [
      { id: 'e1', name: 'Crimson Ops', outfitStyle: 'tactical', description: '', primary: '#7f1d1d', accent: '#f97316', visor: '#fb7185', pants: '#1f2937', skinTone: '#cf9974', hairColor: '#1c1917', cost: 0, rarity: 'Common' },
      { id: 'e2', name: 'Viper', outfitStyle: 'cyberpunk', description: '', primary: '#1e1b4b', accent: '#ec4899', visor: '#f43f5e', pants: '#0f172a', skinTone: '#e2b89b', hairColor: '#ec4899', cost: 0, rarity: 'Common' },
      { id: 'e3', name: 'Shadow', outfitStyle: 'ninja', description: '', primary: '#1f2937', accent: '#ef4444', visor: '#f87171', pants: '#0f172a', skinTone: '#d4a37f', hairColor: '#0f0e13', cost: 0, rarity: 'Common' },
      { id: 'e4', name: 'Sovereign', outfitStyle: 'royal', description: '', primary: '#312e81', accent: '#f59e0b', visor: '#fbbf24', pants: '#111827', skinTone: '#d9ab8a', hairColor: '#231710', cost: 0, rarity: 'Common' },
    ];
  }

  private addAllySquadBots(skipDrop: boolean): void {
    const allyOffsets = [
      { x: -3.2, z: 1.4 },
      { x: 3.2, z: 1.4 },
    ];
    this.lobbySquadMembers.slice(0, 2).forEach((m, idx) => {
      const skin = this.findSkin(m.skinId);
      const rig = createCharacterRig(skin, this.textures, {
        showEnemyHpBar: true,
        hpBarColor: 0x22d3ee,
        isAlly: true,
      });
      rig.setWeapon(m.weaponId);
      rig.setGunSkin(m.weaponId, getGunSkinById(m.gunSkinId, m.weaponId));
      const off = allyOffsets[idx];
      const groundY = this.world.getGroundHeight(off.x, off.z, 0);
      const startY = skipDrop ? groundY : this.planeStart.y - 4;
      rig.root.position.set(off.x, startY, off.z);
      rig.root.visible = skipDrop;
      this.scene.add(rig.root);

      this.bots.push({
        id: 100 + idx,
        uid: m.uid,
        name: m.name,
        rig,
        pos: new THREE.Vector3(skipDrop ? off.x : this.planeStart.x, startY, skipDrop ? off.z : this.planeStart.z),
        velY: 0,
        yaw: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        isAlly: true,
        knocked: false,
        bleedoutTimer: 0,
        weapon: m.weaponId,
        gunSkinId: m.gunSkinId,
        fireCooldown: 0.7 + Math.random() * 0.5,
        recoil: 0,
        flashTimer: 0,
        targetPos: new THREE.Vector3(off.x, groundY, off.z),
        decisionTimer: 0.3,
        strafeDir: idx === 0 ? -1 : 1,
        coverTimer: 0,
        lastSeenPlayerTime: this.elapsed,
        radarRevealTimer: 0,
        moveSpeed: 0,
        airState: skipDrop ? 'ground' : 'plane',
        jumpAtProgress: 0.99,
        dropTarget: new THREE.Vector3(off.x, 0, off.z),
        aiScanTimer: Math.random() * 0.25,
        cachedTargetIdx: -1,
      });
    });
  }

  private getOrCreatePooledEnemyRig(poolIdx: number, outfit: SkinOption): CharacterRig {
    let rig = this.botRigPool[poolIdx];
    if (!rig) {
      rig = createCharacterRig(outfit, this.textures, { showEnemyHpBar: true, hpBarColor: 0xef4444 });
      this.botRigPool[poolIdx] = rig;
    }
    return rig;
  }

  private pushPooledEnemyBot(i: number, sp: THREE.Vector3, rig: CharacterRig, skipDrop: boolean): void {
    const weapon: WeaponId = i % 5 === 0 ? 'sniper' : i % 4 === 0 ? 'shotgun' : 'ar';
    rig.setWeapon(weapon);
    const groundY = this.world.getGroundHeight(sp.x, sp.z, 0);
    // Spread all 69 jumps smoothly across the plane flight path targeting named zones!
    const zone = this.world.zones[i % this.world.zones.length];
    const dropX = Math.max(-245, Math.min(245, zone.x + (Math.random() - 0.5) * 90));
    const dropZ = Math.max(-245, Math.min(245, zone.z + (Math.random() - 0.5) * 90));
    const jumpAt = 0.04 + ((i * 0.0131) % 0.84);
    const startX = skipDrop ? sp.x : this.planeStart.x;
    const startY = skipDrop ? groundY : this.planeStart.y - 3.5;
    const startZ = skipDrop ? sp.z : this.planeStart.z;

    rig.root.position.set(startX, startY, startZ);
    rig.root.visible = skipDrop;
    this.scene.add(rig.root);

    const diff = this.botDifficulty;
    const isElite = Math.random() < diff.eliteRatio;
    const botMaxHp = Math.round(diff.maxHp * (isElite ? 1.2 : 1));
    const baseName = BOT_NAMES[i % BOT_NAMES.length];

    this.bots.push({
      id: i + 1,
      name: isElite ? `[PRO] ${baseName}` : baseName,
      rig,
      pos: new THREE.Vector3(startX, startY, startZ),
      velY: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: botMaxHp,
      maxHp: botMaxHp,
      alive: true,
      isAlly: false,
      knocked: false,
      bleedoutTimer: 0,
      weapon,
      fireCooldown: (0.7 + Math.random() * 0.9) * diff.fireIntervalFactor,
      recoil: 0,
      flashTimer: 0,
      targetPos: new THREE.Vector3(dropX, groundY, dropZ),
      decisionTimer: 0.5 + Math.random() * 1.5,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      coverTimer: 0,
      lastSeenPlayerTime: -10,
      radarRevealTimer: 0,
      moveSpeed: 0,
      airState: skipDrop ? 'ground' : 'plane',
      jumpAtProgress: jumpAt,
      dropTarget: new THREE.Vector3(dropX, 0, dropZ),
      isElite,
      aiScanTimer: Math.random() * 0.45,
      cachedTargetIdx: -1,
    });
  }

  private spawnBots(skipDrop = false): void {
    this.clearBots();
    this.botDifficulty = computeBotDifficultyForLevel(this.profile.level);
    const enemyOutfits = this.createEnemyOutfits();
    this.addAllySquadBots(skipDrop);
    const targetEnemies = Math.max(1, TOTAL_MATCH_PLAYERS - 1 - this.lobbySquadMembers.slice(0, 2).length);
    this.world.enemySpawns.slice(0, targetEnemies).forEach((sp, i) => {
      const rig = this.getOrCreatePooledEnemyRig(i, enemyOutfits[i % enemyOutfits.length]);
      this.pushPooledEnemyBot(i, sp, rig, skipDrop);
    });
  }

  private async spawnBotsAsync(
    skipDrop: boolean,
    onRatio: (ratio: number) => void,
  ): Promise<void> {
    this.clearBots();
    const enemyOutfits = this.createEnemyOutfits();
    this.addAllySquadBots(skipDrop);
    const targetEnemies = Math.max(1, TOTAL_MATCH_PLAYERS - 1 - this.lobbySquadMembers.slice(0, 2).length);
    const spawns = this.world.enemySpawns.slice(0, targetEnemies);
    const batchSize = 8;

    for (let i = 0; i < spawns.length; i++) {
      const rig = this.getOrCreatePooledEnemyRig(i, enemyOutfits[i % enemyOutfits.length]);
      this.pushPooledEnemyBot(i, spawns[i], rig, skipDrop);
      if ((i + 1) % batchSize === 0 || i === spawns.length - 1) {
        onRatio((i + 1) / spawns.length);
        await new Promise<void>((res) => requestAnimationFrame(() => res()));
      }
    }
  }

  // FX Helpers
  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, thickness = 1): void {
    const maxTracers = this.isLowEndDevice || this.isSoftwareGl ? 14 : 28;
    if (this.tracers.length >= maxTracers) {
      const oldest = this.tracers.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
    });
    const mesh = new THREE.Mesh(this.sharedTracerGeo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.scale.set(thickness, thickness, dist);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.085, maxLife: 0.085 });
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count = 8, speed = 8, gravity = 16): void {
    const maxParticles = this.isLowEndDevice || this.isSoftwareGl ? 24 : 56;
    if (this.particles.length >= maxParticles) return;
    const cap = this.isSoftwareGl || this.isLowEndDevice ? Math.min(count, 5) : count;
    for (let i = 0; i < cap && this.particles.length < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, (0.35 + Math.random() * 0.9) * speed * 0.65, Math.sin(ang) * spd);
      const maxLife = 0.28 + Math.random() * 0.35;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: maxLife, maxLife, gravity, scaleGrow: 0 });
    }
  }

  private spawnShockwave(x: number, y: number, z: number, maxRadius: number, color: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedShockGeo, mat);
    mesh.position.set(x, y + 0.12, z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.45, maxLife: 0.45, maxRadius });
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, isPlayerKiller: boolean, isPlayerVictim: boolean, isAllyEvent = false): void {
    this.killFeed.unshift({
      id: this.nextKillId++,
      killer,
      victim,
      weapon,
      isPlayerKiller,
      isPlayerVictim,
      isAllyEvent,
      timestamp: this.elapsed,
    });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  // Combat & Shooting
  private tryPlayerShoot(): void {
    if (this.fireCooldown > 0 || this.reloading || this.knockedDown || this.inPlane || this.parachuting || this.phase !== 'playing') return;
    const cfg = getEffectiveWeaponStats(
      this.activeWeapon,
      this.profile.weaponLevels[this.activeWeapon],
      this.profile.equippedGunSkins[this.activeWeapon],
    );
    if (this.ammoInMag[this.activeWeapon] <= 0) {
      this.triggerReload();
      return;
    }

    this.ammoInMag[this.activeWeapon]--;
    this.fireCooldown = cfg.fireInterval;
    this.playerRecoil = Math.min(0.18, this.playerRecoil + cfg.recoil * 1.4);
    this.playerFlashTimer = 0.055;
    this.cameraShake = Math.min(0.45, this.cameraShake + (this.activeWeapon === 'ar' ? 0.055 : 0.28));

    if (this.activeWeapon === 'ar') this.sound.playArShot(0.26);
    else if (this.activeWeapon === 'sniper') this.sound.playSniperShot(0.4);
    else this.sound.playShotgunShot(0.44);

    // Eject realistic spinning brass shell casing
    this.spawnShellCasing();

    const pellets = cfg.pellets ?? 1;
    const baseSpread = this.scoped ? cfg.spread * 0.25 : cfg.spread;
    _rayOrigin.copy(this.camera.position);

    const baseDir = new THREE.Vector3();
    this.camera.getWorldDirection(baseDir);

    // Muzzle visual origin
    if (this.cameraMode === 'fps') {
      _v3.copy(this.camera.position).addScaledVector(baseDir, 1.1);
      _v3.y -= 0.16;
    } else {
      _v3.set(this.playerPos.x, this.playerPos.y + (this.crouching ? 1.12 : 1.45), this.playerPos.z);
      _v3.addScaledVector(baseDir, 0.9);
    }

    for (let p = 0; p < pellets; p++) {
      _rayDir.copy(baseDir);
      _rayDir.x += (Math.random() - 0.5) * baseSpread;
      _rayDir.y += (Math.random() - 0.5) * baseSpread;
      _rayDir.z += (Math.random() - 0.5) * baseSpread;
      _rayDir.normalize();

      const wallDist = this.world.raycastSolids(_rayOrigin, _rayDir, cfg.range);
      const maxDist = wallDist ?? cfg.range;
      let hitBot: BotEntity | null = null;
      let hitDist = maxDist;
      let isHeadshot = false;

      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (!b.alive || b.isAlly) continue; // Zero friendly fire against Trio Squadmates
        _v1.set(b.pos.x - _rayOrigin.x, b.pos.y + 1.05 - _rayOrigin.y, b.pos.z - _rayOrigin.z);
        const proj = _v1.dot(_rayDir);
        if (proj < 0 || proj > hitDist) continue;
        _v2.copy(_rayOrigin).addScaledVector(_rayDir, proj);
        const dx = _v2.x - b.pos.x;
        const dz = _v2.z - b.pos.z;
        const horizDist = Math.hypot(dx, dz);
        const relY = _v2.y - b.pos.y;
        if (relY >= 0 && relY <= 2.15 && horizDist <= (relY >= 1.55 ? 0.58 : 0.78)) {
          hitBot = b;
          hitDist = proj;
          isHeadshot = relY >= 1.55;
        }
      }

      const endPoint = _rayOrigin.clone().addScaledVector(_rayDir, hitDist);
      this.spawnTracer(
        _v3,
        endPoint,
        cfg.skin.tracerColor,
        this.activeWeapon === 'sniper' ? 1.9 : this.activeWeapon === 'shotgun' ? 1.45 : 1.05,
      );

      if (hitBot) {
        const perPellet = cfg.damage / pellets;
        const dmg = Math.max(4, Math.round(perPellet * (isHeadshot ? 1.65 : 1.0)));
        this.damageDealt += dmg;
        this.damageBot(hitBot, dmg, this.profile.name, cfg.skin.name, true, isHeadshot);
        this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, isHeadshot ? 0xfbbf24 : cfg.skin.tracerColor, 5, 5.5);
      } else if (wallDist !== null && p === 0) {
        this.spawnBurst(endPoint.x, endPoint.y, endPoint.z, 0xd6d3d1, 5, 4);
      }
    }

    if (this.ammoInMag[this.activeWeapon] === 0 && this.reserveAmmo[this.activeWeapon] > 0) {
      this.triggerReload();
    }
  }

  private damageBot(
    bot: BotEntity,
    amount: number,
    attackerName: string,
    weaponName: string,
    isPlayerAttacker: boolean,
    isHeadshot = false,
  ): void {
    if (!bot.alive) return;
    if (bot.isAlly && bot.knocked) {
      // Bleedout only handles knocked allies
      return;
    }
    bot.hp -= amount;
    bot.lastSeenPlayerTime = this.elapsed;

    if (isPlayerAttacker && !bot.isAlly) {
      const willKill = bot.hp <= 0;
      this.spawnDamagePopup(
        bot.pos.x,
        bot.pos.y + (isHeadshot ? 2.15 : 1.65),
        bot.pos.z,
        amount,
        isHeadshot,
        willKill,
      );
      if (willKill) {
        this.hitMarker = 'kill';
        this.hitMarkerTimer = 0.3;
        this.hitstopTimer = 0.04;
        this.sound.playKillConfirm();
      } else {
        this.hitMarker = isHeadshot ? 'headshot' : 'hit';
        this.hitMarkerTimer = 0.16;
        this.sound.playHitMarker(isHeadshot);
      }
    }

    if (bot.hp <= 0) {
      if (bot.isAlly) {
        // Enter 15-second Knocked Down crawl state so player can Revive+!
        bot.hp = 1;
        bot.knocked = true;
        bot.bleedoutTimer = KNOCKDOWN_DURATION_SEC;
        this.sound.playKnockdown();
        this.pushKillFeed(attackerName, bot.name, 'KNOCKED', false, false, true);
        this.showToast(`${bot.name} KNOCKED DOWN! REVIVE (15s)`);
        return;
      }

      bot.hp = 0;
      bot.alive = false;
      bot.rig.root.visible = false;
      this.spawnBurst(bot.pos.x, bot.pos.y + 1.1, bot.pos.z, 0xf97316, 16, 9);
      this.pushKillFeed(attackerName, bot.name, weaponName, isPlayerAttacker, false);

      this.spawnLootCrate(bot.pos.x + 0.6, bot.pos.y, bot.pos.z, 'medkit');
      this.spawnLootCrate(bot.pos.x - 0.6, bot.pos.y, bot.pos.z, Math.random() > 0.35 ? 'coin' : 'ammo');

      if (isPlayerAttacker) {
        this.kills++;
        this.coinsEarned += 65;
        this.showToast(`ELIMINATED ${bot.name} (+65 COINS)`);
      }

      this.recountAlive();
    }
  }

  private damagePlayer(amount: number, attackerPos: THREE.Vector3 | null, sourceLabel: string, weaponLabel: string): void {
    if (this.phase !== 'playing') return;

    if (this.knockedDown) {
      this.bleedoutTimer = Math.max(0, this.bleedoutTimer - amount * 0.08);
      return;
    }

    if (this.shieldActive > 0 && attackerPos !== null) {
      this.sound.playShieldDeflect();
      this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z, 0x67e8f9, 5, 5);
      return;
    }

    let remaining = amount;
    if (attackerPos !== null) {
      // Apply Helmet / Vest Level 1-3 mitigation; tougher higher-level enemies land more headshots!
      const isHeadHit = Math.random() < this.botDifficulty.headshotChance;
      if (isHeadHit) remaining *= 1.45;
      remaining *= computeGearDamageFactor(this.helmetLevel, this.vestLevel, isHeadHit);
      if (this.playerArmor > 0) {
        const absorbed = Math.min(this.playerArmor, remaining * 0.42);
        this.playerArmor -= absorbed;
        remaining -= absorbed;
      }
    }

    this.playerHp = Math.max(0, this.playerHp - remaining);
    this.cameraShake = Math.min(0.5, this.cameraShake + 0.14);

    if (attackerPos !== null) {
      this.sound.playPlayerHit();
      const dx = attackerPos.x - this.playerPos.x;
      const dz = attackerPos.z - this.playerPos.z;
      const worldAngle = Math.atan2(-dx, -dz);
      this.damageIndicatorAngle = worldAngle - this.playerYaw;
      this.damageIndicatorTimer = 0.75;
    }

    if (this.playerHp <= 0) {
      const aliveAlly = this.bots.find((b) => b.isAlly && b.alive && !b.knocked);
      if (aliveAlly) {
        this.knockedDown = true;
        this.crouching = false;
        this.scoped = false;
        this.fireHeld = false;
        this.bleedoutTimer = KNOCKDOWN_DURATION_SEC;
        this.playerHp = 1;
        this.sound.playKnockdown();
        this.pushKillFeed(sourceLabel, this.profile.name, 'KNOCKED', false, true);
        this.showToast(`KNOCKED DOWN! ${aliveAlly.name} COMING TO REVIVE!`);
        return;
      }
      this.pushKillFeed(sourceLabel, this.profile.name, weaponLabel, false, true);
      this.finishMatch(false);
    }
  }

  private recountAlive(): void {
    let enemiesAlive = 0;
    let alliesAlive = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      if (b.isAlly) alliesAlive++;
      else enemiesAlive++;
    }
    this.aliveCount = enemiesAlive + alliesAlive + (this.playerHp > 0 ? 1 : 0);
    if (this.phase === 'playing' && enemiesAlive === 0 && this.playerHp > 0) {
      this.finishMatch(true);
    }
  }

  private finishMatch(won: boolean): void {
    if (this.phase !== 'playing') return;
    this.phase = won ? 'victory' : 'defeat';
    document.body.dataset.state = 'gameover';
    this.lobbyPodium.group.visible = true;
    this.fireHeld = false;
    this.scoped = false;
    this.activeEmote = won ? 'dance' : null;
    this.emoteTimer = won ? 4.0 : 0;
    this.emoteElapsed = 0;
    this.sound.stopShieldHum();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const placement = won ? 1 : Math.min(TOTAL_MATCH_PLAYERS, this.aliveCount);
    const survivalBonusCoins = Math.floor(this.matchTime * 1.1);
    const booyahBonus = won ? 280 : Math.max(0, (TOTAL_MATCH_PLAYERS - placement) * 4);
    const totalCoins = this.coinsEarned + survivalBonusCoins + booyahBonus;

    const outcome = applyMatchOutcome(this.profile, {
      won,
      placement,
      kills: this.kills,
      survivalSec: this.matchTime,
      coinsEarned: totalCoins,
    });

    if (won) this.sound.playVictory();
    else this.sound.playDefeat();

    this.callbacks.onMatchEnd({
      won,
      placement,
      totalPlayers: TOTAL_MATCH_PLAYERS,
      kills: this.kills,
      damageDealt: this.damageDealt,
      survivalSec: this.matchTime,
      coinsEarned: totalCoins,
      rpDelta: outcome.rpDelta,
      newRp: outcome.newRp,
      xpEarned: outcome.xpEarned,
      previousLevel: outcome.previousLevel,
      newLevel: outcome.newLevel,
      leveledUp: outcome.leveledUp,
      previousRank: outcome.previousRank,
      newRank: outcome.newRank,
    });
  }

  // Update Sub-systems
  private updateZone(dt: number): void {
    const phaseCfg = ZONE_PHASES[Math.min(this.zonePhase, ZONE_PHASES.length - 1)];
    this.zoneTimer -= dt;

    if (!this.zoneShrinking) {
      if (this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneTimer = phaseCfg.shrink;
        this.zoneStartRadius = this.zoneRadius;
        this.showToast(`ENERGY ZONE PHASE ${this.zonePhase + 1} SHRINKING`);
      }
    } else {
      const t = Math.max(0, Math.min(1, 1 - this.zoneTimer / phaseCfg.shrink));
      this.zoneRadius = THREE.MathUtils.lerp(this.zoneStartRadius, this.nextZoneRadius, t);
      this.zoneCenter.lerp(this.nextZoneCenter, dt * 0.25);

      if (this.zoneTimer <= 0) {
        this.zoneShrinking = false;
        this.zonePhase = Math.min(ZONE_PHASES.length - 1, this.zonePhase + 1);
        const nextCfg = ZONE_PHASES[this.zonePhase];
        this.zoneTimer = nextCfg.wait;
        this.nextZoneRadius = nextCfg.targetRadius;
        // Shift next safe zone slightly inside current circle
        const shiftMax = Math.max(0, (this.zoneRadius - this.nextZoneRadius) * 0.4);
        this.nextZoneCenter.set(
          this.zoneCenter.x + (Math.random() - 0.5) * 2 * shiftMax,
          this.zoneCenter.y + (Math.random() - 0.5) * 2 * shiftMax,
        );
      }
    }

    this.updateZoneVisuals();

    // Check player & bots outside Energy Zone
    const pDist = Math.hypot(this.playerPos.x - this.zoneCenter.x, this.playerPos.z - this.zoneCenter.y);
    const playerOutside = pDist > this.zoneRadius;
    if (playerOutside) {
      this.sound.playZoneAlarm();
      this.zoneDamageAccum += phaseCfg.dps * dt;
      if (this.zoneDamageAccum >= 1) {
        const dmg = Math.floor(this.zoneDamageAccum);
        this.zoneDamageAccum -= dmg;
        this.damagePlayer(dmg, null, 'Energy Zone', 'ZONE');
      }
    }

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      const bd = Math.hypot(b.pos.x - this.zoneCenter.x, b.pos.z - this.zoneCenter.y);
      if (bd > this.zoneRadius) {
        b.hp -= phaseCfg.dps * 0.9 * dt;
        if (b.hp <= 0) {
          this.damageBot(b, 1, 'Energy Zone', 'ZONE', false);
        }
      }
    }
  }

  private updateZoneVisuals(): void {
    const r = Math.max(0.5, this.zoneRadius);
    this.world.zoneMesh.position.set(this.zoneCenter.x, 44, this.zoneCenter.y);
    this.world.zoneMesh.scale.set(r, 1, r);

    this.world.zoneTopRing.position.set(this.zoneCenter.x, 1.8, this.zoneCenter.y);
    this.world.zoneTopRing.scale.set(r, r, 1);

    // Shift color from electric blue to danger crimson when shrinking
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 5.2);
    if (this.zoneShrinking) {
      this.world.zoneMat.color.setHex(0xef4444);
      this.world.zoneMat.opacity = 0.24 + pulse * 0.1;
      this.world.zoneTopRingMat.color.setHex(0xf87171);
    } else {
      this.world.zoneMat.color.setHex(0x06b6d4);
      this.world.zoneMat.opacity = 0.2 + pulse * 0.05;
      this.world.zoneTopRingMat.color.setHex(0x38bdf8);
    }

    this.world.nextZoneRing.position.set(this.nextZoneCenter.x, 0.28, this.nextZoneCenter.y);
    this.world.nextZoneRing.scale.set(Math.max(1, this.nextZoneRadius), Math.max(1, this.nextZoneRadius), 1);
  }

  private updatePlaneFlight(dt: number): void {
    if (this.planeProgress >= 1.15) {
      this.plane.group.visible = false;
      return;
    }
    this.planeProgress += dt / 30.0;
    this.plane.group.visible = this.planeProgress < 1.08;
    const clampedP = Math.min(1.08, this.planeProgress);
    this.plane.group.position.lerpVectors(this.planeStart, this.planeEnd, clampedP);
    this.plane.group.lookAt(this.planeEnd);
    this.plane.props.forEach((prop) => {
      prop.rotation.z += dt * 36;
    });
  }

  private updatePlayer(dt: number): void {
    // Advance C-130 transport plane even after player ejects so remaining enemies jump!
    if (this.inPlane || this.plane.group.visible) {
      this.updatePlaneFlight(dt);
    }

    // Handle dramatic C-130 Aeroplane Drop Intro before player jumps!
    if (this.inPlane) {
      this.playerPos.copy(this.plane.group.position);
      this.playerRig.root.visible = false;
      this.fpsView.group.visible = false;

      // Sweeping aerial chase camera behind the Tricolor tail fin showcasing all 70 players jumping!
      _v1.subVectors(this.planeEnd, this.planeStart).normalize();
      _camDesired
        .copy(this.plane.group.position)
        .addScaledVector(_v1, -29)
        .add(new THREE.Vector3(7, 13, 0));
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      _camLook.copy(this.plane.group.position).add(new THREE.Vector3(0, -14, 0)).addScaledVector(_v1, 24);
      this.camera.lookAt(_camLook);
      this.skyDome.position.copy(this.camera.position);

      if (this.planeProgress >= 0.96) {
        this.ejectFromPlane();
      }
      return;
    }

    // Cooldowns & timers
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashActive > 0) {
      this.dashActive = Math.max(0, this.dashActive - dt);
      if (Math.random() < 0.45) {
        this.spawnBurst(this.playerPos.x, this.playerPos.y + 0.5, this.playerPos.z, 0x38bdf8, 1, 2.5, 0);
      }
    }
    if (this.shieldCooldown > 0) this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    if (this.shieldActive > 0) {
      this.shieldActive = Math.max(0, this.shieldActive - dt);
      if (this.shieldActive <= 0) {
        this.playerRig.shieldDome.visible = false;
        this.sound.stopShieldHum();
      }
    }
    if (this.droneCooldown > 0) this.droneCooldown = Math.max(0, this.droneCooldown - dt);
    if (this.allyRallyTimer > 0) this.allyRallyTimer = Math.max(0, this.allyRallyTimer - dt);
    if (this.squadCalloutTimer > 0) {
      this.squadCalloutTimer -= dt;
      if (this.squadCalloutTimer <= 0) this.squadCallout = null;
    }

    // Handle Player Knockdown bleedout timer
    if (this.knockedDown) {
      this.bleedoutTimer -= dt;
      const nearestAlly = this.bots.find((b) => b.isAlly && b.alive && !b.knocked);
      if (!nearestAlly || this.bleedoutTimer <= 0) {
        this.knockedDown = false;
        this.playerHp = 0;
        this.pushKillFeed('Bleedout', this.profile.name, 'ELIM', false, true);
        this.finishMatch(false);
        return;
      }
    }

    // Find closest Knocked Down teammate for Revive+ prompt
    let closestDown: BotEntity | null = null;
    let closestDownDist = 6.0;
    for (const b of this.bots) {
      if (!b.isAlly || !b.alive || !b.knocked) continue;
      const d = b.pos.distanceTo(this.playerPos);
      if (d < closestDownDist) {
        closestDownDist = d;
        closestDown = b;
      }
    }
    this.reviveTargetId = closestDown ? closestDown.id : null;
    if (closestDown && this.reviveHeld && !this.knockedDown) {
      this.reviveProgress += dt / REVIVE_DURATION_SEC;
      if (this.reviveProgress >= 1) {
        closestDown.knocked = false;
        closestDown.hp = 65;
        closestDown.bleedoutTimer = 0;
        this.reviveProgress = 0;
        this.reviveHeld = false;
        this.sound.playRevive();
        this.pushKillFeed(this.profile.name, closestDown.name, 'REVIVE+', true, false, true);
        this.showToast(`REVIVED ${closestDown.name}!`);
        this.spawnBurst(closestDown.pos.x, closestDown.pos.y + 1.0, closestDown.pos.z, 0x4ade80, 12, 6);
      }
    } else if (!closestDown || !this.reviveHeld) {
      this.reviveProgress = 0;
    }

    // Reloading
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const cfg = getEffectiveWeaponStats(
          this.activeWeapon,
          this.profile.weaponLevels[this.activeWeapon],
          this.profile.equippedGunSkins[this.activeWeapon],
        );
        const needed = cfg.magSize - this.ammoInMag[this.activeWeapon];
        const take = Math.min(needed, this.reserveAmmo[this.activeWeapon]);
        this.ammoInMag[this.activeWeapon] += take;
        this.reserveAmmo[this.activeWeapon] -= take;
        this.reloading = false;
      }
    }

    // Continuous auto-fire when holding Fire button
    if (this.fireHeld && this.fireCooldown <= 0 && !this.knockedDown) {
      this.tryPlayerShoot();
    }

    // Combine keyboard + mobile virtual joystick
    let moveX = this.moveInput.x;
    let moveZ = this.moveInput.y;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const isSprintingNow = !this.crouching && !this.knockedDown && (this.sprinting || Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']));
    // ~35% slower tactical Free Fire movement pacing
    const baseSpeed = this.parachuting
      ? this.parachuteStage === 'freefall'
        ? 11.2
        : 8.6
      : this.knockedDown
      ? 2.0
      : this.crouching
      ? 3.4
      : this.scoped
      ? 3.6
      : isSprintingNow
      ? 8.9
      : 6.1;
    const speed = this.dashActive > 0 && !this.knockedDown && !this.parachuting ? baseSpeed * 1.95 : baseSpeed;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const worldVX = (-sinY * -moveZ + cosY * moveX) * speed;
    const worldVZ = (-cosY * -moveZ - sinY * moveX) * speed;
    this.playerPos.x += worldVX * dt;
    this.playerPos.z += worldVZ * dt;
    this.currentSpeed = Math.hypot(worldVX, worldVZ);

    this.world.resolveActorCollision(this.playerPos, 0.62, this.playerPos.y);

    const groundY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
    if (this.parachuting) {
      const altAboveGround = this.playerPos.y - groundY;
      // Stage 2: Automatically deploy parachute at 50% altitude (~42m)
      if (this.parachuteStage === 'freefall' && altAboveGround <= 42) {
        this.parachuteStage = 'gliding';
        this.fastDropHeld = false;
        this.sound.playDash();
        this.showToast('PARACHUTE AUTO-OPENED • GLIDE TO COVER!');
      }
      const descendSpeed =
        this.parachuteStage === 'freefall'
          ? this.fastDropHeld || this.keys['Space']
            ? 18.5
            : 15.2
          : this.fastDropHeld || this.keys['Space']
          ? 8.6
          : 6.0;
      this.playerPos.y -= descendSpeed * dt;
      this.isGrounded = false;
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVelY = 0;
        this.isGrounded = true;
        this.parachuting = false;
        this.parachuteStage = 'none';
        this.fastDropHeld = false;
        this.cameraShake = 0.22;
        this.showToast(`LANDED AT ${this.getZoneNameAt(this.playerPos.x, this.playerPos.z).toUpperCase()}!`);
        this.spawnBurst(this.playerPos.x, this.playerPos.y + 0.15, this.playerPos.z, 0xd6d3d1, 10, 6);
      }
    } else if (this.playerPos.y > groundY || this.playerVelY > 0) {
      this.playerVelY -= 26 * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVelY = 0;
        this.isGrounded = true;
      } else {
        this.isGrounded = false;
      }
    } else {
      this.playerPos.y = groundY;
      this.playerVelY = 0;
      this.isGrounded = true;
    }

    if (this.currentSpeed > 0.6 && this.activeEmote) {
      this.activeEmote = null;
      this.emoteTimer = 0;
    }

    // Update rig transform & animations
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRecoil = THREE.MathUtils.damp(this.playerRecoil, 0, 12, dt);
    this.playerRig.animate(
      this.elapsed,
      this.currentSpeed,
      this.isGrounded,
      this.playerRecoil,
      this.activeEmote,
      this.emoteElapsed,
      {
        crouching: this.crouching,
        knocked: this.knockedDown,
        parachuting: this.parachuting && this.parachuteStage === 'gliding',
        freefall: this.parachuting && this.parachuteStage === 'freefall',
      },
    );

    if (this.playerFlashTimer > 0) {
      this.playerFlashTimer -= dt;
      this.playerRig.muzzleFlash.visible = this.cameraMode === 'tps';
      this.fpsView.flash.visible = this.cameraMode === 'fps' && !this.scoped;
    } else {
      this.playerRig.muzzleFlash.visible = false;
      this.fpsView.flash.visible = false;
    }

    // Update directional sun shadow camera to track player tightly
    this.sunLight.position.set(this.playerPos.x + 48, 82, this.playerPos.z + 36);
    this.sunLight.target.position.copy(this.playerPos);

    // Update camera smoothly (TPS / FPS + Scope FOV + Shake)
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 10, dt);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.6;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.6;

    const weaponCfg = getEffectiveWeaponStats(
      this.activeWeapon,
      this.profile.weaponLevels[this.activeWeapon],
      this.profile.equippedGunSkins[this.activeWeapon],
    );
    const targetFov = this.scoped
      ? weaponCfg.scopedFov
      : this.dashActive > 0
      ? 80
      : isSprintingNow && this.currentSpeed > 10
      ? 73
      : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Keep sky dome centered on camera so the horizon stays infinite during skydiving & combat
    this.skyDome.position.copy(this.camera.position);

    const crouchEyeDrop = this.knockedDown ? 0.92 : this.crouching ? 0.42 : 0;
    if (this.parachuting) {
      // Dramatic skydive chase camera: closer head-first view in freefall, wide canopy view while gliding
      this.fpsView.group.visible = false;
      this.playerRig.root.visible = true;
      const isFreefall = this.parachuteStage === 'freefall';
      const diveDist = isFreefall ? 6.8 : 10.6;
      _camLook.set(this.playerPos.x, this.playerPos.y + (isFreefall ? -0.4 : 2.35), this.playerPos.z);
      _camDesired.set(
        this.playerPos.x + sinY * diveDist,
        this.playerPos.y + (isFreefall ? 2.6 : 4.8),
        this.playerPos.z + cosY * diveDist,
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
      this.camera.position.x += shakeX * 0.4;
      this.camera.position.y += shakeY * 0.4;
      this.camera.lookAt(_camLook);
    } else if (this.cameraMode === 'fps') {
      this.fpsView.group.visible = !this.scoped && !this.knockedDown;
      this.camera.position.set(
        this.playerPos.x + shakeX * 0.3,
        this.playerPos.y + 1.72 - crouchEyeDrop + shakeY * 0.3,
        this.playerPos.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.playerYaw;
      this.camera.rotation.x = this.playerPitch + this.playerRecoil * 0.45;
      this.camera.rotation.z = 0;

      // Subtle weapon sway
      const bob = Math.sin(this.elapsed * 9) * Math.min(0.015, this.currentSpeed * 0.0014);
      this.fpsView.group.position.set(bob, Math.abs(bob) * 0.7 - this.playerRecoil * 0.12, this.playerRecoil * 0.28);
    } else {
      // TPS over-the-shoulder chase camera with wall pull-in collision
      const shoulderOffset = this.scoped ? 0.55 : 0.95;
      const dist = this.scoped ? 2.1 : this.knockedDown ? 4.4 : 5.4;
      const heightOffset = (this.scoped ? 1.88 : 2.38) - crouchEyeDrop * 0.75;

      _camLook.set(
        this.playerPos.x + cosY * shoulderOffset,
        this.playerPos.y + 1.65 - crouchEyeDrop * 0.8,
        this.playerPos.z - sinY * shoulderOffset,
      );

      _camDesired.set(
        _camLook.x + sinY * Math.cos(this.playerPitch) * dist,
        _camLook.y + heightOffset - 1.5 - Math.sin(this.playerPitch) * dist * 0.85,
        _camLook.z + cosY * Math.cos(this.playerPitch) * dist,
      );
      _camDesired.y = Math.max(0.55, _camDesired.y);

      // Raycast from player shoulder to desired camera to prevent clipping inside walls
      _rayDir.copy(_camDesired).sub(_camLook);
      const maxCamDist = _rayDir.length();
      if (maxCamDist > 0.1) {
        _rayDir.divideScalar(maxCamDist);
        const wallHit = this.world.raycastSolids(_camLook, _rayDir, maxCamDist);
        if (wallHit !== null) {
          _camDesired.copy(_camLook).addScaledVector(_rayDir, Math.max(0.65, wallHit - 0.35));
        }
      }

      this.camera.position.lerp(_camDesired, 1 - Math.exp(-18 * dt));
      this.camera.position.x += shakeX;
      this.camera.position.y += shakeY;

      // Look forward through crosshair aim vector
      _v1.set(
        _camLook.x - sinY * Math.cos(this.playerPitch) * 32,
        _camLook.y + Math.sin(this.playerPitch) * 32,
        _camLook.z - cosY * Math.cos(this.playerPitch) * 32,
      );
      this.camera.lookAt(_v1);
    }
  }

  private updateBots(dt: number): void {
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;

      if (b.fireCooldown > 0) b.fireCooldown -= dt;
      if (b.radarRevealTimer > 0) b.radarRevealTimer -= dt;
      if (b.coverTimer > 0) b.coverTimer -= dt;
      b.recoil = THREE.MathUtils.damp(b.recoil, 0, 10, dt);

      // Handle 70-player staggered C-130 eject & 2-stage skydiving!
      if (b.airState === 'plane') {
        if (!b.isAlly && this.planeProgress >= b.jumpAtProgress) {
          b.airState = 'freefall';
          const p = this.plane.group.position;
          b.pos.set(p.x + (Math.random() - 0.5) * 4, p.y - 3.5, p.z + (Math.random() - 0.5) * 4);
          b.yaw = Math.atan2(-(b.dropTarget.x - b.pos.x), -(b.dropTarget.z - b.pos.z));
          b.rig.root.visible = true;
          b.rig.root.position.copy(b.pos);
        } else {
          b.rig.root.visible = false;
          continue;
        }
      }

      if (b.airState === 'freefall' || b.airState === 'gliding') {
        const gY = this.world.getGroundHeight(b.pos.x, b.pos.z, b.pos.y);
        const alt = b.pos.y - gY;
        if (b.airState === 'freefall' && alt <= 42) {
          b.airState = 'gliding';
        }
        const tx = b.dropTarget.x - b.pos.x;
        const tz = b.dropTarget.z - b.pos.z;
        const td = Math.hypot(tx, tz);
        const horizSpd = b.airState === 'freefall' ? 11.5 : 8.2;
        if (td > 1.5) {
          b.pos.x += (tx / td) * horizSpd * dt;
          b.pos.z += (tz / td) * horizSpd * dt;
          b.yaw = this.lerpAngle(b.yaw, Math.atan2(-tx, -tz), Math.min(1, dt * 4));
        }
        b.pos.y -= (b.airState === 'freefall' ? 14.5 : 6.2) * dt;
        if (b.pos.y <= gY) {
          b.pos.y = gY;
          b.airState = 'ground';
        }
        b.rig.root.position.copy(b.pos);
        b.rig.root.rotation.y = b.yaw;
        const distToCam = b.pos.distanceTo(this.camera.position);
        b.rig.root.visible = distToCam < 220 || b.isAlly;
        if (b.rig.hpBarBg) b.rig.hpBarBg.visible = false;
        if (b.rig.root.visible && distToCam < 150) {
          b.rig.animate(this.elapsed + b.id, horizSpd, false, 0, null, 0, {
            parachuting: b.airState === 'gliding',
            freefall: b.airState === 'freefall',
          });
        }
        continue;
      }

      if (b.flashTimer > 0) {
        b.flashTimer -= dt;
        b.rig.muzzleFlash.visible = true;
      } else {
        b.rig.muzzleFlash.visible = false;
      }

      // Billboard HP bar toward camera ONLY when near enough to read (huge low-end win!)
      const distSqPlayer = b.pos.distanceToSquared(this.playerPos);
      if (b.rig.hpBarBg && b.rig.hpBarFill) {
        const ratio = b.knocked ? Math.max(0, b.bleedoutTimer / KNOCKDOWN_DURATION_SEC) : Math.max(0, b.hp / b.maxHp);
        const showBar = b.isAlly || ratio < 0.99 || distSqPlayer < 42 * 42;
        b.rig.hpBarBg.visible = showBar;
        if (showBar) {
          b.rig.hpBarBg.lookAt(this.camera.position);
          b.rig.hpBarFill.scale.x = Math.max(0.001, ratio);
          b.rig.hpBarFill.position.x = -(1 - ratio) * 0.36;
          (b.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(
            b.knocked ? 0xf59e0b : b.isAlly ? 0x22d3ee : b.isElite ? 0xf59e0b : 0xef4444,
          );
        }
      }

      // Knocked down ally crawl state + bleedout timer
      if (b.knocked) {
        b.bleedoutTimer -= dt;
        if (b.bleedoutTimer <= 0) {
          b.alive = false;
          b.knocked = false;
          b.hp = 0;
          b.rig.root.visible = false;
          this.pushKillFeed('Bleedout', b.name, 'ELIM', false, false, true);
          continue;
        }
        const dx = this.playerPos.x - b.pos.x;
        const dz = this.playerPos.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          b.pos.x += (dx / d) * 1.4 * dt;
          b.pos.z += (dz / d) * 1.4 * dt;
          b.yaw = this.lerpAngle(b.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 4));
          b.moveSpeed = 1.4;
        } else {
          b.moveSpeed = 0;
        }
        this.world.resolveActorCollision(b.pos, 0.58, b.pos.y);
        b.pos.y = THREE.MathUtils.damp(b.pos.y, this.world.getGroundHeight(b.pos.x, b.pos.z, b.pos.y), 14, dt);
        b.rig.root.position.copy(b.pos);
        b.rig.root.rotation.y = b.yaw;
        b.rig.animate(this.elapsed + b.id, b.moveSpeed, true, 0, null, 0, { knocked: true });
        continue;
      }

      // Ally rushes to auto-revive Knocked Down Player!
      if (b.isAlly && this.knockedDown) {
        const dx = this.playerPos.x - b.pos.x;
        const dz = this.playerPos.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        b.yaw = this.lerpAngle(b.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
        if (d > 2.2) {
          b.pos.x += (dx / d) * 5.5 * dt;
          b.pos.z += (dz / d) * 5.5 * dt;
          b.moveSpeed = 5.5;
        } else {
          b.moveSpeed = 0;
          this.reviveProgress += dt / 2.2;
          if (this.reviveProgress >= 1) {
            this.knockedDown = false;
            this.playerHp = 65;
            this.bleedoutTimer = 0;
            this.reviveProgress = 0;
            this.sound.playRevive();
            this.pushKillFeed(b.name, this.profile.name, 'REVIVE+', false, false, true);
            this.showToast(`${b.name} REVIVED YOU!`);
          }
        }
        this.world.resolveActorCollision(b.pos, 0.62, b.pos.y);
        b.pos.y = THREE.MathUtils.damp(b.pos.y, this.world.getGroundHeight(b.pos.x, b.pos.z, b.pos.y), 14, dt);
        b.rig.root.position.copy(b.pos);
        b.rig.root.rotation.y = b.yaw;
        b.rig.animate(this.elapsed + b.id, b.moveSpeed, true, 0);
        continue;
      }

      // Time-sliced Target Acquisition (eliminates O(N^2) LOS lag on low-RAM phones!)
      const diff = this.botDifficulty;
      const distToPlayer = Math.sqrt(distSqPlayer);
      b.aiScanTimer -= dt;
      if (b.aiScanTimer <= 0) {
        b.aiScanTimer = 0.38 + Math.random() * 0.28;
        let bestDistSq = diff.aggroRange * diff.aggroRange;
        let chosenIdx = -1;

        if (!b.isAlly && !this.knockedDown && !this.inPlane && !this.parachuting && distSqPlayer < bestDistSq) {
          if (this.hasLineOfSight(b.pos, this.playerPos)) {
            bestDistSq = distSqPlayer;
            chosenIdx = -2;
            b.lastSeenPlayerTime = this.elapsed;
          }
        }

        const otherRangeFactor = b.isAlly ? 1.0 : 0.85;
        for (let j = 0; j < this.bots.length; j++) {
          if (i === j) continue;
          const other = this.bots[j];
          if (!other.alive || other.knocked || other.airState !== 'ground') continue;
          if (b.isAlly && other.isAlly) continue;
          const dSq = b.pos.distanceToSquared(other.pos);
          if (dSq < bestDistSq * otherRangeFactor) {
            if (this.hasLineOfSight(b.pos, other.pos)) {
              bestDistSq = dSq;
              chosenIdx = j;
            }
          }
        }
        b.cachedTargetIdx = chosenIdx;
      }

      let targetPos: THREE.Vector3 | null = null;
      let targetIsPlayer = false;
      let targetBot: BotEntity | null = null;
      if (b.cachedTargetIdx === -2) {
        if (!b.isAlly && !this.knockedDown && !this.inPlane && !this.parachuting && distToPlayer < diff.aggroRange * 1.15) {
          targetPos = this.playerPos;
          targetIsPlayer = true;
        } else {
          b.cachedTargetIdx = -1;
        }
      } else if (b.cachedTargetIdx >= 0 && b.cachedTargetIdx < this.bots.length) {
        const cand = this.bots[b.cachedTargetIdx];
        if (cand && cand.alive && !cand.knocked && cand.airState === 'ground') {
          targetPos = cand.pos;
          targetBot = cand;
        } else {
          b.cachedTargetIdx = -1;
        }
      }

      const zoneDist = Math.hypot(b.pos.x - this.zoneCenter.x, b.pos.z - this.zoneCenter.y);
      const outsideSafe = zoneDist > this.zoneRadius * 0.86;

      b.decisionTimer -= dt;
      if (outsideSafe) {
        b.targetPos.set(this.zoneCenter.x + (Math.random() - 0.5) * 14, 0, this.zoneCenter.y + (Math.random() - 0.5) * 14);
      } else if (b.isAlly && (this.allyRallyTimer > 0 || distToPlayer > 18 || !targetPos)) {
        const ang = (b.id % 2 === 0 ? 1 : -1) * 0.9 + this.playerYaw;
        b.targetPos.set(this.playerPos.x + Math.cos(ang) * 5.2, 0, this.playerPos.z + Math.sin(ang) * 5.2);
      } else if (b.hp < 38 && b.coverTimer <= 0 && this.world.coverPoints.length > 0) {
        let bestCover = this.world.coverPoints[0];
        let bestCoverD = 999999;
        for (let c = 0; c < this.world.coverPoints.length; c++) {
          const cp = this.world.coverPoints[c];
          const cd = cp.distanceToSquared(b.pos);
          if (cd < bestCoverD && Math.hypot(cp.x - this.zoneCenter.x, cp.z - this.zoneCenter.y) < this.zoneRadius * 0.9) {
            bestCoverD = cd;
            bestCover = cp;
          }
        }
        b.targetPos.copy(bestCover);
        b.coverTimer = 4.5;
      } else if (b.decisionTimer <= 0) {
        b.decisionTimer = 1.6 + Math.random() * 2.0;
        b.strafeDir = Math.random() > 0.5 ? 1 : -1;
        if (!targetPos) {
          const rad = Math.random() * Math.max(8, this.zoneRadius * 0.72);
          const ang = Math.random() * Math.PI * 2;
          b.targetPos.set(this.zoneCenter.x + Math.cos(ang) * rad, 0, this.zoneCenter.y + Math.sin(ang) * rad);
        }
      }

      let moveX = 0;
      let moveZ = 0;
      if (targetPos && !outsideSafe && !(b.isAlly && this.allyRallyTimer > 0 && distToPlayer > 12)) {
        const dx = targetPos.x - b.pos.x;
        const dz = targetPos.z - b.pos.z;
        const desiredYaw = Math.atan2(-dx, -dz);
        b.yaw = this.lerpAngle(b.yaw, desiredYaw, Math.min(1, dt * 8));

        const d = Math.hypot(dx, dz);
        const dirX = dx / Math.max(0.01, d);
        const dirZ = dz / Math.max(0.01, d);
        const rightX = -dirZ * b.strafeDir;
        const rightZ = dirX * b.strafeDir;

        if (b.hp < 38) {
          moveX = b.targetPos.x - b.pos.x;
          moveZ = b.targetPos.z - b.pos.z;
        } else if (d > 26) {
          moveX = dirX * 0.8 + rightX * 0.35;
          moveZ = dirZ * 0.8 + rightZ * 0.35;
        } else if (d < 10) {
          moveX = -dirX * 0.5 + rightX * 0.75;
          moveZ = -dirZ * 0.5 + rightZ * 0.75;
        } else {
          moveX = rightX;
          moveZ = rightZ;
        }

        if (b.fireCooldown <= 0) {
          const eliteSpeedBonus = b.isElite ? 0.86 : 1.0;
          const baseCd = b.weapon === 'sniper' ? 2.25 + Math.random() * 0.8 : b.weapon === 'shotgun' ? 1.25 + Math.random() * 0.45 : 0.58 + Math.random() * 0.38;
          b.fireCooldown = Math.max(0.18, baseCd * diff.fireIntervalFactor * eliteSpeedBonus);
          b.recoil = 0.12;
          b.flashTimer = 0.06;
          if (!b.isAlly) b.radarRevealTimer = 2.6;

          const start = _v1.set(b.pos.x, b.pos.y + 1.45, b.pos.z);
          const inaccuracy = (b.weapon === 'sniper' ? 1.1 : 1.6) * diff.inaccuracyFactor * (b.isElite ? 0.82 : 1.0);
          const end = _v2.set(
            targetPos.x + (Math.random() - 0.5) * inaccuracy * 2,
            targetPos.y + 1.15 + (Math.random() - 0.5) * 0.65,
            targetPos.z + (Math.random() - 0.5) * inaccuracy * 2,
          );
          if (distToPlayer < 120) {
            const tracerColor = b.isAlly
              ? getGunSkinById(b.gunSkinId, b.weapon).tracerColor
              : b.isElite ? 0xf59e0b : 0xfb7185;
            this.spawnTracer(start, end, tracerColor, b.weapon === 'sniper' ? 1.3 : 0.9);
          }

          if (distToPlayer < 75) {
            const vol = Math.max(0.03, (1 - distToPlayer / 75) * 0.14);
            if (b.weapon === 'sniper') this.sound.playSniperShot(vol);
            else if (b.weapon === 'shotgun') this.sound.playShotgunShot(vol);
            else this.sound.playArShot(vol);
          }

          const hitChance = targetIsPlayer
            ? Math.max(0.18, Math.min(0.88, (diff.hitChanceBase + (b.isElite ? 0.08 : 0)) - d * 0.0042))
            : b.isAlly ? 0.44 : 0.36;
          if (Math.random() < hitChance) {
            const baseDmg = b.weapon === 'sniper' ? 13 : b.weapon === 'shotgun' ? 11 : 6;
            const dmg = baseDmg * diff.damageMultiplier * (b.isElite ? 1.2 : 1.0);
            if (targetIsPlayer) {
              this.damagePlayer(dmg, b.pos, b.name, b.weapon === 'sniper' ? 'AWM' : b.weapon === 'shotgun' ? 'M1887' : 'AR');
            } else if (targetBot) {
              this.damageBot(targetBot, dmg * 0.95, b.name, b.weapon === 'sniper' ? 'AWM' : 'AR', false);
            }
          }
        }
      } else {
        const dx = b.targetPos.x - b.pos.x;
        const dz = b.targetPos.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.5) {
          moveX = dx / d;
          moveZ = dz / d;
          b.yaw = this.lerpAngle(b.yaw, Math.atan2(-moveX, -moveZ), Math.min(1, dt * 6));
        }
      }

      const mLen = Math.hypot(moveX, moveZ);
      const spd = outsideSafe ? 5.6 : b.isAlly && distToPlayer > 16 ? 5.9 : b.isAlly ? 4.0 : diff.strafeSpeed;
      if (mLen > 0.05) {
        b.pos.x += (moveX / mLen) * spd * dt;
        b.pos.z += (moveZ / mLen) * spd * dt;
        b.moveSpeed = spd;
      } else {
        b.moveSpeed = 0;
      }

      // Distance-based LOD & collision throttling for silky zero-hang 70-player battles!
      const distToCamSq = b.pos.distanceToSquared(this.camera.position);
      const farBot = !b.isAlly && distToCamSq > 95 * 95;
      if (!farBot || (i + this.tickCount) % 3 === 0) {
        this.world.resolveActorCollision(b.pos, 0.62, b.pos.y);
        const groundY = this.world.getGroundHeight(b.pos.x, b.pos.z, b.pos.y);
        b.pos.y = THREE.MathUtils.damp(b.pos.y, groundY, 14, dt);
      }

      const cullDist = this.isLowEndDevice ? 125 : 160;
      if (distToCamSq > cullDist * cullDist && !b.isAlly) {
        b.rig.root.visible = false;
      } else {
        b.rig.root.visible = true;
        b.rig.root.position.copy(b.pos);
        b.rig.root.rotation.y = b.yaw;
        const animDist = this.isLowEndDevice ? 68 : 92;
        if (distToCamSq < animDist * animDist || b.isAlly) {
          b.rig.animate(this.elapsed + b.id, b.moveSpeed, true, b.recoil);
        }
      }
    }
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    _rayOrigin.set(from.x, from.y + 1.5, from.z);
    _rayDir.set(to.x - from.x, to.y + 1.2 - _rayOrigin.y, to.z - from.z);
    const dist = _rayDir.length();
    if (dist < 0.2) return true;
    _rayDir.divideScalar(dist);
    return this.world.raycastSolids(_rayOrigin, _rayDir, dist - 0.5) === null;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  private updateDroneAndMissiles(dt: number): void {
    if (this.droneActive > 0) {
      this.droneActive = Math.max(0, this.droneActive - dt);
      // Spin rotors
      this.droneMesh.traverse((child) => {
        if (child.name === 'rotor') child.rotation.y += dt * 28;
      });
      // Swoop smoothly above target
      _v1.set(this.droneTarget.x, this.droneTarget.y + 19, this.droneTarget.z);
      this.droneMesh.position.lerp(_v1, 1 - Math.exp(-3.8 * dt));
      this.droneMesh.lookAt(this.droneTarget.x, this.droneMesh.position.y, this.droneTarget.z);

      this.droneFireTimer -= dt;
      if (this.droneMissilesLeft > 0 && this.droneFireTimer <= 0) {
        this.droneMissilesLeft--;
        this.droneFireTimer = 0.48;
        const mTarget = new THREE.Vector3(
          this.droneTarget.x + (Math.random() - 0.5) * 9,
          0,
          this.droneTarget.z + (Math.random() - 0.5) * 9,
        );
        mTarget.y = this.world.getGroundHeight(mTarget.x, mTarget.z, 2);
        const missile = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xf97316 }),
        );
        missile.position.copy(this.droneMesh.position);
        this.scene.add(missile);
        this.missiles.push({ mesh: missile, target: mTarget, speed: 34 });
      }

      if (this.droneActive <= 0) {
        this.droneMesh.visible = false;
      }
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      _v1.copy(m.target).sub(m.mesh.position);
      const d = _v1.length();
      if (d < 1.2) {
        // Detonate!
        this.sound.playExplosion(0.45);
        this.cameraShake = Math.min(0.6, this.cameraShake + 0.28);
        this.spawnBurst(m.target.x, m.target.y + 0.8, m.target.z, 0xf97316, 20, 14);
        this.spawnShockwave(m.target.x, m.target.y, m.target.z, 11.5, 0xf59e0b);

        // Splash damage to nearby enemies
        for (let j = 0; j < this.bots.length; j++) {
          const b = this.bots[j];
          if (!b.alive) continue;
          const bd = b.pos.distanceTo(m.target);
          if (bd < 13.5) {
            const dmg = Math.round(92 * (1 - bd / 16));
            this.damageDealt += dmg;
            this.damageBot(b, dmg, this.profile.name, 'DRONE STRIKE', true, false);
          }
        }

        this.scene.remove(m.mesh);
        this.missiles.splice(i, 1);
      } else {
        m.mesh.position.addScaledVector(_v1.divideScalar(d), m.speed * dt);
      }
    }
  }

  private updateLoot(dt: number): void {
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const l = this.loots[i];
      l.mesh.rotation.y += dt * 1.4;
      l.mesh.position.y = l.baseY + Math.sin(this.elapsed * 2.8 + l.phase) * 0.14;

      if (this.phase === 'playing' && !this.inPlane && !this.parachuting) {
        const d = Math.hypot(l.pos.x - this.playerPos.x, l.pos.z - this.playerPos.z);
        if (d < 2.25 && Math.abs(l.pos.y - this.playerPos.y) < 2.4) {
          if (l.kind === 'medkit') {
            this.playerHp = Math.min(this.playerMaxHp, this.playerHp + l.value);
            this.sound.playLootPickup(true);
            this.showToast(`MEDKIT +${l.value} HP`);
          } else if (l.kind === 'weapon-ar' || l.kind === 'weapon-sniper' || l.kind === 'weapon-shotgun') {
            const wId: WeaponId = l.kind === 'weapon-sniper' ? 'sniper' : l.kind === 'weapon-shotgun' ? 'shotgun' : 'ar';
            this.reserveAmmo[wId] += wId === 'ar' ? 45 : wId === 'sniper' ? 10 : 12;
            this.switchWeapon(wId);
            this.sound.playLootPickup(false);
            this.showToast(wId === 'sniper' ? 'PICKED UP AWM SNIPER' : wId === 'shotgun' ? 'PICKED UP M1887 SHOTGUN' : 'PICKED UP AK47 / M4');
          } else if (l.kind === 'helmet-1' || l.kind === 'helmet-2' || l.kind === 'helmet-3') {
            const lvl = l.value;
            this.helmetLevel = Math.max(this.helmetLevel, lvl);
            this.playerArmor = Math.min(this.playerMaxArmor, this.playerArmor + lvl * 18);
            this.sound.playLootPickup(true);
            this.showToast(`EQUIPPED LEVEL ${lvl} HELMET`);
          } else if (l.kind === 'vest-1' || l.kind === 'vest-2' || l.kind === 'vest-3') {
            const lvl = l.value;
            this.vestLevel = Math.max(this.vestLevel, lvl);
            this.playerArmor = Math.min(this.playerMaxArmor, this.playerArmor + lvl * 26);
            this.sound.playLootPickup(true);
            this.showToast(`EQUIPPED LEVEL ${lvl} VEST`);
          } else if (l.kind === 'armor') {
            this.playerArmor = Math.min(this.playerMaxArmor, this.playerArmor + l.value);
            this.sound.playLootPickup(true);
            this.showToast(`ARMOR +${l.value}`);
          } else if (l.kind === 'coin') {
            this.coinsEarned += l.value;
            this.reserveAmmo.ar += 25;
            this.reserveAmmo.sniper += 4;
            this.sound.playLootPickup(false);
            this.showToast(`+${l.value} COINS & AMMO`);
          } else {
            this.reserveAmmo.ar += 45;
            this.reserveAmmo.sniper += 8;
            this.reserveAmmo.shotgun += 10;
            this.coinsEarned += 20;
            this.sound.playLootPickup(false);
            this.showToast('+AMMO & +20 COINS');
          }
          this.spawnBurst(l.pos.x, l.pos.y + 0.6, l.pos.z, l.kind === 'medkit' ? 0xef4444 : 0xfbbf24, 8, 5);
          this.scene.remove(l.mesh);
          this.loots.splice(i, 1);
        }
      }
    }
  }

  private updateFx(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const s = p.life / p.maxLife;
        p.mesh.scale.setScalar(s);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = s;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const progress = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(0.5 + progress * sw.maxRadius);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
      }
    }

    // Update spinning ejected shell casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
      } else {
        c.vel.y -= 14 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        if (c.mesh.position.y < 0.04) {
          c.mesh.position.y = 0.04;
          c.vel.y *= -0.35;
          c.vel.x *= 0.6;
          c.vel.z *= 0.6;
        }
        c.mesh.rotation.x += c.rotVel.x * dt;
        c.mesh.rotation.y += c.rotVel.y * dt;
      }
    }

    // Rise & decay floating hit-marker damage numbers
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const d = this.damagePopups[i];
      d.life -= dt;
      d.worldPos.y += dt * (d.isHeadshot ? 1.7 : 1.25);
      if (d.life <= 0) this.damagePopups.splice(i, 1);
    }

    // Expire UI feedback timers
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.damageIndicatorTimer > 0) {
      this.damageIndicatorTimer -= dt;
      if (this.damageIndicatorTimer <= 0) this.damageIndicatorAngle = null;
    }
    if (this.pickupToastTimer > 0) {
      this.pickupToastTimer -= dt;
      if (this.pickupToastTimer <= 0) this.pickupToast = null;
    }
    // Prune kill feed older than 5.5s
    this.killFeed = this.killFeed.filter((k) => this.elapsed - k.timestamp < 5.5);
  }

  private emitHudSnapshot(): void {
    const radarBlips: RadarBlip[] = [];
    const squadStatus: SquadHudMember[] = [];
    let reviveTargetName: string | null = null;

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) {
        if (b.isAlly) {
          squadStatus.push({
            uid: b.uid || `ally-${b.id}`,
            name: b.name,
            hp: 0,
            maxHp: b.maxHp,
            knocked: false,
            bleedoutSec: 0,
            alive: false,
            distanceM: 0,
          });
        }
        continue;
      }
      if (b.isAlly) {
        const distM = Math.round(b.pos.distanceTo(this.playerPos));
        radarBlips.push({ x: b.pos.x, z: b.pos.z, type: b.knocked ? 'ally-down' : 'ally' });
        squadStatus.push({
          uid: b.uid || `ally-${b.id}`,
          name: b.name,
          hp: Math.ceil(b.hp),
          maxHp: b.maxHp,
          knocked: b.knocked,
          bleedoutSec: Math.ceil(b.bleedoutTimer),
          alive: true,
          distanceM: distM,
        });
        if (b.id === this.reviveTargetId) reviveTargetName = b.name;
      } else if (b.radarRevealTimer > 0 || b.pos.distanceTo(this.playerPos) < 58) {
        radarBlips.push({ x: b.pos.x, z: b.pos.z, type: 'enemy' });
      }
    }
    for (let i = 0; i < this.loots.length; i++) {
      const l = this.loots[i];
      if (l.pos.distanceTo(this.playerPos) < 62) {
        const type: RadarBlip['type'] =
          l.kind === 'medkit'
            ? 'loot-med'
            : l.kind.startsWith('helmet-') || l.kind.startsWith('vest-') || l.kind.startsWith('weapon-')
            ? 'loot-gear'
            : 'loot-ammo';
        radarBlips.push({ x: l.pos.x, z: l.pos.z, type });
      }
    }
    if (this.inPlane) {
      radarBlips.push({ x: this.plane.group.position.x, z: this.plane.group.position.z, type: 'plane' });
    }
    if (this.droneActive > 0) {
      radarBlips.push({ x: this.droneTarget.x, z: this.droneTarget.z, type: 'drone' });
    }

    const cfg = getEffectiveWeaponStats(
      this.activeWeapon,
      this.profile.weaponLevels[this.activeWeapon],
      this.profile.equippedGunSkins[this.activeWeapon],
    );
    const inSafeZone = Math.hypot(this.playerPos.x - this.zoneCenter.x, this.playerPos.z - this.zoneCenter.y) <= this.zoneRadius;

    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.playerHp),
      maxHp: this.playerMaxHp,
      armor: Math.ceil(this.playerArmor),
      maxArmor: this.playerMaxArmor,
      helmetLevel: this.helmetLevel,
      vestLevel: this.vestLevel,
      aliveCount: this.aliveCount,
      totalPlayers: TOTAL_MATCH_PLAYERS,
      kills: this.kills,
      damageDealt: this.damageDealt,
      coinsEarned: this.coinsEarned,
      survivalSec: this.matchTime,
      matchTimeRemainingSec: Math.max(0, MATCH_DURATION_SEC - this.matchTime),
      weaponId: this.activeWeapon,
      weaponLabel: cfg.skin.name,
      ammoInMag: this.ammoInMag[this.activeWeapon],
      magSize: cfg.magSize,
      reserveAmmo: this.reserveAmmo[this.activeWeapon],
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
      scoped: this.scoped,
      sprinting: this.sprinting,
      crouching: this.crouching,
      inPlane: this.inPlane,
      planeProgress: Math.min(1, Math.max(0, this.planeProgress)),
      parachuting: this.parachuting,
      parachuteStage: this.parachuteStage,
      canOpenParachute: this.parachuting && this.parachuteStage === 'freefall',
      parachuteAlt: Math.max(0, Math.round(this.playerPos.y)),
      currentZoneName: this.getZoneNameAt(this.playerPos.x, this.playerPos.z),
      knockedDown: this.knockedDown,
      bleedoutSec: Math.ceil(this.bleedoutTimer),
      reviveTargetName,
      reviveProgress: Math.min(1, this.reviveProgress),
      cameraMode: this.cameraMode,
      inSafeZone,
      zoneRadius: this.zoneRadius,
      nextZoneRadius: this.nextZoneRadius,
      zonePhase: this.zonePhase + 1,
      zoneTimer: Math.max(0, this.zoneTimer),
      zoneShrinking: this.zoneShrinking,
      zoneCenterX: this.zoneCenter.x,
      zoneCenterZ: this.zoneCenter.y,
      nextZoneCenterX: this.nextZoneCenter.x,
      nextZoneCenterZ: this.nextZoneCenter.y,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      activeEmote: this.activeEmote,
      hitMarker: this.hitMarker,
      damageNumbers: this.damagePopups.reduce<DamageNumberItem[]>((acc, d) => {
        _v1.copy(d.worldPos).project(this.camera);
        if (_v1.z > -1 && _v1.z < 1) {
          acc.push({
            id: d.id,
            text: d.text,
            xPct: (_v1.x * 0.5 + 0.5) * 100,
            yPct: (-_v1.y * 0.5 + 0.5) * 100,
            isHeadshot: d.isHeadshot,
            isKill: d.isKill,
            life: Math.max(0, d.life / d.maxLife),
          });
        }
        return acc;
      }, []),
      damageIndicatorAngle: this.damageIndicatorAngle,
      damageIndicatorStrength: Math.min(1, this.damageIndicatorTimer / 0.75),
      pickupToast: this.pickupToast,
      abilities: {
        dashCooldown: this.dashCooldown,
        dashMaxCooldown: this.dashMaxCooldown,
        dashActive: this.dashActive,
        shieldCooldown: this.shieldCooldown,
        shieldMaxCooldown: this.shieldMaxCooldown,
        shieldActive: this.shieldActive,
        droneCooldown: this.droneCooldown,
        droneMaxCooldown: this.droneMaxCooldown,
        droneActive: this.droneActive,
      },
      killFeed: [...this.killFeed],
      radarBlips,
      squadStatus,
      squadCallout: this.squadCallout,
      pointerLocked: this.pointerLocked,
      lowHp: this.playerHp <= 32,
    });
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
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.activeEmote) {
      this.emoteElapsed += dt;
      this.emoteTimer -= dt;
      if (this.emoteTimer <= 0) {
        this.activeEmote = null;
        this.emoteTimer = 0;
      }
    }

    if (this.phase === 'login' || this.phase === 'lobby' || this.phase === 'victory' || this.phase === 'defeat') {
      // Glowing rotating 3D Lobby Podium + interactive character showcase
      this.lobbyPodium.group.visible = true;
      this.lobbyPodium.holoArc.rotation.z += dt * 0.7;
      this.lobbyPodium.ringInner.rotation.z -= dt * 0.45;
      const glowPulse = 0.95 + Math.sin(this.elapsed * 3.0) * 0.25;
      (this.lobbyPodium.ringOuter.material as THREE.MeshStandardMaterial).emissiveIntensity = glowPulse * 1.2;

      if (this.lobbyAutoSpin && this.phase !== 'login' && this.lobbySquadRigs.length === 0) {
        this.lobbyCharYaw += dt * 0.28;
      } else if (this.phase === 'login' && !this.lobbyDragActive) {
        this.lobbyCharYaw = Math.PI + 0.16 + Math.sin(this.elapsed * 0.65) * 0.24;
      }
      this.playerRig.root.position.set(0, 0.47, 0);
      this.playerRig.root.rotation.y = this.lobbyCharYaw;
      this.playerRig.animate(this.elapsed, 0, true, 0, this.activeEmote, this.emoteElapsed);

      // Animate Trio Squadmates standing side-by-side on Lobby podium
      this.lobbySquadRigs.forEach((rig, idx) => {
        rig.animate(this.elapsed + idx * 1.4, 0, true, 0, this.activeEmote === 'dance' ? 'dance' : null, this.emoteElapsed);
      });

      // Camera widens smoothly when 2 or 3 players share the Trio podium
      const hasSquad = this.lobbySquadRigs.length > 0 && this.phase !== 'login';
      const focus = this.phase === 'login' ? 'right-stage' : this.lobbyFocusMode;
      const targetX = focus === 'right-stage' ? -1.45 : focus === 'left-stage' ? 1.25 : 0.0;
      const targetZ = focus === 'left-stage' ? 4.8 : focus === 'right-stage' ? 4.75 : hasSquad ? 6.65 : 5.0;
      const lookX = focus === 'right-stage' ? -1.15 : focus === 'left-stage' ? 0.95 : 0.0;
      this.lobbyAngle += dt * 0.14;

      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, hasSquad ? 52 : 50, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.position.lerp(
        _camDesired.set(
          targetX + Math.sin(this.lobbyAngle) * 0.22,
          (hasSquad ? 2.42 : 2.18) + Math.sin(this.elapsed * 0.8) * 0.05,
          targetZ,
        ),
        1 - Math.exp(-6 * dt),
      );
      this.camera.lookAt(lookX, 1.48, hasSquad ? -0.2 : 0);
      this.updateLoot(dt);
      this.updateFx(dt);
    } else {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        this.updateFx(dt);
      } else {
        this.matchTime += dt;
        if (this.matchTime >= MATCH_DURATION_SEC) {
          this.finishMatch(this.aliveCount <= 3);
        }
        this.updatePlayer(dt);
        // Run bot skydiving even while player is inside the C-130 plane!
        this.updateBots(dt);
        if (!this.inPlane) {
          this.updateZone(dt);
        }
        this.updateDroneAndMissiles(dt);
        this.updateLoot(dt);
        this.updateFx(dt);
      }

      this.tickCount++;
      this.hudEmitAccum += dt;
      const hudInterval = this.isLowEndDevice ? 0.085 : 0.055;
      if (this.hudEmitAccum >= hudInterval) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }
    }

    // Animate flowing Himalayan river water!
    if (this.world.waterTex) {
      this.world.waterTex.offset.y += dt * 0.16;
    }

    this.skyDome.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.sound.stopShieldHum();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleLobbyPointerDown);
    window.removeEventListener('pointermove', this.handleLobbyPointerMove);
    window.removeEventListener('pointerup', this.handleLobbyPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.clearBots();
    this.botRigPool = [];
    this.skySunsetTex.dispose();
    this.skyDayTex.dispose();
    this.skyDomeMat.dispose();
    this.skyDome.geometry.dispose();
    this.textures.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    this.sunLight.shadow.map?.dispose();
    this.sharedTracerGeo.dispose();
    this.sharedParticleGeo.dispose();
    this.sharedShockGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
