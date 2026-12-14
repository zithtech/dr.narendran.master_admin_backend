import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Master database baseline.
 *
 * Adopts the schema that the app used to create at startup and inside request
 * handlers (ensureMasterTables, ensureHospitalTenantsTable, ensureSettingsTables,
 * TenantAuthService.initResetTokensTable). Every statement is idempotent because
 * existing master databases already have these tables.
 *
 * `down` is intentionally an irreversible no-op: because `up` adopts pre-existing
 * tables using `IF NOT EXISTS`, dropping those tables on rollback would destroy
 * legacy production data that this migration did not create.
 *
 * Fresh-install rollback policy: do not roll back past this baseline with
 * `migrate:down`; to tear down a fresh dev/test database completely, drop and
 * recreate the database explicitly.
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS tenants (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_code varchar(50) NOT NULL UNIQUE,
      tenant_name varchar(255) NOT NULL,
      database_name varchar(255) NOT NULL UNIQUE,
      status varchar(50) NOT NULL DEFAULT 'ACTIVE',
      created_at timestamp with time zone NOT NULL DEFAULT current_timestamp,
      updated_at timestamp with time zone NOT NULL DEFAULT current_timestamp
    );

    CREATE TABLE IF NOT EXISTS tenant_admin_master_login (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
      name varchar(255) DEFAULT 'Admin',
      username varchar(255) NOT NULL UNIQUE,
      password_hash text NOT NULL,
      phone varchar(50),
      role varchar(50) NOT NULL DEFAULT 'SUPER_ADMIN',
      status varchar(50) NOT NULL DEFAULT 'ACTIVE',
      created_at timestamp with time zone NOT NULL DEFAULT current_timestamp,
      updated_at timestamp with time zone NOT NULL DEFAULT current_timestamp
    );

    ALTER TABLE tenant_admin_master_login ADD COLUMN IF NOT EXISTS name varchar(255) DEFAULT 'Admin';

    CREATE TABLE IF NOT EXISTS master_admin_users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name varchar(255) NOT NULL,
      email varchar(255) NOT NULL UNIQUE,
      password_hash text NOT NULL,
      role varchar(50) NOT NULL DEFAULT 'Super Admin',
      status varchar(50) NOT NULL DEFAULT 'ACTIVE',
      reset_token varchar(255),
      reset_token_expires_at timestamp with time zone,
      created_at timestamp with time zone NOT NULL DEFAULT current_timestamp,
      updated_at timestamp with time zone NOT NULL DEFAULT current_timestamp
    );

    CREATE TABLE IF NOT EXISTS hospital_tenants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_name VARCHAR(255) NOT NULL,
      tenant_code VARCHAR(50) NOT NULL UNIQUE,
      email VARCHAR(255),
      phone VARCHAR(50),
      address TEXT,
      address_line1 TEXT,
      address_line2 TEXT,
      city VARCHAR(100),
      state VARCHAR(100),
      pincode VARCHAR(20),
      status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE hospital_tenants ADD COLUMN IF NOT EXISTS address_line1 TEXT;
    ALTER TABLE hospital_tenants ADD COLUMN IF NOT EXISTS address_line2 TEXT;
    ALTER TABLE hospital_tenants ADD COLUMN IF NOT EXISTS city VARCHAR(100);
    ALTER TABLE hospital_tenants ADD COLUMN IF NOT EXISTS state VARCHAR(100);
    ALTER TABLE hospital_tenants ADD COLUMN IF NOT EXISTS pincode VARCHAR(20);

    CREATE INDEX IF NOT EXISTS idx_hospital_tenants_code ON hospital_tenants(tenant_code);
    CREATE INDEX IF NOT EXISTS idx_hospital_tenants_status ON hospital_tenants(status);

    CREATE TABLE IF NOT EXISTS app_settings (
      key varchar(100) PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamp with time zone NOT NULL DEFAULT current_timestamp
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email varchar(255) NOT NULL,
      token varchar(255) NOT NULL UNIQUE,
      user_id uuid,
      account_table varchar(50),
      expires_at timestamp with time zone NOT NULL,
      used boolean NOT NULL DEFAULT false,
      created_at timestamp with time zone NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token ON password_reset_tokens(token);
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_email ON password_reset_tokens(lower(email));
  `);
}

/**
 * Intentional no-op: this adoption baseline is irreversible so rolling back
 * never drops pre-existing master or tenant registry data.
 */
export async function down(_pgm: MigrationBuilder): Promise<void> {
  // Irreversible adoption baseline.
}
