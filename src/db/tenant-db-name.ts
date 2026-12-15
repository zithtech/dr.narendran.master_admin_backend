/**
 * Tenant database names: validation, SQL quoting and connection strings.
 *
 * A tenant database name reaches CREATE/DROP DATABASE and the connection URL,
 * so it is never interpolated raw:
 *  - SQL always quotes it with pg.escapeIdentifier().
 *  - NEW names (tenant creation) must match TENANT_DB_NAME_PATTERN.
 *  - Names already registered before that rule only have to be connectable
 *    (CONNECTABLE_DB_NAME_PATTERN), so existing tenants keep working. Every
 *    registered name matched the strict pattern when it was introduced.
 */
import pg from 'pg';

import { env } from '../config/env.js';
import { ValidationError } from '../http/errors.js';

/** Rule for newly created tenant databases. */
export const TENANT_DB_NAME_PATTERN = /^[a-z][a-z0-9_]{1,62}$/;

export const TENANT_DB_NAME_RULE =
  'Database name must start with a lowercase letter and contain only lowercase letters, digits and underscores (2-63 characters).';

/**
 * Safety rule for legacy registered names: accepts quoted PostgreSQL identifiers
 * including mixed case, spaces, dots, underscores, "$" and "-", while excluding
 * ".", "..", quotes, slashes, "?", "#", "%", ";" and control characters.
 */
const CONNECTABLE_DB_NAME_PATTERN = /^(?!\.{1,2}$)[A-Za-z0-9_][A-Za-z0-9_. $-]{0,62}$/;

/** Trims and lowercases a requested new name, then enforces TENANT_DB_NAME_PATTERN. */
export function normalizeNewTenantDbName(raw: string): string {
  const name = String(raw ?? '').trim().toLowerCase();
  if (!TENANT_DB_NAME_PATTERN.test(name)) {
    throw new ValidationError(TENANT_DB_NAME_RULE);
  }
  return name;
}

/** Checks a stored (existing) name before it is used to connect or drop. */
export function assertConnectableDbName(name: string): string {
  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    Buffer.byteLength(name, 'utf8') > 63 ||
    !CONNECTABLE_DB_NAME_PATTERN.test(name)
  ) {
    throw new ValidationError(`Tenant database name ${JSON.stringify(name)} is not a valid database name.`);
  }
  return name;
}

/** The name as a quoted SQL identifier, for CREATE/DROP DATABASE. */
export function quoteDbName(name: string): string {
  return pg.escapeIdentifier(assertConnectableDbName(name));
}

/** The master connection string with its database swapped for this tenant database. */
export function tenantConnectionString(name: string): string {
  const checked = assertConnectableDbName(name);
  const baseUrl = new URL(env.DATABASE_URL_ACTIVE);
  const url = new URL(baseUrl.toString());
  // pg-connection-string decodes pathname via decodeURI(), so encode with encodeURI()
  // (after strict character checks) so spaces (%20) and sub-delimiters like "$" round-trip identically.
  url.pathname = `/${encodeURI(checked)}`;

  if (
    url.origin !== baseUrl.origin ||
    url.search !== baseUrl.search ||
    url.hash !== baseUrl.hash ||
    decodeURI(url.pathname.slice(1)) !== checked
  ) {
    throw new ValidationError(`Tenant database name ${JSON.stringify(name)} is not URL-safe.`);
  }

  return url.toString();
}
