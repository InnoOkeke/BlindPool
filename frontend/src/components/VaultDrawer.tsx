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
      setFeedback(`Verified unshield of ${num.toFixed(2)} cBNB → ${num.toFixed(2)} BNB via Zama KMS proof.`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#14112b]/65">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#dcd9e8] bg-white p-6">
        <div className="flex items-start justify-between border-b border-[#efeef6] pb-3.5">
          <div>
            <h2 className="text-lg font-bold text-[#14112b]">Shielded cBNB Vault</h2>
            <p className="text-xs text-[#57546e]">
              Pre-shield BNB once so your deposit never reveals your bid size.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] p-1.5 text-[#57546e] hover:bg-[#f4f3f9] hover:text-[#14112b]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Balances */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3.5">
            <p className="font-mono-code text-[10px] font-semibold uppercase text-[#57546e]">Public BNB</p>
            <p className="font-mono-code mt-1 text-base font-bold text-[#14112b]">{publicBnbBalance.toFixed(3)} BNB</p>
          </div>
          <div className="rounded-[4px] border border-[#0b6b4a]/30 bg-[#e6f4ee] p-3.5">
            <div className="flex items-center justify-between">
              <p className="font-mono-code text-[10px] font-semibold uppercase text-[#0b6b4a]">Encrypted cBNB</p>
              <button
                type="button"
                onClick={onToggleDecrypt}
                className="text-[#0b6b4a] hover:text-[#14112b]"
                title="Toggle Zama userDecrypt visibility"
              >
                {balanceDecrypted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="font-mono-code mt-1 text-base font-bold text-[#0b6b4a]">
              {balanceDecrypted ? `${shieldedBalanceBnb.toFixed(3)} cBNB` : '••••••••'}
            </p>
          </div>
        </div>

        {/* Shield / Unshield Switch */}
        <div className="mt-5 grid grid-cols-2 rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('shield');
              setFeedback(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-[3px] py-2 text-xs font-semibold transition ${
              tab === 'shield' ? 'bg-white text-[#0b6b4a] border border-[#dcd9e8]' : 'text-[#57546e] hover:text-[#14112b]'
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
            className={`flex items-center justify-center gap-1.5 rounded-[3px] py-2 text-xs font-semibold transition ${
              tab === 'unshield'
                ? 'bg-white text-[#4c22b8] border border-[#dcd9e8]'
                : 'text-[#57546e] hover:text-[#14112b]'
            }`}
          >
            <Unlock className="h-3.5 w-3.5" />
            Unshield (cBNB → BNB)
          </button>
        </div>

        <form onSubmit={handleAction} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#14112b]">
              {tab === 'shield' ? 'Amount of BNB to Shield' : 'Amount of cBNB to Unshield'}
            </label>
            <div className="flex items-center gap-2 rounded-[4px] border border-[#14112b] bg-white px-3.5 py-2.5 focus-within:border-[#4c22b8]">
              <input
                type="number"
                step="0.1"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono-code w-full bg-transparent text-lg font-bold text-[#14112b] outline-none"
              />
              <span className="font-mono-code text-xs font-bold text-[#57546e]">
                {tab === 'shield' ? 'BNB' : 'cBNB'}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className={`flex w-full items-center justify-center gap-2 rounded-[4px] px-5 py-3 text-sm font-semibold text-white transition ${
              tab === 'shield' ? 'bg-[#0b6b4a] hover:bg-[#08543a]' : 'bg-[#4c22b8] hover:bg-[#3b1a92]'
            }`}
          >
            <ArrowDownUp className="h-4 w-4" />
            {tab === 'shield' ? `Shield ${num.toFixed(2)} BNB` : `Unshield ${num.toFixed(2)} cBNB`}
          </button>
        </form>

        {feedback && (
          <div className="mt-4 rounded-[4px] border border-[#0b6b4a]/30 bg-[#e6f4ee] p-3 text-xs font-medium text-[#0b6b4a]">
            {feedback}
          </div>
        )}

        <div className="mt-auto rounded-[4px] border border-[#dcd9e8] bg-[#f4f3f9] p-3.5 text-[11px] leading-relaxed text-[#57546e]">
          <strong className="text-[#14112b]">Why cBNB uses 6 decimals:</strong> 1 cBNB unit = 0.000001 BNB (1e12 wei),
          allowing Zama <span className="font-mono-code">euint64</span> ciphertexts to hold up to 18.4 trillion BNB with
          zero overflow risk.
        </div>
      </div>
    </div>
  );
}
