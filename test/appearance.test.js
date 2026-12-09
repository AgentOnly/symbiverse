const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const SPECIES = ethers.keccak256(ethers.toUtf8Bytes("shiba"));

async function deployAppearance() {
  const [owner, alice, bob] = await ethers.getSigners();
  const NFT = await ethers.getContractFactory("AppearanceNFT");
  const nft = await NFT.deploy(owner.address, owner.address, 500);
  await nft.setMinter(owner.address);
  return { nft, owner, alice, bob };
}

describe("AppearanceNFT", () => {
  it("mint: only minter, metadata stored, tokenId increments", async () => {
    const { nft, owner, alice } = await loadFixture(deployAppearance);
    await expect(
      nft.connect(alice).mint(alice.address, alice.address, SPECIES, "ipfs://a", ethers.ZeroHash, false)
    ).to.be.revertedWithCustomError(nft, "NotMinter");

    await expect(
      nft.connect(owner).mint(alice.address, alice.address, SPECIES, "ipfs://a", ethers.keccak256("0x01"), false)
    ).to.emit(nft, "AppearanceMinted");

    expect(await nft.ownerOf(1)).to.equal(alice.address);
    expect(await nft.tokenURI(1)).to.equal("ipfs://a");
    const a = await nft.appearances(1);
    expect(a.species).to.equal(SPECIES);
    expect(a.creator).to.equal(alice.address);
    expect(a.soulbound).to.equal(false);

    await nft.connect(owner).mint(alice.address, alice.address, SPECIES, "ipfs://b", ethers.ZeroHash, false);
    expect(await nft.ownerOf(2)).to.equal(alice.address);
    expect(await nft.nextTokenId()).to.equal(3n);
  });

  it("Normal appearances transfer; soulbound do not", async () => {
    const { nft, owner, alice, bob } = await loadFixture(deployAppearance);
    await nft.connect(owner).mint(alice.address, alice.address, SPECIES, "ipfs://a", ethers.ZeroHash, false);
    await nft.connect(owner).mint(alice.address, alice.address, SPECIES, "ipfs://b", ethers.ZeroHash, true);

    await nft.connect(alice).transferFrom(alice.address, bob.address, 1);
    expect(await nft.ownerOf(1)).to.equal(bob.address);

    await expect(nft.connect(alice).transferFrom(alice.address, bob.address, 2))
      .to.be.revertedWithCustomError(nft, "Soulbound");
    await expect(
      nft.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 2)
    ).to.be.revertedWithCustomError(nft, "Soulbound");
  });

  it("Royalty: default 5%", async () => {
    const { nft, owner } = await loadFixture(deployAppearance);
    const [receiver, amount] = await nft.royaltyInfo(1, 1000);
    expect(receiver).to.equal(owner.address);
    expect(amount).to.equal(50n);
    expect(await nft.supportsInterface("0x2a55205a")).to.equal(true); // ERC2981
  });

  it("Enumerable: tokensOfOwner lists owned appearances", async () => {
    const { nft, owner, alice } = await loadFixture(deployAppearance);
    for (let i = 0; i < 3; i++) {
      await nft.connect(owner).mint(alice.address, alice.address, SPECIES, `ipfs://${i}`, ethers.ZeroHash, false);
    }
    expect(await nft.balanceOf(alice.address)).to.equal(3n);
    const ids = await nft.tokensOfOwner(alice.address);
    expect(ids.map((x) => Number(x))).to.deep.equal([1, 2, 3]);
  });

  it("Pause, zero address and permissions", async () => {
    const { nft, owner, alice } = await loadFixture(deployAppearance);
    await nft.connect(owner).pause();
    await expect(
      nft.connect(owner).mint(alice.address, alice.address, SPECIES, "ipfs://a", ethers.ZeroHash, false)
    ).to.be.revertedWithCustomError(nft, "EnforcedPause");
    await nft.connect(owner).unpause();

    await expect(nft.connect(alice).setMinter(alice.address)).to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount");
    await expect(nft.connect(owner).setMinter(ethers.ZeroAddress)).to.be.revertedWithCustomError(nft, "ZeroAddress");
    await expect(
      nft.connect(owner).mint(ethers.ZeroAddress, alice.address, SPECIES, "ipfs://a", ethers.ZeroHash, false)
    ).to.be.revertedWithCustomError(nft, "ZeroAddress");
    await expect(
      nft.connect(owner).mint(alice.address, ethers.ZeroAddress, SPECIES, "ipfs://a", ethers.ZeroHash, false)
    ).to.be.revertedWithCustomError(nft, "ZeroAddress");
  });

  it("Royalty adjustable; zero address/non-owner rejected", async () => {
    const { nft, owner, alice } = await loadFixture(deployAppearance);
    await expect(nft.connect(alice).setDefaultRoyalty(alice.address, 1000))
      .to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount");
    await expect(nft.connect(owner).setDefaultRoyalty(ethers.ZeroAddress, 1000))
      .to.be.revertedWithCustomError(nft, "ZeroAddress");
    await nft.connect(owner).setDefaultRoyalty(alice.address, 1000);
    const [receiver, amount] = await nft.royaltyInfo(1, 1000);
    expect(receiver).to.equal(alice.address);
    expect(amount).to.equal(100n);
  });

  it("Only owner can pause", async () => {
    const { nft, alice, owner } = await loadFixture(deployAppearance);
    await expect(nft.connect(alice).pause()).to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount");
    await nft.connect(owner).pause();
    await nft.connect(owner).unpause();
  });

  it("Meta is portable: species is bytes32, not hard-coded", async () => {
    const { nft, owner, alice } = await loadFixture(deployAppearance);
    const cat = ethers.keccak256(ethers.toUtf8Bytes("cat"));
    await nft.connect(owner).mint(alice.address, alice.address, cat, "ipfs://cat", ethers.ZeroHash, false);
    expect((await nft.appearances(1)).species).to.equal(cat);
  });
});
