import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PUBLIC_VERIFY_REASONS } from '@supply-chain/contracts';
import { Public } from '../../common/decorators/auth.decorators';
import { API_EXAMPLES } from '../../common/swagger/examples';
import { QrService } from '../qr/qr.service';

class PublicVerificationDto {
  @ApiProperty({ example: true })
  authentic!: boolean;

  @ApiPropertyOptional({ enum: PUBLIC_VERIFY_REASONS, nullable: true, example: null })
  reason!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  recallReason!: string | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: API_EXAMPLES.publicVerifyAuthentic.product,
  })
  product!: {
    productCode: string;
    name: string;
    brand: string | null;
    category: string | null;
  } | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: API_EXAMPLES.publicVerifyAuthentic.batch,
  })
  batch!: {
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    stage: string;
    status: string;
  } | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: API_EXAMPLES.publicVerifyAuthentic.manufacturer,
  })
  manufacturer!: {
    name: string;
    country: string | null;
  } | null;

  @ApiProperty({
    type: [Object],
    example: API_EXAMPLES.publicVerifyAuthentic.journey,
  })
  journey!: Array<{
    type: string;
    orgType: string;
    orgName: string;
    locationText: string | null;
    occurredAt: string;
  }>;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: API_EXAMPLES.publicVerifyAuthentic.anchored,
  })
  anchored!: {
    merkleRoot: string;
    txHash: string;
    polygonScanUrl: string | null;
  } | null;

  @ApiProperty({ example: 13 })
  scans!: number;
}

@ApiTags('Public Verification')
@Controller('public')
export class PublicController {
  constructor(private readonly qrService: QrService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('samples')
  @ApiOperation({
    summary: 'List seeded demo QR verification payloads signed with the live QR_HMAC_SECRET',
  })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        data: [
          {
            key: 'activeAnchored',
            category: 'valid',
            label: 'Authentic (Anchored)',
            batch: 'BATCH-2026-001',
            detail: 'At Retailer · Full 4-step journey + Merkle proof',
            tag: 'Verified',
            payload: 'eyJ2IjoxLCJ0IjoiLi4uIn0.sig',
          },
        ],
      },
    },
  })
  samples() {
    return this.qrService.getPublicSamples();
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('verify/:payload')
  @ApiOperation({
    summary: 'Verify a signed QR payload publicly (always returns 200 with authentic flag)',
  })
  @ApiResponse({
    status: 200,
    type: PublicVerificationDto,
    schema: { example: API_EXAMPLES.publicVerifyAuthentic },
  })
  verify(@Param('payload') payload: string) {
    return this.qrService.verifyPublicPayload(payload);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('health')
  @ApiOperation({ summary: 'Public verification service health indicator' })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.publicHealth } })
  health() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
