// Record a user address in UserRegistry. Intended for the operator/server.
const { JsonRpcProvider, Wallet, Contract } = require(require("path").join(__dirname, "..", "node_modules", "ethers"));

(async () => {
  const rpc = process.env.RPC;
  const key = process.env.KEY;
  const address = process.env.USER_REGISTRY;
  const user = process.env.USER;
  if (!rpc || !key || !address || !user) throw new Error("RPC/KEY/USER_REGISTRY/USER required");
  const provider = new JsonRpcProvider(rpc);
  const wallet = new Wallet(key, provider);
  const abi = [
    "function isUser(address) view returns (bool)",
    "function record(address)",
  ];
  const registry = new Contract(address, abi, wallet);
  if (await registry.isUser(user)) {
    console.log("already-registered");
    return;
  }
  const tx = await registry.record(user);
  await tx.wait();
  console.log(tx.hash);
})().catch((e) => { console.error(e); process.exitCode = 1; });
