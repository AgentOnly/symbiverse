// Verify the no-market BSC mainnet deployment.
// npx hardhat run scripts/verify-mainnet.js --network bsc
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function verify(name, address, constructorArguments) {
  if (!address) return;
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
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-mainnet.json"), "utf8"));
  const owner = dep.setupOwner || dep.owner;
  if (dep.agentIDGate) await verify("AgentIDGate", dep.agentIDGate, [dep.spaceID, dep.erc8004]);
  await verify("ABC", dep.abc, [owner]);
  await verify("Bank", dep.bank, [dep.spaceID || dep.agentIDGate, dep.abc, dep.bankCap, dep.operator, owner]);
  await verify("Land", dep.land, [dep.bank, dep.landSupply || "10000", owner]);
  await verify("UserRegistry", dep.userRegistry, [dep.operator, owner]);
  await verify("PetNFT", dep.petNft, [dep.userRegistry, dep.operator, owner]);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
