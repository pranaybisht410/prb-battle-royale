import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Crosshair,
  Footprints,
  Headphones,
  HeartPulse,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Plane,
  RefreshCw,
  Rocket,
  RotateCcw,
  Settings,
  Shield,
  Skull,
  Smile,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { formatTime } from '../game/storage';
import {
  DEFAULT_HUD_LAYOUT,
  EMOTE_OPTIONS,
  EmoteId,
  HudLayoutConfig,
  HudSnapshot,
  MapZoneLabel,
  RadarBox,
  TACTICAL_CALLOUTS,
  TacticalCalloutId,
} from '../game/types';
import { MiniMap } from './MiniMap';

interface GameHudProps {
  hud: HudSnapshot;
  radarBoxes: RadarBox[];
  arenaRadius: number;
  zones?: MapZoneLabel[];
  muted: boolean;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onExit: () => void;
  onMoveInput: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireHeld: (held: boolean) => void;
  onJump: () => void;
  onSprint: () => void;
  onCrouch: () => void;
  onScope: () => void;
  onReload: () => void;
  onSwitchWeapon: () => void;
  onDash: () => void;
  onShield: () => void;
  onDrone: () => void;
  onEmote: (emoteId: EmoteId) => void;
  onReviveHeld: (held: boolean) => void;
  onCallout: (calloutId: TacticalCalloutId) => void;
  onEjectPlane: () => void;
  onOpenParachute: () => void;
  micEnabled: boolean;
  speakerEnabled: boolean;
  activeSpeakerName?: string | null;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onOpenSettings: () => void;
  hudLayout?: HudLayoutConfig;
  rotatedLandscape?: boolean;
}

export function GameHud({
  hud,
  radarBoxes,
  arenaRadius,
  zones = [],
  muted,
  onToggleMute,
  onToggleCamera,
  onExit,
  onMoveInput,
  onLookDelta,
  onFireHeld,
  onJump,
  onSprint,
  onCrouch,
  onScope,
  onReload,
  onSwitchWeapon,
  onDash,
  onShield,
  onDrone,
  onEmote,
  onReviveHeld,
  onCallout,
  onEjectPlane,
  onOpenParachute,
  micEnabled,
  speakerEnabled,
  activeSpeakerName,
  onToggleMic,
  onToggleSpeaker,
  onOpenSettings,
  hudLayout = DEFAULT_HUD_LAYOUT,
  rotatedLandscape = false,
}: GameHudProps) {
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [chatWheelOpen, setChatWheelOpen] = useState(false);

  // Left Virtual Joystick State
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  // Right Touch Look Area State
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onMoveInput(0, 0);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    let dx = rotatedLandscape ? rawDy : rawDx;
    let dy = rotatedLandscape ? -rawDx : rawDy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onMoveInput(dx / maxR, dy / maxR);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const rawDx = e.clientX - lastLookPos.current.x;
    const rawDy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    const dx = rotatedLandscape ? rawDy : rawDx;
    const dy = rotatedLandscape ? -rawDx : rawDy;
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const isSniperScoped = hud.scoped && hud.weaponId === 'sniper';
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));

  const nextWeaponLabel =
    hud.weaponId === 'ar' ? 'AWM' : hud.weaponId === 'sniper' ? 'M1887' : 'M4-AR';

  const abilities = [
    {
      id: 'dash',
      label: 'Dash',
      key: 'Q',
      icon: Zap,
      cooldown: hud.abilities.dashCooldown,
      active: hud.abilities.dashActive > 0,
      color: '#38bdf8',
      onClick: onDash,
    },
    {
      id: 'shield',
      label: 'Shield',
      key: 'E',
      icon: Shield,
      cooldown: hud.abilities.shieldCooldown,
      active: hud.abilities.shieldActive > 0,
      color: '#06b6d4',
      onClick: onShield,
    },
    {
      id: 'drone',
      label: 'Drone',
      key: 'F',
      icon: Rocket,
      cooldown: hud.abilities.droneCooldown,
      active: hud.abilities.droneActive > 0,
      color: '#f97316',
      onClick: onDrone,
    },
  ];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Zone / Low HP / Knocked Edge Vignette */}
      {((!hud.inSafeZone && !hud.inPlane && !hud.parachuting) || hud.lowHp || hud.knockedDown) && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            boxShadow: hud.knockedDown
              ? 'inset 0 0 110px rgba(245, 158, 11, 0.52)'
              : !hud.inSafeZone && !hud.inPlane && !hud.parachuting
              ? 'inset 0 0 90px rgba(239, 68, 68, 0.55)'
              : 'inset 0 0 70px rgba(220, 38, 38, 0.35)',
          }}
        />
      )}

      {/* Cyber Shield Active Edge Tint */}
      {hud.abilities.shieldActive > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: 'inset 0 0 65px rgba(6, 182, 212, 0.32)' }}
        />
      )}

      {/* Sniper Full Optic Scope Overlay */}
      {isSniperScoped && (
        <div
          className="absolute inset-0 pointer-events-none flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 29%, rgba(5, 8, 12, 0.96) 31%)',
          }}
        >
          <div className="absolute w-[62vh] h-[1px] bg-black/85" />
          <div className="absolute h-[62vh] w-[1px] bg-black/85" />
          <div className="w-2 h-2 rounded-full bg-rose-500" />
        </div>
      )}

      {/* Right-side invisible touch drag area to aim smoothly on phones & mouse drag */}
      <div
        className="absolute top-0 right-0 w-[56%] h-full pointer-events-auto touch-control"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Dynamic Center Crosshair + Hitmarker + Damage Arc (hidden in plane/air) */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {!isSniperScoped && !hud.knockedDown && !hud.inPlane && !hud.parachuting && (
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow" />
            <div className="absolute top-0 w-[2px] h-2 bg-white/85" />
            <div className="absolute bottom-0 w-[2px] h-2 bg-white/85" />
            <div className="absolute left-0 h-[2px] w-2 bg-white/85" />
            <div className="absolute right-0 h-[2px] w-2 bg-white/85" />
          </div>
        )}

        {/* Hitmarker X flash */}
        {hud.hitMarker !== 'none' && (
          <div
            className="absolute w-7 h-7 flex items-center justify-center"
            style={{
              transform: 'rotate(45deg)',
            }}
          >
            <div
              className="absolute w-7 h-[2.5px]"
              style={{
                backgroundColor:
                  hud.hitMarker === 'kill'
                    ? '#ef4444'
                    : hud.hitMarker === 'headshot'
                    ? '#fbbf24'
                    : '#ffffff',
              }}
            />
            <div
              className="absolute h-7 w-[2.5px]"
              style={{
                backgroundColor:
                  hud.hitMarker === 'kill'
                    ? '#ef4444'
                    : hud.hitMarker === 'headshot'
                    ? '#fbbf24'
                    : '#ffffff',
              }}
            />
          </div>
        )}

        {/* Directional Damage Indicator */}
        {hud.damageIndicatorAngle !== null && (
          <div
            className="absolute w-28 h-28 pointer-events-none"
            style={{
              transform: `rotate(${hud.damageIndicatorAngle}rad)`,
              opacity: hud.damageIndicatorStrength,
            }}
          >
            <div className="mx-auto w-8 h-2 rounded-full bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.8)]" />
          </div>
        )}
      </div>

      {/* Floating 3D Hit-Marker Damage Numbers (-45, HEADSHOT -150!) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-20">
        {hud.damageNumbers.map((dn) => (
          <div
            key={dn.id}
            className={`absolute -translate-x-1/2 -translate-y-1/2 font-display font-extrabold whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
              dn.isHeadshot
                ? 'text-lg sm:text-xl text-rose-500'
                : dn.isKill
                ? 'text-base sm:text-lg text-amber-400'
                : 'text-sm sm:text-base text-white'
            }`}
            style={{
              left: `${dn.xPct}%`,
              top: `${dn.yPct}%`,
              opacity: Math.min(1, dn.life * 1.4),
              transform: `translate(-50%, -50%) scale(${dn.isHeadshot ? 1.15 : 1})`,
            }}
          >
            {dn.text}
          </div>
        ))}
      </div>

      {/* C-130 Aeroplane Drop Intro — ONLY Jump/Eject Option Shown Until Landed! */}
      {hud.inPlane && (
        <div
          data-testid="plane-drop-banner"
          className="pointer-events-none absolute inset-x-0 top-12 bottom-10 flex flex-col items-center justify-between z-30"
        >
          <div className="bg-[#0b0f16]/90 border border-amber-400/60 rounded-2xl px-4 py-1.5 text-center shadow-xl">
            <div className="flex items-center justify-center gap-1.5 font-display font-extrabold text-xs sm:text-sm text-amber-300 tracking-wider">
              <Plane className="w-4 h-4" />
              <span>IN TRANSPORT PLANE · {Math.round(hud.planeProgress * 100)}%</span>
            </div>
            <div className="text-[10px] text-slate-300">
              All 70 players dropping across Peak, Ghat, Chowk, Bazaar &amp; Factory!
            </div>
          </div>

          <button
            type="button"
            data-testid="eject-plane-btn"
            onClick={onEjectPlane}
            className="pointer-events-auto bg-amber-500 hover:bg-amber-400 active:scale-95 border-2 border-amber-100 text-slate-950 font-display font-extrabold text-base sm:text-lg tracking-wider px-9 py-3.5 rounded-full shadow-[0_0_32px_rgba(245,158,11,0.7)] cursor-pointer touch-control"
          >
            EJECT / JUMP (SPACE)
          </button>
        </div>
      )}

      {/* 2-Stage Free Fire Skydiving Banner + Manual Open Parachute Button */}
      {hud.parachuting && !hud.inPlane && (
        <div
          data-testid="parachute-banner"
          className="pointer-events-none absolute inset-x-0 top-14 bottom-12 flex flex-col items-center justify-between z-30"
        >
          <div className="bg-[#0b0f16]/90 border border-amber-400/60 rounded-2xl px-4 py-1.5 text-center shadow-xl">
            <div className="font-display font-extrabold text-xs sm:text-sm text-amber-300 tracking-wider">
              {hud.parachuteStage === 'freefall'
                ? `FREEFALL · ALT ${hud.parachuteAlt}m`
                : `PARACHUTE · ALT ${hud.parachuteAlt}m`}
            </div>
            <div className="text-[10px] text-slate-300">
              {hud.parachuteStage === 'freefall'
                ? `Zone: ${hud.currentZoneName} · Auto-opens at 50% altitude`
                : `Steer with Joystick / WASD · Glide to ${hud.currentZoneName}`}
            </div>
          </div>

          {hud.canOpenParachute && (
            <button
              type="button"
              data-testid="open-parachute-btn"
              onClick={onOpenParachute}
              className="pointer-events-auto bg-sky-500 hover:bg-sky-400 active:scale-95 border-2 border-sky-100 text-slate-950 font-display font-extrabold text-sm sm:text-base tracking-wider px-7 py-3 rounded-full shadow-[0_0_28px_rgba(14,165,233,0.7)] cursor-pointer touch-control"
            >
              OPEN PARACHUTE (SPACE)
            </button>
          )}
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="absolute top-0 left-0 right-0 p-2.5 sm:p-4 flex items-start justify-between gap-2 pointer-events-none">
        {/* Left: Alive (70), Kills, 15:00 Match Timer, Trio Squad Status & Kill Feed */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 bg-[#0b0f16]/85 border border-white/12 rounded-xl px-3 py-1.5 font-mono-num text-xs sm:text-sm font-bold text-white w-fit">
            <span className="flex items-center gap-1.5 text-amber-400" data-testid="alive-counter">
              <Users className="w-3.5 h-3.5" />
              {hud.aliveCount}
              <span className="text-[10px] text-slate-400 font-semibold">Alive</span>
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1.5 text-rose-400">
              <Skull className="w-3.5 h-3.5" />
              {hud.kills}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-sky-200" data-testid="match-timer">
              {formatTime(hud.matchTimeRemainingSec)}
            </span>
          </div>

          {!hud.inPlane && !hud.parachuting && (
            <div
              data-testid="zone-name-badge"
              className="bg-[#0b0f16]/80 border border-amber-400/35 rounded-lg px-2.5 py-0.5 text-[10px] font-display font-bold tracking-wider text-amber-300 uppercase w-fit"
            >
              {hud.currentZoneName}
            </div>
          )}

          {activeSpeakerName && (
            <div className="flex items-center gap-1.5 bg-emerald-950/88 border border-emerald-400/50 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-emerald-200 w-fit">
              <Mic className="w-3 h-3 text-emerald-400" />
              <span>{activeSpeakerName} speaking…</span>
            </div>
          )}

          {/* Trio Squad Status Strip (hidden in plane) */}
          {!hud.inPlane && hud.squadStatus.length > 0 && (
            <div
              data-testid="squad-status-strip"
              className="flex flex-col gap-1 bg-[#0b0f16]/78 border border-sky-400/25 rounded-xl p-1.5 w-[178px] sm:w-[205px]"
            >
              {hud.squadStatus.map((tm) => {
                const tmPct = Math.max(0, Math.min(100, (tm.hp / tm.maxHp) * 100));
                return (
                  <div key={tm.uid} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span
                        className={`font-semibold truncate max-w-[110px] ${
                          !tm.alive
                            ? 'text-slate-500 line-through'
                            : tm.knocked
                            ? 'text-amber-400'
                            : 'text-sky-200'
                        }`}
                      >
                        {tm.name}
                      </span>
                      <span className="font-mono-num text-[9px] shrink-0">
                        {!tm.alive ? (
                          <span className="text-slate-500">OUT</span>
                        ) : tm.knocked ? (
                          <span className="text-amber-400 font-bold">DOWN {tm.bleedoutSec}s</span>
                        ) : (
                          <span className="text-slate-300">{tm.distanceM}m</span>
                        )}
                      </span>
                    </div>
                    <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${tm.alive ? tmPct : 0}%`,
                          backgroundColor: tm.knocked ? '#f59e0b' : '#38bdf8',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!hud.inSafeZone && !hud.inPlane && !hud.parachuting && (
            <div className="bg-rose-600/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg tracking-wide w-fit">
              OUTSIDE SAFE ZONE
            </div>
          )}

          {/* Compact Kill Feed (shown once landed) */}
          {!hud.inPlane && !hud.parachuting && (
          <div className="flex flex-col gap-1 max-w-[235px]">
            {hud.killFeed.map((item) => (
              <div
                key={item.id}
                className={`text-[10px] sm:text-[11px] rounded px-2 py-0.5 truncate border ${
                  item.isAllyEvent
                    ? 'bg-cyan-950/80 border-cyan-400/35 text-cyan-100'
                    : 'bg-[#0b0f16]/76 border-white/10 text-slate-200'
                }`}
              >
                <span
                  className={
                    item.isPlayerKiller
                      ? 'text-amber-400 font-bold'
                      : item.isAllyEvent
                      ? 'text-cyan-300 font-bold'
                      : 'font-semibold'
                  }
                >
                  {item.killer}
                </span>
                <span className="text-slate-400 mx-1">[{item.weapon}]</span>
                <span className={item.isPlayerVictim ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                  {item.victim}
                </span>
              </div>
            ))}
          </div>
          )}
        </div>

        {/* Right: Quick Action Icons (only shown once landed on the ground!) */}
        {!hud.inPlane && !hud.parachuting && (
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={() => {
                setChatWheelOpen((v) => !v);
                setEmoteMenuOpen(false);
              }}
              data-testid="tactical-chat-btn"
              title="Quick Tactical Chat"
              aria-label="Open tactical chat"
              className={`w-8 h-8 flex items-center justify-center border rounded-lg cursor-pointer ${
                chatWheelOpen
                  ? 'bg-sky-500 border-sky-200 text-slate-950'
                  : 'bg-[#0b0f16]/84 hover:bg-[#172030] border-white/15 text-sky-400'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            {chatWheelOpen && (
              <div className="absolute top-10 right-14 z-30 w-44 bg-[#0d131d] border border-sky-400/35 rounded-xl p-1.5 shadow-2xl space-y-1">
                {TACTICAL_CALLOUTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onCallout(c.id);
                      setChatWheelOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold hover:bg-slate-800 flex items-center gap-2 cursor-pointer text-white"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <span>{c.text}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setEmoteMenuOpen((v) => !v);
                setChatWheelOpen(false);
              }}
              title="Emote (G)"
              aria-label="Open emotes"
              className="w-8 h-8 flex items-center justify-center bg-[#0b0f16]/84 hover:bg-[#172030] border border-white/15 rounded-lg text-emerald-400 cursor-pointer"
            >
              <Smile className="w-4 h-4" />
            </button>
            {emoteMenuOpen && (
              <div className="absolute top-10 right-0 z-30 w-36 bg-[#0d131d] border border-white/15 rounded-xl p-1 shadow-2xl space-y-0.5">
                {EMOTE_OPTIONS.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => {
                      onEmote(em.id);
                      setEmoteMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-100 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                  >
                    {em.name}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={onToggleCamera}
              title="Switch Camera (V)"
              className="flex items-center gap-1 bg-[#0b0f16]/84 hover:bg-[#172030] border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-100 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span>{hud.cameraMode.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMic}
              data-testid="hud-mic-btn"
              title={micEnabled ? 'Mic On' : 'Mic Off'}
              aria-label={micEnabled ? 'Mute mic' : 'Enable mic'}
              className={`w-8 h-8 flex items-center justify-center rounded-full border cursor-pointer ${
                micEnabled
                  ? 'bg-emerald-600/85 border-emerald-300 text-white'
                  : 'bg-[#0b0f16]/84 hover:bg-[#172030] border-white/20 text-slate-300'
              }`}
            >
              {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-rose-400" />}
            </button>
            <button
              type="button"
              onClick={onToggleSpeaker}
              data-testid="hud-speaker-btn"
              title={speakerEnabled ? 'Speaker On' : 'Speaker Off'}
              aria-label={speakerEnabled ? 'Mute squad voice' : 'Enable squad voice'}
              className={`w-8 h-8 flex items-center justify-center rounded-full border cursor-pointer ${
                speakerEnabled
                  ? 'bg-sky-600/85 border-sky-300 text-white'
                  : 'bg-[#0b0f16]/84 hover:bg-[#172030] border-white/20 text-slate-400'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Toggle mute"
              className="w-8 h-8 flex items-center justify-center bg-[#0b0f16]/84 hover:bg-[#172030] border border-white/15 rounded-lg text-slate-100 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="hud-settings-btn"
              title="Settings & Custom HUD"
              aria-label="Open settings"
              className="w-8 h-8 flex items-center justify-center bg-[#0b0f16]/84 hover:bg-[#172030] border border-amber-400/45 rounded-lg text-amber-300 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onExit}
              aria-label="Return to lobby"
              className="w-8 h-8 flex items-center justify-center bg-[#0b0f16]/84 hover:bg-rose-900/70 border border-white/15 rounded-lg text-slate-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        )}
      </div>

      {/* Movable & Resizable MiniMap (shown once landed on the ground!) */}
      {!hud.inPlane && !hud.parachuting && (
        <div
          className="fixed z-10 pointer-events-none"
          style={{
            left: `${hudLayout.minimap.xPct}%`,
            top: `${hudLayout.minimap.yPct}%`,
            transform: `translate(-50%, -50%) scale(${hudLayout.minimap.scale})`,
          }}
        >
          <MiniMap hud={hud} boxes={radarBoxes} arenaRadius={arenaRadius} zones={zones} />
        </div>
      )}

      {/* Squad Callout Banner */}
      {hud.squadCallout && (
        <div
          className="absolute top-12 left-1/2 -translate-x-1/2 bg-[#0b0f16]/90 border rounded-xl px-4 py-1.5 text-xs font-display font-bold shadow-xl flex items-center gap-2 whitespace-nowrap"
          style={{ borderColor: hud.squadCallout.color }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: hud.squadCallout.color }}
          />
          <span className="text-slate-300">{hud.squadCallout.sender}:</span>
          <span style={{ color: hud.squadCallout.color }}>{hud.squadCallout.text}</span>
        </div>
      )}

      {/* Knocked Down Bleedout Banner */}
      {hud.knockedDown && (
        <div className="absolute top-[28%] left-1/2 -translate-x-1/2 bg-amber-950/92 border-2 border-amber-400 rounded-2xl px-5 py-2.5 text-center shadow-2xl">
          <div className="font-display font-extrabold text-base text-amber-300 tracking-wider">
            KNOCKED DOWN · {hud.bleedoutSec}s
          </div>
          <div className="text-[11px] text-amber-100 mt-0.5">
            Crawl toward your squadmate for Revive +
          </div>
        </div>
      )}

      {/* Revive Teammate Hold/Tap Button */}
      {hud.reviveTargetName && !hud.knockedDown && (
        <div className="pointer-events-auto absolute bottom-[172px] left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onReviveHeld(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onReviveHeld(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onReviveHeld(false);
            }}
            className="relative overflow-hidden flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-200 text-white font-display font-extrabold text-xs sm:text-sm px-5 py-2.5 rounded-full shadow-[0_0_24px_rgba(16,185,129,0.55)] cursor-pointer touch-control"
          >
            <div
              className="absolute inset-y-0 left-0 bg-emerald-300/45 transition-all duration-75"
              style={{ width: `${Math.round(hud.reviveProgress * 100)}%` }}
            />
            <HeartPulse className="w-4 h-4 relative z-10" />
            <span className="relative z-10">
              {hud.reviveProgress > 0
                ? `REVIVING ${hud.reviveTargetName} ${Math.round(hud.reviveProgress * 100)}%`
                : `HOLD REVIVE + ${hud.reviveTargetName}`}
            </span>
          </button>
        </div>
      )}

      {/* Pickup / Action Toast (ground combat only so skydiving banners stay unobstructed) */}
      {hud.pickupToast && !hud.inPlane && !hud.parachuting && (
        <div className="absolute top-[82px] left-1/2 -translate-x-1/2 bg-[#0b0f16]/88 border border-amber-400/50 text-amber-300 font-display font-bold text-xs tracking-wider px-4 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
          {hud.pickupToast}
        </div>
      )}

      {/* Movable Sprint & Crouch Mini Row above Joystick (only once landed) */}
      {!hud.inPlane && !hud.parachuting && (
      <div className="pointer-events-auto fixed left-3 sm:left-5 bottom-[148px] sm:bottom-[170px] flex items-center gap-2 z-10">
        <button
          type="button"
          onClick={onSprint}
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer touch-control ${
            hud.sprinting
              ? 'bg-amber-500 border-amber-300 text-slate-950'
              : 'bg-[#0b0f16]/75 border-white/20 text-slate-200'
          }`}
          aria-label="Toggle Sprint"
        >
          <Footprints className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <button
          type="button"
          onClick={onCrouch}
          data-testid="crouch-btn"
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer touch-control ${
            hud.crouching
              ? 'bg-cyan-500 border-cyan-200 text-slate-950'
              : 'bg-[#0b0f16]/75 border-white/20 text-slate-200'
          }`}
          aria-label="Toggle Crouch"
          title="Crouch (C)"
        >
          <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>
      )}

      {/* Movable & Resizable Virtual Joystick (hidden in plane; shown in parachute for steering + ground!) */}
      {!hud.inPlane && (
      <div
        className="pointer-events-auto fixed z-10"
        style={{
          left: `${hudLayout.joystick.xPct}%`,
          top: `${hudLayout.joystick.yPct}%`,
          transform: `translate(-50%, -50%) scale(${hudLayout.joystick.scale})`,
        }}
      >
        <div
          ref={joyBaseRef}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          className="w-[98px] h-[98px] sm:w-[112px] sm:h-[112px] rounded-full bg-[#0b0f16]/45 border-2 border-white/20 flex items-center justify-center touch-control cursor-pointer"
        >
          <div
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-400/85 border-2 border-white/80 shadow-md pointer-events-none"
            style={{
              transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
            }}
          />
        </div>
      </div>
      )}

      {/* All Ground Combat Controls & HUD (hidden in plane & while parachuting until feet touch ground!) */}
      {!hud.inPlane && !hud.parachuting && (
      <>
      {/* Center: HP/Armor Bar, Helmet/Vest Lv 1-3 Badges, Active Weapon & 3 PRB Superpowers */}
      <div className="pointer-events-auto fixed bottom-2.5 sm:bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 sm:gap-2 max-w-[330px] w-full px-1 z-10">
        {/* 3 Exclusive PRB Super Power Buttons */}
        <div className="flex items-center gap-2">
          {abilities.map((ab) => {
            const Icon = ab.icon;
            const onCd = ab.cooldown > 0;
            return (
              <button
                key={ab.id}
                type="button"
                disabled={onCd && !ab.active}
                onClick={ab.onClick}
                className="relative flex flex-col items-center justify-center w-12 h-12 sm:w-16 sm:h-14 rounded-xl border text-white font-semibold transition-transform active:scale-95 cursor-pointer touch-control"
                style={{
                  backgroundColor: ab.active
                    ? `${ab.color}38`
                    : onCd
                    ? 'rgba(11, 15, 22, 0.78)'
                    : 'rgba(15, 23, 42, 0.88)',
                  borderColor: ab.active || !onCd ? ab.color : 'rgba(255,255,255,0.12)',
                }}
              >
                <Icon
                  className="w-4 h-4 sm:w-5 sm:h-5"
                  style={{ color: onCd && !ab.active ? '#64748b' : ab.color }}
                />
                <span className="text-[8px] sm:text-[10px] mt-0.5 tracking-wide">
                  {onCd ? `${Math.ceil(ab.cooldown)}s` : ab.label}
                </span>
                <span className="hidden sm:block absolute top-1 right-1.5 text-[8px] font-mono-num text-slate-400">
                  {ab.key}
                </span>
              </button>
            );
          })}
        </div>

        {/* Slim Armor & HP Bars + Helmet/Vest Badges + Active Weapon / Ammo */}
        <div className="w-full max-w-[296px] bg-[#0b0f16]/86 border border-white/12 rounded-xl px-3 py-1.5 sm:py-2">
          <div className="flex items-center justify-between text-[9px] font-mono-num mb-1">
            <div className="flex items-center gap-1.5">
              <span
                className={`px-1.5 py-0.5 rounded font-bold ${
                  hud.helmetLevel >= 3
                    ? 'bg-purple-600/40 text-purple-200 border border-purple-400/50'
                    : hud.helmetLevel === 2
                    ? 'bg-sky-600/40 text-sky-200 border border-sky-400/50'
                    : hud.helmetLevel === 1
                    ? 'bg-emerald-600/40 text-emerald-200 border border-emerald-400/50'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                H{hud.helmetLevel > 0 ? ` Lv${hud.helmetLevel}` : ' -'}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-bold ${
                  hud.vestLevel >= 3
                    ? 'bg-purple-600/40 text-purple-200 border border-purple-400/50'
                    : hud.vestLevel === 2
                    ? 'bg-sky-600/40 text-sky-200 border border-sky-400/50'
                    : hud.vestLevel === 1
                    ? 'bg-emerald-600/40 text-emerald-200 border border-emerald-400/50'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                V{hud.vestLevel > 0 ? ` Lv${hud.vestLevel}` : ' -'}
              </span>
            </div>
            <span className="text-cyan-300 font-bold">ARMOR {hud.armor}</span>
          </div>
          {/* Armor bar */}
          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden mb-1">
            <div
              className="h-full bg-cyan-400 transition-all duration-150"
              style={{ width: `${armorPct}%` }}
            />
          </div>
          {/* HP bar */}
          <div className="relative h-3 w-full bg-slate-800 rounded-full overflow-hidden mb-1">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hud.knockedDown
                  ? '#f59e0b'
                  : hpPct > 50
                  ? '#22c55e'
                  : hpPct > 25
                  ? '#f59e0b'
                  : '#ef4444',
              }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[9px] font-bold text-white drop-shadow">
              {hud.knockedDown ? `DOWN · ${hud.bleedoutSec}s` : `HP ${hud.hp}/${hud.maxHp}`}
            </span>
          </div>

          {/* Weapon Switch & Ammo */}
          <div className="flex items-center justify-between text-xs font-mono-num">
            <button
              type="button"
              onClick={onSwitchWeapon}
              className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 font-bold cursor-pointer truncate max-w-[165px]"
            >
              <RefreshCw className="w-3 h-3 shrink-0" />
              <span className="truncate">{hud.weaponLabel}</span>
            </button>
            {hud.reloading ? (
              <div className="flex items-center gap-2 text-sky-300 text-[11px] font-bold">
                <span>RELOADING</span>
                <div className="w-12 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${hud.reloadProgress * 100}%` }}
                  />
                </div>
              </div>
            ) : (
              <span className="text-white font-bold">
                {hud.ammoInMag} <span className="text-slate-400">/ {hud.reserveAmmo}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Quick Reload + Switch Weapon Pill above right action buttons */}
      <div className="pointer-events-auto fixed right-3 sm:right-5 bottom-[168px] sm:bottom-[216px] flex items-center gap-2 z-10 touch-control">
        <button
          type="button"
          onClick={onReload}
          aria-label="Reload"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#0b0f16]/80 border border-white/20 text-slate-100 flex items-center justify-center active:scale-95 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onSwitchWeapon}
          aria-label="Switch Weapon"
          className="h-10 sm:h-11 px-3 rounded-full bg-[#0b0f16]/80 border border-amber-400/50 text-amber-300 text-[11px] font-display font-bold flex items-center justify-center active:scale-95 cursor-pointer"
        >
          {nextWeaponLabel}
        </button>
      </div>

      {/* Movable & Resizable Scope Button */}
      <button
        type="button"
        onClick={onScope}
        aria-label="Scope / Zoom"
        style={{
          left: `${hudLayout.scope.xPct}%`,
          top: `${hudLayout.scope.yPct}%`,
          transform: `translate(-50%, -50%) scale(${hudLayout.scope.scale})`,
        }}
        className={`pointer-events-auto fixed z-10 w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center active:scale-95 cursor-pointer touch-control ${
          hud.scoped
            ? 'bg-sky-500 border-sky-200 text-slate-950'
            : 'bg-[#0b0f16]/80 border-white/25 text-white'
        }`}
      >
        <Crosshair className="w-5 h-5" />
      </button>

      {/* Movable & Resizable Jump Button */}
      <button
        type="button"
        onClick={onJump}
        aria-label="Jump"
        style={{
          left: `${hudLayout.jump.xPct}%`,
          top: `${hudLayout.jump.yPct}%`,
          transform: `translate(-50%, -50%) scale(${hudLayout.jump.scale})`,
        }}
        className="pointer-events-auto fixed z-10 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#0b0f16]/80 border border-white/25 text-white flex items-center justify-center active:scale-95 cursor-pointer touch-control"
      >
        <ArrowUp className="w-5 h-5" />
      </button>

      {/* Movable & Resizable Big Fire Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onFireHeld(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onFireHeld(false);
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          onFireHeld(false);
        }}
        style={{
          left: `${hudLayout.fire.xPct}%`,
          top: `${hudLayout.fire.yPct}%`,
          transform: `translate(-50%, -50%) scale(${hudLayout.fire.scale})`,
        }}
        className="pointer-events-auto fixed z-10 w-[70px] h-[70px] sm:w-[86px] sm:h-[86px] rounded-full bg-amber-500 active:bg-amber-400 border-4 border-amber-200/80 text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] flex flex-col items-center justify-center active:scale-95 transition-colors cursor-pointer touch-control"
      >
        <Crosshair className="w-6 h-6 sm:w-8 sm:h-8 stroke-[2.5]" />
        <span className="font-display font-extrabold text-[10px] tracking-wider leading-none mt-0.5">
          FIRE
        </span>
      </button>

      {/* Subtle Desktop Keyboard Hint (hidden on small touch viewports) */}
      <div className="hidden lg:block absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] text-slate-100/90 bg-[#0b0f16]/70 px-3 py-0.5 rounded font-mono-num pointer-events-none whitespace-nowrap">
        WASD Move · Shift Sprint · C Crouch · Space Jump · Click Fire · 1/2/3 Weapon · Q/E/F Powers · H Revive · G Emote · V Cam
      </div>
      </>
      )}
    </div>
  );
}
