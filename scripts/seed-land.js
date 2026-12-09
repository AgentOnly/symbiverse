// Create land eligibility for owner: 10 invitees redeem 1 USD each, then claim one plot
// npx hardhat run scripts/seed-land.js --network bscTestnet
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json")));
  const [owner] = await ethers.getSigners();
  const bank = await ethers.getContractAt("Bank", dep.bank);
  const agent = await ethers.getContractAt("MockAgentID", dep.mockAgentID);
  const land = await ethers.getContractAt("Land", dep.land);

  console.log("owner", owner.address, "canClaim before", await bank.canClaimLand(owner.address));

  for (let i = 0; i < 10; i++) {
    const invitee = ethers.Wallet.createRandom();
    const id = ethers.keccak256(ethers.toUtf8Bytes(`invite-${i}-${Date.now()}`));
    if ((await agent.balanceOf(invitee.address)) === 0n) {
      await (await agent.mint(invitee.address)).wait();
    }
    await (await bank.connect(owner).registerReferrer(invitee.address, owner.address)).wait();
    await (await bank.connect(owner).reserve(id, invitee.address, 1, 600)).wait();
    await (await bank.connect(owner).mintFromBank(id, invitee.address, 1)).wait();
    console.log("invite", i, invitee.address, "qualified", (await bank.qualifiedInvites(owner.address)).toString());
  }

  console.log("canClaim after", await bank.canClaimLand(owner.address));
  if (!(await bank.canClaimLand(owner.address))) throw new Error("not eligible");

  const before = await land.totalMinted();
  await (await land.connect(owner).claim()).wait();
  const tokenId = await land.totalMinted();
  console.log("land minted", before.toString(), "->", tokenId.toString(), "ownerOf", await land.ownerOf(tokenId));
  console.log("LAND SEED PASSED");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
