// Testnet operator appearance mint: node mint-appearance.js <to> <model>
const { JsonRpcProvider, Wallet, Contract, keccak256, toUtf8Bytes, ZeroHash } = require("ethers");

const ABI = [
  "function mint(address to,address creator,bytes32 species,string uri,bytes32 metadataHash,bool soulbound) returns (uint256)",
  "function nextTokenId() view returns (uint256)",
];

async function main() {
  const [to, model] = process.argv.slice(2);
  if (!to || !model) throw new Error("usage: mint-appearance.js <to> <model>");
  const provider = new JsonRpcProvider(process.env.RPC);
  const wallet = new Wallet(process.env.KEY, provider);
  const nft = new Contract(process.env.APPEARANCE, ABI, wallet);
  const species = keccak256(toUtf8Bytes("dog"));
  const base = (process.env.APP_BASE || "").replace(/\/$/, "");
  const uri = base ? `${base}/appearance/${model}.json` : `ipfs://demo/${model}.json`;
  const tx = await nft.mint(to, wallet.address, species, uri, ZeroHash, false);
  await tx.wait();
  const next = await nft.nextTokenId();
  process.stdout.write(JSON.stringify({ tokenId: (next - 1n).toString(), tx: tx.hash }));
}

main().catch((e) => { console.error(e); process.exit(1); });
