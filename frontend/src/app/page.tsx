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
import { parseEther, type Address } from 'viem';
import { Navbar } from '@/components/Navbar';
import { HowItWorksStrip } from '@/components/HowItWorksStrip';
import { LaunchRoom } from '@/components/LaunchRoom';
import { CreateLaunchModal } from '@/components/CreateLaunchModal';
import { VaultDrawer } from '@/components/VaultDrawer';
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

  // Vault state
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

  const featured = launches[0];

  return (
    <div className="min-h-screen bg-[#f7f7fa] text-[#14112b]">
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

      {/* Owo-Back Signature Solid Indigo Hero Band (Home View) */}
      {!selectedLaunch && (
        <section className="border-b border-[#17113d] bg-[#261c66] text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-[4px] border border-[#3d2793] bg-[#17113d] px-2.5 py-1 font-mono-code text-[11px] font-medium text-[#d6ccfb]">
                <Lock className="h-3 w-3" />
                <span>Zama FHE Encrypted Bidding</span>
                <span>·</span>
                <Flame className="h-3 w-3" />
                <span>Direct to Flap Pool Launch</span>
              </div>

              <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
                Launch &amp; buy tokens without snipers.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#d6ccfb]">
                Every bid stays encrypted on BNB Chain until the launch window closes. Everyone clears at one fair
                price, liquidity launches straight into a Flap V2 pool with burned LP, and winners claim tokens to any
                stealth wallet.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedLaunchId(featured?.id || null)}
                  className="flex items-center gap-2 rounded-[4px] bg-white px-5 py-3 text-sm font-bold text-[#14112b] transition hover:bg-[#ece8fb]"
                >
                  Open Live Launch ({featured?.symbol})
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92]"
                >
                  Create Fair Launch
                </button>
                <button
                  type="button"
                  onClick={() => setVaultOpen(true)}
                  className="rounded-[4px] border border-[#d6ccfb]/40 bg-[#17113d] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#3d2793]"
                >
                  Shielded Vault
                </button>
              </div>
            </div>

            {/* Iconic Crisp White Ledger Receipt Card on Solid Indigo Field */}
            {featured && (
              <div className="lg:col-span-5">
                <div className="rounded-[4px] bg-white p-6 text-[#14112b] border-2 border-[#17113d]">
                  <div className="flex items-center justify-between text-xs text-[#57546e]">
                    <span>Active BlindPool Launch</span>
                    <span className="font-mono-code font-semibold text-[#4c22b8]">${featured.symbol}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono-code text-4xl font-extrabold tracking-tight text-[#14112b]">
                        {featured.targetRaiseBnb.toFixed(2)} BNB
                      </p>
                      <p className="mt-0.5 text-xs text-[#57546e]">Target liquidity to Flap V2 Pool</p>
                    </div>
                    <span className="stamp-badge -rotate-3 px-3 py-1 text-xs">NO SNIPERS</span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#dcd9e8] pt-4 text-xs">
                    <div>
                      <p className="text-[#57546e]">Bid Sizes</p>
                      <p className="font-mono-code font-bold text-[#0b6b4a]">Encrypted (FHE)</p>
                    </div>
                    <div>
                      <p className="text-[#57546e]">DEX Destination</p>
                      <p className="font-mono-code font-bold text-[#14112b]">Flap Pool · LP Burned</p>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-[#d6ccfb]">
                  Private by math: individual bids never appear in plaintext on BscScan.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Wallet Error */}
        {walletError && (
          <div className="mb-5 flex items-center gap-2 rounded-[4px] border border-[#c8102e] bg-[#fbe5e8] px-4 py-3 text-xs font-medium text-[#c8102e]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{walletError}</span>
          </div>
        )}

        {/* Mode Banner */}
        {mode === 'demo' ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#dcd9e8] bg-white px-4 py-2.5 text-xs text-[#57546e]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0b6b4a]" />
              <span>
                <strong className="text-[#14112b]">Interactive Demo Mode:</strong> Mirrors our verified Zama FHEVM +
                Flap Pool Launch contracts (5/5 Hardhat FHE tests passing) with zero gas.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMode('live')}
              className="font-semibold text-[#4c22b8] hover:underline"
            >
              Switch to BSC Testnet Live →
            </button>
          </div>
        ) : (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#4c22b8] bg-[#ece8fb] px-4 py-2.5 text-xs text-[#14112b]">
            <div className="flex flex-wrap items-center gap-2">
              <Shield className="h-4 w-4 shrink-0 text-[#4c22b8]" />
              <span>
                <strong>BSC Testnet Live (Chain 97):</strong>{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code font-semibold text-[#4c22b8] underline"
                >
                  cBNB {shortenAddress(DEPLOYED_ADDRESSES.cBNB)}
                </a>{' '}
                ·{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code font-semibold text-[#4c22b8] underline"
                >
                  Factory {shortenAddress(DEPLOYED_ADDRESSES.factory)}
                </a>{' '}
                · Flap Portal{' '}
                <span className="font-mono-code font-semibold">{shortenAddress(BSC_TESTNET.flapPortal)}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMode('demo')}
              className="font-semibold text-[#14112b] hover:underline"
            >
              Back to Demo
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
            {/* 4-Step Strip */}
            <HowItWorksStrip />

            {/* Launch Directory */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dcd9e8] pb-3">
                <div>
                  <h2 className="text-xl font-bold text-[#14112b]">BlindPool Launches</h2>
                  <p className="text-xs text-[#57546e]">
                    Select any pool to inspect encrypted ciphertexts, submit a blind bid, or test stealth claiming.
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-[4px] border border-[#dcd9e8] bg-white p-1 text-xs">
                  {(['all', 'bidding', 'launched'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`rounded-[3px] px-3 py-1.5 font-semibold transition ${
                        filter === key ? 'bg-[#261c66] text-white' : 'text-[#57546e] hover:text-[#14112b]'
                      }`}
                    >
                      {key === 'bidding' ? 'Bidding Open' : key === 'launched' ? 'Flap Pool Live' : 'All'}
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
                    className="paper-card group flex cursor-pointer flex-col justify-between p-5 transition hover:border-[#4c22b8]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-[#14112b] group-hover:text-[#4c22b8] transition">
                              {item.name}
                            </h3>
                            <span className="font-mono-code rounded-[3px] bg-[#f4f3f9] px-1.5 py-0.5 text-[11px] font-semibold text-[#57546e]">
                              ${item.symbol}
                            </span>
                          </div>
                          <p className="font-mono-code mt-0.5 text-[11px] text-[#57546e]">{item.address}</p>
                        </div>

                        <span
                          className={`rounded-[3px] border px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase ${
                            item.phase === 'BIDDING'
                              ? 'border-[#0b6b4a]/30 bg-[#e6f4ee] text-[#0b6b4a]'
                              : item.phase === 'LAUNCHED'
                                ? 'border-[#9a6110]/30 bg-[#fbf0dc] text-[#9a6110]'
                                : 'border-[#c8102e]/30 bg-[#fbe5e8] text-[#c8102e]'
                          }`}
                        >
                          {item.phase === 'BIDDING' ? 'Open' : item.phase === 'LAUNCHED' ? 'Flap Live' : 'Refund'}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#57546e]">{item.tagline}</p>

                      <div className="mt-4 grid grid-cols-2 gap-2 rounded-[4px] border border-[#efeef6] bg-[#f4f3f9] p-3 text-xs">
                        <div>
                          <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Target LP</span>
                          <p className="font-mono-code font-bold text-[#14112b]">{item.targetRaiseBnb} BNB</p>
                        </div>
                        <div>
                          <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Max / Wallet</span>
                          <p className="font-mono-code font-bold text-[#4c22b8]">{item.maxBidPerWalletBnb} BNB</p>
                        </div>
                        <div>
                          <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Committed</span>
                          {item.phase === 'BIDDING' ? (
                            <p className="flex items-center gap-1 font-bold text-[#0b6b4a]">
                              <Lock className="h-3 w-3" /> Sealed
                            </p>
                          ) : (
                            <p className="font-mono-code font-bold text-[#0b6b4a]">
                              {item.revealedTotalBnb?.toFixed(2)} BNB
                            </p>
                          )}
                        </div>
                        <div>
                          <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Bidders</span>
                          <p className="font-mono-code flex items-center gap-1 font-bold text-[#14112b]">
                            <Users className="h-3 w-3 text-[#57546e]" /> {item.bidders.length}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#efeef6] pt-3 text-xs">
                      <span className="flex items-center gap-1 text-[#57546e]">
                        {item.phase === 'BIDDING' ? (
                          <>
                            <Clock className="h-3.5 w-3.5 text-[#4c22b8]" /> {item.endsInMinutes}m left
                          </>
                        ) : (
                          <>
                            <Flame className="h-3.5 w-3.5 text-[#9a6110]" /> Flap V2 LP Burned
                          </>
                        )}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-[#4c22b8]">
                        Enter Room <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Footer */}
        <footer className="mt-14 border-t border-[#dcd9e8] pt-6 text-xs text-[#57546e]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#261c66]" />
              <span className="font-bold text-[#14112b]">BlindPool</span>
              <span>· Zama FHE + Flap Pool Launch on BNB Smart Chain Testnet</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono-code text-[11px]">
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
              >
                cBNB: {shortenAddress(DEPLOYED_ADDRESSES.cBNB)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
              >
                Factory: {shortenAddress(DEPLOYED_ADDRESSES.factory)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${BSC_TESTNET.flapPortal}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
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
