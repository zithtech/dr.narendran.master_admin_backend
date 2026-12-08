import type { RequestHandler } from 'express';

import { pool } from '../../db/pool.js';
import {
  MASTER_AUDIENCE,
  normalizeMasterRole,
  verifyAccessToken,
  type AccessTokenPayload,
  type MasterAccountSource,
} from '../../modules/auth/tokens.js';
import { ForbiddenError, UnauthorizedError } from '../errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by requireMasterAuth: the platform admin making the request. */
    masterUser?: AccessTokenPayload;
  }
}

/** Where each login source keeps its accounts. Fixed strings, never user input. */
const ACCOUNT_LOOKUP: Record<MasterAccountSource, string> = {
  master_admin_users: `SELECT status FROM master_admin_users WHERE id::text = $1`,
  user_accounts: `SELECT status FROM user_accounts WHERE id::text = $1 AND LOWER(role) IN ('admin', 'super_admin')`,
  admin_users: `SELECT status FROM admin_users WHERE id::text = $1`,
};

function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

/**
 * Guards the master (platform owner) API.
 *
 * A request passes only with a valid master token: signed by this API, for the
 * master audience (a tenant admin's token is rejected), with role 'admin', for
 * an account that still exists and is ACTIVE. The account check runs on every
 * request, so deleting or deactivating a master admin ends their access
 * immediately rather than when the token expires.
 */
export const requireMasterAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = bearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedError('Authentication required.');

    const user = verifyAccessToken(token, { audience: MASTER_AUDIENCE });
    // Normalised again so tokens issued before roles were normalised at login
    // (e.g. 'super admin' from a 'Super Admin' account) keep working.
    if (normalizeMasterRole(user.role) !== 'admin') {
      throw new ForbiddenError('Master administrator access is required.');
    }

    const lookup = ACCOUNT_LOOKUP[user.source ?? 'master_admin_users'];
    // A database error propagates as a 500: the request is refused (fail
    // closed) but the session is not ended over a transient outage.
    const { rows } = await pool.query<{ status: string | null }>(lookup, [user.sub]);
    if (rows.length === 0) throw new UnauthorizedError('This account no longer exists.');
    const status = rows[0]?.status;
    if (typeof status === 'string' && status.toUpperCase() !== 'ACTIVE') {
      throw new UnauthorizedError('This account is inactive.');
    }

    req.masterUser = user;
    next();
  } catch (err) {
    next(err);
  }
};
