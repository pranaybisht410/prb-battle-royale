import { useState } from 'react';
import { Award, Check, Copy, LogOut, X } from 'lucide-react';
import { calculateKdRatio, calculateLevelFromXp } from '../game/rules';
import { formatTime } from '../game/storage';
import {
  AVATAR_BADGES,
  AvatarId,
  PlayerProfile,
  RANK_TIERS,
  getNextRank,
  getRankForRp,
} from '../game/types';
import { AvatarIcon } from './AvatarIcon';

interface PlayerProfileModalProps {
  profile: PlayerProfile;
  onSaveProfile: (patch: Partial<PlayerProfile>) => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function PlayerProfileModal({
  profile,
  onSaveProfile,
  onSignOut,
  onClose,
}: PlayerProfileModalProps) {
  const [draftName, setDraftName] = useState(profile.name);
  const [draftAvatar, setDraftAvatar] = useState<AvatarId>(profile.avatarId);
  const [savedNote, setSavedNote] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const lvlState = calculateLevelFromXp(profile.xp);
  const rank = getRankForRp(profile.rp);
  const nextRank = getNextRank(profile.rp);
  const rankProgress = nextRank
    ? Math.max(0, Math.min(100, ((profile.rp - rank.minRp) / (nextRank.minRp - rank.minRp)) * 100))
    : 100;
  const kd = calculateKdRatio(profile.totalKills, profile.totalMatches, profile.wins);

  const handleSave = () => {
    const clean = draftName.trim().slice(0, 18) || profile.name;
    onSaveProfile({ name: clean, avatarId: draftAvatar });
    setSavedNote(true);
    window.setTimeout(() => setSavedNote(false), 1600);
  };

  const handleCopyUid = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(profile.uid).catch(() => {});
    }
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1500);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Player Profile"
    >
      <div className="w-full max-w-2xl bg-[#0d131d] border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <AvatarIcon avatarId={draftAvatar} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-xl text-white truncate">
                {profile.name}
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-mono-num text-[11px] font-bold text-amber-400">
                  UID: {profile.uid}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
                >
                  {copiedUid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUid ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {profile.email} · Level {lvlState.level}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-display font-bold text-xs" style={{ color: rank.color }}>
                  {rank.name}
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-xs text-slate-200">{profile.rp} RP</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-2 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two-column layout: Edit identity + Stats & Rank roadmap */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-4">
            <div>
              <label htmlFor="profile-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                Custom In-Game Name
              </label>
              <input
                id="profile-name-input"
                type="text"
                maxLength={18}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                placeholder="Enter callsign"
              />
            </div>

            <div>
              <div className="text-xs font-medium text-slate-300 mb-2">Choose Avatar Badge</div>
              <div className="grid grid-cols-6 gap-2">
                {AVATAR_BADGES.map((badge) => {
                  const active = draftAvatar === badge.id;
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => setDraftAvatar(badge.id)}
                      title={badge.name}
                      aria-label={`Select ${badge.name} avatar`}
                      className={`p-1 rounded-xl border-2 flex items-center justify-center transition-transform cursor-pointer ${
                        active ? 'border-amber-400 scale-105' : 'border-transparent hover:border-white/20'
                      }`}
                    >
                      <AvatarIcon avatarId={badge.id} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {savedNote ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Profile Saved</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full py-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-white/10 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account / Sign Out</span>
            </button>
          </div>

          <div className="space-y-4">
            {/* Level & XP Bar */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 font-semibold">Level {lvlState.level}</span>
                <span className="font-mono-num text-amber-400">
                  {lvlState.currentXp} / {lvlState.nextLevelXp} XP
                </span>
              </div>
              <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${lvlState.progressPct}%` }}
                />
              </div>
            </div>

            {/* Key Combat Stats */}
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Total Matches', value: String(profile.totalMatches), color: 'text-white' },
                { label: 'Wins / BOOYAH', value: String(profile.wins), color: 'text-amber-400' },
                { label: 'Total Kills', value: String(profile.totalKills), color: 'text-rose-400' },
                { label: 'K/D Ratio', value: kd, color: 'text-sky-400' },
              ].map((st) => (
                <div
                  key={st.label}
                  className="bg-slate-900/90 border border-white/10 rounded-xl px-3 py-2.5"
                >
                  <div className={`font-mono-num font-bold text-lg leading-tight ${st.color}`}>
                    {st.value}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{st.label}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Best Survival</span>
              <span className="font-mono-num text-slate-200">{formatTime(profile.bestSurvivalSec)}</span>
            </div>

            {/* Rank Tier Roadmap */}
            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  Rank Progression
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {nextRank ? `${nextRank.minRp - profile.rp} RP to ${nextRank.name}` : 'Max Rank'}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden mb-2.5">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${rankProgress}%`, backgroundColor: rank.color }}
                />
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[10px]">
                {RANK_TIERS.map((tier) => {
                  const isCurrent = tier.name === rank.name;
                  return (
                    <span
                      key={tier.name}
                      className={`whitespace-nowrap ${isCurrent ? 'font-bold underline underline-offset-4' : 'text-slate-500'}`}
                      style={isCurrent ? { color: tier.color } : undefined}
                    >
                      {tier.name === 'PRB Grandmaster' ? 'Grandmaster' : tier.name}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
