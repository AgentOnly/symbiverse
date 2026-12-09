const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PetNFT (ERC-1155, public claim)", function () {
  let pet, registry, owner, operator, alice, bob;

  beforeEach(async function () {
    [owner, operator, alice, bob] = await ethers.getSigners();
    const R = await ethers.getContractFactory("UserRegistry");
    registry = await R.deploy(operator.address, owner.address);
    await registry.connect(operator).record(alice.address);
    await registry.connect(operator).record(bob.address);
    const Pet = await ethers.getContractFactory("PetNFT");
    pet = await Pet.deploy(await registry.getAddress(), operator.address, owner.address);
  });

  it("allows anyone to claim once", async function () {
    await expect(pet.connect(alice).claim())
      .to.emit(pet, "Claimed").withArgs(alice.address, 1, 1);
    expect(await pet.balanceOf(alice.address, 1)).to.equal(1);
    await expect(pet.connect(alice).claim()).to.be.revertedWithCustomError(pet, "AlreadyClaimed");
  });

  it("owner can close public claims", async function () {
    await pet.setClaimEnabled(false);
    await expect(pet.connect(alice).claim()).to.be.revertedWithCustomError(pet, "ClaimClosed");
    await pet.connect(operator).mint(bob.address);
    expect(await pet.balanceOf(bob.address, 1)).to.equal(1);
  });

  it("only operator can manually mint", async function () {
    await expect(pet.connect(alice).mint(alice.address)).to.be.revertedWithCustomError(pet, "NotOperator");
    await pet.connect(operator).mint(alice.address);
    expect(await pet.balanceOf(alice.address, 1)).to.equal(1);
  });

  it("uses owner-controlled metadata", async function () {
    await pet.setBaseURI("https://cdn.symbiverse.fun/pet/");
    expect(await pet.uri(1)).to.equal("https://cdn.symbiverse.fun/pet/1.json");
    await expect(pet.connect(alice).setBaseURI("x")).to.be.revertedWithCustomError(pet, "OwnableUnauthorizedAccount");
  });

  it("owner can rotate the operator", async function () {
    await pet.setOperator(bob.address);
    await expect(pet.connect(operator).mint(alice.address)).to.be.revertedWithCustomError(pet, "NotOperator");
    await pet.connect(bob).mint(alice.address);
    expect(await pet.balanceOf(alice.address, 1)).to.equal(1);
  });
});
