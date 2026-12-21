import { zeroAddress, zeroHash, type Address } from 'viem';
import { BSC_TESTNET, DEPLOYED_ADDRESSES, FACTORY_ABI, LAUNCHER_ABI, PORTAL_ABI } from './contracts';
import { type BlindPoolLaunchItem, type LaunchPhase } from './simulator';
import { bscTestnetPublicClient, shortenAddress } from './wallet';

function mapOnchainState(stateNum: number): LaunchPhase {
  if (stateNum === 0) return 'BIDDING';
  if (stateNum === 1 || stateNum === 2) return 'CLEARING';
  if (stateNum === 3) return 'LAUNCHED';
  return 'FAILED';
}

/**
 * Reads all live BlindPool launches directly from BlindPoolLauncherFactory on BSC Testnet (Chain 97).
 */
export async function fetchLiveBscTestnetLaunches(connectedWallet?: Address | null): Promise<BlindPoolLaunchItem[]> {
  const count = await bscTestnetPublicClient.readContract({
    address: DEPLOYED_ADDRESSES.factory,
    abi: FACTORY_ABI,
    functionName: 'getLaunchCount',
  });

  if (count === 0n) return [];

  const addresses = await bscTestnetPublicClient.readContract({
    address: DEPLOYED_ADDRESSES.factory,
    abi: FACTORY_ABI,
    functionName: 'getLaunches',
    args: [0n, count > 25n ? 25n : count],
  });

  const nowSec = Math.floor(Date.now() / 1000);

  const items = await Promise.all(
    [...addresses].reverse().map(async (addr) => {
      const [
        name,
        symbol,
        creator,
        stateNum,
        bidderCount,
        targetRaiseUnits,
        maxBidPerWalletUnits,
        saleDeadline,
        revealedTotalUnits,
        token,
        pool,
        encryptedTotalHandle,
      ] = await Promise.all([
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'name' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'symbol' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'creator' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'state' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'bidderCount' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'targetRaiseUnits' }),
        bscTestnetPublicClient.readContract({
          address: addr,
          abi: LAUNCHER_ABI,
          functionName: 'maxBidPerWalletUnits',
        }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'saleDeadline' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'revealedTotalUnits' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'token' }),
        bscTestnetPublicClient.readContract({ address: addr, abi: LAUNCHER_ABI, functionName: 'pool' }),
        bscTestnetPublicClient.readContract({
          address: addr,
          abi: LAUNCHER_ABI,
          functionName: 'getEncryptedTotalCommitted',
        }),
      ]);

      const phase = mapOnchainState(Number(stateNum));
      const remainingSec = Math.max(0, Number(saleDeadline) - nowSec);
      const endsInMinutes = Math.ceil(remainingSec / 60);
      const targetRaiseBnb = Number(targetRaiseUnits) / 1_000_000;
      const maxBidPerWalletBnb = Number(maxBidPerWalletUnits) / 1_000_000;
      const revealedTotalBnb = revealedTotalUnits > 0n ? Number(revealedTotalUnits) / 1_000_000 : null;

      // Build onchain bidder list placeholder entries (exact count from chain; amounts remain encrypted!)
      const bidders = [];
      let userHasBid = false;
      let userBidHandle: string = zeroHash;

      if (connectedWallet) {
        try {
          userHasBid = await bscTestnetPublicClient.readContract({
            address: addr,
            abi: LAUNCHER_ABI,
            functionName: 'hasBid',
            args: [connectedWallet],
          });
          if (userHasBid) {
            userBidHandle = await bscTestnetPublicClient.readContract({
              address: addr,
              abi: LAUNCHER_ABI,
              functionName: 'getEncryptedBid',
              args: [connectedWallet],
            });
          }
        } catch {
          // ignore per-user read failure
        }
      }

      if (userHasBid && connectedWallet) {
        bidders.push({
          id: `live-user-${addr}`,
          label: 'You (Onchain)',
          wallet: shortenAddress(connectedWallet),
          bidBnb: 0, // Encrypted onchain — never exposed in plaintext!
          ciphertextHandle: userBidHandle,
          isUser: true,
        });
      }

      const otherCount = Math.max(0, Number(bidderCount) - (userHasBid ? 1 : 0));
      for (let i = 0; i < otherCount; i++) {
        bidders.push({
          id: `live-bidder-${addr}-${i}`,
          label: `Verified Onchain Bidder #${i + 1}`,
          wallet: 'Encrypted on BSC Testnet',
          bidBnb: 0,
          ciphertextHandle: encryptedTotalHandle,
        });
      }

      return {
        id: addr.toLowerCase(),
        address: addr,
        name,
        symbol,
        tagline: `Live BSC Testnet BlindPool launcher created by ${shortenAddress(creator)}. Salt locked on Flap Direct Launch Portal.`,
        creator: shortenAddress(creator),
        targetRaiseBnb,
        maxBidPerWalletBnb,
        durationMinutes: Math.max(endsInMinutes, 60),
        endsInMinutes,
        phase,
        totalSupply: 1_000_000,
        bidders,
        revealedTotalBnb,
        tokenAddress: token !== zeroAddress ? token : null,
        poolAddress: pool !== zeroAddress ? pool : null,
        encryptedTotalHandle,
        isLiveOnchain: true,
      } as BlindPoolLaunchItem;
    }),
  );

  return items;
}

export async function fetchFlapSaltLockFee(): Promise<bigint> {
  return bscTestnetPublicClient.readContract({
    address: BSC_TESTNET.flapPortal,
    abi: PORTAL_ABI,
    functionName: 'SALT_LOCK_FEE',
  });
}
