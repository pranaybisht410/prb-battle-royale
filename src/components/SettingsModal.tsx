import { Headphones, Mic, MicOff, Move, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import { DEFAULT_GAME_SETTINGS, GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  muted: boolean;
  micError?: string | null;
  onChangeSettings: (patch: Partial<GameSettings>) => void;
  onToggleMute: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onOpenHudEditor: () => void;
  onClose: () => void;
}

const GRAPHICS_OPTIONS: { id: GraphicsQuality; label: string; desc: string }[] = [
  { id: 'smooth', label: 'Smooth', desc: 'Max FPS · Lite Shadows' },
  { id: 'hd', label: 'HD', desc: 'Balanced Crisp Visuals' },
  { id: 'ultra', label: 'Ultra', desc: 'High-Res · Dynamic Shadows' },
];

export function SettingsModal({
  settings,
  muted,
  micError,
  onChangeSettings,
  onToggleMute,
  onToggleMic,
  onToggleSpeaker,
  onOpenHudEditor,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 bg-black/78 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings"
      data-testid="settings-modal"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-[#0d131d] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0a0f18]">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white tracking-wide">
              GAME SETTINGS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Graphics Quality */}
          <div>
            <div className="text-[11px] font-display font-bold text-slate-300 tracking-wider uppercase mb-2">
              Graphics Quality
            </div>
            <div className="grid grid-cols-3 gap-2">
              {GRAPHICS_OPTIONS.map((opt) => {
                const active = settings.graphics === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`gfx-${opt.id}`}
                    onClick={() => onChangeSettings({ graphics: opt.id })}
                    className={`px-2.5 py-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className={`font-display font-extrabold text-xs sm:text-sm ${active ? 'text-amber-300' : 'text-white'}`}>
                      {opt.label}
                    </div>
                    <div className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5 leading-tight">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sensitivity Sliders */}
          <div className="space-y-3 bg-slate-900/65 border border-white/10 rounded-xl p-3.5">
            <div className="text-[11px] font-display font-bold text-slate-300 tracking-wider uppercase">
              Aim Sensitivity
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-200 font-semibold">General Look</span>
                <span className="font-mono-num text-amber-400 font-bold">
                  {Math.round(settings.generalSens * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={settings.generalSens}
                onChange={(e) => onChangeSettings({ generalSens: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-200 font-semibold">ADS / Scope Aim</span>
                <span className="font-mono-num text-sky-400 font-bold">
                  {Math.round(settings.adsSens * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.0}
                step={0.05}
                value={settings.adsSens}
                onChange={(e) => onChangeSettings({ adsSens: parseFloat(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Audio & Squad Voice Controls */}
          <div className="space-y-3 bg-slate-900/65 border border-white/10 rounded-xl p-3.5">
            <div className="text-[11px] font-display font-bold text-slate-300 tracking-wider uppercase">
              Audio &amp; Squad Voice
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-200 font-semibold">Master SFX Volume</span>
                <span className="font-mono-num text-emerald-400 font-bold">
                  {muted ? 'MUTED' : `${Math.round(settings.sfxVolume * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onChangeSettings({ sfxVolume: parseFloat(e.target.value) })}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleMute}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                  muted
                    ? 'bg-rose-950/70 border-rose-400/50 text-rose-200'
                    : 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                }`}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{muted ? 'Muted' : 'SFX On'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleMic}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                  settings.micEnabled
                    ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                    : 'bg-slate-800 border-white/10 text-slate-300'
                }`}
              >
                {settings.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>{settings.micEnabled ? 'Mic On' : 'Mic Off'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSpeaker}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                  settings.speakerEnabled
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-100'
                    : 'bg-slate-800 border-white/10 text-slate-300'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>{settings.speakerEnabled ? 'Voice On' : 'Voice Off'}</span>
              </button>
            </div>
            {micError && (
              <div className="text-[10px] text-amber-300">{micError}</div>
            )}
          </div>

          {/* Custom HUD Layout Editor Trigger */}
          <button
            type="button"
            data-testid="open-hud-editor-btn"
            onClick={onOpenHudEditor}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm tracking-wide cursor-pointer shadow-lg transition-colors"
          >
            <span className="flex items-center gap-2">
              <Move className="w-4 h-4" />
              CUSTOM HUD LAYOUT
            </span>
            <span className="text-[11px] font-mono-num opacity-80">Drag &amp; Resize</span>
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-t border-white/10 bg-[#0a0f18]">
          <button
            type="button"
            onClick={() => onChangeSettings(DEFAULT_GAME_SETTINGS)}
            className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-display font-bold text-white cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
