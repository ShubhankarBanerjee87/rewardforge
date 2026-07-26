import { readFileSync } from "node:fs";
import { join } from "node:path";
import { network } from "hardhat";

// Post-deployment self-check. Reads the addresses written by
// `hardhat ignition deploy` for the connected chain, then confirms on-chain
// that RewardForge is wired correctly — most importantly that the NFT contract
// holds SPENDER_ROLE on the token, so mint() can call spend().
//
// Run against the same network you deployed to, e.g.:
//   npx hardhat run scripts/verify-deployment.ts --network amoy
//
// Exits non-zero if any check fails, so it is safe to chain after a deploy.

const { ethers } = await network.create();

const chainId = (await ethers.provider.getNetwork()).chainId;
const deploymentDir = join("ignition", "deployments", `chain-${chainId}`);
const addressesPath = join(deploymentDir, "deployed_addresses.json");

let addresses: Record<string, string>;
try {
  addresses = JSON.parse(readFileSync(addressesPath, "utf8"));
} catch {
  console.error(
    `Could not read ${addressesPath}. Deploy to this network first ` +
      `(chainId ${chainId}) with:\n` +
      `  npx hardhat ignition deploy ignition/modules/RewardForge.ts --network <name>`,
  );
  process.exit(1);
}

const tokenAddress = addresses["RewardForgeModule#RewardToken"];
const nftAddress = addresses["RewardForgeModule#RewardNFT"];

if (!tokenAddress || !nftAddress) {
  console.error(
    "Deployment file is missing RewardToken/RewardNFT addresses:\n" +
      JSON.stringify(addresses, null, 2),
  );
  process.exit(1);
}

const token = await ethers.getContractAt("RewardToken", tokenAddress);
const nft = await ethers.getContractAt("RewardNFT", nftAddress);

const spenderRole = await token.SPENDER_ROLE();
const adminRole = await token.DEFAULT_ADMIN_ROLE();

// The checks that must all hold for the deployment to be usable.
const [deployer] = await ethers.getSigners();
const checks: { label: string; ok: boolean; detail: string }[] = [
  {
    label: "NFT holds SPENDER_ROLE on the token",
    ok: await token.hasRole(spenderRole, nftAddress),
    detail: `hasRole(SPENDER_ROLE, ${nftAddress})`,
  },
  {
    label: "NFT points at the deployed token",
    ok: (await nft.rewardToken()) === tokenAddress,
    detail: `rewardToken() == ${tokenAddress}`,
  },
  {
    label: "Deployer holds DEFAULT_ADMIN_ROLE on the token",
    ok: await token.hasRole(adminRole, deployer.address),
    detail: `hasRole(DEFAULT_ADMIN_ROLE, ${deployer.address})`,
  },
];

console.log(`RewardForge deployment on chain ${chainId}`);
console.log(`  RewardToken: ${tokenAddress}`);
console.log(`  RewardNFT:   ${nftAddress}`);
console.log(`  mintPrice:   ${ethers.formatEther(await nft.mintPrice())} RFG\n`);

let allOk = true;
for (const { label, ok, detail } of checks) {
  console.log(`  ${ok ? "✅" : "❌"} ${label}  (${detail})`);
  if (!ok) allOk = false;
}

if (!allOk) {
  console.error("\nVerification FAILED — deployment is not correctly wired.");
  process.exit(1);
}

console.log("\nVerification passed — deployment is correctly wired. 🚀");
