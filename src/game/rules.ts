import {
  FriendEntry,
  GUN_SKINS,
  PlayerProfile,
  SKIN_OPTIONS,
  SPIN_PRIZES,
  SquadMember,
  TopUpPack,
  TopUpReceipt,
  UPI_PAYEE_NAME,
  UPI_PAYMENT_ID,
  WEAPON_CONFIGS,
  WeaponId,
  getEffectiveWeaponStats,
  getRankForRp,
} from './types';

export const DAILY_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const MAX_SQUAD_SIZE = 3;
export const TOTAL_MATCH_PLAYERS = 70;
export const MATCH_DURATION_SEC = 15 * 60; // 15 minutes
export const ZONE_WAIT_SEC = 120; // 2 minutes per zone wait
export const KNOCKDOWN_DURATION_SEC = 15;
export const REVIVE_DURATION_SEC = 2.4;

/** Computes armor damage reduction multiplier given Helmet (0..3) & Vest (0..3) levels. */
export function computeGearDamageFactor(helmetLevel: number, vestLevel: number, isHeadshot: boolean): number {
  const lvl = Math.max(0, Math.min(3, Math.floor(isHeadshot ? helmetLevel : vestLevel)));
  if (lvl === 3) return 0.45;
  if (lvl === 2) return 0.62;
  if (lvl === 1) return 0.78;
  return 1.0;
}

/** Total XP needed to advance from `level` to `level + 1`. */
export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 180 + (safeLevel - 1) * 90;
}

export interface LevelState {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
}

/** Converts cumulative XP into level and intra-level progress bar data. */
export function calculateLevelFromXp(totalXp: number): LevelState {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (level < 100) {
    const needed = xpRequiredForLevel(level);
    if (remaining < needed) {
      return {
        level,
        currentXp: remaining,
        nextLevelXp: needed,
        progressPct: Math.max(0, Math.min(100, (remaining / needed) * 100)),
      };
    }
    remaining -= needed;
    level++;
  }
  const maxNeeded = xpRequiredForLevel(100);
  return { level: 100, currentXp: maxNeeded, nextLevelXp: maxNeeded, progressPct: 100 };
}

/** Computes Kill/Death ratio using matches - wins as deaths (min 1 denominator). */
export function calculateKdRatio(kills: number, matches: number, wins: number): string {
  const deaths = Math.max(1, Math.max(0, matches) - Math.max(0, wins));
  return (Math.max(0, kills) / deaths).toFixed(2);
}

/** Computes Rank Point delta: rewards wins & kills, penalizes early elimination. */
export function calculateRpDelta(won: boolean, placement: number, kills: number, totalPlayers = TOTAL_MATCH_PLAYERS): number {
  const safeKills = Math.max(0, Math.floor(kills));
  const safeTotal = Math.max(16, totalPlayers);
  const safePlace = Math.max(1, Math.min(safeTotal, Math.floor(placement)));
  if (won) {
    return 90 + safeKills * 16;
  }
  const normalized = safePlace / safeTotal;
  if (normalized >= 0.72) {
    return Math.max(-35, Math.round(-30 + (1 - normalized) * 40 + safeKills * 8));
  }
  if (normalized >= 0.4) {
    return Math.max(-18, Math.round((0.55 - normalized) * 45 + safeKills * 10));
  }
  return Math.round((0.75 - normalized) * 65 + safeKills * 12);
}

/** Computes XP earned from a match. */
export function calculateMatchXp(won: boolean, placement: number, kills: number, survivalSec: number): number {
  const placementBonus = won ? 160 : Math.max(15, (TOTAL_MATCH_PLAYERS + 1 - placement) * 3);
  const killXp = Math.max(0, kills) * 35;
  const timeXp = Math.floor(Math.max(0, survivalSec) * 0.8);
  return placementBonus + killXp + timeXp;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const cleaned = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
}

export function deriveCallsignFromEmail(email: string): string {
  const local = normalizeEmail(email).split('@')[0] || 'Striker';
  const clean = local.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 14);
  return clean.length >= 2 ? clean : `PRB_${clean || 'Hero'}`;
}

/** Deterministic unique 6-digit Player UID formatted as PRB-XXXXXX */
export function generateUidFromSeed(seed: string): string {
  const input = normalizeEmail(seed) || 'guest@prb.gg';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const sixDigits = (100000 + (h % 900000)).toString();
  return `PRB-${sixDigits}`;
}

/** Deterministic shareable Squad Room Code formatted as SQ-XXXXX */
export function generateSquadCode(seed: string): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let h = 5381 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) + h + seed.charCodeAt(i)) >>> 0;
  }
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += alphabet[h % alphabet.length];
    h = Math.imul(h ^ (h >>> 11), 2246822519) >>> 0;
  }
  return `SQ-${code}`;
}

/** Pure deterministic hash for optional PIN/password local verification (never stores plain text). */
export function hashPin(email: string, pin: string): string {
  const input = `${normalizeEmail(email)}::${pin.trim()}::prb-v2`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function getSpinCooldownRemainingMs(lastSpinAt: number | null, now = Date.now()): number {
  if (!lastSpinAt) return 0;
  return Math.max(0, lastSpinAt + DAILY_SPIN_COOLDOWN_MS - now);
}

export function canClaimDailySpin(lastSpinAt: number | null, now = Date.now()): boolean {
  return getSpinCooldownRemainingMs(lastSpinAt, now) === 0;
}

export function computeWheelTargetAngle(currentRotationDeg: number, prizeIndex: number, extraSpins = 5): number {
  const sliceCount = SPIN_PRIZES.length;
  const sliceDeg = 360 / sliceCount;
  const idx = ((prizeIndex % sliceCount) + sliceCount) % sliceCount;
  const desiredMod = (360 - (idx * sliceDeg + sliceDeg / 2)) % 360;
  const currentMod = ((currentRotationDeg % 360) + 360) % 360;
  const deltaToTarget = (desiredMod - currentMod + 360) % 360;
  return currentRotationDeg + extraSpins * 360 + deltaToTarget;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function unlockOrEquipArmorSkin(profile: PlayerProfile, skinId: string): PlayerProfile {
  const skin = SKIN_OPTIONS.find((s) => s.id === skinId);
  if (!skin) return profile;
  if (profile.unlockedSkins.includes(skinId) || skin.cost === 0) {
    return { ...profile, skinId };
  }
  if (profile.coins < skin.cost) return profile;
  return {
    ...profile,
    coins: profile.coins - skin.cost,
    unlockedSkins: [...profile.unlockedSkins, skinId],
    skinId,
  };
}

export function unlockOrEquipGunSkin(profile: PlayerProfile, gunSkinId: string): PlayerProfile {
  const skin = GUN_SKINS.find((g) => g.id === gunSkinId);
  if (!skin) return profile;
  if (profile.unlockedGunSkins.includes(gunSkinId) || skin.cost === 0) {
    return {
      ...profile,
      equippedGunSkins: {
        ...profile.equippedGunSkins,
        [skin.weaponId]: gunSkinId,
      },
    };
  }
  if (profile.coins < skin.cost) return profile;
  return {
    ...profile,
    coins: profile.coins - skin.cost,
    unlockedGunSkins: [...profile.unlockedGunSkins, gunSkinId],
    equippedGunSkins: {
      ...profile.equippedGunSkins,
      [skin.weaponId]: gunSkinId,
    },
  };
}

export function upgradeWeaponLevel(profile: PlayerProfile, weaponId: WeaponId): PlayerProfile {
  const curLevel = profile.weaponLevels[weaponId];
  if (curLevel >= 5) return profile;
  const cost = WEAPON_CONFIGS[weaponId].upgradeCosts[curLevel];
  if (profile.coins < cost) return profile;
  return {
    ...profile,
    coins: profile.coins - cost,
    weaponLevels: {
      ...profile.weaponLevels,
      [weaponId]: curLevel + 1,
    },
  };
}

/** Filters friends/directory directory by UID or callsign (case-insensitive). */
export function searchPlayersByUidOrName(directory: FriendEntry[], query: string, excludeUid?: string): FriendEntry[] {
  const q = query.trim().toLowerCase();
  return directory.filter((entry) => {
    if (excludeUid && entry.uid === excludeUid) return false;
    if (!q) return true;
    return entry.uid.toLowerCase().includes(q) || entry.name.toLowerCase().includes(q);
  });
}

/** Adds a teammate into a Trio Squad (max 3 members including leader). */
export function inviteToTrioSquad(squad: SquadMember[], candidate: FriendEntry): SquadMember[] {
  if (squad.length >= MAX_SQUAD_SIZE) return squad;
  if (squad.some((m) => m.uid === candidate.uid)) return squad;
  return [
    ...squad,
    {
      uid: candidate.uid,
      name: candidate.name,
      avatarId: candidate.avatarId,
      level: candidate.level,
      rp: candidate.rp,
      skinId: candidate.skinId,
      weaponId: candidate.weaponId,
      gunSkinId: candidate.gunSkinId,
    },
  ];
}

export function removeFromTrioSquad(squad: SquadMember[], uid: string): SquadMember[] {
  return squad.filter((m) => m.isLeader || m.uid !== uid);
}

/** Builds a safe WhatsApp share link containing the Squad Room Code and direct join URL. */
export function buildWhatsAppSquadInviteUrl(squadCode: string, leaderName: string, appUrl: string): string {
  const cleanUrl = appUrl.split('?')[0];
  const joinUrl = `${cleanUrl}?squad=${encodeURIComponent(squadCode)}`;
  const message = `Join my 3-Player Trio Squad in PRB Battle Royale! Leader: ${leaderName} | Squad Code: ${squadCode} | Play now: ${joinUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function applyMatchOutcome(
  profile: PlayerProfile,
  outcome: { won: boolean; placement: number; kills: number; survivalSec: number; coinsEarned: number },
) {
  const prevRank = getRankForRp(profile.rp);
  const rpDelta = calculateRpDelta(outcome.won, outcome.placement, outcome.kills);
  const newRp = Math.max(0, profile.rp + rpDelta);
  const newRank = getRankForRp(newRp);

  const prevLevel = calculateLevelFromXp(profile.xp).level;
  const xpEarned = calculateMatchXp(outcome.won, outcome.placement, outcome.kills, outcome.survivalSec);
  const newXp = profile.xp + xpEarned;
  const newLevel = calculateLevelFromXp(newXp).level;

  const updatedProfile: PlayerProfile = {
    ...profile,
    coins: profile.coins + outcome.coinsEarned,
    rp: newRp,
    xp: newXp,
    level: newLevel,
    totalKills: profile.totalKills + outcome.kills,
    totalMatches: profile.totalMatches + 1,
    wins: profile.wins + (outcome.won ? 1 : 0),
    bestSurvivalSec: Math.max(profile.bestSurvivalSec, Math.floor(outcome.survivalSec)),
  };

  return {
    updatedProfile,
    rpDelta,
    newRp,
    previousRank: prevRank,
    newRank,
    xpEarned,
    previousLevel: prevLevel,
    newLevel,
    leveledUp: newLevel > prevLevel,
    arStats: getEffectiveWeaponStats('ar', updatedProfile.weaponLevels.ar, updatedProfile.equippedGunSkins.ar),
  };
}

/** Builds a direct UPI payment deep link pre-filled with pranay410@fam, amount, and order note. */
export function buildUpiDeepLink(pack: TopUpPack): string {
  return `upi://pay?pa=${UPI_PAYMENT_ID}&pn=${encodeURIComponent(UPI_PAYEE_NAME)}&am=${pack.amountInr}&cu=INR&tn=${encodeURIComponent(pack.note)}`;
}

/** Validates a 12-digit UPI Reference/UTR number and rejects previously redeemed UTRs. */
export function validateUtrNumber(
  raw: string,
  usedUtrs: readonly string[],
): { ok: boolean; utr: string; error?: string } {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) {
    return { ok: false, utr: '', error: 'Please enter your 12-digit UPI Reference / UTR number.' };
  }
  if (!/^\d{12}$/.test(cleaned)) {
    return { ok: false, utr: cleaned, error: 'UTR number must be exactly 12 digits (numbers only).' };
  }
  if (usedUtrs.includes(cleaned)) {
    return { ok: false, utr: cleaned, error: 'This UTR number has already been redeemed.' };
  }
  return { ok: true, utr: cleaned };
}

/** Applies a verified Top-Up pack purchase, awarding coins, bonus Neon Hat, and saving the receipt. */
export function applyTopUpPurchase(
  profile: PlayerProfile,
  pack: TopUpPack,
  utr: string,
  now = Date.now(),
): { updatedProfile: PlayerProfile; receipt: TopUpReceipt } {
  const receipt: TopUpReceipt = {
    id: `TXN-${utr.slice(-6)}-${now.toString(36).slice(-4).toUpperCase()}`,
    packId: pack.id,
    packTitle: pack.title,
    amountInr: pack.amountInr,
    coins: pack.coins,
    ...(pack.bonusItem ? { bonusItem: pack.bonusItem } : {}),
    utr,
    timestamp: now,
  };

  const unlocksHat = pack.id === 'coins-2000-hat';
  const prevHistory = Array.isArray(profile.topUpHistory) ? profile.topUpHistory : [];
  const updatedProfile: PlayerProfile = {
    ...profile,
    coins: profile.coins + pack.coins,
    topUpHistory: [receipt, ...prevHistory],
    neonHatUnlocked: Boolean(profile.neonHatUnlocked || unlocksHat),
    neonHatEquipped: unlocksHat ? true : Boolean(profile.neonHatEquipped),
  };

  return { updatedProfile, receipt };
}

export interface BotDifficultyProfile {
  tierName: 'Rookie' | 'Skilled' | 'Veteran' | 'Pro Squad' | 'Grandmaster';
  level: number;
  maxHp: number;
  damageMultiplier: number;
  hitChanceBase: number;
  fireIntervalFactor: number;
  headshotChance: number;
  strafeSpeed: number;
  aggroRange: number;
  inaccuracyFactor: number;
  eliteRatio: number;
}

/** Scales enemy bot lethality, toughness, accuracy, and tactics as player level rises. */
export function computeBotDifficultyForLevel(playerLevel: number): BotDifficultyProfile {
  const lvl = Math.max(1, Math.floor(Number.isFinite(playerLevel) ? playerLevel : 1));
  const t = Math.min(1, (lvl - 1) / 24); // Smooth ramp from Lv 1 -> Lv 25+

  const tierName: BotDifficultyProfile['tierName'] =
    lvl >= 21 ? 'Grandmaster' : lvl >= 13 ? 'Pro Squad' : lvl >= 7 ? 'Veteran' : lvl >= 3 ? 'Skilled' : 'Rookie';

  return {
    tierName,
    level: lvl,
    maxHp: Math.round(100 + t * 60), // 100 -> 160 HP
    damageMultiplier: Number((1.0 + t * 1.65).toFixed(2)), // 1.0x -> 2.65x DMG
    hitChanceBase: Number((0.36 + t * 0.42).toFixed(2)), // 36% -> 78% base hit rate
    fireIntervalFactor: Number((1.0 - t * 0.5).toFixed(2)), // 1.0x -> 0.50x cooldown (2x faster!)
    headshotChance: Number((0.05 + t * 0.23).toFixed(2)), // 5% -> 28% headshot chance
    strafeSpeed: Number((3.8 + t * 1.55).toFixed(2)), // 3.8 -> 5.35 m/s strafe/push speed
    aggroRange: Math.round(62 + t * 40), // 62m -> 102m sight range
    inaccuracyFactor: Number((1.0 - t * 0.58).toFixed(2)), // 1.0x -> 0.42x tighter spread
    eliteRatio: Number((Math.min(0.45, Math.max(0, (lvl - 2) * 0.025))).toFixed(2)), // up to 45% Elites
  };
}


