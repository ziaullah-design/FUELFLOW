import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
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

if (parsed.data.NODE_ENV === 'production') {
  if (!parsed.data.DATABASE_URL) {
    console.error('DATABASE_URL is required in production.');
    process.exit(1);
  }
  if (
    !parsed.data.JWT_ACCESS_SECRET ||
    !parsed.data.JWT_REFRESH_SECRET ||
    parsed.data.JWT_ACCESS_SECRET.includes('replace_with') ||
    parsed.data.JWT_REFRESH_SECRET.includes('replace_with')
  ) {
    console.error('Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required in production.');
    process.exit(1);
  }
  if (
    !parsed.data.DEV_JWT_ACCESS_SECRET ||
    !parsed.data.DEV_JWT_REFRESH_SECRET ||
    parsed.data.DEV_JWT_ACCESS_SECRET.includes('replace_with') ||
    parsed.data.DEV_JWT_REFRESH_SECRET.includes('replace_with') ||
    parsed.data.DEV_JWT_ACCESS_SECRET === parsed.data.JWT_ACCESS_SECRET ||
    parsed.data.DEV_JWT_REFRESH_SECRET === parsed.data.JWT_REFRESH_SECRET
  ) {
    console.error('Distinct, strong DEV_JWT_ACCESS_SECRET and DEV_JWT_REFRESH_SECRET are required in production.');
    process.exit(1);
  }
}

export const env = parsed.data;
