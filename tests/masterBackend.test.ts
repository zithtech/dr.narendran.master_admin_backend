import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/http/app.js';
import { signAccessToken, verifyAccessToken } from '../src/modules/auth/tokens.js';
import { apiRouter } from '../src/routes.js';
import { masterRouter } from '../src/modules/master/master.routes.js';
import { tenantRouter } from '../src/modules/tenant/tenant.routes.js';
import { healthRouter } from '../src/modules/health/health.routes.js';
import { hospitalTenantsRouter } from '../src/modules/hospital_tenants/hospital_tenants.routes.js';
import { generatePasswordResetEmailHtml, generatePasswordResetEmailText } from '../src/templates/passwordResetEmail.js';

describe('Master Backend Unit Tests', () => {
  it('builds Express application successfully', () => {
    const app = buildApp();
    expect(app).toBeDefined();
    expect(typeof app.listen).toBe('function');
  });

  it('correctly mounts master, tenant, hospital-tenants, and health routers', () => {
    expect(apiRouter).toBeDefined();
    expect(masterRouter).toBeDefined();
    expect(tenantRouter).toBeDefined();
    expect(healthRouter).toBeDefined();
    expect(hospitalTenantsRouter).toBeDefined();

    // Check that routers have registered routes
    expect(masterRouter.stack.length).toBeGreaterThan(0);
    expect(tenantRouter.stack.length).toBeGreaterThan(0);
    expect(healthRouter.stack.length).toBeGreaterThan(0);
    expect(hospitalTenantsRouter.stack.length).toBeGreaterThan(0);
  });

  it('signs and verifies access tokens correctly', () => {
    const payload = {
      sub: 'master-user-123',
      email: 'master@drnarendran.com',
      role: 'admin',
      tokenVersion: 1,
    };

    const token = signAccessToken('master', payload);
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    const decoded = verifyAccessToken(token, 'master');
    expect(decoded.sub).toBe(payload.sub);
    expect(decoded.email).toBe(payload.email);
    expect(decoded.role).toBe(payload.role);
    expect(decoded.tokenVersion).toBe(payload.tokenVersion);
  });

  it('never accepts a token of one type as another type', () => {
    const base = { sub: 'u-1', email: 'u@example.com', role: 'admin' };
    const tokens = {
      master: signAccessToken('master', base),
      tenant: signAccessToken('tenant', { ...base, tenantCode: 'T-AAAAAA' }),
      hospital_admin: signAccessToken('hospital_admin', base),
    } as const;
    const verifyAs = {
      master: (t: string) => verifyAccessToken(t, 'master'),
      tenant: (t: string) => verifyAccessToken(t, 'tenant', { tenantCode: 'T-AAAAAA' }),
      hospital_admin: (t: string) => verifyAccessToken(t, 'hospital_admin'),
    } as const;
    for (const signed of Object.keys(tokens) as Array<keyof typeof tokens>) {
      for (const checked of Object.keys(verifyAs) as Array<keyof typeof verifyAs>) {
        if (signed === checked) expect(() => verifyAs[checked](tokens[signed])).not.toThrow();
        else expect(() => verifyAs[checked](tokens[signed])).toThrow('Invalid authentication token.');
      }
    }
  });

  it('scopes tenant tokens to their tenant', () => {
    const token = signAccessToken('tenant', { sub: 'u-1', email: 'a', role: 'admin', tenantCode: 't-aaaaaa' });
    expect(verifyAccessToken(token, 'tenant', { tenantCode: 'T-AAAAAA' }).tenantCode).toBe('T-AAAAAA');
    expect(() => verifyAccessToken(token, 'tenant', { tenantCode: 'T-BBBBBB' })).toThrow('Invalid authentication token.');
  });

  it('rejects a token signed directly with JWT_SECRET (as other services sharing it do)', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { env } = await import('../src/config/env.js');
    const forged = jwt.sign({ email: 'x', role: 'admin' }, env.JWT_SECRET, {
      subject: 'u-1',
      issuer: 'hms-master-api/master',
      audience: 'master-admin',
      algorithm: 'HS256',
    });
    expect(() => verifyAccessToken(forged, 'master')).toThrow('Invalid authentication token.');
  });

  it('generates HTML and text password reset emails', () => {
    const html = generatePasswordResetEmailHtml({
      name: 'Dr. Jane Doe',
      resetUrl: 'http://localhost:5173/master/reset-password?token=test-token-123',
      expiresMinutes: 60,
      hospitalName: 'HMS Master Admin',
    });
    expect(html).toContain('Dr. Jane Doe');
    expect(html).toContain('HMS Master Admin');
    expect(html).toContain('test-token-123');

    const text = generatePasswordResetEmailText({
      name: 'Dr. Jane Doe',
      resetUrl: 'http://localhost:5173/master/reset-password?token=test-token-123',
      expiresMinutes: 60,
      hospitalName: 'HMS Master Admin',
    });
    expect(text).toContain('Dr. Jane Doe');
    expect(text).toContain('test-token-123');
  });
});
