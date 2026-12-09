// BSC testnet smoke test: fund ABC, mint appearance, list, buy
// npx hardhat run scripts/smoke-testnet.js --network bscTestnet
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const USD = 10n;
const ABC_PER_USD = 10n * 10n ** 18n;
const PRICE = 50n * 10n ** 18n;

async function main() {
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json")));
  const [deployer] = await ethers.getSigners();
  const provider = deployer.provider;

  const abc = await ethers.getContractAt("ABC", dep.abc);
  const bank = await ethers.getContractAt("Bank", dep.bank);
  const agent = await ethers.getContractAt("MockAgentID", dep.mockAgentID);
  const nft = await ethers.getContractAt("AppearanceNFT", dep.appearance);
  const market = await ethers.getContractAt("Marketplace", dep.market);

  const buyer = ethers.Wallet.createRandom().connect(provider);
  console.log("buyer", buyer.address);
  await (await deployer.sendTransaction({ to: buyer.address, value: ethers.parseEther("0.02") })).wait();

  const n = (k) => ethers.keccak256(ethers.toUtf8Bytes(k));

  // 1. Both wallets get an Agent ID + 100 ABC
  for (const [w, tag, usd] of [[deployer, "seller", USD], [buyer, "buyer", USD]]) {
    if ((await agent.balanceOf(w.address)) === 0n) {
      await (await agent.mint(w.address)).wait();
    }
    const id = n(tag + "-" + Date.now());
    await (await bank.connect(deployer).reserve(id, w.address, usd, 600)).wait();
    await (await bank.connect(deployer).mintFromBank(id, w.address, usd)).wait();
    console.log(tag, "ABC", ethers.formatEther(await abc.balanceOf(w.address)));
  }

  // 2. Seller mints an appearance and lists it
  const species = ethers.keccak256(ethers.toUtf8Bytes("dog"));
  await (await nft.connect(deployer).mint(deployer.address, deployer.address, species, "ipfs://demo/popcat.json", ethers.ZeroHash, false)).wait();
  const tokenId = (await nft.nextTokenId()) - 1n;
  console.log("token", tokenId.toString());
  await (await nft.connect(deployer).approve(dep.market, tokenId)).wait();
  await (await market.connect(deployer).list(tokenId, PRICE)).wait();
  console.log("listed", ethers.formatEther(PRICE), "ABC");

  // 3. Buyer approves ABC and buys
  const before = await abc.balanceOf(buyer.address);
  await (await abc.connect(buyer).approve(dep.market, PRICE)).wait();
  await (await market.connect(buyer).buy(tokenId)).wait();
  const after = await abc.balanceOf(buyer.address);
  if ((await nft.ownerOf(tokenId)) !== buyer.address) throw new Error("owner mismatch");
  if (before - after !== PRICE) throw new Error("buyer payment mismatch");
  console.log("buyer paid", ethers.formatEther(before - after), "ABC");
  console.log("seller ABC", ethers.formatEther(await abc.balanceOf(deployer.address)));
  console.log("SMOKE PASSED");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
