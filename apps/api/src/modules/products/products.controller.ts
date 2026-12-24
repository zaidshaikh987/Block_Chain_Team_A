import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { memoryStorage } from 'multer';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import { API_EXAMPLES } from '../../common/swagger/examples';
import { MAX_IMAGE_BYTES } from '../storage/storage.service';
import {
  CreateProductDto,
  CreateProductInput,
  createProductSchema,
  ListProductsQuery,
  listProductsQuerySchema,
  ProductResponseDto,
  UpdateProductDto,
  UpdateProductInput,
  updateProductSchema,
} from './dto/products.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@ApiCookieAuth('at')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Roles(Role.MANUFACTURER)
  @Post()
  @ApiOperation({ summary: 'Register a new product (MANUFACTURER)' })
  @ApiBody({ type: CreateProductDto })
  @ApiResponse({ status: 201, type: ProductResponseDto, schema: { example: API_EXAMPLES.product } })
  create(
    @Body(new ZodValidationPipe(createProductSchema)) body: CreateProductInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.create(body, user);
  }

  @Get()
  @ApiOperation({ summary: 'List products visible to the authenticated organization' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiResponse({
    status: 200,
    schema: { example: { data: [API_EXAMPLES.product], meta: API_EXAMPLES.paginationMeta } },
  })
  list(
    @Query(new ZodValidationPipe(listProductsQuerySchema)) query: ListProductsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.list(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get product details by ID' })
  @ApiResponse({ status: 200, type: ProductResponseDto, schema: { example: API_EXAMPLES.product } })
  getById(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.getById(id, user);
  }

  @Roles(Role.MANUFACTURER, Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Update product metadata (owning MANUFACTURER or ADMIN)' })
  @ApiBody({ type: UpdateProductDto })
  @ApiResponse({ status: 200, type: ProductResponseDto, schema: { example: API_EXAMPLES.product } })
  update(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateProductSchema)) body: UpdateProductInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.update(id, body, user);
  }

  @Roles(Role.MANUFACTURER, Role.ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete a product (owning MANUFACTURER or ADMIN)' })
  @ApiResponse({
    status: 200,
    schema: { example: { deleted: true, id: API_EXAMPLES.product.id } },
  })
  softDelete(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.softDelete(id, user);
  }

  @Roles(Role.MANUFACTURER, Role.ADMIN)
  @Post(':id/image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_IMAGE_BYTES },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @ApiOperation({ summary: 'Upload product image (PNG, JPEG, or WebP, max 5 MB)' })
  @ApiResponse({
    status: 201,
    type: ProductResponseDto,
    schema: { example: API_EXAMPLES.productWithUpload },
  })
  uploadImage(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.uploadImage(id, file, user);
  }
}
