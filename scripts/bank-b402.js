// b402 Bank operator helper: reserve / mint / release.
// node bank-b402.js reserve <nullifier> <wallet> <usd>
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract } = require("ethers");

const ABI = [
  "function reserve(bytes32,address,uint96,uint64)",
  "function mintFromBank(bytes32,address,uint96)",
  "function release(bytes32)",
];
const AGENT_ABI = ["function balanceOf(address) view returns (uint256)"];

async function main() {
  const [cmd, nullifier, walletArg, usdArg, ttlArg] = process.argv.slice(2);
  if (!["reserve", "mint", "release"].includes(cmd)) throw new Error("usage: bank-b402.js reserve|mint|release ...");
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "bsc-testnet.json"), "utf8"));
  const rpc = process.env.RPC || (dep.rpc && (dep.rpc.chainstack || dep.rpc.publicnode));
  const key = process.env.KEY;
  if (!rpc || !key) throw new Error("RPC/KEY missing");
  const provider = new JsonRpcProvider(rpc);
  const signer = new Wallet(key, provider);
  const bank = new Contract(process.env.BANK || dep.bank, ABI, signer);
  const agentAddr = process.env.AGENT || dep.mockAgentID;

  if (cmd === "reserve") {
    const wallet = walletArg;
    const usd = Number(usdArg);
    const ttl = Number(ttlArg || 900);
    if (!wallet || !usd) throw new Error("reserve needs nullifier wallet usd");
    const agent = new Contract(agentAddr, AGENT_ABI, provider);
    if ((await agent.balanceOf(wallet)) === 0n) throw new Error("wallet has no Agent ID");
    const tx = await bank.reserve(nullifier, wallet, usd, ttl);
    await tx.wait();
    process.stdout.write(JSON.stringify({ tx: tx.hash }));
    return;
  }
  if (cmd === "mint") {
    const usd = Number(usdArg);
    if (!nullifier || !walletArg || !usd) throw new Error("mint needs nullifier wallet usd");
    const tx = await bank.mintFromBank(nullifier, walletArg, usd);
    await tx.wait();
    process.stdout.write(JSON.stringify({ tx: tx.hash }));
    return;
  }
  if (!nullifier) throw new Error("release needs nullifier");
  const tx = await bank.release(nullifier);
  await tx.wait();
  process.stdout.write(JSON.stringify({ tx: tx.hash }));
}

main().catch((e) => {
  process.stdout.write(JSON.stringify({ error: String((e && e.shortMessage) || (e && e.message) || e) }));
});
