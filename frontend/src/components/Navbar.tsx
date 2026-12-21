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
    <header className="sticky top-0 z-40 border-b border-[#3d2793] bg-[#261c66] text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-white text-[#261c66]">
            <Shield className="h-4 w-4 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-white">BlindPool</span>
            <span className="hidden rounded-[4px] border border-[#d6ccfb]/30 bg-[#17113d] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#d6ccfb] sm:inline">
              BNB Chain · Flap
            </span>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="hidden items-center rounded-[4px] border border-[#3d2793] bg-[#17113d] p-0.5 md:flex">
          <button
            type="button"
            onClick={() => onModeChange('demo')}
            className={`flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-xs font-medium transition ${
              mode === 'demo'
                ? 'bg-white text-[#14112b]'
                : 'text-[#d6ccfb] hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Interactive Demo
          </button>
          <button
            type="button"
            onClick={() => onModeChange('live')}
            className={`flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-xs font-medium transition ${
              mode === 'live'
                ? 'bg-white text-[#14112b]'
                : 'text-[#d6ccfb] hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            BSC Testnet Live
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenVault}
            className="flex items-center gap-1.5 rounded-[4px] border border-[#3d2793] bg-[#17113d] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#3d2793]"
            title="Open your Shielded cBNB Vault"
          >
            <Lock className="h-3.5 w-3.5 text-[#d6ccfb]" />
            <span className="hidden sm:inline text-[#d6ccfb]">Vault:</span>
            <span className="font-mono-code font-semibold">
              {balanceDecrypted ? `${shieldedBalanceBnb.toFixed(2)} cBNB` : '•••• cBNB'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="flex items-center gap-1 rounded-[4px] bg-white px-3 py-1.5 text-xs font-semibold text-[#14112b] transition hover:bg-[#ece8fb]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span className="hidden sm:inline">Create Launch</span>
          </button>

          <button
            type="button"
            onClick={onConnectWallet}
            disabled={connecting}
            className="flex items-center gap-1.5 rounded-[4px] bg-[#4c22b8] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#3b1a92] disabled:opacity-60"
          >
            <Wallet className="h-3.5 w-3.5" />
            {walletAddress ? (
              <span className="font-mono-code">
                {shortenAddress(walletAddress)} · {walletBalance} tBNB
              </span>
            ) : (
              <span>{connecting ? 'Connecting...' : 'Connect'}</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
