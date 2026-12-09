const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const SPECIES = ethers.keccak256(ethers.toUtf8Bytes("dog"));
const E = (n) => BigInt(n) * 10n ** 18n;

async function deployMarket() {
  const [owner, seller, buyer, fee, creator] = await ethers.getSigners();

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(owner.address);
  await abc.setBank(owner.address);
  await abc.mint(buyer.address, E(10000));
  await abc.mint(seller.address, E(1000));

  const Appearance = await ethers.getContractFactory("AppearanceNFT");
  const nft = await Appearance.deploy(owner.address, creator.address, 500);
  await nft.setMinter(owner.address);

  const Market = await ethers.getContractFactory("Marketplace");
  const market = await Market.deploy(
    await nft.getAddress(),
    await abc.getAddress(),
    fee.address,
    250,
    owner.address
  );

  await abc.connect(buyer).approve(await market.getAddress(), E(100000));

  // 1: normal appearance, 2: soulbound
  await nft.mint(seller.address, creator.address, SPECIES, "ipfs://a", ethers.ZeroHash, false);
  await nft.mint(seller.address, creator.address, SPECIES, "ipfs://b", ethers.ZeroHash, true);

  return { abc, nft, market, owner, seller, buyer, fee, creator };
}

async function listToken(ctx, tokenId = 1, price = E(1000)) {
  await ctx.nft.connect(ctx.seller).approve(await ctx.market.getAddress(), tokenId);
  await ctx.market.connect(ctx.seller).list(tokenId, price);
}

describe("Marketplace", () => {
  it("List: owner-only, price>0, soulbound rejected, NFT escrowed", async () => {
    const ctx = await loadFixture(deployMarket);
    const { nft, market, seller, buyer } = ctx;
    await nft.connect(seller).approve(await market.getAddress(), 1);

    await expect(market.connect(buyer).list(1, E(1000))).to.be.revertedWithCustomError(market, "NotOwner");
    await expect(market.connect(seller).list(1, 0)).to.be.revertedWithCustomError(market, "BadPrice");

    await nft.connect(seller).approve(await market.getAddress(), 2);
    await expect(market.connect(seller).list(2, E(1000))).to.be.revertedWithCustomError(market, "Soulbound");

    await expect(market.connect(seller).list(1, E(1000))).to.emit(market, "Listed");
    expect(await nft.ownerOf(1)).to.equal(await market.getAddress());
    const l = await market.listings(1);
    expect(l.seller).to.equal(seller.address);
    expect(l.price).to.equal(E(1000));
    expect(l.active).to.equal(true);
  });

  it("Sale: ABC split 5% royalty + 2.5% fee", async () => {
    const ctx = await loadFixture(deployMarket);
    const { abc, nft, market, seller, buyer, fee, creator } = ctx;
    await listToken(ctx);

    const beforeSeller = await abc.balanceOf(seller.address);
    await expect(market.connect(buyer).buy(1)).to.emit(market, "Sold");

    const price = E(1000);
    const royalty = (price * 500n) / 10000n; // 50
    const platform = (price * 250n) / 10000n; // 25
    const proceeds = price - royalty - platform; // 925

    expect(await abc.balanceOf(seller.address)).to.equal(beforeSeller + proceeds);
    expect(await abc.balanceOf(creator.address)).to.equal(royalty);
    expect(await abc.balanceOf(fee.address)).to.equal(platform);
    expect(await abc.balanceOf(buyer.address)).to.equal(E(10000) - price);
    expect(await nft.ownerOf(1)).to.equal(buyer.address);
    expect((await market.listings(1)).active).to.equal(false);
  });

  it("Cancel: NFT returned to seller", async () => {
    const ctx = await loadFixture(deployMarket);
    const { nft, market, seller } = ctx;
    await listToken(ctx);
    await expect(market.connect(seller).cancel(1)).to.emit(market, "Cancelled");
    expect(await nft.ownerOf(1)).to.equal(seller.address);
    await expect(market.connect(seller).cancel(1)).to.be.revertedWithCustomError(market, "NotListed");
  });

  it("Price update: seller-only", async () => {
    const ctx = await loadFixture(deployMarket);
    const { market, seller, buyer } = ctx;
    await listToken(ctx);
    await expect(market.connect(buyer).updatePrice(1, E(500))).to.be.revertedWithCustomError(market, "NotSeller");
    await expect(market.connect(seller).updatePrice(1, E(500))).to.emit(market, "PriceUpdated");
    expect((await market.listings(1)).price).to.equal(E(500));
    await expect(market.connect(seller).updatePrice(1, 0)).to.be.revertedWithCustomError(market, "BadPrice");
  });

  it("Cannot buy own/unlisted item; insufficient balance reverts", async () => {
    const ctx = await loadFixture(deployMarket);
    const { abc, market, seller, buyer } = ctx;
    await listToken(ctx);
    await expect(market.connect(seller).buy(1)).to.be.revertedWithCustomError(market, "SelfBuy");

    const poor = (await ethers.getSigners())[6];
    await expect(market.connect(poor).buy(1)).to.be.reverted; // no ABC balance
    await expect(market.connect(buyer).buy(2)).to.be.revertedWithCustomError(market, "NotListed");
  });

  it("Listing/sale blocked while paused", async () => {
    const ctx = await loadFixture(deployMarket);
    const { nft, market, owner, seller, buyer } = ctx;
    await nft.connect(seller).approve(await market.getAddress(), 1);
    await market.connect(owner).pause();
    await expect(market.connect(seller).list(1, E(1000))).to.be.revertedWithCustomError(market, "EnforcedPause");
    await market.connect(owner).unpause();
    await market.connect(seller).list(1, E(1000));
    await market.connect(owner).pause();
    await expect(market.connect(buyer).buy(1)).to.be.revertedWithCustomError(market, "EnforcedPause");
  });

  it("Platform fee cap is 10%", async () => {
    const ctx = await loadFixture(deployMarket);
    const { market, owner } = ctx;
    await expect(market.connect(owner).setFee(1001)).to.be.revertedWithCustomError(market, "BadFee");
    await market.connect(owner).setFee(1000);
    await expect(market.connect(owner).setFeeRecipient(ethers.ZeroAddress)).to.be.revertedWithCustomError(market, "ZeroAddress");
  });

  it("Constructor and fee-recipient checks", async () => {
    const ctx = await loadFixture(deployMarket);
    const { market, owner, creator, nft, abc } = ctx;
    const Market = await ethers.getContractFactory("Marketplace");
    await expect(Market.deploy(ethers.ZeroAddress, await abc.getAddress(), creator.address, 250, owner.address))
      .to.be.revertedWithCustomError(Market, "ZeroAddress");
    await expect(Market.deploy(await nft.getAddress(), ethers.ZeroAddress, creator.address, 250, owner.address))
      .to.be.revertedWithCustomError(Market, "ZeroAddress");
    await expect(Market.deploy(await nft.getAddress(), await abc.getAddress(), ethers.ZeroAddress, 250, owner.address))
      .to.be.revertedWithCustomError(Market, "ZeroAddress");
    await expect(Market.deploy(await nft.getAddress(), await abc.getAddress(), creator.address, 1001, owner.address))
      .to.be.revertedWithCustomError(Market, "BadFee");

    await expect(market.connect(owner).setFeeRecipient(ethers.ZeroAddress)).to.be.revertedWithCustomError(market, "ZeroAddress");
    await market.connect(owner).setFeeRecipient(creator.address);
    expect(await market.feeRecipient()).to.equal(creator.address);
  });

  it("Duplicate listing and unlisted price update rejected", async () => {
    const ctx = await loadFixture(deployMarket);
    const { nft, market, seller } = ctx;
    await listToken(ctx);
    await expect(market.connect(seller).list(1, E(500))).to.be.revertedWithCustomError(market, "AlreadyListed");
    await expect(market.connect(seller).updatePrice(2, E(500))).to.be.revertedWithCustomError(market, "NotListed");
  });

  it("Royalty+fee above price does not underflow", async () => {
    const ctx = await loadFixture(deployMarket);
    const { abc, nft, market, buyer, creator, fee } = ctx;
    await nft.connect(ctx.owner).setDefaultRoyalty(creator.address, 10000); // 100%
    await listToken(ctx);
    await market.connect(buyer).buy(1);
    const price = E(1000);
    const platform = (price * 250n) / 10000n;
    expect(await abc.balanceOf(creator.address)).to.equal(price - platform);
    expect(await abc.balanceOf(fee.address)).to.equal(platform);
  });
});
