import argon2 from 'argon2';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPoolConnect, mockPoolQuery } = vi.hoisted(() => ({
  mockPoolConnect: vi.fn(),
  mockPoolQuery: vi.fn(),
}));

vi.mock('../src/db/pool.js', () => ({
  pool: {
    connect: mockPoolConnect,
    query: mockPoolQuery,
  },
}));

import { MasterController } from '../src/modules/master/master.controller.js';

describe('POST /api/master/login missing token_version self-healing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds missing token_version column on 42703 and completes master login without returning 500', async () => {
    const hash = await argon2.hash('MasterPass@123');
    let hasTokenVersion = false;

    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('ADD COLUMN IF NOT EXISTS token_version')) {
          hasTokenVersion = true;
          return { rows: [] };
        }
        if (sql.includes('FROM master_admin_users')) {
          if (!hasTokenVersion) {
            const err: any = new Error('column "token_version" does not exist');
            err.code = '42703';
            throw err;
          }
          return {
            rows: [
              {
                id: '11111111-1111-4111-8111-111111111111',
                name: 'Master Admin',
                email: 'master@example.com',
                role: 'Super Admin',
                status: 'ACTIVE',
                password_hash: hash,
                token_version: 0,
              },
            ],
          };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };

    mockPoolConnect.mockResolvedValue(client);

    let responseBody: any;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn((payload: unknown) => {
        responseBody = payload;
        return res;
      }),
    } as unknown as Response;

    const req = {
      body: { email: 'master@example.com', password: 'MasterPass@123' },
    } as unknown as Request;

    await MasterController.login(req, res);

    expect(hasTokenVersion).toBe(true);
    expect(responseBody?.token).toBeTruthy();
    expect(responseBody?.email).toBe('master@example.com');
    expect(client.release).toHaveBeenCalledTimes(1);
  }, 15000);
});

describe('POST /api/master/login fallback sources missing token_version', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function missingColumn() {
    const err: any = new Error('column "token_version" does not exist');
    err.code = '42703';
    return err;
  }

  async function loginAgainst(fallbackTable: 'user_accounts' | 'admin_users') {
    const hash = await argon2.hash('Fallback@123');
    let repaired = false;

    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('ADD COLUMN IF NOT EXISTS token_version')) {
          repaired = true;
          return { rows: [] };
        }
        // master_admin_users already has the column but holds no such user.
        if (sql.includes('FROM master_admin_users')) return { rows: [] };
        if (sql.includes(`FROM ${fallbackTable}`)) {
          if (!repaired) throw missingColumn();
          return {
            rows: [
              {
                id: '22222222-2222-4222-8222-222222222222',
                name: 'fallback.admin',
                email: 'fallback.admin',
                role: 'admin',
                status: 'ACTIVE',
                password_hash: hash,
                token_version: 0,
              },
            ],
          };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    mockPoolConnect.mockResolvedValue(client);

    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    } as unknown as Response;
    const req = {
      body: { email: 'fallback.admin', password: 'Fallback@123' },
    } as unknown as Request;

    await MasterController.login(req, res);
    return { res, repaired, client };
  }

  it.each(['user_accounts', 'admin_users'] as const)(
    'repairs %s and logs in a valid account instead of "Invalid credentials"',
    async (table) => {
      const { res, repaired, client } = await loginAgainst(table);

      expect(repaired).toBe(true);
      expect(res.status).not.toHaveBeenCalledWith(401);
      const body = (res.json as any).mock.calls.at(-1)[0];
      expect(body.token).toBeTruthy();
      expect(body.name).toBe('fallback.admin');
      expect(client.release).toHaveBeenCalledTimes(1);
    },
    15000,
  );
});
