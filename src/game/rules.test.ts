import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_SPIN_COOLDOWN_MS,
  MATCH_DURATION_SEC,
  MAX_SQUAD_SIZE,
  TOTAL_MATCH_PLAYERS,
  ZONE_WAIT_SEC,
  applyMatchOutcome,
  applyTopUpPurchase,
  buildUpiDeepLink,
  buildWhatsAppSquadInviteUrl,
  calculateKdRatio,
  calculateLevelFromXp,
  calculateMatchXp,
  calculateRpDelta,
  canClaimDailySpin,
  computeBotDifficultyForLevel,
  computeGearDamageFactor,
  computeWheelTargetAngle,
  deriveCallsignFromEmail,
  formatCountdown,
  generateSquadCode,
  generateUidFromSeed,
  hashPin,
  inviteToTrioSquad,
  isValidEmail,
  removeFromTrioSquad,
  searchPlayersByUidOrName,
  unlockOrEquipArmorSkin,
  unlockOrEquipGunSkin,
  upgradeWeaponLevel,
  validateUtrNumber,
  xpRequiredForLevel,
} from './rules';
import {
  FriendEntry,
  PlayerProfile,
  SquadMember,
  TOP_UP_PACKS,
  getEffectiveWeaponStats,
  getRankForRp,
} from './types';

function makeProfile(overrides?: Partial<PlayerProfile>): PlayerProfile {
  return {
    uid: 'PRB-492810',
    email: 'test@prb.gg',
    name: 'TestHero',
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
    rp: 600,
    totalKills: 10,
    totalMatches: 5,
    wins: 1,
    bestSurvivalSec: 95,
    weaponLevels: { ar: 1, sniper: 1, shotgun: 1 },
    lastSpinAt: null,
    cameraMode: 'tps',
    muted: false,
    friendUids: ['PRB-781204'],
    sentRequests: [],
    squadCode: 'SQ-4928',
    ...overrides,
  };
}

function makeFriend(uid: string, name: string): FriendEntry {
  return {
    uid,
    name,
    avatarId: 'shield',
    level: 10,
    rp: 1500,
    status: 'online',
    skinId: 'cyberpunk-jacket',
    weaponId: 'ar',
    gunSkinId: 'ar-neon-ak',
    isSimulated: true,
  };
}

test('XP and level curve advances accurately', () => {
  const lvl1 = calculateLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.currentXp, 0);
  assert.equal(lvl1.nextLevelXp, xpRequiredForLevel(1));

  const lvl2 = calculateLevelFromXp(xpRequiredForLevel(1) + 45);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.currentXp, 45);
  assert.ok(lvl2.progressPct > 0 && lvl2.progressPct < 100);
});

test('K/D ratio handles zero deaths and positive ratios safely', () => {
  assert.equal(calculateKdRatio(10, 5, 1), '2.50');
  assert.equal(calculateKdRatio(8, 2, 2), '8.00');
  assert.equal(calculateKdRatio(0, 0, 0), '0.00');
});

test('RP delta rewards wins and penalizes early elimination across 70 players', () => {
  assert.ok(calculateRpDelta(true, 1, 5) > 150);
  assert.ok(calculateRpDelta(false, 10, 2) > 0);
  assert.ok(calculateRpDelta(false, 70, 0) < 0);
  assert.ok(calculateRpDelta(false, 60, 0) < 0);
  assert.equal(getRankForRp(0).name, 'Bronze');
  assert.equal(getRankForRp(4600).name, 'PRB Grandmaster');
});

test('overhaul match settings and helmet/vest damage mitigation factors', () => {
  assert.equal(TOTAL_MATCH_PLAYERS, 70);
  assert.equal(MATCH_DURATION_SEC, 900);
  assert.equal(ZONE_WAIT_SEC, 120);

  // Body shots use vest level
  assert.equal(computeGearDamageFactor(3, 0, false), 1.0);
  assert.equal(computeGearDamageFactor(0, 1, false), 0.78);
  assert.equal(computeGearDamageFactor(0, 2, false), 0.62);
  assert.equal(computeGearDamageFactor(0, 3, false), 0.45);

  // Head shots use helmet level
  assert.equal(computeGearDamageFactor(0, 3, true), 1.0);
  assert.equal(computeGearDamageFactor(1, 0, true), 0.78);
  assert.equal(computeGearDamageFactor(2, 0, true), 0.62);
  assert.equal(computeGearDamageFactor(3, 0, true), 0.45);

  // Clamping out-of-range levels
  assert.equal(computeGearDamageFactor(-1, 5, true), 1.0);
  assert.equal(computeGearDamageFactor(-1, 5, false), 0.45);
});

test('email validation, callsign derivation, and deterministic PIN hashing', () => {
  assert.equal(isValidEmail('player@example.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail(''), false);
  assert.equal(deriveCallsignFromEmail('Hero.X@prb.gg'), 'herox');
  assert.equal(hashPin('a@b.com', '1234'), hashPin('A@B.COM', '1234'));
  assert.notEqual(hashPin('a@b.com', '1234'), hashPin('a@b.com', '5678'));
});

test('daily spin wheel cooldown and target angle math', () => {
  const now = 1_000_000_000;
  assert.equal(canClaimDailySpin(null, now), true);
  assert.equal(canClaimDailySpin(now - 1000, now), false);
  assert.equal(canClaimDailySpin(now - DAILY_SPIN_COOLDOWN_MS, now), true);

  const targetAngle = computeWheelTargetAngle(0, 3, 5);
  assert.ok(targetAngle > 360 * 5);
  assert.equal(formatCountdown(3661_000), '01:01:01');
});

test('Vault outfits, gun skins, and Plasma Shotgun damage bonuses work end-to-end', () => {
  let p = makeProfile({ coins: 500 });
  p = unlockOrEquipArmorSkin(p, 'cyberpunk-jacket');
  assert.equal(p.coins, 220);
  assert.equal(p.skinId, 'cyberpunk-jacket');
  assert.ok(p.unlockedSkins.includes('cyberpunk-jacket'));

  // Insufficient coins leaves profile unchanged
  const afterFail = unlockOrEquipGunSkin(p, 'sniper-golden');
  assert.equal(afterFail.coins, 220);
  assert.equal(afterFail.equippedGunSkins.sniper, 'sniper-standard');

  // Give enough coins and unlock Neon AK + Golden Sniper + Plasma Shotgun
  p = { ...p, coins: 1200 };
  p = unlockOrEquipGunSkin(p, 'ar-neon-ak');
  p = unlockOrEquipGunSkin(p, 'sniper-golden');
  p = unlockOrEquipGunSkin(p, 'shotgun-plasma');
  assert.equal(p.equippedGunSkins.ar, 'ar-neon-ak');
  assert.equal(p.equippedGunSkins.sniper, 'sniper-golden');
  assert.equal(p.equippedGunSkins.shotgun, 'shotgun-plasma');
  assert.equal(p.coins, 1200 - 260 - 340 - 310);

  const standardAr = getEffectiveWeaponStats('ar', 1, 'ar-standard');
  const neonAr = getEffectiveWeaponStats('ar', 1, 'ar-neon-ak');
  assert.equal(neonAr.damage, standardAr.damage + 8);
  assert.ok(neonAr.fireInterval < standardAr.fireInterval);

  const standardSniper = getEffectiveWeaponStats('sniper', 1, 'sniper-standard');
  const goldenSniper = getEffectiveWeaponStats('sniper', 1, 'sniper-golden');
  assert.equal(goldenSniper.damage, standardSniper.damage + 26);

  const standardShotgun = getEffectiveWeaponStats('shotgun', 1, 'shotgun-standard');
  const plasmaShotgun = getEffectiveWeaponStats('shotgun', 1, 'shotgun-plasma');
  assert.equal(plasmaShotgun.damage, standardShotgun.damage + 24);

  p = upgradeWeaponLevel(p, 'ar');
  assert.equal(p.weaponLevels.ar, 2);
});

test('UID generation, friend search, Trio Squad cap (3), removal, and WhatsApp invite link', () => {
  const uid1 = generateUidFromSeed('hero@prb.gg');
  const uid2 = generateUidFromSeed('HERO@PRB.GG');
  assert.match(uid1, /^PRB-\d{6}$/);
  assert.equal(uid1, uid2);

  const code = generateSquadCode('PRB-492810');
  assert.match(code, /^SQ-[A-Z0-9]{4,6}$/);

  const directory: FriendEntry[] = [
    makeFriend('PRB-111111', 'Aryan_X'),
    makeFriend('PRB-222222', 'KiraVortex'),
    makeFriend('PRB-333333', 'GhostRider'),
    makeFriend('PRB-444444', 'NovaKing'),
  ];

  assert.equal(searchPlayersByUidOrName(directory, '222222', 'PRB-492810').length, 1);
  assert.equal(searchPlayersByUidOrName(directory, 'aryan', 'PRB-492810')[0]?.name, 'Aryan_X');
  assert.equal(searchPlayersByUidOrName(directory, 'PRB-111111', 'PRB-111111').length, 0);

  const leader: SquadMember = {
    uid: 'PRB-492810',
    name: 'Leader',
    avatarId: 'crown',
    level: 5,
    rp: 800,
    skinId: 'tactical-military',
    weaponId: 'ar',
    gunSkinId: 'ar-standard',
    isLeader: true,
  };

  let squad: SquadMember[] = [leader];
  squad = inviteToTrioSquad(squad, directory[0]);
  squad = inviteToTrioSquad(squad, directory[1]);
  assert.equal(squad.length, MAX_SQUAD_SIZE);

  // Duplicate and 4th player are rejected (strict max 3)
  assert.equal(inviteToTrioSquad(squad, directory[0]).length, MAX_SQUAD_SIZE);
  assert.equal(inviteToTrioSquad(squad, directory[2]).length, MAX_SQUAD_SIZE);

  // Leader cannot be kicked, teammate can
  assert.equal(removeFromTrioSquad(squad, leader.uid).length, 3);
  const afterKick = removeFromTrioSquad(squad, directory[0].uid);
  assert.equal(afterKick.length, 2);
  assert.ok(!afterKick.some((m) => m.uid === directory[0].uid));

  const waUrl = buildWhatsAppSquadInviteUrl('SQ-7788', 'Leader', 'https://prb.gg/?foo=bar');
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(waUrl).includes('SQ-7788'));
  assert.ok(decodeURIComponent(waUrl).includes('squad=SQ-7788'));
});

test('applyMatchOutcome updates level, XP, RP, wins, and kills', () => {
  const p = makeProfile({ xp: 150, level: 1, rp: 480, wins: 0, totalMatches: 0, totalKills: 0 });
  const xpGain = calculateMatchXp(true, 1, 4, 120);
  assert.ok(xpGain > 300);

  const res = applyMatchOutcome(p, {
    won: true,
    placement: 1,
    kills: 4,
    survivalSec: 120,
    coinsEarned: 320,
  });
  assert.equal(res.leveledUp, true);
  assert.equal(res.newRank.name, 'Silver');
  assert.equal(res.updatedProfile.wins, 1);
  assert.equal(res.updatedProfile.totalKills, 4);
  assert.equal(res.updatedProfile.coins, p.coins + 320);
});

test('UPI deep links, 12-digit UTR validation, and Top-Up pack delivery work cleanly', () => {
  const pack59 = TOP_UP_PACKS.find((p) => p.amountInr === 59)!;
  const pack99 = TOP_UP_PACKS.find((p) => p.amountInr === 99)!;

  assert.equal(
    buildUpiDeepLink(pack59),
    'upi://pay?pa=pranay410@fam&pn=PRB%20Gaming&am=59&cu=INR&tn=PRB_1000_Coins',
  );
  assert.equal(
    buildUpiDeepLink(pack99),
    'upi://pay?pa=pranay410@fam&pn=PRB%20Gaming&am=99&cu=INR&tn=PRB_2000_Coins',
  );

  // Reject empty, short, non-numeric, and duplicate UTRs
  assert.equal(validateUtrNumber('', []).ok, false);
  assert.equal(validateUtrNumber('12345', []).ok, false);
  assert.equal(validateUtrNumber('12345678901a', []).ok, false);
  assert.equal(validateUtrNumber('436512890123', ['436512890123']).ok, false);

  const valid = validateUtrNumber(' 436512890123 ', ['999999999999']);
  assert.equal(valid.ok, true);
  assert.equal(valid.utr, '436512890123');

  // Apply ₹59 pack (coins only)
  const p0 = makeProfile({ coins: 650 });
  const r1 = applyTopUpPurchase(p0, pack59, '436512890123', 1_700_000_000_000);
  assert.equal(r1.updatedProfile.coins, 1650);
  assert.equal(r1.updatedProfile.neonHatUnlocked, false);
  assert.equal(r1.updatedProfile.topUpHistory?.length, 1);
  assert.equal(r1.receipt.utr, '436512890123');

  // Apply ₹99 pack (2,000 coins + bonus Neon Hat unlocked & equipped)
  const r2 = applyTopUpPurchase(r1.updatedProfile, pack99, '536512890456', 1_700_000_005_000);
  assert.equal(r2.updatedProfile.coins, 3650);
  assert.equal(r2.updatedProfile.neonHatUnlocked, true);
  assert.equal(r2.updatedProfile.neonHatEquipped, true);
  assert.equal(r2.updatedProfile.topUpHistory?.length, 2);
  assert.equal(r2.receipt.bonusItem, 'Neon Hat');
});

test('enemy bot difficulty scales tougher as player level increases', () => {
  const lv1 = computeBotDifficultyForLevel(1);
  const lv8 = computeBotDifficultyForLevel(8);
  const lv22 = computeBotDifficultyForLevel(22);

  assert.equal(lv1.tierName, 'Rookie');
  assert.equal(lv8.tierName, 'Veteran');
  assert.equal(lv22.tierName, 'Grandmaster');

  assert.ok(lv8.maxHp > lv1.maxHp);
  assert.ok(lv22.maxHp > lv8.maxHp);
  assert.ok(lv8.damageMultiplier > lv1.damageMultiplier);
  assert.ok(lv22.damageMultiplier > lv8.damageMultiplier);
  assert.ok(lv22.hitChanceBase > lv8.hitChanceBase && lv8.hitChanceBase > lv1.hitChanceBase);
  assert.ok(lv22.fireIntervalFactor < lv8.fireIntervalFactor && lv8.fireIntervalFactor < lv1.fireIntervalFactor);
  assert.ok(lv22.headshotChance > lv1.headshotChance);
  assert.ok(lv22.eliteRatio > lv8.eliteRatio && lv8.eliteRatio > lv1.eliteRatio);
  assert.ok(lv22.aggroRange > lv1.aggroRange);
});


