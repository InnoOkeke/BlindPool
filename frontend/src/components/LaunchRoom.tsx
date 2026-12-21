'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Users,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import {
  type BlindPoolLaunchItem,
  computeProRataFill,
  makeShortAddress,
} from '@/lib/simulator';

interface LaunchRoomProps {
  launch: BlindPoolLaunchItem;
  mode: 'demo' | 'live';
  shieldedBalanceBnb: number;
  userWallet: string;
  onBack: () => void;
  onOpenVault: () => void;
  onPlaceBid: (launchId: string, amountBnb: number) => void;
  onCloseAndLaunch: (launchId: string) => void;
  onSettleAndClaim: (launchId: string, stealthAddress: string) => void;
  onClaimFailedRefund: (launchId: string) => void;
}

export function LaunchRoom({
  launch,
  mode,
  shieldedBalanceBnb,
  userWallet,
  onBack,
  onOpenVault,
  onPlaceBid,
  onCloseAndLaunch,
  onSettleAndClaim,
  onClaimFailedRefund,
}: LaunchRoomProps) {
  const [bidInput, setBidInput] = useState('0.8');
  const [stealthInput, setStealthInput] = useState(() => makeShortAddress(`stealth-${launch.id}-${userWallet}`));
  const [decryptMyBid, setDecryptMyBid] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const userBidder = launch.bidders.find((b) => b.isUser);
  const parsedBid = Number(bidInput) || 0;
  const remainingCap = Math.max(0, launch.maxBidPerWalletBnb - (userBidder?.bidBnb || 0));
  const willClamp = parsedBid > remainingCap;

  const userFill =
    userBidder && launch.revealedTotalBnb !== null
      ? computeProRataFill(userBidder.bidBnb, launch.targetRaiseBnb, launch.revealedTotalBnb)
      : null;

  const oversubMultiple =
    launch.revealedTotalBnb !== null && launch.targetRaiseBnb > 0
      ? launch.revealedTotalBnb / launch.targetRaiseBnb
      : null;

  const currentStep =
    launch.phase === 'BIDDING'
      ? 1
      : launch.phase === 'CLEARING'
        ? 2
        : launch.phase === 'LAUNCHED'
          ? userBidder?.claimed
            ? 4
            : 3
          : 4;

  function handleBidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsedBid <= 0) return;
    if (parsedBid > shieldedBalanceBnb) {
      setStatusMessage('Not enough shielded cBNB in your vault. Shield more BNB first (top right).');
      return;
    }
    const effective = Math.min(parsedBid, remainingCap);
    onPlaceBid(launch.id, parsedBid);
    setStatusMessage(
      effective < parsedBid
        ? `Encrypted bid submitted! Zama FHE anti-whale cap automatically clamped your bid to ${effective.toFixed(2)} cBNB without exposing your amount.`
        : `Encrypted bid of ${effective.toFixed(2)} cBNB locked onchain. Only you can decrypt it.`,
    );
  }

  function handleClear() {
    onCloseAndLaunch(launch.id);
    setStatusMessage(
      'Bidding closed! Zama KMS verified ONLY the aggregate total, unwrapped exact target BNB, and launched the Flap V2 Pool with burned LP.',
    );
  }

  function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    const target = stealthInput.trim() || userWallet;
    onSettleAndClaim(launch.id, target);
    setStatusMessage(
      `Done! Oversubscribed excess refunded privately in encrypted cBNB, and your ${launch.symbol} tokens were sent to stealth address ${target}.`,
    );
  }

  return (
    <div className="space-y-6">
      {/* Back + Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#10141e] text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white">{launch.name}</h1>
              <span className="font-mono-code rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-semibold text-[#f0b90b]">
                ${launch.symbol}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  launch.phase === 'BIDDING'
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : launch.phase === 'LAUNCHED'
                      ? 'bg-[#f0b90b]/15 text-[#f0b90b] ring-1 ring-[#f0b90b]/30'
                      : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                }`}
              >
                {launch.phase === 'BIDDING'
                  ? 'Blind Bidding Open'
                  : launch.phase === 'LAUNCHED'
                    ? 'Flap V2 Pool Live'
                    : launch.phase === 'FAILED'
                      ? 'Target Missed — Private Refund'
                      : 'Clearing Total'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">{launch.tagline}</p>
          </div>
        </div>

        <div className="font-mono-code rounded-xl border border-white/10 bg-[#10141e] px-3.5 py-2 text-xs text-slate-400">
          Launcher: <span className="text-white">{launch.address}</span>
        </div>
      </div>

      {/* 4-Stage Visual Stepper */}
      <div className="glass-card grid grid-cols-2 gap-2 rounded-2xl p-3 sm:grid-cols-4">
        {[
          { n: 1, label: '1. Blind Bidding' },
          { n: 2, label: '2. KMS Total Reveal' },
          { n: 3, label: '3. Flap Pool Launch' },
          { n: 4, label: '4. Stealth Claim' },
        ].map((st) => {
          const done = currentStep > st.n || (st.n === 4 && userBidder?.claimed);
          const active = currentStep === st.n && !done;
          return (
            <div
              key={st.n}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                done
                  ? 'bg-emerald-500/12 text-emerald-300'
                  : active
                    ? 'bg-[#f0b90b]/15 text-[#f0b90b] ring-1 ring-[#f0b90b]/30'
                    : 'text-slate-500'
              }`}
            >
              <CheckCircle2 className={`h-4 w-4 shrink-0 ${done ? 'text-emerald-400' : active ? 'text-[#f0b90b]' : 'text-slate-600'}`} />
              <span>{st.label}</span>
            </div>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <p>{statusMessage}</p>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: User Action Panel */}
        <div className="space-y-5 lg:col-span-7">
          {/* Key Launch Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="glass-card rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Target Raise</p>
              <p className="font-mono-code mt-1 text-lg font-bold text-white">{launch.targetRaiseBnb} BNB</p>
              <p className="text-[11px] text-slate-400">Seeds Flap V2 LP</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Max / Wallet</p>
              <p className="font-mono-code mt-1 text-lg font-bold text-[#f0b90b]">{launch.maxBidPerWalletBnb} BNB</p>
              <p className="text-[11px] text-slate-400">FHE anti-whale cap</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Blind Bidders</p>
              <p className="font-mono-code mt-1 flex items-center gap-1.5 text-lg font-bold text-white">
                <Users className="h-4 w-4 text-slate-400" />
                {launch.bidders.length}
              </p>
              <p className="text-[11px] text-slate-400">Amounts hidden</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Total Committed</p>
              {launch.phase === 'BIDDING' ? (
                <>
                  <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-emerald-400">
                    <Lock className="h-4 w-4" />
                    Hidden
                  </p>
                  <p className="text-[11px] text-slate-400">Encrypted until close</p>
                </>
              ) : (
                <>
                  <p className="font-mono-code mt-1 text-lg font-bold text-emerald-400">
                    {launch.revealedTotalBnb?.toFixed(2)} BNB
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {oversubMultiple ? `${oversubMultiple.toFixed(2)}x subscribed` : 'Verified via KMS'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* PHASE 1: BIDDING PANEL */}
          {launch.phase === 'BIDDING' && (
            <div className="glass-card glow-emerald rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-white">Place an Encrypted Blind Bid</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Your bid is encrypted in your browser before touching BNB Chain. Snipers see zero amounts.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 text-xs text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-[#f0b90b]" />
                  <span>{launch.endsInMinutes}m left</span>
                </div>
              </div>

              <form onSubmit={handleBidSubmit} className="mt-5 space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="bid-amount" className="font-medium text-slate-300">
                      Bid Amount (cBNB)
                    </label>
                    <button
                      type="button"
                      onClick={onOpenVault}
                      className="text-emerald-400 hover:underline"
                    >
                      Vault Balance: {shieldedBalanceBnb.toFixed(2)} cBNB (+ Shield more)
                    </button>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#0a0d14] px-3.5 py-2.5 focus-within:border-emerald-500/50">
                    <input
                      id="bid-amount"
                      type="number"
                      step="0.05"
                      min="0.01"
                      value={bidInput}
                      onChange={(e) => setBidInput(e.target.value)}
                      className="font-mono-code w-full bg-transparent text-lg font-semibold text-white outline-none"
                      placeholder="0.50"
                    />
                    <span className="font-mono-code rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                      cBNB
                    </span>
                  </div>
                  {willClamp && remainingCap > 0 && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Above per-wallet cap — FHE will homomorphically clamp your bid to {remainingCap.toFixed(2)} cBNB.
                    </p>
                  )}
                </div>

                {/* Plain English Fair-Launch Rules */}
                <div className="rounded-xl border border-white/8 bg-[#0b0f18] p-3.5 text-xs text-slate-300 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Token Supply Split</span>
                    <span className="font-medium text-white">50% Flap DEX Pool (LP Burned) · 50% Bidders</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">If Oversubscribed</span>
                    <span className="font-medium text-emerald-300">Fair pro-rata fill + private cBNB refund</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">If Target Missed</span>
                    <span className="font-medium text-white">100% private cBNB refund (bid stays hidden forever)</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="submit"
                    disabled={remainingCap <= 0}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-[#06130e] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Lock className="h-4 w-4" />
                    {remainingCap <= 0 ? 'Wallet Cap Reached' : 'Encrypt & Submit Blind Bid'}
                  </button>

                  {mode === 'demo' && (
                    <button
                      type="button"
                      onClick={handleClear}
                      className="flex items-center justify-center gap-2 rounded-xl border border-[#f0b90b]/40 bg-[#f0b90b]/12 px-4 py-3 text-xs font-semibold text-[#f0b90b] transition hover:bg-[#f0b90b]/20"
                    >
                      <Flame className="h-4 w-4" />
                      Fast-Forward Close & Launch Flap Pool
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* PHASE 3 & 4: LAUNCHED — STEALTH CLAIM + PRIVATE REFUND */}
          {launch.phase === 'LAUNCHED' && (
            <div className="glass-card glow-gold rounded-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">Flap V2 Pool Launched — LP Burned</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Exact {launch.targetRaiseBnb} BNB seeded the live DEX pool with 500,000 {launch.symbol}.
                    All oversubscribed funds stayed encrypted in cBNB.
                  </p>
                </div>
                <span className="flex items-center gap-1 rounded-lg bg-[#f0b90b]/15 px-2.5 py-1 text-xs font-semibold text-[#f0b90b]">
                  <Flame className="h-3.5 w-3.5" />
                  LP Burned
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-white/8 bg-[#0b0f18] p-3">
                  <p className="text-[11px] text-slate-400">Launched Token Address</p>
                  <p className="font-mono-code mt-1 text-xs font-semibold text-white">{launch.tokenAddress}</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#0b0f18] p-3">
                  <p className="text-[11px] text-slate-400">Flap V2 Liquidity Pool</p>
                  <p className="font-mono-code mt-1 text-xs font-semibold text-white">{launch.poolAddress}</p>
                </div>
              </div>

              {userBidder && userFill ? (
                userBidder.claimed ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Stealth Claim & Private Refund Completed
                    </div>
                    <p className="text-xs text-slate-300">
                      <strong className="text-white">{userBidder.tokensReceived?.toLocaleString()} {launch.symbol}</strong>{' '}
                      delivered to stealth wallet <span className="font-mono-code text-emerald-300">{userBidder.stealthWallet}</span>.
                      Your main bidding wallet holds <strong className="text-white">0 {launch.symbol}</strong>.
                    </p>
                    <p className="text-xs text-slate-300">
                      Excess <strong className="text-emerald-300">{userBidder.refundedBnb?.toFixed(4)} cBNB</strong> was refunded privately into your shielded vault.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleClaim} className="space-y-4 rounded-xl border border-white/10 bg-[#0b0f18] p-4">
                    <h3 className="text-sm font-semibold text-white">Your Private Settlement Breakdown</h3>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white/5 p-2.5">
                        <p className="text-[10px] uppercase text-slate-400">Your Bid</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-white">{userBidder.bidBnb.toFixed(2)} cBNB</p>
                      </div>
                      <div className="rounded-lg bg-emerald-500/10 p-2.5">
                        <p className="text-[10px] uppercase text-emerald-300">Private Refund</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-emerald-300">{userFill.refundBnb.toFixed(3)} cBNB</p>
                      </div>
                      <div className="rounded-lg bg-[#f0b90b]/10 p-2.5">
                        <p className="text-[10px] uppercase text-[#f0b90b]">Tokens Won</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-[#f0b90b]">{userFill.tokens.toLocaleString()}</p>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="stealth-addr" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                        <Wallet className="h-3.5 w-3.5 text-purple-400" />
                        Stealth Recipient Wallet (Paste ANY fresh address — breaks copy-trading!)
                      </label>
                      <input
                        id="stealth-addr"
                        type="text"
                        value={stealthInput}
                        onChange={(e) => setStealthInput(e.target.value)}
                        className="font-mono-code w-full rounded-xl border border-white/12 bg-[#080a0f] px-3.5 py-2.5 text-xs text-white outline-none focus:border-purple-400/60"
                      />
                    </div>

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f0b90b] px-5 py-3 text-sm font-semibold text-[#080a0f] transition hover:bg-[#f7c933]"
                    >
                      <Shield className="h-4 w-4" />
                      Claim {userFill.tokens.toLocaleString()} {launch.symbol} to Stealth Wallet + Refund {userFill.refundBnb.toFixed(3)} cBNB
                    </button>
                  </form>
                )
              ) : (
                <div className="rounded-xl border border-white/8 bg-[#0b0f18] p-4 text-xs text-slate-400">
                  You did not participate in this completed launch. Try bidding in an active BlindPool launch to experience stealth claiming!
                </div>
              )}
            </div>
          )}

          {/* FAILED LAUNCH: 100% PRIVATE REFUND */}
          {launch.phase === 'FAILED' && (
            <div className="glass-card rounded-2xl border-rose-500/25 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-white">Target Missed — 100% Private Refund Active</h2>
              <p className="text-xs leading-relaxed text-slate-300">
                Total committed ({launch.revealedTotalBnb?.toFixed(2)} BNB) was below the {launch.targetRaiseBnb} BNB
                launch target. No tokens were created and <strong className="text-emerald-300">no individual bid was ever decrypted</strong>.
              </p>
              {userBidder && !userBidder.claimed && (
                <button
                  type="button"
                  onClick={() => {
                    onClaimFailedRefund(launch.id);
                    setStatusMessage('100% of your encrypted cBNB was returned privately without ever exposing your bid amount.');
                  }}
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-[#06130e] transition hover:bg-emerald-400"
                >
                  Reclaim Encrypted {userBidder.bidBnb.toFixed(2)} cBNB Privately
                </button>
              )}
              {userBidder?.claimed && (
                <p className="text-xs font-medium text-emerald-300">✓ Encrypted cBNB refund already credited to your vault.</p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live "What BscScan Sees vs. What Stays Private" Proof Panel */}
        <div className="space-y-4 lg:col-span-5">
          <div className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Live Privacy Inspector</h3>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                Zama FHEVM
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Here is the exact difference between what a <strong className="text-white">sniper bot / BscScan</strong>{' '}
              sees onchain right now versus what <strong className="text-emerald-300">only you</strong> can decrypt.
            </p>

            {/* What BscScan / Snipers See */}
            <div className="rounded-xl border border-white/8 bg-[#090c13] p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Eye className="h-3.5 w-3.5 text-amber-400" />
                Public Onchain State (BscScan / Bots)
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Encrypted Total Handle</span>
                  <span className="font-mono-code truncate text-[11px] text-slate-300">
                    {launch.encryptedTotalHandle.slice(0, 18)}...
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Revealed Aggregate</span>
                  <span className="font-mono-code text-[11px] text-white">
                    {launch.phase === 'BIDDING' ? '0 (Locked until close)' : `${launch.revealedTotalBnb?.toFixed(2)} BNB`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Individual Bid Sizes</span>
                  <span className="font-mono-code text-[11px] text-emerald-400">Encrypted (euint64)</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Excess Refund Amounts</span>
                  <span className="font-mono-code text-[11px] text-emerald-400">Private cBNB transfer</span>
                </div>
              </div>
            </div>

            {/* Individual Bidder Feed (showing ciphertexts!) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Onchain Bid Feed ({launch.bidders.length})
                </span>
                {userBidder && (
                  <button
                    type="button"
                    onClick={() => setDecryptMyBid((v) => !v)}
                    className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:underline"
                  >
                    {decryptMyBid ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {decryptMyBid ? 'Hide My Bid' : 'Decrypt My Bid'}
                  </button>
                )}
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {launch.bidders.map((b) => (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                      b.isUser
                        ? 'border-emerald-500/30 bg-emerald-500/8'
                        : 'border-white/6 bg-[#0b0f18]'
                    }`}
                  >
                    <div>
                      <p className="font-medium text-white">
                        {b.isUser ? 'You' : b.label}
                        {b.claimed && b.stealthWallet && (
                          <span className="ml-1.5 rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-300">
                            Stealth Claimed
                          </span>
                        )}
                      </p>
                      <p className="font-mono-code text-[11px] text-slate-500">{b.wallet}</p>
                    </div>
                    <div className="text-right">
                      {b.isUser && decryptMyBid ? (
                        <span className="font-mono-code font-semibold text-emerald-300">
                          {b.bidBnb.toFixed(2)} cBNB
                        </span>
                      ) : (
                        <span className="font-mono-code flex items-center gap-1 text-[11px] text-slate-400">
                          <Lock className="h-3 w-3 text-emerald-400" />
                          {b.ciphertextHandle.slice(0, 12)}…
                        </span>
                      )}
                      <p className="text-[10px] text-slate-500">
                        {b.isUser && decryptMyBid ? 'Decrypted via userDecrypt' : 'Ciphertext only'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Honest Threat Model Summary */}
          <div className="glass-card rounded-2xl p-4 text-xs text-slate-400 space-y-1.5">
            <p className="font-semibold text-white">What Stays Private & Who Can Verify</p>
            <p>
              • <strong className="text-slate-200">Private during launch:</strong> Every bid amount, whale caps, and total pool demand.
            </p>
            <p>
              • <strong className="text-slate-200">Public after close:</strong> Only aggregate total demand (verified by Zama KMS signatures) so anyone can audit fair pro-rata math.
            </p>
            <p>
              • <strong className="text-slate-200">Anti-copy-trade:</strong> Winners claim public tokens to a fresh stealth wallet; refunds stay encrypted in cBNB.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
