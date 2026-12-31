import { useState } from 'react';
import { ArrowUpCircle, Check, Coins, Crosshair, Lock, Shirt, X } from 'lucide-react';
import {
  GUN_SKINS,
  PlayerProfile,
  SKIN_OPTIONS,
  WEAPON_CONFIGS,
  WeaponId,
  getEffectiveWeaponStats,
} from '../game/types';

interface ArmoryModalProps {
  profile: PlayerProfile;
  onUnlockOrEquipArmor: (skinId: string) => void;
  onUnlockOrEquipGunSkin: (gunSkinId: string) => void;
  onUpgradeWeapon: (weaponId: WeaponId) => void;
  onPreviewWeapon: (weaponId: WeaponId) => void;
  onClose: () => void;
}

const RARITY_COLOR: Record<string, string> = {
  Common: '#94a3b8',
  Standard: '#94a3b8',
  Rare: '#38bdf8',
  Epic: '#c084fc',
  Legendary: '#fbbf24',
  Mythic: '#fb7185',
};

export function ArmoryModal({
  profile,
  onUnlockOrEquipArmor,
  onUnlockOrEquipGunSkin,
  onUpgradeWeapon,
  onPreviewWeapon,
  onClose,
}: ArmoryModalProps) {
  const [tab, setTab] = useState<'outfits' | 'guns'>('outfits');

  return (
    <div
      className="pointer-events-auto fixed inset-y-0 right-0 z-50 w-full max-w-[420px] bg-[#0b1019] border-l border-white/15 shadow-2xl flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Vault & Store"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div>
          <h2 className="font-display font-extrabold text-base text-white">Vault / Store</h2>
          <p className="text-[10px] text-slate-400">Live 3D Outfit & Gun Skin preview</p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/40 rounded-lg px-2.5 py-1 font-mono-num text-xs font-bold text-amber-400">
            <Coins className="w-3.5 h-3.5" />
            <span>{profile.coins}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vault"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-2.5 border-b border-white/10">
        <button
          type="button"
          onClick={() => setTab('outfits')}
          className={`flex-1 py-2 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            tab === 'outfits'
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Shirt className="w-3.5 h-3.5" />
          <span>Outfits (Clothes)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('guns')}
          className={`flex-1 py-2 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            tab === 'guns'
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Gun Skins</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {tab === 'outfits' ? (
          <div className="grid grid-cols-1 gap-2.5">
            {SKIN_OPTIONS.map((skin) => {
              const unlocked = profile.unlockedSkins.includes(skin.id) || skin.cost === 0;
              const equipped = profile.skinId === skin.id;
              const canAfford = profile.coins >= skin.cost;

              return (
                <div
                  key={skin.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                    equipped
                      ? 'bg-amber-500/12 border-amber-400/70'
                      : 'bg-slate-900/80 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl border border-white/20 shrink-0 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${skin.primary} 55%, ${skin.accent} 55%)`,
                      }}
                    >
                      <div
                        className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border border-white/40"
                        style={{ backgroundColor: skin.visor }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{skin.name}</div>
                      <div
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: RARITY_COLOR[skin.rarity] }}
                      >
                        {skin.rarity} · {skin.outfitStyle}
                      </div>
                      <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                        {skin.description}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked && !canAfford}
                    onClick={() => onUnlockOrEquipArmor(skin.id)}
                    className={`px-3 py-2 rounded-lg text-[11px] font-bold shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
                      equipped
                        ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                        : unlocked
                        ? 'bg-slate-700 hover:bg-slate-600 text-white'
                        : canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Worn</span>
                      </>
                    ) : unlocked ? (
                      <span>Wear</span>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>{skin.cost}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          (['ar', 'sniper', 'shotgun'] as WeaponId[]).map((wId) => {
            const cfg = WEAPON_CONFIGS[wId];
            const lvl = profile.weaponLevels[wId];
            const equippedSkinId = profile.equippedGunSkins[wId];
            const eff = getEffectiveWeaponStats(wId, lvl, equippedSkinId);
            const upgradeCost = lvl < 5 ? cfg.upgradeCosts[lvl] : 0;
            const skins = GUN_SKINS.filter((g) => g.weaponId === wId);

            return (
              <div key={wId} className="space-y-2 pb-3 border-b border-white/10 last:border-b-0">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPreviewWeapon(wId)}
                    className="text-left cursor-pointer"
                  >
                    <div className="font-display font-bold text-sm text-white hover:text-amber-400 transition-colors">
                      {cfg.name}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono-num">
                      Lv {lvl}/5 · DMG {eff.damage} · ROF {(1 / eff.fireInterval).toFixed(1)}/s
                    </div>
                  </button>

                  {lvl < 5 ? (
                    <button
                      type="button"
                      disabled={profile.coins < upgradeCost}
                      onClick={() => onUpgradeWeapon(wId)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-[10px] transition-colors cursor-pointer"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>Up ({upgradeCost})</span>
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-emerald-400">MAX</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {skins.map((skin) => {
                    const unlocked = profile.unlockedGunSkins.includes(skin.id) || skin.cost === 0;
                    const equipped = equippedSkinId === skin.id;
                    const canAfford = profile.coins >= skin.cost;

                    return (
                      <div
                        key={skin.id}
                        className={`p-2.5 rounded-xl border transition-colors ${
                          equipped
                            ? 'bg-amber-500/12 border-amber-400/70'
                            : 'bg-slate-900/80 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg border border-white/20 shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${skin.bodyColor} 45%, ${skin.trimColor} 100%)`,
                              }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {skin.name}
                              </div>
                              <div
                                className="text-[10px] font-semibold"
                                style={{ color: RARITY_COLOR[skin.rarity] }}
                              >
                                {skin.rarity}
                                {skin.damageBonus > 0 ? ` · +${skin.damageBonus} DMG` : ''}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!unlocked && !canAfford}
                            onClick={() => {
                              onPreviewWeapon(wId);
                              onUnlockOrEquipGunSkin(skin.id);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold shrink-0 flex items-center gap-1 cursor-pointer ${
                              equipped
                                ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                                : unlocked
                                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                : canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {equipped ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Equipped</span>
                              </>
                            ) : unlocked ? (
                              <span>Equip</span>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>{skin.cost}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
