export type LaunchPhase = 'BIDDING' | 'CLEARING' | 'LAUNCHED' | 'FAILED';

export interface SimulatedBidder {
  id: string;
  label: string;
  wallet: string;
  bidBnb: number;
  ciphertextHandle: string;
  isUser?: boolean;
  settled?: boolean;
  claimed?: boolean;
  stealthWallet?: string;
  refundedBnb?: number;
  tokensReceived?: number;
}

export interface BlindPoolLaunchItem {
  id: string;
  address: string;
  name: string;
  symbol: string;
  tagline: string;
  creator: string;
  targetRaiseBnb: number;
  maxBidPerWalletBnb: number;
  durationMinutes: number;
  endsInMinutes: number;
  phase: LaunchPhase;
  totalSupply: number; // 1,000,000
  bidders: SimulatedBidder[];
  revealedTotalBnb: number | null;
  tokenAddress: string | null;
  poolAddress: string | null;
  encryptedTotalHandle: string;
  isLiveOnchain?: boolean;
  /** Exact Solidity enum LaunchState: 0=BIDDING, 1=REVEALING_TOTAL, 2=UNSHIELDING_LIQUIDITY, 3=LAUNCHED, 4=FAILED */
  onchainState?: number;
  saleDeadlineSec?: number;
  liquidityUnshieldRequestId?: bigint;
  userSettlementPrepared?: boolean;
  userTokensClaimed?: boolean;
  userFailedRefundClaimed?: boolean;
  userEncryptedBidHandle?: string;
  userEncryptedFilledHandle?: string;
}

export function makeFakeHandle(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ (seed.charCodeAt(i) + i), 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `0x${part1}${part2}${part1}${part2}euint64`;
}

export function makeShortAddress(seed: string): string {
  const hex = makeFakeHandle(seed).replace('euint64', '').slice(0, 42);
  return hex.padEnd(42, '7');
}

export const INITIAL_SANDBOX_LAUNCHES: BlindPoolLaunchItem[] = [
  {
    id: 'blindcat',
    address: '0x71B4...F902',
    name: 'BlindCat',
    symbol: 'BCAT',
    tagline: 'Community meme launch with zero block-0 snipers. 50% seeded to Flap V2 LP (burned), 50% to blind bidders.',
    creator: '0x4a29...88E1',
    targetRaiseBnb: 2.0,
    maxBidPerWalletBnb: 1.5,
    durationMinutes: 60,
    endsInMinutes: 18,
    phase: 'BIDDING',
    totalSupply: 1_000_000,
    bidders: [
      {
        id: 'b1',
        label: 'Early Whale #1',
        wallet: '0x91c3...42A0',
        bidBnb: 1.5,
        ciphertextHandle: makeFakeHandle('bcat-whale-1'),
      },
      {
        id: 'b2',
        label: 'Community Trader #2',
        wallet: '0x3eF8...19B4',
        bidBnb: 1.1,
        ciphertextHandle: makeFakeHandle('bcat-trader-2'),
      },
    ],
    revealedTotalBnb: null,
    tokenAddress: null,
    poolAddress: null,
    encryptedTotalHandle: makeFakeHandle('bcat-total-encrypted'),
  },
  {
    id: 'hushai',
    address: '0xA03E...7777',
    name: 'HushAgent',
    symbol: 'HUSH',
    tagline: 'Privacy-native BNB Chain AI agent token. Uniform pro-rata launch with stealth claiming enabled.',
    creator: '0x8d11...C04F',
    targetRaiseBnb: 5.0,
    maxBidPerWalletBnb: 2.0,
    durationMinutes: 120,
    endsInMinutes: 64,
    phase: 'BIDDING',
    totalSupply: 1_000_000,
    bidders: [
      {
        id: 'h1',
        label: 'Builder #1',
        wallet: '0x55a1...8F22',
        bidBnb: 1.8,
        ciphertextHandle: makeFakeHandle('hush-1'),
      },
      {
        id: 'h2',
        label: 'Trader #2',
        wallet: '0x77b9...3D11',
        bidBnb: 1.2,
        ciphertextHandle: makeFakeHandle('hush-2'),
      },
      {
        id: 'h3',
        label: 'Fund #3',
        wallet: '0x12d0...9A8C',
        bidBnb: 0.9,
        ciphertextHandle: makeFakeHandle('hush-3'),
      },
    ],
    revealedTotalBnb: null,
    tokenAddress: null,
    poolAddress: null,
    encryptedTotalHandle: makeFakeHandle('hush-total-encrypted'),
  },
  {
    id: 'veilbnb',
    address: '0xE882...4B10',
    name: 'VeilMeme',
    symbol: 'VEIL',
    tagline: 'Completed sniper-free launch (2.4x oversubscribed). Live Flap V2 DEX pool with burned LP.',
    creator: '0x2f90...61D7',
    targetRaiseBnb: 2.0,
    maxBidPerWalletBnb: 1.0,
    durationMinutes: 60,
    endsInMinutes: 0,
    phase: 'LAUNCHED',
    totalSupply: 1_000_000,
    bidders: [
      {
        id: 'v1',
        label: 'Bidder #1',
        wallet: '0x61a0...E910',
        bidBnb: 1.0,
        ciphertextHandle: makeFakeHandle('veil-1'),
        settled: true,
        claimed: true,
        stealthWallet: '0xF912...00A4',
        refundedBnb: 0.5833,
        tokensReceived: 104166,
      },
      {
        id: 'v2',
        label: 'Bidder #2',
        wallet: '0x88c4...2B31',
        bidBnb: 1.0,
        ciphertextHandle: makeFakeHandle('veil-2'),
        settled: true,
        claimed: true,
        stealthWallet: '0xD401...99C2',
        refundedBnb: 0.5833,
        tokensReceived: 104166,
      },
      {
        id: 'v3',
        label: 'Bidder #3',
        wallet: '0x42e7...7C55',
        bidBnb: 1.0,
        ciphertextHandle: makeFakeHandle('veil-3'),
      },
      {
        id: 'v4',
        label: 'Bidder #4',
        wallet: '0x19f3...5A18',
        bidBnb: 0.9,
        ciphertextHandle: makeFakeHandle('veil-4'),
      },
      {
        id: 'v5',
        label: 'Bidder #5',
        wallet: '0x7c81...3E40',
        bidBnb: 0.9,
        ciphertextHandle: makeFakeHandle('veil-5'),
      },
    ],
    revealedTotalBnb: 4.8,
    tokenAddress: '0x4891...7777',
    poolAddress: '0x99A0...F21B',
    encryptedTotalHandle: makeFakeHandle('veil-total-encrypted'),
  },
];

export function computeProRataFill(bidBnb: number, targetRaiseBnb: number, totalCommittedBnb: number) {
  if (totalCommittedBnb <= 0 || totalCommittedBnb < targetRaiseBnb) {
    return { filledBnb: 0, refundBnb: bidBnb, tokens: 0 };
  }
  const filledBnb = Number(((bidBnb * targetRaiseBnb) / totalCommittedBnb).toFixed(6));
  const refundBnb = Number(Math.max(0, bidBnb - filledBnb).toFixed(6));
  const tokens = Math.floor((filledBnb / targetRaiseBnb) * 500_000);
  return { filledBnb, refundBnb, tokens };
}
