// Deploy UserRegistry + registry-gated PetNFT, then pause the old PetNFT.
const fs = require("fs");
const path = require("path");
const { Wallet, formatEther } = require(path.join(__dirname, "..", "node_modules", "ethers"));

async function main() {
  const { ethers } = require("hardhat");
  const b = JSON.parse(fs.readFileSync("/etc/symbiverse/wallets.mainnet.json", "utf8"));
  const depPath = path.join(__dirname, "..", "deployments", "bsc-mainnet.json");
  const old = JSON.parse(fs.readFileSync(depPath, "utf8"));
  const owner = new Wallet(b.wallets.owner.privateKey, ethers.provider);
  const operator = b.wallets.operator.address;
  const baseURI = process.env.PET_NFT_BASE_URI || "https://cdn.symbiverse.fun/pet/";
  console.log("owner", owner.address, "balance", formatEther(await ethers.provider.getBalance(owner.address)));

  const Registry = await ethers.getContractFactory("UserRegistry", owner);
  const registry = await Registry.deploy(operator, owner.address);
  await registry.waitForDeployment();
  const registryAddress = await registry.getAddress();
  console.log("UserRegistry", registryAddress);

  const Pet = await ethers.getContractFactory("PetNFT", owner);
  const pet = await Pet.deploy(registryAddress, operator, owner.address);
  await pet.waitForDeployment();
  await (await pet.setBaseURI(baseURI)).wait();
  const petAddress = await pet.getAddress();
  console.log("PetNFT", petAddress);

  const oldPet = await ethers.getContractAt("PetNFT", old.petNft, owner);
  try { await (await oldPet.pause()).wait(); console.log("old PetNFT paused", old.petNft); } catch (e) { console.log("old pause failed", e.shortMessage || e.message); }

  const out = { ...old, userRegistry: registryAddress, petNft: petAddress, petNftLegacy: old.petNft, petBaseURI: baseURI };
  fs.writeFileSync(depPath, JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(__dirname, "..", "deployments", "bsc-mainnet-user-registry.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ userRegistry: registryAddress, petNft: petAddress, legacy: old.petNft, operator, baseURI }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
