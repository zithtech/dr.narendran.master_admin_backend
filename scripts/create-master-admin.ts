/**
 * One-time setup: creates the first Master Admin account.
 *
 * The server no longer creates any account on its own. Run this once, on a
 * database whose master_admin_users table is empty:
 *
 *   MASTER_ADMIN_EMAIL=owner@example.com \
 *   MASTER_ADMIN_PASSWORD='<strong password>' \
 *   MASTER_ADMIN_NAME='Master Admin' \
 *   npm run create:master-admin
 *
 * - MASTER_ADMIN_EMAIL and MASTER_ADMIN_PASSWORD are required; MASTER_ADMIN_NAME
 *   defaults to "Master Admin". Nothing is hardcoded and the password is never
 *   printed.
 * - The password must pass the same strength rule as password resets.
 * - It is hashed with argon2 (argon2id), like every other account.
 * - If any Master Admin already exists it does nothing and exits with code 1.
 *   The check and the insert run in one transaction holding a table lock, so
 *   two runs at the same time cannot both create an account.
 *
 * Remove MASTER_ADMIN_PASSWORD from the environment afterwards.
 */
import { hash } from 'argon2';

import { pool } from '../src/db/pool.js';
import { validatePasswordStrength } from '../src/modules/tenant/tenant.auth.service.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readInput(): { email: string; password: string; name: string } {
  const email = (process.env.MASTER_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.MASTER_ADMIN_PASSWORD ?? '';
  const name = (process.env.MASTER_ADMIN_NAME ?? '').trim() || 'Master Admin';

  const problems: string[] = [];
  if (!EMAIL_RE.test(email)) problems.push('MASTER_ADMIN_EMAIL must be set to a valid email address.');
  if (!password) {
    problems.push('MASTER_ADMIN_PASSWORD must be set.');
  } else {
    problems.push(...validatePasswordStrength(password).errors.map((e) => `MASTER_ADMIN_PASSWORD: ${e}`));
  }
  if (name.length > 255) problems.push('MASTER_ADMIN_NAME must be at most 255 characters.');

  if (problems.length > 0) {
    console.error('Cannot create the Master Admin:\n  - ' + problems.join('\n  - '));
    process.exit(1);
  }
  return { email, password, name };
}

async function main(): Promise<void> {
  const { email, password, name } = readInput();

  // The master tables come from migrations; stop with a clear message if they are missing.
  const { rows: tableRows } = await pool.query<{ exists: boolean }>(
    "SELECT to_regclass('public.master_admin_users') IS NOT NULL AS exists",
  );
  if (!tableRows[0]?.exists) {
    console.error('The master_admin_users table does not exist. Run `npm run migrate:up` first.');
    process.exit(1);
  }
  const passwordHash = await hash(password);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Blocks a concurrent run between the check and the insert.
    await client.query('LOCK TABLE master_admin_users IN SHARE ROW EXCLUSIVE MODE');
    const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM master_admin_users');
    if ((rows[0]?.n ?? 0) > 0) {
      await client.query('ROLLBACK');
      console.error(
        `Master Admin already initialised (${rows[0]!.n} account(s) exist). Nothing was changed. ` +
          'Add further admins from the master dashboard.',
      );
      process.exitCode = 1;
      return;
    }
    // Same role and status the master login and requireMasterAuth expect.
    const res = await client.query<{ id: string }>(
      `INSERT INTO master_admin_users (name, email, password_hash, role, status)
       VALUES ($1, $2, $3, 'Super Admin', 'ACTIVE')
       RETURNING id`,
      [name, email, passwordHash],
    );
    await client.query('COMMIT');
    console.log(`Master Admin created: ${email} (id ${res.rows[0]!.id}). Remove MASTER_ADMIN_PASSWORD from the environment.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

try {
  await main();
} catch (err) {
  console.error('Failed to create the Master Admin:', (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}
