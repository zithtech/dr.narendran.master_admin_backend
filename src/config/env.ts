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

/** An absolute http(s) URL with no trailing slash, e.g. https://admin.example.com */
const appUrl = z
  .string()
  .transform(s => s.replace(/^["']|["']$/g, '').trim().replace(/\/+$/, ''))
  .pipe(
    z
      .string()
      .url('must be an absolute URL such as https://admin.example.com')
      .refine(s => /^https?:\/\//i.test(s), 'must start with http:// or https://'),
  );

const DEV_APP_URL = 'http://localhost:5173';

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

  /**
   * Public URL of the hospital admin app (dr.narendran.admin). Links in emails,
   * such as password reset links, are built only from this, never from the
   * request's Origin or Referer, which the caller controls. Required in production.
   */
  APP_URL: appUrl.optional(),
  /** Public URL of the master dashboard (dr.master.admin). Defaults to APP_URL. */
  MASTER_APP_URL: appUrl.optional(),
  /**
   * Login portal linked from tenant welcome emails ("Log in to the Admin
   * Portal at ..."). Defaults to APP_URL; set it when hospitals sign in elsewhere.
   */
  PORTAL_URL: appUrl.optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  SKIP_RATE_LIMIT: booleanFromEnv.default(false),

  SYSTEM_EMAIL: cleanString('system@example.com'),
  SYSTEM_APP_PASSWORD: cleanString('change_me'),
  SYSTEM_HOST: cleanString('smtp.example.com'),
  SYSTEM_PORT: z.coerce.number().int().positive().default(465),
  SYSTEM_SECURE: booleanFromEnv.default(true),
});

const parsed = envSchema
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === 'production' && !v.APP_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['APP_URL'],
        message: 'APP_URL is required in production (used to build reset and welcome email links)',
      });
    }
  })
  .parse(process.env);

const appUrlValue = parsed.APP_URL ?? DEV_APP_URL;

export const env = {
  ...parsed,
  APP_URL: appUrlValue,
  MASTER_APP_URL: parsed.MASTER_APP_URL ?? appUrlValue,
  PORTAL_URL: parsed.PORTAL_URL ?? appUrlValue,
  DATABASE_URL_ACTIVE: parsed.DATABASE_URL,
  IS_PRODUCTION: parsed.NODE_ENV === 'production',
  IS_DEVELOPMENT: parsed.NODE_ENV === 'development',
  IS_TEST: parsed.NODE_ENV === 'test',
  CORS_ORIGIN_LIST: parsed.CORS_ORIGINS
    ? parsed.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
    : [],
};
