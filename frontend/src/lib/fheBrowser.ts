import { createPublicClient, http, type Address, type Hex } from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';
import { bscTestnetPublicClient } from './wallet';

let fhevmClientPromise: Promise<any> | null = null;

async function getBrowserFhevmClient() {
  if (!fhevmClientPromise) {
    fhevmClientPromise = (async () => {
      const [{ setFhevmRuntimeConfig, initFhevmRuntime, createFhevmClient }, { bscTestnet, sepolia }] =
        await Promise.all([import('@fhevm/sdk/viem'), import('@fhevm/sdk/chains')]);

      setFhevmRuntimeConfig({ singleThread: true });
      await initFhevmRuntime();

      const sepoliaClient = createPublicClient({
        chain: viemSepolia,
        transport: http('https://ethereum-sepolia-rpc.publicnode.com'),
      });

      return createFhevmClient({
        publicClient: bscTestnetPublicClient as any,
        chain: bscTestnet,
        options: {
          keyVerification: {
            chain: sepolia,
            client: sepoliaClient as any,
          },
        },
      });
    })();
  }
  return fhevmClientPromise;
}

/**
 * Encrypts a microBNB uint64 amount client-side via Zama @fhevm/sdk/viem
 * and generates a ZK input proof via Zama's live BSC Testnet relayer.
 */
export async function encryptBidUnitsForBscTestnet(params: {
  units: bigint;
  contractAddress: Address;
  userAddress: Address;
}): Promise<{ externalHandle: Hex; inputProof: Hex }> {
  const client = await getBrowserFhevmClient();
  const encrypted = await client.encryptValue({
    value: { type: 'euint64', value: params.units },
    contractAddress: params.contractAddress,
    userAddress: params.userAddress,
  });

  const externalHandle = (
    typeof encrypted.encryptedValue === 'string'
      ? encrypted.encryptedValue
      : encrypted.encryptedValue?.handle ?? encrypted.encryptedValue?.externalHandle
  ) as Hex;

  if (!externalHandle) {
    throw new Error('Zama SDK returned an empty ciphertext handle.');
  }

  return {
    externalHandle,
    inputProof: encrypted.inputProof as Hex,
  };
}
