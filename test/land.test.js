const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployFixture, loadFixture, makeEligible, LAND_MAX } = require("./helpers");

describe("Land", () => {
  it("Cannot claim before eligibility", async () => {
    const { land, alice } = await loadFixture(deployFixture);
    await expect(land.connect(alice).claim()).to.be.revertedWithCustomError(land, "NotEligible");
  });

  it("Claim after eligibility: tokenId starts at 1 and owner is recorded", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, bank, alice, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);

    expect(await bank.canClaimLand(alice.address)).to.equal(true);
    await expect(land.connect(alice).claim())
      .to.emit(land, "LandClaimed").withArgs(alice.address, 1n);

    expect(await land.totalMinted()).to.equal(1n);
    expect(await land.ownerOf(1n)).to.equal(alice.address);
    expect(await land.claimed(alice.address)).to.equal(true);
    expect(await land.MAX_SUPPLY()).to.equal(BigInt(LAND_MAX));
  });

  it("One plot per address", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, alice, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await land.connect(alice).claim();
    await expect(land.connect(alice).claim()).to.be.revertedWithCustomError(land, "AlreadyClaimed");
  });

  it("Claims are rejected after supply is exhausted", async () => {
    const ctx = await loadFixture(deployFixture);
    const { owner, bank, alice, agents } = ctx;
    const Land = await ethers.getContractFactory("Land");
    const zeroLand = await Land.deploy(await bank.getAddress(), 0, owner.address);
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await expect(zeroLand.connect(alice).claim()).to.be.revertedWithCustomError(zeroLand, "SoldOut");
  });

  it("v1 is non-transferable", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, alice, bob, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await land.connect(alice).claim();

    await expect(land.connect(alice).transferFrom(alice.address, bob.address, 1n))
      .to.be.revertedWithCustomError(land, "NonTransferable");
    await expect(
      land.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1n)
    ).to.be.revertedWithCustomError(land, "NonTransferable");
  });

  it("Claim is blocked while paused; unpause restores", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, owner, alice, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await land.connect(owner).pause();
    await expect(land.connect(alice).claim()).to.be.revertedWithCustomError(land, "EnforcedPause");
    await land.connect(owner).unpause();
    await expect(land.connect(alice).claim()).to.emit(land, "LandClaimed");
  });

  it("baseURI and tokenURI", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, owner, alice, agents } = ctx;
    await expect(land.connect(alice).setBaseURI("x")).to.be.revertedWithCustomError(land, "OwnableUnauthorizedAccount");
    await land.connect(owner).setBaseURI("ipfs://land/");
    expect(await land.baseURI()).to.equal("ipfs://land/");

    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await land.connect(alice).claim();
    expect(await land.tokenURI(1n)).to.equal("ipfs://land/1");
  });

  it("Zero-address Bank is rejected", async () => {
    const { owner } = await loadFixture(deployFixture);
    const Land = await ethers.getContractFactory("Land");
    await expect(Land.deploy(ethers.ZeroAddress, 10, owner.address)).to.be.revertedWithCustomError(Land, "ZeroAddress");
  });
});
