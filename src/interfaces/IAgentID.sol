// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Minimal BSC registry interface for Binance Agent ID (SPACE ID .ai).
/// @dev Mainnet: 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F (chainId 56).
interface IAgentID {
    function balanceOf(address account) external view returns (uint256);
}
