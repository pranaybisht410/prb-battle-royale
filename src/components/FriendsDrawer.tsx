import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  MAX_SQUAD_SIZE,
  buildWhatsAppSquadInviteUrl,
  searchPlayersByUidOrName,
} from '../game/rules';
import { buildFriendDirectory } from '../game/storage';
import { FriendEntry, PlayerProfile, SquadMember, getRankForRp } from '../game/types';
import { AvatarIcon } from './AvatarIcon';

interface FriendsDrawerProps {
  profile: PlayerProfile;
  squad: SquadMember[];
  onInviteToSquad: (friend: FriendEntry) => void;
  onKickFromSquad: (uid: string) => void;
  onSendFriendRequest: (uid: string) => void;
  onAcceptFriendRequest: (uid: string) => void;
  onJoinSquadByCode: (code: string) => void;
  onClose: () => void;
}

export function FriendsDrawer({
  profile,
  squad,
  onInviteToSquad,
  onKickFromSquad,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onJoinSquadByCode,
  onClose,
}: FriendsDrawerProps) {
  const [query, setQuery] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState<'uid' | 'code' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const directory = useMemo(() => buildFriendDirectory(profile.uid), [profile.uid]);
  const friendSet = useMemo(() => new Set(profile.friendUids), [profile.friendUids]);
  const sentSet = useMemo(() => new Set(profile.sentRequests), [profile.sentRequests]);

  const friendsList = useMemo(
    () => directory.filter((d) => friendSet.has(d.uid)),
    [directory, friendSet],
  );

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchPlayersByUidOrName(directory, query, profile.uid);
  }, [directory, query, profile.uid]);

  const appUrl = typeof window !== 'undefined' ? window.location.href : 'https://prb-royale.app';
  const whatsappUrl = buildWhatsAppSquadInviteUrl(profile.squadCode, profile.name, appUrl);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1800);
  };

  const copyText = (text: string, kind: 'uid' | 'code') => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopied(kind);
    flash(kind === 'uid' ? `Copied UID ${text}` : `Copied Squad Code ${text}`);
    window.setTimeout(() => setCopied(null), 1500);
  };

  const handleJoinCode = () => {
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    onJoinSquadByCode(clean);
    flash(`Joined Squad Room ${clean}`);
    setJoinCode('');
  };

  const statusMeta = (status: FriendEntry['status']) => {
    if (status === 'online') return { label: 'Online', dot: 'bg-emerald-400', text: 'text-emerald-400' };
    if (status === 'in-match') return { label: 'In-Match', dot: 'bg-amber-400', text: 'text-amber-400' };
    return { label: 'Offline', dot: 'bg-slate-500', text: 'text-slate-400' };
  };

  const squadFull = squad.length >= MAX_SQUAD_SIZE;

  return (
    <div
      className="pointer-events-auto fixed inset-y-0 right-0 z-50 w-full max-w-[390px] bg-[#0b1019] border-l border-white/15 shadow-2xl flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Friends & Trio Squad"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-sky-400" />
          <div>
            <h2 className="font-display font-extrabold text-base text-white leading-tight">
              Friends & Trio Squad
            </h2>
            <p className="text-[10px] text-slate-400">
              {squad.length}/{MAX_SQUAD_SIZE} on podium · Search by UID or Name
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close friends"
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {toast && (
          <div className="text-xs font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-lg px-3 py-1.5">
            {toast}
          </div>
        )}

        {/* Your UID + Squad Room Code + WhatsApp Share */}
        <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Your UID</span>
            <button
              type="button"
              onClick={() => copyText(profile.uid, 'uid')}
              className="flex items-center gap-1.5 font-mono-num font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              <span>{profile.uid}</span>
              {copied === 'uid' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-white/10">
            <div>
              <div className="text-slate-400 text-[10px]">Trio Squad Room Code</div>
              <div className="font-mono-num font-bold text-sky-400 text-sm">{profile.squadCode}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyText(profile.squadCode, 'code')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
              >
                {copied === 'code' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>Copy</span>
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Join a friend's room code */}
          <div className="flex gap-1.5 pt-1">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter Squad Code (SQ-...)"
              className="flex-1 bg-slate-950 border border-white/15 focus:border-sky-400 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono-num outline-none"
            />
            <button
              type="button"
              onClick={handleJoinCode}
              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-display font-bold cursor-pointer"
            >
              Join
            </button>
          </div>
        </div>

        {/* UID / Name Search */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search player by UID (PRB-...) or Name"
              className="w-full bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
            />
          </div>

          {query.trim().length > 0 && (
            <div className="space-y-1.5 bg-slate-900/70 border border-white/10 rounded-xl p-2">
              {searchResults.length === 0 ? (
                <div className="flex items-center justify-between gap-2 px-1 py-1 text-[11px] text-slate-400">
                  <span>No exact match. Send invite by UID?</span>
                  <button
                    type="button"
                    onClick={() => {
                      const uid = query.trim().toUpperCase().startsWith('PRB-')
                        ? query.trim().toUpperCase()
                        : `PRB-${query.replace(/\D/g, '').slice(0, 6).padEnd(6, '0')}`;
                      onSendFriendRequest(uid);
                      flash(`Friend request sent to ${uid}`);
                    }}
                    className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[10px] cursor-pointer shrink-0"
                  >
                    Send Request
                  </button>
                </div>
              ) : (
                searchResults.map((p) => {
                  const isFriend = friendSet.has(p.uid);
                  const isSent = sentSet.has(p.uid);
                  return (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-950/80"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarIcon avatarId={p.avatarId} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{p.name}</div>
                          <div className="text-[10px] font-mono-num text-slate-400">{p.uid}</div>
                        </div>
                      </div>
                      {isFriend ? (
                        <span className="text-[10px] text-emerald-400 font-semibold">Friend</span>
                      ) : isSent ? (
                        <button
                          type="button"
                          onClick={() => {
                            onAcceptFriendRequest(p.uid);
                            flash(`${p.name} accepted your request!`);
                          }}
                          className="px-2 py-1 rounded bg-emerald-600/80 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Accept Req
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onSendFriendRequest(p.uid);
                            flash(`Friend request sent to ${p.name}`);
                          }}
                          className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Send Req</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Friend List */}
        <div>
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-2">
            <span>Friend List ({friendsList.length})</span>
            <span>{squadFull ? 'Squad Full (3/3)' : `${MAX_SQUAD_SIZE - squad.length} slot(s) open`}</span>
          </div>
          <div className="space-y-1.5">
            {friendsList.map((f) => {
              const st = statusMeta(f.status);
              const inSquad = squad.some((m) => m.uid === f.uid);
              const rank = getRankForRp(f.rp);
              return (
                <div
                  key={f.uid}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900/90 border border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <AvatarIcon avatarId={f.avatarId} size="sm" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-900 ${st.dot}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">{f.name}</span>
                        <span className={`text-[9px] font-semibold ${st.text}`}>{st.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-num truncate">
                        {f.uid} · Lv {f.level} ·{' '}
                        <span style={{ color: rank.color }}>{rank.name}</span>
                      </div>
                    </div>
                  </div>

                  {inSquad ? (
                    <button
                      type="button"
                      onClick={() => onKickFromSquad(f.uid)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={squadFull || f.status === 'offline'}
                      onClick={() => {
                        onInviteToSquad(f);
                        flash(`${f.name} joined your Trio Squad!`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[11px] font-display font-extrabold cursor-pointer shrink-0"
                    >
                      + Invite
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
