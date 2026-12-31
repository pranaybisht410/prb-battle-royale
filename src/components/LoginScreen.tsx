import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Lock, Mail, UserCheck } from 'lucide-react';
import { accountHasPin, listSavedAccounts, loginOrCreateAccount } from '../game/storage';
import { AuthProvider, PlayerProfile } from '../game/types';

interface LoginScreenProps {
  onLoginSuccess: (profile: PlayerProfile, isNew: boolean) => void;
  onRequestLandscape: () => void;
}

function GoogleBadge() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.6H1.28a12 12 0 0 0 0 10.8l4-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4 3.11C6.23 6.87 8.88 4.76 12 4.76z"
      />
    </svg>
  );
}

function FacebookBadge() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#ffffff" />
      <path
        fill="#1877F2"
        d="M15.12 12.66l.48-3.12h-2.99V7.51c0-.85.42-1.69 1.76-1.69h1.36V3.16s-1.23-.21-2.42-.21c-2.47 0-4.08 1.5-4.08 4.2v2.39H6.5v3.12h2.73V20.2a10.9 10.9 0 0 0 3.38 0v-7.54h2.51z"
      />
    </svg>
  );
}

export function LoginScreen({ onLoginSuccess, onRequestLandscape }: LoginScreenProps) {
  const [selectedProvider, setSelectedProvider] = useState<AuthProvider | null>(null);
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const savedAccounts = useMemo(() => listSavedAccounts(), []);
  const needsPin = email.trim() ? accountHasPin(email) : false;

  const chooseProvider = (provider: AuthProvider) => {
    setSelectedProvider(provider);
    setError(null);
    setPin('');
    if (provider === 'google' && !email.includes('@gmail.com')) {
      setEmail('');
    } else if (provider === 'facebook' && email.includes('@gmail.com')) {
      setEmail('');
    }
    onRequestLandscape();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProvider) return;
    setError(null);
    onRequestLandscape();
    const res = loginOrCreateAccount(email, pin, selectedProvider);
    if (!res.ok || !res.profile) {
      setError(res.error ?? 'Could not sign in with that account.');
      return;
    }
    onLoginSuccess(res.profile, res.isNew);
  };

  const handleQuickPick = (accEmail: string, hasPin: boolean, provider: AuthProvider) => {
    setSelectedProvider(provider);
    setEmail(accEmail);
    setError(null);
    if (!hasPin) {
      onRequestLandscape();
      const res = loginOrCreateAccount(accEmail, '', provider);
      if (res.ok && res.profile) {
        onLoginSuccess(res.profile, false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-start p-4 sm:p-10 pointer-events-none">
      {/* Subtle left scrim keeping the right-side 3D character podium crystal clear */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#060a10]/92 via-[#060a10]/50 to-transparent pointer-events-none" />

      <div className="relative pointer-events-auto w-full max-w-[395px] max-h-[calc(100%-16px)] overflow-y-auto bg-[#0b0f16] border border-white/15 rounded-2xl p-4 sm:p-5 shadow-2xl">
        {/* Bespoke Brand Emblem */}
        <div className="flex items-center gap-3 mb-4">
          <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
            <polygon points="22,2 41,12 41,32 22,42 3,32 3,12" fill="#f59e0b" />
            <polygon points="22,6 37,14 37,30 22,38 7,30 7,14" fill="#0b0f16" />
            <path
              d="M16 15h9.5c3.2 0 5.5 1.8 5.5 4.8 0 2.9-2.2 4.8-5.5 4.8H20v5.4h-4V15zm4 6.2h4.8c1.3 0 2.2-.6 2.2-1.5 0-1-.9-1.5-2.2-1.5H20v3z"
              fill="#fbbf24"
            />
          </svg>
          <div>
            <h1 className="font-display font-extrabold text-xl sm:text-2xl leading-none text-white tracking-wide">
              PRB Royale
            </h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Sign in to sync your UID, Rank, Outfits & Squad
            </p>
          </div>
        </div>

        {/* Step 1: Prominent Branded Google (Gmail) & Facebook Login Buttons */}
        {!selectedProvider ? (
          <div className="space-y-2.5">
            <button
              type="button"
              data-testid="login-google-btn"
              onClick={() => chooseProvider('google')}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-900 font-display font-bold text-sm flex items-center justify-center gap-3 shadow-lg transition-all cursor-pointer"
            >
              <GoogleBadge />
              <span>Continue with Google (Gmail)</span>
            </button>

            <button
              type="button"
              data-testid="login-facebook-btn"
              onClick={() => chooseProvider('facebook')}
              className="w-full py-3 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] active:scale-[0.99] text-white font-display font-bold text-sm flex items-center justify-center gap-3 shadow-lg transition-all cursor-pointer"
            >
              <FacebookBadge />
              <span>Continue with Facebook</span>
            </button>

            <button
              type="button"
              onClick={() => chooseProvider('email')}
              className="w-full py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-slate-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-amber-400" />
              <span>Use Custom Email ID</span>
            </button>
          </div>
        ) : (
          /* Step 2: Enter/Confirm Gmail or Facebook ID */
          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            <div className="flex items-center justify-between gap-2 pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedProvider(null);
                  setError(null);
                }}
                className="flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {selectedProvider === 'google' && (
                  <>
                    <GoogleBadge />
                    <span className="text-white">Google (Gmail)</span>
                  </>
                )}
                {selectedProvider === 'facebook' && (
                  <>
                    <FacebookBadge />
                    <span className="text-[#60a5fa]">Facebook</span>
                  </>
                )}
                {selectedProvider === 'email' && (
                  <>
                    <Mail className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300">Email ID</span>
                  </>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1">
                {selectedProvider === 'google'
                  ? 'Google Gmail ID'
                  : selectedProvider === 'facebook'
                  ? 'Facebook Email or Username'
                  : 'Email ID'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="login-email"
                  type={selectedProvider === 'facebook' ? 'text' : 'email'}
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder={
                    selectedProvider === 'google'
                      ? 'yourname@gmail.com'
                      : selectedProvider === 'facebook'
                      ? 'name@facebook.com or username'
                      : 'you@prb.gg'
                  }
                  className="w-full bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-pin" className="block text-xs font-medium text-slate-300 mb-1">
                PIN / Password {needsPin ? '(required)' : '(optional)'}
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="login-pin"
                  type="password"
                  autoComplete="current-password"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    setError(null);
                  }}
                  placeholder="4+ digits to lock account"
                  className="w-full bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
                />
              </div>
            </div>

            {error && (
              <p
                className="text-xs text-rose-400 font-medium bg-rose-950/50 border border-rose-500/30 rounded-lg px-3 py-2"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              data-start="true"
              className={`w-full py-3 px-5 rounded-xl font-display font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
                selectedProvider === 'facebook'
                  ? 'bg-[#1877F2] hover:bg-[#166fe5] text-white'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <span>Enter Game</span>
              <ChevronRight className="w-5 h-5" />
            </button>
          </form>
        )}

        {/* Saved Accounts Quick Switch */}
        {savedAccounts.length > 0 && (
          <div className="mt-4 pt-3 border-t border-white/10">
            <div className="text-[11px] font-medium text-slate-400 mb-2">
              Saved Accounts on this device
            </div>
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {savedAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleQuickPick(acc.email, acc.hasPin, acc.authProvider)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {acc.authProvider === 'google' ? (
                      <GoogleBadge />
                    ) : acc.authProvider === 'facebook' ? (
                      <FacebookBadge />
                    ) : (
                      <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <div className="truncate">
                      <div className="text-xs font-semibold text-white truncate">{acc.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {acc.uid} · {acc.email}
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-[10px] font-mono-num text-slate-300 shrink-0 ml-2">
                    <div>Lv {acc.level}</div>
                    <div className="text-amber-400">{acc.hasPin ? 'PIN' : acc.rank}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="text-[10px] text-slate-500 mt-3.5 leading-snug">
          UID, Custom Name, Level, Rank, Outfits, Gun Skins & Friends save automatically under your Google or Facebook account on this device.
        </p>
      </div>
    </div>
  );
}
