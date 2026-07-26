import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys the RewardForge contracts and wires them together:
//   1. RewardToken, with `initialOwner` granted DEFAULT_ADMIN_ROLE.
//   2. RewardNFT, pointing at the deployed RewardToken, with a starting mint price.
//   3. Grants SPENDER_ROLE on the token to the NFT contract so mint() can call
//      spend(). This grant is sent by the deployer, which must hold the token's
//      DEFAULT_ADMIN_ROLE — hence `initialOwner` defaults to the deployer.
export default buildModule("RewardForgeModule", (m) => {
  // The account that deploys is granted admin of the token by default. Override
  // with `--parameters` only if that account also gets DEFAULT_ADMIN_ROLE some
  // other way, otherwise the grantRole call below will revert.
  const initialOwner = m.getParameter("initialOwner", m.getAccount(0));

  // Starting mint price: 10 RFG (18 decimals). Adjustable later via
  // RewardNFT.setMintPrice, or at deploy time via `--parameters`.
  const mintPrice = m.getParameter("mintPrice", 10n * 10n ** 18n);

  const token = m.contract("RewardToken", [initialOwner]);
  const nft = m.contract("RewardNFT", [initialOwner, token, mintPrice]);

  // Read the role id off the contract rather than hardcoding the hash, then
  // grant it to the NFT contract. Ignition orders this after both deployments.
  const spenderRole = m.staticCall(token, "SPENDER_ROLE");
  m.call(token, "grantRole", [spenderRole, nft]);

  return { token, nft };
});
