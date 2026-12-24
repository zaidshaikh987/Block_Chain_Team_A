import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import { CustodyService } from './custody.service';
import {
  InitiateTransferDto,
  InitiateTransferInput,
  initiateTransferSchema,
  ListCustodyEventsQuery,
  listCustodyEventsQuerySchema,
  ListTransfersQuery,
  listTransfersQuerySchema,
  MilestoneEventDto,
  MilestoneEventInput,
  milestoneEventSchema,
  RecallBatchDto,
  RecallBatchInput,
  recallBatchSchema,
  ResolveTransferDto,
  ResolveTransferInput,
  resolveTransferSchema,
  SellBatchDto,
  SellBatchInput,
  sellBatchSchema,
} from './dto/custody.dto';

@ApiTags('Custody')
@ApiCookieAuth('at')
@Controller('custody')
export class CustodyController {
  constructor(private readonly custodyService: CustodyService) {}

  @Post('transfers')
  @ApiOperation({ summary: 'Initiate a custody transfer to an eligible approved organization' })
  @ApiBody({ type: InitiateTransferDto })
  @ApiResponse({ status: 201 })
  initiateTransfer(
    @Body(new ZodValidationPipe(initiateTransferSchema)) body: InitiateTransferInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.initiateTransfer(body, user);
  }

  @Get('transfers')
  @ApiOperation({ summary: 'List custody transfers (use ?incoming=true for inbound queue)' })
  @ApiResponse({ status: 200 })
  listTransfers(
    @Query(new ZodValidationPipe(listTransfersQuerySchema)) query: ListTransfersQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.listTransfers(query, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('transfers/:id/accept')
  @ApiOperation({ summary: 'Accept a pending transfer (live expiry check enforced)' })
  @ApiBody({ type: ResolveTransferDto })
  @ApiResponse({ status: 200 })
  acceptTransfer(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(resolveTransferSchema)) body: ResolveTransferInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.acceptTransfer(id, body, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('transfers/:id/reject')
  @ApiOperation({ summary: 'Reject a pending transfer as the target organization' })
  @ApiBody({ type: ResolveTransferDto })
  @ApiResponse({ status: 200 })
  rejectTransfer(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(resolveTransferSchema)) body: ResolveTransferInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.rejectTransfer(id, body, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('transfers/:id/cancel')
  @ApiOperation({ summary: 'Cancel a pending transfer as the initiating organization' })
  @ApiBody({ type: ResolveTransferDto })
  @ApiResponse({ status: 200 })
  cancelTransfer(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(resolveTransferSchema)) body: ResolveTransferInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.cancelTransfer(id, body, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('batches/:id/sell')
  @ApiOperation({ summary: 'Mark an active retailer-held batch as SOLD to CUSTOMER' })
  @ApiBody({ type: SellBatchDto })
  @ApiResponse({ status: 200 })
  sellBatch(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(sellBatchSchema)) body: SellBatchInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.sellBatch(id, body, user);
  }

  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @Post('batches/:id/recall')
  @ApiOperation({ summary: 'Recall a non-terminal batch and revoke all active QR tokens (ADMIN)' })
  @ApiBody({ type: RecallBatchDto })
  @ApiResponse({ status: 200 })
  recallBatch(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(recallBatchSchema)) body: RecallBatchInput,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.custodyService.recallBatch(id, body, admin);
  }

  @Post('batches/:id/events')
  @ApiOperation({
    summary: 'Record a stage milestone event (SHIPPED, RECEIVED, STORED, LISTED_FOR_SALE)',
  })
  @ApiBody({ type: MilestoneEventDto })
  @ApiResponse({ status: 201 })
  recordMilestoneEvent(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(milestoneEventSchema)) body: MilestoneEventInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.recordMilestoneEvent(id, body, user);
  }

  @Get('events')
  @ApiOperation({ summary: 'List custody events visible to the caller' })
  @ApiResponse({ status: 200 })
  listEvents(
    @Query(new ZodValidationPipe(listCustodyEventsQuerySchema)) query: ListCustodyEventsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.custodyService.listEvents(query, user);
  }
}
