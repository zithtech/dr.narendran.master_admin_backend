import { Router } from 'express';
import {
  TenantController,
  resolveTenantMiddleware,
} from './tenant.controller.js';
import { TenantAuthController } from './tenant.auth.controller.js';

export const tenantRouter = Router();

// Auth routes (Tenant Code passed in body)
tenantRouter.post('/auth/login', TenantAuthController.login);
tenantRouter.post('/auth/admin-login', TenantAuthController.adminLogin);
tenantRouter.post('/auth/forgot-password', TenantAuthController.forgotPassword);
tenantRouter.get('/auth/verify-reset-token', TenantAuthController.verifyResetToken);
tenantRouter.post('/auth/verify-reset-token', TenantAuthController.verifyResetToken);
tenantRouter.post('/auth/reset-password', TenantAuthController.resetPassword);

// Tenant routes requiring valid x-tenant-code header
tenantRouter.use(resolveTenantMiddleware);
tenantRouter.get('/dashboard-stats', TenantController.getDashboardStats);

