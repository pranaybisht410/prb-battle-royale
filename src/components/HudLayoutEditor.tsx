import React, { useRef, useState } from 'react';
import { ArrowUp, Check, Crosshair, Map as MapIcon, RotateCcw, X } from 'lucide-react';
import { DEFAULT_HUD_LAYOUT, HudElementKey, HudLayoutConfig } from '../game/types';

interface HudLayoutEditorProps {
  layout: HudLayoutConfig;
  rotatedLandscape?: boolean;
  onSave: (next: HudLayoutConfig) => void;
  onCancel: () => void;
}

const HUD_ELEMENTS: {
  key: HudElementKey;
  label: string;
  baseSize: number;
  icon: 'joy' | 'fire' | 'scope' | 'jump' | 'map';
}[] = [
  { key: 'joystick', label: 'Joystick', baseSize: 108, icon: 'joy' },
  { key: 'fire', label: 'Fire', baseSize: 82, icon: 'fire' },
  { key: 'scope', label: 'Scope', baseSize: 52, icon: 'scope' },
  { key: 'jump', label: 'Jump', baseSize: 52, icon: 'jump' },
  { key: 'minimap', label: 'Mini-Map', baseSize: 112, icon: 'map' },
];

export function HudLayoutEditor({
  layout,
  rotatedLandscape = false,
  onSave,
  onCancel,
}: HudLayoutEditorProps) {
  const [draft, setDraft] = useState<HudLayoutConfig>(() => ({
    joystick: { ...layout.joystick },
    fire: { ...layout.fire },
    scope: { ...layout.scope },
    jump: { ...layout.jump },
    minimap: { ...layout.minimap },
  }));
  const [selected, setSelected] = useState<HudElementKey>('fire');
  const draggingRef = useRef<{ key: HudElementKey; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const handlePointerDown = (key: HudElementKey, e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelected(key);
    draggingRef.current = {
      key,
      startX: e.clientX,
      startY: e.clientY,
      origX: draft[key].xPct,
      origY: draft[key].yPct,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    const area = canvasRef.current;
    if (!drag || !area) return;
    e.stopPropagation();
    const rect = area.getBoundingClientRect();
    const rawDx = e.clientX - drag.startX;
    const rawDy = e.clientY - drag.startY;
    const dx = rotatedLandscape ? rawDy : rawDx;
    const dy = rotatedLandscape ? -rawDx : rawDy;
    const w = rotatedLandscape ? rect.height : rect.width;
    const h = rotatedLandscape ? rect.width : rect.height;
    const nextX = Math.max(6, Math.min(94, drag.origX + (dx / Math.max(1, w)) * 100));
    const nextY = Math.max(8, Math.min(92, drag.origY + (dy / Math.max(1, h)) * 100));
    setDraft((prev) => ({
      ...prev,
      [drag.key]: { ...prev[drag.key], xPct: Math.round(nextX * 10) / 10, yPct: Math.round(nextY * 10) / 10 },
    }));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const activeCfg = draft[selected];
  const activeMeta = HUD_ELEMENTS.find((el) => el.key === selected)!;

  return (
    <div
      ref={canvasRef}
      data-testid="hud-layout-editor"
      className="pointer-events-auto fixed inset-0 z-50 bg-[#080d14]/88 select-none overflow-hidden"
    >
      {/* Subtle Blueprint Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.28) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Top Editor Controls Toolbar */}
      <div className="relative z-20 mx-auto mt-2.5 sm:mt-4 w-fit max-w-[96vw] flex flex-wrap items-center justify-center gap-2 sm:gap-3 bg-[#0d131d] border border-amber-400/50 rounded-2xl px-3 sm:px-4 py-2 shadow-2xl">
        <span className="font-display font-extrabold text-xs sm:text-sm text-amber-300 tracking-wide">
          HUD EDITOR · {activeMeta.label.toUpperCase()}
        </span>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-300 font-semibold">Size</span>
          <input
            type="range"
            min={0.65}
            max={1.5}
            step={0.05}
            value={activeCfg.scale}
            data-testid="hud-scale-slider"
            onChange={(e) => {
              const scale = parseFloat(e.target.value);
              setDraft((prev) => ({
                ...prev,
                [selected]: { ...prev[selected], scale },
              }));
            }}
            className="w-24 sm:w-28 accent-amber-400 cursor-pointer"
          />
          <span className="font-mono-num text-[11px] text-amber-400 font-bold w-9 text-right">
            {Math.round(activeCfg.scale * 100)}%
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            setDraft({
              joystick: { ...DEFAULT_HUD_LAYOUT.joystick },
              fire: { ...DEFAULT_HUD_LAYOUT.fire },
              scope: { ...DEFAULT_HUD_LAYOUT.scope },
              jump: { ...DEFAULT_HUD_LAYOUT.jump },
              minimap: { ...DEFAULT_HUD_LAYOUT.minimap },
            })
          }
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-400/40 text-[11px] font-bold text-rose-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Cancel
        </button>

        <button
          type="button"
          data-testid="hud-save-btn"
          onClick={() => onSave(draft)}
          className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[11px] font-display font-extrabold text-slate-950 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          SAVE
        </button>
      </div>

      {/* Draggable HUD Elements */}
      {HUD_ELEMENTS.map((el) => {
        const cfg = draft[el.key];
        const isSel = selected === el.key;
        const size = el.baseSize * cfg.scale;
        return (
          <button
            key={el.key}
            type="button"
            data-testid={`hud-drag-${el.key}`}
            onPointerDown={(e) => handlePointerDown(el.key, e)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              left: `${cfg.xPct}%`,
              top: `${cfg.yPct}%`,
              width: `${size}px`,
              height: `${size}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute rounded-full border-2 flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing shadow-xl transition-colors ${
              isSel
                ? 'bg-amber-500/35 border-amber-300 text-amber-100 ring-4 ring-amber-400/30 z-10'
                : 'bg-slate-900/75 border-sky-400/60 text-sky-100'
            }`}
          >
            {el.icon === 'fire' && <Crosshair className="w-7 h-7" />}
            {el.icon === 'scope' && <Crosshair className="w-5 h-5" />}
            {el.icon === 'jump' && <ArrowUp className="w-5 h-5" />}
            {el.icon === 'map' && <MapIcon className="w-7 h-7" />}
            {el.icon === 'joy' && <div className="w-8 h-8 rounded-full border-2 border-amber-300 bg-amber-400/40" />}
            <span className="font-display font-bold text-[10px] tracking-wide mt-0.5 leading-none">
              {el.label}
            </span>
          </button>
        );
      })}

      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] text-slate-300 bg-[#0d131d]/90 border border-white/10 px-3 py-1 rounded-lg pointer-events-none">
        Drag any control anywhere · Adjust size slider above · Save to apply in matches
      </div>
    </div>
  );
}
