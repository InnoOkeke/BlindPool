import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';
import { encodeAbiParameters, keccak256, parseAbiParameters, parseEther, toHex } from 'viem';

const RATE = 10n ** 12n; // 1 cBNB unit = 0.000001 BNB
const TOTAL_SUPPLY = parseEther('1000000');
const POOL_TOKEN = TOTAL_SUPPLY / 2n;
const DISTRIBUTED_TOKEN = TOTAL_SUPPLY - POOL_TOKEN;

describe('BlindPool — Anti-Sniper FHE Launchpad + Flap Pool Launch', async function () {
  const connection = await network.create();
  const { fhevm, viem, provider } = connection;
  const publicClient = await viem.getPublicClient();
  const [deployer, guardian, creator, alice, bob, charlie, aliceStealth, bobStealth, charlieStealth] =
    await viem.getWalletClients();

  async function increaseTime(seconds: number) {
    await provider.request({ method: 'evm_increaseTime', params: [seconds] });
    await provider.request({ method: 'evm_mine', params: [] });
  }

  async function deployStack() {
    await increaseTime(60);
    const portal = await viem.deployContract('MockFlapPortal');
    const cBNB = await viem.deployContract('ConfidentialBNB');
    const factory = await viem.deployContract('BlindPoolLauncherFactory', [
      portal.address,
      guardian.account.address,
      cBNB.address,
    ]);

    // Enable factory on Flap Portal (mirrors Flap's post-audit activation)
    await portal.write.setLauncherFactoryMultiplier([factory.address, 10000, true]);

    return { portal, cBNB, factory };
  }

  function encodeConfig(config: {
    name: string;
    symbol: string;
    meta: string;
    salt: `0x${string}`;
    targetRaiseUnits: bigint;
    maxBidPerWalletUnits: bigint;
    saleDuration: bigint;
  }) {
    return encodeAbiParameters(
      parseAbiParameters(
        '(string name, string symbol, string meta, bytes32 salt, uint64 targetRaiseUnits, uint64 maxBidPerWalletUnits, uint64 saleDuration)',
      ),
      [config],
    );
  }

  it('ConfidentialBNB: shields BNB, transfers privately with silent-zero overflow protection, and unshields with KMS proof', async function () {
    const { cBNB } = await deployStack();

    // 1. Alice shields 1.5 BNB (+ 123 wei dust, which must be refunded)
    await cBNB.write.shield([alice.account.address], {
      account: alice.account,
      value: parseEther('1.5') + 123n,
    });

    const aliceBal1 = await fhevm.helpers.decryptUint64({
      euint64: await cBNB.read.confidentialBalanceOf([alice.account.address]),
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceBal1, 1_500_000n);

    // 2. Alice tries to transfer 5 BNB (more than balance) -> must NOT revert; transfers 0 silently
    const encTooMuch = await fhevm.helpers.encryptUint64({
      value: 5_000_000n,
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    await cBNB.write.confidentialTransfer(
      [bob.account.address, encTooMuch.externalEuint64, encTooMuch.inputProof],
      { account: alice.account },
    );

    const aliceBalAfterFail = await fhevm.helpers.decryptUint64({
      euint64: await cBNB.read.confidentialBalanceOf([alice.account.address]),
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceBalAfterFail, 1_500_000n);

    // 3. Alice unshields 0.5 BNB to Bob via Zama KMS verifiable public decryption
    const encUnshield = await fhevm.helpers.encryptUint64({
      value: 500_000n,
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    const bobEthBefore = await publicClient.getBalance({ address: bob.account.address });
    await cBNB.write.requestUnshieldExternal(
      [encUnshield.externalEuint64, encUnshield.inputProof, bob.account.address],
      { account: alice.account },
    );

    const reqId = await cBNB.read.nextUnshieldRequestId();
    const handle = await cBNB.read.getUnshieldHandle([reqId]);
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: handle,
    });
    assert.equal(clearValue, 500_000n);

    await cBNB.write.finalizeUnshield([reqId, clearValue, checkSignaturesArgs.decryptionProof]);

    const bobEthAfter = await publicClient.getBalance({ address: bob.account.address });
    assert.equal(bobEthAfter - bobEthBefore, parseEther('0.5'));

    const aliceBalFinal = await fhevm.helpers.decryptUint64({
      euint64: await cBNB.read.confidentialBalanceOf([alice.account.address]),
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceBalFinal, 1_000_000n);
  });

  it('End-to-End Oversubscribed Launch: Blind Bidding -> Anti-Whale Cap -> Flap Pool Launch -> Private Refund + Stealth Claim', async function () {
    const { portal, cBNB, factory } = await deployStack();
    assert.equal(await factory.read.factorySpecVersion(), 'lf-v1');

    const saltFee = await portal.read.SALT_LOCK_FEE();
    const salt = keccak256(toHex('BLINDPOOL_LAUNCH_1'));

    const config = {
      name: 'BlindCat',
      symbol: 'BCAT',
      meta: 'ipfs://QmBlindCatMeta',
      salt,
      targetRaiseUnits: 2_000_000n, // 2.0 BNB target
      maxBidPerWalletUnits: 1_500_000n, // 1.5 BNB anti-whale cap per wallet
      saleDuration: 3600n, // 1 hour
    };

    // Creator deploys BlindPool Launcher through Flap's official Portal.newLauncher
    await portal.write.newLauncher([factory.address, encodeConfig(config)], {
      account: creator.account,
      value: saltFee,
    });

    const launches = await factory.read.getLaunches([0n, 10n]);
    assert.equal(launches.length, 1);
    const launcher = await viem.getContractAt('BlindPoolLauncher', launches[0]);

    // Verify Flap metadata compliance (< 4 KB JSON) and salt lock ownership
    const descJson = await launcher.read.description();
    assert.ok(descJson.length > 0 && descJson.length < 4096);
    assert.equal((await portal.read.saltLocker([salt])).toLowerCase(), launcher.address.toLowerCase());

    // Bidders shield BNB into cBNB and authorize the launcher as operator
    const opExpiry = Number((await publicClient.getBlock()).timestamp) + 86400;
    await cBNB.write.shield([alice.account.address], { account: alice.account, value: parseEther('3') });
    await cBNB.write.setOperator([launcher.address, opExpiry], { account: alice.account });

    await cBNB.write.shield([bob.account.address], { account: bob.account, value: parseEther('2') });
    await cBNB.write.setOperator([launcher.address, opExpiry], { account: bob.account });

    await cBNB.write.shield([charlie.account.address], { account: charlie.account, value: parseEther('1') });
    await cBNB.write.setOperator([launcher.address, opExpiry], { account: charlie.account });

    // Alice tries to whale-bid 2.5 BNB -> homomorphic anti-whale cap clamps her to 1.5 BNB!
    const aliceEnc = await fhevm.helpers.encryptUint64({
      value: 2_500_000n,
      contractAddress: launcher.address,
      userAddress: alice.account.address,
    });
    await launcher.write.placeBlindBid([aliceEnc.externalEuint64, aliceEnc.inputProof], {
      account: alice.account,
    });

    // Verify Alice's actual stored bid was silently clamped to 1.5 BNB
    const aliceDecryptedBid = await fhevm.helpers.decryptUint64({
      euint64: await launcher.read.getEncryptedBid([alice.account.address]),
      contractAddress: launcher.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceDecryptedBid, 1_500_000n);

    // Bob bids 1.5 BNB
    const bobEnc = await fhevm.helpers.encryptUint64({
      value: 1_500_000n,
      contractAddress: launcher.address,
      userAddress: bob.account.address,
    });
    await launcher.write.placeBlindBid([bobEnc.externalEuint64, bobEnc.inputProof], {
      account: bob.account,
    });

    // Charlie bids 1.0 BNB
    const charlieEnc = await fhevm.helpers.encryptUint64({
      value: 1_000_000n,
      contractAddress: launcher.address,
      userAddress: charlie.account.address,
    });
    await launcher.write.placeBlindBid([charlieEnc.externalEuint64, charlieEnc.inputProof], {
      account: charlie.account,
    });

    // While bidding is open, bidderCount is 3 but revealedTotalUnits is still 0 (hidden!)
    assert.equal(await launcher.read.bidderCount(), 3n);
    assert.equal(await launcher.read.revealedTotalUnits(), 0n);

    // Fast-forward past deadline & close bidding
    await increaseTime(3605);
    await launcher.write.closeBidding();

    // Only aggregate total (1.5 + 1.5 + 1.0 = 4.0 BNB = 2x oversubscribed) is decrypted via KMS
    const totalHandle = await launcher.read.getEncryptedTotalCommitted();
    const totalDec = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: totalHandle });
    assert.equal(totalDec.clearValue, 4_000_000n);

    await launcher.write.finalizeTotalAndPrepareLaunch([
      totalDec.clearValue,
      totalDec.checkSignaturesArgs.decryptionProof,
    ]);
    assert.equal(await launcher.read.revealedTotalUnits(), 4_000_000n);
    assert.equal(await launcher.read.state(), 2); // UNSHIELDING_LIQUIDITY

    // Verify KMS proof for unshielding exact 2.0 BNB targetRaise -> Execute real Flap Pool Launch!
    const unshieldReqId = await launcher.read.liquidityUnshieldRequestId();
    const unshieldHandle = await cBNB.read.getUnshieldHandle([unshieldReqId]);
    const unshieldDec = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: unshieldHandle });
    assert.equal(unshieldDec.clearValue, 2_000_000n);

    await launcher.write.executeFlapLaunch([
      unshieldDec.clearValue,
      unshieldDec.checkSignaturesArgs.decryptionProof,
    ]);

    assert.equal(await launcher.read.state(), 3); // LAUNCHED
    const tokenAddr = await launcher.read.token();
    const poolAddr = await launcher.read.pool();
    const launchedToken = await viem.getContractAt('MockFlapTaxToken', tokenAddr);

    // Confirm Flap Pool received 2.0 BNB + 500,000 tokens, and Launcher holds 500,000 tokens for bidders
    assert.equal(await publicClient.getBalance({ address: poolAddr }), parseEther('2'));
    assert.equal(await launchedToken.read.balanceOf([poolAddr]), POOL_TOKEN);
    assert.equal(await launchedToken.read.balanceOf([launcher.address]), DISTRIBUTED_TOKEN);

    // Phase 4: Alice prepares settlement -> instant private cBNB excess refund + stealth token claim!
    await launcher.write.prepareMySettlement({ account: alice.account });

    // Alice started with 3.0 BNB -> bid 1.5 BNB (left 1.5) -> filled 0.75 BNB -> 0.75 BNB refunded privately -> 2.25 BNB!
    const aliceCbnbAfterRefund = await fhevm.helpers.decryptUint64({
      euint64: await cBNB.read.confidentialBalanceOf([alice.account.address]),
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceCbnbAfterRefund, 2_250_000n);

    const aliceFilledHandle = await launcher.read.getEncryptedFilledUnits([alice.account.address]);
    const aliceFilledDec = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: aliceFilledHandle });
    assert.equal(aliceFilledDec.clearValue, 750_000n);

    // Alice claims her 187,500 BCAT directly to her fresh stealth wallet (main wallet holds 0 BCAT!)
    await launcher.write.claimTokens(
      [aliceStealth.account.address, aliceFilledDec.clearValue, aliceFilledDec.checkSignaturesArgs.decryptionProof],
      { account: alice.account },
    );
    assert.equal(await launchedToken.read.balanceOf([alice.account.address]), 0n);
    assert.equal(await launchedToken.read.balanceOf([aliceStealth.account.address]), parseEther('187500'));

    // Bob & Charlie settle and claim to their own stealth wallets
    await launcher.write.prepareMySettlement({ account: bob.account });
    const bobFilledDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await launcher.read.getEncryptedFilledUnits([bob.account.address]),
    });
    await launcher.write.claimTokens(
      [bobStealth.account.address, bobFilledDec.clearValue, bobFilledDec.checkSignaturesArgs.decryptionProof],
      { account: bob.account },
    );
    assert.equal(await launchedToken.read.balanceOf([bobStealth.account.address]), parseEther('187500'));

    await launcher.write.prepareMySettlement({ account: charlie.account });
    const charlieFilledDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await launcher.read.getEncryptedFilledUnits([charlie.account.address]),
    });
    await launcher.write.claimTokens(
      [
        charlieStealth.account.address,
        charlieFilledDec.clearValue,
        charlieFilledDec.checkSignaturesArgs.decryptionProof,
      ],
      { account: charlie.account },
    );
    assert.equal(await launchedToken.read.balanceOf([charlieStealth.account.address]), parseEther('125000'));

    // All 500,000 distributed tokens accounted for!
    assert.equal(await launchedToken.read.balanceOf([launcher.address]), 0n);
  });

  it('Failed Launch (Target Missed): returns 100% encrypted cBNB without ever revealing individual bids', async function () {
    const { portal, cBNB, factory } = await deployStack();
    const saltFee = await portal.read.SALT_LOCK_FEE();
    const salt = keccak256(toHex('BLINDPOOL_FAILED_LAUNCH'));

    // Permissionless direct launch path
    await factory.write.createDirectLaunch(
      [
        {
          name: 'QuietMeme',
          symbol: 'QMEME',
          meta: 'ipfs://QmQuiet',
          salt,
          targetRaiseUnits: 2_000_000n, // 2.0 BNB target
          maxBidPerWalletUnits: 1_000_000n,
          saleDuration: 1800n,
        },
      ],
      { account: creator.account, value: saltFee },
    );

    const launches = await factory.read.getLaunches([0n, 10n]);
    const launcher = await viem.getContractAt('BlindPoolLauncher', launches[0]);

    const opExpiry = Number((await publicClient.getBlock()).timestamp) + 86400;
    await cBNB.write.shield([alice.account.address], { account: alice.account, value: parseEther('1') });
    await cBNB.write.setOperator([launcher.address, opExpiry], { account: alice.account });

    const aliceEnc = await fhevm.helpers.encryptUint64({
      value: 500_000n, // 0.5 BNB (< 2.0 BNB target)
      contractAddress: launcher.address,
      userAddress: alice.account.address,
    });
    await launcher.write.placeBlindBid([aliceEnc.externalEuint64, aliceEnc.inputProof], {
      account: alice.account,
    });

    await increaseTime(1805);
    await launcher.write.closeBidding();

    const totalDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await launcher.read.getEncryptedTotalCommitted(),
    });
    assert.equal(totalDec.clearValue, 500_000n);

    await launcher.write.finalizeTotalAndPrepareLaunch([
      totalDec.clearValue,
      totalDec.checkSignaturesArgs.decryptionProof,
    ]);
    assert.equal(await launcher.read.state(), 4); // FAILED

    // Alice recovers 100% of her 0.5 BNB privately in cBNB
    await launcher.write.claimFailedRefund({ account: alice.account });
    const aliceBal = await fhevm.helpers.decryptUint64({
      euint64: await cBNB.read.confidentialBalanceOf([alice.account.address]),
      contractAddress: cBNB.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceBal, 1_000_000n);
  });

  it('Flap Security Invariant: only Guardian may upgrade the Launcher beacon implementation', async function () {
    const { factory } = await deployStack();
    const newImpl = await viem.deployContract('BlindPoolLauncher');

    // Custom error NotGuardian(address) selector = 0xa252c151
    await assert.rejects(
      factory.write.upgradeVaultImplementation([newImpl.address], { account: deployer.account }),
      /NotGuardian|0xa252c151/,
    );

    await factory.write.upgradeVaultImplementation([newImpl.address], { account: guardian.account });
    assert.equal((await factory.read.beaconImplementation()).toLowerCase(), newImpl.address.toLowerCase());
  });

  it('Safety Guards: blocks early close, late bids, non-bidder claims, and double claims', async function () {
    const { portal, cBNB, factory } = await deployStack();
    const saltFee = await portal.read.SALT_LOCK_FEE();
    const salt = keccak256(toHex('BLINDPOOL_GUARD_TEST'));

    await factory.write.createDirectLaunch(
      [
        {
          name: 'GuardToken',
          symbol: 'GRD',
          meta: 'ipfs://QmGuard',
          salt,
          targetRaiseUnits: 1_000_000n,
          maxBidPerWalletUnits: 1_000_000n,
          saleDuration: 600n,
        },
      ],
      { account: creator.account, value: saltFee },
    );

    const launches = await factory.read.getLaunches([0n, 10n]);
    const launcher = await viem.getContractAt('BlindPoolLauncher', launches[0]);

    // Cannot close bidding before deadline
    await assert.rejects(launcher.write.closeBidding());

    // Alice bids 1.0 BNB
    const opExpiry = Number((await publicClient.getBlock()).timestamp) + 86400;
    await cBNB.write.shield([alice.account.address], { account: alice.account, value: parseEther('1') });
    await cBNB.write.setOperator([launcher.address, opExpiry], { account: alice.account });
    const enc = await fhevm.helpers.encryptUint64({
      value: 1_000_000n,
      contractAddress: launcher.address,
      userAddress: alice.account.address,
    });
    await launcher.write.placeBlindBid([enc.externalEuint64, enc.inputProof], { account: alice.account });

    // Advance past deadline -> late bid must revert
    await increaseTime(605);
    const lateEnc = await fhevm.helpers.encryptUint64({
      value: 100_000n,
      contractAddress: launcher.address,
      userAddress: bob.account.address,
    });
    await assert.rejects(
      launcher.write.placeBlindBid([lateEnc.externalEuint64, lateEnc.inputProof], { account: bob.account }),
    );

    // Clear and launch
    assert.equal(await factory.read.quoteCreationFee(), await portal.read.SALT_LOCK_FEE());
    assert.equal(await launcher.read.launched(), false);
    assert.equal(await launcher.read.revealedTotalWei(), 0n);

    await launcher.write.closeBidding();
    const totalDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await launcher.read.getEncryptedTotalCommitted(),
    });
    await launcher.write.finalizeTotalAndPrepareLaunch([
      totalDec.clearValue,
      totalDec.checkSignaturesArgs.decryptionProof,
    ]);
    assert.equal(await launcher.read.revealedTotalWei(), totalDec.clearValue * RATE);
    const reqId = await launcher.read.liquidityUnshieldRequestId();
    const unshieldDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await cBNB.read.getUnshieldHandle([reqId]),
    });
    await launcher.write.executeFlapLaunch([
      unshieldDec.clearValue,
      unshieldDec.checkSignaturesArgs.decryptionProof,
    ]);
    assert.equal(await launcher.read.launched(), true);

    // Non-bidder Bob cannot settle
    await assert.rejects(launcher.write.prepareMySettlement({ account: bob.account }));

    // Alice settles & claims once; second prepare & second claim must revert
    await launcher.write.prepareMySettlement({ account: alice.account });
    await assert.rejects(launcher.write.prepareMySettlement({ account: alice.account }));

    const filledDec = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await launcher.read.getEncryptedFilledUnits([alice.account.address]),
    });
    await launcher.write.claimTokens(
      [aliceStealth.account.address, filledDec.clearValue, filledDec.checkSignaturesArgs.decryptionProof],
      { account: alice.account },
    );
    await assert.rejects(
      launcher.write.claimTokens(
        [aliceStealth.account.address, filledDec.clearValue, filledDec.checkSignaturesArgs.decryptionProof],
        { account: alice.account },
      ),
    );
  });
});
