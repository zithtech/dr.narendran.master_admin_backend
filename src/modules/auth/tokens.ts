import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../http/errors.js';

const ISSUER = 'master-api';

/**
 * Audience of tokens issued by the master (platform owner) login. Tenant logins
 * sign with the same secret and issuer and also use role 'admin', so the
 * audience is what tells a platform admin's token from a hospital admin's.
 */
export const MASTER_AUDIENCE = 'master-admin';

/**
 * Maps a stored role to the token role. Account tables spell the same role
 * several ways ('Super Admin', 'SUPER_ADMIN', 'super-admin', 'Admin'), so
 * compare case-insensitively with spaces and hyphens as underscores.
 * Platform admin roles become 'admin'; anything else is kept, normalised.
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
  audience?: string;
  source?: MasterAccountSource;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(
    {
      email: payload.email,
      role: payload.role,
      tv: payload.tokenVersion ?? 0,
      ...(payload.source ? { src: payload.source } : {}),
    },
    env.JWT_SECRET,
    {
      subject: payload.sub,
      issuer: ISSUER,
      ...(payload.audience ? { audience: payload.audience } : {}),
      expiresIn: env.JWT_EXPIRES_IN as NonNullable<jwt.SignOptions['expiresIn']>,
      algorithm: 'HS256',
    },
  );
}

export function verifyAccessToken(
  token: string,
  options: { audience?: string } = {},
): AccessTokenPayload {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, {
      issuer: ISSUER,
      algorithms: ['HS256'],
      ...(options.audience ? { audience: options.audience } : {}),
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

  return {
    sub: (decoded as jwt.JwtPayload).sub!,
    email: typeof payload.email === 'string' ? payload.email : '',
    role: typeof payload.role === 'string' ? payload.role : 'admin',
    tokenVersion: typeof payload.tv === 'number' ? payload.tv : 0,
    ...(typeof payload.aud === 'string' ? { audience: payload.aud } : {}),
    ...(source ? { source } : {}),
  };
}

