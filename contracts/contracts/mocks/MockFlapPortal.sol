// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IPortal, IPortalTypes} from "../flap/IPortal.sol";
import {ILauncherFactory, LauncherRecord} from "../flap/ILauncher.sol";
import {Distribution, DistributionTarget} from "../flap/Distribution.sol";
import {IStrategy} from "../flap/IStrategy.sol";

/// @notice Minimal ERC-20 minted by MockFlapPortal to mirror Flap's Pool Launch token deployment in local tests.
contract MockFlapTaxToken is ERC20 {
    string public meta;

    constructor(string memory name_, string memory symbol_, string memory meta_, uint256 totalSupply_, address holder)
        ERC20(name_, symbol_)
    {
        meta = meta_;
        _mint(holder, totalSupply_);
    }
}

/// @notice Local test stand-in for Flap's Direct Launch Portal (0x000042108465206185A077Edc3F3fd2b49060000).
///         Enforces Flap's key invariants:
///           - Launcher must lock its own salt (locker == msg.sender)
///           - Each Launcher may launch at most once
///           - Native launch requires msg.value == p.poolQuote + p.creatorBuyQuote
///           - Distribution remainder callback must consume 100% of approved token allowance
contract MockFlapPortal is IPortal {
    uint256 public constant override SALT_LOCK_FEE = 0.001 ether;

    uint256 public override featureFlags;

    mapping(bytes32 salt => address locker) public saltLocker;
    mapping(address launcher => LauncherRecord record) private _launchers;
    mapping(address launcher => bool) public launcherHasLaunched;
    mapping(address factory => bool) private _factoryEnabled;
    mapping(address factory => uint16) private _factoryMultiplier;
    mapping(address token => address) public tokenPool;

    event SaltLocked(bytes32 indexed salt, address indexed locker, uint8 kind);
    event FlapNewLauncherCreated(address indexed factory, address indexed launcher, address indexed creator);
    event FlapDirectLaunched(
        address indexed token,
        address indexed pool,
        address indexed launcher,
        uint256 poolQuote,
        uint256 poolToken
    );

    error InvalidSaltFee();
    error SaltAlreadyLocked();
    error FlapSaltLockedByAnotherUser();
    error LauncherFactoryNotEnabled();
    error LauncherAlreadyLaunched();
    error InvalidNativeValue();
    error InvalidSupplySplit();
    error AllowanceNotFullyConsumed();

    function lockSalt(bytes32 salt, uint8 kind) external payable override {
        if (msg.value != SALT_LOCK_FEE) revert InvalidSaltFee();
        if (saltLocker[salt] != address(0)) revert SaltAlreadyLocked();
        saltLocker[salt] = msg.sender;
        emit SaltLocked(salt, msg.sender, kind);
    }

    function newLauncher(address launcherFactory, bytes calldata data)
        external
        payable
        override
        returns (address launcher)
    {
        if (!_factoryEnabled[launcherFactory]) revert LauncherFactoryNotEnabled();
        launcher = ILauncherFactory(launcherFactory).newLauncher{value: msg.value}(msg.sender, data);
        _launchers[launcher] = LauncherRecord({launcherFactory: launcherFactory});
        emit FlapNewLauncherCreated(launcherFactory, launcher, msg.sender);
    }

    function launchTaxTokenV2(
        IPortalTypes.CreateTaxTokenParams calldata p,
        Distribution calldata distribution,
        IPortalTypes.CreatorBuyParams calldata
    ) external payable override returns (address token, address pool) {
        if (saltLocker[p.salt] != msg.sender) revert FlapSaltLockedByAnotherUser();
        if (launcherHasLaunched[msg.sender]) revert LauncherAlreadyLaunched();
        if (p.quoteToken == address(0) && msg.value != p.poolQuote + p.creatorBuyQuote) {
            revert InvalidNativeValue();
        }
        if (p.poolToken == 0 || p.poolToken > p.totalSupply) revert InvalidSupplySplit();

        uint256 remainder = p.totalSupply - p.poolToken;
        if (remainder > 0 && distribution.amount != remainder) revert InvalidSupplySplit();

        launcherHasLaunched[msg.sender] = true;

        MockFlapTaxToken deployed = new MockFlapTaxToken(p.name, p.symbol, p.meta, p.totalSupply, address(this));
        token = address(deployed);
        pool = address(uint160(uint256(keccak256(abi.encodePacked(token, p.salt, "FLAP_V2_POOL")))));
        tokenPool[token] = pool;

        // Seed pool side (tokens + native quote)
        deployed.transfer(pool, p.poolToken);
        if (p.quoteToken == address(0) && p.poolQuote > 0) {
            (bool ok,) = payable(pool).call{value: p.poolQuote}("");
            require(ok, "Pool quote transfer failed");
        }

        // Hand off reserved distribution remainder to the Launcher (IStrategy)
        if (remainder > 0) {
            require(distribution.target == DistributionTarget.EXPLICIT, "Only EXPLICIT in mock");
            deployed.approve(distribution.strategy, remainder);
            IStrategy(distribution.strategy).initializeDistribution(token, remainder, distribution.configData, p.salt);
            if (deployed.allowance(address(this), distribution.strategy) != 0) {
                revert AllowanceNotFullyConsumed();
            }
        }

        emit FlapDirectLaunched(token, pool, msg.sender, p.poolQuote, p.poolToken);
    }

    function getLauncher(address launcher) external view override returns (LauncherRecord memory record) {
        return _launchers[launcher];
    }

    function getLaunchVault(address) external pure override returns (address, address) {
        return (address(0), address(0));
    }

    function setCreationPaused(bool paused) external override {
        featureFlags = paused ? 1 : 0;
    }

    function setVaultFactoryMultiplier(address, uint16, bool) external override {}

    function setLauncherFactoryMultiplier(address factory, uint16 newMultiplier, bool enabled) external override {
        _factoryEnabled[factory] = enabled;
        _factoryMultiplier[factory] = newMultiplier;
    }

    function launcherFactoryMultiplier(address factory)
        external
        view
        override
        returns (bool enabled, uint16 multiplierBps)
    {
        return (_factoryEnabled[factory], _factoryMultiplier[factory]);
    }
}
