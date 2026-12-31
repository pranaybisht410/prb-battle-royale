import { useEffect, useState } from 'react';
import { Coins, Gift, X } from 'lucide-react';
import {
  canClaimDailySpin,
  computeWheelTargetAngle,
  formatCountdown,
  getSpinCooldownRemainingMs,
} from '../game/rules';
import { SPIN_PRIZES } from '../game/types';

interface SpinWheelModalProps {
  lastSpinAt: number | null;
  onClaimPrize: (coins: number, timestamp: number) => void;
  onClose: () => void;
}

export function SpinWheelModal({ lastSpinAt, onClaimPrize, onClose }: SpinWheelModalProps) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonCoins, setWonCoins] = useState<number | null>(null);
  const [cooldownMs, setCooldownMs] = useState(() => getSpinCooldownRemainingMs(lastSpinAt));

  useEffect(() => {
    const id = window.setInterval(() => {
      setCooldownMs(getSpinCooldownRemainingMs(lastSpinAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lastSpinAt]);

  const ready = canClaimDailySpin(lastSpinAt) && !spinning;
  const sliceDeg = 360 / SPIN_PRIZES.length;

  const handleSpin = () => {
    if (!ready) return;
    setWonCoins(null);
    setSpinning(true);

    // Weighted prize pick favoring fun rewards
    const r = Math.random();
    const prizeIndex = r > 0.94 ? 7 : r > 0.8 ? 3 : Math.floor(Math.random() * SPIN_PRIZES.length);
    const target = computeWheelTargetAngle(rotation, prizeIndex, 5);
    setRotation(target);

    window.setTimeout(() => {
      const won = SPIN_PRIZES[prizeIndex].coins;
      setWonCoins(won);
      setSpinning(false);
      onClaimPrize(won, Date.now());
    }, 3400);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Spin Wheel"
    >
      <div className="w-full max-w-sm bg-[#0d131d] border border-white/15 rounded-2xl p-5 shadow-2xl text-center">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-extrabold text-lg text-white">Daily Spin Wheel</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close spin wheel"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          Spin once every 24 hours for free Armory coins.
        </p>

        {/* Wheel + Top Pointer */}
        <div className="relative mx-auto w-[236px] h-[236px] mb-5 flex items-center justify-center">
          {/* Pointer arrow */}
          <div
            className="absolute -top-2 z-10 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[18px] border-t-amber-400 drop-shadow"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 220 220"
            className="w-full h-full rounded-full border-4 border-amber-500/80 shadow-xl"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? 'transform 3.3s cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
            }}
          >
            {SPIN_PRIZES.map((prize, idx) => {
              const startAngle = ((idx * sliceDeg - 90) * Math.PI) / 180;
              const endAngle = (((idx + 1) * sliceDeg - 90) * Math.PI) / 180;
              const x1 = 110 + 108 * Math.cos(startAngle);
              const y1 = 110 + 108 * Math.sin(startAngle);
              const x2 = 110 + 108 * Math.cos(endAngle);
              const y2 = 110 + 108 * Math.sin(endAngle);
              const midAngle = (startAngle + endAngle) / 2;
              const tx = 110 + 68 * Math.cos(midAngle);
              const ty = 110 + 68 * Math.sin(midAngle);
              const degText = idx * sliceDeg + sliceDeg / 2;

              return (
                <g key={idx}>
                  <path
                    d={`M 110 110 L ${x1} ${y1} A 108 108 0 0 1 ${x2} ${y2} Z`}
                    fill={prize.color}
                    stroke="#0b0f16"
                    strokeWidth="2"
                  />
                  <text
                    x={tx}
                    y={ty}
                    fill={prize.textColor}
                    fontSize="14"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${degText}, ${tx}, ${ty})`}
                  >
                    {prize.label}
                  </text>
                </g>
              );
            })}
            <circle cx="110" cy="110" r="22" fill="#0b0f16" stroke="#fbbf24" strokeWidth="3" />
            <text x="110" y="111" fill="#fbbf24" fontSize="10" fontWeight="800" textAnchor="middle" dominantBaseline="central">
              PRB
            </text>
          </svg>
        </div>

        {wonCoins !== null && (
          <div className="mb-4 py-2 px-3 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 font-display font-bold text-sm flex items-center justify-center gap-1.5">
            <Coins className="w-4 h-4" />
            <span>You won +{wonCoins} Coins!</span>
          </div>
        )}

        <button
          type="button"
          disabled={!ready}
          onClick={handleSpin}
          className={`w-full py-3 rounded-xl font-display font-extrabold text-sm tracking-wide transition-colors ${
            spinning
              ? 'bg-slate-800 text-amber-300 cursor-wait'
              : ready
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
              : 'bg-slate-800 text-slate-400 cursor-not-allowed'
          }`}
        >
          {spinning
            ? 'Spinning...'
            : ready
            ? 'Spin for Free Coins'
            : `Next Spin in ${formatCountdown(cooldownMs)}`}
        </button>
      </div>
    </div>
  );
}
