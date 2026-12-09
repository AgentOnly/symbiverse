const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PetNFT (ERC-1155, operator mint)", function () {
  let pet, agent, owner, minter, alice, bob;

  beforeEach(async function () {
    [owner, minter, alice, bob] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory("MockAgentID");
    agent = await Mock.deploy();
    const Pet = await ethers.getContractFactory("PetNFT");
    pet = await Pet.deploy(await agent.getAddress(), minter.address, owner.address);
  });

  it("only minter can mint", async function () {
    await agent.mint(alice.address);
    await expect(pet.connect(alice).mint(alice.address)).to.be.revertedWithCustomError(pet, "NotMinter");
  });

  it("requires the recipient to hold an Agent ID", async function () {
    await expect(pet.connect(minter).mint(alice.address)).to.be.revertedWithCustomError(pet, "NotAgent");
  });

  it("mints one ERC-1155 copy and only once per wallet", async function () {
    await agent.mint(alice.address);
    await expect(pet.connect(minter).mint(alice.address))
      .to.emit(pet, "Minted").withArgs(alice.address, 1, 1);
    expect(await pet.balanceOf(alice.address, 1)).to.equal(1);
    expect(await pet.totalMinted()).to.equal(1);
    await expect(pet.connect(minter).mint(alice.address)).to.be.revertedWithCustomError(pet, "AlreadyMinted");
  });

  it("uses owner-controlled metadata", async function () {
    await pet.setBaseURI("https://cdn.symbiverse.fun/pet/");
    expect(await pet.uri(1)).to.equal("https://cdn.symbiverse.fun/pet/1.json");
    await expect(pet.connect(alice).setBaseURI("x"))
      .to.be.revertedWithCustomError(pet, "OwnableUnauthorizedAccount");
  });

  it("owner can rotate the minter", async function () {
    await pet.setMinter(bob.address);
    await agent.mint(alice.address);
    await expect(pet.connect(minter).mint(alice.address)).to.be.revertedWithCustomError(pet, "NotMinter");
    await pet.connect(bob).mint(alice.address);
    expect(await pet.balanceOf(alice.address, 1)).to.equal(1);
  });
});
