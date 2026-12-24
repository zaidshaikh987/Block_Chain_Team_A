import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PUBLIC_VERIFY_REASONS } from '@supply-chain/contracts';
import { Public } from '../../common/decorators/auth.decorators';
import { QrService } from '../qr/qr.service';

class PublicVerificationDto {
  @ApiProperty()
  authentic!: boolean;

  @ApiPropertyOptional({ enum: PUBLIC_VERIFY_REASONS, nullable: true })
  reason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  product!: {
    productCode: string;
    name: string;
    brand: string | null;
    category: string | null;
  } | null;

  @ApiPropertyOptional({ nullable: true })
  batch!: {
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    stage: string;
    status: string;
  } | null;

  @ApiPropertyOptional({ nullable: true })
  manufacturer!: {
    name: string;
    country: string | null;
  } | null;

  @ApiProperty({ type: [Object] })
  journey!: Array<{
    type: string;
    orgType: string;
    orgName: string;
    locationText: string | null;
    occurredAt: string;
  }>;

  @ApiPropertyOptional({ nullable: true })
  anchored!: {
    merkleRoot: string;
    txHash: string;
    polygonScanUrl: string | null;
  } | null;

  @ApiProperty()
  scans!: number;
}

@ApiTags('Public Verification')
@Controller('public')
export class PublicController {
  constructor(private readonly qrService: QrService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('verify/:payload')
  @ApiOperation({
    summary: 'Verify a signed QR payload publicly (always returns 200 with authentic flag)',
  })
  @ApiResponse({ status: 200, type: PublicVerificationDto })
  verify(@Param('payload') payload: string) {
    return this.qrService.verifyPublicPayload(payload);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('health')
  @ApiOperation({ summary: 'Public verification service health indicator' })
  @ApiResponse({ status: 200 })
  health() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
