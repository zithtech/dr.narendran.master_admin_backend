import crypto from 'node:crypto';

import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../http/errors.js';

/**
 * Each login issues its own kind of token, and a token of one kind is never
 * accepted as another. Every kind has:
 *  - its own issuer and audience, both checked on verify;
 *  - its own HMAC key, derived from JWT_SECRET for that kind, so a token
 *    signed for one kind fails the signature check for every other kind, and
 *    no token signed directly with JWT_SECRET (as other services sharing that
 *    secret do) verifies here.
 */
export type TokenType = 'master' | 'tenant' | 'hospital_admin';

const TOKEN_TYPES: Record<TokenType, { issuer: string; audience: string }> = {
  /** Platform owner, from /master/login. */
  master: { issuer: 'hms-master-api/master', audience: 'master-admin' },
  /** Hospital (tenant) admin, from /tenant/auth/login. Audience gets ":<tenantCode>". */
  tenant: { issuer: 'hms-master-api/tenant', audience: 'tenant-admin' },
  /** admin_users account, from /tenant/auth/admin-login. */
  hospital_admin: { issuer: 'hms-master-api/hospital-admin', audience: 'hospital-admin' },
};

/** Audience of master (platform owner) tokens. */
export const MASTER_AUDIENCE = TOKEN_TYPES.master.audience;

const signingKeys = new Map<TokenType, Buffer>();
function signingKey(type: TokenType): Buffer {
  let key = signingKeys.get(type);
  if (!key) {
    key = crypto.createHmac('sha256', env.JWT_SECRET).update(`hms-master-api:token:${type}`).digest();
    signingKeys.set(type, key);
  }
  return key;
}

function audienceFor(type: TokenType, tenantCode?: string): string {
  const base = TOKEN_TYPES[type].audience;
  if (type !== 'tenant') return base;
  const code = (tenantCode ?? '').trim();
  if (!code) throw new Error('A tenant token needs the tenant code.');
  return `${base}:${code.toUpperCase()}`;
}

/**
 * Maps a stored role to the token role. Account tables spell the same role
 * several ways ('Super Admin', 'SUPER_ADMIN', 'super-admin', 'Admin'), so
 * compare case-insensitively with spaces and hyphens as underscores.
 * Admin roles become 'admin'; anything else is kept, normalised.
 */
export function normalizeMasterRole(raw: string | null | undefined): string {
  const role = (raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return role === 'super_admin' || role === 'admin' ? 'admin' : role;
}

/** Tables the master login reads accounts from; recorded in the token. */
export type MasterAccountSource = 'master_admin_users' | 'user_accounts' | 'admin_users';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  tokenVersion?: number;
  /** The verified audience (set by verifyAccessToken). */
  audience?: string;
  source?: MasterAccountSource;
  /** Tenant tokens only: the tenant the token is scoped to. */
  tenantCode?: string;
}

export function signAccessToken(type: TokenType, payload: AccessTokenPayload): string {
  return jwt.sign(
    {
      email: payload.email,
      role: payload.role,
      tv: payload.tokenVersion ?? 0,
      ...(payload.source ? { src: payload.source } : {}),
    },
    signingKey(type),
    {
      subject: payload.sub,
      issuer: TOKEN_TYPES[type].issuer,
      audience: audienceFor(type, payload.tenantCode),
      expiresIn: env.JWT_EXPIRES_IN as NonNullable<jwt.SignOptions['expiresIn']>,
      algorithm: 'HS256',
    },
  );
}

/**
 * Verifies a token of the given kind. Tenant tokens must also name the tenant
 * they are checked for: a token for one tenant is rejected for another.
 */
export function verifyAccessToken(
  token: string,
  type: TokenType,
  options: { tenantCode?: string } = {},
): AccessTokenPayload {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, signingKey(type), {
      issuer: TOKEN_TYPES[type].issuer,
      audience: audienceFor(type, options.tenantCode),
      algorithms: ['HS256'],
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Your session has expired.', { cause: error });
    }
    throw new UnauthorizedError('Invalid authentication token.', {
      cause: error,
    });
  }

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof (decoded as jwt.JwtPayload).sub !== 'string'
  ) {
    throw new UnauthorizedError('Invalid authentication token.');
  }

  const payload = decoded as jwt.JwtPayload & {
    email?: unknown;
    role?: unknown;
    tv?: unknown;
    src?: unknown;
  };
  const source =
    payload.src === 'master_admin_users' || payload.src === 'user_accounts' || payload.src === 'admin_users'
      ? payload.src
      : undefined;
  const audience = typeof payload.aud === 'string' ? payload.aud : undefined;

  if (typeof payload.tv !== 'number' || !Number.isInteger(payload.tv) || payload.tv < 0) {
    throw new UnauthorizedError('Invalid authentication token.');
  }

  return {
    sub: (decoded as jwt.JwtPayload).sub!,
    email: typeof payload.email === 'string' ? payload.email : '',
    // No default role: a token without one grants nothing.
    role: typeof payload.role === 'string' ? payload.role : '',
    tokenVersion: payload.tv,
    ...(audience ? { audience } : {}),
    ...(source ? { source } : {}),
    ...(type === 'tenant' && audience ? { tenantCode: audience.slice(TOKEN_TYPES.tenant.audience.length + 1) } : {}),
  };
}
