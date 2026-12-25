import { type Address } from 'viem';

export const BSC_TESTNET = {
  chainId: 97,
  chainIdHex: '0x61',
  name: 'BNB Smart Chain Testnet',
  rpcUrl: 'https://bsc-testnet-rpc.publicnode.com',
  fallbackRpcUrl: 'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
  explorerUrl: 'https://testnet.bscscan.com',
  nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 },
  zamaRelayerUrl: 'https://relayer.testnet.zama.org',
  flapPortal: '0x000042108465206185A077Edc3F3fd2b49060000' as Address,
  flapGuardian: '0x00004d58290854c5E9880F4b5B1993c6Ad8b0000' as Address,
  zamaAcl: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36' as Address,
  zamaCoprocessor: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08' as Address,
  zamaKmsVerifier: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB' as Address,
  zamaCUsdcMock: '0xbD875FBC6048461f703691793049Da082CeF9e78' as Address,
} as const;

export const DEPLOYED_ADDRESSES = {
  cBNB: (process.env.NEXT_PUBLIC_CBNB_ADDRESS || '0xb4b227ef70bc37a12310412b0884f1b9d635ee16') as Address,
  factory: (process.env.NEXT_PUBLIC_FACTORY_ADDRESS || '0x97375cabd8b9ddcaadd9cbeec35f59e02564a706') as Address,
  beaconImplementation: '0xfD60D3B163de5Cce9f17f0524520c81BB362F452' as Address,
};

export const CBNB_RATE = 10n ** 12n; // 1 cBNB unit = 0.000001 BNB (6 decimals)

export const CBNB_ABI = [
  {
    type: 'function',
    name: 'shield',
    stateMutability: 'payable',
    inputs: [{ name: 'to', type: 'address' }],
    outputs: [{ name: 'mintedUnits', type: 'uint64' }],
  },
  {
    type: 'function',
    name: 'setOperator',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'operator', type: 'address' },
      { name: 'until', type: 'uint48' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'isOperator',
    stateMutability: 'view',
    inputs: [
      { name: 'holder', type: 'address' },
      { name: 'operator', type: 'address' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'confidentialBalanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'requestUnshieldExternal',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'encryptedAmount', type: 'bytes32' },
      { name: 'inputProof', type: 'bytes' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [
      { name: 'requestId', type: 'uint256' },
      { name: 'burnedAmount', type: 'bytes32' },
    ],
  },
  {
    type: 'function',
    name: 'nextUnshieldRequestId',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'getUnshieldHandle',
    stateMutability: 'view',
    inputs: [{ name: 'requestId', type: 'uint256' }],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'finalizeUnshield',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'requestId', type: 'uint256' },
      { name: 'clearUnits', type: 'uint64' },
      { name: 'decryptionProof', type: 'bytes' },
    ],
    outputs: [],
  },
] as const;

export const FACTORY_ABI = [
  {
    type: 'function',
    name: 'factorySpecVersion',
    stateMutability: 'pure',
    inputs: [],
    outputs: [{ type: 'string' }],
  },
  {
    type: 'function',
    name: 'getLaunchCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'getLaunches',
    stateMutability: 'view',
    inputs: [
      { name: 'offset', type: 'uint256' },
      { name: 'limit', type: 'uint256' },
    ],
    outputs: [{ type: 'address[]' }],
  },
  {
    type: 'function',
    name: 'createDirectLaunch',
    stateMutability: 'payable',
    inputs: [
      {
        name: 'config',
        type: 'tuple',
        components: [
          { name: 'name', type: 'string' },
          { name: 'symbol', type: 'string' },
          { name: 'meta', type: 'string' },
          { name: 'salt', type: 'bytes32' },
          { name: 'targetRaiseUnits', type: 'uint64' },
          { name: 'maxBidPerWalletUnits', type: 'uint64' },
          { name: 'saleDuration', type: 'uint64' },
        ],
      },
    ],
    outputs: [{ name: 'launcher', type: 'address' }],
  },
] as const;

export const PORTAL_ABI = [
  {
    type: 'function',
    name: 'SALT_LOCK_FEE',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
] as const;

export const LAUNCHER_ABI = [
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'creator', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'state', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'bidderCount', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'targetRaiseUnits', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint64' }] },
  { type: 'function', name: 'maxBidPerWalletUnits', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint64' }] },
  { type: 'function', name: 'saleDeadline', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'revealedTotalUnits', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint64' }] },
  { type: 'function', name: 'token', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'pool', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'liquidityUnshieldRequestId', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'getEncryptedTotalCommitted', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  {
    type: 'function',
    name: 'getEncryptedBid',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'getEncryptedFilledUnits',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'hasBid',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'settlementPrepared',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'tokensClaimed',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'failedRefundClaimed',
    stateMutability: 'view',
    inputs: [{ name: 'bidder', type: 'address' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'placeBlindBid',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'encryptedBidUnits', type: 'bytes32' },
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [],
  },
  { type: 'function', name: 'closeBidding', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  {
    type: 'function',
    name: 'finalizeTotalAndPrepareLaunch',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'clearTotalUnits', type: 'uint64' },
      { name: 'decryptionProof', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'executeFlapLaunch',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'clearUnshieldedUnits', type: 'uint64' },
      { name: 'unshieldProof', type: 'bytes' },
    ],
    outputs: [],
  },
  { type: 'function', name: 'prepareMySettlement', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  {
    type: 'function',
    name: 'claimTokens',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'stealthRecipient', type: 'address' },
      { name: 'clearFilledUnits', type: 'uint64' },
      { name: 'decryptionProof', type: 'bytes' },
    ],
    outputs: [],
  },
  { type: 'function', name: 'claimFailedRefund', stateMutability: 'nonpayable', inputs: [], outputs: [] },
] as const;

export const LAUNCH_STATE_LABELS = [
  'Blind Bidding Open',
  'Verifying Total (KMS)',
  'Launching Flap Pool',
  'Pool Live — Claim Open',
  'Target Missed — Private Refund',
] as const;
