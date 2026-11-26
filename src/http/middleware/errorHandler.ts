import type { ErrorRequestHandler, RequestHandler } from 'express';
import { env } from '../../config/env.js';
import { ErrorCode, isAppError, NotFoundError } from '../errors.js';

interface ErrorBody {
  error: string;
  code: string;
  requestId?: string;
  details?: unknown;
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path}`));
};

interface HttpStyleError extends Error {
  status?: number;
  statusCode?: number;
  expose?: boolean;
  type?: string;
}

const BODY_PARSER_MESSAGES: Readonly<Record<string, string>> = {
  'entity.parse.failed': 'Request body was not valid JSON.',
  'entity.too.large': 'Request body is too large.',
  'encoding.unsupported': 'Unsupported content encoding.',
  'request.aborted': 'The request was aborted.',
};

function asClientError(
  error: unknown,
): { statusCode: number; message: string } | null {
  if (!(error instanceof Error)) return null;

  const candidate = error as HttpStyleError;
  const statusCode = candidate.status ?? candidate.statusCode;

  if (
    typeof statusCode !== 'number' ||
    statusCode < 400 ||
    statusCode >= 500 ||
    candidate.expose !== true
  ) {
    return null;
  }

  const message =
    (candidate.type !== undefined
      ? BODY_PARSER_MESSAGES[candidate.type]
      : undefined) ?? 'That request was not valid.';

  return { statusCode, message };
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const requestId = (req as any).id || (req.headers && req.headers['x-request-id']) || undefined;

  if (isAppError(error)) {
    const message = error.expose
      ? error.message
      : 'The server had a problem. Please try again shortly.';

    const body: ErrorBody = { error: message, code: error.code };
    if (requestId !== undefined) body.requestId = requestId;
    if (error.details !== undefined) body.details = error.details;

    if (error.statusCode >= 500) {
      console.error('Request failed:', error);
    } else {
      console.warn(`Request rejected [${error.statusCode}]:`, error);
    }

    res.status(error.statusCode).json(body);
    return;
  }

  const clientError = asClientError(error);
  if (clientError !== null) {
    const body: ErrorBody = {
      error: clientError.message,
      code: ErrorCode.VALIDATION,
    };
    if (requestId !== undefined) body.requestId = requestId;

    console.warn(
      `Request rejected by middleware [${clientError.statusCode}]:`,
      error,
    );
    res.status(clientError.statusCode).json(body);
    return;
  }

  console.error('Unhandled error:', error);

  const body: ErrorBody = {
    error: 'The server had a problem. Please try again shortly.',
    code: 'INTERNAL_ERROR',
  };
  if (requestId !== undefined) body.requestId = requestId;

  if (!env.IS_PRODUCTION && error instanceof Error) {
    body.details = { message: error.message, stack: error.stack };
  }

  res.status(500).json(body);
};

