export type GamePhase = 'login' | 'lobby' | 'playing' | 'victory' | 'defeat';

export type WeaponId = 'ar' | 'sniper' | 'shotgun';

export type CameraMode = 'tps' | 'fps';

export type EmoteId = 'wave' | 'dance' | 'salute';

export type AvatarId = 'crown' | 'shield' | 'skull' | 'flame' | 'bolt' | 'crosshair';

export type OutfitStyle = 'standard' | 'cyberpunk' | 'tactical' | 'royal' | 'ninja';

export type FriendStatus = 'online' | 'in-match' | 'offline';

export type AuthProvider = 'google' | 'facebook' | 'email';

export type LightingMode = 'day' | 'sunset';

export type ServerRegionId = 'india' | 'singapore' | 'europe' | 'na';

export interface ServerRegionOption {
  id: ServerRegionId;
  name: string;
  shortName: string;
  basePingMs: number;
  signal: 'good' | 'fair';
}

export const SERVER_REGIONS: ServerRegionOption[] = [
  { id: 'india', name: 'India Server', shortName: 'IN', basePingMs: 24, signal: 'good' },
  { id: 'singapore', name: 'Singapore Server', shortName: 'SG', basePingMs: 48, signal: 'good' },
  { id: 'europe', name: 'Europe Server', shortName: 'EU', basePingMs: 112, signal: 'fair' },
  { id: 'na', name: 'North America', shortName: 'NA', basePingMs: 168, signal: 'fair' },
];

export interface DamageNumberItem {
  id: number;
  text: string;
  xPct: number; // 0..100 screen %
  yPct: number; // 0..100 screen %
  isHeadshot: boolean;
  isKill: boolean;
  life: number; // 0..1 remaining
}

export type TacticalCalloutId = 'enemies' | 'help' | 'cover' | 'follow';

export interface TacticalCalloutOption {
  id: TacticalCalloutId;
  text: string;
  shortLabel: string;
  color: string;
}

export const TACTICAL_CALLOUTS: TacticalCalloutOption[] = [
  { id: 'enemies', text: 'Enemies Ahead!', shortLabel: 'Enemies', color: '#f97316' },
  { id: 'help', text: 'Help Me!', shortLabel: 'Help', color: '#ef4444' },
  { id: 'cover', text: 'Cover Me!', shortLabel: 'Cover', color: '#38bdf8' },
  { id: 'follow', text: 'Follow Me!', shortLabel: 'Follow', color: '#4ade80' },
];

export interface AvatarBadge {
  id: AvatarId;
  name: string;
  bg: string;
  accent: string;
}

export const AVATAR_BADGES: AvatarBadge[] = [
  { id: 'crown', name: 'Champion', bg: '#451a03', accent: '#fbbf24' },
  { id: 'shield', name: 'Vanguard', bg: '#082f49', accent: '#38bdf8' },
  { id: 'skull', name: 'Reaper', bg: '#450a0a', accent: '#f87171' },
  { id: 'flame', name: 'Blaze', bg: '#431407', accent: '#fb923c' },
  { id: 'bolt', name: 'Volt', bg: '#1e1b4b', accent: '#818cf8' },
  { id: 'crosshair', name: 'Marksman', bg: '#052e16', accent: '#4ade80' },
];

export interface EmoteOption {
  id: EmoteId;
  name: string;
  duration: number;
}

export const EMOTE_OPTIONS: EmoteOption[] = [
  { id: 'wave', name: 'Wave', duration: 2.6 },
  { id: 'dance', name: 'Victory Dance', duration: 3.6 },
  { id: 'salute', name: 'Salute', duration: 2.4 },
];

export interface SkinOption {
  id: string;
  name: string;
  outfitStyle: OutfitStyle;
  description: string;
  primary: string;
  accent: string;
  visor: string;
  pants: string;
  skinTone: string;
  hairColor: string;
  cost: number;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
}

export const SKIN_OPTIONS: SkinOption[] = [
  {
    id: 'tactical-military',
    name: 'Tactical Military Armor',
    outfitStyle: 'tactical',
    description: 'Ballistic helmet, plate carrier vest & desert combat gear.',
    primary: '#3f4f3c',
    accent: '#9a8458',
    visor: '#38bdf8',
    pants: '#2c362a',
    skinTone: '#d6a481',
    hairColor: '#27201c',
    cost: 0,
    rarity: 'Common',
  },
  {
    id: 'obsidian-gold',
    name: 'Vanguard Gold',
    outfitStyle: 'standard',
    description: 'Balanced urban operator suit with reinforced amber trim.',
    primary: '#1f2937',
    accent: '#f59e0b',
    visor: '#fbbf24',
    pants: '#111827',
    skinTone: '#cf9974',
    hairColor: '#1a1a1d',
    cost: 0,
    rarity: 'Common',
  },
  {
    id: 'cyberpunk-jacket',
    name: 'Cyberpunk Jacket',
    outfitStyle: 'cyberpunk',
    description: 'High-collar neon synth jacket, cyber visor & swept hair.',
    primary: '#161b33',
    accent: '#06b6d4',
    visor: '#f43f5e',
    pants: '#0f172a',
    skinTone: '#e2b89b',
    hairColor: '#38bdf8',
    cost: 280,
    rarity: 'Epic',
  },
  {
    id: 'neon-ninja',
    name: 'Neon Ninja Hoodie',
    outfitStyle: 'ninja',
    description: 'Stealth hoodie cowl, lower face mask & glowing plasma scarf.',
    primary: '#14111d',
    accent: '#ec4899',
    visor: '#22d3ee',
    pants: '#0a090f',
    skinTone: '#d4a37f',
    hairColor: '#0f0e13',
    cost: 360,
    rarity: 'Epic',
  },
  {
    id: 'golden-royal',
    name: 'Golden Royal Suit',
    outfitStyle: 'royal',
    description: 'Tailored obsidian & gold sovereign coat with royal crown band.',
    primary: '#3f1218',
    accent: '#fbbf24',
    visor: '#fde047',
    pants: '#1c1917',
    skinTone: '#d9ab8a',
    hairColor: '#231710',
    cost: 550,
    rarity: 'Legendary',
  },
  {
    id: 'arctic-ghost',
    name: 'Arctic Ghost',
    outfitStyle: 'tactical',
    description: 'Snow-ops insulated armor with frost optic visor.',
    primary: '#cbd5e1',
    accent: '#0284c7',
    visor: '#0ea5e9',
    pants: '#475569',
    skinTone: '#e6bea2',
    hairColor: '#334155',
    cost: 400,
    rarity: 'Rare',
  },
];

export interface GunSkinOption {
  id: string;
  weaponId: WeaponId;
  name: string;
  rarity: 'Standard' | 'Epic' | 'Legendary' | 'Mythic';
  cost: number;
  damageBonus: number;
  fireIntervalBonus: number; // subtracted from fireInterval (positive = faster)
  bodyColor: string;
  metalColor: string;
  trimColor: string;
  emissiveColor?: string;
  emissiveIntensity?: number;
  tracerColor: number;
  description: string;
}

export const GUN_SKINS: GunSkinOption[] = [
  {
    id: 'ar-standard',
    weaponId: 'ar',
    name: 'Standard M4-PRB',
    rarity: 'Standard',
    cost: 0,
    damageBonus: 0,
    fireIntervalBonus: 0,
    bodyColor: '#334155',
    metalColor: '#1e293b',
    trimColor: '#f59e0b',
    tracerColor: 0xfde047,
    description: 'Reliable tactical rifle issued to all PRB operatives.',
  },
  {
    id: 'ar-gold-m4',
    weaponId: 'ar',
    name: 'Gold M4',
    rarity: 'Legendary',
    cost: 290,
    damageBonus: 7,
    fireIntervalBonus: 0.01,
    bodyColor: '#92400e',
    metalColor: '#d97706',
    trimColor: '#fef08a',
    emissiveColor: '#f59e0b',
    emissiveIntensity: 0.55,
    tracerColor: 0xfbbf24,
    description: 'Polished 24K gold chassis firing blazing amber tracers (+7 DMG).',
  },
  {
    id: 'ar-inferno-ak',
    weaponId: 'ar',
    name: 'Inferno AK',
    rarity: 'Mythic',
    cost: 420,
    damageBonus: 12,
    fireIntervalBonus: 0.015,
    bodyColor: '#450a0a',
    metalColor: '#1c1917',
    trimColor: '#f97316',
    emissiveColor: '#ef4444',
    emissiveIntensity: 1.25,
    tracerColor: 0xff5722,
    description: 'Molten volcanic barrel with blazing orange trails (+12 DMG).',
  },
  {
    id: 'ar-neon-ak',
    weaponId: 'ar',
    name: 'Neon AK',
    rarity: 'Epic',
    cost: 260,
    damageBonus: 8,
    fireIntervalBonus: 0.012,
    bodyColor: '#0f172a',
    metalColor: '#1e1b4b',
    trimColor: '#22d3ee',
    emissiveColor: '#06b6d4',
    emissiveIntensity: 1.15,
    tracerColor: 0x22d3ee,
    description: 'Cyber-forged plasma rail AK with cyan trails (+8 DMG).',
  },
  {
    id: 'sniper-standard',
    weaponId: 'sniper',
    name: 'Standard AWM-PRB',
    rarity: 'Standard',
    cost: 0,
    damageBonus: 0,
    fireIntervalBonus: 0,
    bodyColor: '#4b5563',
    metalColor: '#262626',
    trimColor: '#38bdf8',
    tracerColor: 0x38bdf8,
    description: 'Precision bolt-action sniper rifle with 8x optic.',
  },
  {
    id: 'sniper-frost',
    weaponId: 'sniper',
    name: 'Frost Sniper',
    rarity: 'Mythic',
    cost: 360,
    damageBonus: 32,
    fireIntervalBonus: 0.14,
    bodyColor: '#e2e8f0',
    metalColor: '#334155',
    trimColor: '#38bdf8',
    emissiveColor: '#0ea5e9',
    emissiveIntensity: 1.1,
    tracerColor: 0x7dd3fc,
    description: 'Sub-zero cryo barrel with icy blue rail trails (+32 DMG).',
  },
  {
    id: 'sniper-golden',
    weaponId: 'sniper',
    name: 'Golden Sniper',
    rarity: 'Legendary',
    cost: 340,
    damageBonus: 26,
    fireIntervalBonus: 0.12,
    bodyColor: '#92400e',
    metalColor: '#d97706',
    trimColor: '#fef08a',
    emissiveColor: '#f59e0b',
    emissiveIntensity: 0.55,
    tracerColor: 0xfbbf24,
    description: 'Masterwork brushed-gold AWM dealing +26 devastating DMG.',
  },
  {
    id: 'shotgun-standard',
    weaponId: 'shotgun',
    name: 'Standard M1887',
    rarity: 'Standard',
    cost: 0,
    damageBonus: 0,
    fireIntervalBonus: 0,
    bodyColor: '#3b332b',
    metalColor: '#1f2937',
    trimColor: '#cbd5e1',
    tracerColor: 0xfef08a,
    description: 'Close-quarters twin-barrel shotgun firing devastating buckshot.',
  },
  {
    id: 'shotgun-plasma',
    weaponId: 'shotgun',
    name: 'Plasma Shotgun',
    rarity: 'Mythic',
    cost: 310,
    damageBonus: 24,
    fireIntervalBonus: 0.11,
    bodyColor: '#1e1b4b',
    metalColor: '#0f172a',
    trimColor: '#e879f9',
    emissiveColor: '#d946ef',
    emissiveIntensity: 1.25,
    tracerColor: 0xf0abfc,
    description: 'Overcharged violet plasma scattergun with neon trails (+24 DMG).',
  },
];

export interface SpinPrize {
  label: string;
  coins: number;
  color: string;
  textColor: string;
}

export const SPIN_PRIZES: SpinPrize[] = [
  { label: '50', coins: 50, color: '#1e293b', textColor: '#f8fafc' },
  { label: '120', coins: 120, color: '#0e7490', textColor: '#f0f9ff' },
  { label: '75', coins: 75, color: '#1e293b', textColor: '#f8fafc' },
  { label: '250', coins: 250, color: '#b45309', textColor: '#fef3c7' },
  { label: '80', coins: 80, color: '#1e293b', textColor: '#f8fafc' },
  { label: '150', coins: 150, color: '#1d4ed8', textColor: '#eff6ff' },
  { label: '60', coins: 60, color: '#1e293b', textColor: '#f8fafc' },
  { label: '500', coins: 500, color: '#f59e0b', textColor: '#0f172a' },
];

export interface RankTier {
  name: string;
  minRp: number;
  maxRp: number;
  color: string;
}

export const RANK_TIERS: RankTier[] = [
  { name: 'Bronze', minRp: 0, maxRp: 499, color: '#cd7f32' },
  { name: 'Silver', minRp: 500, maxRp: 1099, color: '#cbd5e1' },
  { name: 'Gold', minRp: 1100, maxRp: 1799, color: '#f59e0b' },
  { name: 'Platinum', minRp: 1800, maxRp: 2599, color: '#38bdf8' },
  { name: 'Diamond', minRp: 2600, maxRp: 3499, color: '#818cf8' },
  { name: 'Heroic', minRp: 3500, maxRp: 4499, color: '#ef4444' },
  { name: 'PRB Grandmaster', minRp: 4500, maxRp: 99999, color: '#fbbf24' },
];

export interface WeaponStats {
  id: WeaponId;
  name: string;
  shortName: string;
  baseDamage: number;
  damagePerLevel: number;
  fireInterval: number; // seconds
  fireIntervalReductionPerLevel: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number; // seconds
  spread: number;
  range: number;
  scopedFov: number;
  recoil: number;
  upgradeCosts: number[];
  pellets?: number;
}

export const WEAPON_CONFIGS: Record<WeaponId, WeaponStats> = {
  ar: {
    id: 'ar',
    name: 'M4 / AK Rifle',
    shortName: 'M4-AR',
    baseDamage: 15,
    damagePerLevel: 4,
    fireInterval: 0.135,
    fireIntervalReductionPerLevel: 0.008,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.45,
    spread: 0.025,
    range: 140,
    scopedFov: 44,
    recoil: 0.017,
    upgradeCosts: [0, 150, 320, 600, 1000],
  },
  sniper: {
    id: 'sniper',
    name: 'AWM Sniper',
    shortName: 'AWM',
    baseDamage: 54,
    damagePerLevel: 14,
    fireInterval: 1.25,
    fireIntervalReductionPerLevel: 0.08,
    magSize: 5,
    reserveAmmo: 25,
    reloadTime: 2.1,
    spread: 0.003,
    range: 220,
    scopedFov: 20,
    recoil: 0.058,
    upgradeCosts: [0, 180, 380, 700, 1150],
  },
  shotgun: {
    id: 'shotgun',
    name: 'Plasma Shotgun',
    shortName: 'M1887',
    baseDamage: 38,
    damagePerLevel: 10,
    fireInterval: 0.78,
    fireIntervalReductionPerLevel: 0.05,
    magSize: 6,
    reserveAmmo: 36,
    reloadTime: 1.65,
    spread: 0.08,
    range: 42,
    scopedFov: 52,
    recoil: 0.072,
    upgradeCosts: [0, 160, 340, 640, 1050],
    pellets: 5,
  },
};

export interface FriendEntry {
  uid: string;
  name: string;
  avatarId: AvatarId;
  level: number;
  rp: number;
  status: FriendStatus;
  skinId: string;
  weaponId: WeaponId;
  gunSkinId: string;
  isSimulated?: boolean;
}

export interface SquadMember {
  uid: string;
  name: string;
  avatarId: AvatarId;
  level: number;
  rp: number;
  skinId: string;
  weaponId: WeaponId;
  gunSkinId: string;
  isLeader?: boolean;
}

export type GraphicsQuality = 'smooth' | 'hd' | 'ultra';

export interface GameSettings {
  graphics: GraphicsQuality;
  generalSens: number; // 0.3 .. 2.5
  adsSens: number; // 0.3 .. 2.0
  sfxVolume: number; // 0 .. 1
  micEnabled: boolean;
  speakerEnabled: boolean;
}

export type HudElementKey = 'joystick' | 'fire' | 'scope' | 'jump' | 'minimap';

export interface HudElementTransform {
  xPct: number; // 0..100 screen center %
  yPct: number; // 0..100 screen center %
  scale: number; // 0.65 .. 1.5
}

export type HudLayoutConfig = Record<HudElementKey, HudElementTransform>;

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphics: 'hd',
  generalSens: 1.0,
  adsSens: 0.85,
  sfxVolume: 0.85,
  micEnabled: false,
  speakerEnabled: true,
};

export const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
  joystick: { xPct: 10, yPct: 81, scale: 1.0 },
  fire: { xPct: 91, yPct: 81, scale: 1.0 },
  scope: { xPct: 81, yPct: 73, scale: 1.0 },
  jump: { xPct: 81, yPct: 86, scale: 1.0 },
  minimap: { xPct: 91, yPct: 22, scale: 1.0 },
};

export type IndoorLootKind =
  | 'weapon-ar'
  | 'weapon-sniper'
  | 'weapon-shotgun'
  | 'medkit'
  | 'ammo'
  | 'helmet-1'
  | 'helmet-2'
  | 'helmet-3'
  | 'vest-1'
  | 'vest-2'
  | 'vest-3'
  | 'armor'
  | 'coin';

export const UPI_PAYMENT_ID = 'pranay410@fam';
export const UPI_PAYEE_NAME = 'PRB Gaming';

export interface TopUpPack {
  id: 'coins-1000' | 'coins-2000-hat';
  title: string;
  shortTitle: string;
  coins: number;
  amountInr: number;
  note: string;
  badge: 'Popular' | 'Best Value';
  bonusItem?: string;
}

export const TOP_UP_PACKS: TopUpPack[] = [
  {
    id: 'coins-1000',
    title: '1,000 Coins',
    shortTitle: '1,000 Coins',
    coins: 1000,
    amountInr: 59,
    note: 'PRB_1000_Coins',
    badge: 'Popular',
  },
  {
    id: 'coins-2000-hat',
    title: '2,000 Coins + Bonus Neon Hat',
    shortTitle: '2,000 Coins + Neon Hat',
    coins: 2000,
    amountInr: 99,
    note: 'PRB_2000_Coins',
    badge: 'Best Value',
    bonusItem: 'Neon Hat',
  },
];

export interface TopUpReceipt {
  id: string;
  packId: TopUpPack['id'];
  packTitle: string;
  amountInr: number;
  coins: number;
  bonusItem?: string;
  utr: string;
  timestamp: number;
}

export interface PlayerProfile {
  uid: string;
  email: string;
  name: string;
  avatarId: AvatarId;
  xp: number;
  level: number;
  skinId: string;
  unlockedSkins: string[];
  equippedGunSkins: Record<WeaponId, string>;
  unlockedGunSkins: string[];
  coins: number;
  rp: number;
  totalKills: number;
  totalMatches: number;
  wins: number;
  bestSurvivalSec: number;
  weaponLevels: Record<WeaponId, number>;
  lastSpinAt: number | null;
  cameraMode: CameraMode;
  muted: boolean;
  friendUids: string[];
  sentRequests: string[];
  squadCode: string;
  authProvider?: AuthProvider;
  serverRegion?: ServerRegionId;
  lightingMode?: LightingMode;
  settings?: GameSettings;
  hudLayout?: HudLayoutConfig;
  topUpHistory?: TopUpReceipt[];
  neonHatUnlocked?: boolean;
  neonHatEquipped?: boolean;
}

export interface AbilityState {
  dashCooldown: number;
  dashMaxCooldown: number;
  dashActive: number;
  shieldCooldown: number;
  shieldMaxCooldown: number;
  shieldActive: number;
  droneCooldown: number;
  droneMaxCooldown: number;
  droneActive: number;
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  isAllyEvent?: boolean;
  timestamp: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  type: 'enemy' | 'ally' | 'ally-down' | 'loot-med' | 'loot-ammo' | 'loot-gear' | 'drone' | 'plane';
}

export type ParachuteStage = 'none' | 'freefall' | 'gliding';

export interface MapZoneLabel {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface RadarBox {
  x: number;
  z: number;
  w: number;
  d: number;
  kind?: 'house' | 'bridge' | 'cover' | 'river' | 'factory' | 'bazaar';
}

export interface SquadHudMember {
  uid: string;
  name: string;
  hp: number;
  maxHp: number;
  knocked: boolean;
  bleedoutSec: number;
  alive: boolean;
  distanceM: number;
}

export interface SquadCalloutBanner {
  id: number;
  sender: string;
  text: string;
  color: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  helmetLevel: number;
  vestLevel: number;
  aliveCount: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  coinsEarned: number;
  survivalSec: number;
  matchTimeRemainingSec: number;
  weaponId: WeaponId;
  weaponLabel: string;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  scoped: boolean;
  sprinting: boolean;
  crouching: boolean;
  inPlane: boolean;
  planeProgress: number; // 0..1 across map
  parachuting: boolean;
  parachuteStage: ParachuteStage;
  canOpenParachute: boolean;
  parachuteAlt: number;
  currentZoneName: string;
  knockedDown: boolean;
  bleedoutSec: number;
  reviveTargetName: string | null;
  reviveProgress: number; // 0..1 while reviving
  cameraMode: CameraMode;
  inSafeZone: boolean;
  zoneRadius: number;
  nextZoneRadius: number;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  zoneCenterX: number;
  zoneCenterZ: number;
  nextZoneCenterX: number;
  nextZoneCenterZ: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  activeEmote: EmoteId | null;
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  damageNumbers: DamageNumberItem[];
  damageIndicatorAngle: number | null;
  damageIndicatorStrength: number;
  pickupToast: string | null;
  abilities: AbilityState;
  killFeed: KillFeedItem[];
  radarBlips: RadarBlip[];
  squadStatus: SquadHudMember[];
  squadCallout: SquadCalloutBanner | null;
  pointerLocked: boolean;
  lowHp: boolean;
}

export interface MatchSummary {
  won: boolean;
  placement: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  survivalSec: number;
  coinsEarned: number;
  rpDelta: number;
  newRp: number;
  xpEarned: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  previousRank: RankTier;
  newRank: RankTier;
}

export interface LeaderboardEntry {
  name: string;
  rank: string;
  level: number;
  rp: number;
  kills: number;
  wins: number;
  isPlayer?: boolean;
}

export function getRankForRp(rp: number): RankTier {
  const safeRp = Math.max(0, rp);
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (safeRp >= RANK_TIERS[i].minRp) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

export function getNextRank(rp: number): RankTier | null {
  const currentIdx = RANK_TIERS.findIndex((r) => r.name === getRankForRp(rp).name);
  if (currentIdx >= 0 && currentIdx < RANK_TIERS.length - 1) {
    return RANK_TIERS[currentIdx + 1];
  }
  return null;
}

export function getSkinById(id: string | undefined): SkinOption {
  return SKIN_OPTIONS.find((s) => s.id === id) ?? SKIN_OPTIONS[0];
}

export function getGunSkinById(id: string | undefined, weaponId: WeaponId): GunSkinOption {
  const found = GUN_SKINS.find((g) => g.id === id && g.weaponId === weaponId);
  if (found) return found;
  return GUN_SKINS.find((g) => g.weaponId === weaponId && g.cost === 0)!;
}

export function getEffectiveWeaponStats(
  weaponId: WeaponId,
  level: number,
  gunSkinId?: string,
) {
  const cfg = WEAPON_CONFIGS[weaponId];
  const lvl = Math.max(1, Math.min(5, level));
  const skin = getGunSkinById(gunSkinId, weaponId);
  return {
    ...cfg,
    level: lvl,
    skin,
    damage: cfg.baseDamage + (lvl - 1) * cfg.damagePerLevel + skin.damageBonus,
    fireInterval: Math.max(
      weaponId === 'ar' ? 0.062 : weaponId === 'shotgun' ? 0.42 : 0.65,
      cfg.fireInterval - (lvl - 1) * cfg.fireIntervalReductionPerLevel - skin.fireIntervalBonus,
    ),
  };
}
