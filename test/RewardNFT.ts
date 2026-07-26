import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("RewardNFT", function () {
  const MINT_PRICE = ethers.parseEther("10");

  // Deploys RewardToken and RewardNFT wired together:
  //  - `treasury` (bob) is where spent tokens land,
  //  - the NFT contract is granted SPENDER_ROLE so it can call spend(),
  //  - alice is funded with reward tokens to mint with.
  async function deployFixture() {
    const [owner, alice, bob] = await ethers.getSigners();

    const token = await ethers.deployContract("RewardToken", [owner.address]);
    const nft = await ethers.deployContract("RewardNFT", [
      owner.address,
      await token.getAddress(),
      MINT_PRICE,
    ]);

    // Point the treasury at bob so it is distinct from the minter.
    await token.setTreasury(bob.address);
    // Grant the owner MINTER_ROLE and fund alice so she can afford mints.
    await token.grantRole(await token.MINTER_ROLE(), owner.address);
    await token.mint(alice.address, ethers.parseEther("100"));
    // Grant the NFT contract SPENDER_ROLE so RewardNFT.mint can call spend.
    await token.grantRole(await token.SPENDER_ROLE(), await nft.getAddress());

    return { token, nft, owner, alice, bob };
  }

  describe("Deployment", function () {
    it("sets the NFT name and symbol", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);
      expect(await nft.name()).to.equal("RewardForge NFT");
      expect(await nft.symbol()).to.equal("RFGNFT");
    });

    it("assigns ownership to the initial owner", async function () {
      const { nft, owner } = await networkHelpers.loadFixture(deployFixture);
      expect(await nft.owner()).to.equal(owner.address);
    });

    it("records the reward token address", async function () {
      const { nft, token } = await networkHelpers.loadFixture(deployFixture);
      expect(await nft.rewardToken()).to.equal(await token.getAddress());
    });

    it("sets the initial mint price and emits MintPriceSet", async function () {
      const { token, owner } = await networkHelpers.loadFixture(deployFixture);

      const nft = await ethers.deployContract("RewardNFT", [
        owner.address,
        await token.getAddress(),
        MINT_PRICE,
      ]);

      expect(await nft.mintPrice()).to.equal(MINT_PRICE);
      await expect(nft.deploymentTransaction())
        .to.emit(nft, "MintPriceSet")
        .withArgs(MINT_PRICE);
    });

    it("starts with zero minted", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);
      expect(await nft.totalMinted()).to.equal(0n);
    });

    it("reverts when deployed with the zero address for the reward token", async function () {
      const { owner } = await networkHelpers.loadFixture(deployFixture);

      await expect(
        ethers.deployContract("RewardNFT", [
          owner.address,
          ethers.ZeroAddress,
          MINT_PRICE,
        ]),
      ).to.be.revertedWithCustomError(
        await ethers.getContractFactory("RewardNFT"),
        "RewardTokenNotSet",
      );
    });
  });

  describe("Mint price", function () {
    it("lets the owner set the mint price and emits MintPriceSet", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);
      const newPrice = ethers.parseEther("25");

      await expect(nft.setMintPrice(newPrice))
        .to.emit(nft, "MintPriceSet")
        .withArgs(newPrice);

      expect(await nft.mintPrice()).to.equal(newPrice);
    });

    it("reverts when a non-owner tries to set the mint price", async function () {
      const { nft, alice } = await networkHelpers.loadFixture(deployFixture);

      await expect(nft.connect(alice).setMintPrice(ethers.parseEther("1")))
        .to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });
  });

  describe("Minting", function () {
    it("spends reward tokens into the treasury and mints the NFT to the caller", async function () {
      const { token, nft, alice, bob } = await networkHelpers.loadFixture(deployFixture);
      const aliceBefore = await token.balanceOf(alice.address);

      await expect(nft.connect(alice).mint())
        .to.emit(nft, "Minted")
        .withArgs(alice.address, 0n, MINT_PRICE)
        .and.to.emit(token, "Transfer")
        .withArgs(alice.address, bob.address, MINT_PRICE)
        .and.to.emit(nft, "Transfer")
        .withArgs(ethers.ZeroAddress, alice.address, 0n);

      // NFT ownership.
      expect(await nft.ownerOf(0n)).to.equal(alice.address);
      expect(await nft.balanceOf(alice.address)).to.equal(1n);
      expect(await nft.totalMinted()).to.equal(1n);

      // Token movement: alice paid, treasury (bob) received.
      expect(await token.balanceOf(alice.address)).to.equal(aliceBefore - MINT_PRICE);
      expect(await token.balanceOf(bob.address)).to.equal(MINT_PRICE);
    });

    it("assigns sequential token ids across mints", async function () {
      const { nft, alice } = await networkHelpers.loadFixture(deployFixture);

      await nft.connect(alice).mint();
      await nft.connect(alice).mint();
      await nft.connect(alice).mint();

      expect(await nft.ownerOf(0n)).to.equal(alice.address);
      expect(await nft.ownerOf(1n)).to.equal(alice.address);
      expect(await nft.ownerOf(2n)).to.equal(alice.address);
      expect(await nft.totalMinted()).to.equal(3n);
    });

    it("charges the updated price after setMintPrice", async function () {
      const { token, nft, alice, bob } = await networkHelpers.loadFixture(deployFixture);
      const newPrice = ethers.parseEther("15");
      await nft.setMintPrice(newPrice);

      await expect(nft.connect(alice).mint())
        .to.emit(token, "Transfer")
        .withArgs(alice.address, bob.address, newPrice);

      expect(await token.balanceOf(bob.address)).to.equal(newPrice);
    });

    it("mints for free when the price is zero", async function () {
      const { token, nft, alice, bob } = await networkHelpers.loadFixture(deployFixture);
      await nft.setMintPrice(0n);
      const aliceBefore = await token.balanceOf(alice.address);

      await nft.connect(alice).mint();

      expect(await nft.ownerOf(0n)).to.equal(alice.address);
      expect(await token.balanceOf(alice.address)).to.equal(aliceBefore);
      expect(await token.balanceOf(bob.address)).to.equal(0n);
    });

    it("reverts when the caller has insufficient reward token balance", async function () {
      const { token, nft, bob } = await networkHelpers.loadFixture(deployFixture);

      // bob is the treasury but holds no tokens, so his mint can't be paid for.
      await expect(nft.connect(bob).mint()).to.be.revertedWithCustomError(
        token,
        "ERC20InsufficientBalance",
      );
    });

    it("reverts when the NFT contract has not been granted SPENDER_ROLE", async function () {
      const [owner, alice, bob] = await ethers.getSigners();

      const token = await ethers.deployContract("RewardToken", [owner.address]);
      const nft = await ethers.deployContract("RewardNFT", [
        owner.address,
        await token.getAddress(),
        MINT_PRICE,
      ]);
      await token.setTreasury(bob.address);
      await token.grantRole(await token.MINTER_ROLE(), owner.address);
      await token.mint(alice.address, ethers.parseEther("100"));
      // Deliberately skip granting SPENDER_ROLE to the NFT contract.

      await expect(nft.connect(alice).mint())
        .to.be.revertedWithCustomError(token, "AccessControlUnauthorizedAccount")
        .withArgs(await nft.getAddress(), await token.SPENDER_ROLE());
    });

    it("reverts when the treasury is unset on the reward token", async function () {
      const { token, nft, alice } = await networkHelpers.loadFixture(deployFixture);

      // The owner holds DEFAULT_ADMIN_ROLE, so it can unset the treasury directly.
      await token.setTreasury(ethers.ZeroAddress);

      await expect(nft.connect(alice).mint()).to.be.revertedWithCustomError(
        token,
        "TreasuryNotSet",
      );
    });
  });
});
