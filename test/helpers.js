const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const USD = 10n;
const ABC_PER_USD = 10n * 10n ** 18n;
const BANK_CAP = 1000n * 10n ** 18n; // small test cap
const LAND_MAX = 10000;

const n = (key) => ethers.keccak256(ethers.toUtf8Bytes(key));

async function deployFixture() {
  const signers = await ethers.getSigners();
  const [owner, operator, alice, bob, carol, dave] = signers;
  const agents = signers.slice(2, 16);

  const Mock = await ethers.getContractFactory("MockAgentID");
  const mock = await Mock.deploy();
  for (const a of agents) await mock.mint(a.address);

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(owner.address);

  const Bank = await ethers.getContractFactory("Bank");
  const bank = await Bank.deploy(
    await mock.getAddress(),
    await abc.getAddress(),
    BANK_CAP,
    operator.address,
    owner.address
  );
  await abc.setBank(await bank.getAddress());

  const Land = await ethers.getContractFactory("Land");
  const land = await Land.deploy(await bank.getAddress(), LAND_MAX, owner.address);

  return { owner, operator, alice, bob, carol, dave, agents, mock, abc, bank, land, signers };
}

async function redeem({ bank, operator, mock }, wallet, usd, key) {
  const nullifier = n(key);
  await bank.connect(operator).reserve(nullifier, wallet.address, usd, 600);
  await bank.connect(operator).mintFromBank(nullifier, wallet.address, usd);
  return nullifier;
}

module.exports = { deployFixture, redeem, loadFixture, time, USD, ABC_PER_USD, BANK_CAP, LAND_MAX, n };

async function makeEligible(ctx, userAddress, invitees) {
  for (const inv of invitees) {
    await ctx.bank.connect(ctx.operator).registerReferrer(inv.address, userAddress);
    const id = n("inv-" + inv.address);
    await ctx.bank.connect(ctx.operator).reserve(id, inv.address, 1, 600);
    await ctx.bank.connect(ctx.operator).mintFromBank(id, inv.address, 1);
  }
  const self = n("self-" + userAddress);
  await ctx.bank.connect(ctx.operator).reserve(self, userAddress, 10, 600);
  await ctx.bank.connect(ctx.operator).mintFromBank(self, userAddress, 10);
}

module.exports.makeEligible = makeEligible;
