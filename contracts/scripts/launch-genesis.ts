import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { network } from 'hardhat';
import {
  concatHex,
  formatEther,
  getCreate2Address,
  keccak256,
  numberToHex,
  toHex,
  type Address,
  type Hex,
} from 'viem';

const FLAP_PORTAL = '0x000042108465206185A077Edc3F3fd2b49060000' as Address;
const FLAP_TOKEN_IMPL = '0x7777c57ff7dc441c1715b2e36fa581c48B782222' as Address;

function mineFlapVanitySalt(seedLabel: string): { salt: Hex; predictedToken: Address; attempts: number } {
  // EIP-1167 minimal proxy clone creation code matching OpenZeppelin ClonesUpgradeable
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
      from: FLAP_PORTAL,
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
  const { viem, fhevm } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();

  const chainId = await publicClient.getChainId();
  if (chainId !== 97) throw new Error(`Expected BSC Testnet (97), got ${chainId}`);

  console.log(`\n🚀 Launching Genesis BlindPool on BSC Testnet as ${deployer.account.address}...`);

  const portal = await viem.getContractAt('IPortal', FLAP_PORTAL);
  const cBNB = await viem.getContractAt('ConfidentialBNB', manifest.contracts.cBNB as Address);
  const factory = await viem.getContractAt('BlindPoolLauncherFactory', manifest.contracts.factory as Address);

  const saltFee = await portal.read.SALT_LOCK_FEE();
  console.log(`   Flap SALT_LOCK_FEE: ${formatEther(saltFee)} tBNB`);

  const t0 = Date.now();
  const { salt, predictedToken, attempts } = mineFlapVanitySalt(`BLINDPOOL_GENESIS_${Date.now()}`);
  console.log(`   Mined 0x7777 vanity salt in ${Date.now() - t0}ms (${attempts} hashes)`);
  console.log(`   Predicted Flap Token: ${predictedToken}`);

  const config = {
    name: 'BlindPool Genesis',
    symbol: 'BPOOL',
    meta: 'https://blindpool-eight.vercel.app/genesis-meta.json',
    salt,
    targetRaiseUnits: 20_000n, // 0.02 BNB target LP for easy testnet community testing
    maxBidPerWalletUnits: 15_000n, // 0.015 BNB per-wallet FHE anti-whale cap
    saleDuration: BigInt(7 * 24 * 3600), // 7 days open for testers & judges
  };

  console.log(`   ⏳ Calling BlindPoolLauncherFactory.createDirectLaunch (locks salt on Flap Portal)...`);
  const createTx = await factory.write.createDirectLaunch([config], { value: saltFee });
  const createReceipt = await publicClient.waitForTransactionReceipt({ hash: createTx });
  if (createReceipt.status !== 'success') throw new Error('createDirectLaunch reverted');

  const count = await factory.read.getLaunchCount();
  const launches = await factory.read.getLaunches([count - 1n, 1n]);
  const launcherAddr = launches[0];
  console.log(`   ✔ Genesis BlindPoolLauncher deployed: ${launcherAddr}`);
  console.log(`   ✔ Create Launch Tx:                  ${createTx}`);

  const launcher = await viem.getContractAt('BlindPoolLauncher', launcherAddr);

  // Authorize launcher as cBNB operator
  const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const opTx = await cBNB.write.setOperator([launcherAddr, until]);
  await publicClient.waitForTransactionReceipt({ hash: opTx });
  console.log(`   ✔ cBNB Operator Approved Tx:         ${opTx}`);

  // Encrypt 0.0005 cBNB (500 units) using live Zama BSC Testnet FHEVM relayer!
  console.log(`   ⏳ Encrypting first live blind bid (0.0005 cBNB) via Zama BSC Testnet Relayer...`);
  const encryptedBid = await fhevm.helpers.encryptUint64({
    value: 500n,
    contractAddress: launcherAddr,
    userAddress: deployer.account.address,
  });

  const bidTx = await launcher.write.placeBlindBid([
    encryptedBid.externalEuint64,
    encryptedBid.inputProof,
  ]);
  const bidReceipt = await publicClient.waitForTransactionReceipt({ hash: bidTx });
  if (bidReceipt.status !== 'success') throw new Error('placeBlindBid reverted');

  const bidderCount = await launcher.read.bidderCount();
  const totalHandle = await launcher.read.getEncryptedTotalCommitted();
  console.log(`   ✔ FIRST LIVE ENCRYPTED BID CONFIRMED: ${bidTx}`);
  console.log(`   ✔ Onchain Bidder Count:               ${bidderCount}`);
  console.log(`   ✔ Encrypted Total Handle (Hidden!):   ${totalHandle}`);

  manifest.genesisLaunch = {
    name: config.name,
    symbol: config.symbol,
    launcherAddress: launcherAddr,
    predictedFlapToken: predictedToken,
    salt,
    targetRaiseBnb: '0.02',
    maxBidPerWalletBnb: '0.015',
    createTx,
    firstEncryptedBidTx: bidTx,
    encryptedTotalHandle: totalHandle,
  };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const bal = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`\n✅ GENESIS BLINDPOOL LIVE ON BSC TESTNET! Remaining balance: ${formatEther(bal)} tBNB\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
