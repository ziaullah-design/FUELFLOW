import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).optional(),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  BACKUP_DIR: z.string().min(1).optional(),
  UPLOADS_DIR: z.string().min(1).optional(),
  BACKUP_STORAGE_PROVIDER: z.enum(['LOCAL', 'S3', 'R2']).default('LOCAL'),
  BACKUP_S3_ENDPOINT: z.string().url().optional(),
  BACKUP_S3_BUCKET: z.string().min(1).optional(),
  BACKUP_S3_REGION: z.string().min(1).default('auto'),
  BACKUP_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  BACKUP_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  BACKUP_S3_PREFIX: z.string().min(1).default('fuelflow-backups'),
  BACKUP_ENCRYPTION_KEY: z.string().min(32).optional(),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  BACKUP_RETENTION_COUNT: z.coerce.number().int().positive().default(15),
  AUTO_BACKUP_ENABLED: z.enum(['true', 'false']).default('false'),
  AUTO_BACKUP_INTERVAL_HOURS: z.coerce.number().int().positive().default(24),
  RESTORE_TEST_DATABASE_URL: z.string().min(1).optional(),
  PRODUCTION_ORIGIN_GUARD: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  DEV_JWT_ACCESS_SECRET: z.string().min(32).optional(),
  DEV_JWT_REFRESH_SECRET: z.string().min(32).optional(),
  GITHUB_DEPLOY_TOKEN: z.string().min(1).optional(),
  GITHUB_REPO: z.string().min(1).optional(),
  GITHUB_DEPLOY_WORKFLOW: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  SMTP_FROM: z.string().min(1).default('billing@fuelflow.pk'),
  APP_PUBLIC_URL: z.string().url().optional(),
  AUTO_BILLING_ENABLED: z.enum(['true', 'false']).default('true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const effectiveAppEnv: 'development' | 'test' | 'staging' | 'production' =
  parsed.data.APP_ENV ??
  (parsed.data.NODE_ENV === 'production'
    ? 'production'
    : parsed.data.NODE_ENV === 'test'
      ? 'test'
      : 'development');

const isStrictEnv =
  parsed.data.NODE_ENV === 'production' ||
  effectiveAppEnv === 'staging' ||
  effectiveAppEnv === 'production';

if (isStrictEnv) {
  if (!parsed.data.DATABASE_URL) {
    console.error(`DATABASE_URL is required in ${effectiveAppEnv} (${parsed.data.NODE_ENV}) mode.`);
    process.exit(1);
  }

  const secrets = [
    parsed.data.JWT_ACCESS_SECRET,
    parsed.data.JWT_REFRESH_SECRET,
    parsed.data.DEV_JWT_ACCESS_SECRET,
    parsed.data.DEV_JWT_REFRESH_SECRET,
  ];

  if (secrets.some((s) => !s || s.toLowerCase().includes('replace_with'))) {
    console.error(
      'Strong, non-placeholder JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, DEV_JWT_ACCESS_SECRET, and DEV_JWT_REFRESH_SECRET are required.'
    );
    process.exit(1);
  }

  if (new Set(secrets).size !== 4) {
    console.error(
      'All four JWT secrets (JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, DEV_JWT_ACCESS_SECRET, DEV_JWT_REFRESH_SECRET) must be unique from one another.'
    );
    process.exit(1);
  }

  if (parsed.data.BACKUP_STORAGE_PROVIDER !== 'LOCAL') {
    if (
      !parsed.data.BACKUP_S3_BUCKET ||
      !parsed.data.BACKUP_S3_ACCESS_KEY_ID ||
      !parsed.data.BACKUP_S3_SECRET_ACCESS_KEY
    ) {
      console.error(
        'BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY_ID, and BACKUP_S3_SECRET_ACCESS_KEY are required when BACKUP_STORAGE_PROVIDER is S3 or R2.'
      );
      process.exit(1);
    }
    if (parsed.data.BACKUP_STORAGE_PROVIDER === 'R2' && !parsed.data.BACKUP_S3_ENDPOINT) {
      console.error('BACKUP_S3_ENDPOINT is required when BACKUP_STORAGE_PROVIDER=R2.');
      process.exit(1);
    }
  }
  if (parsed.data.CORS_ORIGIN.includes('*')) {
    console.error(`Wildcard CORS_ORIGIN (*) is forbidden in ${effectiveAppEnv}.`);
    process.exit(1);
  }
}

if (effectiveAppEnv === 'staging') {
  if (
    parsed.data.PRODUCTION_ORIGIN_GUARD &&
    parsed.data.CORS_ORIGIN.includes(parsed.data.PRODUCTION_ORIGIN_GUARD)
  ) {
    console.error('Staging CORS_ORIGIN matches PRODUCTION_ORIGIN_GUARD. Refusing to start.');
    process.exit(1);
  }
}

export const env = {
  ...parsed.data,
  APP_ENV: effectiveAppEnv,
};
