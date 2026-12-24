import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { z } from 'zod';
import { paginationQuerySchema } from '../../../common/utils/pagination';

export const listLedgerEventsQuerySchema = paginationQuerySchema.extend({
  batchId: z.string().uuid().optional(),
});

export type ListLedgerEventsQuery = z.infer<typeof listLedgerEventsQuerySchema>;

export class ChainVerifyResponseDto {
  @ApiProperty({ example: true })
  valid!: boolean;

  @ApiProperty({ example: 4 })
  checkedEvents!: number;

  @ApiPropertyOptional({ type: Number })
  brokenAtSeq?: number;

  @ApiPropertyOptional({ type: String })
  reason?: string;
}

export class MerkleProofResponseDto {
  @ApiProperty({ example: '44444444-4444-4444-8444-444444444401' })
  batchId!: string;

  @ApiProperty({ example: true })
  anchored!: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '77777777-7777-4777-8777-777777777701',
  })
  anchorId!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '88888888-8888-4888-8888-888888888804',
  })
  eventId!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 4 })
  seq!: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'd4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3',
  })
  payloadHash!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0x111122223333444455556666777788889999aaaabbbbccccddddeeeeffff0000',
  })
  leafHash!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 3 })
  leafIndex!: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0xa4b8f19c2d6e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a',
  })
  merkleRoot!: string | null;

  @ApiProperty({
    type: [String],
    example: [
      '0x9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff',
      '0xaaaa1111bbbb2222cccc3333dddd4444eeee5555ffff66660000777788889999',
    ],
  })
  proof!: string[];

  @ApiProperty({ example: true })
  verifiedLocally!: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0x5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e',
  })
  txHash!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 1001 })
  blockNumber!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 31337 })
  chainId!: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0x000000000000000000000000000000000000dEaD',
  })
  contractAddr!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  polygonScanUrl!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-01-18T10:05:00.000Z',
  })
  anchoredAt!: string | null;
}
