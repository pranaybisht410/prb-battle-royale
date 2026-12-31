import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Coins,
  Copy,
  Crosshair,
  Gem,
  Gift,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Plus,
  Rocket,
  Settings,
  Shield,
  Smile,
  Sun,
  Sunset,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { MAX_SQUAD_SIZE, calculateLevelFromXp, canClaimDailySpin } from '../game/rules';
import { buildFriendDirectory, buildLeaderboard, formatTime } from '../game/storage';
import {
  EMOTE_OPTIONS,
  EmoteId,
  FriendEntry,
  PlayerProfile,
  SERVER_REGIONS,
  SquadMember,
  TopUpPack,
  TopUpReceipt,
  WeaponId,
  getRankForRp,
} from '../game/types';
import { ArmoryModal } from './ArmoryModal';
import { AvatarIcon } from './AvatarIcon';
import { FriendsDrawer } from './FriendsDrawer';
import { PlayerProfileModal } from './PlayerProfileModal';
import { SpinWheelModal } from './SpinWheelModal';
import { TopUpModal } from './TopUpModal';

interface LobbyScreenProps {
  profile: PlayerProfile;
  squad: SquadMember[];
  squadNotice?: string | null;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  onUnlockOrEquipArmor: (skinId: string) => void;
  onUnlockOrEquipGunSkin: (gunSkinId: string) => void;
  onUpgradeWeapon: (weaponId: WeaponId) => void;
  onClaimSpin: (coins: number, timestamp: number) => void;
  onClaimTopUp: (pack: TopUpPack, utr: string) => TopUpReceipt;
  onToggleNeonHat: () => void;
  onPreviewWeapon: (weaponId: WeaponId) => void;
  onLobbyFocusChange: (mode: 'center' | 'left-stage') => void;
  onTriggerEmote: (emoteId: EmoteId) => void;
  onRequestLandscape: () => void;
  onInviteToSquad: (friend: FriendEntry) => void;
  onKickFromSquad: (uid: string) => void;
  onSendFriendRequest: (uid: string) => void;
  onAcceptFriendRequest: (uid: string) => void;
  onJoinSquadByCode: (code: string) => void;
  onSignOut: () => void;
  onStartMatch: () => void;
  micEnabled: boolean;
  speakerEnabled: boolean;
  activeSpeakerName?: string | null;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onOpenSettings: () => void;
}

export function LobbyScreen({
  profile,
  squad,
  squadNotice,
  onUpdateProfile,
  onUnlockOrEquipArmor,
  onUnlockOrEquipGunSkin,
  onUpgradeWeapon,
  onClaimSpin,
  onClaimTopUp,
  onToggleNeonHat,
  onPreviewWeapon,
  onLobbyFocusChange,
  onTriggerEmote,
  onRequestLandscape,
  onInviteToSquad,
  onKickFromSquad,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onJoinSquadByCode,
  onSignOut,
  onStartMatch,
  micEnabled,
  speakerEnabled,
  activeSpeakerName,
  onToggleMic,
  onToggleSpeaker,
  onOpenSettings,
}: LobbyScreenProps) {
  const [openModal, setOpenModal] = useState<
    'none' | 'profile' | 'armory' | 'spin' | 'rankings' | 'friends' | 'topup'
  >('none');
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const activeRegion =
    SERVER_REGIONS.find((r) => r.id === (profile.serverRegion ?? 'india')) ?? SERVER_REGIONS[0];
  const [pingMs, setPingMs] = useState(activeRegion.basePingMs);

  useEffect(() => {
    setPingMs(activeRegion.basePingMs);
    const id = window.setInterval(() => {
      const jitter = Math.round((Math.random() - 0.5) * 6);
      setPingMs(Math.max(12, activeRegion.basePingMs + jitter));
    }, 2600);
    return () => window.clearInterval(id);
  }, [activeRegion.basePingMs]);

  const lightingMode = profile.lightingMode ?? 'sunset';

  const lvlState = calculateLevelFromXp(profile.xp);
  const rank = getRankForRp(profile.rp);
  const leaderboard = buildLeaderboard(profile);
  const spinReady = canClaimDailySpin(profile.lastSpinAt);
  const onlineFriendsCount = buildFriendDirectory(profile.uid).filter(
    (f) => profile.friendUids.includes(f.uid) && f.status === 'online',
  ).length;

  const emptySlots = Math.max(0, MAX_SQUAD_SIZE - squad.length);

  const openFriends = () => {
    setOpenModal('friends');
    setEmoteMenuOpen(false);
    onLobbyFocusChange('left-stage');
  };

  const openArmory = () => {
    setOpenModal('armory');
    setEmoteMenuOpen(false);
    onLobbyFocusChange('left-stage');
  };

  const openTopUp = () => {
    setOpenModal('topup');
    setEmoteMenuOpen(false);
  };

  const closeSideModal = () => {
    setOpenModal('none');
    onLobbyFocusChange('center');
  };

  const handleCopyUid = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(profile.uid).catch(() => {});
    }
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1400);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-5 pointer-events-none">
      {/* Top Bar: Free Fire style Top-Left Profile Card with UID + Top-Right Utility Cluster */}
      <div className="flex items-start justify-between gap-2.5">
        {/* Top-Left Clickable Profile Card */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpenModal('profile')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOpenModal('profile');
            }
          }}
          data-testid="profile-card-btn"
          aria-label="Open player profile"
          className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 bg-[#0b0f16]/90 hover:bg-[#141c29] border border-white/15 hover:border-amber-400/60 rounded-2xl px-2.5 sm:px-3 py-2 text-left transition-colors cursor-pointer min-w-[205px] sm:min-w-[258px] shadow-xl"
        >
          <AvatarIcon avatarId={profile.avatarId} size="md" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-sm sm:text-base text-white truncate">
                {profile.name}
              </span>
              <span className="font-mono-num text-[11px] font-bold text-amber-400 shrink-0">
                Lv {lvlState.level}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] leading-tight mt-0.5">
              <span className="font-display font-bold" style={{ color: rank.color }}>
                {rank.name}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono-num text-slate-300">{profile.rp} RP</span>
            </div>
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="font-mono-num text-[10px] text-slate-300">
                UID: <span className="text-amber-300 font-semibold">{profile.uid}</span>
              </span>
              <button
                type="button"
                onClick={handleCopyUid}
                data-testid="copy-uid-btn"
                title="Copy UID"
                aria-label="Copy player UID"
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-[9px] font-semibold text-slate-100 cursor-pointer shrink-0"
              >
                {copiedUid ? (
                  <>
                    <Check className="w-2.5 h-2.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-2.5 h-2.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${lvlState.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Squad Join Notice or Active Voice Speaker Pill */}
        {(activeSpeakerName || squadNotice) && (
          <div className="hidden md:flex items-center gap-2 bg-sky-950/92 border border-sky-400/50 text-sky-200 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-lg">
            {activeSpeakerName ? (
              <>
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
                <span>{activeSpeakerName} speaking…</span>
              </>
            ) : (
              <>
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>{squadNotice}</span>
              </>
            )}
          </div>
        )}

        {/* Top-Right Compact Utilities + Live Server Ping & Day/Sunset Toggle */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 relative">
          {/* Live Server Region & Ping Indicator */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setRegionMenuOpen((v) => !v)}
              data-testid="server-ping-btn"
              title="Switch Server Region"
              className="flex items-center gap-1.5 bg-[#0b0f16]/90 hover:bg-[#172030] border border-emerald-400/35 rounded-xl px-2.5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-mono-num font-bold text-slate-100 cursor-pointer shadow-lg"
            >
              <Wifi
                className={`w-3.5 h-3.5 ${
                  pingMs < 70 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span className="hidden md:inline">{activeRegion.name}</span>
              <span className="md:hidden">{activeRegion.shortName}</span>
              <span className="text-slate-500">•</span>
              <span className={pingMs < 70 ? 'text-emerald-400' : 'text-amber-400'}>
                {pingMs}ms
              </span>
            </button>

            {regionMenuOpen && (
              <div className="absolute top-full right-0 mt-1.5 w-48 bg-[#0b1019] border border-white/15 rounded-xl p-1.5 shadow-2xl space-y-1 z-40">
                {SERVER_REGIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onUpdateProfile({ serverRegion: r.id });
                      setRegionMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      r.id === activeRegion.id
                        ? 'bg-emerald-600/25 border border-emerald-400/40 text-white'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span>{r.name}</span>
                    <span
                      className={`font-mono-num text-[10px] ${
                        r.signal === 'good' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {r.basePingMs}ms
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateProfile({ lightingMode: lightingMode === 'sunset' ? 'day' : 'sunset' })
            }
            data-testid="lighting-toggle-btn"
            aria-label={`Switch to ${lightingMode === 'sunset' ? 'day' : 'sunset'} lighting`}
            title={lightingMode === 'sunset' ? 'Sunset Mode (click for Day)' : 'Day Mode (click for Sunset)'}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0b0f16]/90 hover:bg-[#172030] border border-amber-400/35 rounded-xl text-amber-300 transition-colors cursor-pointer"
          >
            {lightingMode === 'sunset' ? (
              <Sunset className="w-4 h-4 text-orange-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-300" />
            )}
          </button>

          <div
            data-testid="lobby-coins"
            className="flex items-center gap-1.5 bg-[#0b0f16]/90 border border-amber-500/35 rounded-xl pl-2.5 sm:pl-3 pr-1.5 py-1 sm:py-1.5 text-amber-400 font-mono-num text-xs sm:text-sm font-bold shadow-lg"
          >
            <Coins className="w-4 h-4" />
            <span>{profile.coins}</span>
            <button
              type="button"
              onClick={openTopUp}
              data-testid="topup-plus-btn"
              aria-label="Top-Up coins"
              title="Top-Up Coins"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center transition-colors cursor-pointer ml-0.5 shadow-md"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
            </button>
          </div>

          <button
            type="button"
            onClick={openFriends}
            data-testid="open-friends-top-btn"
            className="flex items-center gap-1.5 bg-[#0b0f16]/90 hover:bg-[#172030] border border-sky-400/40 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-bold text-white transition-colors cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">Friends</span>
            <span className="font-mono-num text-[10px] text-emerald-400">
              {onlineFriendsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOpenModal('rankings')}
            className="flex items-center gap-1.5 bg-[#0b0f16]/90 hover:bg-[#172030] border border-white/15 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Rankings</span>
          </button>

          <button
            type="button"
            onClick={onRequestLandscape}
            aria-label="Enter fullscreen landscape"
            title="Fullscreen Landscape"
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0b0f16]/90 hover:bg-[#172030] border border-white/15 rounded-xl text-slate-100 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4 text-slate-200" />
          </button>

          <button
            type="button"
            onClick={onToggleMic}
            data-testid="lobby-mic-btn"
            title={micEnabled ? 'Mic On (click to mute)' : 'Mic Off (click to enable)'}
            aria-label={micEnabled ? 'Mute microphone' : 'Enable microphone'}
            className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
              micEnabled
                ? 'bg-emerald-600/85 border-emerald-300 text-white'
                : 'bg-[#0b0f16]/90 hover:bg-[#172030] border-white/20 text-slate-300'
            }`}
          >
            {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-rose-400" />}
          </button>

          <button
            type="button"
            onClick={onToggleSpeaker}
            data-testid="lobby-speaker-btn"
            title={speakerEnabled ? 'Squad Voice Speaker On' : 'Squad Voice Speaker Off'}
            aria-label={speakerEnabled ? 'Mute squad voice' : 'Unmute squad voice'}
            className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
              speakerEnabled
                ? 'bg-sky-600/80 border-sky-300 text-white'
                : 'bg-[#0b0f16]/90 hover:bg-[#172030] border-white/20 text-slate-400'
            }`}
          >
            <Headphones className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onUpdateProfile({ muted: !profile.muted })}
            aria-label={profile.muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0b0f16]/90 hover:bg-[#172030] border border-white/15 rounded-xl text-slate-100 transition-colors cursor-pointer"
          >
            {profile.muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            data-testid="lobby-settings-btn"
            title="Game Settings & Custom HUD"
            aria-label="Open settings"
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#0b0f16]/90 hover:bg-[#172030] border border-amber-400/40 rounded-xl text-amber-300 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Middle/Bottom Split: Left Compact Feature Dock + Right Trio Squad & PLAY CTA (center podium wide open!) */}
      <div className="flex items-end justify-between gap-2.5 sm:gap-3 mt-auto">
        {/* Left Compact Lobby Actions Dock */}
        <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2">
          <div className="flex flex-wrap sm:flex-col gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={openArmory}
              data-testid="open-vault-btn"
              className="flex items-center gap-2 bg-[#0b0f16]/90 hover:bg-[#162030] border border-white/15 hover:border-amber-400/60 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-display font-bold text-white transition-colors cursor-pointer shadow-lg"
            >
              <Crosshair className="w-4 h-4 text-amber-400" />
              <span>Vault / Store</span>
            </button>

            <button
              type="button"
              onClick={openFriends}
              data-testid="open-friends-btn"
              className="flex items-center justify-between gap-2.5 bg-[#0b0f16]/90 hover:bg-[#162030] border border-white/15 hover:border-sky-400/60 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-display font-bold text-white transition-colors cursor-pointer shadow-lg"
            >
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <span>Squad</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-sky-300">
                {squad.length}/{MAX_SQUAD_SIZE}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpenModal('spin')}
              className="flex items-center justify-between gap-2.5 bg-[#0b0f16]/90 hover:bg-[#162030] border border-white/15 hover:border-amber-400/60 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-display font-bold text-white transition-colors cursor-pointer shadow-lg"
            >
              <span className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-sky-400" />
                <span>Daily Spin</span>
              </span>
              {spinReady && (
                <span className="font-mono-num text-[10px] font-bold text-amber-400">FREE</span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setEmoteMenuOpen((v) => !v)}
                className="w-full flex items-center gap-2 bg-[#0b0f16]/90 hover:bg-[#162030] border border-white/15 hover:border-amber-400/60 rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-display font-bold text-white transition-colors cursor-pointer shadow-lg"
              >
                <Smile className="w-4 h-4 text-emerald-400" />
                <span>Emotes</span>
              </button>
              {emoteMenuOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-44 bg-[#0d131d] border border-white/15 rounded-xl p-1.5 shadow-2xl space-y-1 z-30">
                  {EMOTE_OPTIONS.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => {
                        onTriggerEmote(em.id);
                        setEmoteMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-100 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                    >
                      {em.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateProfile({ cameraMode: profile.cameraMode === 'tps' ? 'fps' : 'tps' })
              }
              className="flex items-center justify-between gap-2.5 bg-[#0b0f16]/90 hover:bg-[#162030] border border-white/15 rounded-xl px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-sky-400" />
                <span className="hidden sm:inline">View Mode</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-sky-300">
                {profile.cameraMode.toUpperCase()}
              </span>
            </button>
          </div>
          <div className="hidden lg:block text-[11px] text-slate-200 bg-[#0b0f16]/82 px-2.5 py-1 rounded-lg w-fit">
            Drag character to spin · Room {profile.squadCode}
          </div>
        </div>

        {/* Right Primary Action CTA + Compact Trio Squad Bar */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Trio Squad Slots (1/3 .. 3/3) */}
          <div className="flex items-center gap-1.5 bg-[#0b0f16]/88 border border-white/12 rounded-xl px-2 py-1.5 shadow-lg">
            <span className="hidden sm:inline font-mono-num text-[10px] font-bold text-sky-300 px-1">
              TRIO {squad.length}/{MAX_SQUAD_SIZE}
            </span>
            {squad.map((m) => (
              <div
                key={m.uid}
                className="flex items-center gap-1.5 bg-slate-900/95 border border-white/10 rounded-lg pl-1.5 pr-1.5 py-1 max-w-[116px]"
              >
                <AvatarIcon avatarId={m.avatarId} size="sm" />
                <span className="text-[10px] font-bold text-white truncate">
                  {m.isLeader ? 'You' : m.name}
                </span>
                {!m.isLeader && (
                  <button
                    type="button"
                    onClick={() => onKickFromSquad(m.uid)}
                    aria-label={`Remove ${m.name} from squad`}
                    className="p-0.5 rounded hover:bg-rose-900/70 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
            {Array.from({ length: emptySlots }).map((_, idx) => (
              <button
                key={`slot-${idx}`}
                type="button"
                onClick={openFriends}
                aria-label="Invite friend to trio squad"
                title="Invite Friend"
                className="w-8 h-8 rounded-lg border border-dashed border-sky-400/50 hover:border-amber-400 bg-slate-900/70 hover:bg-slate-800 text-sky-300 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-2 bg-[#0b0f16]/85 border border-white/10 rounded-xl px-3 py-1 text-[11px] text-slate-200">
            <span className="flex items-center gap-1 text-sky-300 font-semibold">
              <Zap className="w-3.5 h-3.5" /> Dash
            </span>
            <span className="text-slate-600">·</span>
            <span className="flex items-center gap-1 text-cyan-300 font-semibold">
              <Shield className="w-3.5 h-3.5" /> Shield
            </span>
            <span className="text-slate-600">·</span>
            <span className="flex items-center gap-1 text-orange-300 font-semibold">
              <Rocket className="w-3.5 h-3.5" /> Drone
            </span>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={() => {
              onRequestLandscape();
              onStartMatch();
            }}
            className="group w-[185px] sm:w-[250px] bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base sm:text-xl tracking-wider py-3 sm:py-4 px-4 sm:px-5 rounded-xl shadow-[0_12px_30px_rgba(245,158,11,0.35)] flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>PLAY MATCH</span>
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 transition-transform group-hover:translate-x-1" />
          </button>

          <div className="text-[10px] sm:text-[11px] text-slate-200 bg-[#0b0f16]/78 px-2.5 sm:px-3 py-1 rounded-lg font-mono-num">
            {profile.wins} Wins · {profile.totalKills} Kills · Best {formatTime(profile.bestSurvivalSec)}
          </div>
        </div>
      </div>

      {/* Floating Glowing Diamond/Gold TOP-UP Button right next to 3D character */}
      <button
        type="button"
        onClick={openTopUp}
        data-testid="lobby-topup-btn"
        aria-label="Open Diamond & Coin Top-Up Store"
        className="pointer-events-auto prb-topup-glow fixed right-3 sm:right-[7%] top-[41%] -translate-y-1/2 z-30 flex items-center gap-2.5 sm:gap-3.5 px-4 sm:px-7 py-3 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-400 border-2 border-white/70 text-slate-950 hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-2xl"
      >
        <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
          <Gem className="w-5 h-5 sm:w-7 sm:h-7 text-slate-950" />
        </div>
        <div className="flex flex-col items-start leading-tight text-left">
          <span className="font-display font-extrabold text-sm sm:text-xl tracking-wider">
            TOP-UP
          </span>
          <span className="font-mono-num text-[10px] sm:text-xs font-bold text-slate-900/90">
            ₹59 · ₹99 Coins
          </span>
        </div>
      </button>

      {/* Modals & Side Drawers */}
      {openModal === 'profile' && (
        <PlayerProfileModal
          profile={profile}
          onSaveProfile={onUpdateProfile}
          onSignOut={() => {
            setOpenModal('none');
            onSignOut();
          }}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'armory' && (
        <ArmoryModal
          profile={profile}
          onUnlockOrEquipArmor={onUnlockOrEquipArmor}
          onUnlockOrEquipGunSkin={onUnlockOrEquipGunSkin}
          onUpgradeWeapon={onUpgradeWeapon}
          onPreviewWeapon={onPreviewWeapon}
          onClose={closeSideModal}
        />
      )}

      {openModal === 'friends' && (
        <FriendsDrawer
          profile={profile}
          squad={squad}
          onInviteToSquad={onInviteToSquad}
          onKickFromSquad={onKickFromSquad}
          onSendFriendRequest={onSendFriendRequest}
          onAcceptFriendRequest={onAcceptFriendRequest}
          onJoinSquadByCode={onJoinSquadByCode}
          onClose={closeSideModal}
        />
      )}

      {openModal === 'spin' && (
        <SpinWheelModal
          lastSpinAt={profile.lastSpinAt}
          onClaimPrize={onClaimSpin}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'topup' && (
        <TopUpModal
          profile={profile}
          onClaimTopUp={onClaimTopUp}
          onToggleNeonHat={onToggleNeonHat}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'rankings' && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="PRB Rankings"
        >
          <div className="w-full max-w-md bg-[#0d131d] border border-white/15 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display font-extrabold text-lg text-white">PRB Rankings</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                aria-label="Close rankings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
              {leaderboard.map((row, idx) => (
                <div
                  key={`${row.name}-${idx}`}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm ${
                    row.isPlayer
                      ? 'bg-amber-500/20 border border-amber-400/50 text-white'
                      : 'bg-slate-900/80 border border-white/5 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num font-bold text-xs w-5 text-slate-400">#{idx + 1}</span>
                    <div className="truncate">
                      <div className="font-semibold truncate">
                        {row.name} {row.isPlayer ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {row.rank} · Lv {row.level}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="font-bold text-amber-400 text-xs">{row.rp} RP</div>
                    <div className="text-[10px] text-slate-400">
                      {row.wins}W · {row.kills}K
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
