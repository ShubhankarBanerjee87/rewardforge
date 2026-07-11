// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

/// @title RewardToken
/// @notice ERC20 reward token for the RewardForge platform. The owner (intended
///         to be the staking vault or platform admin) can mint new rewards,
///         burn tokens from circulation, and pull tokens from a user into the
///         treasury when they redeem something on the platform.
contract RewardToken is ERC20, Ownable {
    /// @notice Destination for tokens collected via {spend}. Initialized to the
    ///         deployer and updatable by the owner through {setTreasury}.
    address public treasury;

    /// @notice Emitted when the treasury address is updated.
    /// @param treasury The new treasury address.
    event TreasurySet(address indexed treasury);

    /// @notice Thrown when {spend} is called while the treasury is unset.
    error TreasuryNotSet();

    /// @param initialOwner Address granted ownership (mint/burn/spend authority).
    constructor(address initialOwner)
        ERC20("RewardForge Token", "RFG")
        Ownable(initialOwner)
    {
        treasury = msg.sender;
        emit TreasurySet(msg.sender);
    }

    /// @notice Update the treasury address. Owner only. Setting it to the zero
    ///         address unsets the treasury and disables {spend}.
    /// @param newTreasury The new treasury address.
    function setTreasury(address newTreasury) external onlyOwner {
        treasury = newTreasury;
        emit TreasurySet(newTreasury);
    }

    /// @notice Mint `amount` new tokens to `to`. Owner only.
    /// @param to Recipient of the newly minted tokens.
    /// @param amount Amount of tokens to mint (in wei units, 18 decimals).
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Burn `amount` tokens held by `from`. Owner only. This is an
    ///         administrative burn and is not tied to allowance/spending.
    /// @param from Account whose tokens are burned.
    /// @param amount Amount of tokens to burn (in wei units, 18 decimals).
    function burn(address from, uint256 amount) external onlyOwner {
        _burn(from, amount);
    }

    /// @notice Move `amount` tokens from `from` to the treasury. Owner only.
    ///         Called by the backend when a user redeems something on the
    ///         platform. Reverts with {TreasuryNotSet} if the treasury is unset.
    /// @param from Account whose tokens are collected.
    /// @param amount Amount of tokens to collect (in wei units, 18 decimals).
    function spend(address from, uint256 amount) external onlyOwner {
        if (treasury == address(0)) revert TreasuryNotSet();
        _transfer(from, treasury, amount);
    }
}
