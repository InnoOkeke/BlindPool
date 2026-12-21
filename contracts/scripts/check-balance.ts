import { network } from 'hardhat';
import { formatEther } from 'viem';

const OFFICIAL_FLAP_PORTAL = '0x000042108465206185A077Edc3F3fd2b49060000' as const;
const ZAMA_COPROCESSOR_BSC_TESTNET = '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08' as const;

async function main() {
  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const wallets = await viem.getWalletClients();

  if (wallets.length === 0) {
    throw new Error('No deployer account resolved from contracts/.env');
  }

  const deployer = wallets[0].account.address;
  const chainId = await publicClient.getChainId();
  const balance = await publicClient.getBalance({ address: deployer });

  const portalCode = await publicClient.getCode({ address: OFFICIAL_FLAP_PORTAL });
  const zamaCode = await publicClient.getCode({ address: ZAMA_COPROCESSOR_BSC_TESTNET });

  console.log(`Chain ID:         ${chainId}`);
  console.log(`Deployer Address: ${deployer}`);
  console.log(`tBNB Balance:     ${formatEther(balance)} tBNB`);
  console.log(`Flap Portal Live: ${Boolean(portalCode && portalCode.length > 2)} (${OFFICIAL_FLAP_PORTAL})`);
  console.log(`Zama Coproc Live: ${Boolean(zamaCode && zamaCode.length > 2)} (${ZAMA_COPROCESSOR_BSC_TESTNET})`);

  if (portalCode && portalCode.length > 2) {
    const portal = await viem.getContractAt('IPortal', OFFICIAL_FLAP_PORTAL);
    try {
      const saltFee = await portal.read.SALT_LOCK_FEE();
      console.log(`Flap SALT_LOCK_FEE: ${formatEther(saltFee)} tBNB`);
    } catch {
      console.log('Could not read SALT_LOCK_FEE from Portal');
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
