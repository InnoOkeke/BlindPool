import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BlindPool — Sniper-Proof Confidential Token Launchpad on BNB Chain',
  description:
    'Launch and buy tokens on BNB Chain without snipers or copy-traders. Powered by Zama FHE encrypted bidding and Flap Pool Launch.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#080a0f] text-[#f3f5f8] selection:bg-[#f0b90b]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
