/**
 * Typed application errors for Master Backend.
 */

export const ErrorCode = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: ErrorCodeValue;
  readonly expose: boolean = true;
  readonly details?: unknown;

  constructor(message: string, options?: { details?: unknown; cause?: unknown }) {
    super(message, options?.cause === undefined ? {} : { cause: options.cause });
    this.name = new.target.name;
    if (options?.details !== undefined) {
      this.details = options.details;
    }
    Error.captureStackTrace(this, new.target);
  }
}

export class ValidationError extends AppError {
  readonly statusCode = 400;
  readonly code = ErrorCode.VALIDATION;
}

export class BadRequestError extends AppError {
  readonly statusCode = 400;
  readonly code = ErrorCode.VALIDATION;
}

export class UnauthorizedError extends AppError {
  readonly statusCode = 401;
  readonly code = ErrorCode.UNAUTHORIZED;

  constructor(
    message = 'Authentication required.',
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

export class ForbiddenError extends AppError {
  readonly statusCode = 403;
  readonly code = ErrorCode.FORBIDDEN;

  constructor(message = 'You do not have permission to do that.') {
    super(message);
  }
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = ErrorCode.NOT_FOUND;

  constructor(resource = 'Resource') {
    super(`${resource} not found.`);
  }
}

export class ConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = ErrorCode.CONFLICT;
}

export class TooManyRequestsError extends AppError {
  readonly statusCode = 429;
  readonly code = ErrorCode.TOO_MANY_REQUESTS;

  constructor(message = 'Too many requests. Please try again later.') {
    super(message);
  }
}

export class ServiceUnavailableError extends AppError {
  readonly statusCode = 503;
  readonly code = ErrorCode.SERVICE_UNAVAILABLE;
  override readonly expose = true;
}

export class InternalError extends AppError {
  readonly statusCode = 500;
  readonly code = ErrorCode.INTERNAL;
  override readonly expose = false;

  constructor(message = 'Internal server error.', options?: { cause?: unknown }) {
    super(message, options);
  }
}

/**
 * 500 - an operation failed for a reason the client must not see.
 *
 * `message` is written for the client ("Failed to fetch orders"). The real
 * error goes in `cause`, which the error handler logs and never sends.
 * Build it with `toAppError` rather than directly.
 */
export class OperationFailedError extends AppError {
  readonly statusCode = 500;
  readonly code = ErrorCode.INTERNAL;
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

