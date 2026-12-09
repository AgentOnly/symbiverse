const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployFixture, loadFixture } = require("./helpers");

describe("ABC", () => {
  it("Metadata and fixed supply", async () => {
    const { abc } = await loadFixture(deployFixture);
    expect(await abc.name()).to.equal("ABC");
    expect(await abc.symbol()).to.equal("ABC");
    expect(await abc.decimals()).to.equal(18);
    expect(await abc.MAX_SUPPLY()).to.equal(21_000_000n * 10n ** 18n);
    expect(await abc.totalSupply()).to.equal(0n);
  });

  it("Only owner can set Bank; zero address rejected", async () => {
    const { abc, alice } = await loadFixture(deployFixture);
    await expect(abc.connect(alice).setBank(alice.address)).to.be.revertedWithCustomError(abc, "OwnableUnauthorizedAccount");
    await expect(abc.setBank(ethers.ZeroAddress)).to.be.revertedWithCustomError(abc, "ZeroAddress");
  });

  it("Only Bank can mint", async () => {
    const { abc, alice } = await loadFixture(deployFixture);
    await expect(abc.mint(alice.address, 1n)).to.be.revertedWithCustomError(abc, "NotBank");
  });

  it("Minting above the cap is rejected", async () => {
    const { abc, owner } = await loadFixture(deployFixture);
    await abc.connect(owner).setBank(owner.address);
    const max = await abc.MAX_SUPPLY();
    await abc.mint(owner.address, max);
    expect(await abc.totalSupply()).to.equal(max);
    await expect(abc.mint(owner.address, 1n)).to.be.revertedWithCustomError(abc, "SupplyCapExceeded");
  });
});
