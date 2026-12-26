import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  BACKUP_DIR: z.string().min(1).optional(),
  UPLOADS_DIR: z.string().min(1).optional(),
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
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const isStrictEnv = parsed.data.NODE_ENV === 'production' || parsed.data.APP_ENV === 'staging' || parsed.data.APP_ENV === 'production';

if (isStrictEnv) {
  if (!parsed.data.DATABASE_URL) {
    console.error(`DATABASE_URL is required in ${parsed.data.APP_ENV} (${parsed.data.NODE_ENV}) mode.`);
    process.exit(1);
  }
  if (
    !parsed.data.JWT_ACCESS_SECRET ||
    !parsed.data.JWT_REFRESH_SECRET ||
    parsed.data.JWT_ACCESS_SECRET.includes('replace_with') ||
    parsed.data.JWT_REFRESH_SECRET.includes('replace_with') ||
    parsed.data.JWT_ACCESS_SECRET === parsed.data.JWT_REFRESH_SECRET
  ) {
    console.error('Strong, distinct JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required.');
    process.exit(1);
  }
  if (
    !parsed.data.DEV_JWT_ACCESS_SECRET ||
    !parsed.data.DEV_JWT_REFRESH_SECRET ||
    parsed.data.DEV_JWT_ACCESS_SECRET.includes('replace_with') ||
    parsed.data.DEV_JWT_REFRESH_SECRET.includes('replace_with') ||
    parsed.data.DEV_JWT_ACCESS_SECRET === parsed.data.DEV_JWT_REFRESH_SECRET ||
    parsed.data.DEV_JWT_ACCESS_SECRET === parsed.data.JWT_ACCESS_SECRET ||
    parsed.data.DEV_JWT_REFRESH_SECRET === parsed.data.JWT_REFRESH_SECRET
  ) {
    console.error('Distinct, strong DEV_JWT_ACCESS_SECRET and DEV_JWT_REFRESH_SECRET are required.');
    process.exit(1);
  }
}

if (parsed.data.APP_ENV === 'staging') {
  if (parsed.data.CORS_ORIGIN.includes('*')) {
    console.error('Wildcard CORS_ORIGIN (*) is forbidden in staging.');
    process.exit(1);
  }
  if (
    parsed.data.PRODUCTION_ORIGIN_GUARD &&
    parsed.data.CORS_ORIGIN.includes(parsed.data.PRODUCTION_ORIGIN_GUARD)
  ) {
    console.error('Staging CORS_ORIGIN matches PRODUCTION_ORIGIN_GUARD. Refusing to start.');
    process.exit(1);
  }
}

export const env = parsed.data;
