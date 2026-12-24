import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

export const listLedgerEventsQuerySchema = paginationQuerySchema.extend({
  batchId: z.string().uuid().optional(),
});

export type ListLedgerEventsQuery = z.infer<typeof listLedgerEventsQuerySchema>;

export class ChainVerifyResponseDto {
  @ApiProperty()
  valid!: boolean;

  @ApiProperty()
  checkedEvents!: number;

  @ApiPropertyOptional()
  brokenAtSeq?: number;

  @ApiPropertyOptional()
  reason?: string;
}

export class MerkleProofResponseDto {
  @ApiProperty()
  batchId!: string;

  @ApiProperty()
  anchored!: boolean;

  @ApiPropertyOptional({ nullable: true })
  anchorId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  eventId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  seq!: number | null;

  @ApiPropertyOptional({ nullable: true })
  payloadHash!: string | null;

  @ApiPropertyOptional({ nullable: true })
  leafHash!: string | null;

  @ApiPropertyOptional({ nullable: true })
  leafIndex!: number | null;

  @ApiPropertyOptional({ nullable: true })
  merkleRoot!: string | null;

  @ApiProperty({ type: [String] })
  proof!: string[];

  @ApiProperty()
  verifiedLocally!: boolean;

  @ApiPropertyOptional({ nullable: true })
  txHash!: string | null;

  @ApiPropertyOptional({ nullable: true })
  blockNumber!: number | null;

  @ApiPropertyOptional({ nullable: true })
  chainId!: number | null;

  @ApiPropertyOptional({ nullable: true })
  contractAddr!: string | null;

  @ApiPropertyOptional({ nullable: true })
  polygonScanUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  anchoredAt!: string | null;
}
