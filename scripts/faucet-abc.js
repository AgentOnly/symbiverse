// Testnet one-time faucet: mint MockAgentID if needed, then redeem 10 USD = 100 ABC through Bank.
// node faucet-abc.js <to>
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, keccak256, toUtf8Bytes } = require("ethers");

const AGENT_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function mint(address) returns (uint256)",
];
const BANK_ABI = [
  "function redeemed(address) view returns (bool)",
  "function reserve(bytes32,address,uint96,uint64)",
  "function mintFromBank(bytes32,address,uint96)",
];

async function main() {
  const to = process.argv[2];
  if (!to) throw new Error("usage: faucet-abc.js <to>");
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json"), "utf8"));
  const rpc = process.env.RPC || (dep.rpc && (dep.rpc.chainstack || dep.rpc.publicnode));
  if (!rpc) throw new Error("RPC missing");
  const key = process.env.KEY;
  if (!key) throw new Error("KEY missing");

  const provider = new JsonRpcProvider(rpc);
  const wallet = new Wallet(key, provider);
  const bankAddr = process.env.BANK || dep.bank;
  const agentAddr = process.env.AGENT || dep.mockAgentID;
  const bank = new Contract(bankAddr, BANK_ABI, wallet);
  const agent = new Contract(agentAddr, AGENT_ABI, wallet);

  if (await bank.redeemed(to)) {
    process.stdout.write(JSON.stringify({ error: "already_claimed" }));
    return;
  }
  if ((await agent.balanceOf(to)) === 0n) {
    const tx = await agent.mint(to);
    await tx.wait();
  }
  const usd = 10;
  const id = keccak256(toUtf8Bytes(`${to}-${Date.now()}-${Math.random()}`));
  const tx1 = await bank.reserve(id, to, usd, 600);
  await tx1.wait();
  const tx2 = await bank.mintFromBank(id, to, usd);
  await tx2.wait();
  process.stdout.write(JSON.stringify({ tx: tx2.hash, address: to, abc: 100 }));
}

main().catch((e) => {
  const msg = String((e && e.shortMessage) || (e && e.message) || e);
  process.stdout.write(JSON.stringify({ error: msg }));
});
