import { createApiRouter } from './shared/router.js';
import { healthRouter } from './modules/health/health.routes.js';
import { masterRouter } from './modules/master/master.routes.js';
import { tenantRouter } from './modules/tenant/tenant.routes.js';
import { hospitalTenantsRouter } from './modules/hospital_tenants/hospital_tenants.routes.js';
import { settingsService } from './modules/settings/settings.service.js';

export const apiRouter = createApiRouter();

// Health endpoints
apiRouter.use('/health', healthRouter);

// Dedicated Hospital Tenants routes (new table CRUD). Mounted before /master
// so these requests are authenticated once, by hospitalTenantsRouter.
apiRouter.use('/master/hospital-tenants', hospitalTenantsRouter);
apiRouter.use('/hospital-tenants', hospitalTenantsRouter);

// Master platform admin routes. Only login, forgot-password and
// reset-password are public; the rest require a master admin token.
apiRouter.use('/master', masterRouter);

// Tenant portal routes
apiRouter.use('/tenant', tenantRouter);

// Settings & public branding helper
apiRouter.get('/settings/branding', async (_req, res) => {
  try {
    const branding = await settingsService.getPublicBranding();
    res.json(branding);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve branding settings' });
  }
});

apiRouter.get('/settings', async (_req, res) => {
  try {
    const settings = await settingsService.getSettings();
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve settings' });
  }
});

