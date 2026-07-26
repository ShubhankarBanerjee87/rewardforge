// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { ERC721 } from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { IRewardToken } from "./IRewardToken.sol";

/// @title RewardNFT
/// @notice ERC721 collectible for the RewardForge platform. Users mint an NFT by
///         spending RewardToken: {mint} pulls `mintPrice` tokens from the minter
///         into the token's treasury (via {IRewardToken.spend}) and then mints a
///         freshly numbered NFT to them.
/// @dev RewardToken.spend is gated by SPENDER_ROLE, so this contract must be
///      granted SPENDER_ROLE on the RewardToken it points at, otherwise every
///      mint reverts. The NFT owner (this contract's `owner`) is a separate role
///      that only governs the mint price.
contract RewardNFT is ERC721, Ownable {
    /// @notice The RewardToken users spend to mint.
    IRewardToken public immutable rewardToken;

    /// @notice Price of a single mint, denominated in RewardToken (18 decimals).
    ///         Configurable by the owner via {setMintPrice}.
    uint256 public mintPrice;

    /// @notice Monotonically increasing counter backing the next token id.
    uint256 private _nextTokenId;

    /// @notice Emitted when the mint price is updated.
    /// @param mintPrice The new mint price, in RewardToken units.
    event MintPriceSet(uint256 mintPrice);

    /// @notice Emitted when an NFT is minted.
    /// @param minter Account that paid for and received the NFT.
    /// @param tokenId Id of the newly minted token.
    /// @param price RewardToken amount charged for this mint.
    event Minted(address indexed minter, uint256 indexed tokenId, uint256 price);

    /// @notice Thrown when constructed with the zero address for the reward token.
    error RewardTokenNotSet();

    /// @param initialOwner Address granted ownership (mint-price authority).
    /// @param rewardToken_ Address of the RewardToken users spend to mint.
    /// @param mintPrice_ Initial mint price, in RewardToken units (18 decimals).
    constructor(address initialOwner, address rewardToken_, uint256 mintPrice_)
        ERC721("RewardForge NFT", "RFGNFT")
        Ownable(initialOwner)
    {
        if (rewardToken_ == address(0)) revert RewardTokenNotSet();
        rewardToken = IRewardToken(rewardToken_);
        mintPrice = mintPrice_;
        emit MintPriceSet(mintPrice_);
    }

    /// @notice Update the mint price. Owner only.
    /// @param newMintPrice The new mint price, in RewardToken units (18 decimals).
    function setMintPrice(uint256 newMintPrice) external onlyOwner {
        mintPrice = newMintPrice;
        emit MintPriceSet(newMintPrice);
    }

    /// @notice Mint an NFT to the caller, charging `mintPrice` RewardToken.
    /// @dev Pulls tokens from the caller into the treasury first (via
    ///      {IRewardToken.spend}), then mints. A failed spend — insufficient
    ///      balance, unset treasury, or this contract not owning the token —
    ///      reverts the whole mint. Token ids are assigned sequentially from 0.
    /// @return tokenId Id of the newly minted token.
    function mint() external returns (uint256 tokenId) {
        uint256 price = mintPrice;
        rewardToken.spend(msg.sender, price);

        tokenId = _nextTokenId++;
        _safeMint(msg.sender, tokenId);

        emit Minted(msg.sender, tokenId, price);
    }

    /// @notice Total number of NFTs minted so far, which also equals the id that
    ///         the next mint will assign.
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }
}
