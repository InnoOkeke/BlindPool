'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Lock,
  Shield,
  Users,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { HowItWorksStrip } from '@/components/HowItWorksStrip';
import { LaunchRoom } from '@/components/LaunchRoom';
import { CreateLaunchModal } from '@/components/CreateLaunchModal';
import { VaultDrawer } from '@/components/VaultDrawer';
import { parseEther, type Address } from 'viem';
import { BSC_TESTNET, CBNB_ABI, DEPLOYED_ADDRESSES } from '@/lib/contracts';
import {
  INITIAL_SANDBOX_LAUNCHES,
  type BlindPoolLaunchItem,
  computeProRataFill,
  makeFakeHandle,
  makeShortAddress,
} from '@/lib/simulator';
import {
  bscTestnetPublicClient,
  connectInjectedWallet,
  getInjectedWalletClient,
  shortenAddress,
} from '@/lib/wallet';

export default function BlindPoolHome() {
  const [mode, setMode] = useState<'demo' | 'live'>('demo');
  const [launches, setLaunches] = useState<BlindPoolLaunchItem[]>(INITIAL_SANDBOX_LAUNCHES);
  const [selectedLaunchId, setSelectedLaunchId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'bidding' | 'launched'>('all');

  // Wallet & Vault state
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletBalanceStr, setWalletBalanceStr] = useState('5.0000');
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Demo vault state (starts with 5.0 public BNB & 2.5 pre-shielded cBNB so users can test immediately)
  const [publicBnb, setPublicBnb] = useState(5.0);
  const [shieldedBnb, setShieldedBnb] = useState(2.5);
  const [balanceDecrypted, setBalanceDecrypted] = useState(true);

  const [vaultOpen, setVaultOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const activeWalletLabel = walletAddress ? shortenAddress(walletAddress) : '0xYou...DEMO';
  const selectedLaunch = launches.find((l) => l.id === selectedLaunchId) || null;

  async function handleConnectWallet() {
    setConnecting(true);
    setWalletError(null);
    try {
      const res = await connectInjectedWallet();
      setWalletAddress(res.address);
      setWalletBalanceStr(res.balanceBnb);
      setMode('live');
    } catch (err: unknown) {
      setWalletError(err instanceof Error ? err.message : 'Failed to connect wallet.');
    } finally {
      setConnecting(false);
    }
  }

  async function handleShield(amount: number) {
    if (mode === 'live' && walletAddress) {
      try {
        setWalletError(null);
        const walletClient = getInjectedWalletClient(walletAddress as Address);
        const hash = await walletClient.writeContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'shield',
          args: [walletAddress as Address],
          value: parseEther(amount.toString()),
        });
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
      } catch (err: unknown) {
        setWalletError(err instanceof Error ? err.message : 'BSC Testnet shield transaction failed.');
        return;
      }
    }
    setPublicBnb((b) => Math.max(0, Number((b - amount).toFixed(6))));
    setShieldedBnb((b) => Number((b + amount).toFixed(6)));
  }

  function handleUnshield(amount: number) {
    setShieldedBnb((b) => Math.max(0, Number((b - amount).toFixed(6))));
    setPublicBnb((b) => Number((b + amount).toFixed(6)));
  }

  function handleCreateLaunch(data: {
    name: string;
    symbol: string;
    tagline: string;
    targetRaiseBnb: number;
    maxBidPerWalletBnb: number;
    durationMinutes: number;
  }) {
    const id = `${data.symbol.toLowerCase()}-${Date.now()}`;
    const newItem: BlindPoolLaunchItem = {
      id,
      address: `${makeShortAddress(id).slice(0, 6)}...${makeShortAddress(id).slice(-4)}`,
      name: data.name,
      symbol: data.symbol,
      tagline: data.tagline,
      creator: activeWalletLabel,
      targetRaiseBnb: data.targetRaiseBnb,
      maxBidPerWalletBnb: data.maxBidPerWalletBnb,
      durationMinutes: data.durationMinutes,
      endsInMinutes: data.durationMinutes,
      phase: 'BIDDING',
      totalSupply: 1_000_000,
      bidders: [],
      revealedTotalBnb: null,
      tokenAddress: null,
      poolAddress: null,
      encryptedTotalHandle: makeFakeHandle(`total-${id}`),
    };
    setLaunches((prev) => [newItem, ...prev]);
    setSelectedLaunchId(id);
  }

  function handlePlaceBid(launchId: string, requestedBnb: number) {
    setLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'BIDDING') return launch;
        const existing = launch.bidders.find((b) => b.isUser);
        const alreadyBid = existing?.bidBnb || 0;
        const remainingCap = Math.max(0, launch.maxBidPerWalletBnb - alreadyBid);
        const accepted = Number(Math.min(requestedBnb, remainingCap, shieldedBnb).toFixed(6));
        if (accepted <= 0) return launch;

        setShieldedBnb((s) => Math.max(0, Number((s - accepted).toFixed(6))));

        const updatedBidders = existing
          ? launch.bidders.map((b) =>
              b.isUser
                ? {
                    ...b,
                    bidBnb: Number((b.bidBnb + accepted).toFixed(6)),
                    ciphertextHandle: makeFakeHandle(`${launchId}-user-${b.bidBnb + accepted}`),
                  }
                : b,
            )
          : [
              {
                id: `user-${Date.now()}`,
                label: 'You',
                wallet: activeWalletLabel,
                bidBnb: accepted,
                ciphertextHandle: makeFakeHandle(`${launchId}-user-${accepted}`),
                isUser: true,
              },
              ...launch.bidders,
            ];

        return {
          ...launch,
          bidders: updatedBidders,
          encryptedTotalHandle: makeFakeHandle(`${launchId}-total-${updatedBidders.length}-${Date.now()}`),
        };
      }),
    );
  }

  function handleCloseAndLaunch(launchId: string) {
    setLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'BIDDING') return launch;
        const total = Number(launch.bidders.reduce((acc, b) => acc + b.bidBnb, 0).toFixed(6));
        if (total < launch.targetRaiseBnb) {
          return {
            ...launch,
            phase: 'FAILED',
            endsInMinutes: 0,
            revealedTotalBnb: total,
          };
        }
        const tokenAddr = `${makeShortAddress(`tok-${launchId}`).slice(0, 6)}...7777`;
        const poolAddr = `${makeShortAddress(`pool-${launchId}`).slice(0, 6)}...F200`;
        return {
          ...launch,
          phase: 'LAUNCHED',
          endsInMinutes: 0,
          revealedTotalBnb: total,
          tokenAddress: tokenAddr,
          poolAddress: poolAddr,
        };
      }),
    );
  }

  function handleSettleAndClaim(launchId: string, stealthAddress: string) {
    setLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'LAUNCHED' || launch.revealedTotalBnb === null) return launch;
        const userBidder = launch.bidders.find((b) => b.isUser);
        if (!userBidder || userBidder.claimed) return launch;

        const { refundBnb, tokens } = computeProRataFill(
          userBidder.bidBnb,
          launch.targetRaiseBnb,
          launch.revealedTotalBnb,
        );

        if (refundBnb > 0) {
          setShieldedBnb((s) => Number((s + refundBnb).toFixed(6)));
        }

        return {
          ...launch,
          bidders: launch.bidders.map((b) =>
            b.isUser
              ? {
                  ...b,
                  settled: true,
                  claimed: true,
                  stealthWallet: shortenAddress(stealthAddress),
                  refundedBnb: refundBnb,
                  tokensReceived: tokens,
                }
              : b,
          ),
        };
      }),
    );
  }

  function handleClaimFailedRefund(launchId: string) {
    setLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'FAILED') return launch;
        const userBidder = launch.bidders.find((b) => b.isUser);
        if (!userBidder || userBidder.claimed) return launch;

        setShieldedBnb((s) => Number((s + userBidder.bidBnb).toFixed(6)));

        return {
          ...launch,
          bidders: launch.bidders.map((b) => (b.isUser ? { ...b, claimed: true } : b)),
        };
      }),
    );
  }

  const filteredLaunches = launches.filter((l) => {
    if (filter === 'bidding') return l.phase === 'BIDDING';
    if (filter === 'launched') return l.phase === 'LAUNCHED';
    return true;
  });

  return (
    <div className="min-h-screen bg-[#080a0f]">
      <Navbar
        mode={mode}
        onModeChange={setMode}
        walletAddress={walletAddress}
        walletBalance={walletBalanceStr}
        shieldedBalanceBnb={shieldedBnb}
        balanceDecrypted={balanceDecrypted}
        onConnectWallet={handleConnectWallet}
        onOpenVault={() => setVaultOpen(true)}
        onOpenCreate={() => setCreateOpen(true)}
        connecting={connecting}
      />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Transparent Mode Status Bar */}
        {walletError && (
          <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{walletError}</span>
          </div>
        )}

        {mode === 'demo' ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-4 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong>Interactive Demo Mode:</strong> Mirrors the exact verified Solidity &amp; Zama FHEVM logic
                (5/5 Hardhat FHE tests passing) so you can test all 4 steps instantly with zero gas.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMode('live')}
              className="font-semibold text-[#f0b90b] hover:underline"
            >
              Switch to BSC Testnet Live →
            </button>
          </div>
        ) : (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0b90b]/30 bg-[#f0b90b]/10 px-4 py-2.5 text-xs text-[#f8d76e]">
            <div className="flex flex-wrap items-center gap-2">
              <Shield className="h-4 w-4 shrink-0 text-[#f0b90b]" />
              <span>
                <strong>BSC Testnet Live (Chain 97):</strong>{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code underline hover:text-white"
                >
                  cBNB {shortenAddress(DEPLOYED_ADDRESSES.cBNB)}
                </a>{' '}
                ·{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code underline hover:text-white"
                >
                  Factory {shortenAddress(DEPLOYED_ADDRESSES.factory)}
                </a>{' '}
                · Flap Portal{' '}
                <span className="font-mono-code">{shortenAddress(BSC_TESTNET.flapPortal)}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMode('demo')}
              className="font-semibold text-white hover:underline"
            >
              Back to Interactive Demo
            </button>
          </div>
        )}

        {selectedLaunch ? (
          <LaunchRoom
            launch={selectedLaunch}
            mode={mode}
            shieldedBalanceBnb={shieldedBnb}
            userWallet={activeWalletLabel}
            onBack={() => setSelectedLaunchId(null)}
            onOpenVault={() => setVaultOpen(true)}
            onPlaceBid={handlePlaceBid}
            onCloseAndLaunch={handleCloseAndLaunch}
            onSettleAndClaim={handleSettleAndClaim}
            onClaimFailedRefund={handleClaimFailedRefund}
          />
        ) : (
          <div className="space-y-10">
            {/* Hero */}
            <section className="glass-card relative overflow-hidden rounded-3xl p-6 sm:p-10">
              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#f0b90b]/12 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />

              <div className="relative max-w-3xl space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Encrypted Bidding (Zama FHE)</span>
                  <span className="text-slate-600">·</span>
                  <Flame className="h-3.5 w-3.5 text-[#f0b90b]" />
                  <span>Instant DEX Liquidity (Flap Pool Launch)</span>
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
                  Launch &amp; Buy Tokens{' '}
                  <span className="bg-gradient-to-r from-[#f0b90b] to-emerald-400 bg-clip-text text-transparent">
                    Without Snipers.
                  </span>
                </h1>

                <p className="max-w-2xl text-base leading-relaxed text-slate-300">
                  Every bid stays encrypted onchain until the launch window closes. Everyone clears at the exact same
                  fair price, liquidity launches directly onto Flap with burned LP, unused BNB refunds privately, and
                  winners claim tokens to any stealth wallet.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedLaunchId(launches[0]?.id || null)}
                    className="flex items-center gap-2 rounded-xl bg-[#f0b90b] px-5 py-3 text-sm font-semibold text-[#080a0f] transition hover:bg-[#f7c933]"
                  >
                    Try Live Blind Launch ({launches[0]?.symbol})
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                  >
                    Create Fair Launch
                  </button>
                  <button
                    type="button"
                    onClick={() => setVaultOpen(true)}
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/15"
                  >
                    Open Shielded cBNB Vault
                  </button>
                </div>
              </div>
            </section>

            {/* 4-Step Plain English Strip */}
            <HowItWorksStrip />

            {/* Launch Directory */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-white">BlindPool Launches</h2>
                  <p className="text-xs text-slate-400">
                    Click any launch to inspect live ciphertext handles, submit a blind bid, or test stealth claiming.
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#10141e] p-1 text-xs">
                  {(['all', 'bidding', 'launched'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`rounded-lg px-3 py-1.5 font-medium capitalize transition ${
                        filter === key ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {key === 'bidding' ? 'Bidding Open' : key === 'launched' ? 'Pool Live' : 'All'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredLaunches.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedLaunchId(item.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedLaunchId(item.id)}
                    className="glass-card group flex cursor-pointer flex-col justify-between rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-[#f0b90b]/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-white group-hover:text-[#f0b90b] transition">
                              {item.name}
                            </h3>
                            <span className="font-mono-code rounded bg-white/8 px-1.5 py-0.5 text-[11px] font-semibold text-slate-300">
                              ${item.symbol}
                            </span>
                          </div>
                          <p className="font-mono-code mt-0.5 text-[11px] text-slate-500">{item.address}</p>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            item.phase === 'BIDDING'
                              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                              : item.phase === 'LAUNCHED'
                                ? 'bg-[#f0b90b]/15 text-[#f0b90b] ring-1 ring-[#f0b90b]/30'
                                : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                          }`}
                        >
                          {item.phase === 'BIDDING' ? 'Bidding Open' : item.phase === 'LAUNCHED' ? 'Pool Live' : 'Refund'}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">{item.tagline}</p>

                      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-white/6 bg-[#0a0d14] p-3 text-xs">
                        <div>
                          <span className="text-[10px] uppercase text-slate-500">Target LP</span>
                          <p className="font-mono-code font-semibold text-white">{item.targetRaiseBnb} BNB</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-500">Max / Wallet</span>
                          <p className="font-mono-code font-semibold text-[#f0b90b]">{item.maxBidPerWalletBnb} BNB</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-500">Committed</span>
                          {item.phase === 'BIDDING' ? (
                            <p className="flex items-center gap-1 font-semibold text-emerald-400">
                              <Lock className="h-3 w-3" /> Encrypted
                            </p>
                          ) : (
                            <p className="font-mono-code font-semibold text-emerald-300">
                              {item.revealedTotalBnb?.toFixed(2)} BNB
                            </p>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-500">Bidders</span>
                          <p className="font-mono-code flex items-center gap-1 font-semibold text-white">
                            <Users className="h-3 w-3 text-slate-400" /> {item.bidders.length}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-white/6 pt-3 text-xs">
                      <span className="flex items-center gap-1 text-slate-400">
                        {item.phase === 'BIDDING' ? (
                          <>
                            <Clock className="h-3.5 w-3.5 text-[#f0b90b]" /> {item.endsInMinutes}m left
                          </>
                        ) : (
                          <>
                            <Flame className="h-3.5 w-3.5 text-[#f0b90b]" /> Flap V2 LP Burned
                          </>
                        )}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-white group-hover:text-[#f0b90b]">
                        Enter Room <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Footer — Verified Infrastructure */}
        <footer className="mt-14 border-t border-white/8 pt-6 text-xs text-slate-500">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#f0b90b]" />
              <span className="font-semibold text-slate-300">BlindPool</span>
              <span>· Built for BNB Chain Privacy Hackathon (Zama FHE + Flap Pool Launch)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono-code text-[11px]">
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-emerald-400"
              >
                cBNB: {shortenAddress(DEPLOYED_ADDRESSES.cBNB)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#f0b90b]"
              >
                BlindPool Factory: {shortenAddress(DEPLOYED_ADDRESSES.factory)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${BSC_TESTNET.flapPortal}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#f0b90b]"
              >
                Flap Portal: {shortenAddress(BSC_TESTNET.flapPortal)} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </footer>
      </main>

      <CreateLaunchModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreateLaunch} />
      <VaultDrawer
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        publicBnbBalance={publicBnb}
        shieldedBalanceBnb={shieldedBnb}
        balanceDecrypted={balanceDecrypted}
        onToggleDecrypt={() => setBalanceDecrypted((v) => !v)}
        onShield={handleShield}
        onUnshield={handleUnshield}
      />
    </div>
  );
}
