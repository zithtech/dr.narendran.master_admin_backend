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

    const token = signAccessToken(payload);
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe(payload.sub);
    expect(decoded.email).toBe(payload.email);
    expect(decoded.role).toBe(payload.role);
    expect(decoded.tokenVersion).toBe(payload.tokenVersion);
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
