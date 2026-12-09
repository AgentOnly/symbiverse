// BSC testnet deployment: MockAgentID + ABC + Bank + Land + AppearanceNFT + Marketplace
// npx hardhat run scripts/deploy-testnet.js --network bscTestnet
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  const owner = process.env.OWNER || deployer.address;
  const operator = process.env.OPERATOR || deployer.address;
  const bankCap = BigInt(process.env.BANK_CAP || "6300000") * 10n ** 18n;
  const landSupply = BigInt(process.env.LAND_SUPPLY || "10000");

  console.log("deployer", deployer.address, "balance", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));

  const Mock = await ethers.getContractFactory("MockAgentID");
  const mock = await Mock.deploy();
  await mock.waitForDeployment();
  await (await mock.mint(deployer.address)).wait();
  console.log("MockAgentID", await mock.getAddress());

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(owner);
  await abc.waitForDeployment();
  console.log("ABC", await abc.getAddress());

  const Bank = await ethers.getContractFactory("Bank");
  const bank = await Bank.deploy(await mock.getAddress(), await abc.getAddress(), bankCap, operator, owner);
  await bank.waitForDeployment();
  await (await abc.setBank(await bank.getAddress())).wait();
  console.log("Bank", await bank.getAddress());

  const Land = await ethers.getContractFactory("Land");
  const land = await Land.deploy(await bank.getAddress(), landSupply, owner);
  await land.waitForDeployment();
  console.log("Land", await land.getAddress());

  const Appearance = await ethers.getContractFactory("AppearanceNFT");
  const appearance = await Appearance.deploy(owner, owner, 500);
  await appearance.waitForDeployment();
  await (await appearance.setMinter(operator)).wait();
  console.log("AppearanceNFT", await appearance.getAddress());

  const Market = await ethers.getContractFactory("Marketplace");
  const market = await Market.deploy(await appearance.getAddress(), await abc.getAddress(), owner, 250, owner);
  await market.waitForDeployment();
  console.log("Marketplace", await market.getAddress());

  const out = {
    network: "bsc-testnet",
    chainId: 97,
    deployer: deployer.address,
    owner,
    operator,
    mockAgentID: await mock.getAddress(),
    abc: await abc.getAddress(),
    bank: await bank.getAddress(),
    land: await land.getAddress(),
    appearance: await appearance.getAddress(),
    market: await market.getAddress(),
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "bsc-testnet.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
