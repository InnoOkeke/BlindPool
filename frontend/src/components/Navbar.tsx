'use client';

import { Shield, Plus, Wallet, Lock, Radio } from 'lucide-react';
import { shortenAddress } from '@/lib/wallet';

interface NavbarProps {
  mode: 'demo' | 'live';
  onModeChange: (mode: 'demo' | 'live') => void;
  walletAddress: string | null;
  walletBalance: string;
  shieldedBalanceBnb: number;
  balanceDecrypted: boolean;
  onConnectWallet: () => void;
  onOpenVault: () => void;
  onOpenCreate: () => void;
  connecting: boolean;
}

export function Navbar({
  mode,
  onModeChange,
  walletAddress,
  walletBalance,
  shieldedBalanceBnb,
  balanceDecrypted,
  onConnectWallet,
  onOpenVault,
  onOpenCreate,
  connecting,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#080a0f]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#f0b90b] to-[#d99b00] text-[#080a0f] shadow-lg shadow-[#f0b90b]/20">
            <Shield className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">BlindPool</span>
              <span className="rounded-md border border-[#f0b90b]/30 bg-[#f0b90b]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f0b90b]">
                BNB Chain
              </span>
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              Sniper-Proof Token Launches · Zama FHE + Flap Pool Launch
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="hidden items-center rounded-xl border border-white/10 bg-[#10141e] p-1 md:flex">
          <button
            type="button"
            onClick={() => onModeChange('demo')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === 'demo'
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Interactive Demo
          </button>
          <button
            type="button"
            onClick={() => onModeChange('live')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === 'live'
                ? 'bg-[#f0b90b]/15 text-[#f0b90b] ring-1 ring-[#f0b90b]/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            BSC Testnet (Live)
          </button>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenVault}
            className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/15"
            title="Open your Shielded cBNB Vault"
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Shielded Vault:</span>
            <span className="font-mono-code font-semibold">
              {balanceDecrypted ? `${shieldedBalanceBnb.toFixed(2)} cBNB` : '•••• cBNB'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="flex items-center gap-1.5 rounded-xl bg-[#f0b90b] px-3.5 py-2 text-xs font-semibold text-[#080a0f] transition hover:bg-[#f7c933]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span className="hidden sm:inline">Create Launch</span>
          </button>

          <button
            type="button"
            onClick={onConnectWallet}
            disabled={connecting}
            className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#141926] px-3.5 py-2 text-xs font-medium text-white transition hover:border-white/25 hover:bg-[#1a2132] disabled:opacity-60"
          >
            <Wallet className="h-3.5 w-3.5 text-[#f0b90b]" />
            {walletAddress ? (
              <span className="font-mono-code">
                {shortenAddress(walletAddress)} · {walletBalance} tBNB
              </span>
            ) : (
              <span>{connecting ? 'Connecting...' : 'Connect Wallet'}</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
