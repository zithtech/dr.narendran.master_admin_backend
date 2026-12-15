import argon2 from 'argon2';
import type { NextFunction, Request, Response } from 'express';
import pgConnectionString from 'pg-connection-string';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPoolQuery, mockPoolConnect, mockTenantConnect } = vi.hoisted(() => ({
  mockPoolQuery: vi.fn(),
  mockPoolConnect: vi.fn(),
  mockTenantConnect: vi.fn(),
}));

vi.mock('../src/db/pool.js', () => ({
  pool: {
    query: mockPoolQuery,
    connect: mockPoolConnect,
  },
}));

vi.mock('../src/db/tenant-pool.js', () => ({
  getTenantPool: vi.fn(() => ({ connect: mockTenantConnect })),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: vi.fn().mockResolvedValue({ messageId: 'mock-id' }),
    })),
  },
}));

import { down as baselineDown, up as baselineUp } from '../migrations/1000000000000_create_master_tables.js';
import { down as tokenVerDown, up as tokenVerUp } from '../migrations/1000000000001_add_token_version_to_master_accounts.js';
import {
  assertConnectableDbName,
  normalizeNewTenantDbName,
  quoteDbName,
  tenantConnectionString,
} from '../src/db/tenant-db-name.js';
import { ForbiddenError, UnauthorizedError } from '../src/http/errors.js';
import { requireMasterAuth } from '../src/http/middleware/requireMasterAuth.js';
import {
  signAccessToken,
  verifyAccessToken,
  type MasterAccountSource,
} from '../src/modules/auth/tokens.js';
import { MasterController } from '../src/modules/master/master.controller.js';
import { masterService } from '../src/modules/master/master.service.js';
import { tenantAuthService } from '../src/modules/tenant/tenant.auth.service.js';

async function runMiddleware(token: string): Promise<{ req: Request; error?: unknown }> {
  const req = {
    headers: { authorization: `Bearer ${token}` },
  } as unknown as Request;
  let capturedError: unknown;
  const next: NextFunction = (err?: unknown) => {
    capturedError = err;
  };
  await requireMasterAuth(req, {} as Response, next);
  return { req, error: capturedError };
}

describe('Master backend security & compatibility fixes', () => {
  const USER_ID = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('P1 — Authoritative role verification across all master account sources', () => {
    const sources: MasterAccountSource[] = ['master_admin_users', 'user_accounts', 'admin_users'];

    it.each(sources)(
      'allows active administrator for %s and rejects immediately after demotion',
      async (source) => {
        const token = signAccessToken('master', {
          sub: USER_ID,
          email: 'admin@example.com',
          role: 'admin',
          tokenVersion: 0,
          source,
        });

        // Unchanged active administrator succeeds
        mockPoolQuery.mockResolvedValueOnce({
          rows: [{ status: 'ACTIVE', role: 'Super Admin', token_version: 0 }],
        });
        const ok = await runMiddleware(token);
        expect(ok.error).toBeUndefined();
        expect(ok.req.masterUser?.role).toBe('admin');

        // Demoted while still ACTIVE fails immediately with 403
        mockPoolQuery.mockResolvedValueOnce({
          rows: [{ status: 'ACTIVE', role: 'Viewer', token_version: 0 }],
        });
        const demoted = await runMiddleware(token);
        expect(demoted.error).toBeInstanceOf(ForbiddenError);

        // Source SQL must select role and token_version
        const sqlCalled = String(mockPoolQuery.mock.calls[0]?.[0] ?? '');
        expect(sqlCalled).toContain(`FROM ${source}`);
        expect(sqlCalled).toContain('role');
        expect(sqlCalled).toContain('token_version');
      },
    );
  });

  describe('P2 — Session revocation on master password change and reset', () => {
    it('rejects tokens missing integer tv claim in verifyAccessToken', async () => {
      const jwt = (await import('jsonwebtoken')).default;
      const crypto = await import('node:crypto');
      const { env } = await import('../src/config/env.js');
      const key = crypto.createHmac('sha256', env.JWT_SECRET).update('hms-master-api:token:master').digest();
      const noTvToken = jwt.sign({ email: 'a@b.com', role: 'admin', src: 'master_admin_users' }, key, {
        subject: USER_ID,
        issuer: 'hms-master-api/master',
        audience: 'master-admin',
        algorithm: 'HS256',
      });
      expect(() => verifyAccessToken(noTvToken, 'master')).toThrow(UnauthorizedError);
    });

    it('revokes old tokens on password change and reset, while fresh login succeeds', async () => {
      let dbPasswordHash = await argon2.hash('OldPassword@123');
      let dbTokenVersion = 0;
      let dbResetToken: string | null = 'reset-tok-123';

      const handleQuery = async (sql: string, params: unknown[] = []) => {
        if (sql.includes('FROM master_admin_users') && sql.includes('LOWER(email)')) {
          return {
            rows: [
              {
                id: USER_ID,
                name: 'Master Admin',
                email: 'master@example.com',
                role: 'Super Admin',
                status: 'ACTIVE',
                password_hash: dbPasswordHash,
                token_version: dbTokenVersion,
              },
            ],
          };
        }
        if (sql.includes('FROM master_admin_users') && sql.includes('id::text = $1')) {
          return {
            rows: [{ status: 'ACTIVE', role: 'Super Admin', token_version: dbTokenVersion }],
          };
        }
        if (sql.includes('UPDATE master_admin_users') && sql.includes('token_version = COALESCE(token_version, 0) + 1')) {
          if (sql.includes('WHERE reset_token = $2')) {
            if (params[1] !== dbResetToken) return { rows: [] };
            dbPasswordHash = String(params[0]);
            dbTokenVersion += 1;
            dbResetToken = null;
            return { rows: [{ id: USER_ID }] };
          }
          dbPasswordHash = String(params[0]);
          dbTokenVersion += 1;
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      };

      mockPoolQuery.mockImplementation(handleQuery);
      mockPoolConnect.mockImplementation(async () => ({
        query: handleQuery,
        release: vi.fn(),
      }));

      const loginAndGetToken = async (password: string): Promise<string> => {
        let body: any;
        const res = {
          status: vi.fn().mockReturnThis(),
          json: vi.fn((payload: unknown) => {
            body = payload;
            return res;
          }),
        } as unknown as Response;
        await MasterController.login(
          { body: { email: 'master@example.com', password } } as Request,
          res,
        );
        return body.token as string;
      };

      // 1. Initial login -> token v0 works
      const tokenV0 = await loginAndGetToken('OldPassword@123');
      expect(verifyAccessToken(tokenV0, 'master').tokenVersion).toBe(0);
      expect((await runMiddleware(tokenV0)).error).toBeUndefined();

      // 2. Password change increments token_version -> tokenV0 fails, fresh login works
      await masterService.updateMasterAdminUserPassword(USER_ID, 'NewPassword@123');
      expect((await runMiddleware(tokenV0)).error).toBeInstanceOf(UnauthorizedError);

      const tokenV1 = await loginAndGetToken('NewPassword@123');
      expect(verifyAccessToken(tokenV1, 'master').tokenVersion).toBe(1);
      expect((await runMiddleware(tokenV1)).error).toBeUndefined();

      // 3. Password reset increments token_version -> tokenV1 fails, fresh login works
      await masterService.resetPasswordWithToken('reset-tok-123', 'ResetPassword@123');
      expect((await runMiddleware(tokenV1)).error).toBeInstanceOf(UnauthorizedError);

      const tokenV2 = await loginAndGetToken('ResetPassword@123');
      expect(verifyAccessToken(tokenV2, 'master').tokenVersion).toBe(2);
      expect((await runMiddleware(tokenV2)).error).toBeUndefined();
    }, 20_000);

    it('increments token_version during TenantAuthService.resetPasswordWithToken across resettable tables', async () => {
      for (const accountTable of ['master_admin_users', 'user_accounts', 'admin_users'] as const) {
        const queries: string[] = [];
        mockPoolConnect.mockResolvedValueOnce({
          query: vi.fn(async (sql: string) => {
            queries.push(sql);
            if (sql.includes('UPDATE password_reset_tokens') && sql.includes('RETURNING')) {
              return { rows: [{ email: 'u@example.com', user_id: USER_ID, account_table: accountTable }] };
            }
            return { rows: [], rowCount: 1 };
          }),
          release: vi.fn(),
        });

        await expect(
          tenantAuthService.resetPasswordWithToken('tok-abc', 'StrongPass@123'),
        ).resolves.toBe(true);

        const updateAccountSql = queries.find((q) => q.includes(`UPDATE ${accountTable}`));
        expect(updateAccountSql).toBeDefined();
        expect(updateAccountSql).toContain('token_version = COALESCE(token_version, 0) + 1');
      }
    }, 20_000);
  });

  describe('P2 — Legacy database name compatibility with safe quoting and URL encoding', () => {
    it('keeps strict validation for newly created tenant databases', () => {
      expect(normalizeNewTenantDbName('clinic_alpha_1')).toBe('clinic_alpha_1');
      expect(() => normalizeNewTenantDbName('clinic.alpha')).toThrow();
      expect(() => normalizeNewTenantDbName('hospital one')).toThrow();
    });

    it('accepts, SQL-quotes, and URL-encodes legacy spaced/dotted database names cleanly', () => {
      const legacyNames = ['clinic.alpha', 'hospital one', 'Dr. Narendran DB-1', 'Clinic$2'];
      for (const name of legacyNames) {
        expect(assertConnectableDbName(name)).toBe(name);
        expect(quoteDbName(name)).toBe(`"${name}"`);

        const connStr = tenantConnectionString(name);
        const parsed = pgConnectionString.parse(connStr);
        expect(parsed.database).toBe(name);
      }
    });

    it('rejects SQL-identifier and URL-component escape attempts', () => {
      const malicious = [
        '',
        '   ',
        '.',
        '..',
        'bad"; DROP DATABASE postgres; --',
        "bad'db",
        'clinic/../../postgres',
        'clinic\\postgres',
        'clinic?sslmode=disable',
        'clinic#fragment',
        'clinic%20encoded',
        'bad\0db',
        'a'.repeat(64),
      ];
      for (const bad of malicious) {
        expect(() => assertConnectableDbName(bad)).toThrow();
        expect(() => quoteDbName(bad)).toThrow();
        expect(() => tenantConnectionString(bad)).toThrow();
      }
    });
  });

  describe('P1 — Adoption baseline migration preserves existing data on rollback', () => {
    it('makes baseline down() a non-destructive no-op while preserving IF NOT EXISTS in up()', async () => {
      const upSql: string[] = [];
      const downSql: string[] = [];

      await baselineUp({ sql: (s: string) => upSql.push(s) } as any);
      await baselineDown({ sql: (s: string) => downSql.push(s) } as any);

      expect(upSql.join('\n')).toContain('CREATE TABLE IF NOT EXISTS tenants');
      expect(upSql.join('\n')).toContain('CREATE TABLE IF NOT EXISTS master_admin_users');
      expect(downSql.join('\n')).not.toMatch(/DROP\s+TABLE/i);
    });

    it('adds and removes token_version cleanly in follow-up migration', async () => {
      const upSql: string[] = [];
      const downSql: string[] = [];

      await tokenVerUp({ sql: (s: string) => upSql.push(s) } as any);
      await tokenVerDown({ sql: (s: string) => downSql.push(s) } as any);

      expect(upSql.join('\n')).toContain('ADD COLUMN IF NOT EXISTS token_version');
      expect(downSql.join('\n')).toContain('DROP COLUMN IF EXISTS token_version');
      expect(downSql.join('\n')).not.toMatch(/DROP\s+TABLE/i);
    });
  });
});

