import { Router } from 'express';
import {
  TenantController,
  resolveTenantMiddleware,
} from './tenant.controller.js';
import { TenantAuthController } from './tenant.auth.controller.js';
import { loginRateLimiter, passwordResetRateLimiter } from '../../http/middleware/rateLimit.js';

export const tenantRouter = Router();

// Auth routes (Tenant Code passed in body)
tenantRouter.post('/auth/login', loginRateLimiter, TenantAuthController.login);
tenantRouter.post('/auth/admin-login', loginRateLimiter, TenantAuthController.adminLogin);
tenantRouter.post('/auth/forgot-password', passwordResetRateLimiter, TenantAuthController.forgotPassword);
tenantRouter.get('/auth/verify-reset-token', passwordResetRateLimiter, TenantAuthController.verifyResetToken);
tenantRouter.post('/auth/verify-reset-token', passwordResetRateLimiter, TenantAuthController.verifyResetToken);
tenantRouter.post('/auth/reset-password', passwordResetRateLimiter, TenantAuthController.resetPassword);

// Tenant routes requiring valid x-tenant-code header
tenantRouter.use(resolveTenantMiddleware);
tenantRouter.get('/dashboard-stats', TenantController.getDashboardStats);

