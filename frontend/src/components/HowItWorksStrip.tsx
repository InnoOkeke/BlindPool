'use client';

import { ShieldCheck, EyeOff, Flame, UserCheck } from 'lucide-react';

const STEPS = [
  {
    step: '01',
    title: 'Shield BNB',
    desc: 'Wrap BNB into private cBNB before any launch starts so bots cannot track how much capital you bring.',
    icon: ShieldCheck,
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    step: '02',
    title: 'Place Blind Bid',
    desc: 'Submit 1 encrypted bid with Zama FHE. Nobody sees your bid size or total demand while the window is open.',
    icon: EyeOff,
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  {
    step: '03',
    title: 'Fair Clear & Launch',
    desc: 'When time ends, everyone clears at the exact same fair price and Flap launches the DEX pool with LP burned.',
    icon: Flame,
    accent: 'text-[#f0b90b] bg-[#f0b90b]/10 border-[#f0b90b]/20',
  },
  {
    step: '04',
    title: 'Stealth Claim',
    desc: 'Claim your tokens to any fresh wallet address (zero copy-trading). Oversubscribed BNB refunds privately.',
    icon: UserCheck,
    accent: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
];

export function HowItWorksStrip() {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.step}
            className="glass-card rounded-2xl p-4 transition hover:border-white/15"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${item.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className="font-mono-code text-xs font-semibold text-slate-500">STEP {item.step}</span>
            </div>
            <h3 className="text-sm font-semibold text-white">{item.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
          </div>
        );
      })}
    </section>
  );
}
