import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';

import { env } from '../config/env.js';
import { apiRouter } from '../routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { httpLogger } from './middleware/httpLogger.js';
import { apiRateLimiter } from './middleware/rateLimit.js';

export function buildApp(): Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      hsts: false,
    }),
  );

  app.use(
    cors({
      origin: env.CORS_ORIGIN_LIST.length > 0 ? env.CORS_ORIGIN_LIST : true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      maxAge: 86_400,
    }),
  );

  app.use(httpLogger);

  app.use((req, res, next) => {
    const start = Date.now();
    /* Path only: query strings can carry tokens and patient data. Read it now,
       because Express strips the mount prefix from req.path inside routers. */
    const { path: requestPath } = req;
    res.on('finish', () => {
      const ms = Date.now() - start;
      console.log(`[${req.method}] ${requestPath} - ${res.statusCode} [${ms}ms]`);
    });
    next();
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: false, limit: '10mb' }));

  app.use('/api', apiRateLimiter);
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

