import {
  calculateLevelFromXp,
  deriveCallsignFromEmail,
  generateSquadCode,
  generateUidFromSeed,
  hashPin,
  isValidEmail,
  normalizeEmail,
} from './rules';
import {
  AVATAR_BADGES,
  AuthProvider,
  AvatarId,
  DEFAULT_GAME_SETTINGS,
  DEFAULT_HUD_LAYOUT,
  FriendEntry,
  GUN_SKINS,
  GameSettings,
  HudElementKey,
  HudLayoutConfig,
  LeaderboardEntry,
  LightingMode,
  PlayerProfile,
  SERVER_REGIONS,
  SKIN_OPTIONS,
  ServerRegionId,
  TOP_UP_PACKS,
  TopUpReceipt,
  getRankForRp,
} from './types';

const ACCOUNTS_KEY = 'prb_battle_royale_accounts_v2';
const ACTIVE_EMAIL_KEY = 'prb_battle_royale_active_email_v2';
const LEGACY_KEY = 'prb_battle_royale_profile_v1';
const USED_UTRS_KEY = 'prb_used_utr_ids_v1';

export const SIMULATED_FRIENDS: FriendEntry[] = [
  {
    uid: 'PRB-104829',
    name: 'Aryan_X',
    avatarId: 'flame',
    level: 48,
    rp: 4820,
    status: 'online',
    skinId: 'golden-royal',
    weaponId: 'ar',
    gunSkinId: 'ar-inferno-ak',
    isSimulated: true,
  },
  {
    uid: 'PRB-283741',
    name: 'KiraVortex',
    avatarId: 'bolt',
    level: 39,
    rp: 3910,
    status: 'online',
    skinId: 'cyberpunk-jacket',
    weaponId: 'shotgun',
    gunSkinId: 'shotgun-plasma',
    isSimulated: true,
  },
  {
    uid: 'PRB-718362',
    name: 'NehaSnipes',
    avatarId: 'crosshair',
    level: 24,
    rp: 2150,
    status: 'online',
    skinId: 'neon-ninja',
    weaponId: 'sniper',
    gunSkinId: 'sniper-frost',
    isSimulated: true,
  },
  {
    uid: 'PRB-932514',
    name: 'VikramOP',
    avatarId: 'shield',
    level: 17,
    rp: 1420,
    status: 'online',
    skinId: 'tactical-military',
    weaponId: 'ar',
    gunSkinId: 'ar-gold-m4',
    isSimulated: true,
  },
  {
    uid: 'PRB-559204',
    name: 'ShadowRohan',
    avatarId: 'skull',
    level: 31,
    rp: 2940,
    status: 'in-match',
    skinId: 'neon-ninja',
    weaponId: 'ar',
    gunSkinId: 'ar-neon-ak',
    isSimulated: true,
  },
  {
    uid: 'PRB-884120',
    name: 'DevBlaze',
    avatarId: 'crown',
    level: 21,
    rp: 1680,
    status: 'offline',
    skinId: 'arctic-ghost',
    weaponId: 'sniper',
    gunSkinId: 'sniper-golden',
    isSimulated: true,
  },
];

interface StoredAccount {
  profile: PlayerProfile;
  pinHash: string | null;
  updatedAt: number;
}

type AccountMap = Record<string, StoredAccount>;

export function createDefaultProfile(email = 'guest@prb.gg'): PlayerProfile {
  const norm = normalizeEmail(email);
  return {
    uid: generateUidFromSeed(norm),
    email: norm,
    name: deriveCallsignFromEmail(norm),
    avatarId: 'crown',
    xp: 0,
    level: 1,
    skinId: 'tactical-military',
    unlockedSkins: ['tactical-military', 'obsidian-gold'],
    equippedGunSkins: {
      ar: 'ar-standard',
      sniper: 'sniper-standard',
      shotgun: 'shotgun-standard',
    },
    unlockedGunSkins: ['ar-standard', 'sniper-standard', 'shotgun-standard'],
    coins: 650,
    rp: 620,
    totalKills: 0,
    totalMatches: 0,
    wins: 0,
    bestSurvivalSec: 0,
    weaponLevels: {
      ar: 1,
      sniper: 1,
      shotgun: 1,
    },
    lastSpinAt: null,
    cameraMode: 'tps',
    muted: false,
    friendUids: ['PRB-104829', 'PRB-283741', 'PRB-718362', 'PRB-559204', 'PRB-884120'],
    sentRequests: [],
    squadCode: generateSquadCode(norm),
    authProvider: 'email',
    serverRegion: 'india',
    lightingMode: 'sunset',
    settings: {
      ...DEFAULT_GAME_SETTINGS,
      graphics: (() => {
        try {
          const nav = navigator as Navigator & { deviceMemory?: number };
          const mem = nav.deviceMemory ?? 8;
          const cores = nav.hardwareConcurrency ?? 8;
          const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
          return mem <= 4 || cores <= 4 || (coarse && window.innerWidth <= 920) ? 'smooth' : DEFAULT_GAME_SETTINGS.graphics;
        } catch {
          return DEFAULT_GAME_SETTINGS.graphics;
        }
      })(),
    },
    hudLayout: {
      joystick: { ...DEFAULT_HUD_LAYOUT.joystick },
      fire: { ...DEFAULT_HUD_LAYOUT.fire },
      scope: { ...DEFAULT_HUD_LAYOUT.scope },
      jump: { ...DEFAULT_HUD_LAYOUT.jump },
      minimap: { ...DEFAULT_HUD_LAYOUT.minimap },
    },
  };
}

function sanitizeProfile(email: string, raw: Partial<PlayerProfile> | undefined): PlayerProfile {
  const base = createDefaultProfile(email);
  if (!raw) return base;

  const validAvatars = new Set<string>(AVATAR_BADGES.map((a) => a.id));
  const validSkins = new Set<string>(SKIN_OPTIONS.map((s) => s.id));
  const validGunSkins = new Set<string>(GUN_SKINS.map((g) => g.id));

  const unlockedSkins = Array.isArray(raw.unlockedSkins)
    ? Array.from(new Set([...base.unlockedSkins, ...raw.unlockedSkins.filter((id) => validSkins.has(id))]))
    : [...base.unlockedSkins];

  const unlockedGunSkins = Array.isArray(raw.unlockedGunSkins)
    ? Array.from(new Set([...base.unlockedGunSkins, ...raw.unlockedGunSkins.filter((id) => validGunSkins.has(id))]))
    : [...base.unlockedGunSkins];

  const skinId = typeof raw.skinId === 'string' && unlockedSkins.includes(raw.skinId)
    ? raw.skinId
    : base.skinId;

  const arSkin = typeof raw.equippedGunSkins?.ar === 'string' && unlockedGunSkins.includes(raw.equippedGunSkins.ar)
    ? raw.equippedGunSkins.ar
    : 'ar-standard';
  const sniperSkin = typeof raw.equippedGunSkins?.sniper === 'string' && unlockedGunSkins.includes(raw.equippedGunSkins.sniper)
    ? raw.equippedGunSkins.sniper
    : 'sniper-standard';
  const shotgunSkin = typeof raw.equippedGunSkins?.shotgun === 'string' && unlockedGunSkins.includes(raw.equippedGunSkins.shotgun)
    ? raw.equippedGunSkins.shotgun
    : 'shotgun-standard';

  const xp = typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : 0;
  const level = calculateLevelFromXp(xp).level;

  const uid = typeof raw.uid === 'string' && /^PRB-\d{6}$/.test(raw.uid)
    ? raw.uid
    : generateUidFromSeed(email);

  const squadCode = typeof raw.squadCode === 'string' && /^SQ-[A-Z0-9]{5}$/.test(raw.squadCode)
    ? raw.squadCode
    : generateSquadCode(email);

  const friendUids = Array.isArray(raw.friendUids)
    ? Array.from(new Set(raw.friendUids.filter((u): u is string => typeof u === 'string' && u.startsWith('PRB-'))))
    : [...base.friendUids];

  const sentRequests = Array.isArray(raw.sentRequests)
    ? Array.from(new Set(raw.sentRequests.filter((u): u is string => typeof u === 'string' && u.startsWith('PRB-'))))
    : [];

  return {
    uid,
    email: normalizeEmail(email),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 18) : base.name,
    avatarId: (typeof raw.avatarId === 'string' && validAvatars.has(raw.avatarId) ? raw.avatarId : base.avatarId) as AvatarId,
    xp,
    level,
    skinId,
    unlockedSkins,
    equippedGunSkins: { ar: arSkin, sniper: sniperSkin, shotgun: shotgunSkin },
    unlockedGunSkins,
    coins: typeof raw.coins === 'number' && Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : base.coins,
    rp: typeof raw.rp === 'number' && Number.isFinite(raw.rp) ? Math.max(0, Math.floor(raw.rp)) : base.rp,
    totalKills: typeof raw.totalKills === 'number' && Number.isFinite(raw.totalKills) ? Math.max(0, Math.floor(raw.totalKills)) : 0,
    totalMatches: typeof raw.totalMatches === 'number' && Number.isFinite(raw.totalMatches) ? Math.max(0, Math.floor(raw.totalMatches)) : 0,
    wins: typeof raw.wins === 'number' && Number.isFinite(raw.wins) ? Math.max(0, Math.floor(raw.wins)) : 0,
    bestSurvivalSec: typeof raw.bestSurvivalSec === 'number' && Number.isFinite(raw.bestSurvivalSec) ? Math.max(0, Math.floor(raw.bestSurvivalSec)) : 0,
    weaponLevels: {
      ar: Math.max(1, Math.min(5, Math.floor(raw.weaponLevels?.ar ?? 1))),
      sniper: Math.max(1, Math.min(5, Math.floor(raw.weaponLevels?.sniper ?? 1))),
      shotgun: Math.max(1, Math.min(5, Math.floor(raw.weaponLevels?.shotgun ?? 1))),
    },
    lastSpinAt: typeof raw.lastSpinAt === 'number' && Number.isFinite(raw.lastSpinAt) ? raw.lastSpinAt : null,
    cameraMode: raw.cameraMode === 'fps' ? 'fps' : 'tps',
    muted: Boolean(raw.muted),
    friendUids,
    sentRequests,
    squadCode,
    authProvider:
      raw.authProvider === 'google' || raw.authProvider === 'facebook' || raw.authProvider === 'email'
        ? raw.authProvider
        : 'email',
    serverRegion: SERVER_REGIONS.some((r) => r.id === raw.serverRegion)
      ? (raw.serverRegion as ServerRegionId)
      : 'india',
    lightingMode: raw.lightingMode === 'day' || raw.lightingMode === 'sunset'
      ? (raw.lightingMode as LightingMode)
      : 'sunset',
    settings: (() => {
      const s = raw.settings;
      if (!s || typeof s !== 'object') return { ...DEFAULT_GAME_SETTINGS };
      const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
      const graphics =
        s.graphics === 'smooth' || s.graphics === 'hd' || s.graphics === 'ultra'
          ? s.graphics
          : DEFAULT_GAME_SETTINGS.graphics;
      return {
        graphics,
        generalSens: clamp(s.generalSens, 0.3, 2.5, DEFAULT_GAME_SETTINGS.generalSens),
        adsSens: clamp(s.adsSens, 0.3, 2.0, DEFAULT_GAME_SETTINGS.adsSens),
        sfxVolume: clamp(s.sfxVolume, 0, 1, DEFAULT_GAME_SETTINGS.sfxVolume),
        micEnabled: Boolean(s.micEnabled),
        speakerEnabled: typeof s.speakerEnabled === 'boolean' ? s.speakerEnabled : true,
      } satisfies GameSettings;
    })(),
    hudLayout: (() => {
      const h = raw.hudLayout;
      const keys: HudElementKey[] = ['joystick', 'fire', 'scope', 'jump', 'minimap'];
      const out = {} as HudLayoutConfig;
      for (const k of keys) {
        const d = DEFAULT_HUD_LAYOUT[k];
        const v = h?.[k];
        out[k] = {
          xPct: typeof v?.xPct === 'number' && Number.isFinite(v.xPct) ? Math.max(6, Math.min(94, v.xPct)) : d.xPct,
          yPct: typeof v?.yPct === 'number' && Number.isFinite(v.yPct) ? Math.max(8, Math.min(92, v.yPct)) : d.yPct,
          scale: typeof v?.scale === 'number' && Number.isFinite(v.scale) ? Math.max(0.65, Math.min(1.5, v.scale)) : d.scale,
        };
      }
      return out;
    })(),
    topUpHistory: (() => {
      if (!Array.isArray(raw.topUpHistory)) return [];
      const validPackIds = new Set<string>(TOP_UP_PACKS.map((p) => p.id));
      return raw.topUpHistory
        .filter(
          (item): item is TopUpReceipt =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.utr === 'string' &&
            /^\d{12}$/.test(item.utr) &&
            typeof item.packId === 'string' &&
            validPackIds.has(item.packId) &&
            typeof item.coins === 'number' &&
            Number.isFinite(item.coins) &&
            typeof item.amountInr === 'number' &&
            Number.isFinite(item.amountInr) &&
            typeof item.timestamp === 'number' &&
            Number.isFinite(item.timestamp),
        )
        .slice(0, 50);
    })(),
    neonHatUnlocked: Boolean(raw.neonHatUnlocked),
    neonHatEquipped: Boolean(raw.neonHatUnlocked && raw.neonHatEquipped),
  };
}

function readAccounts(): AccountMap {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AccountMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAccounts(map: AccountMap): void {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/** Builds searchable directory of simulated online friends + any real local Email ID accounts. */
export function buildFriendDirectory(currentUid: string): FriendEntry[] {
  const map = readAccounts();
  const realEntries: FriendEntry[] = Object.entries(map)
    .map(([email, acc]) => {
      const p = sanitizeProfile(email, acc.profile);
      return {
        uid: p.uid,
        name: p.name,
        avatarId: p.avatarId,
        level: p.level,
        rp: p.rp,
        status: 'online' as const,
        skinId: p.skinId,
        weaponId: 'ar' as const,
        gunSkinId: p.equippedGunSkins.ar,
        isSimulated: false,
      };
    })
    .filter((entry) => entry.uid !== currentUid);

  const seen = new Set(realEntries.map((r) => r.uid));
  const merged = [...realEntries];
  for (const sim of SIMULATED_FRIENDS) {
    if (!seen.has(sim.uid) && sim.uid !== currentUid) {
      merged.push(sim);
    }
  }
  return merged;
}

export function listSavedAccounts(): Array<{
  email: string;
  uid: string;
  name: string;
  rank: string;
  level: number;
  hasPin: boolean;
  authProvider: AuthProvider;
}> {
  const map = readAccounts();
  return Object.entries(map)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, 6)
    .map(([email, acc]) => {
      const p = sanitizeProfile(email, acc.profile);
      return {
        email,
        uid: p.uid,
        name: p.name,
        rank: getRankForRp(p.rp).name,
        level: p.level,
        hasPin: Boolean(acc.pinHash),
        authProvider: p.authProvider ?? 'email',
      };
    });
}

export function getActiveEmail(): string | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_EMAIL_KEY);
    return raw && isValidEmail(raw) ? normalizeEmail(raw) : null;
  } catch {
    return null;
  }
}

export function clearActiveSession(): void {
  try {
    window.localStorage.removeItem(ACTIVE_EMAIL_KEY);
  } catch {
    // noop
  }
}

export function loadActiveProfile(): PlayerProfile | null {
  const email = getActiveEmail();
  if (!email) return null;
  const map = readAccounts();
  const entry = map[email];
  if (!entry) return null;
  return sanitizeProfile(email, entry.profile);
}

export function accountHasPin(email: string): boolean {
  const norm = normalizeEmail(email);
  const map = readAccounts();
  return Boolean(map[norm]?.pinHash);
}

export interface LoginResult {
  ok: boolean;
  isNew: boolean;
  profile?: PlayerProfile;
  error?: string;
}

export function loginOrCreateAccount(
  rawEmail: string,
  rawPin?: string,
  provider: AuthProvider = 'email',
): LoginResult {
  let candidate = normalizeEmail(rawEmail);
  // Allow Facebook username/ID (auto-normalize non-email FB handles safely)
  if (provider === 'facebook' && candidate && !candidate.includes('@')) {
    const cleanHandle = candidate.replace(/[^a-z0-9._-]/gi, '').slice(0, 32);
    if (cleanHandle.length >= 2) {
      candidate = `${cleanHandle}@facebook.prb`;
    }
  }
  const email = candidate;
  if (!isValidEmail(email)) {
    return {
      ok: false,
      isNew: false,
      error:
        provider === 'google'
          ? 'Enter a valid Gmail ID (e.g. player@gmail.com).'
          : provider === 'facebook'
          ? 'Enter a valid Facebook email or username.'
          : 'Enter a valid Email ID (e.g. player@prb.gg).',
    };
  }

  const pin = (rawPin ?? '').trim();
  if (pin.length > 0 && pin.length < 4) {
    return { ok: false, isNew: false, error: 'PIN / Password must be at least 4 characters.' };
  }

  const map = readAccounts();
  const existing = map[email];

  if (existing) {
    if (existing.pinHash) {
      if (!pin) {
        return { ok: false, isNew: false, error: 'This account is protected. Enter your PIN / Password.' };
      }
      if (hashPin(email, pin) !== existing.pinHash) {
        return { ok: false, isNew: false, error: 'Incorrect PIN / Password for this account.' };
      }
    }
    const profile = sanitizeProfile(email, {
      ...existing.profile,
      authProvider: existing.profile.authProvider ?? provider,
    });
    map[email] = { ...existing, profile, updatedAt: Date.now() };
    writeAccounts(map);
    try {
      window.localStorage.setItem(ACTIVE_EMAIL_KEY, email);
    } catch {
      // noop
    }
    return { ok: true, isNew: false, profile };
  }

  let baseProfile = createDefaultProfile(email);
  baseProfile = { ...baseProfile, authProvider: provider };
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_KEY);
    if (legacyRaw && Object.keys(map).length === 0) {
      const legacy = JSON.parse(legacyRaw) as Partial<PlayerProfile>;
      baseProfile = sanitizeProfile(email, {
        ...baseProfile,
        ...legacy,
        email,
        authProvider: provider,
        coins: Math.max(baseProfile.coins, legacy.coins ?? 0),
      });
    }
  } catch {
    // Ignore malformed legacy data
  }

  map[email] = {
    profile: baseProfile,
    pinHash: pin ? hashPin(email, pin) : null,
    updatedAt: Date.now(),
  };
  writeAccounts(map);
  try {
    window.localStorage.setItem(ACTIVE_EMAIL_KEY, email);
  } catch {
    // noop
  }
  return { ok: true, isNew: true, profile: baseProfile };
}

export function saveProfile(profile: PlayerProfile): void {
  const email = normalizeEmail(profile.email);
  if (!isValidEmail(email)) return;
  const map = readAccounts();
  const existing = map[email];
  map[email] = {
    profile: sanitizeProfile(email, profile),
    pinHash: existing?.pinHash ?? null,
    updatedAt: Date.now(),
  };
  writeAccounts(map);
}

export function buildLeaderboard(profile: PlayerProfile): LeaderboardEntry[] {
  const rivals: LeaderboardEntry[] = SIMULATED_FRIENDS.map((f) => ({
    name: f.name,
    rank: getRankForRp(f.rp).name,
    level: f.level,
    rp: f.rp,
    kills: Math.floor(f.rp / 15),
    wins: Math.floor(f.rp / 110),
  }));

  const playerEntry: LeaderboardEntry = {
    name: profile.name,
    rank: getRankForRp(profile.rp).name,
    level: profile.level,
    rp: profile.rp,
    kills: profile.totalKills,
    wins: profile.wins,
    isPlayer: true,
  };

  return [...rivals, playerEntry].sort((a, b) => b.rp - a.rp);
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function loadUsedUtrs(): string[] {
  try {
    const raw = window.localStorage.getItem(USED_UTRS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((u): u is string => typeof u === 'string' && /^\d{12}$/.test(u));
  } catch {
    return [];
  }
}

export function markUtrUsed(utr: string): void {
  const clean = utr.trim();
  if (!/^\d{12}$/.test(clean)) return;
  try {
    const existing = loadUsedUtrs();
    if (existing.includes(clean)) return;
    window.localStorage.setItem(USED_UTRS_KEY, JSON.stringify([...existing, clean]));
  } catch {
    // ignore storage quota errors
  }
}

