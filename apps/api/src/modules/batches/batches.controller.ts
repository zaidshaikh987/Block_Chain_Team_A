import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BatchStatus, Role } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import { API_EXAMPLES } from '../../common/swagger/examples';
import { MerkleProofResponseDto } from '../ledger/dto/ledger.dto';
import { BatchesService } from './batches.service';
import {
  BatchResponseDto,
  CreateBatchDto,
  CreateBatchInput,
  createBatchSchema,
  ListBatchesQuery,
  listBatchesQuerySchema,
  UpdateBatchDto,
  UpdateBatchInput,
  updateBatchSchema,
} from './dto/batches.dto';

@ApiTags('Batches')
@ApiCookieAuth('at')
@Controller('batches')
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Roles(Role.MANUFACTURER)
  @Post()
  @ApiOperation({ summary: 'Create a batch with genesis ledger event and active QR token' })
  @ApiBody({ type: CreateBatchDto })
  @ApiResponse({ status: 201, type: BatchResponseDto, schema: { example: API_EXAMPLES.batchCreated } })
  create(
    @Body(new ZodValidationPipe(createBatchSchema)) body: CreateBatchInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.create(body, user);
  }

  @Get()
  @ApiOperation({ summary: 'List batches visible to the caller' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'status', required: false, enum: BatchStatus })
  @ApiQuery({ name: 'productId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiResponse({
    status: 200,
    schema: { example: { data: [API_EXAMPLES.batchDetail], meta: API_EXAMPLES.paginationMeta } },
  })
  list(
    @Query(new ZodValidationPipe(listBatchesQuerySchema)) query: ListBatchesQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.list(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get batch details' })
  @ApiResponse({ status: 200, type: BatchResponseDto, schema: { example: API_EXAMPLES.batchDetail } })
  getById(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.getById(id, user);
  }

  @Roles(Role.MANUFACTURER)
  @Patch(':id')
  @ApiOperation({ summary: 'Update batch dates/quantity prior to any custody transfer' })
  @ApiBody({ type: UpdateBatchDto })
  @ApiResponse({ status: 200, type: BatchResponseDto, schema: { example: API_EXAMPLES.batchDetail } })
  update(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateBatchSchema)) body: UpdateBatchInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.update(id, body, user);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get complete ordered custody event history for a batch' })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.batchHistory } })
  getHistory(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.getHistory(id, user);
  }

  @Get(':id/qr.png')
  @ApiProduces('image/png')
  @ApiOperation({ summary: 'Render active batch QR code as PNG (ECC level M)' })
  @ApiResponse({ status: 200, description: 'PNG binary stream' })
  async getQrPng(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, signedPayload } = await this.batchesService.getQrPng(id, user);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-QR-Payload', signedPayload);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @Get(':id/qr.svg')
  @ApiProduces('image/svg+xml')
  @ApiOperation({ summary: 'Render active batch QR code as SVG (ECC level M)' })
  @ApiResponse({ status: 200, description: 'SVG markup' })
  async getQrSvg(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ): Promise<void> {
    const { svg, signedPayload } = await this.batchesService.getQrSvg(id, user);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-QR-Payload', signedPayload);
    res.setHeader('Cache-Control', 'no-store');
    res.send(svg);
  }

  @Post(':id/qr/rotate')
  @ApiOperation({ summary: 'Mark current QR token ROTATED and issue a fresh ACTIVE token' })
  @ApiResponse({ status: 201, schema: { example: API_EXAMPLES.qrRotated } })
  rotateQr(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.rotateQr(id, user);
  }

  @Post(':id/qr/revoke')
  @ApiOperation({ summary: 'Revoke all ACTIVE QR tokens for a batch' })
  @ApiResponse({ status: 201, schema: { example: API_EXAMPLES.qrRevoked } })
  revokeQr(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.revokeQr(id, user);
  }

  @Get(':id/proof')
  @ApiOperation({ summary: 'Get Merkle inclusion proof for the batch' })
  @ApiResponse({ status: 200, type: MerkleProofResponseDto, schema: { example: API_EXAMPLES.merkleProof } })
  getProof(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.batchesService.getProof(id, user);
  }
}
