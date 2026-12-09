const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployFixture, loadFixture, time, n, ABC_PER_USD } = require("./helpers");

describe("Bank", () => {
  it("reserve: operator-only, amount/ttl checks, Agent ID gate", async () => {
    const { bank, operator, alice, signers } = await loadFixture(deployFixture);
    const id = n("a1");

    await expect(bank.connect(alice).reserve(id, alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "NotOperator");
    await expect(bank.connect(operator).reserve(id, alice.address, 0, 600)).to.be.revertedWithCustomError(bank, "InvalidAmount");
    await expect(bank.connect(operator).reserve(id, alice.address, 11, 600)).to.be.revertedWithCustomError(bank, "InvalidAmount");
    await expect(bank.connect(operator).reserve(id, alice.address, 10, 10)).to.be.revertedWithCustomError(bank, "InvalidTtl");

    // Last signer has no Agent ID (fixture minted only the first 14)
    const noAgent = signers[signers.length - 1];
    await expect(bank.connect(operator).reserve(id, noAgent.address, 10, 600)).to.be.revertedWithCustomError(bank, "NotAgent");
  });

  it("reserve succeeds and increments reservedAbc", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await expect(bank.connect(operator).reserve(id, alice.address, 10, 600))
      .to.emit(bank, "Reserved");
    expect(await bank.reservedAbc()).to.equal(100n * 10n ** 18n);
    expect(await bank.bankCapRemaining()).to.equal(900n * 10n ** 18n);
    const r = await bank.reservations(id);
    expect(r.wallet).to.equal(alice.address);
    expect(r.usdAmount).to.equal(10n);
    expect(r.open).to.equal(true);
  });

  it("nullifier and reservation are single-use", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await expect(bank.connect(operator).reserve(id, alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "AlreadyReserved");
  });

  it("release frees capacity", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await expect(bank.connect(operator).release(id)).to.emit(bank, "Released");
    expect(await bank.reservedAbc()).to.equal(0n);
    expect(await bank.bankCapRemaining()).to.equal(1000n * 10n ** 18n);
    await expect(bank.connect(operator).release(id)).to.be.revertedWithCustomError(bank, "NoReservation");
  });

  it("mintFromBank: matching reservation required; mints and closes eligibility", async () => {
    const { bank, abc, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");

    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "NoReservation");

    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 5)).to.be.revertedWithCustomError(bank, "AmountMismatch");

    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10))
      .to.emit(bank, "Minted").withArgs(id, alice.address, 100n * 10n ** 18n);

    expect(await abc.balanceOf(alice.address)).to.equal(100n * 10n ** 18n);
    expect(await bank.redeemed(alice.address)).to.equal(true);
    expect(await bank.redeemedUsd(alice.address)).to.equal(10n);
    expect(await bank.usedNullifier(id)).to.equal(true);
    expect(await bank.reservedAbc()).to.equal(0n);
    expect(await bank.mintedAbc()).to.equal(100n * 10n ** 18n);
  });

  it("mintFromBank is idempotent (no double mint)", async () => {
    const { bank, abc, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(operator).mintFromBank(id, alice.address, 10);
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.emit(bank, "MintReplayed");
    expect(await abc.balanceOf(alice.address)).to.equal(100n * 10n ** 18n);
  });

  it("mintFromBank rejects expired reservations", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await bank.connect(operator).reserve(id, alice.address, 10, 60);
    await time.increase(61);
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "ReservationExpired");
  });

  it("One redemption per wallet", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    await bank.connect(operator).reserve(n("a1"), alice.address, 5, 600);
    await bank.connect(operator).mintFromBank(n("a1"), alice.address, 5);
    await expect(bank.connect(operator).reserve(n("a2"), alice.address, 5, 600)).to.be.revertedWithCustomError(bank, "AlreadyRedeemed");
  });

  it("Refund closes eligibility and releases capacity", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    const id = n("a1");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await expect(bank.connect(operator).refundMark(id)).to.emit(bank, "Refunded");
    expect(await bank.usedNullifier(id)).to.equal(true);
    expect(await bank.redeemed(alice.address)).to.equal(true);
    expect(await bank.reservedAbc()).to.equal(0n);
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "WalletMismatch");
  });

  it("Reserve is rejected after Bank cap is exhausted", async () => {
    const { bank, operator, bob, signers } = await loadFixture(deployFixture);
    // cap 1000 ABC = 10 full redemptions; use 10 distinct wallets
    const wallets = signers.slice(6, 16);
    for (let i = 0; i < 10; i++) {
      const id = n("cap-" + i);
      await bank.connect(operator).reserve(id, wallets[i].address, 10, 600);
      await bank.connect(operator).mintFromBank(id, wallets[i].address, 10);
    }
    expect(await bank.bankCapRemaining()).to.equal(0n);
    await expect(bank.connect(operator).reserve(n("over"), bob.address, 1, 600)).to.be.revertedWithCustomError(bank, "BankCapExceeded");
  });

  it("Invites: pending until referrer reaches full amount, then promoted", async () => {
    const { bank, operator, alice, bob, carol, agents } = await loadFixture(deployFixture);
    // alice binds bob/carol as invitees
    await bank.connect(operator).registerReferrer(bob.address, alice.address);
    await bank.connect(operator).registerReferrer(carol.address, alice.address);

    // bob redeems 1 USD first -> alice below full amount, goes to pending
    await bank.connect(operator).reserve(n("bob"), bob.address, 1, 600);
    await bank.connect(operator).mintFromBank(n("bob"), bob.address, 1);
    expect(await bank.pendingInvites(alice.address)).to.equal(1);
    expect(await bank.qualifiedInvites(alice.address)).to.equal(0);

    // alice reaches 10 USD -> pending is promoted
    await bank.connect(operator).reserve(n("alice"), alice.address, 10, 600);
    await expect(bank.connect(operator).mintFromBank(n("alice"), alice.address, 10)).to.emit(bank, "PendingPromoted");
    expect(await bank.qualifiedInvites(alice.address)).to.equal(1);
    expect(await bank.pendingInvites(alice.address)).to.equal(0);

    // carol redeems later -> counted directly
    await bank.connect(operator).reserve(n("carol"), carol.address, 1, 600);
    await bank.connect(operator).mintFromBank(n("carol"), carol.address, 1);
    expect(await bank.qualifiedInvites(alice.address)).to.equal(2);
  });

  it("Referral binding rules: no self/repeat/redeemed", async () => {
    const { bank, operator, alice, bob } = await loadFixture(deployFixture);
    await expect(bank.connect(operator).registerReferrer(alice.address, alice.address)).to.be.revertedWithCustomError(bank, "BadReferrer");
    await bank.connect(operator).registerReferrer(bob.address, alice.address);
    await expect(bank.connect(operator).registerReferrer(bob.address, alice.address)).to.be.revertedWithCustomError(bank, "AlreadyBound");
    await bank.connect(operator).reserve(n("bob"), bob.address, 1, 600);
    await bank.connect(operator).mintFromBank(n("bob"), bob.address, 1);
    await expect(bank.connect(operator).registerReferrer(bob.address, alice.address)).to.be.revertedWithCustomError(bank, "AlreadyBound");
  });

  it("Land eligibility: full amount + 10 qualified invites", async () => {
    const { bank, operator, alice, agents } = await loadFixture(deployFixture);
    const invitees = agents.filter((a) => a.address !== alice.address).slice(0, 10);
    for (const inv of invitees) {
      await bank.connect(operator).registerReferrer(inv.address, alice.address);
      await bank.connect(operator).reserve(n("inv-" + inv.address), inv.address, 1, 600);
      await bank.connect(operator).mintFromBank(n("inv-" + inv.address), inv.address, 1);
    }
    await bank.connect(operator).reserve(n("alice"), alice.address, 10, 600);
    await bank.connect(operator).mintFromBank(n("alice"), alice.address, 10);
    expect(await bank.qualifiedInvites(alice.address)).to.equal(10);
    expect(await bank.canClaimLand(alice.address)).to.equal(true);
  });

  it("Pause blocks reserve/mint; unpause restores", async () => {
    const { bank, owner, operator, alice } = await loadFixture(deployFixture);
    await bank.connect(owner).pause();
    await expect(bank.connect(operator).reserve(n("a1"), alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "EnforcedPause");
    await bank.connect(owner).unpause();
    await expect(bank.connect(operator).reserve(n("a1"), alice.address, 10, 600)).to.emit(bank, "Reserved");
  });

  it("Constructor and pause permission boundaries", async () => {
    const { bank, owner, operator, alice, abc, mock } = await loadFixture(deployFixture);
    const Bank = await ethers.getContractFactory("Bank");
    await expect(Bank.deploy(ethers.ZeroAddress, await abc.getAddress(), 1000n, alice.address, owner.address))
      .to.be.revertedWithCustomError(Bank, "ZeroAddress");
    await expect(Bank.deploy(await mock.getAddress(), ethers.ZeroAddress, 1000n, alice.address, owner.address))
      .to.be.revertedWithCustomError(Bank, "ZeroAddress");
    await expect(Bank.deploy(await mock.getAddress(), await abc.getAddress(), 1000n, ethers.ZeroAddress, owner.address))
      .to.be.revertedWithCustomError(Bank, "ZeroAddress");
    await expect(bank.connect(alice).pause()).to.be.revertedWithCustomError(bank, "OwnableUnauthorizedAccount");
    await expect(bank.connect(operator).reserve(n("z"), ethers.ZeroAddress, 10, 600)).to.be.revertedWithCustomError(bank, "ZeroAddress");
  });

  it("quote and zero-address checks", async () => {
    const { bank, owner, operator } = await loadFixture(deployFixture);
    expect(await bank.quote(10)).to.equal(100n * 10n ** 18n);
    expect(await bank.quote(1)).to.equal(10n * 10n ** 18n);
    await expect(bank.connect(owner).setOperator(ethers.ZeroAddress)).to.be.revertedWithCustomError(bank, "ZeroAddress");
    await expect(bank.connect(operator).registerReferrer(ethers.ZeroAddress, owner.address)).to.be.revertedWithCustomError(bank, "ZeroAddress");
    await expect(bank.connect(operator).registerReferrer(owner.address, ethers.ZeroAddress)).to.be.revertedWithCustomError(bank, "ZeroAddress");
  });

  it("Refund edge cases: no reservation / double refund", async () => {
    const { bank, operator, alice } = await loadFixture(deployFixture);
    await expect(bank.connect(operator).refundMark(n("none"))).to.be.revertedWithCustomError(bank, "NoReservation");
    const id = n("r2");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(operator).refundMark(id);
    await expect(bank.connect(operator).refundMark(id)).to.be.revertedWithCustomError(bank, "NoReservation");
  });

  it("Idempotent replay with a different wallet is rejected", async () => {
    const { bank, operator, alice, bob } = await loadFixture(deployFixture);
    const id = n("replay");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(operator).mintFromBank(id, alice.address, 10);
    await expect(bank.connect(operator).mintFromBank(id, bob.address, 10)).to.be.revertedWithCustomError(bank, "WalletMismatch");
  });

  it("Minting is blocked while paused", async () => {
    const { bank, owner, operator, alice } = await loadFixture(deployFixture);
    const id = n("paused-mint");
    await bank.connect(operator).reserve(id, alice.address, 10, 600);
    await bank.connect(owner).pause();
    await expect(bank.connect(operator).mintFromBank(id, alice.address, 10)).to.be.revertedWithCustomError(bank, "EnforcedPause");
  });

  it("Operator rotation and permissions", async () => {
    const { bank, owner, operator, alice } = await loadFixture(deployFixture);
    await expect(bank.connect(alice).setOperator(alice.address)).to.be.revertedWithCustomError(bank, "OwnableUnauthorizedAccount");
    await bank.connect(owner).setOperator(alice.address);
    await expect(bank.connect(operator).reserve(n("a1"), alice.address, 10, 600)).to.be.revertedWithCustomError(bank, "NotOperator");
    await bank.connect(alice).reserve(n("a1"), alice.address, 10, 600);
  });
});
