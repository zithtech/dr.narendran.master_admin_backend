import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../http/errors.js';

const ISSUER = 'master-api';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  tokenVersion?: number;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(
    { email: payload.email, role: payload.role, tv: payload.tokenVersion ?? 0 },
    env.JWT_SECRET,
    {
      subject: payload.sub,
      issuer: ISSUER,
      expiresIn: env.JWT_EXPIRES_IN as NonNullable<jwt.SignOptions['expiresIn']>,
      algorithm: 'HS256',
    },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, {
      issuer: ISSUER,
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
  };

  return {
    sub: (decoded as jwt.JwtPayload).sub!,
    email: typeof payload.email === 'string' ? payload.email : '',
    role: typeof payload.role === 'string' ? payload.role : 'admin',
    tokenVersion: typeof payload.tv === 'number' ? payload.tv : 0,
  };
}

