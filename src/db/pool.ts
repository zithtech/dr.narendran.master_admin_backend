import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.DATABASE_URL_ACTIVE,
  ssl: env.DB_SSL
    ? { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED }
    : false,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err: Error) => {
  console.error('[Master DB Pool Error]:', err);
});

export async function checkDatabaseConnection(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
  } finally {
    client.release();
  }
}

export function getPoolStats() {
  return {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  };
}

export async function verifyDatabaseConnection(): Promise<void> {
  try {
    await checkDatabaseConnection();
    console.log('[Master Backend] Database connected successfully.');
  } catch (err) {
    console.warn('[Master Backend] Database connection warning:', err);
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
