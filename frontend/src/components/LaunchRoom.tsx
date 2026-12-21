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
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { BSC_TESTNET } from '@/lib/contracts';
import {
  type BlindPoolLaunchItem,
  computeProRataFill,
  makeShortAddress,
} from '@/lib/simulator';
import { shortenAddress } from '@/lib/wallet';

interface LaunchRoomProps {
  launch: BlindPoolLaunchItem;
  mode: 'demo' | 'live';
  shieldedBalanceBnb: number;
  userWallet: string;
  actionPending?: boolean;
  actionStatus?: string | null;
  lastTxHash?: string | null;
  decryptedUserBidBnb?: number | null;
  onBack: () => void;
  onOpenVault: () => void;
  onPlaceBid: (launchId: string, amountBnb: number) => Promise<void> | void;
  onDecryptMyBid: (launchId: string) => Promise<void> | void;
  onCloseBidding: (launchId: string) => Promise<void> | void;
  onFinalizeTotal: (launchId: string) => Promise<void> | void;
  onExecuteFlapLaunch: (launchId: string) => Promise<void> | void;
  onPrepareSettlement: (launchId: string) => Promise<void> | void;
  onClaimTokens: (launchId: string, stealthAddress: string) => Promise<void> | void;
  onClaimFailedRefund: (launchId: string) => Promise<void> | void;
}

export function LaunchRoom({
  launch,
  mode,
  shieldedBalanceBnb,
  userWallet,
  actionPending = false,
  actionStatus = null,
  lastTxHash = null,
  decryptedUserBidBnb = null,
  onBack,
  onOpenVault,
  onPlaceBid,
  onDecryptMyBid,
  onCloseBidding,
  onFinalizeTotal,
  onExecuteFlapLaunch,
  onPrepareSettlement,
  onClaimTokens,
  onClaimFailedRefund,
}: LaunchRoomProps) {
  const [bidInput, setBidInput] = useState(launch.isLiveOnchain ? '0.001' : '0.8');
  const [stealthInput, setStealthInput] = useState(() =>
    launch.isLiveOnchain ? '' : makeShortAddress(`stealth-${launch.id}-${userWallet}`),
  );
  const [decryptMyBidToggle, setDecryptMyBidToggle] = useState(true);
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const userBidder = launch.bidders.find((b) => b.isUser);
  const parsedBid = Number(bidInput) || 0;
  const remainingCap = launch.isLiveOnchain
    ? launch.maxBidPerWalletBnb
    : Math.max(0, launch.maxBidPerWalletBnb - (userBidder?.bidBnb || 0));
  const willClamp = parsedBid > remainingCap;

  const isDeadlineReached = launch.isLiveOnchain
    ? Boolean(launch.saleDeadlineSec && Date.now() / 1000 >= launch.saleDeadlineSec)
    : false;

  const onchainState = launch.isLiveOnchain ? (launch.onchainState ?? 0) : null;

  const userFill =
    !launch.isLiveOnchain && userBidder && launch.revealedTotalBnb !== null
      ? computeProRataFill(userBidder.bidBnb, launch.targetRaiseBnb, launch.revealedTotalBnb)
      : null;

  const oversubMultiple =
    launch.revealedTotalBnb !== null && launch.targetRaiseBnb > 0
      ? launch.revealedTotalBnb / launch.targetRaiseBnb
      : null;

  const currentStep = launch.isLiveOnchain
    ? onchainState === 0
      ? 1
      : onchainState === 1
        ? 2
        : onchainState === 2
          ? 3
          : 4
    : launch.phase === 'BIDDING'
      ? 1
      : launch.phase === 'CLEARING'
        ? 2
        : launch.phase === 'LAUNCHED'
          ? userBidder?.claimed
            ? 4
            : 3
          : 4;

  async function handleBidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsedBid <= 0 || actionPending) return;
    if (!launch.isLiveOnchain && parsedBid > shieldedBalanceBnb) {
      setLocalMsg('Not enough shielded cBNB in your vault. Shield more BNB first (top right).');
      return;
    }
    setLocalMsg(null);
    const effective = Math.min(parsedBid, remainingCap);
    await onPlaceBid(launch.id, parsedBid);
    if (!launch.isLiveOnchain) {
      setLocalMsg(
        effective < parsedBid
          ? `Encrypted bid submitted. Zama FHE anti-whale cap clamped your bid to ${effective.toFixed(2)} cBNB.`
          : `Encrypted bid of ${effective.toFixed(2)} cBNB locked onchain. Only you can decrypt it.`,
      );
    }
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (actionPending) return;
    const recipient = stealthInput.trim() || userWallet;
    if (launch.isLiveOnchain && !/^0x[0-9a-fA-F]{40}$/.test(recipient)) {
      setLocalMsg('Enter a valid 0x... EVM stealth wallet address to receive your launched tokens.');
      return;
    }
    setLocalMsg(null);
    await onClaimTokens(launch.id, recipient);
  }

  return (
    <div className="space-y-6">
      {/* Back + Title Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#dcd9e8] pb-5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-[#dcd9e8] bg-white text-[#14112b] transition hover:border-[#4c22b8] hover:text-[#4c22b8]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#14112b]">{launch.name}</h1>
              <span className="font-mono-code rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] px-2 py-0.5 text-xs font-semibold text-[#4c22b8]">
                ${launch.symbol}
              </span>
              {launch.phase === 'BIDDING' && (
                <span className="stamp-badge-ok px-2 py-0.5 text-[10px]">
                  {isDeadlineReached ? 'Window Ended · Ready to Close' : 'Blind Bidding Open'}
                </span>
              )}
              {launch.phase === 'CLEARING' && (
                <span className="rounded-[4px] border border-[#4c22b8] bg-[#ece8fb] px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase text-[#4c22b8]">
                  {onchainState === 1 ? 'Step 2: KMS Total Reveal' : 'Step 3: Launching Flap Pool'}
                </span>
              )}
              {launch.phase === 'LAUNCHED' && (
                <span className="stamp-badge px-2 py-0.5 text-[10px]">Flap Pool Live · LP Burned</span>
              )}
              {launch.phase === 'FAILED' && (
                <span className="rounded-[4px] border border-[#c8102e] bg-[#fbe5e8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#c8102e]">
                  Target Missed · Refund
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#57546e]">{launch.tagline}</p>
          </div>
        </div>

        <div className="font-mono-code rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-xs text-[#57546e]">
          Launcher:{' '}
          {launch.isLiveOnchain ? (
            <a
              href={`${BSC_TESTNET.explorerUrl}/address/${launch.address}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#4c22b8] hover:underline"
            >
              {shortenAddress(launch.address)} <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="font-semibold text-[#14112b]">{launch.address}</span>
          )}
        </div>
      </div>

      {/* 4-Stage Stepper */}
      <div className="paper-card grid grid-cols-2 gap-2 p-2.5 sm:grid-cols-4">
        {[
          { n: 1, label: '1. Blind Bidding' },
          { n: 2, label: '2. KMS Total Reveal' },
          { n: 3, label: '3. Flap Pool Launch' },
          { n: 4, label: '4. Stealth Claim' },
        ].map((st) => {
          const done = currentStep > st.n || (st.n === 4 && (userBidder?.claimed || launch.userTokensClaimed));
          const active = currentStep === st.n && !done;
          return (
            <div
              key={st.n}
              className={`flex items-center gap-2 rounded-[4px] px-3 py-2 text-xs font-semibold ${
                done
                  ? 'bg-[#e6f4ee] text-[#0b6b4a]'
                  : active
                    ? 'border border-[#4c22b8]/30 bg-[#ece8fb] text-[#4c22b8]'
                    : 'bg-[#f4f3f9] text-[#57546e]'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  done ? 'text-[#0b6b4a]' : active ? 'text-[#4c22b8]' : 'text-[#a9a5c2]'
                }`}
              />
              <span>{st.label}</span>
            </div>
          );
        })}
      </div>

      {/* Status Banner */}
      {(actionStatus || localMsg) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#0b6b4a] bg-[#e6f4ee] p-3.5 text-sm text-[#0b6b4a]">
          <div className="flex items-start gap-2.5">
            {actionPending ? (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <p className="font-medium">{actionStatus || localMsg}</p>
          </div>
          {lastTxHash && (
            <a
              href={`${BSC_TESTNET.explorerUrl}/tx/${lastTxHash}`}
              target="_blank"
              rel="noreferrer"
              className="font-mono-code inline-flex items-center gap-1 text-xs font-bold text-[#4c22b8] underline"
            >
              View on BscScan <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-5 lg:col-span-7">
          {/* Metrics Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="paper-card p-3.5">
              <p className="font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#57546e]">
                Target LP
              </p>
              <p className="font-mono-code mt-1 text-lg font-bold text-[#14112b]">{launch.targetRaiseBnb} BNB</p>
              <p className="text-[11px] text-[#57546e]">To Flap V2 Pool</p>
            </div>
            <div className="paper-card p-3.5">
              <p className="font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#57546e]">
                Max / Wallet
              </p>
              <p className="font-mono-code mt-1 text-lg font-bold text-[#4c22b8]">{launch.maxBidPerWalletBnb} BNB</p>
              <p className="text-[11px] text-[#57546e]">FHE cap</p>
            </div>
            <div className="paper-card p-3.5">
              <p className="font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#57546e]">
                Bidders
              </p>
              <p className="font-mono-code mt-1 flex items-center gap-1.5 text-lg font-bold text-[#14112b]">
                <Users className="h-4 w-4 text-[#57546e]" />
                {launch.bidders.length}
              </p>
              <p className="text-[11px] text-[#57546e]">Bids sealed</p>
            </div>
            <div className="paper-card p-3.5">
              <p className="font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#57546e]">
                Committed
              </p>
              {launch.revealedTotalBnb === null ? (
                <>
                  <p className="mt-1 flex items-center gap-1 text-lg font-bold text-[#0b6b4a]">
                    <Lock className="h-4 w-4" />
                    Sealed
                  </p>
                  <p className="text-[11px] text-[#57546e]">Hidden until close</p>
                </>
              ) : (
                <>
                  <p className="font-mono-code mt-1 text-lg font-bold text-[#0b6b4a]">
                    {launch.revealedTotalBnb.toFixed(4)} BNB
                  </p>
                  <p className="text-[11px] text-[#57546e]">
                    {oversubMultiple ? `${oversubMultiple.toFixed(2)}x subscribed` : 'KMS verified'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* PHASE 1: BIDDING */}
          {launch.phase === 'BIDDING' && (
            <div className="paper-card-strong p-6">
              <div className="flex items-start justify-between gap-2 border-b border-[#efeef6] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#14112b]">
                    {isDeadlineReached ? 'Bidding Window Ended — Ready to Clear' : 'Place an Encrypted Blind Bid'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#57546e]">
                    {isDeadlineReached
                      ? 'Anyone can now close the window to trigger Zama KMS verification of the aggregate total.'
                      : 'Encrypted with Zama FHE before hitting BNB Chain. Snipers and whales see zero amounts.'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] px-2.5 py-1 font-mono-code text-xs font-semibold text-[#14112b]">
                  <Clock className="h-3.5 w-3.5 text-[#4c22b8]" />
                  <span>{isDeadlineReached ? 'Ended' : `${launch.endsInMinutes}m left`}</span>
                </div>
              </div>

              {isDeadlineReached && launch.isLiveOnchain ? (
                <div className="mt-5 space-y-4">
                  <p className="text-xs leading-relaxed text-[#57546e]">
                    Calling <span className="font-mono-code font-semibold text-[#14112b]">closeBidding()</span> marks{' '}
                    <strong>only the aggregate pool total</strong> publicly decryptable on Zama KMS. Individual bids
                    remain encrypted.
                  </p>
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => void onCloseBidding(launch.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92] disabled:opacity-50"
                  >
                    {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
                    {actionPending ? 'Closing on BSC Testnet...' : 'Step 1: Close Bidding & Request KMS Reveal'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleBidSubmit} className="mt-5 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label htmlFor="bid-amount" className="font-semibold text-[#14112b]">
                        Bid Amount (cBNB)
                      </label>
                      <button
                        type="button"
                        onClick={onOpenVault}
                        className="font-semibold text-[#4c22b8] hover:underline"
                      >
                        {launch.isLiveOnchain
                          ? 'Open Shielded Vault (Shield tBNB → cBNB first)'
                          : `Vault: ${shieldedBalanceBnb.toFixed(2)} cBNB (+ Shield more)`}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 rounded-[4px] border border-[#14112b] bg-white px-3.5 py-2.5 focus-within:border-[#4c22b8]">
                      <input
                        id="bid-amount"
                        type="number"
                        step={launch.isLiveOnchain ? '0.0005' : '0.05'}
                        min="0.0001"
                        value={bidInput}
                        onChange={(e) => setBidInput(e.target.value)}
                        className="font-mono-code w-full bg-transparent text-lg font-bold text-[#14112b] outline-none"
                        placeholder={launch.isLiveOnchain ? '0.001' : '0.50'}
                      />
                      <span className="font-mono-code rounded-[4px] bg-[#ece8fb] px-2.5 py-1 text-xs font-bold text-[#4c22b8]">
                        cBNB
                      </span>
                    </div>
                    {willClamp && remainingCap > 0 && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#9a6110]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Above per-wallet cap — FHE will homomorphically clamp your bid to {remainingCap} cBNB.
                      </p>
                    )}
                  </div>

                  {/* Settlement Rules Table */}
                  <div className="space-y-2 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#57546e]">Liquidity Destination</span>
                      <a
                        href={`${BSC_TESTNET.explorerUrl}/address/${BSC_TESTNET.flapPortal}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono-code flex items-center gap-1 font-semibold text-[#4c22b8] hover:underline"
                      >
                        Flap Pool Launch ({shortenAddress(BSC_TESTNET.flapPortal)}) <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#57546e]">Token Supply Split</span>
                      <span className="font-semibold text-[#14112b]">50% Flap V2 Pool (LP Burned) · 50% Bidders</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#57546e]">If Oversubscribed</span>
                      <span className="font-semibold text-[#0b6b4a]">Fair pro-rata fill + private cBNB refund</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#57546e]">If Target Missed</span>
                      <span className="font-semibold text-[#14112b]">100% private cBNB refund (bid stays hidden)</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="submit"
                      disabled={remainingCap <= 0 || actionPending}
                      className="flex flex-1 items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                      {actionPending
                        ? 'Encrypting & Submitting...'
                        : remainingCap <= 0
                          ? 'Wallet Cap Reached'
                          : launch.isLiveOnchain
                            ? 'Encrypt via Zama FHE & Submit Live Bid'
                            : 'Encrypt & Submit Blind Bid'}
                    </button>

                    {mode === 'demo' && (
                      <button
                        type="button"
                        onClick={() => void onCloseBidding(launch.id)}
                        className="flex items-center justify-center gap-2 rounded-[4px] border border-[#14112b] bg-white px-4 py-3 text-xs font-semibold text-[#14112b] transition hover:bg-[#f4f3f9]"
                      >
                        <Flame className="h-4 w-4 text-[#c8102e]" />
                        Close Window &amp; Launch Flap Pool
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* PHASE 2 & 3 (LIVE ONCHAIN CLEARING / UNSHIELDING) */}
          {launch.phase === 'CLEARING' && launch.isLiveOnchain && (
            <div className="paper-card-strong p-6 space-y-4">
              {onchainState === 1 ? (
                <>
                  <h2 className="text-lg font-bold text-[#14112b]">Step 2: Verify Aggregate Total with Zama KMS</h2>
                  <p className="text-xs leading-relaxed text-[#57546e]">
                    Bidding is closed and the encrypted pool total handle has been marked publicly decryptable. Click
                    below to fetch the cryptographic decryption proof from Zama&apos;s BSC Testnet KMS and call{' '}
                    <span className="font-mono-code font-semibold text-[#14112b]">finalizeTotalAndPrepareLaunch()</span>.
                  </p>
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => void onFinalizeTotal(launch.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92] disabled:opacity-50"
                  >
                    {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                    {actionPending ? 'Verifying with Zama KMS...' : 'Fetch KMS Proof & Finalize Clearing Total'}
                  </button>
                </>
              ) : (
                <>
                  <h2 className="text-lg font-bold text-[#14112b]">
                    Step 3: Unshield Exact Target &amp; Launch Flap V2 Pool
                  </h2>
                  <p className="text-xs leading-relaxed text-[#57546e]">
                    Target raise reached ({launch.revealedTotalBnb?.toFixed(4)} BNB committed vs{' '}
                    {launch.targetRaiseBnb} BNB target). Click below to fetch the Zama KMS unshield proof for exact{' '}
                    {launch.targetRaiseBnb} BNB and atomically execute{' '}
                    <span className="font-mono-code font-semibold text-[#14112b]">IPortal.launchTaxTokenV2()</span> on
                    Flap Direct Launch Portal.
                  </p>
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => void onExecuteFlapLaunch(launch.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#0b6b4a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#08543a] disabled:opacity-50"
                  >
                    {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
                    {actionPending ? 'Launching Flap V2 Pool...' : 'Execute Live Flap Pool Launch (Burns LP)'}
                  </button>
                </>
              )}
            </div>
          )}

          {/* PHASE 4: LAUNCHED */}
          {launch.phase === 'LAUNCHED' && (
            <div className="paper-card-strong p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#efeef6] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#14112b]">Launched on Flap V2 Pool</h2>
                  <p className="mt-1 text-xs text-[#57546e]">
                    Exact {launch.targetRaiseBnb} BNB seeded the Flap V2 DEX pool with 500,000 {launch.symbol} via{' '}
                    <span className="font-mono-code">launchTaxTokenV2</span>. LP is permanently burned.
                  </p>
                </div>
                <span className="stamp-badge -rotate-2 px-2.5 py-1 text-[11px]">LP BURNED</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57546e]">Launched Token</p>
                  {launch.isLiveOnchain && launch.tokenAddress ? (
                    <a
                      href={`${BSC_TESTNET.explorerUrl}/address/${launch.tokenAddress}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-code mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#4c22b8] underline"
                    >
                      {shortenAddress(launch.tokenAddress)} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p className="font-mono-code mt-1 text-xs font-bold text-[#14112b]">{launch.tokenAddress}</p>
                  )}
                </div>
                <div className="rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57546e]">Flap V2 Pool</p>
                  {launch.isLiveOnchain && launch.poolAddress ? (
                    <a
                      href={`${BSC_TESTNET.explorerUrl}/address/${launch.poolAddress}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-code mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#4c22b8] underline"
                    >
                      {shortenAddress(launch.poolAddress)} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p className="font-mono-code mt-1 text-xs font-bold text-[#14112b]">{launch.poolAddress}</p>
                  )}
                </div>
              </div>

              {/* LIVE ONCHAIN SETTLEMENT & STEALTH CLAIM */}
              {launch.isLiveOnchain ? (
                userBidder ? (
                  launch.userTokensClaimed ? (
                    <div className="rounded-[4px] border border-[#0b6b4a] bg-[#e6f4ee] p-4 text-xs font-semibold text-[#0b6b4a]">
                      Stealth claim completed! Your {launch.symbol} tokens were delivered to your chosen stealth wallet
                      and any excess cBNB was refunded privately.
                    </div>
                  ) : !launch.userSettlementPrepared ? (
                    <div className="space-y-3 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-4">
                      <h3 className="text-sm font-bold text-[#14112b]">
                        Step 1: Compute Fair Fill &amp; Refund Excess Privately
                      </h3>
                      <p className="text-xs text-[#57546e]">
                        Runs homomorphic pro-rata math onchain in <span className="font-mono-code">euint128</span>,
                        immediately refunds any oversubscribed excess in encrypted cBNB, and prepares your filled share
                        for stealth claiming.
                      </p>
                      <button
                        type="button"
                        disabled={actionPending}
                        onClick={() => void onPrepareSettlement(launch.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#0b6b4a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#08543a] disabled:opacity-50"
                      >
                        {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                        {actionPending ? 'Preparing Settlement...' : 'Prepare Settlement & Private cBNB Refund'}
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleClaimSubmit}
                      className="space-y-4 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-4"
                    >
                      <h3 className="text-sm font-bold text-[#14112b]">
                        Step 2: Claim {launch.symbol} to Any Fresh Stealth Wallet
                      </h3>
                      <div>
                        <label
                          htmlFor="stealth-addr"
                          className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#14112b]"
                        >
                          <Wallet className="h-3.5 w-3.5 text-[#4c22b8]" />
                          Stealth Recipient Wallet (0x... address)
                        </label>
                        <input
                          id="stealth-addr"
                          type="text"
                          required
                          placeholder="0x... (paste any fresh wallet to break copy-trading)"
                          value={stealthInput}
                          onChange={(e) => setStealthInput(e.target.value)}
                          className="font-mono-code w-full rounded-[4px] border border-[#14112b] bg-white px-3.5 py-2.5 text-xs text-[#14112b] outline-none focus:border-[#4c22b8]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={actionPending}
                        className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92] disabled:opacity-50"
                      >
                        {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                        {actionPending ? 'Verifying KMS Proof & Claiming...' : 'Fetch KMS Proof & Claim to Stealth Wallet'}
                      </button>
                    </form>
                  )
                ) : (
                  <div className="rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-4 text-xs text-[#57546e]">
                    Connect the wallet that bid in this pool to settle and stealth-claim tokens.
                  </div>
                )
              ) : userBidder && userFill ? (
                userBidder.claimed ? (
                  <div className="space-y-2 rounded-[4px] border border-[#0b6b4a] bg-[#e6f4ee] p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0b6b4a]">
                      <CheckCircle2 className="h-4 w-4" />
                      Stealth Claim &amp; Private Refund Completed
                    </div>
                    <p className="text-xs text-[#14112b]">
                      <strong>
                        {userBidder.tokensReceived?.toLocaleString()} {launch.symbol}
                      </strong>{' '}
                      delivered to stealth wallet{' '}
                      <span className="font-mono-code font-semibold text-[#4c22b8]">{userBidder.stealthWallet}</span>.
                      Your main bidding wallet holds <strong>0 {launch.symbol}</strong>.
                    </p>
                    <p className="text-xs text-[#14112b]">
                      Excess <strong className="text-[#0b6b4a]">{userBidder.refundedBnb?.toFixed(4)} cBNB</strong> was
                      refunded privately into your shielded vault.
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={handleClaimSubmit}
                    className="space-y-4 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-4"
                  >
                    <h3 className="text-sm font-bold text-[#14112b]">Your Private Settlement</h3>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-[4px] border border-[#dcd9e8] bg-white p-2.5">
                        <p className="font-mono-code text-[10px] uppercase text-[#57546e]">Your Bid</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-[#14112b]">
                          {userBidder.bidBnb.toFixed(2)} cBNB
                        </p>
                      </div>
                      <div className="rounded-[4px] border border-[#0b6b4a]/30 bg-[#e6f4ee] p-2.5">
                        <p className="font-mono-code text-[10px] uppercase text-[#0b6b4a]">Private Refund</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-[#0b6b4a]">
                          {userFill.refundBnb.toFixed(3)} cBNB
                        </p>
                      </div>
                      <div className="rounded-[4px] border border-[#4c22b8]/30 bg-[#ece8fb] p-2.5">
                        <p className="font-mono-code text-[10px] uppercase text-[#4c22b8]">Tokens Won</p>
                        <p className="font-mono-code mt-0.5 text-sm font-bold text-[#4c22b8]">
                          {userFill.tokens.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="stealth-addr"
                        className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#14112b]"
                      >
                        <Wallet className="h-3.5 w-3.5 text-[#4c22b8]" />
                        Stealth Recipient Wallet (Send tokens to ANY fresh address)
                      </label>
                      <input
                        id="stealth-addr"
                        type="text"
                        value={stealthInput}
                        onChange={(e) => setStealthInput(e.target.value)}
                        className="font-mono-code w-full rounded-[4px] border border-[#14112b] bg-white px-3.5 py-2.5 text-xs text-[#14112b] outline-none focus:border-[#4c22b8]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92]"
                    >
                      <Shield className="h-4 w-4" />
                      Claim {userFill.tokens.toLocaleString()} {launch.symbol} to Stealth Wallet + Refund{' '}
                      {userFill.refundBnb.toFixed(3)} cBNB
                    </button>
                  </form>
                )
              ) : (
                <div className="rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-4 text-xs text-[#57546e]">
                  You did not bid in this completed pool. Open an active BlindPool launch to try encrypted bidding and
                  stealth claiming.
                </div>
              )}
            </div>
          )}

          {/* FAILED LAUNCH */}
          {launch.phase === 'FAILED' && (
            <div className="paper-card-strong border-[#c8102e] p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#c8102e]">Target Missed — 100% Private Refund</h2>
              <p className="text-xs leading-relaxed text-[#57546e]">
                Total committed ({launch.revealedTotalBnb?.toFixed(4) ?? '0'} BNB) was below the{' '}
                {launch.targetRaiseBnb} BNB target. No pool was launched and{' '}
                <strong className="text-[#14112b]">no individual bid was ever decrypted</strong>.
              </p>
              {userBidder && !userBidder.claimed && !launch.userFailedRefundClaimed && (
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => void onClaimFailedRefund(launch.id)}
                  className="flex items-center gap-2 rounded-[4px] bg-[#0b6b4a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#08543a] disabled:opacity-50"
                >
                  {actionPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  {actionPending ? 'Refunding Privately...' : 'Reclaim 100% Encrypted cBNB Privately'}
                </button>
              )}
              {(userBidder?.claimed || launch.userFailedRefundClaimed) && (
                <p className="text-xs font-semibold text-[#0b6b4a]">Encrypted cBNB refund credited to your vault.</p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Privacy Ledger */}
        <div className="space-y-4 lg:col-span-5">
          <div className="paper-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#efeef6] pb-3">
              <h3 className="text-sm font-bold text-[#14112b]">Live Privacy Ledger</h3>
              <span className="rounded-[4px] bg-[#e6f4ee] px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase text-[#0b6b4a]">
                Zama FHEVM
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#57546e]">
              Exact comparison between what <strong className="text-[#14112b]">BscScan / sniper bots</strong> see
              onchain right now versus what <strong className="text-[#0b6b4a]">only you</strong> can decrypt.
            </p>

            {/* Public BscScan View */}
            <div className="space-y-2 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3.5">
              <div className="flex items-center gap-1.5 font-mono-code text-[10px] font-bold uppercase tracking-wider text-[#57546e]">
                <Eye className="h-3.5 w-3.5 text-[#9a6110]" />
                Public Onchain State (BscScan / Bots)
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57546e]">Encrypted Total Handle</span>
                  <span className="font-mono-code truncate text-[11px] font-medium text-[#14112b]">
                    {launch.encryptedTotalHandle.slice(0, 18)}...
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57546e]">Revealed Aggregate</span>
                  <span className="font-mono-code text-[11px] font-semibold text-[#14112b]">
                    {launch.revealedTotalBnb === null ? '0 (Locked)' : `${launch.revealedTotalBnb.toFixed(4)} BNB`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57546e]">Individual Bids</span>
                  <span className="font-mono-code text-[11px] font-semibold text-[#0b6b4a]">Encrypted (euint64)</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57546e]">Excess Refunds</span>
                  <span className="font-mono-code text-[11px] font-semibold text-[#0b6b4a]">Private cBNB</span>
                </div>
              </div>
            </div>

            {/* Bid Feed */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[#57546e]">
                  Onchain Bid Feed ({launch.bidders.length})
                </span>
                {userBidder && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => {
                      if (launch.isLiveOnchain) {
                        void onDecryptMyBid(launch.id);
                      } else {
                        setDecryptMyBidToggle((v) => !v);
                      }
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#4c22b8] hover:underline disabled:opacity-50"
                  >
                    {!launch.isLiveOnchain && decryptMyBidToggle ? (
                      <EyeOff className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    {launch.isLiveOnchain
                      ? decryptedUserBidBnb !== null
                        ? `My Bid: ${decryptedUserBidBnb.toFixed(4)} cBNB`
                        : 'Decrypt My Bid (Zama Permit)'
                      : decryptMyBidToggle
                        ? 'Hide My Bid'
                        : 'Decrypt My Bid'}
                  </button>
                )}
              </div>

              <div className="max-h-56 divide-y divide-[#efeef6] overflow-y-auto rounded-[4px] border border-[#dcd9e8] bg-white">
                {launch.bidders.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#57546e]">
                    No blind bids submitted yet. Submit the first encrypted bid on the left.
                  </div>
                ) : (
                  launch.bidders.map((b) => {
                    const showClear = b.isUser && (launch.isLiveOnchain ? decryptedUserBidBnb !== null : decryptMyBidToggle);
                    const displayAmount = launch.isLiveOnchain ? (decryptedUserBidBnb ?? 0) : b.bidBnb;
                    return (
                      <div
                        key={b.id}
                        className={`flex items-center justify-between px-3 py-2.5 text-xs ${
                          b.isUser ? 'bg-[#ece8fb]/50' : 'bg-white'
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-[#14112b]">
                            {b.isUser ? 'You' : b.label}
                            {b.claimed && b.stealthWallet && (
                              <span className="ml-1.5 rounded-[3px] bg-[#ece8fb] px-1.5 py-0.5 text-[10px] font-semibold text-[#4c22b8]">
                                Stealth Claimed
                              </span>
                            )}
                          </p>
                          <p className="font-mono-code text-[11px] text-[#57546e]">{b.wallet}</p>
                        </div>
                        <div className="text-right">
                          {showClear ? (
                            <span className="font-mono-code font-bold text-[#0b6b4a]">
                              {displayAmount.toFixed(4)} cBNB
                            </span>
                          ) : (
                            <span className="font-mono-code flex items-center justify-end gap-1 text-[11px] text-[#57546e]">
                              <Lock className="h-3 w-3 text-[#0b6b4a]" />
                              {b.ciphertextHandle.slice(0, 12)}…
                            </span>
                          )}
                          <p className="text-[10px] text-[#57546e]">{showClear ? 'userDecrypt' : 'Ciphertext only'}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Threat Model Footnote */}
          <div className="paper-card p-4 text-xs text-[#57546e] space-y-1.5">
            <p className="font-bold text-[#14112b]">What Stays Private &amp; How Rules Are Verified</p>
            <p>
              • <strong className="text-[#14112b]">During launch:</strong> Every bid size, whale cap, and total demand
              stay encrypted in Zama FHE.
            </p>
            <p>
              • <strong className="text-[#14112b]">At close:</strong> Only total demand is decrypted with Zama KMS
              signatures so anyone can audit pro-rata fairness.
            </p>
            <p>
              • <strong className="text-[#14112b]">Post-launch:</strong> Exact target BNB seeds the Flap V2 Pool (LP
              burned); winners claim to stealth wallets.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
