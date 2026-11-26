import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import {
  generateTenantWelcomeEmailHtml,
  generateTenantWelcomeEmailText,
} from '../templates/tenantWelcomeEmail.js';

let transporter: Transporter | null = null;

export function getMailTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SYSTEM_HOST,
      port: env.SYSTEM_PORT,
      secure: env.SYSTEM_SECURE,
      auth: {
        user: env.SYSTEM_EMAIL,
        pass: env.SYSTEM_APP_PASSWORD,
      },
      tls: {
        // Do not fail on invalid certs in internal networks
        rejectUnauthorized: false,
      },
    });
  }
  return transporter;
}

export interface SendTenantWelcomeEmailInput {
  tenant_name: string;
  tenant_code: string;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  status?: string | undefined;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Sends a welcome onboarding email to a newly created hospital tenant.
 * Safely handles errors without crashing or rolling back tenant onboarding.
 */
export async function sendTenantWelcomeEmail(
  tenant: SendTenantWelcomeEmailInput,
): Promise<SendEmailResult> {
  const recipientEmail = tenant.email?.trim();

  if (!recipientEmail || !recipientEmail.includes('@')) {
    console.warn(
      `[EmailService] Skipping welcome email for tenant "${tenant.tenant_name}" (${tenant.tenant_code}): No valid email address provided.`,
    );
    return {
      success: false,
      error: 'No valid recipient email address provided',
    };
  }

  const emailOptions = {
    tenantName: tenant.tenant_name,
    tenantCode: tenant.tenant_code,
    email: recipientEmail,
    phone: tenant.phone,
    address: tenant.address,
    status: tenant.status || 'ACTIVE',
    portalUrl: env.CORS_ORIGIN_LIST[0] || 'http://localhost:5173',
    supportEmail: env.SYSTEM_EMAIL,
  };

  const html = generateTenantWelcomeEmailHtml(emailOptions);
  const text = generateTenantWelcomeEmailText(emailOptions);

  const mailOptions = {
    from: `"HMS Platform" <${env.SYSTEM_EMAIL}>`,
    to: recipientEmail,
    subject: `Welcome to HMS — Tenant Registration Confirmed (${tenant.tenant_name})`,
    text,
    html,
  };

  try {
    const transport = getMailTransporter();
    console.log(
      `[EmailService] Sending tenant welcome email to ${recipientEmail} for hospital "${tenant.tenant_name}"...`,
    );

    const info = await transport.sendMail(mailOptions);
    console.log(
      `[EmailService] ✅ Welcome email sent successfully to ${recipientEmail} (Message ID: ${info.messageId})`,
    );

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error: any) {
    console.error(
      `[EmailService] ❌ Failed to deliver welcome email to ${recipientEmail}:`,
      error?.message || error,
    );
    return {
      success: false,
      error: error?.message || 'Failed to send email',
    };
  }
}

