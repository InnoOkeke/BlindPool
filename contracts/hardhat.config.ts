import 'dotenv/config';
import fhevmPlugin from '@fhevm/hardhat-plugin-v3';
import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { defineConfig } from 'hardhat/config';
import { bytesToHex } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';

const bscTestnetRpc = process.env.BSC_TESTNET_RPC_URL || 'https://bsc-testnet-dataseed.bnbchain.org';

function resolveDeployerAccounts(): `0x${string}`[] {
  const raw = (process.env.DEPLOYER_PRIVATE_KEY || process.env.DEPLOYER_MNEMONIC || '').trim().replace(/^["']|["']$/g, '');
  if (!raw) return [];

  // Raw 32-byte hex private key (with or without 0x)
  const hexCandidate = raw.startsWith('0x') ? raw : `0x${raw}`;
  if (/^0x[0-9a-fA-F]{64}$/.test(hexCandidate)) {
    return [hexCandidate as `0x${string}`];
  }

  // 12-word or 24-word BIP-39 seed phrase (derives standard m/44'/60'/0'/0/0 account #0)
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length >= 12) {
    const account = mnemonicToAccount(words.join(' '));
    const privKeyBytes = account.getHdKey().privateKey;
    if (privKeyBytes) {
      return [bytesToHex(privKeyBytes)];
    }
  }

  return [];
}

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin],
  solidity: {
    profiles: {
      default: {
        version: '0.8.27',
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
          viaIR: true,
        },
      },
      production: {
        version: '0.8.27',
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
          viaIR: true,
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: 'edr-simulated',
      chainType: 'l1',
    },
    localhost: {
      type: 'http',
      chainType: 'l1',
      chainId: 31337,
      url: 'http://127.0.0.1:8545',
    },
    bscTestnet: {
      type: 'http',
      chainType: 'l1',
      chainId: 97,
      url: bscTestnetRpc,
      accounts: resolveDeployerAccounts(),
    },
  },
});
