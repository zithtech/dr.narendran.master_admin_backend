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

const baseSchema = z.object({
  /* No default: 'development' switches off rate limiting and accepts a fixed
     OTP code, so a server that forgot to set this must not start. */
  NODE_ENV: z.enum(['development', 'test', 'production'], {
    error: 'must be set to development, test or production',
  }),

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
  /* Our servers sit behind one proxy (Traefik). With 0, every user would share
     the proxy's IP address and one rate limit. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  SKIP_RATE_LIMIT: booleanFromEnv.default(false),

  SYSTEM_EMAIL: cleanString('system@example.com'),
  SYSTEM_APP_PASSWORD: cleanString(''),
  SYSTEM_HOST: cleanString('smtp.example.com'),
  SYSTEM_PORT: z.coerce.number().int().positive().default(465),
  SYSTEM_SECURE: booleanFromEnv.default(true),
});

/** Values published in this repository, so never safe on a real server. */
const PLACEHOLDER = /change_me|replace-me|example\.com/i;

/** Must be set to a real value when NODE_ENV=production. */
const REQUIRED_IN_PRODUCTION = [
  'JWT_SECRET',
  'SYSTEM_EMAIL',
  'SYSTEM_APP_PASSWORD',
  'SYSTEM_HOST',
] as const;

/** Reports every setting that is fine on a laptop but not on a real server. */
function checkProduction(
  values: z.infer<typeof baseSchema>,
  ctx: z.core.$RefinementCtx<z.infer<typeof baseSchema>>,
): void {
  if (values.NODE_ENV !== 'production') return;
  const report = (key: string, message: string) => {
    ctx.addIssue({ code: 'custom', path: [key], message });
  };

  for (const key of REQUIRED_IN_PRODUCTION) {
    const value = values[key].trim();
    if (value === '') report(key, 'is required in production');
    else if (PLACEHOLDER.test(value)) report(key, 'still has the example value');
  }
  if (values.TRUST_PROXY_HOPS < 1) {
    report('TRUST_PROXY_HOPS', 'must be at least 1 in production (the number of proxies in front of the app)');
  }
  if (!values.APP_URL) {
    report('APP_URL', 'is required in production (used to build reset and welcome email links)');
  }
}

const envSchema = baseSchema.superRefine(checkProduction);

const parsed = envSchema.parse(process.env);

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
