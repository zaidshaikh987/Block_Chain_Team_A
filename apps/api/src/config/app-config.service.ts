import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from './env.schema';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  get nodeEnv(): EnvConfig['NODE_ENV'] {
    return this.config.get('NODE_ENV', { infer: true });
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get isTest(): boolean {
    return this.nodeEnv === 'test';
  }

  get port(): number {
    return this.config.get('PORT', { infer: true });
  }

  get databaseUrl(): string {
    return this.config.get('DATABASE_URL', { infer: true });
  }

  get jwtAccessSecret(): string {
    return this.config.get('JWT_ACCESS_SECRET', { infer: true });
  }

  get jwtRefreshSecret(): string {
    return this.config.get('JWT_REFRESH_SECRET', { infer: true });
  }

  get jwtAccessTtl(): number {
    return this.config.get('JWT_ACCESS_TTL', { infer: true });
  }

  get jwtRefreshTtl(): number {
    return this.config.get('JWT_REFRESH_TTL', { infer: true });
  }

  get cookieDomain(): string {
    return this.config.get('COOKIE_DOMAIN', { infer: true });
  }

  get corsOrigins(): string[] {
    return this.config
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }

  get qrHmacSecret(): string {
    return this.config.get('QR_HMAC_SECRET', { infer: true });
  }

  get qrTokenBytes(): number {
    return this.config.get('QR_TOKEN_BYTES', { infer: true });
  }

  get qrDefaultTtlDays(): number {
    return this.config.get('QR_DEFAULT_TTL_DAYS', { infer: true });
  }

  get workflowMode(): EnvConfig['WORKFLOW_MODE'] {
    return this.config.get('WORKFLOW_MODE', { infer: true });
  }

  get transferTtlHours(): number {
    return this.config.get('TRANSFER_TTL_HOURS', { infer: true });
  }

  get chainMode(): EnvConfig['CHAIN_MODE'] {
    return this.config.get('CHAIN_MODE', { infer: true });
  }

  get localRpcUrl(): string {
    return this.config.get('LOCAL_RPC_URL', { infer: true });
  }

  get localChainId(): number {
    return this.config.get('LOCAL_CHAIN_ID', { infer: true });
  }

  get amoyRpcUrl(): string {
    return this.config.get('AMOY_RPC_URL', { infer: true });
  }

  get amoyChainId(): number {
    return this.config.get('AMOY_CHAIN_ID', { infer: true });
  }

  get deployerPrivateKey(): string {
    return this.config.get('DEPLOYER_PRIVATE_KEY', { infer: true });
  }

  get ledgerContractAddress(): string {
    return this.config.get('LEDGER_CONTRACT_ADDRESS', { infer: true });
  }

  get anchorIntervalMs(): number {
    return this.config.get('ANCHOR_INTERVAL_MS', { infer: true });
  }

  get anchorMinEvents(): number {
    return this.config.get('ANCHOR_MIN_EVENTS', { infer: true });
  }

  get anchorEnabled(): boolean {
    return this.config.get('ANCHOR_ENABLED', { infer: true });
  }

  get s3Endpoint(): string {
    return this.config.get('S3_ENDPOINT', { infer: true });
  }

  get s3Bucket(): string {
    return this.config.get('S3_BUCKET', { infer: true });
  }

  get s3AccessKey(): string {
    return this.config.get('S3_ACCESS_KEY', { infer: true });
  }

  get s3SecretKey(): string {
    return this.config.get('S3_SECRET_KEY', { infer: true });
  }

  get s3Region(): string {
    return this.config.get('S3_REGION', { infer: true });
  }

  get s3ForcePathStyle(): boolean {
    return this.config.get('S3_FORCE_PATH_STYLE', { infer: true });
  }

  get smtpHost(): string {
    return this.config.get('SMTP_HOST', { infer: true });
  }

  get smtpPort(): number {
    return this.config.get('SMTP_PORT', { infer: true });
  }

  get smtpUser(): string {
    return this.config.get('SMTP_USER', { infer: true });
  }

  get smtpPass(): string {
    return this.config.get('SMTP_PASS', { infer: true });
  }

  get smtpFrom(): string {
    return this.config.get('SMTP_FROM', { infer: true });
  }

  get publicBaseUrl(): string {
    return this.config.get('PUBLIC_BASE_URL', { infer: true }).replace(/\/+$/, '');
  }

  get publicDemoSamplesEnabled(): boolean {
    return this.config.get('PUBLIC_DEMO_SAMPLES_ENABLED', { infer: true });
  }

  get openApiGen(): boolean {
    return this.config.get('OPENAPI_GEN', { infer: true });
  }
}
