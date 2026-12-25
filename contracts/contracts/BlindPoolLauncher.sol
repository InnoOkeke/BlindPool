// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {SafeTransferLib} from "solady/src/utils/SafeTransferLib.sol";

import {IPortal, IPortalTypes} from "./flap/IPortal.sol";
import {LauncherBase} from "./flap/LauncherBase.sol";
import {Distribution, DistributionTarget} from "./flap/Distribution.sol";
import {IStrategy} from "./flap/IStrategy.sol";
import {LaunchExtensionHelper} from "./flap/LaunchExtensionHelper.sol";
import {LauncherDescription} from "./flap/LauncherHelper.sol";
import {IConfidentialBNB} from "./interfaces/IConfidentialBNB.sol";

string constant BLINDPOOL_TITLE_ZH = unicode"盲池防夹发射";
string constant BLINDPOOL_TITLE_EN = "BlindPool Anti-Sniper Launch";
string constant BLINDPOOL_SUMMARY_ZH =
    unicode"通过 Zama FHE 全同态加密进行盲拍募资。募资期间所有出价金额加密不可见；结束后统一公平清算并注入 Flap 流动性池，超额资金私密退回，代币可领至任意隐身钱包。";
string constant BLINDPOOL_SUMMARY_EN =
    "Encrypted sealed-bid fair launch powered by Zama FHE and Flap Pool Launch. All bids stay hidden until close; target raise seeds the V2 liquidity pool with burned LP, excess refunds privately in cBNB, and winners claim tokens to any stealth address.";

/// @notice Configuration payload passed when creating a new BlindPool launch.
/// @param name                  Token name.
/// @param symbol                Token symbol.
/// @param meta                  Metadata URI (IPFS / HTTPS).
/// @param salt                  CREATE2 launch salt locked on Flap Portal.
/// @param targetRaiseUnits      Target raise in cBNB units (1 unit = 0.000001 BNB = 1e12 wei).
/// @param maxBidPerWalletUnits  Per-wallet anti-whale cap in cBNB units (enforced homomorphically).
/// @param saleDuration          Blind bidding window duration in seconds.
struct BlindPoolConfig {
    string name;
    string symbol;
    string meta;
    bytes32 salt;
    uint64 targetRaiseUnits;
    uint64 maxBidPerWalletUnits;
    uint64 saleDuration;
}

/// @title BlindPoolLauncher
/// @notice Anti-sniper confidential token launcher combining Zama FHE with Flap Pool Launch.
///
///         4-Step Lifecycle (Zero Ambiguity):
///           1. BIDDING: Users bid encrypted cBNB amounts (capped homomorphically per wallet).
///              No one can see individual bid sizes or total pool demand while open.
///           2. REVEALING_TOTAL: Once the timer ends, ONLY the aggregate total committed cBNB is
///              marked publicly decryptable and verified via Zama KMS (FHE.checkSignatures).
///              - If total < targetRaise -> FAILED: every bidder claims 100% encrypted cBNB refund
///                without ever revealing their bid amount.
///           3. UNSHIELDING_LIQUIDITY -> LAUNCHED: Only the exact targetRaise is unwrapped from
///              cBNB to native BNB and passed to Flap's Direct Launch Portal (`launchTaxTokenV2`),
///              atomically deploying the token, seeding the V2 pool with 50% supply, and burning LP.
///           4. SETTLEMENT (STEALTH CLAIM + PRIVATE REFUND):
///              - `prepareMySettlement()` homomorphically computes each bidder's fair pro-rata fill
///                and immediately refunds oversubscribed excess in ENCRYPTED cBNB.
///              - `claimTokens(stealthRecipient, ...)` verifies the bidder's filled amount via KMS
///                and sends their launched tokens to ANY fresh stealth address they choose.
contract BlindPoolLauncher is LauncherBase, Initializable, IStrategy {
    using SafeTransferLib for address;

    enum LaunchState {
        BIDDING,
        REVEALING_TOTAL,
        UNSHIELDING_LIQUIDITY,
        LAUNCHED,
        FAILED
    }

    /// @notice Total token supply minted by Flap Portal: 1,000,000 tokens (18 decimals).
    uint256 public constant TOTAL_SUPPLY = 1_000_000 ether;
    /// @notice 50% of supply goes straight into the Flap V2 liquidity pool (LP burned).
    uint256 public constant POOL_TOKEN = TOTAL_SUPPLY / 2;
    /// @notice 50% of supply is distributed pro-rata to BlindPool bidders.
    uint256 public constant DISTRIBUTED_TOKEN = TOTAL_SUPPLY - POOL_TOKEN;

    /// @notice Flap Direct Launch Portal (Hub).
    address public hub;
    /// @notice Confidential wrapped BNB (cBNB) rail used for encrypted escrow.
    IConfidentialBNB public cBNB;
    /// @notice Human creator who initiated this launch.
    address public creator;
    /// @notice True if created via `Portal.newLauncher` (enables Flap creator extension).
    bool public isPortalRegistered;

    bytes32 public launchSalt;
    uint64 public targetRaiseUnits;
    uint64 public maxBidPerWalletUnits;
    uint256 public saleDeadline;

    string public name;
    string public symbol;
    string public meta;

    LaunchState public state;
    uint256 public bidderCount;

    /// @dev Running homomorphic sum of all encrypted bids in cBNB units.
    euint64 private _encryptedTotalCommitted;
    /// @notice Publicly verified aggregate demand (set only after bidding closes).
    uint64 public revealedTotalUnits;

    /// @notice Pending cBNB unshield request ID used to unwrap exact `targetRaiseUnits` for Flap launch.
    uint256 public liquidityUnshieldRequestId;

    /// @dev Reentrancy / callback authorization guard while `Portal.launchTaxTokenV2` executes.
    bool private _launching;
    bool private _distributionInitialized;

    /// @notice Launched token and V2 DEX pool addresses returned by Flap Portal.
    address public token;
    address public pool;

    /// @dev Per-bidder encrypted cumulative bid (cBNB units).
    mapping(address bidder => euint64) private _bids;
    mapping(address bidder => bool) public hasBid;

    /// @dev Per-bidder homomorphically computed filled quote (cBNB units), populated by `prepareMySettlement`.
    mapping(address bidder => euint64) private _filledUnits;
    mapping(address bidder => bool) public settlementPrepared;
    mapping(address bidder => bool) public tokensClaimed;
    mapping(address bidder => bool) public failedRefundClaimed;

    event BlindBidSubmitted(address indexed bidder, uint256 bidderCount);
    event TotalRevealRequested(bytes32 encryptedTotalHandle);
    event AuctionCleared(uint64 revealedTotalUnits, uint64 targetRaiseUnits, bool succeeded);
    event LiquidityUnshieldRequested(uint256 indexed unshieldRequestId, uint64 targetRaiseUnits);
    event FlapPoolLaunched(address indexed token, address indexed pool, uint256 poolQuoteWei, uint256 poolToken);
    event SettlementPrepared(address indexed bidder, bytes32 filledUnitsHandle);
    event TokensClaimed(address indexed bidder, address indexed stealthRecipient, uint256 tokenAmount);
    event FailedRefundClaimed(address indexed bidder);

    error InvalidConfig();
    error InvalidState();
    error BiddingClosed();
    error BiddingStillOpen();
    error LaunchInProgress();
    error UnauthorizedDistribution();
    error NoBidFound();
    error AlreadyPrepared();
    error SettlementNotPrepared();
    error AlreadyClaimed();
    error ZeroRecipient();
    error UnshieldMismatch();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initializes a new BlindPool beacon proxy and locks its launch salt on Flap Portal.
    function initialize(
        address hub_,
        address cBNB_,
        address creator_,
        bool isPortalRegistered_,
        BlindPoolConfig calldata c
    ) external payable initializer {
        if (hub_ == address(0) || cBNB_ == address(0) || creator_ == address(0)) revert InvalidConfig();
        if (c.salt == bytes32(0) || c.targetRaiseUnits == 0 || c.saleDuration == 0) revert InvalidConfig();
        if (c.maxBidPerWalletUnits == 0 || c.maxBidPerWalletUnits > c.targetRaiseUnits) revert InvalidConfig();
        if (bytes(c.name).length == 0 || bytes(c.symbol).length == 0) revert InvalidConfig();
        if (bytes(c.name).length > 64 || bytes(c.symbol).length > 16) revert InvalidConfig();

        // Beacon proxies do not execute constructor storage writes; configure Zama FHE coprocessor here.
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());

        hub = hub_;
        cBNB = IConfidentialBNB(cBNB_);
        creator = creator_;
        isPortalRegistered = isPortalRegistered_;
        launchSalt = c.salt;
        targetRaiseUnits = c.targetRaiseUnits;
        maxBidPerWalletUnits = c.maxBidPerWalletUnits;
        saleDeadline = block.timestamp + c.saleDuration;
        name = c.name;
        symbol = c.symbol;
        meta = c.meta;
        state = LaunchState.BIDDING;

        uint256 fee = IPortal(hub_).SALT_LOCK_FEE();
        if (msg.value != fee) revert InvalidConfig();
        IPortal(hub_).lockSalt{value: fee}(c.salt, uint8(IPortalTypes.LaunchKind.DIRECT_V2_POOL_TAX));
    }

    /// @notice Required by Zama Protocol for multi-chain FHEVM discovery.
    function confidentialProtocolId() public view returns (uint256) {
        return ZamaConfig.getConfidentialProtocolId();
    }

    /// @notice Version tag for Flap beacon upgrade tracking.
    function version() external pure returns (string memory) {
        return "1.0.0";
    }

    /// @inheritdoc LauncherBase
    function _getHub() internal view override returns (address) {
        return hub;
    }

    /// @inheritdoc LauncherBase
    function _description() internal view override returns (LauncherDescription memory d) {
        d.name = name;
        d.symbol = symbol;
        d.quoteToken = address(0); // native BNB pool launch
        d.targetRaise = uint256(targetRaiseUnits) * cBNB.RATE();
        d.poolTokenRatio = (POOL_TOKEN * 1e18) / TOTAL_SUPPLY;
        d.titleZh = BLINDPOOL_TITLE_ZH;
        d.titleEn = BLINDPOOL_TITLE_EN;
        d.summaryZh = BLINDPOOL_SUMMARY_ZH;
        d.summaryEn = BLINDPOOL_SUMMARY_EN;
    }

    /// @notice Allows receiving unwrapped native BNB from ConfidentialBNB during settlement.
    receive() external payable {}

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 1: Encrypted Blind Bidding
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Submit an encrypted bid in cBNB units.
    ///         Caller must first authorize this launcher via `cBNB.setOperator(address(this), until)`.
    ///         Per-wallet anti-whale cap is enforced homomorphically without leaking bid sizes.
    function placeBlindBid(externalEuint64 encryptedBidUnits, bytes calldata inputProof) external {
        if (state != LaunchState.BIDDING) revert InvalidState();
        if (block.timestamp >= saleDeadline) revert BiddingClosed();

        euint64 requested = FHE.fromExternal(encryptedBidUnits, inputProof);
        euint64 prevBid = _bids[msg.sender];
        euint64 cap = FHE.asEuint64(maxBidPerWalletUnits);

        // Homomorphically cap cumulative wallet bid at `maxBidPerWalletUnits`.
        euint64 remainingCap;
        if (FHE.isInitialized(prevBid)) {
            ebool underCap = FHE.lt(prevBid, cap);
            remainingCap = FHE.select(underCap, FHE.sub(cap, prevBid), FHE.asEuint64(0));
        } else {
            remainingCap = cap;
        }
        euint64 cappedBid = FHE.min(requested, remainingCap);

        // Grant transient ACL so cBNB can read `cappedBid` during confidentialTransferFrom.
        FHE.allowTransient(cappedBid, address(cBNB));
        euint64 actualTransferred = cBNB.confidentialTransferFrom(msg.sender, address(this), cappedBid);

        euint64 newBid = FHE.isInitialized(prevBid) ? FHE.add(prevBid, actualTransferred) : actualTransferred;
        _bids[msg.sender] = newBid;
        FHE.allowThis(newBid);
        FHE.allow(newBid, msg.sender);

        euint64 newTotal = FHE.isInitialized(_encryptedTotalCommitted)
            ? FHE.add(_encryptedTotalCommitted, actualTransferred)
            : actualTransferred;
        _encryptedTotalCommitted = newTotal;
        FHE.allowThis(newTotal);

        if (!hasBid[msg.sender]) {
            hasBid[msg.sender] = true;
            bidderCount += 1;
        }

        emit BlindBidSubmitted(msg.sender, bidderCount);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 2: Close Bidding & Verify Aggregate Total (Individual Bids Stay Private)
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Closes the blind window after `saleDeadline` and marks ONLY the aggregate total
    ///         publicly decryptable so Zama KMS can sign the clearing total.
    function closeBidding() external {
        if (state != LaunchState.BIDDING) revert InvalidState();
        if (block.timestamp < saleDeadline) revert BiddingStillOpen();

        if (!FHE.isInitialized(_encryptedTotalCommitted) || bidderCount == 0) {
            state = LaunchState.FAILED;
            revealedTotalUnits = 0;
            emit AuctionCleared(0, targetRaiseUnits, false);
            return;
        }

        state = LaunchState.REVEALING_TOTAL;
        FHE.makePubliclyDecryptable(_encryptedTotalCommitted);
        emit TotalRevealRequested(FHE.toBytes32(_encryptedTotalCommitted));
    }

    /// @notice Verifies the Zama KMS decryption proof for the aggregate committed total.
    ///         - If total >= targetRaiseUnits: initiates unshielding of exact `targetRaiseUnits` to native BNB.
    ///         - If total < targetRaiseUnits: marks launch FAILED so bidders claim private 100% cBNB refunds.
    function finalizeTotalAndPrepareLaunch(uint64 clearTotalUnits, bytes calldata decryptionProof) external {
        if (state != LaunchState.REVEALING_TOTAL) revert InvalidState();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(_encryptedTotalCommitted);
        FHE.checkSignatures(handles, abi.encode(clearTotalUnits), decryptionProof);

        revealedTotalUnits = clearTotalUnits;

        if (clearTotalUnits < targetRaiseUnits) {
            state = LaunchState.FAILED;
            emit AuctionCleared(clearTotalUnits, targetRaiseUnits, false);
            return;
        }

        emit AuctionCleared(clearTotalUnits, targetRaiseUnits, true);

        // Request unshield of ONLY exact `targetRaiseUnits` for the Flap DEX pool.
        // All oversubscribed excess stays encrypted in cBNB for private refunds!
        euint64 poolUnits = FHE.asEuint64(targetRaiseUnits);
        FHE.allowTransient(poolUnits, address(cBNB));
        (uint256 reqId,) = cBNB.requestUnshield(poolUnits, address(this));

        liquidityUnshieldRequestId = reqId;
        state = LaunchState.UNSHIELDING_LIQUIDITY;
        emit LiquidityUnshieldRequested(reqId, targetRaiseUnits);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 3: Atomic Flap Pool Launch (Real Token + V2 DEX Pool + Burned LP)
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Finalizes the cBNB -> native BNB unshield for `targetRaiseUnits` and atomically launches
    ///         the token + burned-LP V2 liquidity pool through Flap's Direct Launch Portal.
    function executeFlapLaunch(uint64 clearUnshieldedUnits, bytes calldata unshieldProof) external {
        if (state != LaunchState.UNSHIELDING_LIQUIDITY) revert InvalidState();
        if (_launching) revert LaunchInProgress();
        if (clearUnshieldedUnits != targetRaiseUnits) revert UnshieldMismatch();

        // Step 1: Receive exact native BNB from ConfidentialBNB via KMS proof verification.
        cBNB.finalizeUnshield(liquidityUnshieldRequestId, clearUnshieldedUnits, unshieldProof);

        uint256 poolQuoteWei = uint256(targetRaiseUnits) * cBNB.RATE();

        // Step 2: Build Flap Pool Launch params & route 50% supply back to this Launcher for bidders.
        IPortalTypes.CreateTaxTokenParams memory p = _buildFlapParams(poolQuoteWei);
        Distribution memory dist = Distribution({
            target: DistributionTarget.EXPLICIT,
            strategy: address(this),
            amount: uint128(DISTRIBUTED_TOKEN),
            configData: ""
        });
        IPortalTypes.CreatorBuyParams memory creatorBuy;

        _launching = true;
        (address token_, address pool_) = IPortal(hub).launchTaxTokenV2{value: poolQuoteWei}(p, dist, creatorBuy);
        _launching = false;

        token = token_;
        pool = pool_;
        state = LaunchState.LAUNCHED;

        emit FlapPoolLaunched(token_, pool_, poolQuoteWei, POOL_TOKEN);
    }

    /// @inheritdoc IStrategy
    /// @dev Portal callback inside `executeFlapLaunch()`. Pulls 100% of the approved 50% token supply.
    function initializeDistribution(address token_, uint256 amount, bytes calldata, bytes32)
        external
        override
        onlyHub
    {
        if (!_launching || _distributionInitialized) revert UnauthorizedDistribution();
        if (token_ == address(0) || amount != DISTRIBUTED_TOKEN) revert InvalidConfig();

        _distributionInitialized = true;
        token = token_;

        token_.safeTransferFrom(msg.sender, address(this), amount);
        emit FlapDistributionInitialized(token_, amount);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 4: Confidential Excess Refund + Copy-Trade-Proof Stealth Token Claim
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Homomorphically computes the caller's fair pro-rata fill and excess refund:
    ///           - Immediately refunds oversubscribed excess in ENCRYPTED cBNB (never revealed publicly).
    ///           - Marks only the caller's `filledUnits` publicly decryptable so they can claim public tokens
    ///             to any stealth address in `claimTokens`.
    function prepareMySettlement() external {
        if (state != LaunchState.LAUNCHED) revert InvalidState();
        if (!hasBid[msg.sender]) revert NoBidFound();
        if (settlementPrepared[msg.sender]) revert AlreadyPrepared();

        settlementPrepared[msg.sender] = true;

        euint64 userBid = _bids[msg.sender];

        // Homomorphic pro-rata math (overflow-free in euint128):
        //   filledUnits = (userBid * targetRaiseUnits) / revealedTotalUnits
        //   refundUnits = userBid - filledUnits
        euint128 scaled = FHE.mul(FHE.asEuint128(userBid), uint128(targetRaiseUnits));
        euint64 filled = FHE.asEuint64(FHE.div(scaled, uint128(revealedTotalUnits)));
        euint64 refund = FHE.sub(userBid, filled);

        _filledUnits[msg.sender] = filled;
        FHE.allowThis(filled);
        FHE.allow(filled, msg.sender);
        FHE.makePubliclyDecryptable(filled);

        // Refund oversubscribed portion immediately in encrypted cBNB.
        FHE.allowTransient(refund, address(cBNB));
        cBNB.confidentialTransfer(msg.sender, refund);

        emit SettlementPrepared(msg.sender, FHE.toBytes32(filled));
    }

    /// @notice Claim launched tokens to ANY `stealthRecipient` address (breaking main-wallet tracking!).
    ///         Verifies the bidder's `clearFilledUnits` against Zama KMS signatures.
    function claimTokens(address stealthRecipient, uint64 clearFilledUnits, bytes calldata decryptionProof) external {
        if (state != LaunchState.LAUNCHED) revert InvalidState();
        if (stealthRecipient == address(0)) revert ZeroRecipient();
        if (!settlementPrepared[msg.sender]) revert SettlementNotPrepared();
        if (tokensClaimed[msg.sender]) revert AlreadyClaimed();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(_filledUnits[msg.sender]);
        FHE.checkSignatures(handles, abi.encode(clearFilledUnits), decryptionProof);

        tokensClaimed[msg.sender] = true;

        uint256 tokenAmount = (uint256(clearFilledUnits) * DISTRIBUTED_TOKEN) / uint256(targetRaiseUnits);
        if (tokenAmount > 0) {
            token.safeTransfer(stealthRecipient, tokenAmount);
        }

        emit TokensClaimed(msg.sender, stealthRecipient, tokenAmount);
    }

    /// @notice If the launch missed `targetRaiseUnits`, returns 100% of the caller's encrypted cBNB
    ///         without EVER decrypting or revealing how much they bid.
    function claimFailedRefund() external {
        if (state != LaunchState.FAILED) revert InvalidState();
        if (!hasBid[msg.sender]) revert NoBidFound();
        if (failedRefundClaimed[msg.sender]) revert AlreadyClaimed();

        failedRefundClaimed[msg.sender] = true;

        euint64 userBid = _bids[msg.sender];
        FHE.allowTransient(userBid, address(cBNB));
        cBNB.confidentialTransfer(msg.sender, userBid);

        emit FailedRefundClaimed(msg.sender);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // View Helpers for Frontend & Verification
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Returns the encrypted bid handle for `bidder` (decryptable privately only by `bidder`).
    function getEncryptedBid(address bidder) external view returns (euint64) {
        return _bids[bidder];
    }

    /// @notice Returns the encrypted aggregate total handle (publicly decryptable only after `closeBidding`).
    function getEncryptedTotalCommitted() external view returns (euint64) {
        return _encryptedTotalCommitted;
    }

    /// @notice Returns the encrypted filled units handle for `bidder` (populated after `prepareMySettlement`).
    function getEncryptedFilledUnits(address bidder) external view returns (euint64) {
        return _filledUnits[bidder];
    }

    /// @notice Returns target raise in wei (for UI display).
    function targetRaiseWei() external view returns (uint256) {
        return uint256(targetRaiseUnits) * cBNB.RATE();
    }

    /// @notice Returns per-wallet anti-whale cap in wei (for UI display).
    function maxBidPerWalletWei() external view returns (uint256) {
        return uint256(maxBidPerWalletUnits) * cBNB.RATE();
    }

    /// @notice Returns publicly revealed aggregate demand in wei once bidding closes (0 while hidden).
    function revealedTotalWei() external view returns (uint256) {
        return uint256(revealedTotalUnits) * cBNB.RATE();
    }

    /// @notice Convenience boolean for Flap Launcher UI hosts (`state == LAUNCHED`).
    function launched() external view returns (bool) {
        return state == LaunchState.LAUNCHED;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Flap Launch Parameters
    // ─────────────────────────────────────────────────────────────────────────

    function _buildFlapParams(uint256 poolQuoteWei) private view returns (IPortalTypes.CreateTaxTokenParams memory p) {
        p.name = name;
        p.symbol = symbol;
        p.meta = meta;
        p.totalSupply = TOTAL_SUPPLY;
        p.salt = launchSalt;
        p.quoteToken = address(0); // native BNB
        p.dexId = 0;
        p.poolQuote = poolQuoteWei;
        p.poolToken = POOL_TOKEN;
        p.buyTaxRate = 100; // 1% buy tax
        p.sellTaxRate = 100; // 1% sell tax
        p.taxDuration = 30 days;
        p.antiFarmerDuration = 1 days;
        p.feeConfigs = _feeConfigs();
        p.antiSniperMode = 0;
        p.exemptWindow = 0;
        p.exemptAddrs = new address[](0);
        p.creatorBuyQuote = 0;

        // Only attach Flap's creator display extension when created via Portal.newLauncher (recorded Launcher).
        if (isPortalRegistered) {
            (p.extensionID, p.extensionData) = LaunchExtensionHelper.encodeCreator(creator);
        }
        p.commissionReceiver = address(0);
    }

    /// @dev Fair community tax split summing to 10,000 bps: 20% burn, 30% auto-LP, 50% holder dividends.
    function _feeConfigs() private pure returns (IPortalTypes.FeeConfig[] memory fees) {
        fees = new IPortalTypes.FeeConfig[](3);
        fees[0] = IPortalTypes.FeeConfig({feeType: IPortalTypes.FeeSlotType.DEFLATION, bps: 2000, configData: ""});
        fees[1] = IPortalTypes.FeeConfig({feeType: IPortalTypes.FeeSlotType.LP_BPS, bps: 3000, configData: ""});
        fees[2] = IPortalTypes.FeeConfig({
            feeType: IPortalTypes.FeeSlotType.DIVIDEND,
            bps: 5000,
            configData: abi.encode(
                IPortalTypes.FeeConfigDividend({
                    dividendToken: address(0), // native BNB dividends
                    minimumShareBalance: TOTAL_SUPPLY / 1000 // 0.1% of supply
                })
            )
        });
    }
}
