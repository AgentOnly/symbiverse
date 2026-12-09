// Direct Etherscan V2 standard-JSON verification (bypasses Hardhat's long wait).
// Run on the server: ETHERSCAN_API_KEY=... node scripts/verify-direct.js
const fs = require("fs");
const path = require("path");
const { AbiCoder } = require(path.join(__dirname, "..", "node_modules", "ethers"));

const API = "https://api.etherscan.io/v2/api";
const CHAIN = "56";
const root = path.resolve(__dirname, "..");
const dep = JSON.parse(fs.readFileSync(path.join(root, "deployments", "bsc-mainnet.json"), "utf8"));
const buildFile = fs.readdirSync(path.join(root, "artifacts", "build-info")).filter((f) => f.endsWith(".json")).sort().pop();
const build = JSON.parse(fs.readFileSync(path.join(root, "artifacts", "build-info", buildFile), "utf8"));
const abi = AbiCoder.defaultAbiCoder();
const key = process.env.ETHERSCAN_API_KEY || process.env.BSCSCAN_API_KEY;
if (!key) throw new Error("ETHERSCAN_API_KEY required");

const rows = [
  ["AgentIDGate", "src/AgentIDGate.sol:AgentIDGate", dep.agentIDGate, ["address", "address"], [dep.spaceID, dep.erc8004]],
  ["ABC", "src/ABC.sol:ABC", dep.abc, ["address"], [dep.setupOwner || dep.owner]],
  ["Bank", "src/Bank.sol:Bank", dep.bank, ["address", "address", "uint256", "address", "address"], [dep.spaceID || dep.agentIDGate, dep.abc, dep.bankCap, dep.operator, dep.setupOwner || dep.owner]],
  ["Land", "src/Land.sol:Land", dep.land, ["address", "uint256", "address"], [dep.bank, dep.landSupply || "10000", dep.setupOwner || dep.owner]],
  ["UserRegistry", "src/UserRegistry.sol:UserRegistry", dep.userRegistry, ["address", "address"], [dep.operator, dep.setupOwner || dep.owner]],
  ["PetNFT", "src/PetNFT.sol:PetNFT", dep.petNft, ["address", "address", "address"], [dep.userRegistry, dep.operator, dep.setupOwner || dep.owner]],
];

async function post(params) {
  // Etherscan V2 requires chainid in the URL, not in the form body.
  const url = `${API}?chainid=${CHAIN}&module=contract&action=verifysourcecode`;
  const body = new URLSearchParams({ ...params, apikey: key }).toString();
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { status: "0", result: text.slice(0, 300) }; }
}
async function get(params) {
  const q = new URLSearchParams({ ...params, apikey: key, chainid: CHAIN }).toString();
  const res = await fetch(`${API}?${q}`);
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { status: "0", result: text.slice(0, 300) }; }
}

(async () => {
  const only = process.env.VERIFY_ONLY || "";
  for (const [name, contractName, address, types, args] of rows) {
    if (!address) continue;
    if (only && name !== only) continue;
    const source = build.input.sources;
    const input = { language: "Solidity", sources: {}, settings: build.input.settings };
    // only the target + its imported sources are needed; include all for bytecode consistency
    for (const [p, v] of Object.entries(source)) input.sources[p] = v;
    const encoded = abi.encode(types, args).slice(2);
    const r = await post({
      module: "contract", action: "verifysourcecode",
      codeformat: "solidity-standard-json-input",
      sourceCode: JSON.stringify(input),
      contractaddress: address,
      contractname: contractName,
      compilerversion: "v" + build.solcLongVersion,
      constructorArguements: encoded,
    });
    console.log(name, JSON.stringify(r).slice(0, 400));
    if (r.status !== "1") continue;
    const guid = r.result;
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const s = await get({ module: "contract", action: "checkverifystatus", guid });
      console.log(name, "poll", JSON.stringify(s).slice(0, 300));
      if (s.result && !/Pending|In progress/i.test(String(s.result))) break;
    }
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
