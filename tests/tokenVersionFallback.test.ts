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
