import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { network } from 'hardhat';

const OFFICIAL_FLAP_PORTAL = '0x000042108465206185A077Edc3F3fd2b49060000' as const;
const OFFICIAL_FLAP_GUARDIAN_TESTNET = '0x00004d58290854c5E9880F4b5B1993c6Ad8b0000' as const;
const OFFICIAL_FLAP_GUARDIAN_MAINNET = '0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b' as const;

async function main() {
  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();
  const chainId = await publicClient.getChainId();

  console.log(`\n🚀 Deploying BlindPool to chainId=${chainId} as ${deployer.account.address}...`);

  let portalAddress: `0x${string}`;
  let guardianAddress: `0x${string}`;

  if (chainId === 97 || chainId === 56) {
    portalAddress = (process.env.FLAP_PORTAL_ADDRESS as `0x${string}`) || OFFICIAL_FLAP_PORTAL;
    guardianAddress =
      (process.env.FLAP_GUARDIAN_ADDRESS as `0x${string}`) ||
      (chainId === 56 ? OFFICIAL_FLAP_GUARDIAN_MAINNET : OFFICIAL_FLAP_GUARDIAN_TESTNET);
    console.log(`   Using Official Flap Direct Launch Portal: ${portalAddress}`);
    console.log(`   Using Official Flap Guardian:             ${guardianAddress}`);
  } else {
    const mockPortal = await viem.deployContract('MockFlapPortal');
    portalAddress = mockPortal.address;
    guardianAddress = deployer.account.address;
    console.log(`   Deployed MockFlapPortal:                  ${portalAddress}`);
  }

  const cBNB = await viem.deployContract('ConfidentialBNB');
  console.log(`   Deployed ConfidentialBNB (cBNB):          ${cBNB.address}`);

  const factory = await viem.deployContract('BlindPoolLauncherFactory', [
    portalAddress,
    guardianAddress,
    cBNB.address,
  ]);
  console.log(`   Deployed BlindPoolLauncherFactory:        ${factory.address}`);

  if (chainId !== 97 && chainId !== 56) {
    const mockPortal = await viem.getContractAt('MockFlapPortal', portalAddress);
    await mockPortal.write.setLauncherFactoryMultiplier([factory.address, 10000, true]);
    console.log(`   Enabled factory on MockFlapPortal (10000 bps)`);
  }

  const deployment = {
    chainId,
    network: chainId === 97 ? 'bscTestnet' : chainId === 56 ? 'bscMainnet' : 'localhost',
    deployedAt: new Date().toISOString(),
    contracts: {
      flapPortal: portalAddress,
      flapGuardian: guardianAddress,
      cBNB: cBNB.address,
      factory: factory.address,
      zamaCUsdcMock: chainId === 97 ? '0xbD875FBC6048461f703691793049Da082CeF9e78' : null,
      zamaUsdcMock: chainId === 97 ? '0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc' : null,
    },
  };

  const outDir = resolve(process.cwd(), 'deployments');
  mkdirSync(outDir, { recursive: true });
  const outFile = resolve(outDir, `${deployment.network}.json`);
  writeFileSync(outFile, JSON.stringify(deployment, null, 2));
  console.log(`\n✅ Saved deployment manifest to ${outFile}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
