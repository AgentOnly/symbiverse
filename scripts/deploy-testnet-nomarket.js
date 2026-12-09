// BSC testnet deployment without Marketplace.
// npx hardhat run scripts/deploy-testnet-nomarket.js --network bscTestnet
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  const owner = process.env.OWNER || deployer.address;
  const operator = process.env.OPERATOR || deployer.address;
  const bankCap = BigInt(process.env.BANK_CAP || "6300000") * 10n ** 18n;
  const landSupply = BigInt(process.env.LAND_SUPPLY || "10000");

  const existing = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json"), "utf8"));
  const mockAgent = process.env.MOCK_AGENT_ID || existing.mockAgentID;
  if (!mockAgent) throw new Error("MOCK_AGENT_ID required");

  console.log("deployer", deployer.address, "balance", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));
  console.log("owner", owner, "operator", operator, "mockAgent", mockAgent);

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(owner);
  await abc.waitForDeployment();
  console.log("ABC", await abc.getAddress());

  const Bank = await ethers.getContractFactory("Bank");
  const bank = await Bank.deploy(mockAgent, await abc.getAddress(), bankCap, operator, owner);
  await bank.waitForDeployment();
  await (await abc.setBank(await bank.getAddress())).wait();
  console.log("Bank", await bank.getAddress());

  const Land = await ethers.getContractFactory("Land");
  const land = await Land.deploy(await bank.getAddress(), landSupply, owner);
  await land.waitForDeployment();
  console.log("Land", await land.getAddress());

  const Pet = await ethers.getContractFactory("PetNFT");
  const pet = await Pet.deploy(mockAgent, operator, owner);
  await pet.waitForDeployment();
  const petBaseURI = process.env.PET_NFT_BASE_URI || "https://app.symbiverse.fun/pet/";
  await (await pet.setBaseURI(petBaseURI)).wait();
  console.log("PetNFT", await pet.getAddress());

  const out = {
    network: "bsc-testnet",
    chainId: 97,
    deployer: deployer.address,
    owner,
    operator,
    mockAgentID: mockAgent,
    abc: await abc.getAddress(),
    bank: await bank.getAddress(),
    land: await land.getAddress(),
    petNft: await pet.getAddress(),
    petNftBaseURI: petBaseURI,
    market: "",
    bankCap: bankCap.toString(),
    landSupply: landSupply.toString(),
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "bsc-testnet-nomarket.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
