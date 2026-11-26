import { pool } from '../../db/pool.js';
import crypto from 'crypto';
import { sendTenantWelcomeEmail } from '../../services/email.service.js';

let tableEnsured = false;

export interface HospitalTenantRecord {
  id: string;
  tenant_name: string;
  tenant_code: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
  updated_at: string;
}

export interface CreateHospitalTenantInput {
  tenant_name: string;
  tenant_code?: string | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  address_line1?: string | null | undefined;
  address_line2?: string | null | undefined;
  city?: string | null | undefined;
  state?: string | null | undefined;
  pincode?: string | null | undefined;
  status?: 'ACTIVE' | 'INACTIVE' | undefined;
}

export interface UpdateHospitalTenantInput {
  tenant_name?: string | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  address_line1?: string | null | undefined;
  address_line2?: string | null | undefined;
  city?: string | null | undefined;
  state?: string | null | undefined;
  pincode?: string | null | undefined;
  status?: 'ACTIVE' | 'INACTIVE' | undefined;
}

export function formatCompositeAddress(input: {
  address?: string | null | undefined;
  address_line1?: string | null | undefined;
  address_line2?: string | null | undefined;
  city?: string | null | undefined;
  state?: string | null | undefined;
  pincode?: string | null | undefined;
}): string | null {
  const parts = [
    input.address_line1?.trim(),
    input.address_line2?.trim(),
    input.city?.trim(),
    input.state?.trim(),
    input.pincode?.trim() ? `PIN: ${input.pincode.trim()}` : null,
  ].filter(Boolean);

  if (parts.length > 0) {
    return parts.join(', ');
  }
  return input.address?.trim() || null;
}

export async function ensureHospitalTenantsTable(): Promise<void> {
  if (tableEnsured) return;
  const client = await pool.connect();
  try {
    await client.query(`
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
    `);
    tableEnsured = true;
  } finally {
    client.release();
  }
}

function generateTenantCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `T-${rand}`;
}

export const hospitalTenantsService = {
  async list(search?: string | undefined, status?: string | undefined): Promise<HospitalTenantRecord[]> {
    await ensureHospitalTenantsTable();
    const client = await pool.connect();
    try {
      const conditions: string[] = [];
      const values: unknown[] = [];
      let index = 1;

      if (status && status !== 'ALL') {
        conditions.push(`status = $${index}`);
        values.push(status);
        index++;
      }

      if (search && search.trim()) {
        const term = `%${search.trim().toLowerCase()}%`;
        conditions.push(
          `(LOWER(tenant_name) LIKE $${index} 
            OR LOWER(tenant_code) LIKE $${index} 
            OR LOWER(COALESCE(email, '')) LIKE $${index} 
            OR LOWER(COALESCE(phone, '')) LIKE $${index} 
            OR LOWER(COALESCE(address, '')) LIKE $${index}
            OR LOWER(COALESCE(address_line1, '')) LIKE $${index}
            OR LOWER(COALESCE(address_line2, '')) LIKE $${index}
            OR LOWER(COALESCE(city, '')) LIKE $${index}
            OR LOWER(COALESCE(state, '')) LIKE $${index}
            OR LOWER(COALESCE(pincode, '')) LIKE $${index})`
        );
        values.push(term);
        index++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const query = `
        SELECT id, tenant_name, tenant_code, email, phone, address, address_line1, address_line2, city, state, pincode, status, created_at, updated_at
        FROM hospital_tenants
        ${whereClause}
        ORDER BY created_at DESC
      `;

      const { rows } = await client.query(query, values);
      return rows;
    } finally {
      client.release();
    }
  },

  async getById(id: string): Promise<HospitalTenantRecord | null> {
    await ensureHospitalTenantsTable();
    const client = await pool.connect();
    try {
      const { rows } = await client.query(
        `SELECT id, tenant_name, tenant_code, email, phone, address, address_line1, address_line2, city, state, pincode, status, created_at, updated_at
         FROM hospital_tenants
         WHERE id = $1`,
        [id]
      );
      return rows[0] || null;
    } finally {
      client.release();
    }
  },

  async create(input: CreateHospitalTenantInput): Promise<HospitalTenantRecord> {
    await ensureHospitalTenantsTable();
    const client = await pool.connect();
    try {
      let code = input.tenant_code ? input.tenant_code.trim().toUpperCase() : generateTenantCode();

      // Ensure uniqueness of auto-generated code
      if (!input.tenant_code) {
        let isUnique = false;
        let attempts = 0;
        while (!isUnique && attempts < 10) {
          const check = await client.query('SELECT 1 FROM hospital_tenants WHERE tenant_code = $1', [code]);
          if (check.rows.length === 0) {
            isUnique = true;
          } else {
            code = generateTenantCode();
            attempts++;
          }
        }
      }

      const compositeAddress = formatCompositeAddress(input);

      const query = `
        INSERT INTO hospital_tenants (
          tenant_name, tenant_code, email, phone, address, address_line1, address_line2, city, state, pincode, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id, tenant_name, tenant_code, email, phone, address, address_line1, address_line2, city, state, pincode, status, created_at, updated_at
      `;
      const values = [
        input.tenant_name.trim(),
        code,
        input.email?.trim() || null,
        input.phone?.trim() || null,
        compositeAddress,
        input.address_line1?.trim() || null,
        input.address_line2?.trim() || null,
        input.city?.trim() || null,
        input.state?.trim() || null,
        input.pincode?.trim() || null,
        input.status || 'ACTIVE',
      ];

      const { rows } = await client.query(query, values);
      const createdTenant = rows[0] as HospitalTenantRecord;

      // Automatically trigger welcome email to the newly onboarded tenant's registered email
      if (createdTenant && createdTenant.email) {
        sendTenantWelcomeEmail(createdTenant).catch((err) => {
          console.error(
            `[hospitalTenantsService.create] Failed to send welcome email to ${createdTenant.email}:`,
            err,
          );
        });
      }

      return createdTenant;
    } finally {
      client.release();
    }
  },

  async update(id: string, input: UpdateHospitalTenantInput): Promise<HospitalTenantRecord | null> {
    await ensureHospitalTenantsTable();
    const client = await pool.connect();
    try {
      const fields: string[] = [];
      const values: unknown[] = [];
      let index = 1;

      if (input.tenant_name !== undefined) {
        fields.push(`tenant_name = $${index}`);
        values.push(input.tenant_name.trim());
        index++;
      }
      if (input.email !== undefined) {
        fields.push(`email = $${index}`);
        values.push(input.email?.trim() || null);
        index++;
      }
      if (input.phone !== undefined) {
        fields.push(`phone = $${index}`);
        values.push(input.phone?.trim() || null);
        index++;
      }
      if (input.address_line1 !== undefined) {
        fields.push(`address_line1 = $${index}`);
        values.push(input.address_line1?.trim() || null);
        index++;
      }
      if (input.address_line2 !== undefined) {
        fields.push(`address_line2 = $${index}`);
        values.push(input.address_line2?.trim() || null);
        index++;
      }
      if (input.city !== undefined) {
        fields.push(`city = $${index}`);
        values.push(input.city?.trim() || null);
        index++;
      }
      if (input.state !== undefined) {
        fields.push(`state = $${index}`);
        values.push(input.state?.trim() || null);
        index++;
      }
      if (input.pincode !== undefined) {
        fields.push(`pincode = $${index}`);
        values.push(input.pincode?.trim() || null);
        index++;
      }

      // Re-format composite address if address or any address component was updated
      if (
        input.address !== undefined ||
        input.address_line1 !== undefined ||
        input.address_line2 !== undefined ||
        input.city !== undefined ||
        input.state !== undefined ||
        input.pincode !== undefined
      ) {
        const composite = formatCompositeAddress(input);
        fields.push(`address = $${index}`);
        values.push(composite);
        index++;
      }

      if (input.status !== undefined) {
        fields.push(`status = $${index}`);
        values.push(input.status);
        index++;
      }

      if (fields.length === 0) {
        return this.getById(id);
      }

      fields.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(id);

      const query = `
        UPDATE hospital_tenants
        SET ${fields.join(', ')}
        WHERE id = $${index}
        RETURNING id, tenant_name, tenant_code, email, phone, address, address_line1, address_line2, city, state, pincode, status, created_at, updated_at
      `;

      const { rows } = await client.query(query, values);
      return rows[0] || null;
    } finally {
      client.release();
    }
  },

  async delete(id: string): Promise<boolean> {
    await ensureHospitalTenantsTable();
    const client = await pool.connect();
    try {
      const { rowCount } = await client.query('DELETE FROM hospital_tenants WHERE id = $1', [id]);
      return (rowCount ?? 0) > 0;
    } finally {
      client.release();
    }
  },

  async resendWelcomeEmail(id: string) {
    const tenant = await this.getById(id);
    if (!tenant) {
      return { success: false, error: 'Tenant not found' };
    }
    if (!tenant.email) {
      return { success: false, error: 'Tenant does not have a registered email address' };
    }
    return sendTenantWelcomeEmail(tenant);
  },
};
