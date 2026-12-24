import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { JsonLoggerService } from './common/logger/json-logger.service';
import { AppConfigService } from './config/app-config.service';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Supply Chain Tracking System API')
    .setDescription(
      'REST API v1 for Team E Blockchain-Based Supply Chain Tracking System (SRS v1.0 XMEGA). ' +
        'Uses HTTP-only SameSite=Lax cookies (`at`, `rt`) and double-submit CSRF (`csrf` cookie + `X-CSRF-Token` header).',
    )
    .setVersion('1.0.0')
    .setOpenAPIVersion('3.1.0')
    .addCookieAuth('at', {
      type: 'apiKey',
      in: 'cookie',
      name: 'at',
      description: '15-minute JWT access cookie (HTTP-only, SameSite=Lax)',
    })
    .addCookieAuth('rt', {
      type: 'apiKey',
      in: 'cookie',
      name: 'rt',
      description: '7-day rotating refresh cookie scoped to /api/v1/auth (HTTP-only, SameSite=Lax)',
    })
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-CSRF-Token',
        description: 'Double-submit CSRF header matching the `csrf` cookie on non-public writes',
      },
      'csrf',
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'Idempotency-Key',
        description: 'Optional 24-hour idempotency replay key for mutating endpoints',
      },
      'idempotency',
    )
    .build();

  return SwaggerModule.createDocument(app, swaggerConfig);
}

export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  const allowedOrigins = config.corsOrigins;
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'X-Idempotent-Replay', 'X-QR-Payload'],
  });

  const document = buildOpenApiDocument(app);
  SwaggerModule.setup('api/v1/docs', app, document);
}

async function bootstrap(): Promise<void> {
  const logger = new JsonLoggerService();
  const app = await NestFactory.create(AppModule);
  app.useLogger(logger);
  configureApp(app);

  const config = app.get(AppConfigService);
  await app.listen(config.port);
  logger.log(
    `Supply Chain API listening on port ${config.port} (mode=${config.chainMode}, workflow=${config.workflowMode})`,
    'Bootstrap',
  );
}

if (require.main === module) {
  void bootstrap();
}
