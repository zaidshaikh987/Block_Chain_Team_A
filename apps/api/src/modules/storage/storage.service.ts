import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AppError } from '../../common/errors/app-error';
import { AppConfigService } from '../../config/app-config.service';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const PRESIGNED_URL_TTL_SECONDS = 900;

export interface DetectedImageType {
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
}

export function detectImageMime(buffer: Buffer): DetectedImageType | null {
  if (buffer.length < 12) {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private bucketReady = false;

  constructor(private readonly config: AppConfigService) {
    this.client = new S3Client({
      endpoint: config.s3Endpoint,
      region: config.s3Region,
      forcePathStyle: config.s3ForcePathStyle,
      credentials: {
        accessKeyId: config.s3AccessKey,
        secretAccessKey: config.s3SecretKey,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    if (this.config.openApiGen || this.config.isTest || this.config.isProduction) {
      return;
    }
    try {
      await this.ensureBucket();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Object storage bucket check skipped (unreachable in dev): ${msg}`);
    }
  }

  async ensureBucket(): Promise<void> {
    if (this.bucketReady) {
      return;
    }
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.config.s3Bucket }));
      this.bucketReady = true;
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.config.s3Bucket }));
      this.bucketReady = true;
      this.logger.log(`Created S3 bucket "${this.config.s3Bucket}"`);
    }
  }

  async uploadProductImage(
    productId: string,
    buffer: Buffer,
  ): Promise<{ key: string; contentType: string; size: number }> {
    if (buffer.length === 0) {
      throw AppError.validationFailed([{ path: 'file', message: 'Image file is empty' }]);
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw AppError.validationFailed([
        { path: 'file', message: 'Image exceeds maximum size of 5 MB' },
      ]);
    }
    const detected = detectImageMime(buffer);
    if (!detected) {
      throw AppError.validationFailed([
        {
          path: 'file',
          message: 'Unsupported image format; magic bytes must match PNG, JPEG, or WebP',
        },
      ]);
    }

    if (!this.config.isProduction) {
      await this.ensureBucket();
    }

    const key = `products/${productId}/${randomUUID()}.${detected.ext}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.s3Bucket,
        Key: key,
        Body: buffer,
        ContentType: detected.mime,
        ContentLength: buffer.length,
      }),
    );

    return {
      key,
      contentType: detected.mime,
      size: buffer.length,
    };
  }

  async getPresignedUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.config.s3Bucket,
      Key: key,
    });
    return getSignedUrl(this.client, command, { expiresIn: PRESIGNED_URL_TTL_SECONDS });
  }
}
