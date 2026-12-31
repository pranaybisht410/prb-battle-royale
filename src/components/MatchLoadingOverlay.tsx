import { Plane, Shield, Users } from 'lucide-react';

interface MatchLoadingOverlayProps {
  progress: number; // 0..100
  stageLabel: string;
}

const TIPS = [
  'Drop into Factory or Bazaar for Level 3 helmets, vests & sniper rifles.',
  'Parachute deploys automatically at 50% altitude — or tap Open Parachute early.',
  'Use cover walls and medkits to survive longer tactical gunfights.',
  'All 70 players jump from the C-130 — stay alert as you glide down!',
];

export function MatchLoadingOverlay({ progress, stageLabel }: MatchLoadingOverlayProps) {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  const tipIndex = Math.min(TIPS.length - 1, Math.floor((pct / 100) * TIPS.length));

  return (
    <div
      data-testid="match-loading-overlay"
      className="fixed inset-0 z-50 bg-[#080d14] flex flex-col items-center justify-between p-6 sm:p-10 select-none overflow-hidden"
    >
      {/* Subtle tactical grid backdrop (zero backdrop-blur for 60 FPS mobile) */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 35%, rgba(245, 158, 11, 0.22), transparent 55%), linear-gradient(rgba(148, 163, 184, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.08) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      />

      {/* Top info bar */}
      <div className="relative z-10 w-full max-w-2xl flex items-center justify-between text-[11px] font-mono-num text-slate-300">
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0f172a] border border-amber-400/35 text-amber-300 font-bold">
          <Plane className="w-3.5 h-3.5" />
          PRB ISLAND · 560×560m
        </span>
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0f172a] border border-white/15">
          <Users className="w-3.5 h-3.5 text-sky-400" />
          70 PLAYERS
        </span>
      </div>

      {/* Center brand emblem */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center mb-4 shadow-[0_0_32px_rgba(245,158,11,0.28)]">
          <Shield className="w-8 h-8 text-amber-400" />
        </div>
        <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-[0.14em] text-white">
          DEPLOYING TO <span className="text-amber-400">BATTLE</span>
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-sky-300/90 font-semibold tracking-wider uppercase">
          Himalaya Peak · Ganga Ghat · Mandir Chowk · Bazaar · Factory
        </p>
      </div>

      {/* Bottom progress bar & stage label */}
      <div className="relative z-10 w-full max-w-2xl space-y-2.5">
        <div className="flex items-end justify-between text-xs sm:text-sm">
          <span className="font-semibold text-slate-200 tracking-wide">{stageLabel}</span>
          <span
            data-testid="match-loading-pct"
            className="font-mono-num font-extrabold text-amber-400 text-base sm:text-lg"
          >
            {pct}%
          </span>
        </div>

        <div className="h-3 w-full rounded-full bg-slate-800/95 border border-white/15 overflow-hidden p-0.5">
          <div
            className="h-full rounded-full transition-all duration-100"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 55%, #22d3ee 100%)',
            }}
          />
        </div>

        <p className="text-[11px] sm:text-xs text-slate-400 text-center pt-1">
          TIP: {TIPS[tipIndex]}
        </p>
      </div>
    </div>
  );
}
