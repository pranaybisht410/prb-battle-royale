import { useEffect, useRef, useState } from 'react';
import { Wifi } from 'lucide-react';
import splashHeroImg from '../assets/images/prb_splash_hero_1798680039096.jpg';

interface SplashScreenProps {
  onComplete: () => void;
}

const LOADING_TIPS = [
  'Hold REVIVE + near a downed teammate to restore them with 65 HP.',
  'Aim for the head with AWM or Frost Sniper for massive headshot damage.',
  'Press C to crouch behind cover during intense Trio firefights.',
  'Share your Squad Room Code on WhatsApp to team up with real friends.',
  'Switch to Sunset mode in the Lobby for dramatic golden-hour lighting.',
];

function getStatusMessage(progress: number): string {
  if (progress < 25) return 'Initializing 3D Battleground Engine...';
  if (progress < 58) return 'Connecting to PRB Global Server...';
  if (progress < 84) return 'Loading Operators, Outfits & Weapon Vault...';
  if (progress < 100) return 'Synchronizing Trio Squad Matchmaking...';
  return 'Connected • Ready for Deployment';
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [fading, setFading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const doneRef = useRef(false);

  // Smooth 0 -> 100% progress sequence (~3.4s)
  useEffect(() => {
    const start = performance.now();
    const durationMs = 3400;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Slight realistic loading curve with momentary network burst
      const eased = t < 0.72 ? (t / 0.72) * 82 : 82 + ((t - 0.72) / 0.28) * 18;
      const pct = Math.min(100, Math.round(eased));
      setProgress(pct);

      if (t >= 1) {
        if (!doneRef.current) {
          doneRef.current = true;
          setFading(true);
          window.setTimeout(onComplete, 360);
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onComplete]);

  // Rotate gaming tips
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, []);

  // Fiery rising ember particles canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.clientWidth || window.innerWidth;
      canvas.height = canvas.clientHeight || window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: 48 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.1 + Math.random() * 2.8,
      vx: -0.35 + Math.random() * 0.7,
      vy: -(0.65 + Math.random() * 1.9),
      alpha: 0.3 + Math.random() * 0.7,
      hue: 16 + Math.random() * 34,
    }));

    let raf = 0;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const e of embers) {
        e.x += e.vx + Math.sin(e.y * 0.02) * 0.25;
        e.y += e.vy;
        if (e.y < -10) {
          e.y = canvas.height + 10;
          e.x = Math.random() * canvas.width;
        }
        if (e.x < -10) e.x = canvas.width + 10;
        if (e.x > canvas.width + 10) e.x = -10;

        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${e.hue}, 100%, 62%, ${e.alpha})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleSkip = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setProgress(100);
    setFading(true);
    window.setTimeout(onComplete, 260);
  };

  return (
    <div
      data-testid="splash-screen"
      className={`fixed inset-0 z-50 overflow-hidden bg-[#06090f] flex flex-col justify-between will-change-opacity transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-Bleed Cinematic Tactical Hero Artwork */}
      <img
        src={splashHeroImg}
        alt="PRB Battle Royale Tactical Hero"
        className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03]"
      />

      {/* Dramatic Dark Vignette & Color Grade */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,8,14,0.52) 0%, rgba(5,8,14,0.16) 40%, rgba(5,8,14,0.88) 88%, rgba(5,8,14,0.98) 100%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 72% 45%, rgba(245,158,11,0.18) 0%, transparent 55%)',
        }}
      />

      {/* Animated Fiery Ember Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Top Status Strip */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-3.5 sm:pt-5">
        <div className="flex items-center gap-2 bg-[#070b12]/80 border border-emerald-400/35 rounded-full px-3 py-1 text-[11px] font-mono-num text-emerald-300">
          <Wifi className="w-3.5 h-3.5 animate-pulse" />
          <span>PRB GLOBAL • LIVE</span>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="text-[11px] font-semibold text-slate-300 hover:text-amber-300 bg-[#070b12]/70 border border-white/15 px-3 py-1 rounded-full cursor-pointer transition-colors"
        >
          Skip
        </button>
      </div>

      {/* Center-Right Bold Metallic 3D Logo */}
      <div className="relative z-10 flex-1 flex items-center justify-center sm:justify-end sm:pr-[8vw] px-4">
        <div className="text-center sm:text-right select-none">
          <div className="inline-flex items-center gap-2.5 mb-2">
            <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-[0_0_20px_rgba(245,158,11,0.6)]" aria-hidden="true">
              <defs>
                <linearGradient id="prbMetal" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="48%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
              </defs>
              <polygon points="24,2 44,13 44,35 24,46 4,35 4,13" fill="url(#prbMetal)" />
              <polygon points="24,6.5 40,15.5 40,32.5 24,41.5 8,32.5 8,15.5" fill="#090d16" />
              <path d="M17.5 16.5h10c3.6 0 6 2 6 5.2 0 3.2-2.4 5.2-6 5.2h-5.8V33h-4.2V16.5zm4.2 6.8h5c1.5 0 2.4-.7 2.4-1.6 0-1-.9-1.6-2.4-1.6h-5v3.2z" fill="url(#prbMetal)" />
            </svg>
            <span className="font-mono-num text-[11px] sm:text-xs font-bold tracking-[0.28em] text-amber-300 uppercase">
              SEASON 1 • TRIO SQUAD
            </span>
          </div>

          <h1
            className="font-display font-extrabold text-6xl sm:text-8xl leading-[0.88] tracking-[0.06em]"
            style={{
              backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #fde68a 38%, #f59e0b 72%, #b45309 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'drop-shadow(0 6px 0 rgba(120,53,15,0.85)) drop-shadow(0 18px 34px rgba(0,0,0,0.85))',
            }}
          >
            PRB
          </h1>
          <div
            className="font-display font-extrabold text-lg sm:text-2xl tracking-[0.38em] mt-1.5"
            style={{
              backgroundImage: 'linear-gradient(90deg, #67e8f9 0%, #e0f2fe 50%, #fbbf24 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'drop-shadow(0 2px 10px rgba(6,182,212,0.45))',
            }}
          >
            BATTLE ROYALE
          </div>
        </div>
      </div>

      {/* Bottom Server Status + Animated Golden/Cyan Progress Bar + Gaming Tip */}
      <div className="relative z-10 px-5 sm:px-10 pb-4 sm:pb-6 space-y-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-display font-bold text-xs sm:text-sm text-amber-300 tracking-wide">
              {getStatusMessage(progress)}
            </div>
            <div className="text-[11px] text-slate-300/95 mt-0.5 max-w-[600px] truncate">
              TIP: {LOADING_TIPS[tipIndex]}
            </div>
          </div>
          <div className="font-mono-num font-extrabold text-xl sm:text-2xl text-white shrink-0">
            {progress}
            <span className="text-amber-400 text-sm">%</span>
          </div>
        </div>

        {/* Golden / Cyan Progress Track */}
        <div className="h-2.5 sm:h-3 w-full rounded-full bg-[#0c1421] border border-white/20 overflow-hidden shadow-inner">
          <div
            className="h-full rounded-full transition-all duration-100"
            style={{
              width: `${progress}%`,
              backgroundImage: 'linear-gradient(90deg, #06b6d4 0%, #38bdf8 30%, #f59e0b 75%, #fef08a 100%)',
              boxShadow: '0 0 18px rgba(245,158,11,0.75)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
