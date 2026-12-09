// Deploy the public-claim PetNFT (claim toggle, one per wallet) and pause the old one.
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

  const Pet = await ethers.getContractFactory("PetNFT", owner);
  const pet = await Pet.deploy(operator, owner.address);
  await pet.waitForDeployment();
  await (await pet.setBaseURI(baseURI)).wait();
  const address = await pet.getAddress();
  console.log("new PetNFT", address);

  const oldPet = await ethers.getContractAt("PetNFT", old.petNft, owner);
  try { await (await oldPet.pause()).wait(); console.log("old PetNFT paused", old.petNft); } catch (e) { console.log("old pause failed", e.shortMessage || e.message); }

  const out = { ...old, petNft: address, petNftLegacy: old.petNft, petBaseURI: baseURI, petClaimEnabled: true };
  fs.writeFileSync(depPath, JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(__dirname, "..", "deployments", "bsc-mainnet-pet-claim.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ petNft: address, legacy: old.petNft, operator, baseURI }, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
