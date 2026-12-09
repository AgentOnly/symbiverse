const { expect } = require("chai");
const { deployFixture, loadFixture, makeEligible } = require("./helpers");

describe("Integration: redemption -> invites -> land", () => {
  it("After 10 invitees redeem, referrer reaches full amount and claims land", async () => {
    const ctx = await loadFixture(deployFixture);
    const { bank, abc, land, alice, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);

    await makeEligible(ctx, alice.address, invitees);

    // referrer gets 100 ABC; 10 friends get 10 ABC each
    expect(await abc.balanceOf(alice.address)).to.equal(100n * 10n ** 18n);
    for (const inv of invitees) {
      expect(await abc.balanceOf(inv.address)).to.equal(10n * 10n ** 18n);
    }
    expect(await bank.mintedAbc()).to.equal(200n * 10n ** 18n);
    expect(await bank.qualifiedInvites(alice.address)).to.equal(10n);
    expect(await bank.canClaimLand(alice.address)).to.equal(true);

    await land.connect(alice).claim();
    expect(await land.ownerOf(1n)).to.equal(alice.address);
    expect(await land.totalMinted()).to.equal(1n);

    // after claim: cannot transfer, cannot claim again
    await expect(land.connect(alice).transferFrom(alice.address, invitees[0].address, 1n))
      .to.be.revertedWithCustomError(land, "NonTransferable");
    await expect(land.connect(alice).claim()).to.be.revertedWithCustomError(land, "AlreadyClaimed");
  });

  it("Refund path: paid but not minted -> refund -> eligibility closed", async () => {
    const ctx = await loadFixture(deployFixture);
    const { bank, abc, operator, alice } = ctx;
    const id = "0x" + "11".repeat(32);
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(operator).refundMark(id);

    expect(await abc.balanceOf(alice.address)).to.equal(0n);
    expect(await bank.redeemed(alice.address)).to.equal(true);
    expect(await bank.bankCapRemaining()).to.equal(await bank.BANK_CAP());

    // a new reservation is rejected
    await expect(bank.connect(operator).reserve("0x" + "22".repeat(32), alice.address, 10, 600))
      .to.be.revertedWithCustomError(bank, "AlreadyRedeemed");
  });
});
