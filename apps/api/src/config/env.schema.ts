import { z } from 'zod';

const booleanString = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),

    DATABASE_URL: z.string().url().startsWith('postgres'),

    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL: z.coerce.number().int().positive().default(604800),
    COOKIE_DOMAIN: z.string().optional().default(''),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),

    QR_HMAC_SECRET: z.string().min(16, 'QR_HMAC_SECRET must be at least 16 characters'),
    QR_TOKEN_BYTES: z.coerce.number().int().min(12).max(32).default(12),
    QR_DEFAULT_TTL_DAYS: z.coerce.number().int().positive().max(3650).default(365),

    WORKFLOW_MODE: z.enum(['linear', 'flexible']).default('linear'),
    TRANSFER_TTL_HOURS: z.coerce.number().int().positive().max(720).default(72),

    CHAIN_MODE: z.enum(['amoy', 'local', 'mock']).default('mock'),
    LOCAL_RPC_URL: z.string().url().default('http://127.0.0.1:8545'),
    LOCAL_CHAIN_ID: z.coerce.number().int().positive().default(31337),
    AMOY_RPC_URL: z.string().url().default('https://rpc-amoy.polygon.technology'),
    AMOY_CHAIN_ID: z.coerce.number().int().positive().default(80002),
    DEPLOYER_PRIVATE_KEY: z.string().optional().default(''),
    LEDGER_CONTRACT_ADDRESS: z.string().optional().default(''),
    ANCHOR_INTERVAL_MS: z.coerce.number().int().positive().default(60000),
    ANCHOR_MIN_EVENTS: z.coerce.number().int().positive().default(1),
    ANCHOR_ENABLED: booleanString.default(true),

    S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
    S3_BUCKET: z.string().min(3).max(63).default('supplychain'),
    S3_ACCESS_KEY: z.string().min(1).default('minio'),
    S3_SECRET_KEY: z.string().min(1).default('minio12345'),
    S3_REGION: z.string().min(1).default('us-east-1'),
    S3_FORCE_PATH_STYLE: booleanString.default(true),

    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().email().default('no-reply@supplychain.local'),

    PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),
    PUBLIC_DEMO_SAMPLES_ENABLED: booleanString.default(true),
    OPENAPI_GEN: booleanString.default(false),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'QR_HMAC_SECRET'] as const) {
        if (env[key].length < 32) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} must be at least 32 characters in production`,
          });
        }
      }
    }

    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET',
      });
    }

    if (!env.OPENAPI_GEN && env.CHAIN_MODE === 'amoy') {
      if (!env.DEPLOYER_PRIVATE_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DEPLOYER_PRIVATE_KEY'],
          message: 'DEPLOYER_PRIVATE_KEY is required when CHAIN_MODE=amoy',
        });
      }
      if (!/^0x[a-fA-F0-9]{40}$/.test(env.LEDGER_CONTRACT_ADDRESS)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['LEDGER_CONTRACT_ADDRESS'],
          message: 'Valid LEDGER_CONTRACT_ADDRESS is required when CHAIN_MODE=amoy',
        });
      }
    }

    if (!env.OPENAPI_GEN && env.CHAIN_MODE === 'local' && env.ANCHOR_ENABLED) {
      if (!/^0x[a-fA-F0-9]{40}$/.test(env.LEDGER_CONTRACT_ADDRESS)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['LEDGER_CONTRACT_ADDRESS'],
          message:
            'Valid LEDGER_CONTRACT_ADDRESS is required when CHAIN_MODE=local and ANCHOR_ENABLED=true',
        });
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

export function parseEnv(raw: Record<string, string | undefined>): EnvConfig {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}
