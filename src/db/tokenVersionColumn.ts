import type { Pool, PoolClient } from 'pg';

export interface Queryable {
  query: PoolClient['query'];
}

let ensurePromise: Promise<void> | null = null;

function isMissingTokenVersionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = String((err as { message?: unknown }).message || '');
  return code === '42703' && message.includes('token_version');
}

/**
 * Self-heals databases where migration 1000000000001_add_token_version_to_master_accounts
 * has not been applied yet. Concurrent callers share one in-flight ALTER.
 */
export async function ensureMasterTokenVersionColumns(db: Queryable | Pool): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      try {
        await db.query(`
          DO $$
          BEGIN
            IF to_regclass('public.master_admin_users') IS NOT NULL THEN
              ALTER TABLE master_admin_users
                ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
            END IF;
            IF to_regclass('public.user_accounts') IS NOT NULL THEN
              ALTER TABLE user_accounts
                ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
            END IF;
            IF to_regclass('public.admin_users') IS NOT NULL THEN
              ALTER TABLE admin_users
                ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
            END IF;
          END $$;
        `);
      } finally {
        // Deduplicate only while in flight: a later 42703 (e.g. a fallback
        // table restored without the column) must run the repair again,
        // not reuse a finished result. The DDL is idempotent.
        ensurePromise = null;
      }
    })();
  }
  await ensurePromise;
}

/**
 * Runs a DB operation that references `token_version` and transparently adds
 * the column if Postgres reports 42703 (`column "token_version" does not exist`).
 */
export async function withTokenVersionColumn<T>(
  db: Queryable | Pool,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (!isMissingTokenVersionError(err)) {
      throw err;
    }
    await ensureMasterTokenVersionColumns(db);
    return await operation();
  }
}

