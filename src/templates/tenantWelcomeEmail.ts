export interface TenantWelcomeEmailOptions {
  tenantName: string;
  tenantCode: string;
  email: string;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  status?: string | undefined;
  /** Login portal link (env.PORTAL_URL). Required: no localhost fallback. */
  portalUrl: string;
  supportEmail?: string | undefined;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates an enterprise-grade, responsive HTML email template for newly onboarded hospital tenants.
 * Compatible with major email clients (Gmail, Apple Mail, Outlook, Yahoo, and mobile webviews).
 */
export function generateTenantWelcomeEmailHtml(options: TenantWelcomeEmailOptions): string {
  const {
    tenantName,
    tenantCode,
    email,
    phone,
    address,
    status = 'ACTIVE',
    portalUrl,
    supportEmail = 'owner@zithtech.com',
  } = options;

  const currentYear = new Date().getFullYear();
  const safeTenantName = escapeHtml(tenantName || 'Valued Hospital Partner');
  const safeTenantCode = escapeHtml(tenantCode || 'PENDING');
  const safeEmail = escapeHtml(email);
  const safePhone = phone ? escapeHtml(phone) : 'Not specified';
  const safeAddress = address ? escapeHtml(address) : 'Not specified';
  const safeStatus = escapeHtml(status.toUpperCase());

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to HMS - ${safeTenantName}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; padding: 36px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.04); border: 1px solid #e2e8f0;">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 50%, #0369a1 100%); padding: 36px 32px; text-align: left;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" style="width: 54px;">
                    <div style="width: 48px; height: 48px; background: rgba(255, 255, 255, 0.2); border-radius: 12px; text-align: center; line-height: 48px; font-size: 26px;">
                      🏥
                    </div>
                  </td>
                  <td valign="middle" style="padding-left: 16px;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: -0.3px;">
                      Hospital Management System
                    </h1>
                    <p style="margin: 4px 0 0; color: #e0f2fe; font-size: 13px; font-weight: 400;">
                      Hospital Tenant Onboarding &amp; Registration
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 36px 32px 28px;">
              <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
                Welcome, ${safeTenantName}! 🎉
              </h2>
              <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #475569;">
                Your hospital tenant account has been successfully registered and provisioned on our enterprise platform. Below are your official tenant registration details:
              </p>

              <!-- Tenant Details Summary Box -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; margin-bottom: 28px; overflow: hidden;">
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #e2e8f0; background-color: #f1f5f9;">
                    <span style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #475569;">
                      Official Registration Details
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 20px;">
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b; width: 140px;">Hospital Name:</td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a;">${safeTenantName}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Tenant Code:</td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 700; color: #0284c7;">
                          <span style="background-color: #e0f2fe; color: #0369a1; padding: 4px 8px; border-radius: 6px; font-family: monospace; font-size: 13px;">
                            ${safeTenantCode}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Registered Email:</td>
                        <td style="padding: 6px 0; font-size: 13px; font-weight: 600; color: #0f172a;">${safeEmail}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Phone Number:</td>
                        <td style="padding: 6px 0; font-size: 13px; color: #334155;">${safePhone}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Address:</td>
                        <td style="padding: 6px 0; font-size: 13px; color: #334155; line-height: 1.4;">${safeAddress}</td>
                      </tr>
                      <tr>
                        <td style="padding: 6px 0; font-size: 13px; color: #64748b;">Status:</td>
                        <td style="padding: 6px 0; font-size: 12px; font-weight: 700;">
                          <span style="background-color: ${safeStatus === 'ACTIVE' ? '#dcfce7' : '#fee2e2'}; color: ${safeStatus === 'ACTIVE' ? '#15803d' : '#b91c1c'}; padding: 3px 8px; border-radius: 9999px;">
                            ● ${safeStatus}
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Next Steps / Portal Access -->
              <h3 style="margin: 0 0 12px; font-size: 15px; font-weight: 700; color: #0f172a;">
                Next Steps for Your Administrative Team:
              </h3>
              <ul style="margin: 0 0 28px; padding-left: 20px; font-size: 13px; line-height: 1.6; color: #475569;">
                <li style="margin-bottom: 6px;">
                  Keep your <strong>Tenant Code (${safeTenantCode})</strong> safe, as it uniquely identifies your hospital instance.
                </li>
                <li style="margin-bottom: 6px;">
                  Access your Hospital Admin Portal to configure doctors, hospital branches, staff, and appointments.
                </li>
                <li>
                  Your data isolation and security policies are active with automated tenant-based isolation.
                </li>
              </ul>

              <!-- Action Button -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(portalUrl)}" target="_blank" style="display: inline-block; background-color: #0284c7; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; box-shadow: 0 4px 6px -1px rgba(2, 132, 199, 0.2);">
                      Access Admin Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Support Note -->
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5; text-align: center;">
                Need help or have questions? Contact support at 
                <a href="mailto:${escapeHtml(supportEmail)}" style="color: #0284c7; text-decoration: underline;">${escapeHtml(supportEmail)}</a>.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 32px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0 0 4px; font-size: 11px; color: #94a3b8;">
                &copy; ${currentYear} Hospital Management System. All rights reserved.
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                This is an automated system notification for tenant onboarding.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Plain text fallback version for non-HTML email clients.
 */
export function generateTenantWelcomeEmailText(options: TenantWelcomeEmailOptions): string {
  const {
    tenantName,
    tenantCode,
    email,
    phone,
    address,
    status = 'ACTIVE',
    portalUrl,
    supportEmail = 'owner@zithtech.com',
  } = options;

  return `
======================================================
WELCOME TO HOSPITAL MANAGEMENT SYSTEM
======================================================

Dear ${tenantName},

Your hospital tenant account has been successfully registered and onboarded on our platform.

REGISTRATION DETAILS:
------------------------------------------------------
- Hospital Name   : ${tenantName}
- Tenant Code     : ${tenantCode}
- Registered Email: ${email}
- Phone Number    : ${phone || 'Not specified'}
- Address         : ${address || 'Not specified'}
- Account Status  : ${status.toUpperCase()}

NEXT STEPS:
1. Retain your Tenant Code (${tenantCode}) for administrative authentication and branch management.
2. Log in to the Admin Portal at: ${portalUrl}
3. Configure your hospital staff, doctors, and scheduling preferences.

SUPPORT:
If you need any assistance, feel free to contact our support team at: ${supportEmail}

Thank you,
Hospital Management System Team
`;
}
