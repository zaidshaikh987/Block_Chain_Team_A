import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.schema';

const baseEnv: Record<string, string> = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/supplychain?schema=public',
  JWT_ACCESS_SECRET: 'access-secret-1234567890-abcdef',
  JWT_REFRESH_SECRET: 'refresh-secret-0987654321-fedcba',
  QR_HMAC_SECRET: 'qr-hmac-secret-1234567890-abcdef',
  CHAIN_MODE: 'mock',
};

describe('parseEnv', () => {
  it('parses valid development environment with defaults', () => {
    const env = parseEnv(baseEnv);
    expect(env.PORT).toBe(4000);
    expect(env.WORKFLOW_MODE).toBe('linear');
    expect(env.CHAIN_MODE).toBe('mock');
    expect(env.TRANSFER_TTL_HOURS).toBe(72);
    expect(env.ANCHOR_ENABLED).toBe(true);
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
  });

  it('refuses identical JWT access and refresh secrets', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        JWT_REFRESH_SECRET: baseEnv.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/JWT_REFRESH_SECRET must differ/);
  });

  it('enforces 32-char secrets in production', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'short-secret-12345',
        JWT_REFRESH_SECRET: 'other-secret-12345',
        QR_HMAC_SECRET: 'qr-short-secret-123',
      }),
    ).toThrow(/at least 32 characters in production/);
  });

  it('requires deployer key and contract address for amoy mode', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        CHAIN_MODE: 'amoy',
      }),
    ).toThrow(/DEPLOYER_PRIVATE_KEY/);
  });

  it('allows amoy mode during OPENAPI_GEN without secrets', () => {
    const env = parseEnv({
      ...baseEnv,
      CHAIN_MODE: 'amoy',
      OPENAPI_GEN: 'true',
    });
    expect(env.CHAIN_MODE).toBe('amoy');
    expect(env.OPENAPI_GEN).toBe(true);
  });
});
