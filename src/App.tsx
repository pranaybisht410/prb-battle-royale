import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { HudLayoutEditor } from './components/HudLayoutEditor';
import { LobbyScreen } from './components/LobbyScreen';
import { LoginScreen } from './components/LoginScreen';
import { MatchLoadingOverlay } from './components/MatchLoadingOverlay';
import { MatchResultModal } from './components/MatchResultModal';
import { SettingsModal } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { PrbGameEngine } from './game/engine';
import {
  applyTopUpPurchase,
  calculateLevelFromXp,
  inviteToTrioSquad,
  removeFromTrioSquad,
  unlockOrEquipArmorSkin,
  unlockOrEquipGunSkin,
  upgradeWeaponLevel,
} from './game/rules';
import {
  SIMULATED_FRIENDS,
  clearActiveSession,
  createDefaultProfile,
  loadActiveProfile,
  markUtrUsed,
  saveProfile,
} from './game/storage';
import {
  DEFAULT_GAME_SETTINGS,
  DEFAULT_HUD_LAYOUT,
  EmoteId,
  FriendEntry,
  GamePhase,
  GameSettings,
  HudLayoutConfig,
  HudSnapshot,
  MapZoneLabel,
  MatchSummary,
  PlayerProfile,
  RadarBox,
  SquadMember,
  TacticalCalloutId,
  TopUpPack,
  TopUpReceipt,
  WeaponId,
} from './game/types';
import { SquadVoiceController } from './game/voiceChat';

function isPortraitMobileViewport(w: number, h: number): boolean {
  return h > w && w <= 920;
}

function isTouchOrPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  const portrait = isPortraitMobileViewport(window.innerWidth, window.innerHeight);
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return portrait || coarse;
}

function makeLeaderMember(p: PlayerProfile): SquadMember {
  return {
    uid: p.uid,
    name: p.name,
    avatarId: p.avatarId,
    level: p.level,
    rp: p.rp,
    skinId: p.skinId,
    weaponId: 'ar',
    gunSkinId: p.equippedGunSkins.ar,
    isLeader: true,
  };
}

async function requestFullscreenLandscape(): Promise<boolean> {
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      mozFullScreenElement?: Element | null;
      msFullscreenElement?: Element | null;
    };
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
      mozRequestFullScreen?: () => Promise<void> | void;
      msRequestFullscreen?: () => Promise<void> | void;
    };

    const alreadyFullscreen = Boolean(
      doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement || doc.msFullscreenElement,
    );

    if (!alreadyFullscreen) {
      if (typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      } else if (typeof docEl.webkitRequestFullscreen === 'function') {
        await Promise.resolve(docEl.webkitRequestFullscreen()).catch(() => {});
      } else if (typeof docEl.mozRequestFullScreen === 'function') {
        await Promise.resolve(docEl.mozRequestFullScreen()).catch(() => {});
      } else if (typeof docEl.msRequestFullscreen === 'function') {
        await Promise.resolve(docEl.msRequestFullscreen()).catch(() => {});
      }
    }

    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape').catch(() => {});
      if (orient.type && orient.type.startsWith('landscape')) {
        return true;
      }
    }

    return window.innerWidth >= window.innerHeight;
  } catch {
    return false;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PrbGameEngine | null>(null);

  const initialSession = useRef<PlayerProfile | null>(loadActiveProfile());
  const paramsRef = useRef<URLSearchParams>(
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams(),
  );
  const autoStartRef = useRef<boolean>(paramsRef.current.get('autostart') === '1');
  const skipSplashRef = useRef<boolean>(
    paramsRef.current.get('nosplash') === '1' || autoStartRef.current,
  );
  const inviteSquadCodeRef = useRef<string | null>(paramsRef.current.get('squad'));

  const [splashDone, setSplashDone] = useState<boolean>(() => skipSplashRef.current);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const isPortrait = isPortraitMobileViewport(viewport.w, viewport.h);

  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const base = initialSession.current ?? createDefaultProfile('guest@prb.gg');
    if (inviteSquadCodeRef.current) {
      return { ...base, squadCode: inviteSquadCodeRef.current.toUpperCase() };
    }
    return base;
  });
  const profileRef = useRef<PlayerProfile>(profile);

  const [squad, setSquad] = useState<SquadMember[]>(() => {
    const leader = makeLeaderMember(profile);
    if (inviteSquadCodeRef.current) {
      return inviteToTrioSquad([leader], SIMULATED_FRIENDS[0]);
    }
    return [leader];
  });
  const squadRef = useRef<SquadMember[]>(squad);

  const [squadNotice, setSquadNotice] = useState<string | null>(() =>
    inviteSquadCodeRef.current
      ? `Joined Squad Room ${inviteSquadCodeRef.current.toUpperCase()}`
      : null,
  );

  const [signedIn, setSignedIn] = useState<boolean>(
    () => Boolean(initialSession.current) || autoStartRef.current,
  );
  const [phase, setPhase] = useState<GamePhase>(() =>
    autoStartRef.current ? 'playing' : initialSession.current ? 'lobby' : 'login',
  );
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [radarBoxes, setRadarBoxes] = useState<RadarBox[]>([]);
  const [zones, setZones] = useState<MapZoneLabel[]>([]);
  const [arenaRadius, setArenaRadius] = useState<number>(280);
  const [contextLost, setContextLost] = useState(false);
  const [matchLoading, setMatchLoading] = useState<{ active: boolean; progress: number; stageLabel: string }>({
    active: false,
    progress: 0,
    stageLabel: '',
  });

  // Settings, Custom HUD Layout Editor & Squad Voice Chat State
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hudEditorOpen, setHudEditorOpen] = useState(false);
  const [activeSpeakerName, setActiveSpeakerName] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const voiceRef = useRef<SquadVoiceController | null>(null);

  const settings: GameSettings = profile.settings ?? DEFAULT_GAME_SETTINGS;
  const hudLayout: HudLayoutConfig = profile.hudLayout ?? DEFAULT_HUD_LAYOUT;

  useEffect(() => {
    const vc = new SquadVoiceController((speaker) => {
      setActiveSpeakerName(speaker);
    });
    voiceRef.current = vc;
    return () => {
      vc.dispose();
      voiceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const vc = voiceRef.current;
    if (!vc) return;
    vc.setSpeakerEnabled(settings.speakerEnabled);
    const allyNames = squad.filter((m) => !m.isLeader).map((m) => m.name);
    if (settings.speakerEnabled && allyNames.length > 0 && (phase === 'lobby' || phase === 'playing')) {
      vc.startSimulatedChatter(allyNames);
    } else {
      vc.stopSimulatedChatter();
    }
  }, [settings.speakerEnabled, squad, phase]);

  // Track viewport size for instant automatic landscape layout
  useEffect(() => {
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const handleOrientation = () => {
      syncViewport();
      setTimeout(syncViewport, 120);
      setTimeout(syncViewport, 300);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', handleOrientation);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, []);

  // Automatically request fullscreen landscape on game launch & on first mobile touch/tap
  useEffect(() => {
    void requestFullscreenLandscape();

    let attemptedOnGesture = false;
    const tryAutoLock = () => {
      if (!isTouchOrPortrait()) return;
      if (attemptedOnGesture && document.fullscreenElement) return;
      attemptedOnGesture = true;
      void requestFullscreenLandscape();
    };

    const handleVisibility = () => {
      if (!document.hidden && isTouchOrPortrait()) {
        attemptedOnGesture = false;
        void requestFullscreenLandscape();
      }
    };

    window.addEventListener('pointerdown', tryAutoLock, { capture: true, passive: true });
    window.addEventListener('touchstart', tryAutoLock, { capture: true, passive: true });
    window.addEventListener('click', tryAutoLock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('pointerdown', tryAutoLock, { capture: true });
      window.removeEventListener('touchstart', tryAutoLock, { capture: true });
      window.removeEventListener('click', tryAutoLock, { capture: true });
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Auto-dismiss squad notice toast after a few seconds
  useEffect(() => {
    if (!squadNotice) return;
    const timer = window.setTimeout(() => setSquadNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [squadNotice]);

  // Sync rotated landscape flag into 3D engine whenever orientation changes
  useEffect(() => {
    engineRef.current?.setRotatedLandscape(isPortrait);
  }, [isPortrait, viewport.w, viewport.h]);

  // Keep leader entry in Trio Squad synced with player profile edits
  useEffect(() => {
    profileRef.current = profile;
    if (signedIn) {
      saveProfile(profile);
    }
    engineRef.current?.updateProfile(profile);
    setSquad((prev) => {
      const leader = makeLeaderMember(profile);
      const others = prev.filter((m) => !m.isLeader && m.uid !== profile.uid);
      return [leader, ...others].slice(0, 3);
    });
  }, [profile, signedIn]);

  // Sync Trio Squad members onto the 3D Lobby podium & match spawner
  useEffect(() => {
    squadRef.current = squad;
    engineRef.current?.setLobbySquad(squad);
  }, [squad]);

  // Mount Three.js engine exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: PrbGameEngine;
    try {
      engine = new PrbGameEngine(container, profileRef.current, {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onMatchEnd: (result) => {
          setSummary(result);
          setPhase(result.won ? 'victory' : 'defeat');
          setProfile((prev) => {
            const newXp = prev.xp + result.xpEarned;
            return {
              ...prev,
              coins: prev.coins + result.coinsEarned,
              rp: result.newRp,
              xp: newXp,
              level: calculateLevelFromXp(newXp).level,
              totalKills: prev.totalKills + result.kills,
              totalMatches: prev.totalMatches + 1,
              wins: prev.wins + (result.won ? 1 : 0),
              bestSurvivalSec: Math.max(prev.bestSurvivalSec, Math.floor(result.survivalSec)),
            };
          });
        },
        onContextLost: () => {
          setContextLost(true);
        },
        onContextRestored: () => {
          setContextLost(false);
        },
      });
    } catch {
      setContextLost(true);
      return;
    }

    engineRef.current = engine;
    engine.setRotatedLandscape(isPortraitMobileViewport(window.innerWidth, window.innerHeight));
    engine.setLobbySquad(squadRef.current);
    setRadarBoxes(engine.getRadarBoxes());
    setZones(engine.getZones());
    setArenaRadius(engine.getArenaRadius());

    if (autoStartRef.current) {
      engine.startMatch();
    } else if (initialSession.current) {
      engine.setPhase('lobby');
    } else {
      engine.setPhase('login');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleLoginSuccess = useCallback((nextProfile: PlayerProfile) => {
    const merged = inviteSquadCodeRef.current
      ? { ...nextProfile, squadCode: inviteSquadCodeRef.current.toUpperCase() }
      : nextProfile;
    setProfile(merged);
    setSignedIn(true);
    setPhase('lobby');
    const baseSquad = inviteSquadCodeRef.current
      ? inviteToTrioSquad([makeLeaderMember(merged)], SIMULATED_FRIENDS[0])
      : [makeLeaderMember(merged)];
    setSquad(baseSquad);
    engineRef.current?.updateProfile(merged);
    engineRef.current?.setLobbySquad(baseSquad);
    engineRef.current?.setPhase('lobby');
    engineRef.current?.setLobbyFocusMode('center');
    void requestFullscreenLandscape();
  }, []);

  const handleSignOut = useCallback(() => {
    clearActiveSession();
    setSignedIn(false);
    setPhase('login');
    engineRef.current?.setPhase('login');
  }, []);

  const handleUpdateProfile = useCallback((patch: Partial<PlayerProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUnlockOrEquipArmor = useCallback((skinId: string) => {
    setProfile((prev) => {
      const next = unlockOrEquipArmorSkin(prev, skinId);
      if (next !== prev && next.unlockedSkins.length > prev.unlockedSkins.length) {
        engineRef.current?.playUnlockSound();
      }
      return next;
    });
  }, []);

  const handleUnlockOrEquipGunSkin = useCallback((gunSkinId: string) => {
    setProfile((prev) => {
      const next = unlockOrEquipGunSkin(prev, gunSkinId);
      if (next !== prev && next.unlockedGunSkins.length > prev.unlockedGunSkins.length) {
        engineRef.current?.playUnlockSound();
      }
      return next;
    });
  }, []);

  const handleUpgradeWeapon = useCallback((weaponId: WeaponId) => {
    setProfile((prev) => {
      const next = upgradeWeaponLevel(prev, weaponId);
      if (next !== prev) {
        engineRef.current?.playUnlockSound();
      }
      return next;
    });
  }, []);

  const handleClaimSpin = useCallback((coins: number, timestamp: number) => {
    engineRef.current?.playSpinWinSound();
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + coins,
      lastSpinAt: timestamp,
    }));
  }, []);

  const handleClaimTopUp = useCallback((pack: TopUpPack, utr: string): TopUpReceipt => {
    const res = applyTopUpPurchase(profileRef.current, pack, utr, Date.now());
    markUtrUsed(utr);
    setProfile(res.updatedProfile);
    saveProfile(res.updatedProfile);
    engineRef.current?.playCoinShowerSound();
    setSquadNotice(
      pack.bonusItem
        ? `+${pack.coins.toLocaleString('en-IN')} Coins & ${pack.bonusItem} equipped!`
        : `+${pack.coins.toLocaleString('en-IN')} Coins delivered!`,
    );
    return res.receipt;
  }, []);

  const handleToggleNeonHat = useCallback(() => {
    setProfile((prev) => {
      if (!prev.neonHatUnlocked) return prev;
      return { ...prev, neonHatEquipped: !prev.neonHatEquipped };
    });
    engineRef.current?.playUnlockSound();
  }, []);

  const handleInviteToSquad = useCallback((friend: FriendEntry) => {
    setSquad((prev) => {
      const next = inviteToTrioSquad(prev, friend);
      if (next.length > prev.length) {
        setSquadNotice(`${friend.name} joined your Trio Squad!`);
        engineRef.current?.playUnlockSound();
      }
      return next;
    });
  }, []);

  const handleKickFromSquad = useCallback((uid: string) => {
    setSquad((prev) => removeFromTrioSquad(prev, uid));
  }, []);

  const handleSendFriendRequest = useCallback((uid: string) => {
    setProfile((prev) => {
      if (prev.friendUids.includes(uid) || prev.sentRequests.includes(uid)) return prev;
      return { ...prev, sentRequests: [...prev.sentRequests, uid] };
    });
  }, []);

  const handleAcceptFriendRequest = useCallback((uid: string) => {
    setProfile((prev) => ({
      ...prev,
      sentRequests: prev.sentRequests.filter((id) => id !== uid),
      friendUids: prev.friendUids.includes(uid) ? prev.friendUids : [...prev.friendUids, uid],
    }));
  }, []);

  const handleJoinSquadByCode = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setProfile((prev) => ({ ...prev, squadCode: clean }));
    setSquad((prev) => {
      if (prev.length >= 3) return prev;
      const available = SIMULATED_FRIENDS.find(
        (f) => f.status === 'online' && !prev.some((m) => m.uid === f.uid),
      );
      return available ? inviteToTrioSquad(prev, available) : prev;
    });
    setSquadNotice(`Joined Squad Room ${clean}`);
    engineRef.current?.playUnlockSound();
  }, []);

  const handleStartMatch = useCallback(() => {
    void requestFullscreenLandscape();
    setSummary(null);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLobbySquad(squadRef.current);
    setMatchLoading({ active: true, progress: 4, stageLabel: 'Preparing island terrain & flight path...' });
    void engine
      .startMatchAsync((progress, stageLabel) => {
        setMatchLoading({ active: true, progress, stageLabel });
      })
      .then(() => {
        setPhase('playing');
        setTimeout(() => {
          setMatchLoading({ active: false, progress: 100, stageLabel: '' });
        }, 120);
      });
  }, []);

  const handleReturnLobby = useCallback(() => {
    setSummary(null);
    setPhase('lobby');
    engineRef.current?.returnToLobby();
  }, []);

  const handleToggleMute = useCallback(() => {
    setProfile((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handleToggleCamera = useCallback(() => {
    const mode = engineRef.current?.toggleCameraMode();
    if (mode) {
      setProfile((prev) => ({ ...prev, cameraMode: mode }));
    }
  }, []);

  const handleTriggerEmote = useCallback((emoteId: EmoteId) => {
    engineRef.current?.triggerEmote(emoteId);
  }, []);

  const handleCallout = useCallback((calloutId: TacticalCalloutId) => {
    engineRef.current?.sendTacticalCallout(calloutId);
  }, []);

  const handleRequestLandscape = useCallback(() => {
    void requestFullscreenLandscape();
  }, []);

  const handleChangeSettings = useCallback((patch: Partial<GameSettings>) => {
    setProfile((prev) => {
      const merged: GameSettings = { ...(prev.settings ?? DEFAULT_GAME_SETTINGS), ...patch };
      engineRef.current?.applyGraphicsQuality(merged.graphics);
      engineRef.current?.setSensitivity(merged.generalSens, merged.adsSens);
      engineRef.current?.setSfxVolume(merged.sfxVolume);
      return { ...prev, settings: merged };
    });
  }, []);

  const handleToggleMic = useCallback(async () => {
    const nextEnabled = !(profileRef.current.settings?.micEnabled ?? false);
    const res = await voiceRef.current?.setMicEnabled(nextEnabled);
    setMicError(res?.micError ?? null);
    handleChangeSettings({ micEnabled: nextEnabled });
  }, [handleChangeSettings]);

  const handleToggleSpeaker = useCallback(() => {
    const nextEnabled = !(profileRef.current.settings?.speakerEnabled ?? true);
    voiceRef.current?.setSpeakerEnabled(nextEnabled);
    handleChangeSettings({ speakerEnabled: nextEnabled });
  }, [handleChangeSettings]);

  const handleSaveHudLayout = useCallback((nextLayout: HudLayoutConfig) => {
    setProfile((prev) => ({ ...prev, hudLayout: nextLayout }));
    setHudEditorOpen(false);
    setSquadNotice('Custom HUD Layout saved!');
  }, []);

  const wrapperStyle = isPortrait
    ? {
        position: 'fixed' as const,
        left: '50%',
        top: '50%',
        width: `${viewport.h}px`,
        height: `${viewport.w}px`,
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : undefined;

  return (
    <div
      className={
        isPortrait
          ? 'overflow-hidden bg-[#0b0f16]'
          : 'relative w-full h-full overflow-hidden bg-[#0b0f16]'
      }
      style={wrapperStyle}
      data-landscape={isPortrait ? 'auto-rotated' : 'native'}
    >
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" data-testid="webgl-container" />

      {/* WebGL Context Loss / Blocked Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 bg-[#0b0f16] flex flex-col items-center justify-center p-6 text-center">
          <h2 className="font-display font-bold text-2xl text-white mb-2">3D Graphics Paused</h2>
          <p className="text-sm text-slate-400 max-w-sm mb-4">
            This browser tab blocked WebGL after a previous reset. Tap Reload Game — or open the app in a fresh tab / browser window to restore the 3D battleground.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            Reload Game
          </button>
        </div>
      )}

      {/* Email / Google / Facebook Login Overlay */}
      {splashDone && phase === 'login' && (
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onRequestLandscape={handleRequestLandscape}
        />
      )}

      {/* Free Fire Style 3D Trio Squad Lobby */}
      {splashDone && phase === 'lobby' && (
        <LobbyScreen
          profile={profile}
          squad={squad}
          squadNotice={squadNotice}
          onUpdateProfile={handleUpdateProfile}
          onUnlockOrEquipArmor={handleUnlockOrEquipArmor}
          onUnlockOrEquipGunSkin={handleUnlockOrEquipGunSkin}
          onUpgradeWeapon={handleUpgradeWeapon}
          onClaimSpin={handleClaimSpin}
          onClaimTopUp={handleClaimTopUp}
          onToggleNeonHat={handleToggleNeonHat}
          onPreviewWeapon={(wId) => engineRef.current?.setLobbyPreviewWeapon(wId)}
          onLobbyFocusChange={(mode) => engineRef.current?.setLobbyFocusMode(mode)}
          onTriggerEmote={handleTriggerEmote}
          onRequestLandscape={handleRequestLandscape}
          onInviteToSquad={handleInviteToSquad}
          onKickFromSquad={handleKickFromSquad}
          onSendFriendRequest={handleSendFriendRequest}
          onAcceptFriendRequest={handleAcceptFriendRequest}
          onJoinSquadByCode={handleJoinSquadByCode}
          onSignOut={handleSignOut}
          onStartMatch={handleStartMatch}
          micEnabled={settings.micEnabled}
          speakerEnabled={settings.speakerEnabled}
          activeSpeakerName={activeSpeakerName}
          onToggleMic={() => void handleToggleMic()}
          onToggleSpeaker={handleToggleSpeaker}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && hud && (
        <GameHud
          hud={hud}
          radarBoxes={radarBoxes}
          arenaRadius={arenaRadius}
          zones={zones}
          muted={profile.muted}
          onToggleMute={handleToggleMute}
          onToggleCamera={handleToggleCamera}
          onExit={handleReturnLobby}
          onMoveInput={(x, y) => engineRef.current?.setMoveInput(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onFireHeld={(held) => engineRef.current?.setFireHeld(held)}
          onJump={() => engineRef.current?.triggerJump()}
          onSprint={() => engineRef.current?.toggleSprint()}
          onCrouch={() => engineRef.current?.toggleCrouch()}
          onScope={() => engineRef.current?.toggleScope()}
          onReload={() => engineRef.current?.triggerReload()}
          onSwitchWeapon={() => engineRef.current?.switchWeapon()}
          onDash={() => engineRef.current?.activateDash()}
          onShield={() => engineRef.current?.activateShield()}
          onDrone={() => engineRef.current?.activateDroneStrike()}
          onEmote={handleTriggerEmote}
          onReviveHeld={(held) => engineRef.current?.setReviveHeld(held)}
          onCallout={handleCallout}
          onEjectPlane={() => engineRef.current?.ejectFromPlane()}
          onOpenParachute={() => engineRef.current?.openParachute()}
          micEnabled={settings.micEnabled}
          speakerEnabled={settings.speakerEnabled}
          activeSpeakerName={activeSpeakerName}
          onToggleMic={() => void handleToggleMic()}
          onToggleSpeaker={handleToggleSpeaker}
          onOpenSettings={() => setSettingsOpen(true)}
          hudLayout={hudLayout}
          rotatedLandscape={isPortrait}
        />
      )}

      {/* Zero-Lag Pre-Match Loading Overlay (0% -> 100%) */}
      {matchLoading.active && (
        <MatchLoadingOverlay progress={matchLoading.progress} stageLabel={matchLoading.stageLabel} />
      )}

      {/* Settings Modal (accessible from Lobby & Match) */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          muted={profile.muted}
          micError={micError}
          onChangeSettings={handleChangeSettings}
          onToggleMute={handleToggleMute}
          onToggleMic={() => void handleToggleMic()}
          onToggleSpeaker={handleToggleSpeaker}
          onOpenHudEditor={() => {
            setSettingsOpen(false);
            setHudEditorOpen(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Free Fire Style Custom HUD Layout Editor */}
      {hudEditorOpen && (
        <HudLayoutEditor
          layout={hudLayout}
          rotatedLandscape={isPortrait}
          onSave={handleSaveHudLayout}
          onCancel={() => setHudEditorOpen(false)}
        />
      )}

      {/* Victory ("PRB BOOYAH!") / Defeat Modal */}
      {(phase === 'victory' || phase === 'defeat') && summary && (
        <MatchResultModal
          summary={summary}
          profile={profile}
          onPlayAgain={handleStartMatch}
          onReturnLobby={handleReturnLobby}
        />
      )}

      {/* Cinematic Free Fire Style Splash Loading Screen */}
      {!splashDone && (
        <SplashScreen
          onComplete={() => {
            setSplashDone(true);
            void requestFullscreenLandscape();
          }}
        />
      )}
    </div>
  );
}
