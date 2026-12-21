'use client';

import { ShieldCheck, EyeOff, Flame, UserCheck } from 'lucide-react';

const STEPS = [
  {
    step: '01',
    title: 'Shield BNB',
    desc: 'Wrap BNB into encrypted cBNB before a launch begins so onchain deposit sizes never leak your bid.',
    icon: ShieldCheck,
    badgeClass: 'bg-[#e6f4ee] text-[#0b6b4a] border-[#0b6b4a]/25',
  },
  {
    step: '02',
    title: 'Place Blind Bid',
    desc: 'Submit one encrypted bid via Zama FHE. Anti-whale caps run blindly onchain; bots see zero amounts.',
    icon: EyeOff,
    badgeClass: 'bg-[#ece8fb] text-[#4c22b8] border-[#4c22b8]/25',
  },
  {
    step: '03',
    title: 'Launch on Flap Pool',
    desc: 'When time closes, only total demand clears via KMS and exact target BNB launches a Flap V2 pool with LP burned.',
    icon: Flame,
    badgeClass: 'bg-[#fbf0dc] text-[#9a6110] border-[#9a6110]/25',
  },
  {
    step: '04',
    title: 'Stealth Claim',
    desc: 'Claim tokens to any fresh stealth address so copy-traders cannot link your wallet. Excess refunds privately.',
    icon: UserCheck,
    badgeClass: 'bg-[#fbe5e8] text-[#c8102e] border-[#c8102e]/25',
  },
];

export function HowItWorksStrip() {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.step} className="paper-card p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#efeef6] pb-2.5">
              <div className={`flex h-8 w-8 items-center justify-center rounded-[4px] border ${item.badgeClass}`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className="font-mono-code text-xs font-semibold text-[#57546e]">STEP {item.step}</span>
            </div>
            <h3 className="text-sm font-semibold text-[#14112b]">{item.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57546e]">{item.desc}</p>
          </div>
        );
      })}
    </section>
  );
}
