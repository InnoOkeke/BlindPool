import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { network } from 'hardhat';
import { setFhevmRuntimeConfig, initFhevmRuntime, createFhevmClient } from '@fhevm/sdk/viem';
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains';
import {
  concatHex,
  createPublicClient,
  formatEther,
  getCreate2Address,
  http,
  keccak256,
  numberToHex,
  parseEther,
  parseGwei,
  toHex,
  zeroHash,
  type Address,
  type Hex,
} from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';

const OFFICIAL_FLAP_PORTAL = '0x000042108465206185A077Edc3F3fd2b49060000' as Address;
const OFFICIAL_FLAP_GUARDIAN_TESTNET = '0x00004d58290854c5E9880F4b5B1993c6Ad8b0000' as Address;
const FLAP_TOKEN_IMPL = '0x7777c57ff7dc441c1715b2e36fa581c48B782222' as Address;

function mineFlapVanitySalt(seedLabel: string): { salt: Hex; predictedToken: Address; attempts: number } {
  const initCode = concatHex([
    '0x3d602d80600a3d3981f3363d3d373d3d3d363d73',
    FLAP_TOKEN_IMPL,
    '0x5af43d82803e903d91602b57fd5bf3',
  ]);
  const bytecodeHash = keccak256(initCode);
  const seed = keccak256(toHex(seedLabel));

  for (let i = 1; i <= 2_000_000; i++) {
    const salt = keccak256(concatHex([seed, numberToHex(i, { size: 32 })]));
    const predicted = getCreate2Address({
      from: OFFICIAL_FLAP_PORTAL,
      salt,
      bytecodeHash,
    });
    if (predicted.toLowerCase().endsWith('7777')) {
      return { salt, predictedToken: predicted, attempts: i };
    }
  }
  throw new Error('Failed to mine 0x7777 salt within attempt budget');
}

async function main() {
  const manifestPath = resolve(process.cwd(), 'deployments', 'bscTestnet.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();

  const chainId = await publicClient.getChainId();
  if (chainId !== 97) throw new Error(`Expected BSC Testnet (97), got ${chainId}`);

  const cBNBAddress = manifest.contracts.cBNB as Address;
  const startBal = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`\n🚀 Deploying Flap-UI-ready BlindPoolLauncherFactory on BSC Testnet...`);
  console.log(`   Deployer:       ${deployer.account.address} (${formatEther(startBal)} tBNB)`);
  console.log(`   Reusing cBNB:   ${cBNBAddress}`);
  console.log(`   Flap Portal:    ${OFFICIAL_FLAP_PORTAL}`);
  console.log(`   Flap Guardian:  ${OFFICIAL_FLAP_GUARDIAN_TESTNET}`);

  const txGasPrice = parseGwei('1');

  const factory = await viem.deployContract(
    'BlindPoolLauncherFactory',
    [OFFICIAL_FLAP_PORTAL, OFFICIAL_FLAP_GUARDIAN_TESTNET, cBNBAddress],
    { gasPrice: txGasPrice },
  );

  const [beaconImpl, quotedFee, specVersion] = await Promise.all([
    factory.read.beaconImplementation(),
    factory.read.quoteCreationFee(),
    factory.read.factorySpecVersion(),
  ]);
  console.log(`   ✔ BlindPoolLauncherFactory: ${factory.address}`);
  console.log(`   ✔ Beacon Implementation:    ${beaconImpl}`);
  console.log(`   ✔ factorySpecVersion():     ${specVersion}`);
  console.log(`   ✔ quoteCreationFee():       ${formatEther(quotedFee)} tBNB (${quotedFee} wei)`);

  // Mine 0x7777 vanity salt and create Genesis launch on the new factory
  const t0 = Date.now();
  const { salt, predictedToken, attempts } = mineFlapVanitySalt(`BLINDPOOL_FLAP_GENESIS_${Date.now()}`);
  console.log(`   ✔ Mined 0x7777 vanity salt in ${Date.now() - t0}ms (${attempts} attempts)`);
  console.log(`   ✔ Predicted Flap Token:     ${predictedToken}`);

  const config = {
    name: 'BlindPool Genesis',
    symbol: 'BPOOL',
    meta: 'https://blindpool-eight.vercel.app/genesis-meta.json',
    salt,
    targetRaiseUnits: 20_000n, // 0.02 tBNB
    maxBidPerWalletUnits: 15_000n, // 0.015 tBNB anti-whale cap
    saleDuration: BigInt(14 * 24 * 3600), // 14 days
  };

  console.log(`   ⏳ Calling createDirectLaunch (locks salt on Flap Portal)...`);
  const createTx = await factory.write.createDirectLaunch([config], { value: quotedFee, gasPrice: txGasPrice });
  const createReceipt = await publicClient.waitForTransactionReceipt({ hash: createTx });
  if (createReceipt.status !== 'success') throw new Error('createDirectLaunch reverted');

  const launches = await factory.read.getLaunches([0n, 1n]);
  const launcherAddr = launches[0];
  console.log(`   ✔ Genesis Launcher:         ${launcherAddr}`);
  console.log(`   ✔ Create Tx:                ${createTx}`);

  const cBNB = await viem.getContractAt('ConfidentialBNB', cBNBAddress);
  const launcher = await viem.getContractAt('BlindPoolLauncher', launcherAddr);

  // Verify new Flap Launcher getters
  const [isLaunched, revWei] = await Promise.all([
    launcher.read.launched(),
    launcher.read.revealedTotalWei(),
  ]);
  console.log(`   ✔ launched()=${isLaunched}, revealedTotalWei()=${revWei}`);

  // Ensure wallet has shielded cBNB (shield 0.002 tBNB if needed)
  const balHandle = await cBNB.read.confidentialBalanceOf([deployer.account.address]);
  let shieldTx: Hex | null = null;
  if (balHandle === zeroHash) {
    console.log(`   ⏳ Shielding 0.002 tBNB into cBNB...`);
    shieldTx = await cBNB.write.shield([deployer.account.address], { value: parseEther('0.002'), gasPrice: txGasPrice });
    await publicClient.waitForTransactionReceipt({ hash: shieldTx });
    console.log(`   ✔ Shield Tx:                ${shieldTx}`);
  }

  // Approve new launcher as cBNB operator
  const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const opTx = await cBNB.write.setOperator([launcherAddr, until], { gasPrice: txGasPrice });
  await publicClient.waitForTransactionReceipt({ hash: opTx });
  console.log(`   ✔ Operator Approved Tx:     ${opTx}`);

  // Encrypt 0.001 cBNB via @fhevm/sdk/viem + live Zama BSC Testnet relayer
  console.log(`   ⏳ Encrypting 0.001 cBNB bid via Zama BSC Testnet Relayer...`);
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
    contractAddress: launcherAddr,
    userAddress: deployer.account.address,
  });

  const externalHandle = (
    typeof encrypted.encryptedValue === 'string'
      ? encrypted.encryptedValue
      : (encrypted.encryptedValue as any).handle ?? (encrypted.encryptedValue as any).externalHandle
  ) as Hex;

  const bidTx = await launcher.write.placeBlindBid([externalHandle, encrypted.inputProof as Hex], { gasPrice: txGasPrice });
  const bidReceipt = await publicClient.waitForTransactionReceipt({ hash: bidTx });
  if (bidReceipt.status !== 'success') throw new Error('placeBlindBid reverted');

  const [bidderCount, totalHandle] = await Promise.all([
    launcher.read.bidderCount(),
    launcher.read.getEncryptedTotalCommitted(),
  ]);
  console.log(`   ✔ LIVE ENCRYPTED BID TX:    ${bidTx}`);
  console.log(`   ✔ Bidder Count:             ${bidderCount}`);
  console.log(`   ✔ Encrypted Total Handle:   ${totalHandle}`);

  manifest.deployedAt = new Date().toISOString();
  manifest.contracts.factory = factory.address;
  manifest.contracts.beaconImplementation = beaconImpl;
  manifest.genesisLaunch = {
    name: config.name,
    symbol: config.symbol,
    launcherAddress: launcherAddr,
    predictedFlapToken: predictedToken,
    targetRaiseBnb: '0.02',
    maxBidPerWalletBnb: '0.015',
    createTx,
    shieldTx,
    firstEncryptedBidTx: bidTx,
    encryptedTotalHandle: totalHandle,
  };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const endBal = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`\n✅ UPDATED FACTORY & GENESIS LAUNCH LIVE! Remaining balance: ${formatEther(endBal)} tBNB\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
