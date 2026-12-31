import { Coins, Home, RotateCcw, Share2, Trophy } from 'lucide-react';
import { buildLeaderboard, formatTime } from '../game/storage';
import { MatchSummary, PlayerProfile } from '../game/types';

interface MatchResultModalProps {
  summary: MatchSummary;
  profile: PlayerProfile;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function MatchResultModal({
  summary,
  profile,
  onPlayAgain,
  onReturnLobby,
}: MatchResultModalProps) {
  const leaderboard = buildLeaderboard(profile);
  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const challengeText = summary.won
    ? `PRB BOOYAH! I just won #1 in PRB 3D Battle Royale with ${summary.kills} kills and survived ${formatTime(summary.survivalSec)}! Rank: ${summary.newRank.name} (${summary.newRp} RP). Beat my score: ${shareUrl}`
    : `I finished #${summary.placement} in PRB 3D Battle Royale with ${summary.kills} kills! Rank: ${summary.newRank.name} (${summary.newRp} RP). Challenge me: ${shareUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(challengeText)}`;

  return (
    <div className="fixed inset-0 z-30 bg-[#05080d]/80 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#0d131d] border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto">
        <div className="text-center mb-5">
          <div className="inline-flex items-center gap-2 font-display font-bold text-xs tracking-wider text-slate-300 mb-1.5">
            <Trophy className={`w-4 h-4 ${summary.won ? 'text-amber-400' : 'text-rose-400'}`} />
            <span>
              Rank #{summary.placement} / {summary.totalPlayers}
            </span>
          </div>
          <h2
            className={`font-display font-extrabold text-3xl sm:text-4xl tracking-wide ${
              summary.won ? 'text-amber-400' : 'text-white'
            }`}
          >
            {summary.won ? 'PRB BOOYAH!' : 'MATCH OVER'}
          </h2>
          <p className="text-xs text-slate-300 mt-1.5 font-mono-num">
            {summary.newRank.name} ·{' '}
            <span className={summary.rpDelta >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {summary.rpDelta >= 0 ? `+${summary.rpDelta}` : summary.rpDelta} RP
            </span>{' '}
            ({summary.newRp} RP) · +{summary.xpEarned} XP
          </p>
          {summary.leveledUp && (
            <div className="mt-2 inline-block text-xs font-display font-bold text-amber-300 bg-amber-500/20 border border-amber-400/40 rounded-lg px-3 py-1">
              Level Up! Now Level {summary.newLevel}
            </div>
          )}
        </div>

        {/* Stat Strip */}
        <div className="grid grid-cols-4 gap-2 mb-5">
          {[
            { label: 'Kills', value: String(summary.kills), color: 'text-rose-400' },
            { label: 'Time', value: formatTime(summary.survivalSec), color: 'text-sky-400' },
            { label: 'Damage', value: String(summary.damageDealt), color: 'text-white' },
            { label: 'Coins', value: `+${summary.coinsEarned}`, color: 'text-amber-400' },
          ].map((stat) => (
            <div key={stat.label} className="bg-slate-900/90 border border-white/10 rounded-xl p-2.5 text-center">
              <div className={`font-mono-num font-bold text-base sm:text-lg ${stat.color}`}>{stat.value}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Leaderboard Comparison */}
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold mb-2">
            <span>Leaderboard</span>
            <span className="flex items-center gap-1 text-amber-400 font-mono-num">
              <Coins className="w-3.5 h-3.5" /> {profile.coins} Total
            </span>
          </div>
          <div className="space-y-1 max-h-[140px] overflow-y-auto pr-1">
            {leaderboard.slice(0, 5).map((entry, idx) => (
              <div
                key={`${entry.name}-${idx}`}
                className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs ${
                  entry.isPlayer
                    ? 'bg-amber-500/20 border border-amber-400/50 text-white font-bold'
                    : 'bg-slate-900/75 text-slate-300'
                }`}
              >
                <span className="truncate">
                  #{idx + 1} {entry.name} {entry.isPlayer ? '(You)' : ''}
                </span>
                <span className="font-mono-num shrink-0">
                  {entry.rp} RP · {entry.kills}K
                </span>
              </div>
            ))}
          </div>
        </div>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full mb-3 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors"
        >
          <Share2 className="w-4 h-4" />
          <span>Challenge Friends on WhatsApp</span>
        </a>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onReturnLobby}
            className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Lobby</span>
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
