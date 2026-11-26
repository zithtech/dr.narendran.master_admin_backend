import { Router } from 'express';
import { checkDatabaseConnection, getPoolStats } from '../../db/pool.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await checkDatabaseConnection();
    res.status(200).json({
      service: 'master-backend',
      status: 'ok',
      db: 'up',
      pool: getPoolStats(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  } catch (error) {
    console.error('Master healthcheck failed:', error);
    res.status(503).json({
      service: 'master-backend',
      status: 'degraded',
      db: 'down',
      uptimeSeconds: Math.round(process.uptime()),
    });
  }
});

healthRouter.get('/live', (_req, res) => {
  res.status(200).json({
    service: 'master-backend',
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

