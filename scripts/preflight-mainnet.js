// Read-only mainnet preflight. No transactions.
// npx hardhat run scripts/preflight-mainnet.js --network bsc
const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const owner = process.env.DEPLOY_OWNER || "";
  const finalOwner = process.env.FINAL_OWNER || "";
  const operator = process.env.OPERATOR || "";
  const space = process.env.SPACE_ID_AGENT_ID || "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";

  const cap = BigInt(process.env.BANK_CAP || "21000000");

  const problems = [];
  if (Number(network.chainId) !== 56) problems.push(`wrong chainId ${network.chainId}, expected 56`);
  if (!ethers.isAddress(owner)) problems.push("DEPLOY_OWNER missing/invalid");
  if (!ethers.isAddress(finalOwner)) problems.push("FINAL_OWNER missing/invalid");
  if (!ethers.isAddress(operator)) problems.push("OPERATOR missing/invalid");
  if (owner && deployer.address.toLowerCase() !== owner.toLowerCase()) {
    problems.push("DEPLOY_OWNER must be the deploying signer");
  }
  if (cap <= 0n) problems.push("BANK_CAP must be > 0");

  const spaceCode = await ethers.provider.getCode(space);
  if (spaceCode === "0x") problems.push(`SPACE ID has no code at ${space}`);
  const finalCode = ethers.isAddress(finalOwner) ? await ethers.provider.getCode(finalOwner) : "0x";
  const balance = await ethers.provider.getBalance(deployer.address);
  if (balance === 0n) problems.push("deployer has 0 BNB");

  console.log(JSON.stringify({
    chainId: Number(network.chainId),
    deployer: deployer.address,
    deployerBalanceBnb: ethers.formatEther(balance),
    deployOwner: owner,
    finalOwner,
    finalOwnerIsContract: finalCode !== "0x",
    operator,
    bankCap: cap.toString(),
    spaceID: space,
    problems,
  }, null, 2));

  if (problems.length) {
    console.error("\nPREFLIGHT FAILED");
    process.exitCode = 1;
  } else {
    console.log("\nPREFLIGHT OK");
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
