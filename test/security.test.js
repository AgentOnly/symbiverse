const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployFixture, loadFixture, makeEligible, n } = require("./helpers");

describe("Security", () => {
  it("claim reentrancy is blocked", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, bank, mock, operator, agents, alice } = ctx;

    const Claimer = await ethers.getContractFactory("ReentrantClaimer");
    const claimer = await Claimer.deploy(await land.getAddress());
    const addr = await claimer.getAddress();
    await mock.mint(addr);

    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, addr, invitees);
    expect(await bank.canClaimLand(addr)).to.equal(true);

    await expect(claimer.attack()).to.be.reverted;
    expect(await land.totalMinted()).to.equal(0n);
  });

  it("Non-operator cannot touch funding/state entry points", async () => {
    const { bank, alice, bob } = await loadFixture(deployFixture);
    const id = n("x1");
    await expect(bank.connect(alice).reserve(id, alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "NotOperator");
    await expect(bank.connect(alice).release(id)).to.be.revertedWithCustomError(bank, "NotOperator");
    await expect(bank.connect(alice).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "NotOperator");
    await expect(bank.connect(alice).refundMark(id)).to.be.revertedWithCustomError(bank, "NotOperator");
    await expect(bank.connect(alice).registerReferrer(bob.address, alice.address)).to.be.revertedWithCustomError(bank, "NotOperator");
  });

  it("Refunded nullifier cannot be reserved again", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("r1");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(operator).refundMark(id);
    await expect(bank.connect(operator).reserve(id, alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "NullifierUsed");
  });

  it("Agent ID transferred after reserve -> mint fails", async () => {
    const { bank, mock, operator, alice, bob } = await loadFixture(deployFixture);
    const tokenId = await mock.lastToken(alice.address);
    const id = n("agent-gone");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await mock.connect(alice).transferFrom(alice.address, bob.address, tokenId);
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "NotAgent");
  });

  it("Capacity invariant: minted + reserved <= BANK_CAP", async () => {
    const { bank, operator, signers } = await loadFixture(deployFixture);
    const wallets = signers.slice(6, 9);
    for (let i = 0; i < 3; i++) {
      await bank.connect(operator).reserve(n("inv" + i), wallets[i].address, 10, 600);
      await bank.connect(operator).mintFromBank(n("inv" + i), wallets[i].address, 10);
    }
    await bank.connect(operator).reserve(n("p1"), signers[9].address, 5, 600);
    const minted = await bank.mintedAbc();
    const reserved = await bank.reservedAbc();
    const cap = await bank.BANK_CAP();
    expect(minted + reserved).to.be.lessThanOrEqual(cap);
    expect(await bank.bankCapRemaining()).to.equal(cap - minted - reserved);
  });

  it("Repeated invite of the same person is not double-counted", async () => {
    const { bank, operator, alice, bob } = await loadFixture(deployFixture);
    await bank.connect(operator).registerReferrer(bob.address, alice.address);
    const id = n("bob-once");
    await bank.connect(operator).reserve(id, bob.address, 1, 600);
    await bank.connect(operator).mintFromBank(id, bob.address, 1);
    // bob already redeemed; cannot redeem again
    await expect(bank.connect(operator).reserve(n("bob-twice"), bob.address, 1, 600)).to.be.revertedWithCustomError(bank, "AlreadyRedeemed");
    expect(await bank.pendingInvites(alice.address)).to.equal(1);
  });

  it("Land is non-transferable and non-repeatable", async () => {
    const ctx = await loadFixture(deployFixture);
    const { land, alice, bob, agents } = ctx;
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    await makeEligible(ctx, alice.address, invitees);
    await land.connect(alice).claim();
    await expect(land.connect(alice).transferFrom(alice.address, bob.address, 1n)).to.be.revertedWithCustomError(land, "NonTransferable");
    await expect(land.connect(alice).claim()).to.be.revertedWithCustomError(land, "AlreadyClaimed");
  });
});
