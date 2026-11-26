import { Router } from 'express';
import { HospitalTenantsController } from './hospital_tenants.controller.js';

export const hospitalTenantsRouter = Router();

hospitalTenantsRouter.get('/', HospitalTenantsController.list);
hospitalTenantsRouter.get('/:id', HospitalTenantsController.getById);
hospitalTenantsRouter.post('/:id/resend-welcome-email', HospitalTenantsController.resendWelcomeEmail);
hospitalTenantsRouter.post('/', HospitalTenantsController.create);
hospitalTenantsRouter.put('/:id', HospitalTenantsController.update);
hospitalTenantsRouter.delete('/:id', HospitalTenantsController.delete);

