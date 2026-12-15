import { Router } from 'express';
import { requireMasterAuth } from '../../http/middleware/requireMasterAuth.js';
import { HospitalTenantsController } from './hospital_tenants.controller.js';

export const hospitalTenantsRouter = Router();

// Served at both /master/hospital-tenants and /hospital-tenants: platform admins only.
hospitalTenantsRouter.use(requireMasterAuth);

hospitalTenantsRouter.get('/', HospitalTenantsController.list);
hospitalTenantsRouter.get('/:id', HospitalTenantsController.getById);
hospitalTenantsRouter.post('/:id/resend-welcome-email', HospitalTenantsController.resendWelcomeEmail);
hospitalTenantsRouter.post('/', HospitalTenantsController.create);
hospitalTenantsRouter.put('/:id', HospitalTenantsController.update);
hospitalTenantsRouter.delete('/:id', HospitalTenantsController.delete);

