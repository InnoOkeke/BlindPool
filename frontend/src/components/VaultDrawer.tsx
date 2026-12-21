'use client';

import { useState } from 'react';
import { X, Lock, Unlock, Eye, EyeOff, ArrowDownUp } from 'lucide-react';

interface VaultDrawerProps {
  open: boolean;
  onClose: () => void;
  publicBnbBalance: number;
  shieldedBalanceBnb: number;
  balanceDecrypted: boolean;
  onToggleDecrypt: () => void;
  onShield: (amountBnb: number) => void;
  onUnshield: (amountBnb: number) => void;
}

export function VaultDrawer({
  open,
  onClose,
  publicBnbBalance,
  shieldedBalanceBnb,
  balanceDecrypted,
  onToggleDecrypt,
  onShield,
  onUnshield,
}: VaultDrawerProps) {
  const [tab, setTab] = useState<'shield' | 'unshield'>('shield');
  const [amount, setAmount] = useState('1.0');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const num = Number(amount) || 0;

  function handleAction(e: React.FormEvent) {
    e.preventDefault();
    if (num <= 0) return;
    if (tab === 'shield') {
      if (num > publicBnbBalance) {
        setFeedback('Amount exceeds your available BNB balance.');
        return;
      }
      onShield(num);
      setFeedback(`Shielded ${num.toFixed(2)} BNB into encrypted cBNB. Your balance is now hidden onchain.`);
    } else {
      if (num > shieldedBalanceBnb) {
        setFeedback('Amount exceeds your shielded cBNB balance.');
        return;
      }
      onUnshield(num);
      setFeedback(`Verified unshield of ${num.toFixed(2)} cBNB -> ${num.toFixed(2)} BNB via Zama KMS proof.`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0d111a] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Shielded cBNB Vault</h2>
            <p className="text-xs text-slate-400">
              Pre-shield BNB once so your deposit never reveals your bid size.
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

        {/* Balance Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/8 bg-[#121724] p-3.5">
            <p className="text-[11px] text-slate-400">Public BNB</p>
            <p className="font-mono-code mt-1 text-base font-bold text-white">{publicBnbBalance.toFixed(3)} BNB</p>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-emerald-300">Encrypted cBNB</p>
              <button
                type="button"
                onClick={onToggleDecrypt}
                className="text-emerald-300 hover:text-white"
                title="Toggle Zama userDecrypt visibility"
              >
                {balanceDecrypted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="font-mono-code mt-1 text-base font-bold text-emerald-300">
              {balanceDecrypted ? `${shieldedBalanceBnb.toFixed(3)} cBNB` : '••••••••'}
            </p>
          </div>
        </div>

        {/* Shield / Unshield Switch */}
        <div className="mt-5 grid grid-cols-2 rounded-xl border border-white/10 bg-[#080a0f] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('shield');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'shield' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            Shield (BNB → cBNB)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('unshield');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'unshield' ? 'bg-[#f0b90b]/20 text-[#f0b90b]' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Unlock className="h-3.5 w-3.5" />
            Unshield (cBNB → BNB)
          </button>
        </div>

        <form onSubmit={handleAction} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              {tab === 'shield' ? 'Amount of BNB to Shield' : 'Amount of cBNB to Unshield'}
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#080a0f] px-3.5 py-2.5">
              <input
                type="number"
                step="0.1"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono-code w-full bg-transparent text-lg font-semibold text-white outline-none"
              />
              <span className="font-mono-code text-xs font-semibold text-slate-400">
                {tab === 'shield' ? 'BNB' : 'cBNB'}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
              tab === 'shield'
                ? 'bg-emerald-500 text-[#06130e] hover:bg-emerald-400'
                : 'bg-[#f0b90b] text-[#080a0f] hover:bg-[#f7c933]'
            }`}
          >
            <ArrowDownUp className="h-4 w-4" />
            {tab === 'shield' ? `Shield ${num.toFixed(2)} BNB` : `Unshield ${num.toFixed(2)} cBNB`}
          </button>
        </form>

        {feedback && (
          <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {feedback}
          </div>
        )}

        <div className="mt-auto rounded-xl border border-white/8 bg-[#121724] p-3.5 text-[11px] leading-relaxed text-slate-400">
          <strong className="text-slate-200">Why cBNB uses 6 decimals:</strong> 1 cBNB unit = 0.000001 BNB
          (1e12 wei), allowing Zama <span className="font-mono-code">euint64</span> ciphertexts to hold up to
          18.4 trillion BNB with zero overflow risk.
        </div>
      </div>
    </div>
  );
}
