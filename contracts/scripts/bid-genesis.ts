import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { network } from 'hardhat';
import { setFhevmRuntimeConfig, initFhevmRuntime, createFhevmClient } from '@fhevm/sdk/viem';
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains';
import { createPublicClient, formatEther, http, parseEther, parseGwei, zeroHash, type Address, type Hex } from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';

const GENESIS_LAUNCHER = '0xAc475F4cBd0796f05e8BC47F8135e9F7ed04Ee19' as Address;
const PREDICTED_FLAP_TOKEN = '0x6F357467BF94e545507256D0570dF2354ECD7777' as Address;
const CREATE_LAUNCH_TX = '0x07c6f336fcf36aaaa0ce5775e4811903039e449cda7e8c2ff0665def28b799ef' as Hex;

async function main() {
  const manifestPath = resolve(process.cwd(), 'deployments', 'bscTestnet.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();

  console.log(`\n🔐 Placing REAL Zama FHE encrypted bid on BSC Testnet Genesis BlindPool...`);
  console.log(`   Wallet:   ${deployer.account.address}`);
  console.log(`   Launcher: ${GENESIS_LAUNCHER}`);

  const cBNB = await viem.getContractAt('ConfidentialBNB', manifest.contracts.cBNB as Address);
  const launcher = await viem.getContractAt('BlindPoolLauncher', GENESIS_LAUNCHER);

  // 1. Ensure wallet has shielded cBNB (0.002 tBNB -> 2,000 microBNB units)
  const balHandle = await cBNB.read.confidentialBalanceOf([deployer.account.address]);
  let shieldTx: Hex | null = null;
  if (balHandle === zeroHash) {
    console.log(`   ⏳ Shielding 0.002 tBNB into encrypted cBNB...`);
    shieldTx = await cBNB.write.shield([deployer.account.address], { value: parseEther('0.002'), gasPrice: parseGwei('1') });
    await publicClient.waitForTransactionReceipt({ hash: shieldTx });
    console.log(`   ✔ Shield tx confirmed: ${shieldTx}`);
  }

  // 2. Ensure operator approval is active
  const isOp = await cBNB.read.isOperator([deployer.account.address, GENESIS_LAUNCHER]);
  if (!isOp) {
    const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    const opTx = await cBNB.write.setOperator([GENESIS_LAUNCHER, until], { gasPrice: parseGwei('1') });
    await publicClient.waitForTransactionReceipt({ hash: opTx });
    console.log(`   ✔ Operator approved:   ${opTx}`);
  }

  // 3. Encrypt 0.001 cBNB (1000 microBNB units) via @fhevm/sdk/viem + live Zama BSC Testnet Relayer!
  console.log(`   ⏳ Initializing Zama FHEVM SDK runtime & encrypting 0.001 cBNB...`);
  setFhevmRuntimeConfig({ singleThread: true });
  await initFhevmRuntime();

  const sepoliaPublicClient = createPublicClient({
    chain: viemSepolia,
    transport: http('https://ethereum-sepolia-rpc.publicnode.com'),
  });

  const fhevmClient = createFhevmClient({
    publicClient: publicClient as any,
    chain: fhevmBscTestnet,
    options: {
      keyVerification: {
        chain: fhevmSepolia,
        client: sepoliaPublicClient as any,
      },
    },
  });

  const encrypted = await fhevmClient.encryptValue({
    value: { type: 'euint64', value: 1000n },
    contractAddress: GENESIS_LAUNCHER,
    userAddress: deployer.account.address,
  });

  const externalHandle = (
    typeof encrypted.encryptedValue === 'string'
      ? encrypted.encryptedValue
      : (encrypted.encryptedValue as any).handle ?? (encrypted.encryptedValue as any).externalHandle
  ) as Hex;

  console.log(`   ✔ Zama ZK Input Proof generated! Handle: ${externalHandle}`);
  console.log(`   ⏳ Submitting placeBlindBid() onchain to BSC Testnet...`);

  const bidTx = await launcher.write.placeBlindBid([externalHandle, encrypted.inputProof as Hex], { gasPrice: parseGwei('1') });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: bidTx });
  if (receipt.status !== 'success') throw new Error('placeBlindBid reverted');

  const [bidderCount, totalHandle, userBidHandle] = await Promise.all([
    launcher.read.bidderCount(),
    launcher.read.getEncryptedTotalCommitted(),
    launcher.read.getEncryptedBid([deployer.account.address]),
  ]);

  console.log(`   ✔ LIVE ENCRYPTED BID CONFIRMED:  ${bidTx}`);
  console.log(`   ✔ Onchain Bidder Count:          ${bidderCount}`);
  console.log(`   ✔ Encrypted User Bid Handle:     ${userBidHandle}`);
  console.log(`   ✔ Encrypted Total Pool Handle:   ${totalHandle}`);

  manifest.genesisLaunch = {
    name: 'BlindPool Genesis',
    symbol: 'BPOOL',
    launcherAddress: GENESIS_LAUNCHER,
    predictedFlapToken: PREDICTED_FLAP_TOKEN,
    targetRaiseBnb: '0.02',
    maxBidPerWalletBnb: '0.015',
    createTx: CREATE_LAUNCH_TX,
    shieldTx,
    firstEncryptedBidTx: bidTx,
    encryptedTotalHandle: totalHandle,
  };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const remaining = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`\n✅ FULL LIVE BSC TESTNET GENESIS LAUNCH + FHE BID COMPLETE! Balance: ${formatEther(remaining)} tBNB\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
