import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  hospitalTenantsService,
  type CreateHospitalTenantInput,
  type UpdateHospitalTenantInput,
} from './hospital_tenants.service.js';

const createTenantSchema = z
  .object({
    tenant_name: z.string().min(1, 'Hospital name is required').trim().optional(),
    tenantName: z.string().min(1, 'Hospital name is required').trim().optional(),
    tenant_code: z.string().trim().optional().nullable(),
    tenantCode: z.string().trim().optional().nullable(),
    email: z
      .string()
      .trim()
      .email('Invalid email address')
      .or(z.literal(''))
      .optional()
      .nullable(),
    phone: z.string().trim().optional().nullable(),
    address: z.string().trim().optional().nullable(),
    address_line1: z.string().trim().optional().nullable(),
    addressLine1: z.string().trim().optional().nullable(),
    address_line2: z.string().trim().optional().nullable(),
    addressLine2: z.string().trim().optional().nullable(),
    city: z.string().trim().optional().nullable(),
    state: z.string().trim().optional().nullable(),
    pincode: z.string().trim().optional().nullable(),
    pinCode: z.string().trim().optional().nullable(),
    status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE').optional(),
  })
  .refine((data) => Boolean(data.tenant_name || data.tenantName), {
    message: 'Hospital name is required',
    path: ['tenant_name'],
  });

const updateTenantSchema = z.object({
  tenant_name: z.string().min(1).trim().optional(),
  tenantName: z.string().min(1).trim().optional(),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .or(z.literal(''))
    .optional()
    .nullable(),
  phone: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  address_line1: z.string().trim().optional().nullable(),
  addressLine1: z.string().trim().optional().nullable(),
  address_line2: z.string().trim().optional().nullable(),
  addressLine2: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  state: z.string().trim().optional().nullable(),
  pincode: z.string().trim().optional().nullable(),
  pinCode: z.string().trim().optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const HospitalTenantsController = {
  async list(req: Request, res: Response) {
    try {
      const searchRaw = req.query['search'];
      const statusRaw = req.query['status'];
      const search = typeof searchRaw === 'string' ? searchRaw : undefined;
      const status = typeof statusRaw === 'string' ? statusRaw : undefined;

      const tenants = await hospitalTenantsService.list(search, status);
      res.json(tenants);
    } catch (err: unknown) {
      const error = err as Error;
      console.error('[HospitalTenantsController.list] error:', error);
      res.status(500).json({ error: 'Failed to fetch hospital tenants', details: error?.message });
    }
  },

  async getById(req: Request, res: Response) {
    try {
      const id = String(req.params['id'] ?? '');
      if (!id) {
        return void res.status(400).json({ error: 'Tenant ID is required' });
      }
      const tenant = await hospitalTenantsService.getById(id);
      if (!tenant) {
        return void res.status(404).json({ error: 'Tenant not found' });
      }
      res.json(tenant);
    } catch (err: unknown) {
      const error = err as Error;
      console.error('[HospitalTenantsController.getById] error:', error);
      res.status(500).json({ error: 'Failed to fetch tenant', details: error?.message });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const validated = createTenantSchema.parse(req.body);
      const tenant_name = (validated.tenant_name ?? validated.tenantName)!.trim();
      const rawCode = (validated.tenant_code ?? validated.tenantCode)?.trim();
      const tenant_code = rawCode ? rawCode : undefined;
      const email = validated.email ? validated.email.trim() : null;
      const phone = validated.phone ? validated.phone.trim() : null;
      const address = validated.address ? validated.address.trim() : null;
      const address_line1 = (validated.address_line1 ?? validated.addressLine1)?.trim() || null;
      const address_line2 = (validated.address_line2 ?? validated.addressLine2)?.trim() || null;
      const city = validated.city ? validated.city.trim() : null;
      const state = validated.state ? validated.state.trim() : null;
      const pincode = (validated.pincode ?? validated.pinCode)?.trim() || null;
      const status = validated.status ?? 'ACTIVE';

      const createInput: CreateHospitalTenantInput = {
        tenant_name,
        tenant_code,
        email,
        phone,
        address,
        address_line1,
        address_line2,
        city,
        state,
        pincode,
        status,
      };

      const tenant = await hospitalTenantsService.create(createInput);

      res.status(201).json({
        message: 'Hospital tenant created successfully',
        data: tenant,
      });
    } catch (err: unknown) {
      const error = err as { code?: string; message?: string; issues?: Array<{ message: string }> };
      if (err instanceof z.ZodError) {
        return void res.status(400).json({ error: err.issues[0]?.message ?? 'Invalid input data' });
      }

      if (error?.code === '23505') {
        const body = req.body as Record<string, unknown>;
        return void res.status(409).json({
          error: `Tenant code "${String(body['tenant_code'] ?? body['tenantCode'] ?? '')}" already exists. Please use a unique tenant code.`,
          details: error.message,
        });
      }

      console.error('[HospitalTenantsController.create] error:', err);
      res.status(500).json({ error: error?.message ?? 'Failed to create tenant' });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const id = String(req.params['id'] ?? '');
      if (!id) {
        return void res.status(400).json({ error: 'Tenant ID is required' });
      }

      const validated = updateTenantSchema.parse(req.body);

      const updateData: UpdateHospitalTenantInput = {};
      if (validated.tenant_name !== undefined || validated.tenantName !== undefined) {
        updateData.tenant_name = (validated.tenant_name ?? validated.tenantName)!.trim();
      }
      if (validated.email !== undefined) {
        updateData.email = validated.email ? validated.email.trim() : null;
      }
      if (validated.phone !== undefined) {
        updateData.phone = validated.phone ? validated.phone.trim() : null;
      }
      if (validated.address !== undefined) {
        updateData.address = validated.address ? validated.address.trim() : null;
      }
      if (validated.address_line1 !== undefined || validated.addressLine1 !== undefined) {
        const val = validated.address_line1 ?? validated.addressLine1;
        updateData.address_line1 = val ? val.trim() : null;
      }
      if (validated.address_line2 !== undefined || validated.addressLine2 !== undefined) {
        const val = validated.address_line2 ?? validated.addressLine2;
        updateData.address_line2 = val ? val.trim() : null;
      }
      if (validated.city !== undefined) {
        updateData.city = validated.city ? validated.city.trim() : null;
      }
      if (validated.state !== undefined) {
        updateData.state = validated.state ? validated.state.trim() : null;
      }
      if (validated.pincode !== undefined || validated.pinCode !== undefined) {
        const val = validated.pincode ?? validated.pinCode;
        updateData.pincode = val ? val.trim() : null;
      }
      if (validated.status !== undefined) {
        updateData.status = validated.status;
      }

      const tenant = await hospitalTenantsService.update(id, updateData);
      if (!tenant) {
        return void res.status(404).json({ error: 'Tenant not found' });
      }

      res.json({
        message: 'Hospital tenant updated successfully',
        data: tenant,
      });
    } catch (err: unknown) {
      const error = err as { message?: string; issues?: Array<{ message: string }> };
      if (err instanceof z.ZodError) {
        return void res.status(400).json({ error: err.issues[0]?.message ?? 'Invalid input data' });
      }

      console.error('[HospitalTenantsController.update] error:', err);
      res.status(500).json({ error: error?.message ?? 'Failed to update tenant' });
    }
  },

  async delete(req: Request, res: Response) {
    try {
      const id = String(req.params['id'] ?? '');
      if (!id) {
        return void res.status(400).json({ error: 'Tenant ID is required' });
      }

      const deleted = await hospitalTenantsService.delete(id);
      if (!deleted) {
        return void res.status(404).json({ error: 'Tenant not found' });
      }
      res.json({ message: 'Hospital tenant deleted successfully' });
    } catch (err: unknown) {
      const error = err as Error;
      console.error('[HospitalTenantsController.delete] error:', error);
      res.status(500).json({ error: error?.message ?? 'Failed to delete tenant' });
    }
  },

  async resendWelcomeEmail(req: Request, res: Response) {
    try {
      const id = String(req.params['id'] ?? '');
      if (!id) {
        return void res.status(400).json({ error: 'Tenant ID is required' });
      }

      const result = await hospitalTenantsService.resendWelcomeEmail(id);
      if (!result.success) {
        return void res.status(400).json({ error: result.error || 'Failed to send welcome email' });
      }

      res.json({
        message: 'Welcome email sent successfully',
        messageId: result.messageId,
      });
    } catch (err: unknown) {
      const error = err as Error;
      console.error('[HospitalTenantsController.resendWelcomeEmail] error:', error);
      res.status(500).json({ error: error?.message ?? 'Failed to send welcome email' });
    }
  },
};
