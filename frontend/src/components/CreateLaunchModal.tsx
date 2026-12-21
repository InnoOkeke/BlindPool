'use client';

import { useState } from 'react';
import { X, Rocket, ShieldCheck, Loader2 } from 'lucide-react';

interface CreateLaunchModalProps {
  open: boolean;
  mode: 'demo' | 'live';
  submitting?: boolean;
  progressText?: string | null;
  onClose: () => void;
  onCreate: (data: {
    name: string;
    symbol: string;
    tagline: string;
    targetRaiseBnb: number;
    maxBidPerWalletBnb: number;
    durationMinutes: number;
  }) => Promise<void> | void;
}

export function CreateLaunchModal({
  open,
  mode,
  submitting = false,
  progressText = null,
  onClose,
  onCreate,
}: CreateLaunchModalProps) {
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [tagline, setTagline] = useState('');
  const [targetRaiseBnb, setTargetRaiseBnb] = useState('0.02');
  const [maxBidPerWalletBnb, setMaxBidPerWalletBnb] = useState('0.015');
  const [durationMinutes, setDurationMinutes] = useState('10');

  if (!open) return null;

  const targetNum = Math.max(0.005, Number(targetRaiseBnb) || 0.02);
  const capNum = Math.min(targetNum, Math.max(0.001, Number(maxBidPerWalletBnb) || 0.01));
  const durNum = Math.max(2, Number(durationMinutes) || 10);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !symbol.trim() || submitting) return;
    await onCreate({
      name: name.trim(),
      symbol: symbol.trim().toUpperCase().slice(0, 10),
      tagline:
        tagline.trim() ||
        'Sniper-free BlindPool fair launch. 50% seeded directly into Flap V2 Pool (LP burned), 50% pro-rata to blind bidders.',
      targetRaiseBnb: targetNum,
      maxBidPerWalletBnb: capNum,
      durationMinutes: durNum,
    });
    setName('');
    setSymbol('');
    setTagline('');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14112b]/65 p-4">
      <div className="paper-card-strong w-full max-w-lg p-6">
        <div className="flex items-start justify-between border-b border-[#efeef6] pb-3.5">
          <div>
            <h2 className="text-lg font-bold text-[#14112b]">
              {mode === 'live' ? 'Launch Live on BSC Testnet + Flap' : 'Create a BlindPool Launch (Demo)'}
            </h2>
            <p className="text-xs text-[#57546e]">
              {mode === 'live'
                ? 'Mines a real Flap 0x...7777 vanity salt and locks it on Flap Direct Launch Portal (0.005 tBNB fee).'
                : 'Simulates a Zama FHE BlindPool Launcher settling directly into Flap Pool Launch.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-[4px] p-1.5 text-[#57546e] hover:bg-[#f4f3f9] hover:text-[#14112b] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14112b]">Token Name</label>
              <input
                type="text"
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ShadowDoge"
                className="w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14112b]">Symbol</label>
              <input
                type="text"
                required
                maxLength={10}
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="SHAD"
                className="font-mono-code w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14112b]">Short Description (Optional)</label>
            <input
              type="text"
              maxLength={140}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fair community launch — zero block-0 snipers"
              className="w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14112b]">Target LP (BNB)</label>
              <input
                type="number"
                step="0.005"
                min="0.005"
                value={targetRaiseBnb}
                onChange={(e) => setTargetRaiseBnb(e.target.value)}
                className="font-mono-code w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14112b]">Max / Wallet</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={maxBidPerWalletBnb}
                onChange={(e) => setMaxBidPerWalletBnb(e.target.value)}
                className="font-mono-code w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14112b]">Window (Min)</label>
              <input
                type="number"
                min="2"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="font-mono-code w-full rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-2 text-sm text-[#14112b] outline-none focus:border-[#4c22b8]"
              />
            </div>
          </div>

          <div className="rounded-[4px] border border-[#0b6b4a]/30 bg-[#e6f4ee] p-3.5 text-xs text-[#14112b] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#0b6b4a]">
              <ShieldCheck className="h-4 w-4" />
              Flap Pool Launch Settlement (1,000,000 Supply)
            </div>
            <p>• 500,000 {symbol || 'TOKEN'} + {targetNum} BNB → Flap V2 DEX Pool (LP burned atomically)</p>
            <p>• 500,000 {symbol || 'TOKEN'} → Pro-rata to blind bidders (stealth claimable)</p>
            <p>• Max {capNum} BNB per wallet enforced homomorphically via Zama FHE</p>
            {mode === 'live' && (
              <p className="font-semibold text-[#4c22b8]">
                • Requires MetaMask on BSC Testnet + 0.005 tBNB Flap salt-lock fee
              </p>
            )}
          </div>

          {progressText && (
            <div className="flex items-center gap-2 rounded-[4px] border border-[#4c22b8]/30 bg-[#ece8fb] px-3 py-2 text-xs font-medium text-[#4c22b8]">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>{progressText}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
            {submitting
              ? 'Deploying to BSC Testnet...'
              : mode === 'live'
                ? 'Mine 0x7777 Salt & Deploy Live Launch'
                : 'Launch BlindPool Window'}
          </button>
        </form>
      </div>
    </div>
  );
}
