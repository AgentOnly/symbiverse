// Create contracts/.env with a fresh deployer key. The private key is never printed.
// Usage:
//   node scripts/create-mainnet-env.js
//   FINAL_OWNER=0xSafe OPERATOR=0xOperator node scripts/create-mainnet-env.js
const fs = require("fs");
const path = require("path");
const { Wallet } = require("ethers");

const envPath = path.join(__dirname, "..", ".env");
const templatePath = path.join(__dirname, "..", ".env.example");
if (fs.existsSync(envPath)) {
  console.error("contracts/.env already exists; refusing to overwrite. Back it up first.");
  process.exit(1);
}

const wallet = Wallet.createRandom();
const address = wallet.address;
const finalOwner = process.env.FINAL_OWNER || "";
const operator = process.env.OPERATOR || "";
const rpc = process.env.BSC_RPC || "https://bsc-dataseed.binance.org";

let env = fs.readFileSync(templatePath, "utf8");
env = env
  .replace(/^PRIVATE_KEY=.*$/m, `PRIVATE_KEY=${wallet.privateKey}`)
  .replace(/^BSC_RPC=.*$/m, `BSC_RPC=${rpc}`)
  .replace(/^DEPLOY_OWNER=.*$/m, `DEPLOY_OWNER=${address}`)
  .replace(/^FINAL_OWNER=.*$/m, `FINAL_OWNER=${finalOwner}`)
  .replace(/^OPERATOR=.*$/m, `OPERATOR=${operator}`);

fs.writeFileSync(envPath, env, { mode: 0o600 });
fs.chmodSync(envPath, 0o600);

console.log("created", envPath);
console.log("deployer", address);
console.log("finalOwner", finalOwner || "(fill before preflight)");
console.log("operator", operator || "(fill before preflight)");
console.log("rpc", rpc);
console.log("Private key written only to contracts/.env; it is not printed.");
