/**
 * One-off migration: replace plaintext values in password_hash columns with
 * argon2 hashes.
 *
 * Logins used to fall back to `password_hash === password` when argon2 could
 * not read the stored value, so plaintext rows could sign in. That fallback is
 * gone (argon2 only), so such rows can no longer log in until they are hashed
 * here. Hashing the stored plaintext keeps each user's current password.
 *
 * Usage (from this folder):
 *   npx tsx scripts/migrate-plaintext-passwords.ts            # report only, changes nothing
 *   npx tsx scripts/migrate-plaintext-passwords.ts --tenants  # also every tenant database
 *   npx tsx scripts/migrate-plaintext-passwords.ts --tenants --apply
 *
 * It never prints a password or hash: only table names, row ids and counts.
 * A value that starts with "$" but is not argon2 (e.g. a bcrypt hash) is not
 * plaintext: it is reported as "unreadable" and left alone; reset those
 * accounts instead.
 */
import { hash } from 'argon2';
import type pg from 'pg';

import { pool } from '../src/db/pool.js';
import { closeAllTenantPools, getTenantPool } from '../src/db/tenant-pool.js';

/** Tables whose password_hash the master and tenant logins verify. */
const TABLES = ['master_admin_users', 'admin_users', 'user_accounts', 'tenant_admin_master_login'] as const;

const apply = process.argv.includes('--apply');
const includeTenants = process.argv.includes('--tenants');

interface Totals {
  plaintext: number;
  migrated: number;
  unreadable: number;
}

async function tableExists(db: pg.Pool, table: string): Promise<boolean> {
  const { rows } = await db.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1 AND column_name = 'password_hash'`,
    [table],
  );
  return rows.length > 0;
}

async function migrateDatabase(label: string, db: pg.Pool, totals: Totals): Promise<void> {
  for (const table of TABLES) {
    if (!(await tableExists(db, table))) continue;

    // The table name comes from the fixed list above, never from input.
    const { rows } = await db.query<{ id: string; password_hash: string }>(
      `SELECT id::text AS id, password_hash FROM ${table}
        WHERE password_hash IS NOT NULL AND password_hash <> ''
          AND password_hash NOT LIKE '$argon2%'`,
    );
    const plaintext = rows.filter((r) => !r.password_hash.startsWith('$'));
    const unreadable = rows.filter((r) => r.password_hash.startsWith('$'));
    totals.plaintext += plaintext.length;
    totals.unreadable += unreadable.length;

    if (unreadable.length > 0) {
      console.warn(
        `  ${label}.${table}: ${unreadable.length} non-argon2 hash(es), left as is; reset these accounts: ids ${unreadable.map((r) => r.id).join(', ')}`,
      );
    }
    if (plaintext.length === 0) continue;
    console.log(
      `  ${label}.${table}: ${plaintext.length} plaintext row(s): ids ${plaintext.map((r) => r.id).join(', ')}`,
    );
    if (!apply) continue;

    for (const row of plaintext) {
      const hashed = await hash(row.password_hash);
      // Only if the row still holds the same value (a concurrent change wins).
      const res = await db.query(
        `UPDATE ${table} SET password_hash = $1 WHERE id::text = $2 AND password_hash = $3`,
        [hashed, row.id, row.password_hash],
      );
      totals.migrated += res.rowCount ?? 0;
    }
  }
}

async function main(): Promise<void> {
  const totals: Totals = { plaintext: 0, migrated: 0, unreadable: 0 };
  console.log(apply ? 'Mode: APPLY (rows will be updated)' : 'Mode: report only (pass --apply to update)');

  const { rows: dbRow } = await pool.query<{ db: string }>('SELECT current_database() AS db');
  const masterDb = dbRow[0]?.db ?? 'master';
  console.log(`Master database ${masterDb}:`);
  await migrateDatabase(masterDb, pool, totals);

  if (includeTenants) {
    const { rows: tenants } = await pool.query<{ database_name: string }>(
      `SELECT DISTINCT database_name FROM tenants WHERE database_name IS NOT NULL AND database_name <> ''`,
    );
    for (const { database_name } of tenants) {
      if (database_name === masterDb) continue;
      console.log(`Tenant database ${database_name}:`);
      try {
        await migrateDatabase(database_name, getTenantPool(database_name), totals);
      } catch (err) {
        console.error(`  could not process ${database_name}: ${(err as Error).message}`);
        process.exitCode = 1;
      }
    }
  }

  console.log(
    `\nPlaintext rows: ${totals.plaintext}. Migrated: ${totals.migrated}. Non-argon2 hashes left as is: ${totals.unreadable}.`,
  );
}

try {
  await main();
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await closeAllTenantPools().catch(() => {});
  await pool.end().catch(() => {});
}
