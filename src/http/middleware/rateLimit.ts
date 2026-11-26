import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { TooManyRequestsError } from '../errors.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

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
  skip: () => env.IS_DEVELOPMENT || env.IS_TEST || env.SKIP_RATE_LIMIT,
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

