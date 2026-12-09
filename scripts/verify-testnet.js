// Verify the BSC testnet deployment on BscScan.
// npx hardhat run scripts/verify-testnet.js --network bscTestnet
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function verify(name, address, constructorArguments) {
  try {
    await hre.run("verify:verify", { address, constructorArguments });
    console.log(`${name}: verified ${address}`);
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/already verified/i.test(msg)) {
      console.log(`${name}: already verified ${address}`);
      return;
    }
    console.error(`${name}: FAILED ${address}\n${msg}`);
    throw e;
  }
}

async function main() {
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json"), "utf8"));
  const owner = dep.owner;
  const operator = dep.operator;
  const bankCap = BigInt(process.env.BANK_CAP || "6300000") * 10n ** 18n;

  await verify("MockAgentID", dep.mockAgentID, []);
  await verify("ABC", dep.abc, [owner]);
  await verify("Bank", dep.bank, [dep.mockAgentID, dep.abc, bankCap.toString(), operator, owner]);
  await verify("Land", dep.land, [dep.bank, 10000, owner]);
  if (dep.appearance) await verify("AppearanceNFT", dep.appearance, [owner, owner, 500]);
  if (dep.petNft) {
    await verify("PetNFT", dep.petNft, [dep.mockAgentID, dep.operator, owner]);
  }
  if (dep.market) {
    await verify("Marketplace", dep.market, [dep.appearance, dep.abc, owner, 250, owner]);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
