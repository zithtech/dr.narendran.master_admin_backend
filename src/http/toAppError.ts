import { ZodError } from 'zod';

import {
  type AppError,
  isAppError,
  OperationFailedError,
  ValidationError,
} from './errors.js';

/**
 * Turns anything caught in a controller into an error that is safe to throw at
 * the central error handler:
 *
 *   catch (err) {
 *     throw toAppError(err, 'Failed to fetch orders');
 *   }
 *
 * An AppError keeps its own status and message, because someone wrote them for
 * the client. Anything else (SQL, network, a bug) is sent as `clientMessage`
 * only. NEVER put `err.message` in a response or in `clientMessage`: it can
 * name tables, hosts and file paths.
 */
export function toAppError(error: unknown, clientMessage: string): AppError {
  if (isAppError(error)) return error;

  if (error instanceof ZodError) {
    return new ValidationError(
      error.issues[0]?.message ?? 'That request was not valid.',
      {
        details: {
          issues: error.issues.map(issue => ({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          })),
        },
        cause: error,
      },
    );
  }

  return new OperationFailedError(clientMessage, { cause: error });
}
