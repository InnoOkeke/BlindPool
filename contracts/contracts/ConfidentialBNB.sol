// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IConfidentialBNB} from "./interfaces/IConfidentialBNB.sol";

/// @title ConfidentialBNB (cBNB)
/// @notice ERC-7984-style confidential wrapped BNB powered by Zama FHE.
///
///         Why 6 decimals (RATE = 1e12 wei per unit)?
///         Native BNB uses 18 decimals, where uint64 tops out at ~18.44 BNB. Scaling by 1e12 gives
///         1 microBNB (0.000001 BNB) precision while allowing encrypted balances up to 18.4 trillion BNB.
///
///         Privacy model:
///           - Wallet addresses are public; all cBNB balances and transfer amounts stay encrypted (euint64).
///           - Insufficient-balance transfers follow Zama's silent-zero-transfer rule so reverts never leak balances.
///           - Unshielding back to native BNB uses Zama v0.14 verifiable public decryption (FHE.makePubliclyDecryptable
///             + FHE.checkSignatures) so native BNB releases are 100% KMS-verified.
contract ConfidentialBNB is ZamaMultiChainConfig, IConfidentialBNB {
    string public constant name = "Confidential BNB";
    string public constant symbol = "cBNB";
    uint8 public constant decimals = 6;
    uint256 public constant override RATE = 1e12; // 1 unit = 0.000001 BNB

    struct UnshieldRequest {
        address requester;
        address recipient;
        euint64 encryptedUnits;
        bool finalized;
    }

    mapping(address account => euint64 balance) private _balances;
    mapping(address holder => mapping(address operator => uint48 until)) private _operators;

    uint256 public nextUnshieldRequestId;
    mapping(uint256 requestId => UnshieldRequest) public unshieldRequests;

    event Shielded(address indexed sender, address indexed recipient, uint64 units);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);
    event ConfidentialTransfer(address indexed from, address indexed to);
    event UnshieldRequested(
        uint256 indexed requestId, address indexed requester, address indexed recipient, bytes32 burnedHandle
    );
    event UnshieldFinalized(uint256 indexed requestId, address indexed recipient, uint64 clearUnits, uint256 weiAmount);

    error ZeroAddress();
    error ZeroAmount();
    error AmountOverflow();
    error NotOperator();
    error InvalidRequest();
    error AlreadyFinalized();
    error NativeTransferFailed();

    /// @inheritdoc IConfidentialBNB
    function confidentialBalanceOf(address account) external view override returns (euint64) {
        return _balances[account];
    }

    /// @inheritdoc IConfidentialBNB
    function isOperator(address holder, address operator) public view override returns (bool) {
        return holder == operator || _operators[holder][operator] >= block.timestamp;
    }

    /// @inheritdoc IConfidentialBNB
    function setOperator(address operator, uint48 until) external override {
        if (operator == address(0)) revert ZeroAddress();
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @inheritdoc IConfidentialBNB
    function shield(address to) external payable override returns (uint64 mintedUnits) {
        if (to == address(0)) revert ZeroAddress();
        uint256 units256 = msg.value / RATE;
        if (units256 == 0) revert ZeroAmount();
        if (units256 > type(uint64).max) revert AmountOverflow();

        mintedUnits = uint64(units256);
        uint256 dust = msg.value % RATE;

        euint64 delta = FHE.asEuint64(mintedUnits);
        _credit(to, delta);

        emit Shielded(msg.sender, to, mintedUnits);

        if (dust > 0) {
            (bool ok,) = payable(msg.sender).call{value: dust}("");
            if (!ok) revert NativeTransferFailed();
        }
    }

    /// @inheritdoc IConfidentialBNB
    function confidentialTransfer(address to, euint64 amount) external override returns (euint64 transferred) {
        transferred = _transfer(msg.sender, to, amount);
    }

    /// @inheritdoc IConfidentialBNB
    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        override
        returns (euint64 transferred)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        transferred = _transfer(msg.sender, to, amount);
    }

    /// @inheritdoc IConfidentialBNB
    function confidentialTransferFrom(address from, address to, euint64 amount)
        external
        override
        returns (euint64 transferred)
    {
        if (!isOperator(from, msg.sender)) revert NotOperator();
        transferred = _transfer(from, to, amount);
    }

    /// @inheritdoc IConfidentialBNB
    function requestUnshield(euint64 amount, address recipient)
        external
        override
        returns (uint256 requestId, euint64 burnedAmount)
    {
        return _requestUnshield(msg.sender, amount, recipient);
    }

    /// @inheritdoc IConfidentialBNB
    function requestUnshieldExternal(externalEuint64 encryptedAmount, bytes calldata inputProof, address recipient)
        external
        override
        returns (uint256 requestId, euint64 burnedAmount)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        return _requestUnshield(msg.sender, amount, recipient);
    }

    /// @inheritdoc IConfidentialBNB
    function finalizeUnshield(uint256 requestId, uint64 clearUnits, bytes calldata decryptionProof) external override {
        UnshieldRequest storage req = unshieldRequests[requestId];
        if (req.recipient == address(0)) revert InvalidRequest();
        if (req.finalized) revert AlreadyFinalized();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(req.encryptedUnits);
        FHE.checkSignatures(handles, abi.encode(clearUnits), decryptionProof);

        req.finalized = true;

        uint256 weiAmount = uint256(clearUnits) * RATE;
        if (weiAmount > 0) {
            (bool ok,) = payable(req.recipient).call{value: weiAmount}("");
            if (!ok) revert NativeTransferFailed();
        }

        emit UnshieldFinalized(requestId, req.recipient, clearUnits, weiAmount);
    }

    /// @notice Returns the bytes32 ciphertext handle for an unshield request (used by frontends/scripts).
    function getUnshieldHandle(uint256 requestId) external view returns (bytes32) {
        return FHE.toBytes32(unshieldRequests[requestId].encryptedUnits);
    }

    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0) || to == address(0)) revert ZeroAddress();

        euint64 fromBal = _balances[from];
        if (!FHE.isInitialized(fromBal)) {
            transferred = FHE.asEuint64(0);
        } else {
            ebool hasEnough = FHE.ge(fromBal, amount);
            transferred = FHE.select(hasEnough, amount, FHE.asEuint64(0));

            euint64 newFromBal = FHE.sub(fromBal, transferred);
            _balances[from] = newFromBal;
            FHE.allowThis(newFromBal);
            FHE.allow(newFromBal, from);
        }

        _credit(to, transferred);

        FHE.allowThis(transferred);
        FHE.allowTransient(transferred, msg.sender);
        FHE.allowTransient(transferred, to);

        emit ConfidentialTransfer(from, to);
    }

    function _requestUnshield(address from, euint64 amount, address recipient)
        internal
        returns (uint256 requestId, euint64 burnedAmount)
    {
        if (recipient == address(0)) revert ZeroAddress();

        euint64 fromBal = _balances[from];
        if (!FHE.isInitialized(fromBal)) {
            burnedAmount = FHE.asEuint64(0);
        } else {
            ebool hasEnough = FHE.ge(fromBal, amount);
            burnedAmount = FHE.select(hasEnough, amount, FHE.asEuint64(0));

            euint64 newFromBal = FHE.sub(fromBal, burnedAmount);
            _balances[from] = newFromBal;
            FHE.allowThis(newFromBal);
            FHE.allow(newFromBal, from);
        }

        FHE.allowThis(burnedAmount);
        FHE.makePubliclyDecryptable(burnedAmount);

        requestId = ++nextUnshieldRequestId;
        unshieldRequests[requestId] = UnshieldRequest({
            requester: from,
            recipient: recipient,
            encryptedUnits: burnedAmount,
            finalized: false
        });

        emit UnshieldRequested(requestId, from, recipient, FHE.toBytes32(burnedAmount));
    }

    function _credit(address to, euint64 amount) internal {
        euint64 current = _balances[to];
        euint64 updated = FHE.isInitialized(current) ? FHE.add(current, amount) : amount;
        _balances[to] = updated;
        FHE.allowThis(updated);
        FHE.allow(updated, to);
    }
}
