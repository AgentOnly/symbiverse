// One-off: replace the dual (SPACE ID OR ERC-8004) gate with SPACE ID only.
// Binance Agentic Wallet Agent ID is a SPACE ID .ai agent ID.
// Run on the server with the owner key in /etc/symbiverse/wallets.mainnet.json.
const fs = require("fs");
const path = require("path");
const { Wallet, ContractFactory, Contract, formatEther } = require(path.join(__dirname, "..", "node_modules", "ethers"));

const SPACE_ID = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
const ROOT = path.resolve(__dirname, "..");
const DEP = path.join(ROOT, "deployments", "bsc-mainnet.json");
const OLD = path.join(ROOT, "deployments", "bsc-mainnet-dual.json");
const OUT = path.join(ROOT, "deployments", "bsc-mainnet-spaceid.json");

async function main() {
  const { ethers } = require("hardhat");
  const b = JSON.parse(fs.readFileSync("/etc/symbiverse/wallets.mainnet.json", "utf8"));
  const old = JSON.parse(fs.readFileSync(DEP, "utf8"));
  const owner = new Wallet(b.wallets.owner.privateKey, ethers.provider);
  const operator = b.wallets.operator.address;
  const baseURI = process.env.PET_NFT_BASE_URI || "https://cdn.symbiverse.fun/pet/";

  console.log("owner", owner.address, "balance", formatEther(await ethers.provider.getBalance(owner.address)));
  console.log("old", old.bank, old.land, old.petNft, "abc", old.abc);

  const abc = await ethers.getContractAt("ABC", old.abc, owner);

  const Bank = await ethers.getContractFactory("Bank", owner);
  const bank = await Bank.deploy(SPACE_ID, old.abc, BigInt(21000000) * 10n ** 18n, operator, owner.address);
  await bank.waitForDeployment();
  console.log("new Bank", await bank.getAddress());
  await (await abc.setBank(await bank.getAddress())).wait();
  console.log("ABC.bank -> new Bank");

  const Land = await ethers.getContractFactory("Land", owner);
  const land = await Land.deploy(await bank.getAddress(), 10000, owner.address);
  await land.waitForDeployment();
  console.log("new Land", await land.getAddress());

  const Pet = await ethers.getContractFactory("PetNFT", owner);
  const pet = await Pet.deploy(SPACE_ID, operator, owner.address);
  await pet.waitForDeployment();
  await (await pet.setBaseURI(baseURI)).wait();
  console.log("new PetNFT", await pet.getAddress());

  // Retire old contracts so ERC-8004-only wallets cannot use them.
  for (const [name, address] of [["old Bank", old.bank], ["old Land", old.land], ["old PetNFT", old.petNft]]) {
    try {
      const c = await ethers.getContractAt(name.includes("Bank") ? "Bank" : name.includes("Land") ? "Land" : "PetNFT", address, owner);
      const tx = await c.pause();
      await tx.wait();
      console.log("paused", name, tx.hash);
    } catch (e) {
      console.log("pause failed", name, e.shortMessage || e.message);
    }
  }

  fs.writeFileSync(OLD, JSON.stringify(old, null, 2));
  const out = {
    network: "bsc-mainnet",
    chainId: 56,
    spaceID: SPACE_ID,
    owner: owner.address,
    operator,
    abc: old.abc,
    bank: await bank.getAddress(),
    land: await land.getAddress(),
    petNft: await pet.getAddress(),
    market: "",
    appearance: "",
    bankCap: (BigInt(21000000) * 10n ** 18n).toString(),
    petBaseURI: baseURI,
    migratedFrom: { bank: old.bank, land: old.land, petNft: old.petNft, agentIDGate: old.agentIDGate },
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  fs.writeFileSync(DEP, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
