import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { TooManyRequestsError } from '../errors.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

/**
 * The auth limiters stay on in development: NODE_ENV defaults to
 * "development", so a server started without it would otherwise run with no
 * login limit at all. Opt out explicitly with SKIP_RATE_LIMIT=true.
 */
const authLimiterSkip = () => env.IS_TEST || env.SKIP_RATE_LIMIT;

export const apiRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: env.RATE_LIMIT_MAX,
  skip: () => env.IS_DEVELOPMENT || env.IS_TEST || env.SKIP_RATE_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new TooManyRequestsError());
  },
});

export const loginRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 20,
  skipSuccessfulRequests: true,
  skip: authLimiterSkip,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(
      new TooManyRequestsError(
        'Too many login attempts. Please wait a few minutes and try again.',
      ),
    );
  },
});

/**
 * Forgot-password, reset-token checks and password resets.
 *
 * Counts EVERY request, not only failures: forgot-password always answers 200
 * (so it cannot reveal which accounts exist), which `skipSuccessfulRequests`
 * would never count, leaving mail flooding unlimited. One shared counter per
 * IP across the whole reset flow; a real reset uses about three requests.
 */
export const passwordResetRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  skip: authLimiterSkip,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(
      new TooManyRequestsError(
        'Too many password reset requests. Please wait a few minutes and try again.',
      ),
    );
  },
});
