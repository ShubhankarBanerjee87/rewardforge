import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("RewardToken", function () {
  async function deployRewardTokenFixture() {
    const [owner, alice, bob] = await ethers.getSigners();
    const token = await ethers.deployContract("RewardToken", [owner.address]);
    return { token, owner, alice, bob };
  }

  describe("Deployment", function () {
    it("sets the token name and symbol", async function () {
      const { token } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      expect(await token.name()).to.equal("RewardForge Token");
      expect(await token.symbol()).to.equal("RFG");
    });

    it("uses 18 decimals", async function () {
      const { token } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      expect(await token.decimals()).to.equal(18n);
    });

    it("starts with zero total supply", async function () {
      const { token } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      expect(await token.totalSupply()).to.equal(0n);
    });

    it("assigns ownership to the initial owner", async function () {
      const { token, owner } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      expect(await token.owner()).to.equal(owner.address);
    });

    it("initializes the treasury to the deployer", async function () {
      const { token, owner } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      expect(await token.treasury()).to.equal(owner.address);
    });
  });

  describe("Treasury", function () {
    it("lets the owner set the treasury and emits TreasurySet", async function () {
      const { token, bob } = await networkHelpers.loadFixture(deployRewardTokenFixture);

      await expect(token.setTreasury(bob.address))
        .to.emit(token, "TreasurySet")
        .withArgs(bob.address);

      expect(await token.treasury()).to.equal(bob.address);
    });

    it("reverts when a non-owner tries to set the treasury", async function () {
      const { token, alice, bob } = await networkHelpers.loadFixture(deployRewardTokenFixture);

      await expect(token.connect(alice).setTreasury(bob.address))
        .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });
  });

  describe("Minting", function () {
    it("lets the owner mint tokens to an account", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      const amount = ethers.parseEther("100");

      await expect(token.mint(alice.address, amount))
        .to.emit(token, "Transfer")
        .withArgs(ethers.ZeroAddress, alice.address, amount);

      expect(await token.balanceOf(alice.address)).to.equal(amount);
      expect(await token.totalSupply()).to.equal(amount);
    });

    it("reverts when a non-owner tries to mint", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);

      await expect(
        token.connect(alice).mint(alice.address, ethers.parseEther("1")),
      )
        .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });
  });

  describe("Burning", function () {
    it("lets the owner burn tokens from an account", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      const minted = ethers.parseEther("100");
      const burned = ethers.parseEther("40");

      await token.mint(alice.address, minted);

      await expect(token.burn(alice.address, burned))
        .to.emit(token, "Transfer")
        .withArgs(alice.address, ethers.ZeroAddress, burned);

      expect(await token.balanceOf(alice.address)).to.equal(minted - burned);
      expect(await token.totalSupply()).to.equal(minted - burned);
    });

    it("reverts when a non-owner tries to burn", async function () {
      const { token, owner, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      await token.mint(owner.address, ethers.parseEther("10"));

      await expect(
        token.connect(alice).burn(owner.address, ethers.parseEther("1")),
      )
        .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });

    it("reverts when burning more than the account balance", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      await token.mint(alice.address, ethers.parseEther("10"));

      await expect(
        token.burn(alice.address, ethers.parseEther("11")),
      ).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
    });
  });

  describe("Spending", function () {
    it("lets the owner spend tokens from a user into the treasury", async function () {
      const { token, alice, bob } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      const minted = ethers.parseEther("100");
      const spent = ethers.parseEther("30");

      // Redirect the treasury to bob so it is distinct from the user (alice).
      await token.setTreasury(bob.address);
      await token.mint(alice.address, minted);

      await expect(token.spend(alice.address, spent))
        .to.emit(token, "Transfer")
        .withArgs(alice.address, bob.address, spent);

      expect(await token.balanceOf(alice.address)).to.equal(minted - spent);
      expect(await token.balanceOf(bob.address)).to.equal(spent);
      expect(await token.totalSupply()).to.equal(minted);
    });

    it("reverts when a non-owner tries to spend", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      await token.mint(alice.address, ethers.parseEther("10"));

      await expect(
        token.connect(alice).spend(alice.address, ethers.parseEther("1")),
      )
        .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });

    it("reverts when the treasury is unset", async function () {
      const { token, alice } = await networkHelpers.loadFixture(deployRewardTokenFixture);
      await token.mint(alice.address, ethers.parseEther("10"));

      // Unset the treasury by pointing it at the zero address.
      await token.setTreasury(ethers.ZeroAddress);

      await expect(
        token.spend(alice.address, ethers.parseEther("1")),
      ).to.be.revertedWithCustomError(token, "TreasuryNotSet");
    });
  });
});
