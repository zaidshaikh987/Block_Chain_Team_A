import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';

async function generateOpenApi(): Promise<void> {
  process.env['OPENAPI_GEN'] = 'true';
  process.env['ANCHOR_ENABLED'] = 'false';
  process.env['NODE_ENV'] = process.env['NODE_ENV'] || 'development';
  process.env['DATABASE_URL'] =
    process.env['DATABASE_URL'] || 'postgresql://app:app@localhost:5432/supplychain?schema=public';
  process.env['JWT_ACCESS_SECRET'] =
    process.env['JWT_ACCESS_SECRET'] || 'openapi-gen-access-secret-placeholder-12345';
  process.env['JWT_REFRESH_SECRET'] =
    process.env['JWT_REFRESH_SECRET'] || 'openapi-gen-refresh-secret-placeholder-67890';
  process.env['QR_HMAC_SECRET'] =
    process.env['QR_HMAC_SECRET'] || 'openapi-gen-qr-hmac-secret-placeholder-12345';
  process.env['CHAIN_MODE'] = process.env['CHAIN_MODE'] || 'mock';

  const [{ NestFactory }, { AppModule }, { JsonLoggerService }, { buildOpenApiDocument, configureApp }] =
    await Promise.all([
      import('@nestjs/core'),
      import('./app.module'),
      import('./common/logger/json-logger.service'),
      import('./main'),
    ]);

  const app = await NestFactory.create(AppModule);
  app.useLogger(new JsonLoggerService());
  configureApp(app);

  const document = buildOpenApiDocument(app);
  const outPath = resolve(__dirname, '..', 'openapi.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  await app.close();
}

void generateOpenApi();
