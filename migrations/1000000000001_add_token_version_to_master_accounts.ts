import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Adds persistent session-revocation versions (`token_version`) to master
 * authentication account tables so password changes and resets immediately
 * invalidate previously issued master JWTs.
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    ALTER TABLE master_admin_users
      ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;

    DO $$
    BEGIN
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
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    DO $$
    BEGIN
      IF to_regclass('public.admin_users') IS NOT NULL THEN
        ALTER TABLE admin_users DROP COLUMN IF EXISTS token_version;
      END IF;
      IF to_regclass('public.user_accounts') IS NOT NULL THEN
        ALTER TABLE user_accounts DROP COLUMN IF EXISTS token_version;
      END IF;
    END $$;

    ALTER TABLE master_admin_users
      DROP COLUMN IF EXISTS token_version;
  `);
}

