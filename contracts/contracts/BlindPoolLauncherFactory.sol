// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {LibClone} from "solady/src/utils/LibClone.sol";
import {UpgradeableBeacon} from "solady/src/utils/UpgradeableBeacon.sol";
import {IPortal} from "./flap/IPortal.sol";
import {LauncherFactoryBase} from "./flap/LauncherFactoryBase.sol";
import {LauncherDataSchema, FieldDescriptor} from "./flap/IVaultSchemas.sol";
import {BlindPoolLauncher, BlindPoolConfig} from "./BlindPoolLauncher.sol";

/// @title BlindPoolLauncherFactory
/// @notice Flap Pool Launch `lf-v1` compliant Launcher Factory for BlindPool.
///
///         Supports two clean deployment paths:
///           1. Official Flap Portal path: `Portal.newLauncher{value: saltFee}(factory, abi.encode(BlindPoolConfig))`
///              -> calls `newLauncher` (`onlyHub`), deploys an ERC-1967 beacon proxy, locks salt, and records creator.
///           2. Direct permissionless path: `createDirectLaunch{value: saltFee}(config)`
///              -> lets creators launch immediately on BSC Testnet even before factory audit whitelisting,
///                 still locking the launch salt on Flap's Direct Launch Portal.
///
///         Upgradeability follows Flap's low-risk Guardian-only standard: only the Flap Guardian may
///         call `upgradeVaultImplementation`.
contract BlindPoolLauncherFactory is LauncherFactoryBase {
    address public immutable hub;
    address public immutable guardian;
    address public immutable cBNB;
    address public immutable beacon;

    address[] private _launches;
    mapping(address launcher => bool) public isBlindPoolLauncher;

    event BlindPoolLauncherCreated(
        address indexed factory,
        address indexed launcher,
        address indexed creator,
        bytes32 launchSalt,
        bool portalRegistered
    );
    event FlapLauncherImplementationUpgraded(address implementation);

    error ZeroAddress();

    constructor(address hub_, address guardian_, address cBNB_) {
        if (hub_ == address(0) || guardian_ == address(0) || cBNB_ == address(0)) revert ZeroAddress();
        hub = hub_;
        guardian = guardian_;
        cBNB = cBNB_;

        BlindPoolLauncher impl = new BlindPoolLauncher();
        beacon = address(new UpgradeableBeacon(address(this), address(impl)));
    }

    function _getHub() internal view override returns (address) {
        return hub;
    }

    function _getGuardian() internal view override returns (address) {
        return guardian;
    }

    /// @inheritdoc LauncherFactoryBase
    /// @dev Called by Flap Portal via `Portal.newLauncher(factory, abi.encode(BlindPoolConfig))`.
    function _newLauncher(address creator, bytes calldata data) internal override returns (address launcher) {
        BlindPoolConfig memory config = abi.decode(data, (BlindPoolConfig));
        launcher = _deployAndInit(creator, config, true);
    }

    /// @notice Permissionless entry point for direct BSC Testnet/demo launches without waiting for Portal whitelisting.
    ///         Still locks salt on Flap Portal and launches via `Portal.launchTaxTokenV2`.
    function createDirectLaunch(BlindPoolConfig calldata config) external payable returns (address launcher) {
        launcher = _deployAndInit(msg.sender, config, false);
    }

    function _deployAndInit(address creator, BlindPoolConfig memory config, bool portalRegistered)
        private
        returns (address launcher)
    {
        bytes32 proxySalt = keccak256(abi.encode(config.salt, creator, _launches.length));
        launcher = LibClone.deployDeterministicERC1967BeaconProxy(beacon, proxySalt);
        BlindPoolLauncher(payable(launcher)).initialize{value: msg.value}(
            hub, cBNB, creator, portalRegistered, config
        );

        _launches.push(launcher);
        isBlindPoolLauncher[launcher] = true;

        emit BlindPoolLauncherCreated(address(this), launcher, creator, config.salt, portalRegistered);
    }

    /// @inheritdoc LauncherFactoryBase
    function upgradeVaultImplementation(address newImplementation) external override onlyGuardian {
        UpgradeableBeacon(beacon).upgradeTo(newImplementation);
        emit FlapLauncherImplementationUpgraded(newImplementation);
    }

    function beaconImplementation() external view returns (address) {
        return UpgradeableBeacon(beacon).implementation();
    }

    /// @notice Returns the required native BNB creation fee (Flap Portal salt-lock fee) in wei
    ///         so Flap's Launcher creation UI (`host.quote()`) can auto-populate `msg.value`.
    function quoteCreationFee() external view returns (uint256) {
        return IPortal(hub).SALT_LOCK_FEE();
    }

    function getLaunchCount() external view returns (uint256) {
        return _launches.length;
    }

    function getLaunches(uint256 offset, uint256 limit) external view returns (address[] memory page) {
        uint256 total = _launches.length;
        if (offset >= total) return new address[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        page = new address[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = _launches[i];
        }
    }

    /// @inheritdoc LauncherFactoryBase
    function launcherDataSchema() external pure override returns (LauncherDataSchema memory schema) {
        schema.description =
            "BlindPool anti-sniper launch: encrypted cBNB bids via Zama FHE, fair pro-rata clearing, burned-LP Flap Pool Launch, private refunds, and stealth token claims.";
        schema.isArray = false;

        FieldDescriptor[] memory fields = new FieldDescriptor[](7);
        fields[0] = FieldDescriptor({name: "name", fieldType: "string", description: "Token name", decimals: 0});
        fields[1] = FieldDescriptor({name: "symbol", fieldType: "string", description: "Token symbol", decimals: 0});
        fields[2] = FieldDescriptor({name: "meta", fieldType: "string", description: "Metadata URI", decimals: 0});
        fields[3] = FieldDescriptor({
            name: "salt",
            fieldType: "bytes32",
            description: "CREATE2 salt locked on Flap Portal (vanity-mined 0x7777 for mainnet/testnet Portal)",
            decimals: 0
        });
        fields[4] = FieldDescriptor({
            name: "targetRaiseUnits",
            fieldType: "uint64",
            description: "Target raise in microBNB units (1,000,000 = 1 BNB)",
            decimals: 6
        });
        fields[5] = FieldDescriptor({
            name: "maxBidPerWalletUnits",
            fieldType: "uint64",
            description: "Per-wallet anti-whale bid cap in microBNB units",
            decimals: 6
        });
        fields[6] = FieldDescriptor({
            name: "saleDuration",
            fieldType: "uint64",
            description: "Blind bidding window in seconds",
            decimals: 0
        });
        schema.fields = fields;
    }
}
