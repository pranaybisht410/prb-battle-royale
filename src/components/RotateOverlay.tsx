import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface RotateOverlayProps {
  onRequestLandscape: () => void;
}

export function RotateOverlay({ onRequestLandscape }: RotateOverlayProps) {
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth <= 920;
      setIsPortrait(portrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#080c12] flex flex-col items-center justify-center p-6 text-center select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape"
      data-testid="rotate-overlay"
    >
      <div className="relative w-24 h-24 flex items-center justify-center mb-6">
        <div className="absolute inset-0 rounded-2xl border-2 border-amber-500/35" />
        <div className="prb-rotate-phone text-amber-400">
          <Smartphone className="w-14 h-14 stroke-[1.75]" />
        </div>
      </div>

      <h2 className="font-display font-extrabold text-2xl text-white tracking-wide mb-2">
        Rotate Your Device
      </h2>
      <p className="text-sm text-slate-300 max-w-xs leading-relaxed mb-6">
        PRB Battle Royale is built for horizontal landscape play. Turn your phone sideways for full 3D controls and wider visibility.
      </p>

      <button
        type="button"
        onClick={onRequestLandscape}
        className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm tracking-wide transition-colors cursor-pointer"
      >
        Lock Landscape Mode
      </button>
    </div>
  );
}
