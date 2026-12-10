import { pool } from '../../db/pool.js';

export class SettingsService {
  async getPublicBranding() {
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

