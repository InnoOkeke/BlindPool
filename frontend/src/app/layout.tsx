import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BlindPool — Sniper-Proof Token Launches on BNB Chain',
  description:
    'Launch and buy tokens on BNB Chain without snipers or copy-traders. Encrypted bidding via Zama FHE, liquidity seeded directly to Flap Pool Launch.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f7f7fa] text-[#14112b]">
        {children}
      </body>
    </html>
  );
}
