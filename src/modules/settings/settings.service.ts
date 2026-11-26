import { pool } from '../../db/pool.js';

let settingsTablesEnsured = false;

export async function ensureSettingsTables(client?: any): Promise<void> {
  if (settingsTablesEnsured) return;
  const dbClient = client || (await pool.connect());
  const shouldRelease = !client;

  try {
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key varchar(100) PRIMARY KEY,
        value text NOT NULL,
        updated_at timestamp with time zone NOT NULL DEFAULT current_timestamp
      );
    `);
    settingsTablesEnsured = true;
  } catch (err) {
    console.warn('[SettingsService] Table ensure warning:', err);
  } finally {
    if (shouldRelease) {
      dbClient.release();
    }
  }
}

export class SettingsService {
  async getPublicBranding() {
    await ensureSettingsTables();
    const client = await pool.connect();
    try {
      const settingsRes = await client.query(
        "SELECT key, value FROM app_settings WHERE key IN ('first_name', 'last_name', 'admin_full_name', 'logo_url')",
      );
      const settingsMap: Record<string, string> = {};
      for (const row of settingsRes.rows) {
        settingsMap[row.key] = row.value;
      }
      return {
        firstName: settingsMap['first_name'] || '',
        lastName: settingsMap['last_name'] || '',
        fullName: settingsMap['admin_full_name'] || '',
        logoUrl: settingsMap['logo_url'] || '',
      };
    } finally {
      client.release();
    }
  }

  async getSettings(_userId?: string) {
    await ensureSettingsTables();
    const client = await pool.connect();
    try {
      const settingsRes = await client.query('SELECT key, value FROM app_settings');
      const settingsMap: Record<string, string> = {};
      for (const row of settingsRes.rows) {
        settingsMap[row.key] = row.value;
      }

      return {
        firstName: settingsMap['first_name'] || '',
        lastName: settingsMap['last_name'] || '',
        fullName: settingsMap['admin_full_name'] || '',
        email: settingsMap['admin_email'] || 'master@drnarendran.com',
        role: settingsMap['admin_role'] || 'SUPER_ADMIN',
        logoUrl: settingsMap['logo_url'] || '',
      };
    } finally {
      client.release();
    }
  }
}

export const settingsService = new SettingsService();

