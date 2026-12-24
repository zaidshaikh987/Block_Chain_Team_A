import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import {
  ChainVerifyResponseDto,
  ListLedgerEventsQuery,
  listLedgerEventsQuerySchema,
  MerkleProofResponseDto,
} from './dto/ledger.dto';
import { LedgerService } from './ledger.service';

@ApiTags('Ledger')
@ApiCookieAuth('at')
@Controller('ledger')
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('events')
  @ApiOperation({ summary: 'List immutable ledger entries visible to the caller' })
  @ApiResponse({ status: 200 })
  listEvents(
    @Query(new ZodValidationPipe(listLedgerEventsQuerySchema)) query: ListLedgerEventsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledgerService.listEvents(query, user);
  }

  @Get('batches/:id/verify')
  @ApiOperation({ summary: 'Recompute SHA-256 hash chain for a batch and report integrity' })
  @ApiResponse({ status: 200, type: ChainVerifyResponseDto })
  verifyBatch(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledgerService.verifyBatch(id, user);
  }

  @Get('batches/:id/proof')
  @ApiOperation({ summary: 'Retrieve Merkle inclusion proof against the anchored root for a batch' })
  @ApiResponse({ status: 200, type: MerkleProofResponseDto })
  getBatchProof(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledgerService.getBatchProof(id, user);
  }
}
