import { createPublicClient, http, zeroHash, type Address, type Hex } from 'viem';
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

/**
 * Fetches a Zama KMS-signed public decryption proof for any handle marked
 * publicly decryptable on BSC Testnet (used for closing auction, unshielding, and claiming).
 */
export async function publicDecryptUint64WithProof(handle: Hex): Promise<{
  clearUnits: bigint;
  decryptionProof: Hex;
}> {
  if (!handle || handle === zeroHash) {
    throw new Error('No encrypted ciphertext handle found onchain yet.');
  }
  const client = await getBrowserFhevmClient();
  const res = await client.decryptPublicValuesWithSignatures({
    encryptedValues: [handle],
  });

  const first = res.clearValues?.[0];
  const rawVal = typeof first === 'bigint' ? first : first?.value;
  if (rawVal === undefined || rawVal === null) {
    throw new Error('Zama KMS relayer did not return a cleartext value yet. Wait a few seconds and retry.');
  }

  return {
    clearUnits: BigInt(rawVal),
    decryptionProof: res.checkSignaturesArgs.decryptionProof as Hex,
  };
}

/**
 * Privately decrypts a user-owned euint64 handle (cBNB balance or personal blind bid)
 * using MetaMask EIP-712 permit signing + Zama BSC Testnet relayer.
 */
export async function userDecryptUint64(params: {
  handle: Hex;
  contractAddress: Address;
  userAddress: Address;
  walletClient: any;
}): Promise<bigint> {
  if (!params.handle || params.handle === zeroHash) {
    return 0n;
  }
  const client = await getBrowserFhevmClient();
  const transportKeyPair = await client.generateTransportKeyPair();
  const startTimestamp = Math.floor(Date.now() / 1000);

  let signedPermit: any;
  try {
    signedPermit = await client.signUnifiedDecryptionPermit({
      contractAddresses: [params.contractAddress],
      startTimestamp,
      durationSeconds: 3600,
      signerAddress: params.userAddress,
      signer: params.walletClient,
      transportKeyPair,
    });
  } catch {
    signedPermit = await client.signLegacyDecryptionPermit({
      contractAddresses: [params.contractAddress],
      startTimestamp,
      durationDays: 1,
      signerAddress: params.userAddress,
      signer: params.walletClient,
      transportKeyPair,
    });
  }

  const decrypted = await client.decryptValue({
    encryptedValue: params.handle,
    contractAddress: params.contractAddress,
    transportKeyPair,
    signedPermit,
  });

  const val = typeof decrypted === 'bigint' ? decrypted : decrypted?.value;
  return BigInt(val ?? 0n);
}
