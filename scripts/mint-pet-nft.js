// Manual operator mint for PetNFT. Recipients must already hold Agent ID.
// PET_NFT=0x... PET_NFT_RECIPIENTS=0xabc,0xdef npx hardhat run scripts/mint-pet-nft.js --network bsc
const { ethers } = require("hardhat");

async function main() {
  const petAddress = process.env.PET_NFT;
  const raw = process.env.PET_NFT_RECIPIENTS || "";
  if (!petAddress) throw new Error("PET_NFT is required");
  const recipients = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (recipients.length === 0) throw new Error("PET_NFT_RECIPIENTS is required");

  const [minter] = await ethers.getSigners();
  const pet = await ethers.getContractAt("PetNFT", petAddress);
  const onchainMinter = await pet.minter();
  if (onchainMinter.toLowerCase() !== minter.address.toLowerCase()) {
    throw new Error(`signer ${minter.address} is not minter ${onchainMinter}`);
  }

  for (const to of recipients) {
    if (!ethers.isAddress(to)) throw new Error(`bad address ${to}`);
    const already = await pet.minted(to);
    if (already) {
      console.log(`skip ${to} (already minted)`);
      continue;
    }
    const tx = await pet.mint(to);
    const receipt = await tx.wait();
    console.log(`minted ${to} token=1 tx=${receipt.hash}`);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
