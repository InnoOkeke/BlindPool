'use client';

import { useState } from 'react';
import { X, Rocket, ShieldCheck } from 'lucide-react';

interface CreateLaunchModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: {
    name: string;
    symbol: string;
    tagline: string;
    targetRaiseBnb: number;
    maxBidPerWalletBnb: number;
    durationMinutes: number;
  }) => void;
}

export function CreateLaunchModal({ open, onClose, onCreate }: CreateLaunchModalProps) {
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [tagline, setTagline] = useState('');
  const [targetRaiseBnb, setTargetRaiseBnb] = useState('2.0');
  const [maxBidPerWalletBnb, setMaxBidPerWalletBnb] = useState('0.5');
  const [durationMinutes, setDurationMinutes] = useState('30');

  if (!open) return null;

  const targetNum = Math.max(0.1, Number(targetRaiseBnb) || 1);
  const capNum = Math.min(targetNum, Math.max(0.05, Number(maxBidPerWalletBnb) || 0.5));
  const durNum = Math.max(5, Number(durationMinutes) || 30);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !symbol.trim()) return;
    onCreate({
      name: name.trim(),
      symbol: symbol.trim().toUpperCase().slice(0, 10),
      tagline:
        tagline.trim() ||
        'Sniper-free BlindPool fair launch. 50% seeded into Flap V2 liquidity with LP burned, 50% pro-rata to blind bidders.',
      targetRaiseBnb: targetNum,
      maxBidPerWalletBnb: capNum,
      durationMinutes: durNum,
    });
    setName('');
    setSymbol('');
    setTagline('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Create a BlindPool Fair Launch</h2>
            <p className="text-xs text-slate-400">
              Deploys a Zama FHE BlindPool Launcher wired straight to Flap Pool Launch.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-300">Token Name</label>
              <input
                type="text"
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ShadowDoge"
                className="w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#f0b90b]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Symbol</label>
              <input
                type="text"
                required
                maxLength={10}
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="SHAD"
                className="font-mono-code w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#f0b90b]/60"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Short Description (Optional)</label>
            <input
              type="text"
              maxLength={140}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fair community launch — zero block-0 snipers"
              className="w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#f0b90b]/60"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Target Raise (BNB)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={targetRaiseBnb}
                onChange={(e) => setTargetRaiseBnb(e.target.value)}
                className="font-mono-code w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3 py-2 text-sm text-white outline-none focus:border-[#f0b90b]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Max / Wallet (BNB)</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                value={maxBidPerWalletBnb}
                onChange={(e) => setMaxBidPerWalletBnb(e.target.value)}
                className="font-mono-code w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3 py-2 text-sm text-white outline-none focus:border-[#f0b90b]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Window (Minutes)</label>
              <input
                type="number"
                min="5"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="font-mono-code w-full rounded-xl border border-white/12 bg-[#0a0d14] px-3 py-2 text-sm text-white outline-none focus:border-[#f0b90b]/60"
              />
            </div>
          </div>

          {/* Transparent Tokenomics Preview */}
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/8 p-3.5 text-xs text-slate-300 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Automatic Fair-Launch Tokenomics (1,000,000 Supply)
            </div>
            <p>• 500,000 {symbol || 'TOKEN'} + {targetNum} BNB → Flap V2 DEX Pool (LP burned atomically)</p>
            <p>• 500,000 {symbol || 'TOKEN'} → Distributed pro-rata to blind bidders (stealth claimable)</p>
            <p>• Max {capNum} BNB per wallet enforced homomorphically via Zama FHE</p>
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f0b90b] px-5 py-3 text-sm font-semibold text-[#080a0f] transition hover:bg-[#f7c933]"
          >
            <Rocket className="h-4 w-4" />
            Launch BlindPool Window
          </button>
        </form>
      </div>
    </div>
  );
}
