import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

loadDotenv({ path: path.resolve(process.cwd(), '.env') });
loadDotenv({ path: path.resolve(__dirname, '../../.env') });

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .transform(value => {
    const s = String(value).replace(/['"]/g, '').trim().toLowerCase();
    return s === 'true' || s === '1';
  });

const cleanString = (def: string) =>
  z
    .string()
    .default(def)
    .transform(s => s.replace(/^["']|["']$/g, '').trim());

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  PORT: z.coerce.number().int().positive().max(65_535).default(5001),

  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .startsWith('postgres', 'must be a postgresql:// connection string'),

  DB_SSL: booleanFromEnv.default(false),
  DB_SSL_REJECT_UNAUTHORIZED: booleanFromEnv.default(true),
  DB_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174,http://localhost:3000'),
  TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  SKIP_RATE_LIMIT: booleanFromEnv.default(false),

  SYSTEM_EMAIL: cleanString('system@example.com'),
  SYSTEM_APP_PASSWORD: cleanString('change_me'),
  SYSTEM_HOST: cleanString('smtp.example.com'),
  SYSTEM_PORT: z.coerce.number().int().positive().default(465),
  SYSTEM_SECURE: booleanFromEnv.default(true),
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  DATABASE_URL_ACTIVE: parsed.DATABASE_URL,
  IS_PRODUCTION: parsed.NODE_ENV === 'production',
  IS_DEVELOPMENT: parsed.NODE_ENV === 'development',
  IS_TEST: parsed.NODE_ENV === 'test',
  CORS_ORIGIN_LIST: parsed.CORS_ORIGINS
    ? parsed.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
    : [],
};
