import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { network } from 'hardhat';
import { formatEther, parseEther, zeroHash } from 'viem';

async function main() {
  const manifestPath = resolve(process.cwd(), 'deployments', 'bscTestnet.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    chainId: number;
    contracts: {
      flapPortal: `0x${string}`;
      flapGuardian: `0x${string}`;
      cBNB: `0x${string}`;
      factory: `0x${string}`;
    };
  };

  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();

  const chainId = await publicClient.getChainId();
  assert.equal(chainId, 97, 'Expected BSC Testnet (chainId 97)');

  console.log(`\n🔎 Running live BSC Testnet verification as ${deployer.account.address}...`);

  const cBNB = await viem.getContractAt('ConfidentialBNB', manifest.contracts.cBNB);
  const factory = await viem.getContractAt('BlindPoolLauncherFactory', manifest.contracts.factory);

  // 1. Verify Zama Testnet Protocol config & ERC-7984 metadata on ConfidentialBNB
  const [protocolId, rate, sym, decimals] = await Promise.all([
    cBNB.read.confidentialProtocolId(),
    cBNB.read.RATE(),
    cBNB.read.symbol(),
    cBNB.read.decimals(),
  ]);
  assert.equal(protocolId, 10001n, 'Expected Zama Testnet protocol ID 10001');
  assert.equal(rate, 10n ** 12n, 'Expected RATE = 1e12');
  assert.equal(sym, 'cBNB');
  assert.equal(decimals, 6);
  console.log(`   ✔ ConfidentialBNB verified: symbol=${sym}, decimals=${decimals}, Zama protocolId=${protocolId}`);

  // 2. Verify Flap lf-v1 LauncherFactory invariants
  const [specVersion, hub, guardian, cBNBRef, beaconImpl, schema] = await Promise.all([
    factory.read.factorySpecVersion(),
    factory.read.hub(),
    factory.read.guardian(),
    factory.read.cBNB(),
    factory.read.beaconImplementation(),
    factory.read.launcherDataSchema(),
  ]);
  assert.equal(specVersion, 'lf-v1', 'Factory must return lf-v1');
  assert.equal(hub.toLowerCase(), manifest.contracts.flapPortal.toLowerCase());
  assert.equal(guardian.toLowerCase(), manifest.contracts.flapGuardian.toLowerCase());
  assert.equal(cBNBRef.toLowerCase(), manifest.contracts.cBNB.toLowerCase());
  assert.notEqual(beaconImpl, '0x0000000000000000000000000000000000000000');
  assert.equal(schema.fields.length, 7);
  console.log(`   ✔ BlindPoolLauncherFactory verified: spec=${specVersion}, beaconImpl=${beaconImpl}, fields=${schema.fields.length}`);

  // 3. Execute a REAL Zama FHE transaction on BSC Testnet: shield 0.001 tBNB -> encrypted cBNB!
  console.log(`   ⏳ Executing live Zama FHE shield(0.001 tBNB) on BSC Testnet...`);
  const txHash = await cBNB.write.shield([deployer.account.address], {
    value: parseEther('0.001'),
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  assert.equal(receipt.status, 'success', 'Live FHE shield transaction failed');

  const encBalanceHandle = await cBNB.read.confidentialBalanceOf([deployer.account.address]);
  assert.notEqual(encBalanceHandle, zeroHash, 'Encrypted cBNB handle should be non-zero after shield');
  console.log(`   ✔ Live Zama FHE shield tx confirmed: ${txHash}`);
  console.log(`   ✔ Encrypted cBNB balance handle:     ${encBalanceHandle}`);

  // 4. Verify operator approval roundtrip on BSC Testnet
  const until = Math.floor(Date.now() / 1000) + 3600;
  const opTx = await cBNB.write.setOperator([manifest.contracts.factory, until]);
  const opReceipt = await publicClient.waitForTransactionReceipt({ hash: opTx });
  assert.equal(opReceipt.status, 'success');
  const isOp = await cBNB.read.isOperator([deployer.account.address, manifest.contracts.factory]);
  assert.equal(isOp, true, 'Operator should be active');
  console.log(`   ✔ Operator approval tx confirmed:    ${opTx}`);

  const remaining = await publicClient.getBalance({ address: deployer.account.address });
  console.log(`\n✅ ALL LIVE BSC TESTNET CHECKS PASSED! Remaining balance: ${formatEther(remaining)} tBNB\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
