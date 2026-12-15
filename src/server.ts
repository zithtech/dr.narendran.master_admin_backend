import type { Server } from 'node:http';
import { env } from './config/env.js';
import { closePool, verifyDatabaseConnection } from './db/pool.js';
import { closeAllTenantPools } from './db/tenant-pool.js';
import { buildApp } from './http/app.js';
import { createShutdownHandler } from './http/shutdown.js';

const SHUTDOWN_GRACE_MS = 15_000;

const app = buildApp();

void (async () => {
  // Schema comes from migrations (npm run migrate:up), not from app startup.
  await verifyDatabaseConnection();
})();

const server: Server = app.listen(env.PORT, () => {
  console.log(`[Master Backend] API listening on http://localhost:${String(env.PORT)}/api`);
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

const shutdown = createShutdownHandler({
  closeServer: () =>
    new Promise<void>((resolve, reject) => {
      server.close(error => {
        if (error) reject(error);
        else resolve();
      });
    }),
  closePool: async () => {
    await closeAllTenantPools();
    await closePool();
  },
  log: {
    info: console.log,
    warn: console.warn,
    error: console.error,
  },
  exit: code => process.exit(code),
  graceMs: SHUTDOWN_GRACE_MS,
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

process.on('unhandledRejection', (reason: unknown) => {
  console.error('Unhandled promise rejection:', reason);
  void shutdown('unhandledRejection');
});

process.on('uncaughtException', (error: Error) => {
  console.error('Uncaught exception:', error);
  void shutdown('uncaughtException');
});

