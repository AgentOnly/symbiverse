const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("UserRegistry", function () {
  let registry, owner, operator, alice;
  beforeEach(async function () {
    [owner, operator, alice] = await ethers.getSigners();
    const R = await ethers.getContractFactory("UserRegistry");
    registry = await R.deploy(operator.address, owner.address);
  });
  it("only operator records", async function () {
    await expect(registry.connect(alice).record(alice.address)).to.be.revertedWithCustomError(registry, "NotOperator");
    await registry.connect(operator).record(alice.address);
    expect(await registry.isUser(alice.address)).to.equal(true);
  });
  it("records idempotently", async function () {
    await registry.connect(operator).record(alice.address);
    await registry.connect(operator).record(alice.address);
    expect(await registry.isUser(alice.address)).to.equal(true);
  });
  it("owner rotates operator", async function () {
    await registry.setOperator(alice.address);
    await expect(registry.connect(operator).record(alice.address)).to.be.revertedWithCustomError(registry, "NotOperator");
    await registry.connect(alice).record(alice.address);
    expect(await registry.isUser(alice.address)).to.equal(true);
  });
});
