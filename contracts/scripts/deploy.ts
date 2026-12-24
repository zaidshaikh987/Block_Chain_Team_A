import { ethers, network } from 'hardhat';

async function main(): Promise<void> {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error('No deployer signer configured. Set DEPLOYER_PRIVATE_KEY in .env.');
  }

  console.log(`Deploying SupplyChainLedger to ${network.name} (chainId=${network.config.chainId ?? 'unknown'})`);
  console.log(`Deployer address: ${deployer.address}`);

  const factory = await ethers.getContractFactory('SupplyChainLedger');
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`SupplyChainLedger deployed at: ${address}`);
  console.log(`LEDGER_CONTRACT_ADDRESS=${address}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
