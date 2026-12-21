// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title IConfidentialBNB
/// @notice Minimal ERC-7984-style confidential wrapped BNB interface used by BlindPool.
///         1 unit = 1e12 wei (0.000001 BNB, 6 decimals) so euint64 safely holds up to 18.4T BNB.
interface IConfidentialBNB {
    /// @notice Wei per 1 confidential unit (1e12 wei = 1 microBNB).
    function RATE() external view returns (uint256);

    /// @notice Encrypted balance handle for `account`.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Check whether `operator` is currently authorized to transfer `holder`'s cBNB.
    function isOperator(address holder, address operator) external view returns (bool);

    /// @notice Authorize `operator` until timestamp `until` (set 0 to revoke).
    function setOperator(address operator, uint48 until) external;

    /// @notice Shield native BNB (`msg.value`) into encrypted cBNB for `to`.
    function shield(address to) external payable returns (uint64 mintedUnits);

    /// @notice Transfer an encrypted amount from `msg.sender` to `to` (silent-zero if balance < amount).
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfer an encrypted amount from `from` to `to` by an approved operator (silent-zero if insufficient).
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfer using an externally encrypted input + proof (convenience for direct user transfers).
    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred);

    /// @notice Step 1 of unshielding: burns an encrypted amount from `msg.sender` and marks the burned handle
    ///         publicly decryptable so Zama KMS can sign its cleartext value.
    function requestUnshield(euint64 amount, address recipient)
        external
        returns (uint256 requestId, euint64 burnedAmount);

    /// @notice Step 1 (external input): user-facing unshield entry point.
    function requestUnshieldExternal(externalEuint64 encryptedAmount, bytes calldata inputProof, address recipient)
        external
        returns (uint256 requestId, euint64 burnedAmount);

    /// @notice Step 2 of unshielding: verifies the Zama KMS decryption proof and sends native BNB to `recipient`.
    function finalizeUnshield(uint256 requestId, uint64 clearUnits, bytes calldata decryptionProof) external;
}
