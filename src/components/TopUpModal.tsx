import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  ExternalLink,
  Gem,
  History,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { buildUpiDeepLink, validateUtrNumber } from '../game/rules';
import { loadUsedUtrs } from '../game/storage';
import {
  PlayerProfile,
  TOP_UP_PACKS,
  TopUpPack,
  TopUpReceipt,
  UPI_PAYMENT_ID,
} from '../game/types';

interface TopUpModalProps {
  profile: PlayerProfile;
  onClaimTopUp: (pack: TopUpPack, utr: string) => TopUpReceipt;
  onToggleNeonHat: () => void;
  onClose: () => void;
}

function triggerUpiDeepLink(upiUrl: string): void {
  try {
    const a = document.createElement('a');
    a.href = upiUrl;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // Ignore on desktop browsers that do not register upi:// protocol handlers
  }
}

function formatReceiptDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const COIN_PARTICLES = Array.from({ length: 26 }, (_, i) => ({
  id: i,
  leftPct: 4 + ((i * 19 + 7) % 92),
  delaySec: (i % 9) * 0.07,
  durSec: 1.5 + (i % 5) * 0.18,
  driftPx: ((i % 7) - 3) * 28,
}));

export function TopUpModal({
  profile,
  onClaimTopUp,
  onToggleNeonHat,
  onClose,
}: TopUpModalProps) {
  const [tab, setTab] = useState<'store' | 'history'>('store');
  const [selectedPack, setSelectedPack] = useState<TopUpPack | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [utrInput, setUtrInput] = useState('');
  const [utrError, setUtrError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [claimedReceipt, setClaimedReceipt] = useState<TopUpReceipt | null>(null);
  const [showCoinShower, setShowCoinShower] = useState(false);

  const history = profile.topUpHistory ?? [];
  const upiUrl = useMemo(
    () => (selectedPack ? buildUpiDeepLink(selectedPack) : ''),
    [selectedPack],
  );

  useEffect(() => {
    if (!upiUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(upiUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0b0f16', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [upiUrl]);

  const handleSelectPack = (pack: TopUpPack) => {
    setSelectedPack(pack);
    setUtrInput('');
    setUtrError(null);
    setClaimedReceipt(null);
    setTab('store');
    // Immediately launch installed UPI app (GPay / PhonePe / Paytm / FamPay)
    triggerUpiDeepLink(buildUpiDeepLink(pack));
  };

  const handleCopyUpi = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(UPI_PAYMENT_ID).catch(() => {});
    }
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 1500);
  };

  const handleVerifyAndClaim = () => {
    if (!selectedPack) return;
    const storedUtrs = loadUsedUtrs();
    const profileUtrs = history.map((h) => h.utr);
    const allUsed = Array.from(new Set([...storedUtrs, ...profileUtrs]));
    const check = validateUtrNumber(utrInput, allUsed);
    if (!check.ok) {
      setUtrError(check.error ?? 'Invalid UTR number.');
      return;
    }
    setUtrError(null);
    const receipt = onClaimTopUp(selectedPack, check.utr);
    setClaimedReceipt(receipt);
    setShowCoinShower(true);
    window.setTimeout(() => setShowCoinShower(false), 2600);
  };

  const handleBackToPacks = () => {
    setSelectedPack(null);
    setUtrInput('');
    setUtrError(null);
    setClaimedReceipt(null);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="PRB Diamond & Coin Top-Up Store"
      data-testid="topup-modal"
    >
      {/* Celebratory Coin Shower Overlay */}
      {showCoinShower && (
        <div
          className="fixed inset-0 z-[70] pointer-events-none overflow-hidden"
          aria-hidden="true"
          data-testid="coin-shower"
        >
          {COIN_PARTICLES.map((p) => (
            <div
              key={p.id}
              className="prb-coin-particle fixed top-0 w-7 h-7 rounded-full bg-amber-400 border-2 border-yellow-200 flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.9)]"
              style={
                {
                  left: `${p.leftPct}%`,
                  '--coin-delay': `${p.delaySec}s`,
                  '--coin-dur': `${p.durSec}s`,
                  '--coin-drift': `${p.driftPx}px`,
                } as React.CSSProperties
              }
            >
              <Coins className="w-4 h-4 text-amber-950" />
            </div>
          ))}
        </div>
      )}

      <div className="relative w-full max-w-3xl bg-[#0c121c] border-2 border-amber-400/50 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden max-h-[94vh] flex flex-col">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-[#101826] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center shrink-0">
              <Gem className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-sm sm:text-lg text-white leading-tight truncate">
                PRB Diamond &amp; Coin Top-Up
              </h2>
              <p className="text-[11px] text-amber-300/90 font-mono-num flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5" />
                <span>Balance: {profile.coins.toLocaleString('en-IN')} Coins</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Top-Up Store"
            data-testid="topup-close-btn"
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Store / Purchase History Tabs */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 bg-[#0e1522] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('store')}
              data-testid="topup-tab-store"
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
                tab === 'store'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Gem className="w-3.5 h-3.5" />
              <span>Coin Packs</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              data-testid="topup-tab-history"
              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold tracking-wide transition-colors cursor-pointer flex items-center gap-1.5 ${
                tab === 'history'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Purchase History</span>
              {history.length > 0 && (
                <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-black/25">
                  {history.length}
                </span>
              )}
            </button>
          </div>

          {profile.neonHatUnlocked && (
            <button
              type="button"
              onClick={onToggleNeonHat}
              data-testid="toggle-neon-hat-btn"
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
                profile.neonHatEquipped
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>{profile.neonHatEquipped ? 'Neon Hat ON' : 'Equip Neon Hat'}</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {tab === 'history' ? (
            <div className="space-y-2.5" data-testid="topup-history-list">
              {history.length === 0 ? (
                <div className="text-center py-10 px-4 bg-[#111927] border border-white/10 rounded-xl">
                  <History className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-300">No purchases yet</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Verified UPI receipts will be saved here permanently.
                  </p>
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 bg-[#111927] border border-emerald-500/25 rounded-xl px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-sm text-white">
                          {item.packTitle}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          Delivered
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-400 mt-1">
                        UTR: <span className="text-slate-200">{item.utr}</span> ·{' '}
                        {formatReceiptDate(item.timestamp)}
                      </div>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <div className="text-sm font-bold text-amber-400">
                        +{item.coins.toLocaleString('en-IN')} Coins
                      </div>
                      <div className="text-xs text-slate-300">₹{item.amountInr}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : claimedReceipt ? (
            /* Success Confirmation Receipt */
            <div
              className="bg-[#101a28] border border-emerald-400/50 rounded-2xl p-5 text-center space-y-4"
              data-testid="topup-success-panel"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-xl text-white">
                  +{claimedReceipt.coins.toLocaleString('en-IN')} Coins Added!
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Receipt <span className="font-mono-num text-emerald-300">{claimedReceipt.id}</span> · UTR{' '}
                  <span className="font-mono-num text-white">{claimedReceipt.utr}</span>
                </p>
              </div>
              {claimedReceipt.bonusItem && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/45 text-fuchsia-200 text-xs font-bold">
                  <Sparkles className="w-4 h-4 text-cyan-300" />
                  <span>Bonus Unlocked &amp; Equipped: {claimedReceipt.bonusItem}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white cursor-pointer"
                >
                  View Purchase History
                </button>
                <button
                  type="button"
                  onClick={handleBackToPacks}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : selectedPack ? (
            /* Direct UPI Payment + QR Backup + 12-Digit UTR Verification Step */
            <div className="space-y-4" data-testid="topup-verify-step">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleBackToPacks}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Packs</span>
                </button>
                <span className="font-mono-num text-xs font-bold text-amber-300">
                  {selectedPack.title} · ₹{selectedPack.amountInr}
                </span>
              </div>

              <div className="grid sm:grid-cols-[232px_1fr] gap-5 bg-[#101826] border border-white/10 rounded-2xl p-4 sm:p-5">
                {/* Scannable Backup UPI QR Code */}
                <div className="flex flex-col items-center justify-center gap-2.5 bg-white rounded-xl p-3.5">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR code for ${selectedPack.amountInr} rupees`}
                      className="w-44 h-44 sm:w-48 sm:h-48 object-contain"
                      data-testid="topup-qr-image"
                    />
                  ) : (
                    <div className="w-44 h-44 sm:w-48 sm:h-48 bg-slate-200 flex items-center justify-center text-xs text-slate-600">
                      Generating QR...
                    </div>
                  )}
                  <span className="text-[10px] font-bold text-slate-900 tracking-wide">
                    Scan with any UPI App
                  </span>
                </div>

                {/* Payee Details & UTR Verification */}
                <div className="flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="text-xs text-slate-300">
                      Pay exactly <strong className="text-amber-300 font-mono-num">₹{selectedPack.amountInr}</strong> via GPay, PhonePe, Paytm, or FamPay to:
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-[#0a1019] border border-amber-400/35 rounded-xl px-3 py-2">
                      <span
                        className="font-mono-num text-sm font-bold text-white truncate"
                        data-testid="topup-upi-id"
                      >
                        {UPI_PAYMENT_ID}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-amber-300 cursor-pointer shrink-0"
                      >
                        {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <a
                      href={upiUrl}
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open UPI App Again (₹{selectedPack.amountInr})</span>
                    </a>
                  </div>

                  {/* 12-Digit UTR Input */}
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <label
                      htmlFor="prb-utr-input"
                      className="block text-[11px] font-semibold text-slate-200"
                    >
                      Enter 12-digit UPI Reference / UTR Number after paying:
                    </label>
                    <input
                      id="prb-utr-input"
                      data-testid="topup-utr-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={utrInput}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 12);
                        setUtrInput(digitsOnly);
                        if (utrError) setUtrError(null);
                      }}
                      placeholder="e.g. 436512890123"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090e16] border border-white/20 focus:border-amber-400 focus:outline-none font-mono-num text-sm text-white tracking-widest"
                    />
                    {utrError && (
                      <p
                        className="text-[11px] font-semibold text-rose-400"
                        data-testid="topup-utr-error"
                      >
                        {utrError}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleVerifyAndClaim}
                      data-testid="topup-verify-btn"
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display font-extrabold text-sm tracking-wide cursor-pointer shadow-[0_8px_24px_rgba(245,158,11,0.35)]"
                    >
                      Verify &amp; Claim Coins
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-[#0e1522] border border-white/10 rounded-xl px-3 py-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Each 12-digit UTR number can only be redeemed once on this device. Checks run locally without a bank webhook; verify payments in your UPI app.
                </span>
              </div>
            </div>
          ) : (
            /* Main Two-Pack Store View */
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                {TOP_UP_PACKS.map((pack) => {
                  const isBest = pack.badge === 'Best Value';
                  return (
                    <div
                      key={pack.id}
                      data-testid={`topup-pack-${pack.id}`}
                      className={`relative flex flex-col justify-between rounded-2xl p-5 sm:p-6 border-2 transition-colors ${
                        isBest
                          ? 'bg-gradient-to-b from-[#1a1730] to-[#0f1624] border-cyan-400/65 shadow-[0_0_28px_rgba(34,211,238,0.2)]'
                          : 'bg-gradient-to-b from-[#1b1710] to-[#0f1624] border-amber-400/60 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-4">
                        <div
                          className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
                            isBest
                              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                              : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                          }`}
                        >
                          {isBest ? <Crown className="w-7 h-7" /> : <Coins className="w-7 h-7" />}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-display font-extrabold uppercase tracking-wider ${
                            isBest
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {pack.badge}
                        </span>
                      </div>

                      <div className="mb-5">
                        <div className="font-display font-extrabold text-xl sm:text-2xl text-white leading-snug">
                          {pack.title}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
                          {isBest
                            ? 'Double coin stack plus exclusive glowing 3D Neon Hat for Lobby & Match.'
                            : 'Instant coins for Vault outfits, mythic gun skins & upgrades.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectPack(pack)}
                        data-testid={`topup-buy-${pack.amountInr}`}
                        className={`w-full py-3.5 rounded-xl font-display font-extrabold text-base tracking-wide cursor-pointer transition-transform active:scale-[0.98] shadow-lg ${
                          isBest
                            ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        Buy for ₹{pack.amountInr}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#101826] border border-white/10 rounded-xl px-3.5 py-2.5 text-[11px] text-slate-300">
                <span>
                  Direct UPI Payee: <strong className="font-mono-num text-amber-300">{UPI_PAYMENT_ID}</strong>
                </span>
                <span className="text-slate-400">GPay · PhonePe · Paytm · FamPay · QR Backup</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
