'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Lock,
  Shield,
  Users,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { formatEther, parseEther, type Address, type Hex } from 'viem';
import { Navbar } from '@/components/Navbar';
import { HowItWorksStrip } from '@/components/HowItWorksStrip';
import { LaunchRoom } from '@/components/LaunchRoom';
import { CreateLaunchModal } from '@/components/CreateLaunchModal';
import { VaultDrawer } from '@/components/VaultDrawer';
import {
  BSC_TESTNET,
  CBNB_ABI,
  DEPLOYED_ADDRESSES,
  FACTORY_ABI,
  LAUNCHER_ABI,
} from '@/lib/contracts';
import {
  encryptBidUnitsForBscTestnet,
  publicDecryptUint64WithProof,
  userDecryptUint64,
} from '@/lib/fheBrowser';
import { mineFlapVanitySaltInBrowser } from '@/lib/flapSalt';
import { fetchFlapSaltLockFee, fetchLiveBscTestnetLaunches } from '@/lib/liveChain';
import {
  INITIAL_SANDBOX_LAUNCHES,
  type BlindPoolLaunchItem,
  computeProRataFill,
  makeFakeHandle,
  makeShortAddress,
} from '@/lib/simulator';
import {
  addCleanBscTestnetRpc,
  bscTestnetPublicClient,
  connectInjectedWallet,
  formatWalletError,
  getInjectedWalletClient,
  shortenAddress,
} from '@/lib/wallet';

export default function BlindPoolHome() {
  const [mode, setMode] = useState<'demo' | 'live'>('live');
  const [demoLaunches, setDemoLaunches] = useState<BlindPoolLaunchItem[]>(INITIAL_SANDBOX_LAUNCHES);
  const [liveLaunches, setLiveLaunches] = useState<BlindPoolLaunchItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);
  const [selectedLaunchId, setSelectedLaunchId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'bidding' | 'launched'>('all');

  // Wallet & Vault state
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletBalanceStr, setWalletBalanceStr] = useState('0.0000');
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Live action status
  const [creatingLaunch, setCreatingLaunch] = useState(false);
  const [createProgress, setCreateProgress] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [decryptedBidsByLaunch, setDecryptedBidsByLaunch] = useState<Record<string, number>>({});

  // Vault state
  const [publicBnb, setPublicBnb] = useState(5.0);
  const [shieldedBnb, setShieldedBnb] = useState(0);
  const [balanceDecrypted, setBalanceDecrypted] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultStatus, setVaultStatus] = useState<string | null>(null);

  const [vaultOpen, setVaultOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const launches = mode === 'live' ? liveLaunches : demoLaunches;
  const activeWalletLabel = walletAddress ? shortenAddress(walletAddress) : '0xYou...DEMO';
  const selectedLaunch = launches.find((l) => l.id === selectedLaunchId) || null;

  const refreshLiveLaunches = useCallback(async (addr?: Address | null) => {
    setLoadingLive(true);
    try {
      const items = await fetchLiveBscTestnetLaunches(addr ?? null);
      setLiveLaunches(items);
      if (addr) {
        const rawBal = await bscTestnetPublicClient.getBalance({ address: addr });
        const fmt = Number(formatEther(rawBal)).toFixed(4);
        setWalletBalanceStr(fmt);
        setPublicBnb(Number(fmt));
      }
    } catch (err: unknown) {
      setWalletError(err instanceof Error ? err.message : 'Failed to load live BSC Testnet launches.');
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    void refreshLiveLaunches(walletAddress);
  }, [refreshLiveLaunches, walletAddress]);

  async function ensureConnectedWallet(): Promise<Address> {
    if (walletAddress) return walletAddress;
    const res = await connectInjectedWallet();
    setWalletAddress(res.address);
    setWalletBalanceStr(res.balanceBnb);
    setPublicBnb(Number(res.balanceBnb) || 0);
    return res.address;
  }

  async function handleConnectWallet() {
    setConnecting(true);
    setWalletError(null);
    try {
      const res = await connectInjectedWallet();
      setWalletAddress(res.address);
      setWalletBalanceStr(res.balanceBnb);
      setPublicBnb(Number(res.balanceBnb) || 0);
      setMode('live');
    } catch (err: unknown) {
      setWalletError(err instanceof Error ? err.message : 'Failed to connect wallet.');
    } finally {
      setConnecting(false);
    }
  }

  async function handleToggleDecryptVault() {
    if (mode === 'demo') {
      setBalanceDecrypted((v) => !v);
      return;
    }
    if (balanceDecrypted) {
      setBalanceDecrypted(false);
      return;
    }
    setVaultBusy(true);
    setVaultStatus('Sign EIP-712 Zama permit in MetaMask to privately decrypt your cBNB balance...');
    setWalletError(null);
    try {
      const account = await ensureConnectedWallet();
      const walletClient = getInjectedWalletClient(account);
      const handle = await bscTestnetPublicClient.readContract({
        address: DEPLOYED_ADDRESSES.cBNB,
        abi: CBNB_ABI,
        functionName: 'confidentialBalanceOf',
        args: [account],
      });
      const units = await userDecryptUint64({
        handle,
        contractAddress: DEPLOYED_ADDRESSES.cBNB,
        userAddress: account,
        walletClient,
      });
      setShieldedBnb(Number(units) / 1_000_000);
      setBalanceDecrypted(true);
      setVaultStatus(`Decrypted private balance: ${(Number(units) / 1_000_000).toFixed(4)} cBNB`);
    } catch (err: unknown) {
      setVaultStatus(null);
      setWalletError(err instanceof Error ? err.message : 'Failed to decrypt cBNB balance.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleShield(amount: number) {
    if (mode === 'live') {
      setVaultBusy(true);
      setVaultStatus('Confirm shield(tBNB → cBNB) in MetaMask...');
      setWalletError(null);
      try {
        const account = await ensureConnectedWallet();
        const walletClient = getInjectedWalletClient(account);
        const hash = await walletClient.writeContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'shield',
          args: [account],
          value: parseEther(amount.toString()),
        });
        setLastTxHash(hash);
        setVaultStatus('Waiting for BSC Testnet confirmation...');
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
        setShieldedBnb((b) => Number((b + amount).toFixed(6)));
        setBalanceDecrypted(true);
        setVaultStatus(`Shielded ${amount.toFixed(4)} tBNB into encrypted cBNB on BSC Testnet!`);
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setVaultStatus(null);
        setWalletError(formatWalletError(err, 'BSC Testnet shield transaction failed.'));
      } finally {
        setVaultBusy(false);
      }
      return;
    }
    setPublicBnb((b) => Math.max(0, Number((b - amount).toFixed(6))));
    setShieldedBnb((b) => Number((b + amount).toFixed(6)));
  }

  async function handleUnshield(amount: number) {
    if (mode === 'live') {
      setVaultBusy(true);
      setWalletError(null);
      try {
        const account = await ensureConnectedWallet();
        const walletClient = getInjectedWalletClient(account);
        const units = BigInt(Math.max(1, Math.round(amount * 1_000_000)));

        setVaultStatus('1/3 Encrypting unshield amount via Zama FHEVM SDK...');
        const { externalHandle, inputProof } = await encryptBidUnitsForBscTestnet({
          units,
          contractAddress: DEPLOYED_ADDRESSES.cBNB,
          userAddress: account,
        });

        setVaultStatus('2/3 Confirm requestUnshieldExternal() in MetaMask...');
        const reqTx = await walletClient.writeContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'requestUnshieldExternal',
          args: [externalHandle, inputProof, account],
        });
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash: reqTx });

        const reqId = await bscTestnetPublicClient.readContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'nextUnshieldRequestId',
        });
        const burnedHandle = await bscTestnetPublicClient.readContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'getUnshieldHandle',
          args: [reqId],
        });

        setVaultStatus('3/3 Fetching Zama KMS decryption proof & finalizing native tBNB release...');
        const { clearUnits, decryptionProof } = await publicDecryptUint64WithProof(burnedHandle);
        const finTx = await walletClient.writeContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'finalizeUnshield',
          args: [reqId, clearUnits, decryptionProof],
        });
        setLastTxHash(finTx);
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash: finTx });

        const releasedBnb = Number(clearUnits) / 1_000_000;
        setShieldedBnb((b) => Math.max(0, Number((b - releasedBnb).toFixed(6))));
        setVaultStatus(`Unshielded ${releasedBnb.toFixed(4)} cBNB → native tBNB via Zama KMS proof!`);
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setVaultStatus(null);
        setWalletError(formatWalletError(err, 'Live unshield failed.'));
      } finally {
        setVaultBusy(false);
      }
      return;
    }
    setShieldedBnb((b) => Math.max(0, Number((b - amount).toFixed(6))));
    setPublicBnb((b) => Number((b + amount).toFixed(6)));
  }

  async function handleCreateLaunch(data: {
    name: string;
    symbol: string;
    tagline: string;
    targetRaiseBnb: number;
    maxBidPerWalletBnb: number;
    durationMinutes: number;
  }) {
    if (mode === 'live') {
      setCreatingLaunch(true);
      setWalletError(null);
      try {
        const account = await ensureConnectedWallet();
        setCreateProgress('Mining Flap 0x...7777 vanity token salt in browser...');
        const { salt, predictedToken } = await mineFlapVanitySaltInBrowser(
          `${data.symbol}-${account}`,
          (n) => setCreateProgress(`Mining Flap 0x...7777 vanity salt (${n.toLocaleString()} hashes)...`),
        );

        setCreateProgress(`Salt mined (${shortenAddress(predictedToken)}). Reading Flap salt-lock fee...`);
        const saltFee = await fetchFlapSaltLockFee();

        const targetUnits = BigInt(Math.max(1000, Math.round(data.targetRaiseBnb * 1_000_000)));
        const maxCapUnits = BigInt(Math.max(500, Math.round(data.maxBidPerWalletBnb * 1_000_000)));
        const durationSec = BigInt(Math.max(120, Math.round(data.durationMinutes * 60)));

        setCreateProgress('Confirm createDirectLaunch in MetaMask (locks salt on Flap Portal)...');
        const walletClient = getInjectedWalletClient(account);
        const hash = await walletClient.writeContract({
          address: DEPLOYED_ADDRESSES.factory,
          abi: FACTORY_ABI,
          functionName: 'createDirectLaunch',
          args: [
            {
              name: data.name,
              symbol: data.symbol,
              meta: `https://blindpool-eight.vercel.app/${data.symbol.toLowerCase()}.json`,
              salt,
              targetRaiseUnits: targetUnits,
              maxBidPerWalletUnits: maxCapUnits > targetUnits ? targetUnits : maxCapUnits,
              saleDuration: durationSec,
            },
          ],
          value: saltFee,
        });

        setLastTxHash(hash);
        setCreateProgress('Waiting for BSC Testnet confirmation...');
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });

        const refreshed = await fetchLiveBscTestnetLaunches(account);
        setLiveLaunches(refreshed);
        setCreateOpen(false);
        if (refreshed[0]) {
          setSelectedLaunchId(refreshed[0].id);
          setActionStatus(`Live BlindPool deployed on BSC Testnet! Flap vanity token locked: ${predictedToken}`);
        }
      } catch (err: unknown) {
        setWalletError(formatWalletError(err, 'Live BSC Testnet launch creation failed.'));
      } finally {
        setCreatingLaunch(false);
        setCreateProgress(null);
      }
      return;
    }

    const id = `${data.symbol.toLowerCase()}-${Date.now()}`;
    const newItem: BlindPoolLaunchItem = {
      id,
      address: `${makeShortAddress(id).slice(0, 6)}...${makeShortAddress(id).slice(-4)}`,
      name: data.name,
      symbol: data.symbol,
      tagline: data.tagline,
      creator: activeWalletLabel,
      targetRaiseBnb: data.targetRaiseBnb,
      maxBidPerWalletBnb: data.maxBidPerWalletBnb,
      durationMinutes: data.durationMinutes,
      endsInMinutes: data.durationMinutes,
      phase: 'BIDDING',
      totalSupply: 1_000_000,
      bidders: [],
      revealedTotalBnb: null,
      tokenAddress: null,
      poolAddress: null,
      encryptedTotalHandle: makeFakeHandle(`total-${id}`),
    };
    setDemoLaunches((prev) => [newItem, ...prev]);
    setCreateOpen(false);
    setSelectedLaunchId(id);
  }

  async function handlePlaceBid(launchId: string, requestedBnb: number) {
    if (mode === 'live') {
      const target = liveLaunches.find((l) => l.id === launchId);
      if (!target) return;

      setActionPending(true);
      setWalletError(null);
      setLastTxHash(null);

      try {
        const account = await ensureConnectedWallet();
        const launcherAddr = target.address as Address;
        const walletClient = getInjectedWalletClient(account);
        const bidUnits = BigInt(Math.max(1, Math.round(requestedBnb * 1_000_000)));

        setActionStatus('Checking cBNB operator permission on BSC Testnet...');
        const isOp = await bscTestnetPublicClient.readContract({
          address: DEPLOYED_ADDRESSES.cBNB,
          abi: CBNB_ABI,
          functionName: 'isOperator',
          args: [account, launcherAddr],
        });
        if (!isOp) {
          setActionStatus('Confirm cBNB operator approval in MetaMask (1/2)...');
          const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
          const opHash = await walletClient.writeContract({
            address: DEPLOYED_ADDRESSES.cBNB,
            abi: CBNB_ABI,
            functionName: 'setOperator',
            args: [launcherAddr, until],
          });
          await bscTestnetPublicClient.waitForTransactionReceipt({ hash: opHash });
        }

        setActionStatus('Encrypting bid client-side via Zama FHEVM SDK & BSC Testnet relayer...');
        const { externalHandle, inputProof } = await encryptBidUnitsForBscTestnet({
          units: bidUnits,
          contractAddress: launcherAddr,
          userAddress: account,
        });

        setActionStatus('Confirm placeBlindBid() in MetaMask...');
        const bidHash = await walletClient.writeContract({
          address: launcherAddr,
          abi: LAUNCHER_ABI,
          functionName: 'placeBlindBid',
          args: [externalHandle, inputProof],
        });
        setLastTxHash(bidHash);
        setActionStatus('Waiting for BSC Testnet confirmation...');
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash: bidHash });

        setActionStatus(
          `Real encrypted Zama FHE bid confirmed on BSC Testnet! Handle: ${externalHandle.slice(0, 18)}...`,
        );
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setActionStatus(null);
        setWalletError(formatWalletError(err, 'Encrypted bid submission failed.'));
      } finally {
        setActionPending(false);
      }
      return;
    }

    setDemoLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'BIDDING') return launch;
        const existing = launch.bidders.find((b) => b.isUser);
        const alreadyBid = existing?.bidBnb || 0;
        const remainingCap = Math.max(0, launch.maxBidPerWalletBnb - alreadyBid);
        const accepted = Number(Math.min(requestedBnb, remainingCap, shieldedBnb).toFixed(6));
        if (accepted <= 0) return launch;

        setShieldedBnb((s) => Math.max(0, Number((s - accepted).toFixed(6))));

        const updatedBidders = existing
          ? launch.bidders.map((b) =>
              b.isUser
                ? {
                    ...b,
                    bidBnb: Number((b.bidBnb + accepted).toFixed(6)),
                    ciphertextHandle: makeFakeHandle(`${launchId}-user-${b.bidBnb + accepted}`),
                  }
                : b,
            )
          : [
              {
                id: `user-${Date.now()}`,
                label: 'You',
                wallet: activeWalletLabel,
                bidBnb: accepted,
                ciphertextHandle: makeFakeHandle(`${launchId}-user-${accepted}`),
                isUser: true,
              },
              ...launch.bidders,
            ];

        return {
          ...launch,
          bidders: updatedBidders,
          encryptedTotalHandle: makeFakeHandle(`${launchId}-total-${updatedBidders.length}-${Date.now()}`),
        };
      }),
    );
  }

  async function handleDecryptMyBid(launchId: string) {
    const target = liveLaunches.find((l) => l.id === launchId);
    if (!target || !target.userEncryptedBidHandle) return;
    setActionPending(true);
    setWalletError(null);
    setActionStatus('Sign EIP-712 Zama permit in MetaMask to decrypt your personal bid...');
    try {
      const account = await ensureConnectedWallet();
      const walletClient = getInjectedWalletClient(account);
      const units = await userDecryptUint64({
        handle: target.userEncryptedBidHandle as Hex,
        contractAddress: target.address as Address,
        userAddress: account,
        walletClient,
      });
      const bnb = Number(units) / 1_000_000;
      setDecryptedBidsByLaunch((prev) => ({ ...prev, [launchId]: bnb }));
      setActionStatus(`Decrypted your private bid onchain: ${bnb.toFixed(4)} cBNB`);
    } catch (err: unknown) {
      setActionStatus(null);
      setWalletError(err instanceof Error ? err.message : 'Failed to decrypt personal bid.');
    } finally {
      setActionPending(false);
    }
  }

  async function handleCloseBidding(launchId: string) {
    if (mode === 'live') {
      const target = liveLaunches.find((l) => l.id === launchId);
      if (!target) return;
      setActionPending(true);
      setWalletError(null);
      setActionStatus('Confirm closeBidding() in MetaMask to request Zama KMS total reveal...');
      try {
        const account = await ensureConnectedWallet();
        const walletClient = getInjectedWalletClient(account);
        const hash = await walletClient.writeContract({
          address: target.address as Address,
          abi: LAUNCHER_ABI,
          functionName: 'closeBidding',
        });
        setLastTxHash(hash);
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
        setActionStatus('Bidding closed! Proceed to Step 2 to verify the aggregate total with Zama KMS.');
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setActionStatus(null);
        setWalletError(err instanceof Error ? err.message : 'closeBidding() failed.');
      } finally {
        setActionPending(false);
      }
      return;
    }

    setDemoLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'BIDDING') return launch;
        const total = Number(launch.bidders.reduce((acc, b) => acc + b.bidBnb, 0).toFixed(6));
        if (total < launch.targetRaiseBnb) {
          return { ...launch, phase: 'FAILED', endsInMinutes: 0, revealedTotalBnb: total };
        }
        return {
          ...launch,
          phase: 'LAUNCHED',
          endsInMinutes: 0,
          revealedTotalBnb: total,
          tokenAddress: `${makeShortAddress(`tok-${launchId}`).slice(0, 6)}...7777`,
          poolAddress: `${makeShortAddress(`pool-${launchId}`).slice(0, 6)}...F200`,
        };
      }),
    );
  }

  async function handleFinalizeTotal(launchId: string) {
    const target = liveLaunches.find((l) => l.id === launchId);
    if (!target) return;
    setActionPending(true);
    setWalletError(null);
    try {
      const account = await ensureConnectedWallet();
      const walletClient = getInjectedWalletClient(account);
      setActionStatus('Fetching Zama KMS public decryption proof for aggregate total...');
      const { clearUnits, decryptionProof } = await publicDecryptUint64WithProof(
        target.encryptedTotalHandle as Hex,
      );
      setActionStatus(
        `KMS verified total = ${(Number(clearUnits) / 1_000_000).toFixed(4)} BNB. Confirm finalizeTotalAndPrepareLaunch() in MetaMask...`,
      );
      const hash = await walletClient.writeContract({
        address: target.address as Address,
        abi: LAUNCHER_ABI,
        functionName: 'finalizeTotalAndPrepareLaunch',
        args: [clearUnits, decryptionProof],
      });
      setLastTxHash(hash);
      await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
      setActionStatus('Aggregate total verified onchain! Ready for Step 3: Execute Flap Pool Launch.');
      await refreshLiveLaunches(account);
    } catch (err: unknown) {
      setActionStatus(null);
      setWalletError(err instanceof Error ? err.message : 'finalizeTotalAndPrepareLaunch() failed.');
    } finally {
      setActionPending(false);
    }
  }

  async function handleExecuteFlapLaunch(launchId: string) {
    const target = liveLaunches.find((l) => l.id === launchId);
    if (!target || !target.liquidityUnshieldRequestId) return;
    setActionPending(true);
    setWalletError(null);
    try {
      const account = await ensureConnectedWallet();
      const walletClient = getInjectedWalletClient(account);
      setActionStatus('Reading cBNB unshield handle & fetching Zama KMS proof...');
      const unshieldHandle = await bscTestnetPublicClient.readContract({
        address: DEPLOYED_ADDRESSES.cBNB,
        abi: CBNB_ABI,
        functionName: 'getUnshieldHandle',
        args: [target.liquidityUnshieldRequestId],
      });
      const { clearUnits, decryptionProof } = await publicDecryptUint64WithProof(unshieldHandle);
      setActionStatus('Confirm executeFlapLaunch() in MetaMask (seeds Flap V2 pool + burns LP)...');
      const hash = await walletClient.writeContract({
        address: target.address as Address,
        abi: LAUNCHER_ABI,
        functionName: 'executeFlapLaunch',
        args: [clearUnits, decryptionProof],
      });
      setLastTxHash(hash);
      await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
      setActionStatus('Flap V2 Pool launched on BSC Testnet with LP burned! Bidders can now settle & stealth-claim.');
      await refreshLiveLaunches(account);
    } catch (err: unknown) {
      setActionStatus(null);
      setWalletError(err instanceof Error ? err.message : 'executeFlapLaunch() failed.');
    } finally {
      setActionPending(false);
    }
  }

  async function handlePrepareSettlement(launchId: string) {
    const target = liveLaunches.find((l) => l.id === launchId);
    if (!target) return;
    setActionPending(true);
    setWalletError(null);
    setActionStatus('Confirm prepareMySettlement() in MetaMask (computes pro-rata fill + refunds excess cBNB)...');
    try {
      const account = await ensureConnectedWallet();
      const walletClient = getInjectedWalletClient(account);
      const hash = await walletClient.writeContract({
        address: target.address as Address,
        abi: LAUNCHER_ABI,
        functionName: 'prepareMySettlement',
      });
      setLastTxHash(hash);
      await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
      setActionStatus('Private excess cBNB refunded! Enter a stealth wallet below to claim your tokens.');
      await refreshLiveLaunches(account);
    } catch (err: unknown) {
      setActionStatus(null);
      setWalletError(err instanceof Error ? err.message : 'prepareMySettlement() failed.');
    } finally {
      setActionPending(false);
    }
  }

  async function handleClaimTokens(launchId: string, stealthAddress: string) {
    if (mode === 'live') {
      const target = liveLaunches.find((l) => l.id === launchId);
      if (!target || !target.userEncryptedFilledHandle) return;
      setActionPending(true);
      setWalletError(null);
      try {
        const account = await ensureConnectedWallet();
        const walletClient = getInjectedWalletClient(account);
        setActionStatus('Fetching Zama KMS proof for your filled allocation...');
        const { clearUnits, decryptionProof } = await publicDecryptUint64WithProof(
          target.userEncryptedFilledHandle as Hex,
        );
        setActionStatus(`Confirm claimTokens() to stealth wallet ${shortenAddress(stealthAddress)}...`);
        const hash = await walletClient.writeContract({
          address: target.address as Address,
          abi: LAUNCHER_ABI,
          functionName: 'claimTokens',
          args: [stealthAddress as Address, clearUnits, decryptionProof],
        });
        setLastTxHash(hash);
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
        setActionStatus(`Tokens claimed directly to stealth wallet ${shortenAddress(stealthAddress)}!`);
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setActionStatus(null);
        setWalletError(err instanceof Error ? err.message : 'claimTokens() failed.');
      } finally {
        setActionPending(false);
      }
      return;
    }

    setDemoLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'LAUNCHED' || launch.revealedTotalBnb === null) return launch;
        const userBidder = launch.bidders.find((b) => b.isUser);
        if (!userBidder || userBidder.claimed) return launch;

        const { refundBnb, tokens } = computeProRataFill(
          userBidder.bidBnb,
          launch.targetRaiseBnb,
          launch.revealedTotalBnb,
        );

        if (refundBnb > 0) {
          setShieldedBnb((s) => Number((s + refundBnb).toFixed(6)));
        }

        return {
          ...launch,
          bidders: launch.bidders.map((b) =>
            b.isUser
              ? {
                  ...b,
                  settled: true,
                  claimed: true,
                  stealthWallet: shortenAddress(stealthAddress),
                  refundedBnb: refundBnb,
                  tokensReceived: tokens,
                }
              : b,
          ),
        };
      }),
    );
  }

  async function handleClaimFailedRefund(launchId: string) {
    if (mode === 'live') {
      const target = liveLaunches.find((l) => l.id === launchId);
      if (!target) return;
      setActionPending(true);
      setWalletError(null);
      setActionStatus('Confirm claimFailedRefund() in MetaMask to reclaim 100% encrypted cBNB...');
      try {
        const account = await ensureConnectedWallet();
        const walletClient = getInjectedWalletClient(account);
        const hash = await walletClient.writeContract({
          address: target.address as Address,
          abi: LAUNCHER_ABI,
          functionName: 'claimFailedRefund',
        });
        setLastTxHash(hash);
        await bscTestnetPublicClient.waitForTransactionReceipt({ hash });
        setActionStatus('100% of your encrypted cBNB was returned privately without revealing your bid!');
        await refreshLiveLaunches(account);
      } catch (err: unknown) {
        setActionStatus(null);
        setWalletError(err instanceof Error ? err.message : 'claimFailedRefund() failed.');
      } finally {
        setActionPending(false);
      }
      return;
    }

    setDemoLaunches((prev) =>
      prev.map((launch) => {
        if (launch.id !== launchId || launch.phase !== 'FAILED') return launch;
        const userBidder = launch.bidders.find((b) => b.isUser);
        if (!userBidder || userBidder.claimed) return launch;
        setShieldedBnb((s) => Number((s + userBidder.bidBnb).toFixed(6)));
        return {
          ...launch,
          bidders: launch.bidders.map((b) => (b.isUser ? { ...b, claimed: true } : b)),
        };
      }),
    );
  }

  const filteredLaunches = launches.filter((l) => {
    if (filter === 'bidding') return l.phase === 'BIDDING';
    if (filter === 'launched') return l.phase === 'LAUNCHED';
    return true;
  });

  const featured = launches[0] || INITIAL_SANDBOX_LAUNCHES[0];

  return (
    <div className="min-h-screen bg-[#f7f7fa] text-[#14112b]">
      <Navbar
        mode={mode}
        onModeChange={(m) => {
          setMode(m);
          setSelectedLaunchId(null);
          setActionStatus(null);
          setLastTxHash(null);
          if (m === 'demo') {
            setPublicBnb(5.0);
            setShieldedBnb(2.5);
            setBalanceDecrypted(true);
          } else {
            setBalanceDecrypted(false);
          }
        }}
        walletAddress={walletAddress}
        walletBalance={walletBalanceStr}
        shieldedBalanceBnb={shieldedBnb}
        balanceDecrypted={balanceDecrypted}
        onConnectWallet={handleConnectWallet}
        onOpenVault={() => setVaultOpen(true)}
        onOpenCreate={() => setCreateOpen(true)}
        connecting={connecting}
      />

      {/* Solid Indigo Hero Band (Home View) */}
      {!selectedLaunch && (
        <section className="border-b border-[#17113d] bg-[#261c66] text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="space-y-5 lg:col-span-7">
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
                Launch &amp; buy tokens without snipers.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#d6ccfb]">
                Every bid stays encrypted on BNB Chain until the launch window closes. Everyone clears at one fair
                price, liquidity launches straight into a Flap V2 pool with burned LP, and winners claim tokens to any
                stealth wallet.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedLaunchId(featured?.id || null)}
                  className="flex items-center gap-2 rounded-[4px] bg-white px-5 py-3 text-sm font-bold text-[#14112b] transition hover:bg-[#ece8fb]"
                >
                  Open {mode === 'live' ? 'Genesis Launch' : 'Demo Launch'} ({featured?.symbol})
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="rounded-[4px] bg-[#4c22b8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b1a92]"
                >
                  Create Fair Launch
                </button>
                <button
                  type="button"
                  onClick={() => setVaultOpen(true)}
                  className="rounded-[4px] border border-[#d6ccfb]/40 bg-[#17113d] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#3d2793]"
                >
                  Shielded Vault
                </button>
              </div>
            </div>

            {featured && (
              <div className="lg:col-span-5">
                <div className="rounded-[4px] border-2 border-[#17113d] bg-white p-6 text-[#14112b]">
                  <div className="flex items-center justify-between text-xs text-[#57546e]">
                    <span>{featured.isLiveOnchain ? 'Live on BSC Testnet' : 'Active BlindPool Launch'}</span>
                    <span className="font-mono-code font-semibold text-[#4c22b8]">${featured.symbol}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono-code text-4xl font-extrabold tracking-tight text-[#14112b]">
                        {featured.targetRaiseBnb} BNB
                      </p>
                      <p className="mt-0.5 text-xs text-[#57546e]">Target liquidity to Flap V2 Pool</p>
                    </div>
                    <span className="stamp-badge -rotate-3 px-3 py-1 text-xs">NO SNIPERS</span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#dcd9e8] pt-4 text-xs">
                    <div>
                      <p className="text-[#57546e]">Bid Sizes</p>
                      <p className="font-mono-code font-bold text-[#0b6b4a]">Encrypted (FHE)</p>
                    </div>
                    <div>
                      <p className="text-[#57546e]">DEX Destination</p>
                      <p className="font-mono-code font-bold text-[#14112b]">Flap Pool · LP Burned</p>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-[#d6ccfb]">
                  Private by math: individual bids never appear in plaintext on BscScan.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {walletError && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#c8102e] bg-[#fbe5e8] px-4 py-3 text-xs font-medium text-[#c8102e]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{walletError}</span>
            </div>
            {walletError.includes('zan.top') && (
              <button
                type="button"
                onClick={() => void addCleanBscTestnetRpc().catch(() => undefined)}
                className="shrink-0 rounded-[4px] bg-[#c8102e] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#a30c25]"
              >
                Add Free PublicNode RPC
              </button>
            )}
          </div>
        )}

        {/* Mode Banner */}
        {mode === 'demo' ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#dcd9e8] bg-white px-4 py-2.5 text-xs text-[#57546e]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0b6b4a]" />
              <span>
                <strong className="text-[#14112b]">Interactive Demo Mode:</strong> Instant zero-gas simulation matching
                our verified Solidity contracts.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMode('live');
                setSelectedLaunchId(null);
              }}
              className="font-semibold text-[#4c22b8] hover:underline"
            >
              Switch to BSC Testnet Live →
            </button>
          </div>
        ) : (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#4c22b8] bg-[#ece8fb] px-4 py-2.5 text-xs text-[#14112b]">
            <div className="flex flex-wrap items-center gap-2">
              <Shield className="h-4 w-4 shrink-0 text-[#4c22b8]" />
              <span>
                <strong>BSC Testnet Live (Chain 97):</strong>{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code font-semibold text-[#4c22b8] underline"
                >
                  Factory {shortenAddress(DEPLOYED_ADDRESSES.factory)}
                </a>{' '}
                ·{' '}
                <a
                  href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-code font-semibold text-[#4c22b8] underline"
                >
                  cBNB {shortenAddress(DEPLOYED_ADDRESSES.cBNB)}
                </a>{' '}
                · Flap Portal{' '}
                <span className="font-mono-code font-semibold">{shortenAddress(BSC_TESTNET.flapPortal)}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMode('demo');
                setSelectedLaunchId(null);
                setPublicBnb(5.0);
                setShieldedBnb(2.5);
                setBalanceDecrypted(true);
              }}
              className="font-semibold text-[#14112b] hover:underline"
            >
              Try Zero-Gas Demo →
            </button>
          </div>
        )}

        {selectedLaunch ? (
          <LaunchRoom
            launch={selectedLaunch}
            mode={mode}
            shieldedBalanceBnb={shieldedBnb}
            userWallet={activeWalletLabel}
            actionPending={actionPending}
            actionStatus={actionStatus}
            lastTxHash={lastTxHash}
            decryptedUserBidBnb={decryptedBidsByLaunch[selectedLaunch.id] ?? null}
            onBack={() => {
              setSelectedLaunchId(null);
              setActionStatus(null);
            }}
            onOpenVault={() => setVaultOpen(true)}
            onPlaceBid={handlePlaceBid}
            onDecryptMyBid={handleDecryptMyBid}
            onCloseBidding={handleCloseBidding}
            onFinalizeTotal={handleFinalizeTotal}
            onExecuteFlapLaunch={handleExecuteFlapLaunch}
            onPrepareSettlement={handlePrepareSettlement}
            onClaimTokens={handleClaimTokens}
            onClaimFailedRefund={handleClaimFailedRefund}
          />
        ) : (
          <div className="space-y-10">
            <HowItWorksStrip />

            {/* Launch Directory */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dcd9e8] pb-3">
                <div>
                  <h2 className="text-xl font-bold text-[#14112b]">
                    {mode === 'live' ? 'Live BSC Testnet BlindPools' : 'Interactive Demo BlindPools'}
                  </h2>
                  <p className="text-xs text-[#57546e]">
                    {mode === 'live'
                      ? 'Deployed directly on BNB Smart Chain Testnet via BlindPoolLauncherFactory + Flap Portal.'
                      : 'Simulated pools matching our verified Solidity & Zama FHEVM contracts.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {mode === 'live' && (
                    <button
                      type="button"
                      onClick={() => void refreshLiveLaunches(walletAddress)}
                      disabled={loadingLive}
                      className="flex items-center gap-1.5 rounded-[4px] border border-[#dcd9e8] bg-white px-3 py-1.5 text-xs font-semibold text-[#14112b] hover:border-[#4c22b8] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  )}
                  <div className="flex items-center gap-1 rounded-[4px] border border-[#dcd9e8] bg-white p-1 text-xs">
                    {(['all', 'bidding', 'launched'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFilter(key)}
                        className={`rounded-[3px] px-3 py-1.5 font-semibold transition ${
                          filter === key ? 'bg-[#261c66] text-white' : 'text-[#57546e] hover:text-[#14112b]'
                        }`}
                      >
                        {key === 'bidding' ? 'Bidding Open' : key === 'launched' ? 'Flap Pool Live' : 'All'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {mode === 'live' && loadingLive && liveLaunches.length === 0 ? (
                <div className="paper-card p-8 text-center text-sm text-[#57546e]">
                  Loading live BlindPool launches from BNB Smart Chain Testnet...
                </div>
              ) : filteredLaunches.length === 0 ? (
                <div className="paper-card space-y-3 p-8 text-center">
                  <p className="text-sm font-semibold text-[#14112b]">No pools match this filter yet.</p>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="rounded-[4px] bg-[#4c22b8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3b1a92]"
                  >
                    Create the Next BlindPool Launch
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredLaunches.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedLaunchId(item.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedLaunchId(item.id)}
                      className="paper-card group flex cursor-pointer flex-col justify-between p-5 transition hover:border-[#4c22b8]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-[#14112b] transition group-hover:text-[#4c22b8]">
                                {item.name}
                              </h3>
                              <span className="font-mono-code rounded-[3px] bg-[#f4f3f9] px-1.5 py-0.5 text-[11px] font-semibold text-[#57546e]">
                                ${item.symbol}
                              </span>
                            </div>
                            <p className="font-mono-code mt-0.5 text-[11px] text-[#57546e]">
                              {shortenAddress(item.address)}
                            </p>
                          </div>

                          <span
                            className={`rounded-[3px] border px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase ${
                              item.phase === 'BIDDING'
                                ? 'border-[#0b6b4a]/30 bg-[#e6f4ee] text-[#0b6b4a]'
                                : item.phase === 'CLEARING'
                                  ? 'border-[#4c22b8]/30 bg-[#ece8fb] text-[#4c22b8]'
                                  : item.phase === 'LAUNCHED'
                                    ? 'border-[#9a6110]/30 bg-[#fbf0dc] text-[#9a6110]'
                                    : 'border-[#c8102e]/30 bg-[#fbe5e8] text-[#c8102e]'
                            }`}
                          >
                            {item.phase === 'BIDDING'
                              ? 'Open'
                              : item.phase === 'CLEARING'
                                ? 'Clearing'
                                : item.phase === 'LAUNCHED'
                                  ? 'Flap Live'
                                  : 'Refund'}
                          </span>
                        </div>

                        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#57546e]">{item.tagline}</p>

                        <div className="mt-4 grid grid-cols-2 gap-2 rounded-[4px] border border-[#efeef6] bg-[#f4f3f9] p-3 text-xs">
                          <div>
                            <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Target LP</span>
                            <p className="font-mono-code font-bold text-[#14112b]">{item.targetRaiseBnb} BNB</p>
                          </div>
                          <div>
                            <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Max / Wallet</span>
                            <p className="font-mono-code font-bold text-[#4c22b8]">{item.maxBidPerWalletBnb} BNB</p>
                          </div>
                          <div>
                            <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Committed</span>
                            {item.revealedTotalBnb === null ? (
                              <p className="flex items-center gap-1 font-bold text-[#0b6b4a]">
                                <Lock className="h-3 w-3" /> Sealed
                              </p>
                            ) : (
                              <p className="font-mono-code font-bold text-[#0b6b4a]">
                                {item.revealedTotalBnb.toFixed(4)} BNB
                              </p>
                            )}
                          </div>
                          <div>
                            <span className="font-mono-code text-[10px] uppercase text-[#57546e]">Bidders</span>
                            <p className="font-mono-code flex items-center gap-1 font-bold text-[#14112b]">
                              <Users className="h-3 w-3 text-[#57546e]" /> {item.bidders.length}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#efeef6] pt-3 text-xs">
                        <span className="flex items-center gap-1 text-[#57546e]">
                          {item.phase === 'BIDDING' ? (
                            <>
                              <Clock className="h-3.5 w-3.5 text-[#4c22b8]" /> {item.endsInMinutes}m left
                            </>
                          ) : (
                            <>
                              <Flame className="h-3.5 w-3.5 text-[#9a6110]" /> Flap V2 Pool
                            </>
                          )}
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-[#4c22b8]">
                          Enter Room <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Footer */}
        <footer className="mt-14 border-t border-[#dcd9e8] pt-6 text-xs text-[#57546e]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#261c66]" />
              <span className="font-bold text-[#14112b]">BlindPool</span>
              <span>· Zama FHE + Flap Pool Launch on BNB Smart Chain Testnet</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono-code text-[11px]">
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.cBNB}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
              >
                cBNB: {shortenAddress(DEPLOYED_ADDRESSES.cBNB)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${DEPLOYED_ADDRESSES.factory}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
              >
                Factory: {shortenAddress(DEPLOYED_ADDRESSES.factory)} <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${BSC_TESTNET.explorerUrl}/address/${BSC_TESTNET.flapPortal}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-[#4c22b8]"
              >
                Flap Portal: {shortenAddress(BSC_TESTNET.flapPortal)} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </footer>
      </main>

      <CreateLaunchModal
        open={createOpen}
        mode={mode}
        submitting={creatingLaunch}
        progressText={createProgress}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateLaunch}
      />
      <VaultDrawer
        open={vaultOpen}
        mode={mode}
        publicBnbBalance={publicBnb}
        shieldedBalanceBnb={shieldedBnb}
        balanceDecrypted={balanceDecrypted}
        busy={vaultBusy}
        statusText={vaultStatus}
        onClose={() => setVaultOpen(false)}
        onToggleDecrypt={handleToggleDecryptVault}
        onShield={handleShield}
        onUnshield={handleUnshield}
      />
    </div>
  );
}
