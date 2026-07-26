// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title IRewardToken
/// @notice Minimal interface onto the RewardToken functions that RewardNFT
///         depends on. RewardNFT only needs to pull tokens from a minter into
///         the treasury via {spend}; the treasury destination is configured on
///         the token itself, not here.
interface IRewardToken {
    /// @notice Move `amount` tokens from `from` to the token's treasury.
    /// @dev On RewardToken this is gated by SPENDER_ROLE, so the caller
    ///      (RewardNFT) must be granted SPENDER_ROLE for minting to succeed.
    /// @param from Account whose tokens are collected.
    /// @param amount Amount of tokens to collect (in wei units, 18 decimals).
    function spend(address from, uint256 amount) external;
}
