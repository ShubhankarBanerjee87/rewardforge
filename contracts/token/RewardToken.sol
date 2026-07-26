// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { AccessControl } from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title RewardToken
/// @notice ERC20 reward token for the RewardForge platform. Access is governed
///         by roles: MINTER_ROLE can mint new rewards, SPENDER_ROLE can pull
///         tokens from a user into the treasury and burn tokens from
///         circulation, and DEFAULT_ADMIN_ROLE manages roles and the treasury.
contract RewardToken is ERC20, AccessControl {
    /// @notice Role allowed to mint new tokens (e.g. the staking vault).
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");

    /// @notice Role allowed to spend tokens into the treasury and burn tokens
    ///         (e.g. the NFT contract and platform redemption backend).
    bytes32 public constant SPENDER_ROLE = keccak256("SPENDER_ROLE");

    /// @notice Destination for tokens collected via {spend}. Initialized to the
    ///         deployer and updatable by an admin through {setTreasury}.
    address public treasury;

    /// @notice Emitted when the treasury address is updated.
    /// @param treasury The new treasury address.
    event TreasurySet(address indexed treasury);

    /// @notice Thrown when {spend} is called while the treasury is unset.
    error TreasuryNotSet();

    /// @param initialOwner Address granted DEFAULT_ADMIN_ROLE, which can grant
    ///        and revoke the mint/spend roles and update the treasury.
    constructor(address initialOwner)
        ERC20("RewardForge Token", "RFG")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
        treasury = msg.sender;
        emit TreasurySet(msg.sender);
    }

    /// @notice Update the treasury address. DEFAULT_ADMIN_ROLE only. Setting it
    ///         to the zero address unsets the treasury and disables {spend}.
    /// @param newTreasury The new treasury address.
    function setTreasury(address newTreasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        treasury = newTreasury;
        emit TreasurySet(newTreasury);
    }

    /// @notice Mint `amount` new tokens to `to`. MINTER_ROLE only.
    /// @param to Recipient of the newly minted tokens.
    /// @param amount Amount of tokens to mint (in wei units, 18 decimals).
    function mint(address to, uint256 amount) external onlyRole(MINTER_ROLE) {
        _mint(to, amount);
    }

    /// @notice Burn `amount` tokens held by `from`. SPENDER_ROLE only. This is an
    ///         administrative burn and is not tied to allowance/spending.
    /// @param from Account whose tokens are burned.
    /// @param amount Amount of tokens to burn (in wei units, 18 decimals).
    function burn(address from, uint256 amount) external onlyRole(SPENDER_ROLE) {
        _burn(from, amount);
    }

    /// @notice Move `amount` tokens from `from` to the treasury. SPENDER_ROLE
    ///         only. Called when a user redeems something on the platform (e.g.
    ///         minting an NFT). Reverts with {TreasuryNotSet} if unset.
    /// @param from Account whose tokens are collected.
    /// @param amount Amount of tokens to collect (in wei units, 18 decimals).
    function spend(address from, uint256 amount) external onlyRole(SPENDER_ROLE) {
        if (treasury == address(0)) revert TreasuryNotSet();
        _transfer(from, treasury, amount);
    }
}
