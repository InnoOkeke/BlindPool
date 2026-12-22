import { createPublicClient, createWalletClient, custom, fallback, formatEther, http, type Address } from 'viem';
import { bscTestnet } from 'viem/chains';
import { BSC_TESTNET } from './contracts';

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

export const bscTestnetPublicClient = createPublicClient({
  chain: bscTestnet,
  transport: fallback([http(BSC_TESTNET.rpcUrl), http(BSC_TESTNET.fallbackRpcUrl)]),
});

export async function addCleanBscTestnetRpc(): Promise<void> {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No Web3 wallet detected.');
  }
  await window.ethereum.request({
    method: 'wallet_addEthereumChain',
    params: [
      {
        chainId: BSC_TESTNET.chainIdHex,
        chainName: BSC_TESTNET.name,
        nativeCurrency: BSC_TESTNET.nativeCurrency,
        rpcUrls: [BSC_TESTNET.rpcUrl, BSC_TESTNET.fallbackRpcUrl],
        blockExplorerUrls: [BSC_TESTNET.explorerUrl],
      },
    ],
  });
}

export async function connectInjectedWallet(): Promise<{
  address: Address;
  chainId: number;
  balanceBnb: string;
}> {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No Web3 wallet detected. Install MetaMask or Rabby, or use Interactive Demo mode.');
  }

  const accounts = (await window.ethereum.request({
    method: 'eth_requestAccounts',
  })) as Address[];

  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet connection rejected.');
  }

  // Ensure wallet is on BSC Testnet (Chain ID 97)
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_TESTNET.chainIdHex }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await addCleanBscTestnetRpc();
    }
  }

  const chainHex = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
  const chainId = parseInt(chainHex, 16);
  const address = accounts[0];

  let balanceBnb = '0.0000';
  try {
    const raw = await bscTestnetPublicClient.getBalance({ address });
    balanceBnb = Number(formatEther(raw)).toFixed(4);
  } catch {
    balanceBnb = '0.0000';
  }

  return { address, chainId, balanceBnb };
}

export function getInjectedWalletClient(account: Address) {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No Web3 wallet detected.');
  }
  return createWalletClient({
    account,
    chain: bscTestnet,
    transport: custom(window.ethereum),
  });
}

export function formatWalletError(err: unknown, fallbackMessage: string): string {
  const msg = err instanceof Error ? err.message : String(err || fallbackMessage);
  if (msg.includes('zan.top') || msg.includes('eth_sendRawTransaction')) {
    return 'Your wallet is using a restricted BSC Testnet RPC (api.zan.top) that blocks sending transactions. Open your wallet Network Settings → BNB Smart Chain Testnet → change RPC URL to https://bsc-testnet-rpc.publicnode.com (free, no signup) and retry.';
  }
  return msg || fallbackMessage;
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
