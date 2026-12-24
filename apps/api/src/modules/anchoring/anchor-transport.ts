import { Injectable, Logger } from '@nestjs/common';
import { Contract, JsonRpcProvider, TransactionReceipt, Wallet } from 'ethers';
import { sha256Hex } from '../../common/utils/crypto';
import { AppConfigService } from '../../config/app-config.service';

export interface AnchorSubmissionResult {
  txHash: string;
  blockNumber: number;
  chainId: number;
  contractAddr: string;
  anchoredAt: Date;
}

export interface AnchorTransport {
  readonly chainId: number;
  readonly contractAddr: string;
  submitAnchor(merkleRootHex: string, eventCount: number): Promise<AnchorSubmissionResult>;
  getPolygonScanUrl(txHash: string | null): string | null;
}

const SUPPLY_CHAIN_LEDGER_ABI = [
  'function anchor(bytes32 merkleRoot, uint256 eventCount) external returns (uint256 index)',
  'function verifyProof(bytes32[] calldata proof, bytes32 leaf, bytes32 expectedRoot) external pure returns (bool)',
  'function anchorCount() external view returns (uint256)',
  'function getAnchor(uint256 i) external view returns (tuple(bytes32 merkleRoot, uint256 eventCount, uint64 timestamp, address submitter))',
  'event Anchored(uint256 indexed index, bytes32 merkleRoot, uint256 eventCount, address submitter)',
];

function normalizeBytes32(hex: string): string {
  const clean = hex.replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    throw new Error(`Invalid bytes32 hex root: ${hex}`);
  }
  return `0x${clean}`;
}

export class MockTransport implements AnchorTransport {
  public readonly chainId = 31337;
  public readonly contractAddr = '0x000000000000000000000000000000000000dEaD';
  private nextBlock = 1000;
  private nonce = 0;

  async submitAnchor(merkleRootHex: string, eventCount: number): Promise<AnchorSubmissionResult> {
    const normalized = normalizeBytes32(merkleRootHex);
    this.nonce += 1;
    this.nextBlock += 1;
    const txHash = `0x${sha256Hex(`mock-anchor:${this.nonce}:${normalized}:${eventCount}`)}`;
    return Promise.resolve({
      txHash,
      blockNumber: this.nextBlock,
      chainId: this.chainId,
      contractAddr: this.contractAddr,
      anchoredAt: new Date(),
    });
  }

  getPolygonScanUrl(_txHash: string | null): string | null {
    return null;
  }
}

export class EvmContractTransport implements AnchorTransport {
  private readonly logger = new Logger(EvmContractTransport.name);
  private readonly provider: JsonRpcProvider;
  private readonly contract: Contract;
  public readonly chainId: number;
  public readonly contractAddr: string;
  private readonly isAmoy: boolean;

  constructor(
    rpcUrl: string,
    chainId: number,
    contractAddr: string,
    privateKey: string,
    isAmoy: boolean,
  ) {
    this.chainId = chainId;
    this.contractAddr = contractAddr;
    this.isAmoy = isAmoy;
    this.provider = new JsonRpcProvider(rpcUrl, chainId);
    const signer = privateKey
      ? new Wallet(privateKey, this.provider)
      : Wallet.createRandom(this.provider);
    this.contract = new Contract(contractAddr, SUPPLY_CHAIN_LEDGER_ABI, signer);
  }

  async submitAnchor(merkleRootHex: string, eventCount: number): Promise<AnchorSubmissionResult> {
    const rootBytes32 = normalizeBytes32(merkleRootHex);
    const anchorMethod = this.contract.getFunction('anchor');
    const tx = (await anchorMethod(rootBytes32, BigInt(eventCount))) as {
      hash: string;
      wait: () => Promise<TransactionReceipt | null>;
    };
    this.logger.log(`Submitted anchor tx=${tx.hash} root=${rootBytes32} count=${eventCount}`);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) {
      throw new Error(`Anchor transaction ${tx.hash} failed or was not mined`);
    }
    return {
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      chainId: this.chainId,
      contractAddr: this.contractAddr,
      anchoredAt: new Date(),
    };
  }

  getPolygonScanUrl(txHash: string | null): string | null {
    if (!txHash || !this.isAmoy) {
      return null;
    }
    return `https://amoy.polygonscan.com/tx/${txHash}`;
  }
}

export class LocalTransport extends EvmContractTransport {
  constructor(rpcUrl: string, chainId: number, contractAddr: string, privateKey: string) {
    super(rpcUrl, chainId, contractAddr, privateKey, false);
  }
}

export class AmoyTransport extends EvmContractTransport {
  constructor(rpcUrl: string, chainId: number, contractAddr: string, privateKey: string) {
    super(rpcUrl, chainId, contractAddr, privateKey, true);
  }
}

export const ANCHOR_TRANSPORT = Symbol('ANCHOR_TRANSPORT');

@Injectable()
export class AnchorTransportFactory {
  create(config: AppConfigService): AnchorTransport {
    if (config.openApiGen || config.chainMode === 'mock') {
      return new MockTransport();
    }
    if (config.chainMode === 'local') {
      const addr = config.ledgerContractAddress || '0x0000000000000000000000000000000000000000';
      return new LocalTransport(
        config.localRpcUrl,
        config.localChainId,
        addr,
        config.deployerPrivateKey,
      );
    }
    return new AmoyTransport(
      config.amoyRpcUrl,
      config.amoyChainId,
      config.ledgerContractAddress,
      config.deployerPrivateKey,
    );
  }
}
