/* eslint-disable */
// @ts-nocheck
import type { Request, Response } from 'express';
import { z } from 'zod';
import { tenantAuthService } from './tenant.auth.service.js';
import { normalizeMasterRole, signAccessToken } from '../auth/tokens.js';
import { settingsService } from '../settings/settings.service.js';

const loginSchema = z.preprocess(
  (val: unknown) => {
    if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const username = obj['username'] ?? obj['email'] ?? obj['identifier'];
      const tenantCode = obj['tenantCode'] ?? obj['tenant_code'];
      return { ...obj, username, tenantCode };
    }
    return val;
  },
  z.object({
    tenantCode: z.string().min(1, 'Tenant code is required.'),
    username: z.string().min(1, 'Username or email is required.'),
    password: z.string().min(1, 'Password is required.'),
  }),
);

export const TenantAuthController = {
  async login(req: Request, res: Response) {
    try {
      const { tenantCode, username, password } = loginSchema.parse(req.body);

      const user = await tenantAuthService.login(
        tenantCode,
        username,
        password,
      );

      // The stored role, normalised; an unknown role is no longer promoted to 'admin'.
      const role = normalizeMasterRole(user.role);

      // Tenant token: its own issuer and key, scoped to this tenant.
      const token = signAccessToken('tenant', {
        sub: String(user.id),
        email: user.username || 'admin@drnarendran.com',
        role,
        tokenVersion: 0,
        tenantCode,
      });

      let settings: any = null;
      try {
        settings = await settingsService.getSettings(String(user.id));
      } catch (_e) {
        // silent
      }

      res.json({
        token,
        role: user.role,
        id: user.id,
        username: user.username,
        firstName: settings?.firstName || '',
        lastName: settings?.lastName || '',
        fullName: settings?.fullName || '',
        logoUrl: settings?.logoUrl || '',
      });
    } catch (err: any) {
      if (
        err.message === 'Tenant not found' ||
        err.message === 'Invalid credentials' ||
        err.message === 'Account is inactive'
      ) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(400).json({ error: 'Invalid request data' });
    }
  },

  async adminLogin(req: Request, res: Response) {
    try {
      const username = req.body.username || req.body.email || req.body.identifier;
      const password = req.body.password;

      if (!username || typeof username !== 'string' || !username.trim()) {
        res.status(400).json({ error: 'Username or email is required.' });
        return;
      }
      if (!password || typeof password !== 'string') {
        res.status(400).json({ error: 'Password is required.' });
        return;
      }

      const user = await tenantAuthService.adminLogin(username.trim(), password);

      // The stored role, normalised; an unknown role is no longer promoted to 'admin'.
      const role = normalizeMasterRole(user.role);

      // admin_users token: its own issuer and key, not usable as a master or tenant token.
      const token = signAccessToken('hospital_admin', {
        sub: String(user.id),
        email: user.username || 'admin@drnarendran.com',
        role,
        tokenVersion: 0,
        source: 'admin_users',
      });

      let settings: any = null;
      try {
        settings = await settingsService.getSettings(String(user.id));
      } catch (_e) {
        // silent
      }

      res.json({
        token,
        role: user.role,
        id: user.id,
        username: user.username,
        firstName: settings?.firstName || '',
        lastName: settings?.lastName || '',
        fullName: settings?.fullName || '',
        logoUrl: settings?.logoUrl || '',
      });
    } catch (err: any) {
      if (
        err.message === 'Invalid credentials' ||
        err.message === 'Account is inactive' ||
        (err.message && err.message.includes('Client portal accounts'))
      ) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(400).json({ error: err.message || 'Invalid request data' });
    }
  },

  async forgotPassword(req: Request, res: Response) {
    try {
      const email = req.body.email || req.body.identifier || req.body.username || req.body.phone;
      if (!email || typeof email !== 'string' || !email.trim()) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      // The reset link comes from APP_URL only: the Origin header is caller-controlled.
      const result = await tenantAuthService.requestPasswordReset(email.trim());
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to process forgot password request.' });
    }
  },

  async verifyResetToken(req: Request, res: Response) {
    try {
      const token = (req.query.token as string) || req.body.token;
      if (!token || typeof token !== 'string' || !token.trim()) {
        res.status(400).json({ valid: false, error: 'Reset token is required.' });
        return;
      }

      const result = await tenantAuthService.verifyResetToken(token.trim());
      if (!result.valid) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ valid: false, error: err.message || 'Failed to verify reset token.' });
    }
  },

  async resetPassword(req: Request, res: Response) {
    try {
      // Only a valid, single-use, expiring token from the reset email can change
      // a password. An identifier (username, email, phone) is never enough.
      const token = req.body.token;
      const newPassword = req.body.password || req.body.newPassword;

      if (!token || typeof token !== 'string' || !token.trim()) {
        res.status(400).json({ error: 'Reset token is required. Use the link from the password reset email.' });
        return;
      }
      if (!newPassword || typeof newPassword !== 'string') {
        res.status(400).json({ error: 'New password is required.' });
        return;
      }

      await tenantAuthService.resetPasswordWithToken(token.trim(), newPassword);
      res.json({ message: 'Password has been reset successfully.' });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to reset password.' });
    }
  },
};
