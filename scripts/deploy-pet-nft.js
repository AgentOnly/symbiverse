// Deploy the free first-30 PetNFT.
// npx hardhat run scripts/deploy-pet-nft.js --network bsc
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const owner = process.env.OWNER || deployer.address;
  const minter = process.env.PET_NFT_MINTER || deployer.address;

  const Pet = await ethers.getContractFactory("PetNFT");
  const pet = await Pet.deploy(minter, owner);
  await pet.waitForDeployment();
  const address = await pet.getAddress();
  const baseURI = process.env.PET_NFT_BASE_URI || "https://app.symbiverse.fun/pet/";
  await (await pet.setBaseURI(baseURI)).wait();
  const out = {
    network: network.name,
    chainId: Number(network.chainId),
    petNFT: address,
    minter,
    baseURI,
    owner,
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `pet-nft-${network.chainId}.json`), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
