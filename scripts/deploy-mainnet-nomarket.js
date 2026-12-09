// BSC mainnet deployment WITHOUT Marketplace.
// Deployer must be the temporary owner so setBank/setMinter can run.
// FINAL_OWNER (Safe) should accept ownership afterwards.
// npx hardhat run scripts/deploy-mainnet-nomarket.js --network bsc
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const SPACE_ID = process.env.SPACE_ID_AGENT_ID || "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";

async function main() {
  const [deployer] = await ethers.getSigners();
  const setupOwner = process.env.DEPLOY_OWNER || deployer.address;
  const finalOwner = process.env.FINAL_OWNER || setupOwner;
  const operator = process.env.OPERATOR || deployer.address;
  if (setupOwner.toLowerCase() !== deployer.address.toLowerCase()) {
    throw new Error("DEPLOY_OWNER must equal the deploying signer so setBank/setMinter can run");
  }
  const bankCap = BigInt(process.env.BANK_CAP || "21000000") * 10n ** 18n;
  const landSupply = BigInt(process.env.LAND_SUPPLY || "10000");
  const petBaseURI = process.env.PET_NFT_BASE_URI || "https://cdn.symbiverse.fun/pet/";

  console.log("deployer", deployer.address, "balance", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));
  console.log("setupOwner", setupOwner, "finalOwner", finalOwner, "operator", operator);

  const ABC = await ethers.getContractFactory("ABC");
  const abc = await ABC.deploy(setupOwner);
  await abc.waitForDeployment();
  console.log("ABC", await abc.getAddress());

  const Bank = await ethers.getContractFactory("Bank");
  const bank = await Bank.deploy(SPACE_ID, await abc.getAddress(), bankCap, operator, setupOwner);
  await bank.waitForDeployment();
  await (await abc.setBank(await bank.getAddress())).wait();
  console.log("Bank", await bank.getAddress());

  const Land = await ethers.getContractFactory("Land");
  const land = await Land.deploy(await bank.getAddress(), landSupply, setupOwner);
  await land.waitForDeployment();
  console.log("Land", await land.getAddress());

  const Pet = await ethers.getContractFactory("PetNFT");
  const pet = await Pet.deploy(SPACE_ID, operator, setupOwner);
  await pet.waitForDeployment();
  await (await pet.setBaseURI(petBaseURI)).wait();
  console.log("PetNFT", await pet.getAddress());

  if (finalOwner.toLowerCase() !== setupOwner.toLowerCase()) {
    for (const c of [abc, bank, land, pet]) {
      await (await c.transferOwnership(finalOwner)).wait();
    }
    console.log("ownership transferred to", finalOwner, "(Ownable2Step: Safe must accept)");
  }

  const out = {
    network: "bsc-mainnet",
    chainId: 56,
    deployer: deployer.address,
    setupOwner,
    finalOwner,
    operator,
    spaceID: SPACE_ID,
    spaceID: SPACE_ID,
    abc: await abc.getAddress(),
    bank: await bank.getAddress(),
    land: await land.getAddress(),
    petNft: await pet.getAddress(),
    market: "",
    bankCap: bankCap.toString(),
    landSupply: landSupply.toString(),
    petBaseURI,
    ownershipTransferPending: finalOwner.toLowerCase() !== setupOwner.toLowerCase(),
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "bsc-mainnet.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
