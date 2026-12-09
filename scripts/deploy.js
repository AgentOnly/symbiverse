// Deployment script: npx hardhat run scripts/deploy.js --network bscTestnet
const { ethers } = require("hardhat");

const DEFAULT_AGENT_ID = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F"; // BSC SPACE ID Agent ID
const STABLECOIN = "0x55d398326f99059fF775485246999027B3197955"; // USDT (BSC), reference only

async function main() {
  const [deployer] = await ethers.getSigners();
  const owner = process.env.OWNER || deployer.address;
  const operator = process.env.OPERATOR || deployer.address;
  const agentID = process.env.AGENT_ID_REGISTRY || DEFAULT_AGENT_ID;
  const bankCap = BigInt(process.env.BANK_CAP || "6300000") * 10n ** 18n;
  const landSupply = BigInt(process.env.LAND_SUPPLY || "10000");

  console.log("deployer", deployer.address);
  console.log("owner", owner, "operator", operator, "agentID", agentID);
  console.log("stablecoin (b402 settlement)", STABLECOIN);

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(owner);
  await abc.waitForDeployment();

  const Bank = await ethers.getContractFactory("Bank");
  const bank = await Bank.deploy(await abc.getAddress(), bankCap, operator, owner);
  await bank.waitForDeployment();

  await (await abc.setBank(await bank.getAddress())).wait();

  const Land = await ethers.getContractFactory("Land");
  const land = await Land.deploy(await bank.getAddress(), landSupply, owner);
  await land.waitForDeployment();

  const Appearance = await ethers.getContractFactory("AppearanceNFT");
  const appearance = await Appearance.deploy(owner, owner, 500);
  await appearance.waitForDeployment();
  await (await appearance.setMinter(operator)).wait();

  const feeRecipient = process.env.FEE_RECIPIENT || owner;
  const Market = await ethers.getContractFactory("Marketplace");
  const market = await Market.deploy(await appearance.getAddress(), await abc.getAddress(), feeRecipient, 250, owner);
  await market.waitForDeployment();

  console.log("ABC       ", await abc.getAddress());
  console.log("Bank      ", await bank.getAddress());
  console.log("Land      ", await land.getAddress());
  console.log("Appearance", await appearance.getAddress());
  console.log("Market    ", await market.getAddress());
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
